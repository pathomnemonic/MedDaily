#!/usr/bin/env node

/**
 * check-pro-stack.mjs
 *
 * Payment stack self check for Roundsy. Two modes:
 *
 *   Source mode (default):
 *     node scripts/check-pro-stack.mjs
 *     Reads the source tree and asserts that every piece of the Pro
 *     payment stack is present and consistent.
 *
 *   Built bundle mode:
 *     node scripts/check-pro-stack.mjs --dist <path>
 *     Reads the built output directory and asserts that product ids and
 *     paywall plan labels survive into the bundle.
 *
 * Exit code 0 on success, 1 on any failure. Every failure is printed
 * before exit so the CI log shows exactly what is missing.
 *
 * This script has no dependencies beyond Node 18+ built ins.
 */

import { readFileSync, readdirSync, existsSync } from "fs";
import { join, resolve } from "path";

const ROOT = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const distIndex = args.indexOf("--dist");
const distPath = distIndex >= 0 ? resolve(args[distIndex + 1] || "dist") : null;

const failures = [];
function fail(msg) { failures.push(msg); }
function read(rel) { return readFileSync(join(ROOT, rel), "utf8"); }

function sourceMode() {
  console.log("check-pro-stack: source mode\n");

  // 1. PRO_PRODUCTS ids, plans, and list prices in src/purchases.ts
  const purchases = read("src/purchases.ts");

  const hasMonthlyId = purchases.includes('"roundsy_pro_monthly"');
  const hasYearlyId = purchases.includes('"roundsy_pro_yearly"');
  if (!hasMonthlyId) fail("src/purchases.ts missing product id roundsy_pro_monthly");
  if (!hasYearlyId) fail("src/purchases.ts missing product id roundsy_pro_yearly");

  const hasMonthlyPlan = purchases.includes('"pro_monthly"');
  const hasYearlyPlan = purchases.includes('"pro_yearly"');
  if (!hasMonthlyPlan) fail("src/purchases.ts missing plan pro_monthly");
  if (!hasYearlyPlan) fail("src/purchases.ts missing plan pro_yearly");

  if (!purchases.includes('"$0.99"')) fail('src/purchases.ts missing list price "$0.99"');
  if (!purchases.includes('"$9.99"')) fail('src/purchases.ts missing list price "$9.99"');

  if (!purchases.includes('"P1M"')) fail("src/purchases.ts missing period P1M");
  if (!purchases.includes('"P1Y"')) fail("src/purchases.ts missing period P1Y");

  // 2. Paywall renders both plans, restore, manage, and both trial paths
  const paywall = read("src/Paywall.tsx");

  if (!paywall.includes("PRO_PRODUCTS")) fail("src/Paywall.tsx does not reference PRO_PRODUCTS");
  if (!paywall.includes("Monthly")) fail("src/Paywall.tsx missing Monthly plan label");
  if (!paywall.includes("Yearly")) fail("src/Paywall.tsx missing Yearly plan label");

  // Restore button (native only, on the paywall)
  const hasRestore = paywall.includes("Restore purchases") || paywall.includes("Restoring");
  if (!hasRestore) fail("src/Paywall.tsx missing restore purchases button");

  // Manage subscription button
  const hasManage = paywall.includes("Manage subscription") || paywall.includes("purchases.manage");
  if (!hasManage) fail("src/Paywall.tsx missing manage subscription button");

  // Account trial path (no card, 7 day)
  if (!paywall.includes("startTrial")) fail("src/Paywall.tsx missing account trial path (startTrial)");
  if (!paywall.includes("trialAvailable")) fail("src/Paywall.tsx missing trialAvailable check");

  // Store trial path (FREE_TRIAL badge from offerData)
  if (!paywall.includes("trialDays")) fail("src/Paywall.tsx missing store trial display (trialDays)");
  if (!paywall.includes("FREE TRIAL")) fail("src/Paywall.tsx missing FREE TRIAL badge text");

  // 3. Entitlement decided by server path
  const usePurchases = read("src/usePurchases.ts");
  if (!usePurchases.includes("verifyPurchase")) fail("src/usePurchases.ts missing verifyPurchase (server verification)");
  if (!usePurchases.includes("refreshPro")) fail("src/usePurchases.ts missing refreshPro (server entitlement reread)");

  // 4. Archive play is Pro gated
  const archive = read("src/archive.ts");
  if (!archive.includes("archiveDays")) fail("src/archive.ts missing archiveDays function");
  if (!archive.includes("ARCHIVE_START_DAY")) fail("src/archive.ts missing ARCHIVE_START_DAY");

  // 5. FREEZES_PER_MONTH is 2
  const freezes = read("src/freezes.ts");
  if (!freezes.includes("FREEZES_PER_MONTH = 2")) fail("src/freezes.ts missing FREEZES_PER_MONTH = 2");

  // 6. Server functions and shared billing files exist
  const serverFiles = [
    "supabase/functions/roundsy-checkout/index.js",
    "supabase/functions/roundsy-iap-verify/index.js",
    "supabase/functions/roundsy-stripe-webhook/index.js",
    "supabase/functions/_shared/roundsy-billing.js",
    "supabase/functions/_shared/roundsy-storeverify.js",
  ];
  for (const f of serverFiles) {
    if (!existsSync(join(ROOT, f))) fail("Server file missing: " + f);
  }

  // 7. Webhook handler is named in the shared billing file
  const billing = read("supabase/functions/_shared/roundsy-billing.js");
  if (!billing.includes("handleEvent")) fail("roundsy-billing.js missing handleEvent (webhook handler)");
  if (!billing.includes("verifyStripeSignature")) fail("roundsy-billing.js missing verifyStripeSignature");

  // 8. Store verify shared file references PRODUCTS
  const storeverify = read("supabase/functions/_shared/roundsy-storeverify.js");
  if (!storeverify.includes("PRODUCTS")) fail("roundsy-storeverify.js missing PRODUCTS import/reference");
  if (!storeverify.includes("grantFor")) fail("roundsy-storeverify.js missing grantFor function");
}

function distMode(distDir) {
  console.log("check-pro-stack: built bundle mode (" + distDir + ")\n");

  if (!existsSync(distDir)) {
    fail("dist directory does not exist: " + distDir);
    return;
  }

  // Gather all JS files in the dist directory (Vite hashes them into assets/)
  const jsFiles = [];
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".js")) jsFiles.push(full);
    }
  }
  walk(distDir);

  if (jsFiles.length === 0) {
    fail("No .js files found in " + distDir);
    return;
  }

  // Read all JS into one big string for searching
  let allJs = "";
  for (const f of jsFiles) allJs += readFileSync(f, "utf8") + "\n";

  // Product ids must survive minification (they are string literals)
  if (!allJs.includes("roundsy_pro_monthly")) fail("Built bundle missing product id roundsy_pro_monthly");
  if (!allJs.includes("roundsy_pro_yearly")) fail("Built bundle missing product id roundsy_pro_yearly");

  // Plan labels survive as string literals on the paywall
  if (!allJs.includes("Monthly")) fail("Built bundle missing plan label Monthly");
  if (!allJs.includes("Yearly")) fail("Built bundle missing plan label Yearly");

  // The list prices survive as fallback strings
  if (!allJs.includes("$0.99")) fail("Built bundle missing list price $0.99");
  if (!allJs.includes("$9.99")) fail("Built bundle missing list price $9.99");

  // Restore text survives
  if (!allJs.includes("Restore purchase")) fail("Built bundle missing Restore purchases text");

  // Both trial paths: account trial text and store trial badge
  if (!allJs.includes("free trial") && !allJs.includes("FREE TRIAL") && !allJs.includes("Free trial")) {
    fail("Built bundle missing any trial text (account or store trial)");
  }

  // Archive feature
  if (!allJs.includes("ARCHIVE_START_DAY") && !allJs.includes("archiveDays") && !allJs.includes("2026-11-27")) {
    fail("Built bundle missing archive feature markers");
  }

  // Streak freezes constant
  if (!allJs.includes("FREEZES_PER_MONTH") && !allJs.includes("freezesLeft")) {
    // Minification may inline the constant, so also check for the value in context
    // The value 2 is too common to check alone, so we accept either the name or the function name
    fail("Built bundle missing streak freeze markers (FREEZES_PER_MONTH or freezesLeft)");
  }
}

// Run the appropriate mode
if (distPath) {
  distMode(distPath);
} else {
  sourceMode();
}

// Report
console.log("");
if (failures.length === 0) {
  console.log("check-pro-stack: ALL CHECKS PASSED (" + (distPath ? "bundle" : "source") + " mode)");
  process.exit(0);
} else {
  console.error("check-pro-stack: " + failures.length + " FAILURE(S):\n");
  for (const f of failures) console.error("  FAIL: " + f);
  console.error("");
  process.exit(1);
}
