import { useState } from "react";
import { applyReminder, isNative, loadReminder, type Reminder, type ReminderContext } from "./native";

/** Native app only: an optional daily notification with an optional evening streak risk alert. Needs the system's notification permission, asked only when switched on. */
export default function ReminderCard({ context }: { context: ReminderContext }) {
  const [reminder, setReminder] = useState<Reminder>(() => loadReminder());
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!isNative()) return null;

  const apply = async (next: Reminder) => {
    setBusy(true); setMessage("");
    try {
      const on = await applyReminder(next, context);
      setReminder({ ...next, on });
      if (next.on && !on) setMessage("Notifications are turned off for Roundsy in your phone's settings.");
    } catch { setMessage("Couldn't change the reminder. Try again."); }
    finally { setBusy(false); }
  };

  const time = String(reminder.hour).padStart(2, "0") + ":" + String(reminder.minute).padStart(2, "0");
  const riskTime = String(reminder.streakRiskHour ?? 20).padStart(2, "0") + ":" + String(reminder.streakRiskMinute ?? 0).padStart(2, "0");

  return <section className="settings-card" aria-label="Daily reminder">
    <h2>Daily reminder</h2>
    <p>One notification a day at the time you choose, and it skips days you have already played. It mentions your streak when you have one to protect. It stays on your phone.</p>
    <label className="setting-row"><span><b>Remind me daily</b><small>Turn it off any time.</small></span>
      <input type="checkbox" checked={reminder.on} disabled={busy} onChange={(e) => void apply({ ...reminder, on: e.target.checked })} /></label>
    <div className="account-row"><label htmlFor="reminder-time" style={{ fontWeight: 700, fontSize: 13 }}>Time</label>
      <input id="reminder-time" type="time" value={time} disabled={busy} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (Number.isFinite(h) && Number.isFinite(m)) void apply({ ...reminder, hour: h, minute: m }); }} /></div>

    <h2 style={{ marginTop: 16 }}>Streak risk alert</h2>
    <p>A separate evening notification when you haven't finished the daily round yet. If you have a Pro streak freeze available it will let you know.</p>
    <label className="setting-row"><span><b>Evening streak alert</b><small>Fires only when you have a streak to protect and haven't finished the round.</small></span>
      <input type="checkbox" checked={reminder.streakRiskOn !== false} disabled={busy || !reminder.on} onChange={(e) => void apply({ ...reminder, streakRiskOn: e.target.checked })} /></label>
    <div className="account-row"><label htmlFor="risk-time" style={{ fontWeight: 700, fontSize: 13 }}>Alert time</label>
      <input id="risk-time" type="time" value={riskTime} disabled={busy || !reminder.on} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (Number.isFinite(h) && Number.isFinite(m)) void apply({ ...reminder, streakRiskHour: h, streakRiskMinute: m }); }} /></div>

    {message && <p className="account-notice error" role="status">{message}</p>}
  </section>;
}
