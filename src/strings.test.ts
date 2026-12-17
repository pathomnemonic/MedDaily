import { describe, it, expect } from "vitest";
import { S } from "./strings";

describe("strings module", () => {
  // -------------------------------------------------------------------------
  // Structure: every screen group exists and is a plain object
  // -------------------------------------------------------------------------
  it("exports an S object with the expected screen groups", () => {
    expect(S).toBeDefined();
    for (const key of [
      "splash",
      "onboarding",
      "review",
      "paywall",
      "account",
      "pro",
      "reminder",
      "completion",
    ]) {
      expect(typeof (S as Record<string, unknown>)[key]).toBe("object");
    }
  });

  // -------------------------------------------------------------------------
  // Paywall: rendered plan and trial strings match Paywall.tsx compositions
  // -------------------------------------------------------------------------
  describe("paywall strings match Paywall.tsx rendered wording", () => {
    it("contains the paywall hero title", () => {
      expect(S.paywall.title).toBe("More rounds. Safer streaks.");
    });
    it("contains the paywall hero subtitle", () => {
      expect(S.paywall.subtitle).toBe(
        "The daily round is free forever, and it always will be. Pro adds new things on top, and takes nothing away."
      );
    });
    it("contains the trial section title exactly", () => {
      expect(S.paywall.trialTitle).toBe("7 days of Pro, free");
    });
    it("contains the trial body exactly", () => {
      expect(S.paywall.trialBody).toBe(
        "No card. Nothing to cancel. The trial simply ends after 7 days unless you subscribe."
      );
    });
    it("contains the trial button text exactly", () => {
      expect(S.paywall.startTrial).toBe("Start your 7 day free trial");
    });
    it("contains the subscribe CTA", () => {
      expect(S.paywall.subscribe).toBe("Subscribe");
    });
    it("contains the yearly blurb fallback", () => {
      expect(S.paywall.yearlyBlurb).toBe("The whole year, one payment");
    });
    it("contains the monthly blurb fallback", () => {
      expect(S.paywall.monthlyBlurb).toBe("Renew or cancel any month");
    });
    it("contains the fine print prefix", () => {
      expect(S.paywall.fine).toContain("Subscriptions renew automatically until cancelled");
      expect(S.paywall.fine).toContain("The free trial is once per account and needs no card");
      expect(S.paywall.fine).toContain("Prices are in US dollars");
    });
    it("contains the restore purchases label", () => {
      expect(S.paywall.restorePurchases).toBe("Restore purchases");
    });
  });

  // -------------------------------------------------------------------------
  // ProCard: proDetails lives under pro, not paywall
  // -------------------------------------------------------------------------
  describe("ProCard strings match ProCard.tsx rendered wording", () => {
    it("contains the trial button text exactly", () => {
      expect(S.pro.startTrial).toBe("Start 7 day free trial");
    });
    it("contains the see pro button text", () => {
      expect(S.pro.seeProButton).toBe("See Roundsy Pro");
    });
    it("contains proDetails under the pro group", () => {
      expect(S.pro.proDetails).toBe("Pro details");
    });
    it("paywall group does not contain proDetails", () => {
      expect("proDetails" in S.paywall).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // Review screen strings
  // -------------------------------------------------------------------------
  describe("review strings match ReviewScreen.tsx", () => {
    it("empty state title", () => {
      expect(S.review.emptyTitle).toBe("Nothing to review yet.");
    });
    it("empty state body", () => {
      expect(S.review.emptyBody).toContain("DoctorDle or Trivia Rumble");
    });
    it("correct feedback", () => {
      expect(S.review.correct).toBe("\u2713 Correct!");
    });
    it("pro upsell body", () => {
      expect(S.review.proBody).toBe(
        "Free players get 5 reviews a day. Pro removes the limit so you can review everything that is due."
      );
    });
  });

  // -------------------------------------------------------------------------
  // No wording change: spot check that values are not empty
  // -------------------------------------------------------------------------
  it("no empty string values in any screen group", () => {
    const walk = (obj: Record<string, unknown>, path: string) => {
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === "object" && v !== null) {
          walk(v as Record<string, unknown>, path + "." + k);
        } else if (typeof v === "string") {
          expect(v.length, `${path}.${k} should not be empty`).toBeGreaterThan(0);
        }
      }
    };
    walk(S as unknown as Record<string, unknown>, "S");
  });
});
