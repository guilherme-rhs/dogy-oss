import { spawn } from 'node:child_process';

/** The name of the program and its exit, never what it printed. */
export class ProgramError extends Error {}

/**
 * Runs a program with no shell. Its output may have the speech, so it is not
 * logged and does not go into the error.
 */
export function runProgram(
  program: string,
  args: string[],
  options: {
    timeoutMs: number;
    signal?: AbortSignal;
    onError?: (text: string) => void;
  },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: options.timeoutMs,
      killSignal: 'SIGKILL',
      signal: options.signal,
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (text: string) => options.onError?.(text));
    child.on('error', (err: NodeJS.ErrnoException) =>
      reject(new ProgramError(err.code ?? 'erro')),
    );
    child.on('close', (code) =>
      code === 0
        ? resolve()
        : reject(new ProgramError(`saiu com ${code ?? 'interrupção'}`)),
    );
  });
}
