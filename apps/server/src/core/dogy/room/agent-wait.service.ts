import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { TokenAccess } from '../access-token/access-token.service';
import { RoomService } from './room.service';

const LOOK_MS = 2_000;
const CHECK_ACCESS_MS = 10_000;
const MAX_WAITS = 2;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

interface Waiting {
  messageIds: string[];
  decisionIds: string[];
}

/** Says if the same calls and answers still wait, without telling which. */
export const markOf = ({ messageIds, decisionIds }: Waiting) =>
  messageIds.length + decisionIds.length === 0
    ? ''
    : createHash('sha256')
        .update([...messageIds, '', ...decisionIds].join())
        .digest('hex')
        .slice(0, 32);

/** A call that stays open until someone calls the agent, or the time ends. */
@Injectable()
export class AgentWaitService {
  private readonly open = new Map<string, number>();

  constructor(private readonly room: RoomService) {}

  async wait(
    access: TokenAccess,
    options: {
      seconds: number;
      isGone: () => boolean;
      /** The access of this moment. Null, or an error, ends the wait. */
      refresh: () => Promise<TokenAccess | null>;
      kind: string;
      /** The mark of what the caller already knows: that ends no wait. */
      known?: string;
    },
  ) {
    const key = `${options.kind}:${access.agent.id}`;
    const count = this.open.get(key) ?? 0;
    if (count >= MAX_WAITS) {
      throw new BadRequestException(
        'Este agente já está esperando em outra chamada.',
      );
    }
    this.open.set(key, count + 1);
    try {
      const end = Date.now() + options.seconds * 1000;
      let checked = Date.now();
      let current = access;
      for (;;) {
        const found = await this.look(current);
        const left = end - Date.now();
        const isDone =
          !['', options.known ?? ''].includes(markOf(found)) || left <= 0;
        if (options.isGone()) return { access: current, ...found };
        if (isDone || Date.now() - checked >= CHECK_ACCESS_MS) {
          // Turned off while it waited: what was found stays here.
          const next = await options.refresh();
          if (!next?.agent) {
            throw new BadRequestException('O acesso deste agente acabou.');
          }
          checked = Date.now();
          current = next;
          if (isDone) {
            return { access: current, ...(await this.look(current)) };
          }
        }
        await sleep(Math.min(LOOK_MS, Math.max(0, left)));
      }
    } finally {
      const left = this.open.get(key) - 1;
      if (left > 0) this.open.set(key, left);
      else this.open.delete(key);
    }
  }

  private look(access: TokenAccess) {
    return this.room.waitingFor(access.agent.id, access.spaceIds);
  }
}
