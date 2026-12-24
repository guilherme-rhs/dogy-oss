import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Job, Queue, UnrecoverableError } from 'bullmq';
import { createHmac } from 'crypto';
import { InjectKysely } from 'nestjs-kysely';
import { fetch } from 'undici';
import { DogyAgents, RunsIn } from '@dogy/db/types/dogy.types';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import {
  EncryptionPurpose,
  EncryptionService,
} from '../../../integrations/encryption/encryption.service';
import { OutboundAgentFactory } from '../../../integrations/outbound/outbound-agent.factory';
import { OutboundUrlError } from '../../../integrations/outbound/outbound-url.guard';
import { QueueJob, QueueName } from '../../../integrations/queue/constants';

const TIMEOUT_MS = 10_000;
// Waits 5 s, 10 s, 20 s... and gives up after about 10 minutes.
const ATTEMPTS = 8;
const FIRST_WAIT_MS = 5_000;

const PREFIX = 'DOGY_WEBHOOK_AGENT_';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

export interface AgentHook {
  /** The end of the names in .env, like TONIN. */
  label: string;
  agentId: string;
  url: string;
  secret: string;
}

export interface AgentCall {
  spaceId: string;
  messageId: string;
  agentId: string;
  occurredAt: string;
}

/** Http only for a program on this computer, and the guard may still refuse it. */
export const isSafeUrl = (value: string) => {
  try {
    const { protocol, hostname, username, password } = new URL(value);
    if (username || password) return false;
    return (
      protocol === 'https:' ||
      (protocol === 'http:' && LOOPBACK.includes(hostname))
    );
  } catch {
    return false;
  }
};

/** Reads the DOGY_WEBHOOK_* variables. A problem names the variable, never its value. */
export function readHooks(env: NodeJS.ProcessEnv) {
  const hooks = new Map<string, AgentHook>();
  const problems: string[] = [];
  for (const name of Object.keys(env).filter((key) => key.startsWith(PREFIX))) {
    const label = name.slice(PREFIX.length);
    const agentId = env[name]?.trim().toLowerCase();
    const url = env[`DOGY_WEBHOOK_URL_${label}`]?.trim() ?? '';
    const secret = env[`DOGY_WEBHOOK_SECRET_${label}`]?.trim() ?? '';
    if (!agentId) continue;
    if (!UUID.test(agentId)) {
      problems.push(`${name} is not the id of an agent`);
    } else if (!isSafeUrl(url)) {
      problems.push(`DOGY_WEBHOOK_URL_${label} needs an https address`);
    } else {
      if (!secret) problems.push(`DOGY_WEBHOOK_SECRET_${label} is empty`);
      hooks.set(agentId, { label, agentId, url, secret });
    }
  }
  return { hooks, problems };
}

export const sign = (
  secret: string,
  timestamp: string,
  deliveryId: string,
  body: string,
) =>
  `sha256=${createHmac('sha256', secret)
    .update(`${timestamp}.${deliveryId}.${body}`)
    .digest('hex')}`;

/**
 * Tells the program of an agent, at the address that its owner saved on the
 * screen, that somebody called it in a room. Only ids go out: the program reads
 * the text by MCP. The variables of .env serve an agent with no saved address.
 */
@Injectable()
@Processor(QueueName.AGENT_WEBHOOK_QUEUE, { concurrency: 5 })
export class AgentWebhookService
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(AgentWebhookService.name);
  private readonly hooks: Map<string, AgentHook>;
  private readonly problems: string[];

  constructor(
    @InjectQueue(QueueName.AGENT_WEBHOOK_QUEUE) private readonly queue: Queue,
    @InjectKysely() private readonly db: KyselyDB,
    private readonly encryption: EncryptionService,
    private readonly outbound: OutboundAgentFactory,
  ) {
    super();
    ({ hooks: this.hooks, problems: this.problems } = readHooks(process.env));
  }

  onApplicationBootstrap() {
    for (const problem of this.problems) {
      this.logger.warn(`Agent webhook is off: ${problem}`);
    }
    for (const { label, secret } of this.hooks.values()) {
      if (secret) this.logger.log(`Agent webhook ${label} is on`);
    }
  }

  /** The agent starts by itself when somebody calls it. */
  isOn(agent: {
    id: string;
    autoReply: boolean;
    webhookUrl: string | null;
    runsIn: RunsIn;
  }) {
    // Dogy runs this one: a notice would give two answers.
    if (agent.runsIn === 'interno') return false;
    return agent.webhookUrl
      ? agent.autoReply
      : !!this.hooks.get(agent.id)?.secret;
  }

  /** Does not wait: the message is already saved, and a failure here must not reach it. */
  call(spaceId: string, messageId: string, agentIds: string[]) {
    if (!agentIds.length) return;
    this.enqueue(spaceId, messageId, agentIds).catch((err) =>
      this.logger.error(`Could not queue the call of an agent: ${err}`),
    );
  }

  private async enqueue(
    spaceId: string,
    messageId: string,
    agentIds: string[],
  ) {
    const occurredAt = new Date().toISOString();
    const agents = await this.db
      .selectFrom('dogyAgents')
      .select(['id', 'autoReply', 'webhookUrl', 'runsIn'])
      .where('id', 'in', agentIds)
      .execute();
    for (const agent of agents) {
      const hook = this.hooks.get(agent.id);
      if (!agent.webhookUrl && hook && !hook.secret) {
        this.logger.warn(
          `Did not tell ${hook.label} about message ${messageId}: DOGY_WEBHOOK_SECRET_${hook.label} is empty`,
        );
      }
      if (!this.isOn(agent)) continue;
      const data: AgentCall = {
        spaceId,
        messageId,
        agentId: agent.id,
        occurredAt,
      };
      await this.queue.add(QueueJob.AGENT_CALLED, data, {
        jobId: `${messageId}-${agent.id}`,
        attempts: ATTEMPTS,
        backoff: { type: 'exponential', delay: FIRST_WAIT_MS },
      });
    }
  }

  /** Read again in every attempt: the owner may have changed or removed it. */
  private async findHook(agentId: string) {
    const agent = await this.db
      .selectFrom('dogyAgents')
      .select(['id', 'autoReply', 'webhookUrl', 'webhookSecret', 'runsIn'])
      .where('id', '=', agentId)
      .where('deletedAt', 'is', null)
      .where('disabledAt', 'is', null)
      .executeTakeFirst();
    if (!agent || !this.isOn(agent)) return null;
    if (!agent.webhookUrl) return this.hooks.get(agentId);
    return {
      label: `agent ${agentId}`,
      url: agent.webhookUrl,
      secret: this.encryption.decrypt(
        agent.webhookSecret,
        EncryptionPurpose.AGENT_WEBHOOKS,
      ),
    };
  }

  /** The owner sees it on the screen, next to the agent. */
  private async setError(
    agentId: string,
    url: string,
    error: DogyAgents['webhookError'],
  ) {
    await this.db
      .updateTable('dogyAgents')
      .set({ webhookError: error })
      .where('id', '=', agentId)
      // Not about an address that the owner saved in the meantime.
      .where('webhookUrl', '=', url)
      .where('webhookError', 'is distinct from', error)
      .execute();
  }

  async process({ data, attemptsMade }: Job<AgentCall>) {
    const hook = await this.findHook(data.agentId);
    if (!hook) {
      throw new UnrecoverableError('The agent has no webhook any more');
    }
    const about = `${hook.label} about message ${data.messageId}`;
    const attempt = `attempt ${attemptsMade + 1} of ${ATTEMPTS}`;

    // The same bytes and the same delivery id in every attempt.
    const body = JSON.stringify({
      type: 'dogy.mencao',
      occurredAt: data.occurredAt,
      data: {
        espaco_id: data.spaceId,
        mensagem_id: data.messageId,
        agente: data.agentId,
      },
    });

    let status: number;
    try {
      status = await this.post(hook.url, hook.secret, data.messageId, body);
    } catch (err) {
      // The message of the error may have the address: only its name is written.
      this.logger.warn(
        `Could not reach ${about}, ${attempt}: ${(err as Error).name}`,
      );
      const isRefused = err instanceof OutboundUrlError && !err.retryable;
      if (isRefused || attemptsMade + 1 >= ATTEMPTS) {
        await this.setError(
          data.agentId,
          hook.url,
          isRefused ? 'recusado' : 'sem_resposta',
        );
      }
      throw isRefused
        ? new UnrecoverableError('Refused address')
        : new Error('No answer');
    }

    if (status >= 200 && status < 300) {
      this.logger.log(`Told ${about}: ${status}`);
      await this.setError(data.agentId, hook.url, null);
      return;
    }
    if (status === 408 || status === 429 || status >= 500) {
      this.logger.warn(`${about} answered ${status}, ${attempt}`);
      if (attemptsMade + 1 >= ATTEMPTS) {
        await this.setError(data.agentId, hook.url, 'sem_resposta');
      }
      throw new Error(String(status));
    }
    this.logger.error(
      `Gave up telling ${about}: ${status}${status === 401 ? ', wrong signature' : ''}`,
    );
    await this.setError(
      data.agentId,
      hook.url,
      status === 401 ? 'assinatura' : 'recusado',
    );
    throw new UnrecoverableError(String(status));
  }

  private async post(
    url: string,
    secret: string,
    deliveryId: string,
    body: string,
  ) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const { dispatcher, release } = await this.outbound.lease(url, undefined, {
      viaProxy: true,
    });
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-openbot-timestamp': timestamp,
          'x-openbot-delivery-id': deliveryId,
          'x-openbot-signature': sign(secret, timestamp, deliveryId, body),
        },
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        dispatcher,
      });
      await response.body?.cancel();
      return response.status;
    } finally {
      await release();
    }
  }
}
