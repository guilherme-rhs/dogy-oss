// Dogy Gestão: how far a project or a feature is, and which feature is the
// one being worked on now.

/** The status of a finished work item. */
export const DONE_STATUS = 'feito';

/** Statuses of work in progress: the "Em andamento" column. */
export const ACTIVE_STATUSES: readonly string[] = ['fazendo'];

export interface ProgressItem {
  status: string;
  featureId: string | null;
}

export interface Progress {
  total: number;
  done: number;
  /** Finished items over all items, rounded down, from 0 to 100. */
  percent: number;
  /** Items in progress. */
  active: number;
}

export function progressOf(items: ProgressItem[]): Progress {
  const total = items.length;
  const done = items.filter((item) => item.status === DONE_STATUS).length;
  const active = items.filter((item) =>
    ACTIVE_STATUSES.includes(item.status),
  ).length;
  return {
    total,
    done,
    percent: total ? Math.floor((done * 100) / total) : 0,
    active,
  };
}

/**
 * The feature with the most work in progress. A tie goes to the first
 * feature in order. Null when nothing is in progress.
 */
export function currentFeatureId(
  featureIds: string[],
  items: ProgressItem[],
): string | null {
  let best: string | null = null;
  let bestCount = 0;
  for (const id of featureIds) {
    const count = items.filter(
      (item) => item.featureId === id && ACTIVE_STATUSES.includes(item.status),
    ).length;
    if (count > bestCount) {
      best = id;
      bestCount = count;
    }
  }
  return best;
}
