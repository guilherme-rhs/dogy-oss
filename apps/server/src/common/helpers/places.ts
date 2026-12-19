import { ServiceUnavailableException } from '@nestjs/common';

export interface PlacesOptions {
  /** Requests that run at the same time. */
  total: number;
  perPerson: number;
  waitingPerPerson: number;
  waiting: number;
  maxWaitMs: number;
}

interface Waiting {
  who: string;
  enter: (leave: () => void) => void;
}

const BUSY =
  'O Dogy está com muitos pedidos grandes agora. Tente de novo em instantes.';

/**
 * A place is taken before a page is loaded, so a burst of requests for large
 * pages waits outside, and not in the memory of the server. People take turns:
 * nobody waits behind all the requests of another person.
 */
export class Places {
  private waiting: Waiting[] = [];
  private readonly inside = new Map<string, number>();
  /** When each person entered for the last time. */
  private readonly turns = new Map<string, number>();
  private turn = 0;
  private used = 0;

  constructor(private readonly options: PlacesOptions) {}

  /** Gives the function that returns the place. */
  enter(who: string, signal?: AbortSignal): Promise<() => void> {
    return new Promise((resolve, reject) => {
      const { waiting, waitingPerPerson, maxWaitMs } = this.options;
      const own = this.waiting.filter((other) => other.who === who).length;
      if (this.waiting.length >= waiting || own >= waitingPerPerson) {
        return reject(new ServiceUnavailableException(BUSY));
      }
      const giveUp = () => {
        this.waiting = this.waiting.filter((other) => other !== request);
        stopWaiting();
        reject(new ServiceUnavailableException(BUSY));
      };
      const timer = setTimeout(giveUp, maxWaitMs);
      const stopWaiting = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', giveUp);
      };
      const request: Waiting = {
        who,
        enter: (leave) => {
          stopWaiting();
          resolve(leave);
        },
      };
      this.waiting.push(request);
      signal?.addEventListener('abort', giveUp);
      if (signal?.aborted) return giveUp();
      this.next();
    });
  }

  async run<T>(who: string, work: () => Promise<T>): Promise<T> {
    const leave = await this.enter(who);
    try {
      return await work();
    } finally {
      leave();
    }
  }

  private next() {
    const { total, perPerson } = this.options;
    while (this.used < total) {
      const lastTurn = ({ who }: Waiting) => this.turns.get(who) ?? 0;
      let request: Waiting;
      for (const other of this.waiting) {
        if ((this.inside.get(other.who) ?? 0) >= perPerson) continue;
        if (!request || lastTurn(other) < lastTurn(request)) request = other;
      }
      if (!request) return;
      const { who } = request;
      this.waiting = this.waiting.filter((other) => other !== request);
      this.turns.set(who, ++this.turn);
      this.used++;
      this.inside.set(who, (this.inside.get(who) ?? 0) + 1);
      let left = false;
      request.enter(() => {
        if (left) return;
        left = true;
        this.used--;
        const own = this.inside.get(who) - 1;
        if (own > 0) this.inside.set(who, own);
        else this.inside.delete(who);
        if (this.used === 0 && this.waiting.length === 0) this.turns.clear();
        this.next();
      });
    }
  }
}
