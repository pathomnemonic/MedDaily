import { useState } from "react";
import type { AccountController } from "./useAccount";
import { appleSignInEnabled } from "./useAccount";
import { S } from "./strings";

const PRIVACY = "https://pathomnemonic.github.io/StudyBible/privacy.html";

/** Settings card: optional sign-in, cloud backup and account deletion. Nothing in the game requires it. */
export default function AccountCard({ account }: { account: AccountController }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [name, setName] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  if (!account.available) return null;
  const busy = account.busy !== null;
  const { user } = account;

  return <section className="settings-card account-card" aria-label={S.account.sectionLabel}>
    <h2>{S.account.title} <small>{S.account.optional}</small></h2>
    {!user ? <>
      <p>{S.account.signedOutBody}</p>
      <button className="button account-google" onClick={() => void account.signInGoogle()} disabled={busy}>
        <span aria-hidden="true" className="g-mark">G</span>{account.busy === "google" ? S.account.openingGoogle : S.account.continueGoogle}
      </button>
      {appleSignInEnabled && <button className="button account-apple" onClick={() => void account.signInApple()} disabled={busy}>
        <svg aria-hidden="true" className="a-mark" viewBox="0 0 384 512" width="18" height="22"><path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>{account.busy === "apple" ? S.account.openingApple : S.account.signInApple}
      </button>}
      <div className="account-or"><span>{S.account.orUseEmail}</span></div>
      {usePassword ? <form className="account-row" onSubmit={(e) => { e.preventDefault(); void account.signInWithPassword(email, password); }}>
        <input type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email address" />
        <input type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Password" />
        <button className="button button-primary" type="submit" disabled={busy || !email.trim() || !password}>{account.busy === "password" ? S.account.signingIn : S.account.signIn}</button>
        <button className="button button-quiet" type="button" disabled={busy || !email.trim() || !password} onClick={() => void account.signUpWithPassword(email, password)}>{account.busy === "signup" ? S.account.creating : S.account.createAccount}</button>
        <button className="text-button" type="button" onClick={() => { setUsePassword(false); setPassword(""); }}>{S.account.useEmailCode}</button>
      </form> : !account.emailSent ? <form className="account-row" onSubmit={(e) => { e.preventDefault(); void account.sendEmailCode(email); }}>
        <input type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email address" />
        <button className="button button-primary" type="submit" disabled={busy || !email.trim()}>{account.busy === "email" ? S.account.sending : S.account.emailMeCode}</button>
        <button className="text-button" type="button" onClick={() => setUsePassword(true)}>{S.account.usePassword}</button>
      </form> : <form className="account-row" onSubmit={(e) => { e.preventDefault(); void account.verifyEmailCode(code); }}>
        <input inputMode="numeric" autoComplete="one-time-code" placeholder="Code from the email" value={code} onChange={(e) => setCode(e.target.value)} aria-label={"Code sent to " + account.emailSent} />
        <button className="button button-primary" type="submit" disabled={busy || !code.trim()}>{account.busy === "verify" ? S.account.checking : S.account.signIn}</button>
        <button className="text-button" type="button" onClick={() => { setCode(""); account.cancelEmail(); }}>{S.account.useDifferentEmail}</button>
      </form>}
      <p className="account-fine">{S.account.termsPrefix}<a href={import.meta.env.BASE_URL + "terms.html"} target="_blank" rel="noopener noreferrer">{S.account.termsLink}</a>{S.account.andThe}<a href={PRIVACY} target="_blank" rel="noopener noreferrer">{S.account.privacyLink}</a>{S.account.termsSuffix}</p>
    </> : <>
      <p className="account-who"><b>{user.email ?? "Signed in"}</b><span>{user.provider === "google" ? "Google" : user.provider === "apple" ? "Apple" : "Email"}</span></p>
      <form className="account-row" onSubmit={(e) => { e.preventDefault(); void account.saveName(name || account.displayName); }}>
        <input value={name || account.displayName} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Name shown in party rooms" aria-label="Display name" />
        <button className="button button-quiet" type="submit" disabled={busy}>{S.account.saveName}</button>
      </form>
      <label className="setting-row" aria-live="polite"><span><b>{S.account.backUpAuto}</b><small>{S.account.backUpAutoSub}</small></span>
        <input type="checkbox" checked={account.auto} onChange={(e) => account.setAuto(e.target.checked)} /></label>
      <div className="account-row">
        <button className="button button-primary" onClick={() => void account.syncNow()} disabled={busy}>{account.busy === "sync" ? S.account.syncing : S.account.backUpNow}</button>
        <button className="button button-quiet" onClick={() => void account.signOut()} disabled={busy}>{S.account.signOut}</button>
      </div>
      <p className="account-fine">{account.lastSynced ? "Last backed up " + new Date(account.lastSynced).toLocaleString() + "." : S.account.notBackedUp}</p>
      <div className="account-danger">
        <h3>{S.account.deleteTitle}</h3>
        <p>{S.account.deleteBody}</p>
        {!confirming ? <button className="button button-quiet" onClick={() => setConfirming(true)}>{S.account.deletePrompt}</button> : <form className="account-row" onSubmit={(e) => { e.preventDefault(); if (typed.trim().toUpperCase() === "DELETE") { void account.deleteAccount(); setConfirming(false); setTyped(""); } }}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type DELETE to confirm" aria-label="Type DELETE to confirm" autoComplete="off" />
          <button className="button account-delete" type="submit" disabled={busy || typed.trim().toUpperCase() !== "DELETE"}>{account.busy === "delete" ? S.account.deleting : S.account.deleteForever}</button>
          <button className="text-button" type="button" onClick={() => { setConfirming(false); setTyped(""); }}>{S.account.cancel}</button>
        </form>}
      </div>
    </>}
    {account.notice && <p className={"account-notice " + account.notice.kind} role="status" aria-live="polite" onClick={account.dismissNotice}>{account.notice.text}</p>}
  </section>;
}
