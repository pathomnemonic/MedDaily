# Build 5 Provenance Record

This file binds Build 5 of Roundsy to its source, so every future question
about what was in the build has one place to look.

## Source

| Field | Value |
|---|---|
| Repository | pathomnemonic/MedDaily |
| Branch | origin/main |
| Source commit | 740bab48b1de8e482708642e18fa4947bd5c382c |
| Commit message | Billing audit: fixes and tests for the Stripe and store purchase functions (#183) |
| Commit date | Dec 13, 2026 |
| Marketing version | 1.0 |
| Bundle identifier | com.pathomnemonic.roundsy |
| Build number source | Codemagic $BUILD_NUMBER, written into CURRENT_PROJECT_VERSION at build time |

## Fields to fill at build time

These are unknown until the Codemagic ios-release workflow runs. Fill them
in by hand (or by a CI step) once the values exist.

| Field | Value |
|---|---|
| Codemagic build number | _(fill after the Codemagic run)_ |
| Build date | _(fill after the Codemagic run)_ |
| TestFlight upload result | _(fill after the Codemagic run)_ |
| App Store Connect build state | _(fill after console verification)_ |

None of the fields above is asserted as done. This record exists so that
the binding between source and binary is never lost again, as it was for
Build 4.

## Payment stack self check

The script `scripts/check-pro-stack.mjs` and the vitest suite
`src/pro-stack.test.ts` together assert that the full Pro payment stack
is present in source and survives into the built bundle. The Codemagic
ios-release workflow runs the built bundle mode after `npm run build`,
and fails the build if anything is missing. See the script header for
usage.

## Listing vs. promise audit

The table below compares what the paywall promises, what the repo listing
draft promises, and what the source actually ships. The listing draft
lives in `docs/STORE_LAUNCH.md`.

| Feature | Paywall (src/Paywall.tsx) | Listing draft (docs/STORE_LAUNCH.md) | Source ships? |
|---|---|---|---|
| Purchase flow (native store) | Yes (buy button per plan) | Not mentioned | Yes (src/purchases.ts, src/usePurchases.ts) |
| Monthly plan, $0.99/mo | Yes (roundsy_pro_monthly, P1M, $0.99) | Not mentioned | Yes (PRO_PRODUCTS in src/purchases.ts) |
| Yearly plan, $9.99/yr | Yes (roundsy_pro_yearly, P1Y, $9.99, BEST VALUE) | Not mentioned | Yes (PRO_PRODUCTS in src/purchases.ts) |
| Account trial (7 days, no card) | Yes ("7 days of Pro, free. No card.") | Not mentioned | Yes (account.trialAvailable / account.startTrial in Paywall.tsx) |
| Store trial (free pricing phase) | Yes (offerData reads FREE_TRIAL phase, badge shown) | Not mentioned | Yes (offerData/bestOffer in src/purchases.ts) |
| Restore purchases | Yes (button on paywall, native only) | Not mentioned | Yes (restoreStorePurchases in src/purchases.ts) |
| Entitlement decided on server | Yes (verifyPurchase / refreshPro in usePurchases) | Not mentioned | Yes (roundsy-iap-verify, roundsy-checkout, roundsy-stripe-webhook) |
| Archive play (Pro gated) | Yes ("The full archive") | Not mentioned | Yes (src/archive.ts; Pro gating in app flow) |
| Streak freezes (Pro only, 2/mo) | Yes ("Two freezes a month") | Not mentioned | Yes (FREEZES_PER_MONTH = 2 in src/freezes.ts) |
| Webhooks (Stripe) | Not visible to user | Not mentioned | Yes (roundsy-stripe-webhook/index.js) |
| Web checkout (Stripe fallback) | Yes (account.checkoutUrl on web) | Not mentioned | Yes (roundsy-checkout/index.js) |
| Manage subscription | Yes (button when Pro is active) | Not mentioned | Yes (manageStoreSubscriptions / account.portalUrl) |

**Gap flagged:** The listing draft in `docs/STORE_LAUNCH.md` does not
mention Pro, the archive, streak freezes, prices, or a trial at all. If
the live App Store Connect listing or the subscription products promise
Pro features, the draft in this repo is not the text to submit with. The
owner must verify the live listing in App Store Connect and ensure it
matches what the binary ships before resubmission. This file does not
invent new listing copy; it only flags the gap.
