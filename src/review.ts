// ---------------------------------------------------------------------------
// Spaced repetition review queue — Package 7
// Pure module: no DOM, no localStorage. Callers pass today as a date key.
// ---------------------------------------------------------------------------

import type { GameId } from "./lib";

/** A single entry in the review queue. */
export interface ReviewEntry {
  game: GameId;
  itemId: string;
  /** Current stage index into INTERVALS. */
  stage: number;
  /** UTC date key when this item is next due. */
  due: string;
  /** UTC date key when this item was last missed. */
  missedOn: string;
}

/** The spaced repetition intervals in days, indexed by stage. */
export const INTERVALS = [1, 3, 7, 30] as const;

/** Maximum number of entries stored in the queue. Oldest missedOn is dropped first. */
export const MAX_QUEUE_SIZE = 200;

/** Free users may review at most this many items per day. */
export const FREE_DAILY_LIMIT = 5;

// ---------------------------------------------------------------------------
// Date helpers (pure; no Date construction, only string arithmetic on keys)
// ---------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDateKey = (value: unknown): value is string =>
  typeof value === "string" && DATE_RE.test(value);

/** Add `days` to a YYYY-MM-DD key and return a new key. */
export function addDays(dateKey: string, days: number): string {
  const d = new Date(dateKey + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return y + "-" + m + "-" + dd;
}

// ---------------------------------------------------------------------------
// Queue operations
// ---------------------------------------------------------------------------

const entryKey = (e: { game: string; itemId: string }): string =>
  e.game + "|" + e.itemId;

/**
 * Record one or more missed items into the queue.
 * A new miss enters at stage 0 due tomorrow.
 * A miss for an item already queued resets it to stage 0 due tomorrow
 * and updates missedOn.
 */
export function recordMissed(
  queue: readonly ReviewEntry[],
  missed: readonly { game: GameId; itemId: string }[],
  today: string
): ReviewEntry[] {
  const map = new Map<string, ReviewEntry>();
  for (const e of queue) map.set(entryKey(e), { ...e });
  const tomorrow = addDays(today, 1);
  for (const m of missed) {
    map.set(entryKey(m), {
      game: m.game,
      itemId: m.itemId,
      stage: 0,
      due: tomorrow,
      missedOn: today,
    });
  }
  return capQueue([...map.values()]);
}

/** Items due on or before today, ordered by due (earliest first) then missedOn (earliest first). */
export function dueItems(
  queue: readonly ReviewEntry[],
  today: string
): ReviewEntry[] {
  return queue
    .filter((e) => e.due <= today)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.missedOn < b.missedOn ? -1 : a.missedOn > b.missedOn ? 1 : 0));
}

/**
 * Apply the outcome of a single review.
 * Correct: advance stage by one; if already at the last stage, clear from queue.
 * Wrong: reset to stage 0, due tomorrow.
 * Returns the updated queue.
 */
export function applyReviewOutcome(
  queue: readonly ReviewEntry[],
  entry: ReviewEntry,
  correct: boolean,
  today: string
): ReviewEntry[] {
  const key = entryKey(entry);
  if (correct) {
    const nextStage = entry.stage + 1;
    if (nextStage >= INTERVALS.length) {
      // Cleared: remove from queue.
      return queue.filter((e) => entryKey(e) !== key);
    }
    return queue.map((e) =>
      entryKey(e) === key
        ? { ...e, stage: nextStage, due: addDays(today, INTERVALS[nextStage]) }
        : e
    );
  }
  // Wrong: back to stage 0, due tomorrow.
  const tomorrow = addDays(today, 1);
  return queue.map((e) =>
    entryKey(e) === key ? { ...e, stage: 0, due: tomorrow, missedOn: today } : e
  );
}

// ---------------------------------------------------------------------------
// Daily allowance — persisted as ReviewServed on PlayerData
// ---------------------------------------------------------------------------

/** Served counts, keyed by date. Only today's key matters; older ones age out. */
export interface ReviewServed {
  [dateKey: string]: number;
}

export function servedToday(served: ReviewServed, today: string): number {
  return served[today] ?? 0;
}

export function incrementServed(served: ReviewServed, today: string): ReviewServed {
  // Only keep today's count; older keys are stale and dropped.
  return { [today]: (served[today] ?? 0) + 1 };
}

export function remainingToday(
  served: ReviewServed,
  today: string,
  pro: boolean
): number {
  if (pro) return Infinity;
  return Math.max(0, FREE_DAILY_LIMIT - servedToday(served, today));
}

/**
 * Validate a persisted ReviewServed value.
 * Keeps only entries whose key is a valid date key and whose value is
 * a non-negative integer. Only today's key is worth keeping; older ones
 * are dropped so the object never grows.
 */
export function cleanServed(value: unknown, today: string): ReviewServed {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const count = raw[today];
  if (typeof count === "number" && Number.isInteger(count) && count > 0 && isDateKey(today)) {
    return { [today]: count };
  }
  return {};
}

// ---------------------------------------------------------------------------
// Validation (matches the frozenDays pattern in loadPlayer)
// ---------------------------------------------------------------------------

const KNOWN_REVIEW_GAMES = new Set<string>(["diagnosis", "trivia"]);

export function cleanQueue(value: unknown): ReviewEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const entries: ReviewEntry[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    if (typeof e.game !== "string" || !KNOWN_REVIEW_GAMES.has(e.game)) continue;
    if (typeof e.itemId !== "string" || e.itemId.length === 0) continue;
    if (typeof e.stage !== "number" || !Number.isInteger(e.stage) || e.stage < 0 || e.stage >= INTERVALS.length) continue;
    if (!isDateKey(e.due)) continue;
    if (!isDateKey(e.missedOn)) continue;
    const key = e.game + "|" + e.itemId;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      game: e.game as GameId,
      itemId: e.itemId as string,
      stage: e.stage as number,
      due: e.due as string,
      missedOn: e.missedOn as string,
    });
  }
  return capQueue(entries);
}

function capQueue(entries: ReviewEntry[]): ReviewEntry[] {
  if (entries.length <= MAX_QUEUE_SIZE) return entries;
  // Drop the oldest missedOn first.
  entries.sort((a, b) => (a.missedOn < b.missedOn ? -1 : a.missedOn > b.missedOn ? 1 : 0));
  return entries.slice(entries.length - MAX_QUEUE_SIZE);
}

// ---------------------------------------------------------------------------
// Merge for cross-device sync (reconciliation D)
// ---------------------------------------------------------------------------

/**
 * Union two queues by (game, itemId). For each key, keep the entry
 * further along: higher stage wins; on a tie the later due wins;
 * on a further tie the later missedOn wins.
 */
export function mergeQueues(
  local: readonly ReviewEntry[],
  remote: readonly ReviewEntry[]
): ReviewEntry[] {
  const map = new Map<string, ReviewEntry>();
  for (const e of local) map.set(entryKey(e), { ...e });
  for (const e of remote) {
    const key = entryKey(e);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...e });
    } else if (
      e.stage > existing.stage ||
      (e.stage === existing.stage && e.due > existing.due) ||
      (e.stage === existing.stage && e.due === existing.due && e.missedOn > existing.missedOn)
    ) {
      map.set(key, { ...e });
    }
  }
  return capQueue([...map.values()]);
}
