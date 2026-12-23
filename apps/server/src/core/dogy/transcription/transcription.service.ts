import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import type { MeetingDigest } from '@dogy/db/types/dogy.types';
import { StorageService } from '../../../integrations/storage/storage.service';
import { asJson, cleanLines, DogyService } from '../dogy.service';
import {
  ConfirmDigestDto,
  StartTranscriptionDto,
  TranscriptionMode,
} from '../dto/dogy.dto';
import { TranscriptionError } from './audio';
import { digestLocally } from './local-digest';
import { clearTempFolders, transcribeLocally } from './local-whisper';
import { digestPaid, transcribePaid } from './paid-openai';
import { asLine } from './speech';
import type { ParsedSegment } from './transcript-parser';
import { TranscriptionSettingsService } from './transcription-settings.service';

const LANGUAGES = [
  'pt',
  'en',
  'es',
  'fr',
  'de',
  'it',
  'ja',
  'ko',
  'nl',
  'ru',
  'uk',
  'zh',
];
const BUSY = ['fila', 'processando'];

/** The language of the person's screen is the best guess for the talk. */
const languageOf = (user: User) => {
  const language = user.locale?.slice(0, 2).toLowerCase();
  return LANGUAGES.includes(language) ? language : 'auto';
};

/**
 * Turns the audio of a meeting into text. The jobs stay in the memory of this
 * server: a restart ends them, and the person starts again.
 */
@Injectable()
export class TranscriptionService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(TranscriptionService.name);
  private readonly running = new Map<string, AbortController>();
  // One at a time in each mode: two local ones would fight for the machine.
  private readonly queues: Record<TranscriptionMode, Promise<void>> = {
    local: Promise.resolve(),
    paga: Promise.resolve(),
  };

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly dogy: DogyService,
    private readonly settings: TranscriptionSettingsService,
    private readonly storage: StorageService,
  ) {}

  async onApplicationBootstrap() {
    await this.db
      .updateTable('dogyMeetings')
      .set({
        transcriptionStatus: 'erro',
        transcriptionError: 'O Dogy foi reiniciado no meio. Tente de novo.',
      })
      .where('transcriptionStatus', 'in', BUSY)
      .execute();
    await clearTempFolders().catch(() => undefined);
  }

  onApplicationShutdown() {
    this.running.forEach((job) => job.abort());
  }

  /** The mode is what the person saw. Nothing changes from one to the other. */
  private async settingsFor(dto: StartTranscriptionDto, user: User) {
    const settings = await this.settings.effectiveWithKey(user);
    if (settings.mode !== dto.mode) {
      throw new ConflictException(
        'A configuração da transcrição mudou. Confira e tente de novo.',
      );
    }
    if (settings.problem) throw new BadRequestException(settings.problem);
    if (dto.mode === 'paga' && dto.consentPaid !== true) {
      throw new BadRequestException(
        'Confirme que o conteúdo pode sair desta máquina.',
      );
    }
    return settings;
  }

  async start(dto: StartTranscriptionDto, user: User) {
    await this.dogy.assertCanEditTranscript(dto.id, user);
    const settings = await this.settingsFor(dto, user);
    const row = await this.db
      .updateTable('dogyMeetings')
      .set({
        transcriptionStatus: 'fila',
        transcriptionMode: dto.mode,
        transcriptionProgress: 0,
        transcriptionSeconds: null,
        transcriptionError: null,
      })
      .where('id', '=', dto.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('transcriptOwnerId', '=', user.id)
      .where('audioPath', 'is not', null)
      .where('deletedAt', 'is', null)
      .where((eb) =>
        eb.or([
          eb('transcriptionStatus', 'is', null),
          eb('transcriptionStatus', 'not in', BUSY),
        ]),
      )
      .returning('audioPath')
      .executeTakeFirst();
    if (!row) {
      throw new ConflictException(
        'Esta reunião não tem áudio, ou já está sendo transcrita.',
      );
    }
    const job = new AbortController();
    this.running.set(dto.id, job);
    this.queues[dto.mode] = this.queues[dto.mode].then(() =>
      this.run(dto.id, row.audioPath, dto.mode, settings, user, job.signal)
        .catch((err) => this.fail(dto.id, row.audioPath, err, job.signal))
        .catch((err) =>
          this.logger.error(`Job of ${dto.id} was not closed: ${err?.message}`),
        )
        .finally(() => {
          if (this.running.get(dto.id) === job) this.running.delete(dto.id);
        }),
    );
    return this.dogy.getMeeting(dto.id, user);
  }

  /** The rows of this job only: the person can cancel it and start another. */
  private jobRow(id: string, audioPath: string) {
    return this.db
      .updateTable('dogyMeetings')
      .where('id', '=', id)
      .where('audioPath', '=', audioPath)
      .where('deletedAt', 'is', null)
      .where('transcriptionStatus', 'in', BUSY);
  }

  private async run(
    id: string,
    audioPath: string,
    mode: TranscriptionMode,
    settings: Awaited<
      ReturnType<TranscriptionSettingsService['effectiveWithKey']>
    >,
    user: User,
    signal: AbortSignal,
  ) {
    if (signal.aborted) return;
    const started = Date.now();
    await this.jobRow(id, audioPath)
      .set({ transcriptionStatus: 'processando' })
      .execute();
    let shown = 0;
    const onProgress = (percent: number) => {
      // At most twenty small writes for each job.
      if (percent < shown + 5 || signal.aborted) return;
      shown = percent;
      this.jobRow(id, audioPath)
        .set({ transcriptionProgress: Math.min(percent, 99) })
        .execute()
        .catch(() => undefined);
    };
    const audio = await this.storage.read(audioPath);
    const options = { language: languageOf(user), onProgress, signal };
    const { segments } =
      mode === 'local'
        ? await transcribeLocally(audio, {
            ...options,
            model: settings.model,
            machine: settings.machine,
          })
        : await transcribePaid(audio, { ...options, key: settings.key });
    if (signal.aborted) return;
    if (segments.length === 0) {
      throw new TranscriptionError('Não achei nenhuma fala neste áudio.');
    }
    let draft: MeetingDigest | null = null;
    let problem: string | null = null;
    try {
      draft = await this.digest(segments, mode, settings.key, signal);
    } catch (err) {
      // The text is already paid for, so it stays.
      problem = `O texto ficou pronto, mas o resumo não. ${
        err instanceof TranscriptionError ? err.message : 'Tente de novo.'
      }`;
    }
    if (signal.aborted) return;
    await this.db.transaction().execute(async (trx) => {
      const row = await trx
        .updateTable('dogyMeetings')
        .set({
          transcriptionStatus: 'pronta',
          transcriptionProgress: 100,
          transcriptionSeconds: Math.round((Date.now() - started) / 1000),
          transcriptionError: problem,
          digestDraft: draft && asJson(draft),
          updatedAt: new Date(),
        })
        .where('id', '=', id)
        .where('audioPath', '=', audioPath)
        .where('transcriptOwnerId', '=', user.id)
        .where('deletedAt', 'is', null)
        .where('transcriptionStatus', '=', 'processando')
        .returning('id')
        .executeTakeFirst();
      if (row && !signal.aborted) {
        await this.dogy.writeSegments(trx, id, segments);
      }
    });
  }

  private async fail(
    id: string,
    audioPath: string,
    err: unknown,
    signal: AbortSignal,
  ) {
    if (signal.aborted) return;
    const known = err instanceof TranscriptionError;
    // Only the kind of the error: a message can repeat what was said.
    this.logger.warn(
      `Transcription of ${id} failed: ${known ? err.message : (err as Error)?.name}`,
    );
    await this.jobRow(id, audioPath)
      .set({
        transcriptionStatus: 'erro',
        transcriptionError: known
          ? err.message
          : 'A transcrição parou por um erro. Tente de novo.',
      })
      .execute();
  }

  async cancel(id: string, user: User) {
    await this.dogy.assertCanEditTranscript(id, user);
    const row = await this.db
      .updateTable('dogyMeetings')
      .set({ transcriptionStatus: null, transcriptionProgress: null })
      .where('id', '=', id)
      .where('transcriptOwnerId', '=', user.id)
      .where('transcriptionStatus', 'in', BUSY)
      .returning('id')
      .executeTakeFirst();
    if (row) this.running.get(id)?.abort();
    return this.dogy.getMeeting(id, user);
  }

  private digest(
    segments: ParsedSegment[],
    mode: TranscriptionMode,
    key: string | null,
    signal: AbortSignal,
  ): Promise<MeetingDigest> | MeetingDigest {
    return mode === 'local'
      ? digestLocally(segments)
      : digestPaid(segments.map(asLine).join('\n'), key, signal);
  }

  /** Suggests a summary for a text that is already there. */
  async suggest(dto: StartTranscriptionDto, user: User) {
    await this.dogy.assertCanEditTranscript(dto.id, user);
    const { segments } = await this.dogy.getMeeting(dto.id, user);
    if (segments.length === 0) {
      throw new BadRequestException('Esta reunião ainda não tem falas.');
    }
    // The rules run here and need no setting. Only the paid one does.
    const key =
      dto.mode === 'paga' ? (await this.settingsFor(dto, user)).key : null;
    let draft: MeetingDigest;
    try {
      draft = await this.digest(
        segments,
        dto.mode,
        key,
        new AbortController().signal,
      );
    } catch (err) {
      if (!(err instanceof TranscriptionError)) throw err;
      throw new BadRequestException(err.message);
    }
    await this.db
      .updateTable('dogyMeetings')
      .set({ digestDraft: asJson(draft), transcriptionError: null })
      .where('id', '=', dto.id)
      .where('transcriptOwnerId', '=', user.id)
      .where('deletedAt', 'is', null)
      .execute();
    return this.dogy.getMeeting(dto.id, user);
  }

  /** From here on the space reads the summary, and the chosen tasks exist. */
  async confirm(dto: ConfirmDigestDto, user: User) {
    const meeting = await this.dogy.assertCanEditTranscript(dto.id, user);
    await this.db.transaction().execute(async (trx) => {
      const row = await trx
        .updateTable('dogyMeetings')
        .set({
          notes: dto.notes.trim() || null,
          topics: asJson(cleanLines(dto.topics)),
          demands: asJson(cleanLines(dto.demands)),
          digestDraft: null,
          updatedAt: new Date(),
        })
        .where('id', '=', dto.id)
        .where('transcriptOwnerId', '=', user.id)
        .where('digestDraft', 'is not', null)
        .where('deletedAt', 'is', null)
        .returning('id')
        .executeTakeFirst();
      if (!row) {
        throw new ConflictException('Este resumo já foi confirmado.');
      }
      for (const task of dto.tasks) {
        await this.dogy.insertItem(
          trx,
          { ...task, spaceId: meeting.spaceId },
          user,
          { projectId: null, featureId: null },
          { meetingId: dto.id, excerpt: null },
        );
      }
    });
    return this.dogy.getMeeting(dto.id, user);
  }

  async discard(id: string, user: User) {
    await this.dogy.assertCanEditTranscript(id, user);
    await this.db
      .updateTable('dogyMeetings')
      .set({ digestDraft: null })
      .where('id', '=', id)
      .where('transcriptOwnerId', '=', user.id)
      .execute();
    return this.dogy.getMeeting(id, user);
  }
}
