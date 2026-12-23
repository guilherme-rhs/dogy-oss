import { ProgramError, runProgram } from './run-program';

const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg';
// The file comes from a person. Playlists and scripts, which can open other
// files or addresses, are not in the list.
const INPUT = [
  '-nostdin',
  '-hide_banner',
  '-protocol_whitelist',
  'file',
  '-format_whitelist',
  'matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,ogg,mp3,wav,flac,aac,aiff',
];
const MAX_HOURS = 6;

/** An error with a message for the person who asked for the transcription. */
export class TranscriptionError extends Error {}

export async function hasFfmpeg(): Promise<boolean> {
  try {
    await runProgram(FFMPEG(), ['-version'], { timeoutMs: 10_000 });
    return true;
  } catch {
    return false;
  }
}

async function convert(
  input: string,
  args: string[],
  options: { signal?: AbortSignal; onError?: (text: string) => void } = {},
) {
  try {
    await runProgram(
      FFMPEG(),
      [...INPUT, '-i', input, '-vn', '-t', String(MAX_HOURS * 3600), ...args],
      { timeoutMs: 30 * 60_000, ...options },
    );
  } catch (err) {
    throw err instanceof ProgramError && err.message === 'ENOENT'
      ? new TranscriptionError(
          'Falta o ffmpeg no servidor. É um programa livre que lê o áudio.',
        )
      : new TranscriptionError('Não consegui ler este áudio.');
  }
}

/** 16 kHz and one channel, as Whisper reads it. */
export const toWav = (input: string, output: string, signal: AbortSignal) =>
  convert(input, ['-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', output], {
    signal,
  });

/** A light file, for the ones that leave the machine. */
export const toLightOgg = (
  input: string,
  output: string,
  { startMs, endMs }: { startMs: number; endMs: number },
  signal: AbortSignal,
) =>
  convert(
    input,
    [
      '-ss',
      String(startMs / 1000),
      '-t',
      String((endMs - startMs) / 1000),
      '-ac',
      '1',
      '-ar',
      '16000',
      '-c:a',
      'libopus',
      '-b:a',
      '24k',
      output,
    ],
    { signal },
  );

/** The middle of each pause, where a cut does not break a word. */
export async function findPauses(
  wav: string,
  signal: AbortSignal,
): Promise<number[]> {
  let log = '';
  await convert(
    wav,
    ['-af', 'silencedetect=noise=-32dB:d=0.35', '-f', 'null', '-'],
    { signal, onError: (text) => (log += text) },
  );
  const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)];
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)];
  return starts
    .filter((_, i) => ends[i])
    .map((start, i) => ((Number(start[1]) + Number(ends[i][1])) / 2) * 1000);
}

/** Parts of about a minute, cut at a pause whenever there is one. */
export function splitAtPauses(
  durationMs: number,
  pauses: number[],
): { startMs: number; endMs: number }[] {
  const parts: { startMs: number; endMs: number }[] = [];
  let startMs = 0;
  while (durationMs - startMs > 75_000) {
    const from = startMs;
    const near = pauses
      .filter((at) => at > from + 30_000 && at <= from + 75_000)
      .sort(
        (a, b) => Math.abs(a - from - 60_000) - Math.abs(b - from - 60_000),
      );
    const endMs = Math.round(near[0] ?? from + 75_000);
    parts.push({ startMs, endMs });
    startMs = endMs;
  }
  if (durationMs > startMs) parts.push({ startMs, endMs: durationMs });
  return parts;
}
