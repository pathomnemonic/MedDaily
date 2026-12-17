import type { AccountController } from "./useAccount";
import type { PurchasesController } from "./usePurchases";
import { PRO_PRODUCTS, type PlanPrice } from "./purchases";
import Icon from "./components/Icon";
import { S } from "./strings";

const PRIVACY = "https://pathomnemonic.github.io/StudyBible/privacy.html";
const TERMS = import.meta.env.BASE_URL + "terms.html";

const PLAN_NAMES: Record<string, string> = { pro_monthly: "Monthly", pro_yearly: "Yearly", pro_lifetime: "Lifetime" };

/** The price line for a plan: the store price with its period, e.g. "$9.99 / year". */
export function planLine(price: { priceText: string; period: string }): string {
  return price.priceText + (price.period === "P1Y" ? " / year" : price.period === "P1M" ? " / month" : "");
}

/** The per month equivalent for a yearly price, e.g. "$0.83 / month", or null when it does not apply. */
export function perMonthLine(price: { priceMicros: number; currency: string; period: string }): string | null {
  if (price.period !== "P1Y" || !price.priceMicros) return null;
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: price.currency || "USD" }).format(price.priceMicros / 12 / 1_000_000) + " / month";
  } catch { return null; }
}

const dateText = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : "";

/** The Roundsy Pro paywall: benefits, the account trial, both plans with store prices, restore, and the legal links. */
export default function PaywallPage({ account, purchases, onSignIn }: { account: AccountController; purchases: PurchasesController; onSignIn: () => void }) {
  const priceFor = (id: string): PlanPrice | null => purchases.prices.find((p) => p.id === id) ?? null;
  const ent = account.entitlement;
  const busy = purchases.busy !== null || account.busy !== null;
  return <div className="paywall-page page-enter" role="region" aria-label={S.paywall.eyebrow}>
    <div className="friends-hero"><span className="eyebrow">{S.paywall.eyebrow}</span><h1>{S.paywall.title}</h1><p>{S.paywall.subtitle}</p></div>

    <section className="settings-card paywall-benefits" aria-label="Benefits">
      <div className="paywall-benefit"><span className="paywall-benefit-icon"><Icon name="calendar" size={30} /></span><span><b>{S.paywall.archiveTitle}</b><small>{S.paywall.archiveBody}</small></span></div>
      <div className="paywall-benefit"><span className="paywall-benefit-icon snow">❄</span><span><b>{S.paywall.freezeTitle}</b><small>{S.paywall.freezeBody}</small></span></div>
    </section>

    {account.pro ? <section className="settings-card paywall-active">
      <span className="eyebrow">{S.paywall.yourPlan}</span>
      <h2>Pro is on{ent ? " · " + (PLAN_NAMES[ent.plan] ?? "Pro") : ""}</h2>
      <p>{ent?.status === "trialing" || ent?.source === "trial"
        ? "Your free trial runs until " + dateText(ent.trial_ends_at) + ". Enjoy the archive and the freezes."
        : ent?.current_period_end
          ? "Your plan stays active until " + dateText(ent.current_period_end) + ". Manage or cancel it any time in your store account."
          : "Pro is active on this account. Manage or cancel it any time in your store account."}</p>
      <div className="account-row">
        <button className="button button-primary" onClick={() => void purchases.manage()} disabled={busy}>{purchases.busy === "manage" ? S.paywall.opening : S.paywall.manageSubscription}</button>
        {purchases.native && <button className="button button-quiet" onClick={() => void purchases.restore()} disabled={busy}>{S.paywall.restorePurchases}</button>}
      </div>
    </section> : <>
      {!account.user ? <section className="settings-card paywall-join">
        <span className="eyebrow">{S.paywall.freeAccountNeeded}</span>
        <h2>{S.paywall.proLivesOnAccount}</h2>
        <p>{S.paywall.proLivesOnAccountBody}</p>
        <button className="button button-primary" onClick={onSignIn}>{S.paywall.signInFromOptions}</button>
      </section> : account.trialAvailable ? <section className="settings-card paywall-trial">
        <span className="eyebrow">{S.paywall.tryItFirst}</span>
        <h2>{S.paywall.trialTitle}</h2>
        <p>{S.paywall.trialBody}</p>
        <button className="button button-primary paywall-trial-button" onClick={() => void account.startTrial()} disabled={busy}>{account.busy === "trial" ? S.paywall.starting : S.paywall.startTrial}</button>
      </section> : null}

      <section className="settings-card paywall-plans">
        <span className="eyebrow">{S.paywall.pickAPlan}</span>
        <div className="paywall-plan-list">
          {PRO_PRODUCTS.map((p) => {
            const price = priceFor(p.id) ?? { id: p.id, priceText: p.listPrice, priceMicros: p.listMicros, currency: "USD", period: p.period, trialDays: 0 };
            const per = perMonthLine(price);
            return <button key={p.id} className="paywall-plan" aria-label={p.label + " plan"} onClick={() => void purchases.buy(p.id)} disabled={busy || !account.user}>
              <span className="paywall-plan-head"><b>{p.label}</b>{p.blurb && <span className="paywall-badge">{p.blurb}</span>}{price.trialDays > 0 && <span className="paywall-badge">{price.trialDays} DAY FREE TRIAL</span>}</span>
              <span className="paywall-plan-price">{planLine(price)}</span>
              <small>{per ?? (p.id === "roundsy_pro_yearly" ? S.paywall.yearlyBlurb : S.paywall.monthlyBlurb)}</small>
              <span className="paywall-plan-cta">{purchases.busy === p.id ? S.paywall.opening : S.paywall.subscribe}</span>
            </button>;
          })}
        </div>
        {purchases.native && <button className="text-button" onClick={() => void purchases.restore()} disabled={busy}>{purchases.busy === "restore" ? S.paywall.restoring : S.paywall.restorePurchases}</button>}
        {purchases.note && <p className="account-fine">{purchases.note}</p>}
      </section>
    </>}

    <p className="account-fine paywall-fine">{S.paywall.fine}<a href={TERMS} target="_blank" rel="noopener noreferrer">{S.paywall.termsLink}</a>{S.paywall.andThe}<a href={PRIVACY} target="_blank" rel="noopener noreferrer">{S.paywall.privacyLink}</a>{S.paywall.finePeriod}</p>
  </div>;
}
