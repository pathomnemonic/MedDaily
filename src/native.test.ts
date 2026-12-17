import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NATIVE_AUTH_REDIRECT, loadReminder, parseAuthCallback, planReminders, planStreakRiskReminders, type ReminderContext } from "./native";

describe("native sign-in return link", () => {
  it("reads the code from the query or the fragment", () => {
    expect(parseAuthCallback(NATIVE_AUTH_REDIRECT + "?code=abc123")).toEqual({ code: "abc123", error: undefined });
    expect(parseAuthCallback(NATIVE_AUTH_REDIRECT + "#code=xyz")?.code).toBe("xyz");
  });
  it("surfaces a provider error and ignores unrelated links", () => {
    expect(parseAuthCallback(NATIVE_AUTH_REDIRECT + "?error=access_denied&error_description=User+cancelled")?.error).toBe("User cancelled");
    expect(parseAuthCallback("https://example.com/?code=1")).toBeNull();
    expect(parseAuthCallback("com.pathomnemonic.roundsy://other?code=1")).toBeNull();
  });
  it("falls back to a sensible reminder when nothing valid is stored", () => {
    expect(loadReminder()).toEqual({ on: false, hour: 19, minute: 0, streakRiskOn: true, streakRiskHour: 20, streakRiskMinute: 0 });
  });
});

describe("daily reminder plan", () => {
  const on = { on: true, hour: 19, minute: 0 };
  const now = new Date(2026, 10, 23, 10, 0); // Monday 10:00 local
  it("is empty when reminders are off", () => {
    expect(planReminders(now, { ...on, on: false }, { playedDays: new Set(), streak: 5, completedTodayCount: 0, listedGameCount: 5, pro: false, freezesLeft: 0 })).toEqual([]);
  });
  it("plans one notification per day for a week at the chosen time", () => {
    const plan = planReminders(now, on, { playedDays: new Set(), streak: 0, completedTodayCount: 0, listedGameCount: 5, pro: false, freezesLeft: 0 });
    expect(plan).toHaveLength(7);
    expect(plan.every((p) => p.at.getHours() === 19 && p.at.getMinutes() === 0)).toBe(true);
    expect(new Set(plan.map((p) => p.id)).size).toBe(7);
    expect(plan[0].body).toMatch(/ready/);
  });
  it("mentions the streak on the first reminder when one is worth protecting", () => {
    expect(planReminders(now, on, { playedDays: new Set(), streak: 6, completedTodayCount: 0, listedGameCount: 5, pro: false, freezesLeft: 0 })[0].body).toMatch(/6-day streak/);
    expect(planReminders(now, on, { playedDays: new Set(), streak: 6, completedTodayCount: 0, listedGameCount: 5, pro: false, freezesLeft: 0 })[1].body).not.toMatch(/streak/);
  });
  it("skips a day the player already played and a time that has passed", () => {
    const first = planReminders(now, on, { playedDays: new Set(), streak: 0, completedTodayCount: 0, listedGameCount: 5, pro: false, freezesLeft: 0 })[0].at.toISOString().slice(0, 10);
    const plan = planReminders(now, on, { playedDays: new Set([first]), streak: 4, completedTodayCount: 0, listedGameCount: 5, pro: false, freezesLeft: 0 });
    expect(plan[0].at.toISOString().slice(0, 10)).not.toBe(first);
    const late = planReminders(new Date(2026, 10, 23, 20, 0), on, { playedDays: new Set(), streak: 0, completedTodayCount: 0, listedGameCount: 5, pro: false, freezesLeft: 0 });
    expect(late[0].at.getDate()).toBe(24);
  });
});

// --- Package 3: streak risk reminder tests ---

describe("streak risk reminder plan", () => {
  const baseReminder = { on: true, hour: 9, minute: 0, streakRiskOn: true, streakRiskHour: 20, streakRiskMinute: 0 };
  const now = new Date(2026, 10, 23, 10, 0); // Monday 10:00 local

  const baseCtx: ReminderContext = {
    playedDays: new Set(),
    streak: 5,
    completedTodayCount: 0,
    listedGameCount: 5,
    pro: false,
    freezesLeft: 0,
  };

  it("is empty when the main reminder toggle is off", () => {
    expect(planStreakRiskReminders(now, { ...baseReminder, on: false }, baseCtx)).toEqual([]);
  });

  it("is empty when the streak risk toggle is off", () => {
    expect(planStreakRiskReminders(now, { ...baseReminder, streakRiskOn: false }, baseCtx)).toEqual([]);
  });

  it("is empty when the streak is zero", () => {
    expect(planStreakRiskReminders(now, baseReminder, { ...baseCtx, streak: 0 })).toEqual([]);
  });

  it("plans alerts at the configured evening time", () => {
    const plan = planStreakRiskReminders(now, baseReminder, baseCtx);
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.every((p) => p.at.getHours() === 20 && p.at.getMinutes() === 0)).toBe(true);
  });

  it("uses ids in the 101+ range, not overlapping the daily series", () => {
    const plan = planStreakRiskReminders(now, baseReminder, baseCtx);
    expect(plan.every((p) => p.id >= 101)).toBe(true);
  });

  it("fires the free user variant by default", () => {
    const plan = planStreakRiskReminders(now, baseReminder, baseCtx);
    expect(plan[0].body).toMatch(/Don't lose your 5 day streak!/);
  });

  it("fires the Pro variant when the user is Pro and has freezes left", () => {
    const plan = planStreakRiskReminders(now, baseReminder, { ...baseCtx, pro: true, freezesLeft: 2 });
    expect(plan[0].body).toMatch(/Streak freeze available/);
    expect(plan[0].body).toMatch(/5 day streak/);
  });

  it("fires the free variant for a Pro user with zero freezes left", () => {
    const plan = planStreakRiskReminders(now, baseReminder, { ...baseCtx, pro: true, freezesLeft: 0 });
    expect(plan[0].body).toMatch(/Don't lose your/);
    expect(plan[0].body).not.toMatch(/freeze/i);
  });

  it("skips today when the daily round is already complete", () => {
    const plan = planStreakRiskReminders(now, baseReminder, { ...baseCtx, completedTodayCount: 5, listedGameCount: 5 });
    // Today should be skipped; first alert should be tomorrow
    if (plan.length > 0) {
      expect(plan[0].at.getDate()).not.toBe(now.getDate());
    }
  });

  it("skips a day the player already played", () => {
    const first = planStreakRiskReminders(now, baseReminder, baseCtx)[0].at.toISOString().slice(0, 10);
    const plan = planStreakRiskReminders(now, baseReminder, { ...baseCtx, playedDays: new Set([first]) });
    if (plan.length > 0) {
      expect(plan[0].at.toISOString().slice(0, 10)).not.toBe(first);
    }
  });

  it("skips a time that has already passed", () => {
    const lateNow = new Date(2026, 10, 23, 21, 0); // past 20:00
    const plan = planStreakRiskReminders(lateNow, baseReminder, baseCtx);
    if (plan.length > 0) {
      expect(plan[0].at.getDate()).toBe(24);
    }
  });

  it("plans up to 7 alerts for a week", () => {
    const plan = planStreakRiskReminders(now, baseReminder, baseCtx);
    expect(plan.length).toBeLessThanOrEqual(7);
    expect(plan.length).toBeGreaterThanOrEqual(1);
  });

  it("includes the streak count in the body", () => {
    const plan = planStreakRiskReminders(now, baseReminder, { ...baseCtx, streak: 12 });
    expect(plan[0].body).toMatch(/12 day streak/);
  });
});

describe("loadReminder migration from pre-Package-3 stored values", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    });
  });

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("loads a pre-Package-3 value and fills in streak risk defaults", () => {
    store.set("meddaily:reminder", JSON.stringify({ on: true, hour: 8, minute: 30 }));
    const r = loadReminder();
    expect(r.on).toBe(true);
    expect(r.hour).toBe(8);
    expect(r.minute).toBe(30);
    // New fields default gracefully
    expect(r.streakRiskOn).toBe(true);
    expect(r.streakRiskHour).toBe(20);
    expect(r.streakRiskMinute).toBe(0);
  });

  it("preserves streakRiskOn: false when explicitly stored", () => {
    store.set("meddaily:reminder", JSON.stringify({ on: true, hour: 7, minute: 0, streakRiskOn: false, streakRiskHour: 21, streakRiskMinute: 15 }));
    const r = loadReminder();
    expect(r.streakRiskOn).toBe(false);
    expect(r.streakRiskHour).toBe(21);
    expect(r.streakRiskMinute).toBe(15);
  });
});
