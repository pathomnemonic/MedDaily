import type { GameResult } from "./storage";

const DAY = 86400000;
const parseDay = (key: string): number => Date.parse(key + "T00:00:00Z");
const dayKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** How many rounds were played on each calendar day. */
export function playsByDay(results: readonly GameResult[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of results) if (/^\d{4}-\d{2}-\d{2}$/.test(r.date)) map.set(r.date, (map.get(r.date) ?? 0) + 1);
  return map;
}

export interface CalendarDay { date: string; plays: number; future: boolean; today: boolean; frozen: boolean }
/** A grid of weeks (Monday first) ending with the week that contains `today`; each week is seven days. */
export function streakCalendar(results: readonly GameResult[], today: string, weeks = 12, frozenDays: readonly string[] = []): CalendarDay[][] {
  const plays = playsByDay(results);
  const frozen = new Set(frozenDays);
  const end = parseDay(today);
  const mondayOffset = (new Date(end).getUTCDay() + 6) % 7;
  const firstMonday = end - mondayOffset * DAY - (weeks - 1) * 7 * DAY;
  const grid: CalendarDay[][] = [];
  for (let w = 0; w < weeks; w++) {
    const week: CalendarDay[] = [];
    for (let d = 0; d < 7; d++) {
      const ms = firstMonday + (w * 7 + d) * DAY, date = dayKey(ms);
      week.push({ date, plays: plays.get(date) ?? 0, future: ms > end, today: date === today, frozen: frozen.has(date) });
    }
    grid.push(week);
  }
  return grid;
}

/** Longest run of consecutive kept days. Archive plays never count; a frozen day counts as kept. */
export function bestStreak(results: readonly GameResult[], frozenDays: readonly string[] = []): number {
  const kept = new Set<string>();
  for (const r of results) if (!r.archive && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) kept.add(r.date);
  for (const day of frozenDays) kept.add(day);
  const days = [...kept].map(parseDay).sort((a, b) => a - b);
  let best = 0, run = 0, prev = -Infinity;
  for (const d of days) { run = d - prev === DAY ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

/** Share of rounds finishing in each tenth of the possible score: [0-9%, 10-19%, ... 90-100%]. */
export function scoreDistribution(results: readonly GameResult[]): number[] {
  const buckets = Array<number>(10).fill(0);
  for (const r of results) {
    if (!(r.maxScore > 0)) continue;
    const pct = Math.max(0, Math.min(100, (r.score / r.maxScore) * 100));
    buckets[Math.min(9, Math.floor(pct / 10))]++;
  }
  return buckets;
}

/** Average score percentage per label (for example per game family) across the given results. */
export function averageByGroup(results: readonly GameResult[], groupOf: (game: string) => string | undefined): { group: string; rounds: number; average: number }[] {
  const acc = new Map<string, { n: number; sum: number }>();
  for (const r of results) {
    const g = groupOf(r.game);
    if (!g || !(r.maxScore > 0)) continue;
    const cur = acc.get(g) ?? { n: 0, sum: 0 };
    cur.n++; cur.sum += Math.max(0, Math.min(100, (r.score / r.maxScore) * 100));
    acc.set(g, cur);
  }
  return [...acc.entries()].map(([group, v]) => ({ group, rounds: v.n, average: Math.round(v.sum / v.n) })).sort((a, b) => b.average - a.average);
}

// ---------------------------------------------------------------------------
// Package 5 helpers
// ---------------------------------------------------------------------------

export interface FormatAccuracy {
  id: string;
  rounds: number;
  /** Average score/maxScore percentage, rounded. null when rounds is 0. */
  average: number | null;
}

/**
 * Per format accuracy for every supplied format id.
 * Formats with no rounds return { rounds: 0, average: null }.
 * Rounds with maxScore 0 are excluded (same rule as averageByGroup).
 */
export function perFormatAccuracy(
  results: readonly GameResult[],
  formatIds: readonly string[],
): FormatAccuracy[] {
  const acc = new Map<string, { n: number; sum: number }>();
  for (const id of formatIds) acc.set(id, { n: 0, sum: 0 });
  for (const r of results) {
    if (!(r.maxScore > 0)) continue;
    const cur = acc.get(r.game);
    if (!cur) continue;
    cur.n++;
    cur.sum += Math.max(0, Math.min(100, (r.score / r.maxScore) * 100));
  }
  return formatIds.map((id) => {
    const v = acc.get(id)!;
    return { id, rounds: v.n, average: v.n > 0 ? Math.round(v.sum / v.n) : null };
  });
}

export interface DailyAccuracy {
  date: string;
  /** Average accuracy for the day, rounded. null means no rounds that day (gap). */
  average: number | null;
}

/**
 * Daily average accuracy for each of the last `days` calendar days ending at
 * `today` (inclusive). Days with no scored rounds are gaps (average: null).
 */
export function dailyAccuracySeries(
  results: readonly GameResult[],
  days: number,
  today: string,
): DailyAccuracy[] {
  const acc = new Map<string, { n: number; sum: number }>();
  for (const r of results) {
    if (!(r.maxScore > 0)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    const cur = acc.get(r.date) ?? { n: 0, sum: 0 };
    cur.n++;
    cur.sum += Math.max(0, Math.min(100, (r.score / r.maxScore) * 100));
    acc.set(r.date, cur);
  }
  const end = parseDay(today);
  const out: DailyAccuracy[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = dayKey(end - i * DAY);
    const v = acc.get(date);
    out.push({ date, average: v ? Math.round(v.sum / v.n) : null });
  }
  return out;
}

export interface BestWorstSummary {
  best: { id: string; average: number; rounds: number } | null;
  worst: { id: string; average: number; rounds: number } | null;
  /** True when no format reached the minimum rounds and mostPlayed is returned instead. */
  fallback: boolean;
  mostPlayed: { id: string; rounds: number; average: number | null } | null;
}

/**
 * Best and weakest format by average accuracy, requiring at least `minRounds`
 * rounds (default 3). When no format qualifies, falls back to the most played
 * format. If there are no results at all, every field is null.
 */
export function bestAndWorstFormat(
  results: readonly GameResult[],
  formatIds: readonly string[],
  minRounds = 3,
): BestWorstSummary {
  const rows = perFormatAccuracy(results, formatIds);
  const qualified = rows.filter((r) => r.rounds >= minRounds && r.average !== null) as { id: string; rounds: number; average: number }[];

  if (qualified.length > 0) {
    qualified.sort((a, b) => b.average - a.average);
    return {
      best: qualified[0],
      worst: qualified[qualified.length - 1],
      fallback: false,
      mostPlayed: null,
    };
  }

  // Fallback: most played format
  const played = rows.filter((r) => r.rounds > 0);
  if (played.length === 0) return { best: null, worst: null, fallback: true, mostPlayed: null };
  played.sort((a, b) => b.rounds - a.rounds);
  return { best: null, worst: null, fallback: true, mostPlayed: played[0] };
}

export interface HeatmapCell {
  family: string;
  weekStart: string;
  average: number | null;
  rounds: number;
}

/**
 * Family by week heatmap data for the last `weeks` weeks ending at the week
 * containing `today`. Each cell holds the average accuracy for that family in
 * that week. Empty cells have average: null and rounds: 0.
 */
export function familyWeekHeatmap(
  results: readonly GameResult[],
  familyOf: (game: string) => string | undefined,
  today: string,
  weeks = 12,
): { families: string[]; weekStarts: string[]; cells: HeatmapCell[] } {
  const end = parseDay(today);
  const mondayOffset = (new Date(end).getUTCDay() + 6) % 7;
  const lastMonday = end - mondayOffset * DAY;
  const firstMonday = lastMonday - (weeks - 1) * 7 * DAY;

  const weekStarts: string[] = [];
  for (let w = 0; w < weeks; w++) weekStarts.push(dayKey(firstMonday + w * 7 * DAY));

  // Collect families
  const familySet = new Set<string>();
  for (const r of results) {
    const f = familyOf(r.game);
    if (f) familySet.add(f);
  }
  const families = [...familySet].sort();

  // Accumulate
  const key = (f: string, ws: string) => f + "|" + ws;
  const acc = new Map<string, { n: number; sum: number }>();

  for (const r of results) {
    if (!(r.maxScore > 0)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    const f = familyOf(r.game);
    if (!f) continue;
    const rMs = parseDay(r.date);
    if (rMs < firstMonday || rMs > lastMonday + 6 * DAY) continue;
    // Which week?
    const wIdx = Math.floor((rMs - firstMonday) / (7 * DAY));
    if (wIdx < 0 || wIdx >= weeks) continue;
    const ws = weekStarts[wIdx];
    const k = key(f, ws);
    const cur = acc.get(k) ?? { n: 0, sum: 0 };
    cur.n++;
    cur.sum += Math.max(0, Math.min(100, (r.score / r.maxScore) * 100));
    acc.set(k, cur);
  }

  const cells: HeatmapCell[] = [];
  for (const family of families) {
    for (const ws of weekStarts) {
      const v = acc.get(key(family, ws));
      cells.push({
        family,
        weekStart: ws,
        average: v ? Math.round(v.sum / v.n) : null,
        rounds: v ? v.n : 0,
      });
    }
  }
  return { families, weekStarts, cells };
}

export interface CsvRow {
  id: string;
  title: string;
  family: string;
  rounds: number;
  averagePct: number | null;
  bestScore: number;
}

/**
 * Builds a CSV text string of per format stats (one row per format, plus a
 * header). The caller supplies format metadata so the CSV is human readable.
 */
export function buildStatsCsv(
  results: readonly GameResult[],
  formats: readonly { id: string; title: string; family: string }[],
): string {
  const acc = perFormatAccuracy(results, formats.map((f) => f.id));
  const accMap = new Map(acc.map((r) => [r.id, r]));

  const bestMap = new Map<string, number>();
  for (const r of results) {
    if (!(r.maxScore > 0)) continue;
    const cur = bestMap.get(r.game) ?? 0;
    if (r.score > cur) bestMap.set(r.game, r.score);
  }

  const rows: CsvRow[] = formats.map((f) => {
    const a = accMap.get(f.id)!;
    return {
      id: f.id,
      title: f.title,
      family: f.family,
      rounds: a.rounds,
      averagePct: a.average,
      bestScore: bestMap.get(f.id) ?? 0,
    };
  });

  const header = "Format,Family,Rounds,Average %,Best Score";
  const lines = rows.map((r) => {
    const avg = r.averagePct !== null ? String(r.averagePct) : "";
    // Escape titles that may contain commas
    const title = r.title.includes(",") ? '"' + r.title + '"' : r.title;
    const family = r.family.includes(",") ? '"' + r.family + '"' : r.family;
    return title + "," + family + "," + r.rounds + "," + avg + "," + r.bestScore;
  });

  return header + "\n" + lines.join("\n") + "\n";
}

/**
 * A short plain text summary suitable for shareText: overall stats,
 * best/worst format, and a sign off.
 */
export function buildShareText(
  results: readonly GameResult[],
  formatIds: readonly string[],
  titleOf: (id: string) => string,
): string {
  const total = results.filter((r) => r.maxScore > 0).length;
  const overall = total > 0
    ? Math.round(results.filter((r) => r.maxScore > 0).reduce((s, r) => s + Math.max(0, Math.min(100, (r.score / r.maxScore) * 100)), 0) / total)
    : 0;
  const bw = bestAndWorstFormat(results, formatIds);
  const lines: string[] = [
    "My Roundsy Stats",
    total + " rounds played, " + overall + "% average accuracy.",
  ];
  if (!bw.fallback && bw.best) {
    lines.push("Best format: " + titleOf(bw.best.id) + " (" + bw.best.average + "%).");
  }
  if (!bw.fallback && bw.worst && bw.worst.id !== bw.best?.id) {
    lines.push("Weakest format: " + titleOf(bw.worst.id) + " (" + bw.worst.average + "%).");
  }
  if (bw.fallback && bw.mostPlayed) {
    lines.push("Most played: " + titleOf(bw.mostPlayed.id) + " (" + bw.mostPlayed.rounds + " rounds).");
  }
  lines.push("roundsy.app");
  return lines.join("\n");
}
