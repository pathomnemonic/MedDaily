// Tests for the pure billing rules the Roundsy edge functions share. Run by `npm test` (vitest) with the rest.
import { describe, expect, it } from "vitest";
import {
  signPayload, verifyStripeSignature, subscriptionUntil, handleEvent, priceProblem, checkoutParams, activeStoreGrant,
  chargeReturned, grantsFromSubscriptions, GRACE_SECONDS
} from "./roundsy-billing.js";
import {
  parseGoogleSubscription, parseAppleTransaction, grantFor, describeStoreProduct, tokenKey, googleConfigured, appleStoreConfigured
} from "./roundsy-storeverify.js";

const NOW = 1_800_000_000;
const DAY = 86400;
const iso = (sec) => new Date(sec * 1000).toISOString();

describe("Stripe webhook signatures", () => {
  it("accepts a correctly signed, recent body", async () => {
    const body = '{"id":"evt_1"}';
    const sig = await signPayload(body, "whsec_x", NOW);
    expect(await verifyStripeSignature(body, "t=" + NOW + ",v1=" + sig, "whsec_x", NOW)).toBe(true);
  });
  it("refuses a wrong secret, a changed body, a stale time, and a missing header or secret", async () => {
    const body = '{"id":"evt_1"}';
    const sig = await signPayload(body, "whsec_x", NOW);
    const header = "t=" + NOW + ",v1=" + sig;
    expect(await verifyStripeSignature(body, header, "whsec_other", NOW)).toBe(false);
    expect(await verifyStripeSignature(body + " ", header, "whsec_x", NOW)).toBe(false);
    expect(await verifyStripeSignature(body, header, "whsec_x", NOW + 301)).toBe(false);
    expect(await verifyStripeSignature(body, "", "whsec_x", NOW)).toBe(false);
    expect(await verifyStripeSignature(body, header, "", NOW)).toBe(false);
  });
});

const sub = (extra = {}) => ({ id: "sub_1", status: "active", current_period_end: NOW + 20 * DAY, metadata: { user_id: "u1", plan: "pro_monthly" }, ...extra });

describe("subscription periods", () => {
  it("grants until the period end plus the grace window", () => {
    expect(subscriptionUntil(sub(), NOW)).toBe(iso(NOW + 20 * DAY + GRACE_SECONDS));
  });
  it("gives nothing for a cancelled subscription or one long past its end", () => {
    expect(subscriptionUntil(sub({ status: "canceled" }), NOW)).toBe("");
    expect(subscriptionUntil(sub({ current_period_end: NOW - 10 * DAY }), NOW)).toBe("");
  });
  it("lists only live subscriptions for a customer", () => {
    const grants = grantsFromSubscriptions([sub(), sub({ id: "sub_2", status: "canceled" })], NOW);
    expect(grants).toHaveLength(1);
    expect(grants[0].plan).toBe("pro_monthly");
  });
});

function fakeDeps(over = {}) {
  const calls = [];
  const deps = {
    now: NOW,
    calls,
    rpc: async (name, args) => { calls.push([name, args]); if (name === "user_stripe_customer") return "cus_1"; if (name === "stripe_customer_user") return "u1"; return null; },
    getSubscription: async () => sub(),
    getCharge: async (id) => ({ id, refunded: false, disputed: false, invoice: "in_1" }),
    getInvoice: async () => ({ id: "in_1", subscription: "sub_1" }),
    listSubscriptions: async () => [],
    isPaymentReturned: async () => false,
    setSubscriptionRef: async () => undefined,
    ...over
  };
  return deps;
}
const grantCalls = (d) => d.calls.filter(([n]) => n === "grant_pro");
const revokeCalls = (d) => d.calls.filter(([n]) => n === "revoke_pro_source");

describe("Stripe events", () => {
  const session = (extra = {}) => ({ type: "checkout.session.completed", data: { object: { client_reference_id: "u1", payment_status: "paid", customer: "cus_1", subscription: "sub_1", metadata: { plan: "pro_monthly" }, ...extra } } });
  it("grants Pro for a paid checkout and links the customer", async () => {
    const d = fakeDeps();
    const out = await handleEvent(session(), d);
    expect(out.handled).toBe(true);
    expect(d.calls[0][0]).toBe("link_stripe_customer");
    expect(grantCalls(d)).toHaveLength(1);
    expect(grantCalls(d)[0][1]).toMatchObject({ p_user: "u1", p_plan: "pro_monthly", p_source: "stripe", p_status: "active" });
  });
  it("grants nothing for an unpaid checkout or one for a cancelled subscription", async () => {
    const d1 = fakeDeps();
    expect((await handleEvent(session({ payment_status: "unpaid" }), d1)).handled).toBe(false);
    expect(grantCalls(d1)).toHaveLength(0);
    const d2 = fakeDeps({ getSubscription: async () => sub({ status: "canceled" }) });
    expect((await handleEvent(session(), d2)).handled).toBe(false);
    expect(grantCalls(d2)).toHaveLength(0);
  });
  it("renews on a paid invoice, but not when that invoice's charge was refunded", async () => {
    const inv = { type: "invoice.paid", data: { object: { id: "in_1", subscription: "sub_1", customer: "cus_1", charge: "ch_1" } } };
    const ok = fakeDeps();
    expect((await handleEvent(inv, ok)).action).toBe("renewal");
    expect(grantCalls(ok)).toHaveLength(1);
    const refunded = fakeDeps({ getCharge: async (id) => ({ id, refunded: true }) });
    expect((await handleEvent(inv, refunded)).handled).toBe(false);
    expect(grantCalls(refunded)).toHaveLength(0);
  });
  it("revokes the web source when a subscription ends, and puts back a second subscription the member still holds", async () => {
    const ended = { type: "customer.subscription.deleted", data: { object: { id: "sub_old", customer: "cus_1", metadata: { user_id: "u1", plan: "pro_monthly" } } } };
    const alone = fakeDeps();
    expect((await handleEvent(ended, alone)).action).toBe("subscription_ended");
    expect(revokeCalls(alone)).toHaveLength(1);
    expect(grantCalls(alone)).toHaveLength(0);
    const holding = fakeDeps({ listSubscriptions: async () => [sub({ id: "sub_new", metadata: { user_id: "u1", plan: "pro_yearly" } }), { id: "sub_old", status: "canceled", metadata: { plan: "pro_monthly" } }] });
    await handleEvent(ended, holding);
    expect(revokeCalls(holding)).toHaveLength(1);
    expect(grantCalls(holding)).toHaveLength(1);
    expect(grantCalls(holding)[0][1].p_plan).toBe("pro_yearly");
  });
  it("takes Pro back on a refund of the current period, restores it when a dispute is won, and ignores old invoices", async () => {
    const cur = { id: "ch_1", refunded: true, invoice: "in_1" };
    const refund = { type: "charge.refunded", data: { object: cur } };
    const d = fakeDeps({ getCharge: async () => cur, getSubscription: async () => sub({ latest_invoice: "in_1" }) });
    expect((await handleEvent(refund, d)).action).toBe("pro_monthly_refunded");
    expect(revokeCalls(d)).toHaveLength(1);
    const old = fakeDeps({ getCharge: async () => cur, getSubscription: async () => sub({ latest_invoice: "in_2" }) });
    expect((await handleEvent(refund, old)).handled).toBe(false);
    expect(revokeCalls(old)).toHaveLength(0);
    const won = { id: "ch_1", refunded: false, disputed: true, dispute: { status: "won" }, invoice: "in_1" };
    const dispute = { type: "charge.dispute.closed", data: { object: { charge: "ch_1" } } };
    const g = fakeDeps({ getCharge: async () => won, getSubscription: async () => sub({ latest_invoice: "in_1" }) });
    expect((await handleEvent(dispute, g)).action).toBe("pro_monthly_restored");
    expect(grantCalls(g)).toHaveLength(1);
  });
  it("treats only refunds and lost or open disputes as money returned", () => {
    expect(chargeReturned({ refunded: true })).toBe(true);
    expect(chargeReturned({ disputed: true, dispute: { status: "needs_response" } })).toBe(true);
    expect(chargeReturned({ disputed: true, dispute: { status: "won" } })).toBe(false);
    expect(chargeReturned({ disputed: false })).toBe(false);
  });
});

describe("web checkout rules", () => {
  it("only sells a Price that renews the way the plan needs", () => {
    const monthly = { active: true, unit_amount: 99, recurring: { interval: "month", interval_count: 1 } };
    expect(priceProblem("roundsy_pro_monthly", monthly)).toBe("");
    expect(priceProblem("roundsy_pro_yearly", monthly)).toMatch(/renews P1M/);
    expect(priceProblem("roundsy_pro_monthly", { ...monthly, active: false })).toMatch(/archived/);
  });
  it("builds a subscription checkout tied to the account, and refuses an unknown plan or a missing site address", () => {
    const env = { ROUNDSY_STRIPE_PRICE_MONTHLY: "price_m", SITE_URL: "https://example.test/app/" };
    const f = checkoutParams("pro_monthly", "u1", env, {});
    expect(f.mode).toBe("subscription");
    expect(f.client_reference_id).toBe("u1");
    expect(f["subscription_data[metadata][plan]"]).toBe("pro_monthly");
    expect(f.success_url).toBe("https://example.test/app/?pro=success");
    expect(() => checkoutParams("nope", "u1", env)).toThrow();
    expect(() => checkoutParams("pro_monthly", "u1", { ...env, SITE_URL: "" })).toThrow();
  });
  it("refuses a second, web subscription for an account already paying through a phone store", () => {
    const live = { source: "apple", plan: "pro_yearly", status: "active", current_period_end: iso(NOW + 10 * DAY) };
    expect(activeStoreGrant([live], NOW)).toBe(live);
    expect(activeStoreGrant([{ ...live, current_period_end: iso(NOW - DAY) }], NOW)).toBeNull();
    expect(activeStoreGrant([{ ...live, status: "expired" }], NOW)).toBeNull();
    expect(activeStoreGrant([{ ...live, source: "trial" }, { ...live, source: "stripe" }], NOW)).toBeNull();
    expect(activeStoreGrant([], NOW)).toBeNull();
  });
});

describe("store purchase checks", () => {
  it("knows exactly the two Roundsy subscription ids", () => {
    expect(describeStoreProduct("roundsy_pro_monthly")).toEqual({ kind: "subscription", plan: "pro_monthly" });
    expect(describeStoreProduct("roundsy_pro_yearly")).toEqual({ kind: "subscription", plan: "pro_yearly" });
    expect(describeStoreProduct("something_else")).toBeNull();
  });
  it("reads Google subscription states: active and cancelled-but-paid are valid, a cut-short expiry is a revocation, a natural expiry is not", () => {
    const li = (end) => [{ productId: "roundsy_pro_monthly", expiryTime: iso(end) }];
    expect(parseGoogleSubscription({ subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", lineItems: li(NOW + DAY) }, NOW)).toMatchObject({ valid: true, revoked: false, pending: false });
    expect(parseGoogleSubscription({ subscriptionState: "SUBSCRIPTION_STATE_CANCELED", lineItems: li(NOW + DAY) }, NOW).valid).toBe(true);
    expect(parseGoogleSubscription({ subscriptionState: "SUBSCRIPTION_STATE_EXPIRED", lineItems: li(NOW + DAY) }, NOW)).toMatchObject({ valid: false, revoked: true });
    expect(parseGoogleSubscription({ subscriptionState: "SUBSCRIPTION_STATE_EXPIRED", lineItems: li(NOW - DAY) }, NOW)).toMatchObject({ valid: false, revoked: false });
    expect(parseGoogleSubscription({ subscriptionState: "SUBSCRIPTION_STATE_ON_HOLD", lineItems: li(NOW + DAY) }, NOW).valid).toBe(false);
    expect(parseGoogleSubscription({ subscriptionState: "SUBSCRIPTION_STATE_PENDING", lineItems: [] }, NOW).pending).toBe(true);
    expect(parseGoogleSubscription({ subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", lineItems: li(NOW + DAY) }, NOW).productIds).toEqual(["roundsy_pro_monthly"]);
  });
  it("reads Apple transactions: right bundle only, revoked and expired handled", () => {
    const tx = (extra = {}) => ({ bundleId: "com.pathomnemonic.roundsy", productId: "roundsy_pro_yearly", type: "Auto-Renewable Subscription", expiresDate: (NOW + DAY) * 1000, originalTransactionId: "100", ...extra });
    expect(parseAppleTransaction(tx(), "com.pathomnemonic.roundsy", NOW)).toMatchObject({ valid: true, revoked: false, key: "100", productId: "roundsy_pro_yearly" });
    expect(parseAppleTransaction(tx({ bundleId: "com.other.app" }), "com.pathomnemonic.roundsy", NOW)).toBeNull();
    expect(parseAppleTransaction(tx({ revocationDate: NOW * 1000 }), "com.pathomnemonic.roundsy", NOW)).toMatchObject({ valid: false, revoked: true });
    expect(parseAppleTransaction(tx({ expiresDate: (NOW - DAY) * 1000 }), "com.pathomnemonic.roundsy", NOW)).toMatchObject({ valid: false, revoked: false });
    expect(parseAppleTransaction(null, "x", NOW)).toBeNull();
  });
  it("turns a checked purchase into the right grant or revocation, and nothing for an expired one", () => {
    const product = describeStoreProduct("roundsy_pro_yearly");
    const valid = grantFor(product, { valid: true, revoked: false, expiresAt: NOW + DAY }, "u1", "apple");
    expect(valid.rpc).toBe("grant_pro");
    expect(valid.args).toMatchObject({ p_user: "u1", p_plan: "pro_yearly", p_source: "apple", p_status: "active", p_period_end: iso(NOW + DAY + GRACE_SECONDS) });
    expect(grantFor(product, { valid: false, revoked: true, expiresAt: 0 }, "u1", "google")).toEqual({ rpc: "revoke_pro_source", args: { p_user: "u1", p_source: "google" } });
    expect(grantFor(product, { valid: false, revoked: false, expiresAt: NOW - DAY }, "u1", "google")).toBeNull();
    expect(grantFor(null, { valid: true }, "u1", "apple")).toBeNull();
  });
  it("keeps only a hash of a purchase token, and reports which store secrets are set", async () => {
    const a = await tokenKey("token-abcdef");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(await tokenKey("token-abcdef"));
    expect(a).not.toBe(await tokenKey("token-abcdeg"));
    expect(googleConfigured({ GOOGLE_SA_EMAIL: "a", GOOGLE_SA_PRIVATE_KEY: "b", GOOGLE_PLAY_PACKAGE: "c" })).toBe(true);
    expect(googleConfigured({ GOOGLE_SA_EMAIL: "a" })).toBe(false);
    expect(appleStoreConfigured({ APPLE_IAP_ISSUER_ID: "i", APPLE_IAP_KEY_ID: "k", APPLE_IAP_PRIVATE_KEY: "p", APPLE_BUNDLE_ID: "b" })).toBe(true);
    expect(appleStoreConfigured({})).toBe(false);
  });
});
