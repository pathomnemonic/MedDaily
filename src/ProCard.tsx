import type { AccountController } from "./useAccount";
import type { PurchasesController } from "./usePurchases";
import { S } from "./strings";

/** Settings card for Roundsy Pro: status when active, the trial and the way to the paywall when not. */
export default function ProCard({ account, purchases, onOpenPaywall }: { account: AccountController; purchases: PurchasesController; onOpenPaywall: () => void }) {
  if (!account.available) return null;
  const busy = purchases.busy !== null || account.busy !== null;
  return <section className="settings-card account-card" aria-label={S.pro.sectionLabel}>
    <h2>{S.pro.title} <small>{account.pro ? S.pro.active : S.pro.optionalTag}</small></h2>
    {account.pro ? <>
      <p>{S.pro.activeBody}</p>
      <div className="account-row">
        <button className="button button-primary" onClick={() => void purchases.manage()} disabled={busy}>{purchases.busy === "manage" ? S.pro.opening : S.pro.manageSubscription}</button>
        <button className="button button-quiet" onClick={onOpenPaywall}>{S.pro.proDetails}</button>
      </div>
    </> : <>
      <p>{S.pro.inactiveBody}</p>
      <div className="account-row">
        {account.user && account.trialAvailable && <button className="button button-primary" onClick={() => void account.startTrial()} disabled={busy}>{account.busy === "trial" ? S.pro.starting : S.pro.startTrial}</button>}
        <button className="button button-soft" onClick={onOpenPaywall}>{S.pro.seeProButton}</button>
      </div>
      {purchases.native && <button className="text-button" onClick={() => void purchases.restore()} disabled={busy}>{purchases.busy === "restore" ? S.pro.restoring : S.pro.restorePurchases}</button>}
    </>}
    {purchases.note && <p className="account-fine">{purchases.note}</p>}
  </section>;
}
