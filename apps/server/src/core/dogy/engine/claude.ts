import { ChildProcess, spawn } from 'child_process';
import { existsSync } from 'fs';
import { mkdir, mkdtemp, rm } from 'fs/promises';
import { createRequire } from 'module';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { DogyTool } from '../mcp/mcp-tools.service';

// The Claude Agent SDK is not free software, so Dogy does not carry it: who
// wants the engine installs it in the "motor" folder, and all else works
// without it. These are the parts of its types (0.3.357) that are used here.

interface SdkMessage {
  type: string;
  subtype?: string;
  // system, init
  tools?: string[];
  apiKeySource?: string;
  // assistant
  error?: string;
  // rate_limit_event
  rate_limit_info?: {
    status: 'allowed' | 'allowed_warning' | 'rejected';
    resetsAt?: number;
    isUsingOverage?: boolean;
    overageInUse?: boolean;
  };
  // result
  is_error?: boolean;
  num_turns?: number;
  result?: string;
}

interface SdkQuery extends AsyncIterable<SdkMessage> {
  accountInfo(): Promise<{
    subscriptionType?: string;
    apiKeySource?: string;
    apiProvider?: string;
  }>;
  close(): void;
}

export interface Sdk {
  query(input: {
    prompt: string | AsyncIterable<never>;
    options: Record<string, unknown>;
  }): SdkQuery;
  tool(
    name: string,
    description: string,
    shape: DogyTool['shape'],
    run: DogyTool['run'],
    extras?: { annotations?: DogyTool['annotations'] },
  ): unknown;
  createSdkMcpServer(input: {
    name: string;
    version: string;
    tools: unknown[];
  }): unknown;
}

/** `dir` is the folder of the login made by Dogy; without it, the login of this computer. */
export type Credential =
  | { kind: 'login'; dir?: string }
  | { kind: 'chave'; key: string };

export type SessionEnd =
  | { kind: 'feito'; text: string; turns: number }
  | { kind: 'limite'; resetsAt: Date | null; turns: number }
  | { kind: 'conta' | 'voltas' | 'falha'; turns: number; reason?: string };

const SERVER = 'dogy';
export const MAX_TURNS = 25;
const ACCOUNT_WAIT_MS = 20_000;
const PACKAGE = '@anthropic-ai/claude-agent-sdk';

/** The only variables that the session gets: no key, secret or database of Dogy. */
const KEPT_ENV = [
  'PATH',
  'PATHEXT',
  'HOME',
  'USER',
  'LANG',
  'TMPDIR',
  'TEMP',
  'TMP',
  'XDG_CONFIG_HOME',
  'SystemRoot',
  'SystemDrive',
  'windir',
  'ComSpec',
  'USERPROFILE',
  'USERNAME',
  'HOMEDRIVE',
  'HOMEPATH',
  'APPDATA',
  'LOCALAPPDATA',
  'ProgramData',
  'ProgramFiles',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'NODE_EXTRA_CA_CERTS',
];

export const cleanEnv = (
  env: NodeJS.ProcessEnv,
  more: Record<string, string> = {},
): Record<string, string> => ({
  ...Object.fromEntries(
    KEPT_ENV.filter((name) => env[name]).map((name) => [name, env[name]]),
  ),
  DISABLE_AUTOUPDATER: '1',
  ...more,
});

const motorDir = () =>
  process.env.DOGY_MOTOR_DIR || resolve(__dirname, '../../../../../../motor');

export const isInstalled = () =>
  existsSync(join(motorDir(), 'node_modules', PACKAGE, 'package.json'));

/**
 * The account that the person connected with the button of Dogy. Only Claude
 * Code reads and writes here: Dogy never opens the files. It is apart from the
 * login of this computer, so to disconnect one leaves the other alone.
 */
export const accountDir = () => join(motorDir(), 'conta');

/** The official program that comes with the SDK, not changed. */
function startProgram(args: string[]): ChildProcess {
  const name = `${PACKAGE}-${process.platform}-${process.arch}`;
  const file = process.platform === 'win32' ? 'claude.exe' : 'claude';
  return spawn(join(motorDir(), 'node_modules', name, file), args, {
    cwd: motorDir(),
    env: cleanEnv(process.env, { CLAUDE_CONFIG_DIR: accountDir() }),
    windowsHide: true,
    // What it writes has the address of the login: nobody keeps it.
    stdio: 'ignore',
  });
}

/** Opens the page of Anthropic in the browser of this computer. */
export const startLogin = () => startProgram(['auth', 'login', '--claudeai']);

export const startLogout = () => startProgram(['auth', 'logout']);

const loadSdk = (): Sdk =>
  createRequire(join(motorDir(), 'package.json'))(PACKAGE);

/** Seconds or milliseconds, whichever the program sends. */
const toDate = (value?: number) =>
  value ? new Date(value < 1e12 ? value * 1000 : value) : null;

const ACCOUNT_ERRORS = [
  'authentication_failed',
  'oauth_org_not_allowed',
  'account_on_hold',
  'verification_required',
  'billing_error',
];

/** Runs `work` with options that leave Claude with nothing of this computer. */
async function isolated<T>(
  credential: Credential,
  work: (options: Record<string, unknown>) => Promise<T>,
) {
  // Always the same empty folder: the login keeps a note for each folder.
  const cwd = join(tmpdir(), 'dogy-motor');
  await mkdir(cwd, { recursive: true });
  // With a key, a settings folder of its own, so that the login of this
  // computer never answers for another person.
  const config =
    credential.kind === 'chave'
      ? await mkdtemp(join(tmpdir(), 'dogy-motor-conta-'))
      : null;
  try {
    return await work({
      cwd,
      env: cleanEnv(
        process.env,
        credential.kind === 'chave'
          ? { CLAUDE_CONFIG_DIR: config, ANTHROPIC_API_KEY: credential.key }
          : credential.dir
            ? { CLAUDE_CONFIG_DIR: credential.dir }
            : {},
      ),
      // No shell, no files, no web, and no settings or memory of the person.
      tools: [],
      settingSources: [],
      strictMcpConfig: true,
      permissionMode: 'dontAsk',
      persistSession: false,
      stderr: () => {},
    });
  } finally {
    if (config) {
      await rm(config, { recursive: true, force: true, maxRetries: 5 }).catch(
        () => {},
      );
    }
  }
}

/** The plan of a login, or null. It asks Claude nothing. */
export async function readLogin(
  dir?: string,
): Promise<{ plan: string } | null> {
  return isolated({ kind: 'login', dir }, async (options) => {
    const abortController = new AbortController();
    let finish: () => void;
    const finished = new Promise<void>((done) => (finish = done));
    const query = loadSdk().query({
      // eslint-disable-next-line require-yield
      prompt: (async function* () {
        await finished;
      })(),
      options: { ...options, abortController },
    });
    let timer: NodeJS.Timeout;
    try {
      const account = await Promise.race([
        query.accountInfo(),
        new Promise<never>((_, fail) => {
          timer = setTimeout(
            () => fail(new Error('No answer')),
            ACCOUNT_WAIT_MS,
          );
        }),
      ]);
      // A login that pays by use is not a plan, and is not used.
      return account.subscriptionType && !account.apiKeySource
        ? { plan: account.subscriptionType }
        : null;
    } finally {
      clearTimeout(timer);
      finish();
      abortController.abort();
      query.close();
    }
  });
}

/** One session of Claude that has only the tools given here. */
export function runSession({
  credential,
  system,
  prompt,
  tools,
  abortController,
}: {
  credential: Credential;
  system: string;
  prompt: string;
  tools: DogyTool[];
  abortController: AbortController;
}): Promise<SessionEnd> {
  return isolated(credential, async (options) => {
    const sdk = loadSdk();
    const query = sdk.query({
      prompt,
      options: {
        ...options,
        systemPrompt: system,
        model: process.env.DOGY_MOTOR_MODELO || 'sonnet',
        maxTurns: MAX_TURNS,
        abortController,
        allowedTools: [`mcp__${SERVER}__*`],
        mcpServers: {
          [SERVER]: sdk.createSdkMcpServer({
            name: SERVER,
            version: '1.0.0',
            tools: tools.map((tool) =>
              sdk.tool(tool.name, tool.description, tool.shape, tool.run, {
                annotations: tool.annotations,
              }),
            ),
          }),
        },
      },
    });
    let problem: string | undefined;
    let resetsAt: Date | null = null;
    try {
      for await (const message of query) {
        if (message.type === 'system' && message.subtype === 'init') {
          const strange = message.tools?.some(
            (name) => !name.startsWith(`mcp__${SERVER}__`),
          );
          if (strange) return { kind: 'falha', turns: 0, reason: 'tools' };
          const source = message.apiKeySource;
          if (credential.kind === 'login' && source && source !== 'none') {
            return { kind: 'conta', turns: 0, reason: 'paid key' };
          }
        }
        if (message.type === 'rate_limit_event') {
          const info = message.rate_limit_info;
          resetsAt = toDate(info.resetsAt) ?? resetsAt;
          // Extra use after the plan ends is charged apart: it stops too.
          const isExtra = info.isUsingOverage || info.overageInUse;
          if (
            info.status === 'rejected' ||
            (credential.kind === 'login' && isExtra)
          ) {
            return { kind: 'limite', resetsAt, turns: 0 };
          }
        }
        if (message.type === 'assistant' && message.error) {
          problem = message.error;
        }
        if (message.type === 'result') {
          const turns = message.num_turns ?? 0;
          if (message.subtype === 'success' && !message.is_error) {
            return { kind: 'feito', text: message.result ?? '', turns };
          }
          if (problem === 'rate_limit') {
            return { kind: 'limite', resetsAt, turns };
          }
          if (message.subtype === 'error_max_turns') {
            return { kind: 'voltas', turns };
          }
          return {
            kind: ACCOUNT_ERRORS.includes(problem) ? 'conta' : 'falha',
            turns,
            reason: problem ?? message.subtype,
          };
        }
      }
      return { kind: 'falha', turns: 0, reason: 'no result' };
    } finally {
      abortController.abort();
      query.close();
    }
  });
}
