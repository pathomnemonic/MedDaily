import { describe, it, expect } from "vitest";
import {
  hslToRgb,
  hexToRgb,
  contrastRatio,
  PRESETS,
  presetContrast,
  FIXED_PAIRS,
} from "./contrast";

// ---------------------------------------------------------------------------
// Unit: conversion helpers
// ---------------------------------------------------------------------------
describe("hslToRgb", () => {
  it("converts pure white", () => {
    const [r, g, b] = hslToRgb({ h: 0, s: 0, l: 100 });
    expect(r).toBeCloseTo(1, 4);
    expect(g).toBeCloseTo(1, 4);
    expect(b).toBeCloseTo(1, 4);
  });
  it("converts pure black", () => {
    const [r, g, b] = hslToRgb({ h: 0, s: 0, l: 0 });
    expect(r).toBeCloseTo(0, 4);
    expect(g).toBeCloseTo(0, 4);
    expect(b).toBeCloseTo(0, 4);
  });
});

describe("hexToRgb", () => {
  it("converts #ffffff", () => {
    const [r, g, b] = hexToRgb("#ffffff");
    expect(r).toBeCloseTo(1, 4);
    expect(g).toBeCloseTo(1, 4);
    expect(b).toBeCloseTo(1, 4);
  });
  it("handles shorthand #fff", () => {
    const [r, g, b] = hexToRgb("#fff");
    expect(r).toBeCloseTo(1, 4);
    expect(g).toBeCloseTo(1, 4);
    expect(b).toBeCloseTo(1, 4);
  });
});

describe("contrastRatio", () => {
  it("black on white is 21:1", () => {
    expect(contrastRatio([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 0);
  });
  it("same colour is 1:1", () => {
    expect(contrastRatio([0.5, 0.5, 0.5], [0.5, 0.5, 0.5])).toBeCloseTo(1, 2);
  });
});

// ---------------------------------------------------------------------------
// Gate: all 7 presets pass AA
// ---------------------------------------------------------------------------
describe("WCAG AA contrast gate for all presets", () => {
  for (const preset of PRESETS) {
    describe(preset.id, () => {
      const { textPairs, accentPairs } = presetContrast(preset.hue, preset.sat);

      // Normal text: 4.5:1
      for (const [name, ratio] of Object.entries(textPairs)) {
        it(`${name} >= 4.5:1 (got ${ratio.toFixed(2)})`, () => {
          expect(ratio).toBeGreaterThanOrEqual(4.5);
        });
      }

      // Accents on backgrounds: 3:1 (large text, icons, focus indicators)
      for (const [name, ratio] of Object.entries(accentPairs)) {
        it(`${name} >= 3:1 (got ${ratio.toFixed(2)})`, () => {
          expect(ratio).toBeGreaterThanOrEqual(3);
        });
      }
    });
  }
});

// ---------------------------------------------------------------------------
// Gate: fixed hex pairs in styles.css
// ---------------------------------------------------------------------------
describe("Fixed hex pair contrast", () => {
  it("stats paper: #2a2418 on #fffdf3 >= 4.5:1", () => {
    const ratio = contrastRatio(hexToRgb(FIXED_PAIRS.statsPaper.fg), hexToRgb(FIXED_PAIRS.statsPaper.bg));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
  it("stats subtle: #6b5f4a on #fffdf3 >= 4.5:1", () => {
    const ratio = contrastRatio(hexToRgb(FIXED_PAIRS.statsSubtle.fg), hexToRgb(FIXED_PAIRS.statsSubtle.bg));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});
