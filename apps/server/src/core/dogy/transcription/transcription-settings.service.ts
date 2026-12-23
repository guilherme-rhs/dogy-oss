import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { UserRole } from '../../../common/helpers/types/permission';
import {
  EncryptionPurpose,
  EncryptionService,
} from '../../../integrations/encryption/encryption.service';
import {
  SaveTranscriptionSettingsDto,
  TranscriptionMode,
} from '../dto/dogy.dto';
import { hasFfmpeg, TranscriptionError } from './audio';
import { downloadModel, findEngine, installedModels } from './local-whisper';
import { isHeavier, readMachine, recommend, WHISPER_MODELS } from './machine';

interface Row {
  mode: string | null;
  model: string | null;
  apiKey: string | null;
  apiKeySavedAt: Date | null;
}

/** What is valid for one person now. */
export interface EffectiveSettings {
  mode: TranscriptionMode | 'desligada';
  model: string;
  /** Why it cannot transcribe, in words for the person. */
  problem: string | null;
  keyFrom: 'pessoa' | 'empresa' | null;
}

const isAdmin = (user: User) =>
  user.role === UserRole.OWNER || user.role === UserRole.ADMIN;

/** Never the key: only that there is one. */
const shown = (row?: Row) => ({
  mode: row?.mode ?? null,
  model: row?.model ?? null,
  hasKey: !!row?.apiKey,
  keySavedAt: row?.apiKeySavedAt ?? null,
});

@Injectable()
export class TranscriptionSettingsService {
  private readonly logger = new Logger(TranscriptionSettingsService.name);
  private download: {
    model: string;
    percent: number;
    error: string | null;
    running: boolean;
  } | null = null;

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly encryption: EncryptionService,
  ) {}

  private async rows(user: User) {
    const rows = await this.db
      .selectFrom('dogyTranscriptionSettings')
      .select(['userId', 'mode', 'model', 'apiKey', 'apiKeySavedAt'])
      .where('workspaceId', '=', user.workspaceId)
      .where((eb) =>
        eb.or([eb('userId', 'is', null), eb('userId', '=', user.id)]),
      )
      .execute();
    return {
      person: rows.find(({ userId }) => userId) as Row | undefined,
      company: rows.find(({ userId }) => !userId) as Row | undefined,
    };
  }

  private async resolve(user: User) {
    const { person, company } = await this.rows(user);
    const machine = await readMachine();
    const mode = (person?.mode ??
      company?.mode ??
      'desligada') as EffectiveSettings['mode'];
    const model = person?.model ?? company?.model ?? recommend(machine).model;
    // The company pays only when it chose to.
    const keyFrom: EffectiveSettings['keyFrom'] = person?.apiKey
      ? 'pessoa'
      : company?.apiKey && company.mode === 'paga'
        ? 'empresa'
        : null;
    let problem: string | null = null;
    if (mode === 'desligada') {
      problem = 'A transcrição está desligada.';
    } else if (!(await hasFfmpeg())) {
      problem = 'Falta o ffmpeg no servidor.';
    } else if (mode === 'paga') {
      if (!keyFrom) problem = 'Falta a chave da IA paga.';
    } else if (!findEngine(machine)) {
      problem = 'Falta o programa Whisper no servidor.';
    } else if (!(await installedModels()).includes(model)) {
      problem = 'O modelo escolhido ainda não foi baixado.';
    }
    const effective: EffectiveSettings = { mode, model, problem, keyFrom };
    const secret =
      keyFrom === 'pessoa'
        ? person.apiKey
        : keyFrom === 'empresa'
          ? company.apiKey
          : null;
    return { person, company, machine, effective, secret };
  }

  async effective(user: User): Promise<EffectiveSettings> {
    return (await this.resolve(user)).effective;
  }

  /** Only for the job. The key does not go into any answer or log. */
  async effectiveWithKey(user: User) {
    const { effective, machine, secret } = await this.resolve(user);
    return {
      ...effective,
      machine,
      key:
        effective.mode === 'paga' && secret
          ? this.encryption.decrypt(
              secret,
              EncryptionPurpose.TRANSCRIPTION_KEYS,
            )
          : null,
    };
  }

  async view(user: User) {
    const { person, company, machine, effective } = await this.resolve(user);
    const installed = await installedModels();
    const recommendation = recommend(machine);
    const engine = findEngine(machine);
    const admin = isAdmin(user);
    return {
      canManageCompany: admin,
      // The details of the server are for who takes care of it.
      machine: admin ? machine : null,
      recommendation,
      engine: { ready: !!engine, usesGpu: !!engine?.usesGpu },
      models: WHISPER_MODELS.map(({ id, label, quality, bytes }) => ({
        id,
        label,
        quality,
        bytes,
        installed: installed.includes(id),
        tooHeavy: isHeavier(id, recommendation.model),
      })),
      download: this.download,
      person: shown(person),
      company: shown(company),
      effective,
    };
  }

  async save(dto: SaveTranscriptionSettingsDto, user: User) {
    const forCompany = dto.scope === 'empresa';
    if (forCompany && !isAdmin(user)) throw new ForbiddenException();
    if (dto.model && !WHISPER_MODELS.some(({ id }) => id === dto.model)) {
      throw new BadRequestException('Modelo desconhecido.');
    }
    if (dto.key && dto.removeKey) {
      throw new BadRequestException('Escolha guardar ou apagar a chave.');
    }
    const changes = {
      mode: dto.mode,
      ...(dto.model !== undefined && { model: dto.model }),
      ...(dto.key && {
        apiKey: this.encryption.encrypt(
          dto.key,
          EncryptionPurpose.TRANSCRIPTION_KEYS,
        ),
        apiKeySavedAt: new Date(),
      }),
      ...(dto.removeKey && { apiKey: null, apiKeySavedAt: null }),
      updatedById: user.id,
      updatedAt: new Date(),
    };
    await this.db
      .insertInto('dogyTranscriptionSettings')
      .values({
        workspaceId: user.workspaceId,
        userId: forCompany ? null : user.id,
        ...changes,
      })
      .onConflict((conflict) =>
        (forCompany
          ? conflict.column('workspaceId').where('userId', 'is', null)
          : conflict
              .columns(['workspaceId', 'userId'])
              .where('userId', 'is not', null)
        ).doUpdateSet(changes),
      )
      .execute();
    return this.view(user);
  }

  async startDownload(model: string, user: User) {
    if (!isAdmin(user)) throw new ForbiddenException();
    if (!WHISPER_MODELS.some(({ id }) => id === model)) {
      throw new BadRequestException('Modelo desconhecido.');
    }
    if (this.download?.running) {
      throw new ConflictException('Já tem um modelo sendo baixado.');
    }
    if (!(await installedModels()).includes(model)) {
      const state = { model, percent: 0, error: null, running: true };
      this.download = state;
      downloadModel(model, (percent) => (state.percent = percent))
        .then(() => (this.download = null))
        .catch((err) => {
          this.logger.warn(
            `Model ${model} was not downloaded: ${err?.message}`,
          );
          state.running = false;
          state.error =
            err instanceof TranscriptionError
              ? err.message
              : 'O download parou no meio.';
        });
    }
    return this.view(user);
  }
}
