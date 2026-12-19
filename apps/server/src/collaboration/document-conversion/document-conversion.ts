import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ChildProcess, fork } from 'node:child_process';
import { extname, join } from 'node:path';
import type { PageImport } from '../../integrations/import/utils/import-page';

export interface Conversion {
  kind:
    | 'markdown-to-json'
    | 'html-to-json'
    | 'markdown-to-html'
    | 'json-to-markdown'
    | 'json-to-html'
    | 'export-markdown'
    | 'export-html'
    | 'import-page';
  /** Text. A document goes as JSON text. */
  input: string;
  template?: boolean;
  /** Only for 'import-page'. */
  page?: PageImport;
}

interface Job {
  conversion: Conversion;
  /** The person who asked. Nobody may take the place of the others. */
  who: string;
  resolve: (output: any) => void;
  reject: (error: Error) => void;
}

interface PoolOptions {
  size: number;
  limitMs: number;
  waitingPerPerson: number;
  waiting: number;
}

const TEXT_TOO_HARD =
  'O texto é longo ou irregular demais para converter. Nada foi gravado. Divida em partes menores.';
export const PAGE_TOO_BIG =
  'A página é grande demais para virar texto. Ela continua inteira e abre normalmente na tela.';
const BUSY =
  'O Dogy está convertendo outros textos. Tente de novo em instantes.';
const START_MS = 60_000;
const IDLE_MS = 5 * 60_000;
// Enough to read and export a list of 40 thousand items.
const MEMORY_MB = 768;

const extension = extname(__filename);
const workerFile = join(__dirname, `document.worker${extension}`);
// The tests run the TypeScript source, which Node cannot load by itself.
const loaders =
  extension === '.ts'
    ? [
        '--require',
        'ts-node/register/transpile-only',
        '--require',
        'tsconfig-paths/register',
      ]
    : [];
// The process reads text that anyone can send, so it gets no password or key.
const ENVIRONMENT =
  /^(PATH|SystemRoot|windir|TEMP|TMP|TMPDIR|HOME|USERPROFILE|NODE_ENV|TZ|LANG|LC_ALL)$/i;

const running = new Set<ChildProcess>();
process.once('exit', () => running.forEach((child) => child.kill('SIGKILL')));

function startProcess(): ChildProcess {
  const child = fork(workerFile, [], {
    execArgv: [`--max-old-space-size=${MEMORY_MB}`, ...loaders],
    env: Object.fromEntries(
      Object.entries(process.env).filter(([name]) => ENVIRONMENT.test(name)),
    ),
    serialization: 'advanced',
    // What it would print of a lack of memory is already in the answer.
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
  } as Parameters<typeof fork>[2]);
  running.add(child);
  child.once('exit', () => running.delete(child));
  return child;
}

const failure = ({ conversion }: Job) =>
  new BadRequestException(
    /^(json|export)-/.test(conversion.kind) ? PAGE_TOO_BIG : TEXT_TOO_HARD,
  );

/**
 * One process, which converts one text at a time. It is not a thread: when a
 * thread runs out of memory, the whole server can end with it.
 */
class Converter {
  private child: ChildProcess;
  private job: Job;
  private timer: NodeJS.Timeout;
  private isReady = false;

  constructor(
    private readonly limitMs: number,
    private readonly onFree: () => void,
  ) {}

  get isFree() {
    return !this.job;
  }

  get who() {
    return this.job?.who;
  }

  run(job: Job) {
    this.job = job;
    clearTimeout(this.timer);
    if (!this.child) this.start();
    // The server must wait for a running conversion, but not for an idle process.
    this.child.ref();
    this.child.channel?.ref();
    if (this.isReady) this.send();
  }

  private start() {
    const child = startProcess();
    this.child = child;
    this.watch(START_MS);
    child.on('message', (message: any) => {
      if (child !== this.child) return;
      if (message === 'ready') {
        this.isReady = true;
        this.send();
      } else if (message.error !== undefined) {
        this.finish((job) =>
          job.reject(message.tooHard ? failure(job) : new Error(message.error)),
        );
      } else {
        this.finish(({ resolve }) => resolve(JSON.parse(message.output)));
      }
    });
    // Out of memory, or it could not start.
    const onDeath = () => {
      if (child === this.child) this.stop();
    };
    child.on('error', onDeath);
    child.on('exit', onDeath);
  }

  private send() {
    this.watch(this.limitMs);
    // A process that just ended answers with its exit.
    this.child.send(this.job.conversion, () => undefined);
  }

  private watch(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.stop(), ms);
  }

  /** Only the end of the process interrupts a conversion that does not yield. */
  private stop() {
    const { child, isReady } = this;
    clearTimeout(this.timer);
    this.child = undefined;
    this.isReady = false;
    child.kill('SIGKILL');
    if (!this.job) return;
    const error = isReady
      ? failure(this.job)
      : new ServiceUnavailableException(BUSY);
    this.finish(({ reject }) => reject(error));
  }

  private finish(settle: (job: Job) => void) {
    clearTimeout(this.timer);
    const { job } = this;
    this.job = undefined;
    if (this.child) {
      this.child.unref();
      this.child.channel?.unref();
      this.timer = setTimeout(() => this.stop(), IDLE_MS);
      this.timer.unref();
    }
    settle(job);
    this.onFree();
  }
}

/**
 * Converts outside the server, so a slow text never stops it. Each person has
 * one conversion at a time, and the others do not wait behind that person.
 */
export class ConversionPool {
  private waiting: Job[] = [];
  private readonly converters: Converter[];

  constructor(private readonly options: PoolOptions) {
    this.converters = Array.from(
      { length: options.size },
      () => new Converter(options.limitMs, () => this.next()),
    );
  }

  convert(conversion: Conversion, who: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const { waiting, waitingPerPerson } = this.options;
      const own = this.waiting.filter((job) => job.who === who).length;
      if (this.waiting.length >= waiting || own >= waitingPerPerson) {
        return reject(new ServiceUnavailableException(BUSY));
      }
      this.waiting.push({ conversion, who, resolve, reject });
      this.next();
    });
  }

  private next() {
    const converter = this.converters.find(({ isFree }) => isFree);
    if (!converter) return;
    const busy = this.converters.map(({ who }) => who);
    const index = this.waiting.findIndex(({ who }) => !busy.includes(who));
    if (index < 0) return;
    const [job] = this.waiting.splice(index, 1);
    // The next text of this person goes behind the first one of the others.
    this.waiting = [
      ...this.waiting.filter(({ who }) => who !== job.who),
      ...this.waiting.filter(({ who }) => who === job.who),
    ];
    converter.run(job);
    this.next();
  }
}

const pages = new ConversionPool({
  size: 2,
  limitMs: 5_000,
  waitingPerPerson: 20,
  waiting: 200,
});
// A file may be large, and nobody waits for it to write on the screen.
const files = new ConversionPool({
  size: 2,
  limitMs: 30_000,
  waitingPerPerson: 50,
  waiting: 200,
});

export const convertDocument = (conversion: Conversion, who: string) =>
  pages.convert(conversion, who);
export const convertFile = (conversion: Conversion, who: string) =>
  files.convert(conversion, who);

/** The text of a page that already exists. */
export const pageToText = (
  content: unknown,
  format: 'markdown' | 'html',
  who: string,
): Promise<string> =>
  convertDocument(
    { kind: `json-to-${format}`, input: JSON.stringify(content) },
    who,
  );
