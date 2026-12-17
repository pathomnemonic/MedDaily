import { describe, expect, it } from "vitest";
import {
  averageByGroup,
  bestAndWorstFormat,
  bestStreak,
  buildShareText,
  buildStatsCsv,
  dailyAccuracySeries,
  familyWeekHeatmap,
  perFormatAccuracy,
  scoreDistribution,
  streakCalendar,
} from "./statsInsights";
import type { GameResult } from "./storage";

const r = (date: string, game = "medle", score = 50, maxScore = 100): GameResult => ({ date, game: game as GameResult["game"], scope: "general", score, maxScore, perfect: false, durationSeconds: 10 });

describe("stats insights", () => {
  it("finds the best streak across gaps", () => {
    expect(bestStreak([r("2026-11-01"), r("2026-11-02"), r("2026-11-03"), r("2026-11-05"), r("2026-11-06")])).toBe(3);
    expect(bestStreak([])).toBe(0);
    expect(bestStreak([r("2026-11-01"), r("2026-11-01", "hive")])).toBe(1);
  });
  it("builds a Monday-first calendar ending this week, marking today and the future", () => {
    const grid = streakCalendar([r("2026-11-23"), r("2026-11-23", "hive"), r("2026-11-17")], "2026-11-25", 3); // Wednesday
    expect(grid).toHaveLength(3);
    expect(grid.every((w) => w.length === 7)).toBe(true);
    const flat = grid.flat();
    expect(flat.find((d) => d.date === "2026-11-23")).toMatchObject({ plays: 2, future: false });
    expect(flat.find((d) => d.date === "2026-11-25")?.today).toBe(true);
    expect(flat.find((d) => d.date === "2026-11-26")?.future).toBe(true);
    expect(grid[2][0].date).toBe("2026-11-23"); // Monday of the current week
  });
  it("buckets scores by tenth, including a perfect round", () => {
    const d = scoreDistribution([r("2026-11-01", "medle", 100), r("2026-11-02", "medle", 95), r("2026-11-03", "medle", 5), r("2026-11-04", "medle", 50, 0)]);
    expect(d[9]).toBe(2);
    expect(d[0]).toBe(1);
    expect(d.reduce((a, b) => a + b, 0)).toBe(3);
  });
  it("averages by group", () => {
    const rows = averageByGroup([r("2026-11-01", "medle", 80), r("2026-11-02", "medle", 60), r("2026-11-03", "hive", 30)], (g) => (g === "medle" ? "Word" : "Logic"));
    expect(rows).toEqual([{ group: "Word", rounds: 2, average: 70 }, { group: "Logic", rounds: 1, average: 30 }]);
  });
});

// ---------------------------------------------------------------------------
// Package 5 tests
// ---------------------------------------------------------------------------

describe("perFormatAccuracy", () => {
  it("returns a row for every supplied id, including unplayed formats", () => {
    const results = [r("2026-11-01", "medle", 80, 100), r("2026-11-02", "medle", 60, 100), r("2026-11-03", "hive", 30, 100)];
    const rows = perFormatAccuracy(results, ["medle", "hive", "trivia"]);
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.id === "medle")).toEqual({ id: "medle", rounds: 2, average: 70 });
    expect(rows.find((r) => r.id === "hive")).toEqual({ id: "hive", rounds: 1, average: 30 });
    expect(rows.find((r) => r.id === "trivia")).toEqual({ id: "trivia", rounds: 0, average: null });
  });

  it("excludes rounds with maxScore 0", () => {
    const results = [r("2026-11-01", "medle", 50, 0), r("2026-11-02", "medle", 80, 100)];
    const rows = perFormatAccuracy(results, ["medle"]);
    expect(rows[0]).toEqual({ id: "medle", rounds: 1, average: 80 });
  });
});

describe("dailyAccuracySeries", () => {
  it("produces one entry per day, with gaps for no-round days", () => {
    const results = [r("2026-11-03", "medle", 80, 100), r("2026-11-05", "medle", 60, 100)];
    const series = dailyAccuracySeries(results, 5, "2026-11-05");
    expect(series).toHaveLength(5);
    expect(series[0]).toEqual({ date: "2026-11-01", average: null }); // gap
    expect(series[1]).toEqual({ date: "2026-11-02", average: null }); // gap
    expect(series[2]).toEqual({ date: "2026-11-03", average: 80 });
    expect(series[3]).toEqual({ date: "2026-11-04", average: null }); // gap
    expect(series[4]).toEqual({ date: "2026-11-05", average: 60 });
  });

  it("averages multiple rounds on the same day", () => {
    const results = [r("2026-11-05", "medle", 80, 100), r("2026-11-05", "hive", 60, 100)];
    const series = dailyAccuracySeries(results, 1, "2026-11-05");
    expect(series[0]).toEqual({ date: "2026-11-05", average: 70 });
  });
});

describe("bestAndWorstFormat", () => {
  it("picks best and worst from formats with at least 3 rounds", () => {
    const results = [
      r("2026-11-01", "medle", 90, 100), r("2026-11-02", "medle", 80, 100), r("2026-11-03", "medle", 70, 100),
      r("2026-11-01", "hive", 30, 100), r("2026-11-02", "hive", 40, 100), r("2026-11-03", "hive", 50, 100),
      r("2026-11-01", "trivia", 100, 100), // only 1 round, not qualified
    ];
    const bw = bestAndWorstFormat(results, ["medle", "hive", "trivia"]);
    expect(bw.fallback).toBe(false);
    expect(bw.best).toMatchObject({ id: "medle", average: 80 });
    expect(bw.worst).toMatchObject({ id: "hive", average: 40 });
  });

  it("falls back to most played when no format reaches 3 rounds", () => {
    const results = [r("2026-11-01", "medle", 90, 100), r("2026-11-02", "hive", 50, 100)];
    const bw = bestAndWorstFormat(results, ["medle", "hive", "trivia"]);
    expect(bw.fallback).toBe(true);
    expect(bw.best).toBeNull();
    expect(bw.worst).toBeNull();
    expect(bw.mostPlayed).toMatchObject({ id: "medle", rounds: 1 });
  });

  it("returns all nulls when there are no results", () => {
    const bw = bestAndWorstFormat([], ["medle"]);
    expect(bw.fallback).toBe(true);
    expect(bw.mostPlayed).toBeNull();
  });
});

describe("familyWeekHeatmap", () => {
  it("places a round in the correct family and week cell", () => {
    // 2026-11-23 is a Monday
    const results = [r("2026-11-23", "medle", 80, 100)];
    const hm = familyWeekHeatmap(results, (g) => (g === "medle" ? "Word" : undefined), "2026-11-25", 2);
    expect(hm.families).toEqual(["Word"]);
    expect(hm.weekStarts).toHaveLength(2);
    const cell = hm.cells.find((c) => c.family === "Word" && c.weekStart === "2026-11-23");
    expect(cell).toMatchObject({ average: 80, rounds: 1 });
  });

  it("leaves empty cells with average null and rounds 0", () => {
    const results = [r("2026-11-23", "medle", 80, 100)];
    const hm = familyWeekHeatmap(results, (g) => (g === "medle" ? "Word" : undefined), "2026-11-25", 2);
    const emptyCell = hm.cells.find((c) => c.family === "Word" && c.weekStart !== "2026-11-23");
    expect(emptyCell).toMatchObject({ average: null, rounds: 0 });
  });

  it("handles multiple families", () => {
    const results = [r("2026-11-23", "medle", 80, 100), r("2026-11-23", "hive", 60, 100)];
    const hm = familyWeekHeatmap(results, (g) => (g === "medle" ? "Word" : "Logic"), "2026-11-25", 1);
    expect(hm.families).toEqual(["Logic", "Word"]);
    expect(hm.cells.find((c) => c.family === "Word")?.average).toBe(80);
    expect(hm.cells.find((c) => c.family === "Logic")?.average).toBe(60);
  });
});

describe("buildStatsCsv", () => {
  it("contains the header and one row per format with consistent numbers", () => {
    const results = [r("2026-11-01", "medle", 80, 100), r("2026-11-02", "medle", 60, 100), r("2026-11-03", "hive", 30, 100)];
    const formats = [
      { id: "medle", title: "Stat Word", family: "Word play" },
      { id: "hive", title: "Seven Cells", family: "Medical wordplay" },
      { id: "trivia", title: "Trivia Rumble", family: "Party quiz" },
    ];
    const csv = buildStatsCsv(results, formats);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("Format,Family,Rounds,Average %,Best Score");
    expect(lines).toHaveLength(4); // header + 3 formats
    // Stat Word: 2 rounds, 70%, best 80
    expect(lines[1]).toBe("Stat Word,Word play,2,70,80");
    // Seven Cells: 1 round, 30%, best 30
    expect(lines[2]).toBe("Seven Cells,Medical wordplay,1,30,30");
    // Trivia Rumble: 0 rounds, no average, best 0
    expect(lines[3]).toBe("Trivia Rumble,Party quiz,0,,0");
  });
});

describe("buildShareText", () => {
  it("includes overall accuracy and best/worst when qualified", () => {
    const results = [
      r("2026-11-01", "medle", 90, 100), r("2026-11-02", "medle", 80, 100), r("2026-11-03", "medle", 70, 100),
      r("2026-11-01", "hive", 30, 100), r("2026-11-02", "hive", 40, 100), r("2026-11-03", "hive", 50, 100),
    ];
    const text = buildShareText(results, ["medle", "hive"], (id) => (id === "medle" ? "Stat Word" : "Seven Cells"));
    expect(text).toContain("My Roundsy Stats");
    expect(text).toContain("6 rounds played");
    expect(text).toContain("Best format: Stat Word");
    expect(text).toContain("Weakest format: Seven Cells");
    expect(text).toContain("roundsy.app");
  });

  it("falls back to most played when no format qualifies", () => {
    const results = [r("2026-11-01", "medle", 80, 100)];
    const text = buildShareText(results, ["medle", "hive"], (id) => (id === "medle" ? "Stat Word" : "Seven Cells"));
    expect(text).toContain("Most played: Stat Word");
  });
});
