// ---------------------------------------------------------------------------
// Onboarding & first-run state — Package 4
// Persisted under its own localStorage key following the loadReminder pattern
// in src/native.ts: defaults, Partial merge, per-field validation, try/catch.
// ---------------------------------------------------------------------------

const KEY = "meddaily:onboarding";

export interface OnboardingState {
  /** True once the carousel has been completed or skipped. */
  seen: boolean;
  /** True once the coach mark on the featured card has been dismissed. */
  coachSeen: boolean;
}

export const defaultOnboarding = (): OnboardingState => ({ seen: false, coachSeen: false });

export function loadOnboarding(): OnboardingState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<OnboardingState> | null;
    return {
      seen: parsed?.seen === true,
      coachSeen: parsed?.coachSeen === true,
    };
  } catch {
    return defaultOnboarding();
  }
}

function save(state: OnboardingState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* Storage may be unavailable. */
  }
}

// ---------------------------------------------------------------------------
// Slide definitions — the plan's three screen lines, verbatim, no hyphens,
// no em dashes.
// ---------------------------------------------------------------------------

export interface OnboardingSlide {
  line: string;
  icon: string;
}

export const SLIDES: readonly OnboardingSlide[] = [
  { line: "A new medical question every day", icon: "📅" },
  { line: "23 game formats in Free Play", icon: "🎮" },
  { line: "Track your streaks & go Pro.", icon: "🏆" },
] as const;

// ---------------------------------------------------------------------------
// Pure helpers consumed by App and the Onboarding component
// ---------------------------------------------------------------------------

/**
 * Whether the onboarding carousel should show.
 *
 * Decision A from the bundle: a player whose stored PlayerData already holds
 * any recorded results is NOT a fresh install — onboarding is treated as
 * already seen for them. Only a genuinely new player (no stored results) with
 * no seen flag sees the carousel.
 */
export function shouldShowOnboarding(
  stored: OnboardingState,
  hasExistingResults: boolean,
): boolean {
  if (stored.seen) return false;
  if (hasExistingResults) return false;
  return true;
}

/** Persist the seen flag. Returns the updated state. */
export function markOnboardingSeen(stored: OnboardingState): OnboardingState {
  const next: OnboardingState = { ...stored, seen: true };
  save(next);
  return next;
}

/**
 * Whether the coach mark should show on the featured card.
 *
 * It shows once, ever, for a new player: on the first home screen visit after
 * onboarding completes or is skipped, and only when it has not already been
 * seen.
 */
export function shouldShowCoachMark(stored: OnboardingState): boolean {
  return stored.seen && !stored.coachSeen;
}

/** Persist the coach mark seen flag. Returns the updated state. */
export function markCoachMarkSeen(stored: OnboardingState): OnboardingState {
  const next: OnboardingState = { ...stored, coachSeen: true };
  save(next);
  return next;
}
