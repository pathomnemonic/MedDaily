import { describe, expect, it } from "vitest";
import { PRO_PRODUCTS } from "./purchases";
import { FREEZES_PER_MONTH } from "./freezes";
import { ARCHIVE_START_DAY } from "./archive";
import { existsSync } from "fs";
import { resolve } from "path";

/**
 * Pro payment stack assertions that run inside the repo's vitest suite.
 * These confirm the source contracts that the CI self check script also
 * verifies, so a broken import or a renamed export is caught by npm test
 * before the build even starts.
 */

describe("Pro payment stack (source contracts)", () => {
  it("has exactly two PRO_PRODUCTS with the correct ids", () => {
    expect(PRO_PRODUCTS).toHaveLength(2);
    expect(PRO_PRODUCTS.map((p) => p.id)).toEqual([
      "roundsy_pro_monthly",
      "roundsy_pro_yearly",
    ]);
  });

  it("has the correct plans", () => {
    expect(PRO_PRODUCTS.map((p) => p.plan)).toEqual([
      "pro_monthly",
      "pro_yearly",
    ]);
  });

  it("has the correct list prices and periods", () => {
    const monthly = PRO_PRODUCTS.find((p) => p.id === "roundsy_pro_monthly")!;
    expect(monthly.listPrice).toBe("$0.99");
    expect(monthly.period).toBe("P1M");

    const yearly = PRO_PRODUCTS.find((p) => p.id === "roundsy_pro_yearly")!;
    expect(yearly.listPrice).toBe("$9.99");
    expect(yearly.period).toBe("P1Y");
  });

  it("grants exactly 2 streak freezes per month", () => {
    expect(FREEZES_PER_MONTH).toBe(2);
  });

  it("has an ARCHIVE_START_DAY defined", () => {
    expect(ARCHIVE_START_DAY).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("has all server function files on disk", () => {
    const root = resolve(__dirname, "..");
    const files = [
      "supabase/functions/roundsy-checkout/index.js",
      "supabase/functions/roundsy-iap-verify/index.js",
      "supabase/functions/roundsy-stripe-webhook/index.js",
      "supabase/functions/_shared/roundsy-billing.js",
      "supabase/functions/_shared/roundsy-storeverify.js",
    ];
    for (const f of files) {
      expect(existsSync(resolve(root, f)), `Missing: ${f}`).toBe(true);
    }
  });
});
