import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { toWav, TranscriptionError } from './audio';
import { Machine, WHISPER_MODELS } from './machine';
import { runProgram } from './run-program';
import type { ParsedSegment } from './transcript-parser';

const MODELS_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main';

/** Where the engine, the models and the temporary files stay. */
export const whisperDir = () =>
  process.env.WHISPER_DIR || path.resolve(process.cwd(), '../../data/whisper');

const modelPath = (id: string) =>
  path.join(whisperDir(), 'models', `ggml-${id}.bin`);

const PROGRAM =
  process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';

/** The program for this machine. The one for the card also needs a card. */
export function findEngine(
  machine: Machine,
): { program: string; usesGpu: boolean } | null {
  const own = process.env.WHISPER_BIN;
  if (own)
    return existsSync(own) ? { program: own, usesGpu: !!machine.gpu } : null;
  const folders = machine.gpu
    ? ['motor-gpu', 'motor-cpu']
    : ['motor-cpu', 'motor-gpu'];
  for (const folder of folders) {
    const program = path.join(whisperDir(), folder, 'Release', PROGRAM);
    if (existsSync(program)) {
      return { program, usesGpu: !!machine.gpu && folder === 'motor-gpu' };
    }
  }
  return null;
}

/** Only a complete file counts: a download has another name until checked. */
export async function installedModels(): Promise<string[]> {
  const sizes = await Promise.all(
    WHISPER_MODELS.map(async ({ id }) =>
      fs.stat(modelPath(id)).then(
        ({ size }) => size,
        () => 0,
      ),
    ),
  );
  return WHISPER_MODELS.filter(({ bytes }, i) => sizes[i] === bytes).map(
    ({ id }) => id,
  );
}

export async function downloadModel(
  id: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  const model = WHISPER_MODELS.find((other) => other.id === id);
  if (!model) throw new TranscriptionError('Modelo desconhecido.');
  const target = modelPath(id);
  const partial = `${target}.${randomUUID()}.part`;
  await fs.mkdir(path.dirname(target), { recursive: true });
  try {
    const response = await fetch(`${MODELS_URL}/ggml-${id}.bin`, {
      signal: AbortSignal.timeout(60 * 60_000),
    });
    if (!response.ok || !response.body) {
      throw new TranscriptionError('O site dos modelos não respondeu.');
    }
    const hash = createHash('sha256');
    let received = 0;
    await pipeline(
      Readable.fromWeb(response.body as any),
      new Transform({
        transform(chunk: Buffer, _encoding, done) {
          received += chunk.length;
          if (received > model.bytes) {
            return done(new TranscriptionError('O arquivo veio diferente.'));
          }
          hash.update(chunk);
          onProgress(Math.floor((received / model.bytes) * 100));
          done(null, chunk);
        },
      }),
      createWriteStream(partial),
    );
    if (hash.digest('hex') !== model.sha256) {
      throw new TranscriptionError(
        'O arquivo veio diferente do oficial e foi descartado.',
      );
    }
    await fs.rename(partial, target);
  } finally {
    await fs.rm(partial, { force: true });
  }
}

/** Runs the work with a folder of its own, and always deletes it. */
export async function withTempFolder<T>(
  work: (folder: string) => Promise<T>,
): Promise<T> {
  const folder = path.join(whisperDir(), 'tmp', randomUUID());
  await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  try {
    return await work(folder);
  } finally {
    await fs.rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** What a stop of the server left behind. */
export const clearTempFolders = () =>
  fs.rm(path.join(whisperDir(), 'tmp'), { recursive: true, force: true });

export async function wavDurationMs(wav: string): Promise<number> {
  // 16,000 samples of two bytes in each second, after a short header.
  const { size } = await fs.stat(wav);
  return Math.max(0, Math.round((size - 44) / 32));
}

interface WhisperOutput {
  transcription?: {
    offsets: { from: number; to: number };
    text: string;
  }[];
}

export function readWhisperOutput(output: WhisperOutput): ParsedSegment[] {
  return (
    (output.transcription ?? [])
      .map(({ offsets, text }) => ({
        speaker: null,
        startMs: offsets.from,
        endMs: offsets.to,
        text: text.trim(),
      }))
      // Sounds such as "[Música]" are not speech.
      .filter(({ text }) => text && !/^[[(*♪][^\])*♪]*[\])*♪]$/.test(text))
  );
}

export async function transcribeLocally(
  audio: Buffer,
  options: {
    model: string;
    language: string;
    machine: Machine;
    onProgress: (percent: number) => void;
    signal: AbortSignal;
  },
): Promise<{ segments: ParsedSegment[]; durationMs: number }> {
  const engine = findEngine(options.machine);
  if (!engine) {
    throw new TranscriptionError('O Whisper local não está neste servidor.');
  }
  return withTempFolder(async (folder) => {
    const input = path.join(folder, 'entrada');
    const wav = path.join(folder, 'audio.wav');
    const output = path.join(folder, 'texto');
    await fs.writeFile(input, audio, { mode: 0o600 });
    await toWav(input, wav, options.signal);
    const durationMs = await wavDurationMs(wav);
    if (durationMs < 500) {
      throw new TranscriptionError('Este áudio está vazio.');
    }
    // Leaves some of the processor for the Dogy itself.
    const threads = Math.max(1, Math.min(8, os.availableParallelism() - 2));
    try {
      await runProgram(
        engine.program,
        [
          '-m',
          modelPath(options.model),
          '-f',
          wav,
          '-l',
          options.language,
          '-t',
          String(threads),
          '-oj',
          '-of',
          output,
          '-pp',
          '-sns',
          ...(engine.usesGpu ? [] : ['-ng']),
        ],
        {
          // A slow machine can take many times the length of the audio.
          timeoutMs: Math.max(20 * 60_000, durationMs * 10),
          signal: options.signal,
          onError: (text) => {
            const last = [...text.matchAll(/progress\s*=\s*(\d+)%/g)].pop();
            if (last) options.onProgress(Number(last[1]));
          },
        },
      );
    } catch {
      throw new TranscriptionError(
        'O Whisper local parou no meio. Pode ter faltado memória: tente um modelo menor.',
      );
    }
    const result = await fs.readFile(`${output}.json`, 'utf8');
    return { segments: readWhisperOutput(JSON.parse(result)), durationMs };
  });
}
