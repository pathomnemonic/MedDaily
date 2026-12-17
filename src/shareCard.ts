/**
 * Share card model, caption builder, challenge link builder, and challenge
 * parameter parser. Pure functions only — no DOM, no canvas, no imports of
 * question or answer data. The spoiler-free rule is structural: the card model
 * is built only from result metadata the caller passes in.
 */

import { LISTED_GAME_IDS, type GameId } from "./lib";

// ---------------------------------------------------------------------------
// Card model
// ---------------------------------------------------------------------------

export interface ShareCardModel {
  /** "Roundsy" — always the app name. */
  brand: string;
  gameTitle: string;
  gameId: GameId;
  score: number;
  maxScore: number;
  perfect: boolean;
  stars: number;
  streak: number;
  /** e.g. "2025-01-15", "Free Play", "Room ABCDEF", "Archive 2025-01-10" */
  modeLabel: string;
  /** The branded link printed on the card image (not tappable in an image). */
  printedLink: string;
  /** Display lines the renderer draws, top to bottom. */
  lines: string[];
}

export function buildCardModel(opts: {
  gameTitle: string;
  gameId: GameId;
  score: number;
  maxScore: number;
  perfect: boolean;
  stars: number;
  streak: number;
  modeLabel: string;
  date: string;
}): ShareCardModel {
  const link = buildChallengeLink(opts.gameId, opts.score, opts.maxScore);
  const scoreLine = opts.score + "/" + opts.maxScore + (opts.perfect ? " ✨ Perfect" : "");
  const streakLine = opts.streak > 0 ? opts.streak + " day streak" : "";
  const lines: string[] = [
    "Roundsy",
    opts.gameTitle,
    scoreLine,
  ];
  if (streakLine) lines.push(streakLine);
  lines.push(opts.modeLabel);
  lines.push(link);
  return {
    brand: "Roundsy",
    gameTitle: opts.gameTitle,
    gameId: opts.gameId,
    score: opts.score,
    maxScore: opts.maxScore,
    perfect: opts.perfect,
    stars: opts.stars,
    streak: opts.streak,
    modeLabel: opts.modeLabel,
    printedLink: link,
    lines,
  };
}

// ---------------------------------------------------------------------------
// Caption / share text for the card
// ---------------------------------------------------------------------------

export function buildCardCaption(model: ShareCardModel): string {
  const parts: string[] = [
    "Roundsy · " + model.gameTitle,
    model.score + "/" + model.maxScore + (model.perfect ? " ✨ Perfect" : ""),
  ];
  if (model.streak > 0) parts.push("🔥 " + model.streak + " day streak");
  parts.push(model.printedLink);
  return parts.join("\n");
}

// ---------------------------------------------------------------------------
// Challenge link builder
// ---------------------------------------------------------------------------

const PAGES_BASE = "https://pathomnemonic.github.io/MedDaily/";

export function buildChallengeLink(gameId: string, score: number, maxScore: number): string {
  const params = new URLSearchParams();
  params.set("challenge", gameId);
  params.set("score", String(score));
  params.set("max", String(maxScore));
  return PAGES_BASE + "?" + params.toString();
}

// ---------------------------------------------------------------------------
// Challenge parameter parser
// ---------------------------------------------------------------------------

export interface ChallengeParams {
  gameId: GameId;
  score: number;
  maxScore: number;
}

const VALID_GAME_IDS: ReadonlySet<string> = new Set(LISTED_GAME_IDS);

/**
 * Parses challenge parameters from a raw query string or full URL.
 * Returns null when the input does not contain valid challenge params
 * (unknown game id, non-numeric scores, or missing keys).
 */
export function parseChallengeParams(input: string): ChallengeParams | null {
  try {
    // Accept both a full URL and a bare query string.
    let search: string;
    if (input.includes("?")) {
      search = input.slice(input.indexOf("?"));
    } else if (input.startsWith("challenge=") || input.startsWith("&")) {
      search = "?" + input;
    } else {
      return null;
    }
    const params = new URLSearchParams(search);
    const gameId = params.get("challenge");
    const scoreRaw = params.get("score");
    const maxRaw = params.get("max");
    if (!gameId || !scoreRaw || !maxRaw) return null;
    if (!VALID_GAME_IDS.has(gameId)) return null;
    const score = Number(scoreRaw);
    const maxScore = Number(maxRaw);
    if (!Number.isFinite(score) || !Number.isFinite(maxScore)) return null;
    if (score < 0 || maxScore < 0) return null;
    if (Math.floor(score) !== score || Math.floor(maxScore) !== maxScore) return null;
    return { gameId: gameId as GameId, score, maxScore };
  } catch {
    return null;
  }
}
