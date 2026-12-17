import { Capacitor } from "@capacitor/core";

/** True inside the iOS or Android app shell, false in a normal browser or installed web app. */
export const isNative = (): boolean => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

export const nativePlatform = (): "ios" | "android" | "web" => { try { return Capacitor.getPlatform() as "ios" | "android" | "web"; } catch { return "web"; } };

/** Custom URL scheme the system browser returns to after Google sign-in. Must be on the Supabase redirect allow-list. */
export const NATIVE_AUTH_REDIRECT = "com.pathomnemonic.roundsy://auth";

/** Reads a sign-in return link such as `com.pathomnemonic.roundsy://auth?code=abc` (or `#error=...`). Other links return null. */
export function parseAuthCallback(url: string): { code?: string; error?: string } | null {
  if (!url.startsWith(NATIVE_AUTH_REDIRECT)) return null;
  try {
    const u = new URL(url);
    const hash = new URLSearchParams(u.hash.replace(/^#/, ""));
    const code = u.searchParams.get("code") ?? hash.get("code") ?? undefined;
    const error = u.searchParams.get("error_description") ?? u.searchParams.get("error") ?? hash.get("error_description") ?? hash.get("error") ?? undefined;
    return code || error ? { code, error } : {};
  } catch { return null; }
}

/** Opens a page in the system browser sheet (Google refuses sign-in inside an embedded web view). */
export async function openInSystemBrowser(url: string): Promise<void> {
  const { Browser } = await import("@capacitor/browser");
  await Browser.open({ url });
}
export async function closeSystemBrowser(): Promise<void> {
  try { const { Browser } = await import("@capacitor/browser"); await Browser.close(); } catch { /* not open on this platform */ }
}

/** Calls `handler` for every link that opens the app (sign-in returns). Returns a function that stops listening. */
export async function onAppUrl(handler: (url: string) => void): Promise<() => void> {
  if (!isNative()) return () => undefined;
  const { App } = await import("@capacitor/app");
  const sub = await App.addListener("appUrlOpen", (event) => handler(event.url));
  return () => { void sub.remove(); };
}

/** Android hardware Back. `handler` returns true when it consumed the press; otherwise the app minimises. */
export async function onBackButton(handler: () => boolean): Promise<() => void> {
  if (!isNative()) return () => undefined;
  const { App } = await import("@capacitor/app");
  const sub = await App.addListener("backButton", () => { if (!handler()) void App.exitApp(); });
  return () => { void sub.remove(); };
}

/** One-time shell setup: status bar colours and hiding the launch screen once the app is ready. */
export async function initNative(): Promise<void> {
  if (!isNative()) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setStyle({ style: Style.Dark });
    if (nativePlatform() === "android") await StatusBar.setBackgroundColor({ color: "#100b2e" });
  } catch { /* plugin unavailable */ }
  try { const { SplashScreen } = await import("@capacitor/splash-screen"); await SplashScreen.hide(); } catch { /* plugin unavailable */ }
}

/** System share sheet in the app; the browser's own share otherwise. Returns false when nothing was shared. */
export async function shareText(text: string, title = "Roundsy result"): Promise<boolean> {
  if (isNative()) {
    try { const { Share } = await import("@capacitor/share"); await Share.share({ title, text, dialogTitle: title }); return true; } catch { return false; }
  }
  if (typeof navigator !== "undefined" && navigator.share) { try { await navigator.share({ title, text }); return true; } catch { return false; } }
  return false;
}

// ---------------------------------------------------------------------------
// Daily reminder & streak-risk notification engine
// ---------------------------------------------------------------------------

export interface Reminder {
  on: boolean;
  hour: number;
  minute: number;
  /** Whether the separate evening streak risk alert is enabled. Added in Package 3; defaults to true when missing from storage so existing saved values migrate safely. */
  streakRiskOn?: boolean;
  /** Hour (0-23) for the streak risk alert. Defaults to 20 (8 PM local). */
  streakRiskHour?: number;
  /** Minute (0-59) for the streak risk alert. Defaults to 0. */
  streakRiskMinute?: number;
}

const REMINDER_KEY = "meddaily:reminder";

export const defaultReminder = (): Reminder => ({ on: false, hour: 19, minute: 0, streakRiskOn: true, streakRiskHour: 20, streakRiskMinute: 0 });

export function loadReminder(): Reminder {
  try {
    const parsed = JSON.parse(localStorage.getItem(REMINDER_KEY) ?? "null") as Partial<Reminder> | null;
    const hour = Number(parsed?.hour), minute = Number(parsed?.minute);
    const srHour = Number(parsed?.streakRiskHour), srMinute = Number(parsed?.streakRiskMinute);
    return {
      on: parsed?.on === true,
      hour: Number.isInteger(hour) && hour >= 0 && hour < 24 ? hour : 19,
      minute: Number.isInteger(minute) && minute >= 0 && minute < 60 ? minute : 0,
      // Migration: if the stored value predates Package 3 these keys are undefined.
      // Default streakRiskOn to true so existing reminder-on users get the new alert automatically.
      streakRiskOn: parsed?.streakRiskOn === false ? false : true,
      streakRiskHour: Number.isInteger(srHour) && srHour >= 0 && srHour < 24 ? srHour : 20,
      streakRiskMinute: Number.isInteger(srMinute) && srMinute >= 0 && srMinute < 60 ? srMinute : 0,
    };
  } catch { return defaultReminder(); }
}

export interface ReminderContext {
  /** Dates (YYYY-MM-DD, the app's UTC daily key) on which the player already finished a round. */
  playedDays: ReadonlySet<string>;
  /** Current daily streak in days. */
  streak: number;
  /** Number of listed (non-archive) games the player completed today. Used by the streak risk alert to decide whether the daily round is incomplete. */
  completedTodayCount: number;
  /** Total number of listed games in the daily round. The round is incomplete when completedTodayCount < listedGameCount. */
  listedGameCount: number;
  /** Whether the account has a confirmed Pro subscription. */
  pro: boolean;
  /** Streak freezes remaining this calendar month. */
  freezesLeft: number;
}

export interface PlannedReminder { id: number; at: Date; title: string; body: string }

// --- ID ranges ---
// Daily reminder series: ids 1–7   (cancel range 1–8, unchanged from before)
// Streak risk series:    ids 101–107 (cancel range 101–108)
const DAILY_ID_START = 1;
const DAILY_ID_CANCEL_MAX = 8;
const RISK_ID_START = 101;
const RISK_ID_CANCEL_MAX = 108;

/**
 * One notification per upcoming day at the chosen local time, for the next week. A day on which the player has already played is skipped,
 * and the first reminder mentions the streak when there is one worth protecting. The plan is rebuilt whenever the app opens or a round
 * finishes, so a reminder never nags someone who already played.
 */
export function planReminders(now: Date, reminder: Reminder, ctx: ReminderContext, days = 7): PlannedReminder[] {
  if (!reminder.on) return [];
  const out: PlannedReminder[] = [];
  for (let d = 0; d < days + 1 && out.length < days; d++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, reminder.hour, reminder.minute, 0, 0);
    if (at.getTime() <= now.getTime() + 30000) continue;
    if (ctx.playedDays.has(at.toISOString().slice(0, 10))) continue;
    const first = out.length === 0;
    const atRisk = first && ctx.streak >= 2;
    out.push({ id: DAILY_ID_START + out.length, at, title: "Roundsy", body: atRisk ? "Keep your " + ctx.streak + "-day streak alive. Today's puzzles are waiting." : "Today's puzzles are ready." });
  }
  return out;
}

/**
 * Plans the separate evening streak risk notifications. Fires only when the
 * daily round is incomplete (completedTodayCount < listedGameCount) on a given
 * day. For Pro users with freezes remaining, uses the softer variant.
 *
 * Like planReminders this is a pure function so it can be unit tested.
 */
export function planStreakRiskReminders(now: Date, reminder: Reminder, ctx: ReminderContext, days = 7): PlannedReminder[] {
  // The streak risk series requires the main reminder toggle AND the streak risk toggle to be on.
  if (!reminder.on) return [];
  if (reminder.streakRiskOn === false) return [];
  // Only meaningful when the user has a streak worth protecting.
  if (ctx.streak < 1) return [];

  const riskHour = reminder.streakRiskHour ?? 20;
  const riskMinute = reminder.streakRiskMinute ?? 0;

  const out: PlannedReminder[] = [];
  for (let d = 0; d < days + 1 && out.length < days; d++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, riskHour, riskMinute, 0, 0);
    if (at.getTime() <= now.getTime() + 30000) continue;
    const dayKey = at.toISOString().slice(0, 10);
    if (ctx.playedDays.has(dayKey)) continue;

    // For today (d === 0), we can check actual completion state.
    // For future days we always schedule; the plan is rebuilt after every round finish so stale future alerts are replaced.
    // On today, skip if the daily round is already complete.
    const isToday = d === 0 || (at.toDateString() === now.toDateString());
    if (isToday && ctx.completedTodayCount >= ctx.listedGameCount) continue;

    const proWithFreeze = ctx.pro && ctx.freezesLeft > 0;
    const body = proWithFreeze
      ? "Streak freeze available. Play or let the freeze save your " + ctx.streak + " day streak."
      : "Don't lose your " + ctx.streak + " day streak!";

    out.push({ id: RISK_ID_START + out.length, at, title: "Roundsy", body });
  }
  return out;
}

/** Replaces the scheduled reminders (both daily and streak risk) with a fresh plan (native only). Returns whether reminders are on. */
export async function refreshReminders(ctx: ReminderContext, reminder: Reminder = loadReminder()): Promise<boolean> {
  if (!isNative()) return false;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  // Cancel both id ranges.
  const cancelIds = [
    ...Array.from({ length: DAILY_ID_CANCEL_MAX }, (_, i) => ({ id: DAILY_ID_START + i })),
    ...Array.from({ length: RISK_ID_CANCEL_MAX - RISK_ID_START + 1 }, (_, i) => ({ id: RISK_ID_START + i })),
  ];
  await LocalNotifications.cancel({ notifications: cancelIds });
  if (!reminder.on) return false;
  const now = new Date();
  const dailyPlan = planReminders(now, reminder, ctx);
  const riskPlan = planStreakRiskReminders(now, reminder, ctx);
  const all = [...dailyPlan, ...riskPlan];
  if (all.length) await LocalNotifications.schedule({ notifications: all.map((p) => ({ id: p.id, title: p.title, body: p.body, schedule: { at: p.at } })) });
  return true;
}

/** Turns the daily reminder on or off. Asks for notification permission only when switching on. Returns whether it is on. */
export async function applyReminder(next: Reminder, ctx: ReminderContext = { playedDays: new Set(), streak: 0, completedTodayCount: 0, listedGameCount: 0, pro: false, freezesLeft: 0 }): Promise<boolean> {
  if (!isNative()) return false;
  let on = next.on;
  if (on) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    on = (await LocalNotifications.requestPermissions()).display === "granted";
  }
  const saved = { ...next, on };
  try { localStorage.setItem(REMINDER_KEY, JSON.stringify(saved)); } catch { /* storage unavailable */ }
  await refreshReminders(ctx, saved);
  return on;
}
