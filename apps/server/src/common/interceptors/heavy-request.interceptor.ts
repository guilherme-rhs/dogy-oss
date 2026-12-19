import {
  CallHandler,
  ExecutionContext,
  mixin,
  NestInterceptor,
  Type,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { defer, finalize, from, Observable, switchMap } from 'rxjs';
import { Places } from '../helpers/places';

const queue = { waitingPerPerson: 500, waiting: 5_000, maxWaitMs: 60_000 };

/** Requests that load or save the content of a page. */
const pages = new Places({ ...queue, total: 4, perPerson: 2 });
/** The same, from anyone: visitors never take the place of the members. */
const publicPages = new Places({ ...queue, total: 2, perPerson: 1 });
/** A copy keeps a page and all its subpages in memory, so it runs alone. */
const copies = new Places({
  ...queue,
  total: 1,
  perPerson: 1,
  maxWaitMs: 120_000,
});
/** Import and export, which take longer. */
const files = new Places({
  total: 2,
  perPerson: 1,
  waitingPerPerson: 100,
  waiting: 500,
  maxWaitMs: 120_000,
});

function heavyRequest(
  places: Places,
  sendingMs: number,
): Type<NestInterceptor> {
  class HeavyRequestInterceptor implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
      const http = context.switchToHttp();
      const request = http.getRequest<FastifyRequest>();
      const { raw } = http.getResponse<FastifyReply>();
      const who = (request as any).user?.user?.id ?? request.ip;

      const gone = new AbortController();
      const onClose = () => gone.abort();
      raw.once('close', onClose);

      return defer(() => from(places.enter(who, gone.signal))).pipe(
        finalize(() => raw.off('close', onClose)),
        switchMap((leave) =>
          next.handle().pipe(
            finalize(() => {
              // The answer is in memory until it is sent. Someone who reads it
              // slowly does not keep the place.
              if (raw.destroyed || raw.writableFinished) return leave();
              const timer = setTimeout(leave, sendingMs);
              raw.once('close', () => {
                clearTimeout(timer);
                leave();
              });
            }),
          ),
        ),
      );
    }
  }
  return mixin(HeavyRequestInterceptor);
}

export const HeavyPage = heavyRequest(pages, 2_000);
export const HeavyCopy = heavyRequest(copies, 2_000);
export const HeavyPublicPage = heavyRequest(publicPages, 2_000);
export const HeavyFile = heavyRequest(files, 60_000);
