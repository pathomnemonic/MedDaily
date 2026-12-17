import { useState } from "react";
import { applyReminder, isNative, loadReminder, type Reminder, type ReminderContext } from "./native";
import { S } from "./strings";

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
      if (next.on && !on) setMessage(S.reminder.permissionOff);
    } catch { setMessage(S.reminder.error); }
    finally { setBusy(false); }
  };

  const time = String(reminder.hour).padStart(2, "0") + ":" + String(reminder.minute).padStart(2, "0");
  const riskTime = String(reminder.streakRiskHour ?? 20).padStart(2, "0") + ":" + String(reminder.streakRiskMinute ?? 0).padStart(2, "0");

  return <section className="settings-card" aria-label={S.reminder.sectionLabel}>
    <h2>{S.reminder.title}</h2>
    <p>{S.reminder.body}</p>
    <label className="setting-row"><span><b>{S.reminder.toggleLabel}</b><small>{S.reminder.toggleSub}</small></span>
      <input type="checkbox" checked={reminder.on} disabled={busy} onChange={(e) => void apply({ ...reminder, on: e.target.checked })} /></label>
    <div className="account-row"><label htmlFor="reminder-time" style={{ fontWeight: 700, fontSize: 13 }}>{S.reminder.timeLabel}</label>
      <input id="reminder-time" type="time" value={time} disabled={busy} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (Number.isFinite(h) && Number.isFinite(m)) void apply({ ...reminder, hour: h, minute: m }); }} /></div>

    <h2 style={{ marginTop: 16 }}>{S.reminder.riskTitle}</h2>
    <p>{S.reminder.riskBody}</p>
    <label className="setting-row"><span><b>{S.reminder.riskToggle}</b><small>{S.reminder.riskToggleSub}</small></span>
      <input type="checkbox" checked={reminder.streakRiskOn !== false} disabled={busy || !reminder.on} onChange={(e) => void apply({ ...reminder, streakRiskOn: e.target.checked })} /></label>
    <div className="account-row"><label htmlFor="risk-time" style={{ fontWeight: 700, fontSize: 13 }}>{S.reminder.riskTimeLabel}</label>
      <input id="risk-time" type="time" value={riskTime} disabled={busy || !reminder.on} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (Number.isFinite(h) && Number.isFinite(m)) void apply({ ...reminder, streakRiskHour: h, streakRiskMinute: m }); }} /></div>

    {message && <p className="account-notice error" role="status" aria-live="polite">{message}</p>}
  </section>;
}
