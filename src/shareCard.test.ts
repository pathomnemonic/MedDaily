import { describe, it, expect } from "vitest";
import {
  buildCardModel,
  buildCardCaption,
  buildChallengeLink,
  parseChallengeParams,
  type ShareCardModel,
} from "./shareCard";

// ---------------------------------------------------------------------------
// Card model tests
// ---------------------------------------------------------------------------

describe("buildCardModel", () => {
  const base = {
    gameTitle: "Stat Word",
    gameId: "medle" as const,
    score: 88,
    maxScore: 100,
    perfect: false,
    stars: 2,
    streak: 5,
    modeLabel: "2025-01-15",
    date: "2025-01-15",
  };

  it("carries the correct score, maxScore, and stars", () => {
    const model = buildCardModel(base);
    expect(model.score).toBe(88);
    expect(model.maxScore).toBe(100);
    expect(model.stars).toBe(2);
  });

  it("carries the streak count", () => {
    const model = buildCardModel(base);
    expect(model.streak).toBe(5);
    expect(model.lines.some((l) => l.includes("5 day streak"))).toBe(true);
  });

  it("carries the mode label", () => {
    const model = buildCardModel({ ...base, modeLabel: "Free Play" });
    expect(model.modeLabel).toBe("Free Play");
    expect(model.lines).toContain("Free Play");
  });

  it("carries the printed challenge link", () => {
    const model = buildCardModel(base);
    expect(model.printedLink).toContain("challenge=medle");
    expect(model.printedLink).toContain("score=88");
    expect(model.printedLink).toContain("max=100");
    expect(model.lines).toContain(model.printedLink);
  });

  it("omits streak line when streak is 0", () => {
    const model = buildCardModel({ ...base, streak: 0 });
    expect(model.lines.every((l) => !l.includes("streak"))).toBe(true);
  });

  it("includes perfect marker when perfect", () => {
    const model = buildCardModel({ ...base, perfect: true, stars: 3 });
    expect(model.perfect).toBe(true);
    expect(model.lines.some((l) => l.includes("Perfect"))).toBe(true);
  });

  it("contains no field that could carry question or answer text", () => {
    const model = buildCardModel(base);
    // The model's keys are fixed and known; none hold question/answer data.
    const allowedKeys = new Set([
      "brand", "gameTitle", "gameId", "score", "maxScore", "perfect",
      "stars", "streak", "modeLabel", "printedLink", "lines",
    ]);
    for (const key of Object.keys(model)) {
      expect(allowedKeys.has(key)).toBe(true);
    }
    // The lines array contains only the constructed display lines, never answers.
    for (const line of model.lines) {
      expect(typeof line).toBe("string");
    }
  });
});

// ---------------------------------------------------------------------------
// Caption tests
// ---------------------------------------------------------------------------

describe("buildCardCaption", () => {
  const model: ShareCardModel = buildCardModel({
    gameTitle: "Connections",
    gameId: "connections",
    score: 100,
    maxScore: 100,
    perfect: true,
    stars: 3,
    streak: 12,
    modeLabel: "2025-02-01",
    date: "2025-02-01",
  });

  it("contains the score", () => {
    const caption = buildCardCaption(model);
    expect(caption).toContain("100/100");
  });

  it("contains the streak", () => {
    const caption = buildCardCaption(model);
    expect(caption).toContain("12 day streak");
  });

  it("contains the challenge link", () => {
    const caption = buildCardCaption(model);
    expect(caption).toContain("challenge=connections");
    expect(caption).toContain("https://pathomnemonic.github.io/MedDaily/");
  });

  it("contains the game title", () => {
    const caption = buildCardCaption(model);
    expect(caption).toContain("Connections");
  });
});

// ---------------------------------------------------------------------------
// Challenge link round-trip tests
// ---------------------------------------------------------------------------

describe("challenge link round-trip", () => {
  it("parses a link built by buildChallengeLink", () => {
    const link = buildChallengeLink("hive", 42, 50);
    const parsed = parseChallengeParams(link);
    expect(parsed).toEqual({ gameId: "hive", score: 42, maxScore: 50 });
  });

  it("round-trips every listed game id", () => {
    const ids = [
      "medle", "connections", "diagnosis", "labline", "pairs", "splice",
      "glyph", "higher", "ladder", "hive", "casefile", "dive", "trivia",
      "lettergrid", "mime", "riddle", "crossword", "trail", "scale",
      "branch", "cross", "blackout", "horses",
    ];
    for (const id of ids) {
      const link = buildChallengeLink(id, 10, 100);
      const parsed = parseChallengeParams(link);
      expect(parsed?.gameId).toBe(id);
    }
  });

  it("round-trips zero scores", () => {
    const link = buildChallengeLink("pairs", 0, 0);
    const parsed = parseChallengeParams(link);
    expect(parsed).toEqual({ gameId: "pairs", score: 0, maxScore: 0 });
  });
});

// ---------------------------------------------------------------------------
// Parser rejection tests
// ---------------------------------------------------------------------------

describe("parseChallengeParams rejects invalid input", () => {
  it("rejects unknown game ids", () => {
    expect(parseChallengeParams("?challenge=notarealgame&score=10&max=100")).toBeNull();
  });

  it("rejects non-numeric scores", () => {
    expect(parseChallengeParams("?challenge=hive&score=abc&max=100")).toBeNull();
  });

  it("rejects non-numeric max", () => {
    expect(parseChallengeParams("?challenge=hive&score=10&max=xyz")).toBeNull();
  });

  it("rejects negative scores", () => {
    expect(parseChallengeParams("?challenge=hive&score=-5&max=100")).toBeNull();
  });

  it("rejects fractional scores", () => {
    expect(parseChallengeParams("?challenge=hive&score=10.5&max=100")).toBeNull();
  });

  it("rejects missing challenge param", () => {
    expect(parseChallengeParams("?score=10&max=100")).toBeNull();
  });

  it("rejects missing score param", () => {
    expect(parseChallengeParams("?challenge=hive&max=100")).toBeNull();
  });

  it("rejects missing max param", () => {
    expect(parseChallengeParams("?challenge=hive&score=10")).toBeNull();
  });

  it("rejects empty string", () => {
    expect(parseChallengeParams("")).toBeNull();
  });

  it("rejects bare path with no query", () => {
    expect(parseChallengeParams("/MedDaily/")).toBeNull();
  });

  it("accepts a full URL", () => {
    const url = "https://pathomnemonic.github.io/MedDaily/?challenge=dive&score=50&max=100";
    expect(parseChallengeParams(url)).toEqual({ gameId: "dive", score: 50, maxScore: 100 });
  });
});
