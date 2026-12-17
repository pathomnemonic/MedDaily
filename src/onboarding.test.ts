import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defaultOnboarding,
  loadOnboarding,
  markOnboardingSeen,
  markCoachMarkSeen,
  shouldShowOnboarding,
  shouldShowCoachMark,
  SLIDES,
} from "./onboarding";

describe("onboarding persisted state", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("returns defaults when nothing is stored", () => {
    expect(loadOnboarding()).toEqual(defaultOnboarding());
    expect(loadOnboarding().seen).toBe(false);
    expect(loadOnboarding().coachSeen).toBe(false);
  });

  it("reads back a stored seen flag", () => {
    store.set("meddaily:onboarding", JSON.stringify({ seen: true, coachSeen: false }));
    const state = loadOnboarding();
    expect(state.seen).toBe(true);
    expect(state.coachSeen).toBe(false);
  });

  it("reads back a stored coachSeen flag", () => {
    store.set("meddaily:onboarding", JSON.stringify({ seen: true, coachSeen: true }));
    const state = loadOnboarding();
    expect(state.seen).toBe(true);
    expect(state.coachSeen).toBe(true);
  });

  it("falls back to defaults on corrupt stored JSON", () => {
    store.set("meddaily:onboarding", "NOT VALID JSON{{{");
    expect(loadOnboarding()).toEqual(defaultOnboarding());
  });

  it("falls back to defaults when stored value has wrong types", () => {
    store.set("meddaily:onboarding", JSON.stringify({ seen: "yes", coachSeen: 42 }));
    const state = loadOnboarding();
    expect(state.seen).toBe(false);
    expect(state.coachSeen).toBe(false);
  });

  it("falls back to defaults on null stored value", () => {
    store.set("meddaily:onboarding", "null");
    expect(loadOnboarding()).toEqual(defaultOnboarding());
  });
});

describe("shouldShowOnboarding", () => {
  it("is true only for a new player with no results and no seen flag", () => {
    expect(shouldShowOnboarding({ seen: false, coachSeen: false }, false)).toBe(true);
  });

  it("is false when the seen flag is already set", () => {
    expect(shouldShowOnboarding({ seen: true, coachSeen: false }, false)).toBe(false);
  });

  it("is false when the player has existing results (Decision A)", () => {
    expect(shouldShowOnboarding({ seen: false, coachSeen: false }, true)).toBe(false);
  });

  it("is false when both seen and results exist", () => {
    expect(shouldShowOnboarding({ seen: true, coachSeen: true }, true)).toBe(false);
  });
});

describe("markOnboardingSeen", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("persists the seen flag and returns updated state", () => {
    const next = markOnboardingSeen({ seen: false, coachSeen: false });
    expect(next.seen).toBe(true);
    expect(next.coachSeen).toBe(false);
    // Verify persistence
    const raw = JSON.parse(store.get("meddaily:onboarding")!);
    expect(raw.seen).toBe(true);
  });
});

describe("shouldShowCoachMark", () => {
  it("shows only after onboarding is seen and before coach is itself seen", () => {
    expect(shouldShowCoachMark({ seen: true, coachSeen: false })).toBe(true);
  });

  it("does not show before onboarding is seen", () => {
    expect(shouldShowCoachMark({ seen: false, coachSeen: false })).toBe(false);
  });

  it("does not show after coach mark is already seen", () => {
    expect(shouldShowCoachMark({ seen: true, coachSeen: true })).toBe(false);
  });
});

describe("markCoachMarkSeen", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("persists the coachSeen flag and returns updated state", () => {
    const next = markCoachMarkSeen({ seen: true, coachSeen: false });
    expect(next.coachSeen).toBe(true);
    expect(next.seen).toBe(true);
    // Verify persistence
    const raw = JSON.parse(store.get("meddaily:onboarding")!);
    expect(raw.coachSeen).toBe(true);
  });
});

describe("slide definitions", () => {
  it("has exactly three slides with the plan's verbatim lines", () => {
    expect(SLIDES).toHaveLength(3);
    expect(SLIDES[0].line).toBe("A new medical question every day");
    expect(SLIDES[1].line).toBe("23 game formats in Free Play");
    expect(SLIDES[2].line).toBe("Track your streaks & go Pro.");
  });

  it("contains no hyphens and no em dashes in any slide line", () => {
    for (const slide of SLIDES) {
      expect(slide.line).not.toMatch(/[-–—]/);
    }
  });
});
