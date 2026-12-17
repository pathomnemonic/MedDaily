/**
 * WCAG 2.x contrast computation for the Roundsy theme token system.
 *
 * Every colour in the app is derived from two CSS custom properties (--hue and --sat)
 * through the formulas in the :root block of styles.css. This module reproduces those
 * formulas in pure TypeScript so a vitest gate can assert AA compliance for all 7 presets.
 *
 * No DOM, no browser APIs. Pure functions only.
 */

/** An HSL colour as the CSS formulas express it: h in degrees, s and l in 0–100 percentages. */
export interface HSL { h: number; s: number; l: number }

/** Convert an HSL triplet (h 0–360, s 0–100, l 0–100) to linear-light sRGB [0, 1]. */
export function hslToRgb(hsl: HSL): [number, number, number] {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = hsl.s / 100;
  const l = hsl.l / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [r + m, g + m, b + m];
}

/** Convert a hex colour (#rrggbb or #rgb) to linear-light sRGB [0, 1]. */
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3
    ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
    : h;
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ];
}

/** WCAG 2.x relative luminance of an sRGB channel value (0–1). */
function linearize(c: number): number {
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG 2.x relative luminance. Input: sRGB [0, 1]. */
export function relativeLuminance(rgb: [number, number, number]): number {
  return 0.2126 * linearize(rgb[0]) + 0.7152 * linearize(rgb[1]) + 0.0722 * linearize(rgb[2]);
}

/** WCAG 2.x contrast ratio between two colours (always >= 1). */
export function contrastRatio(rgb1: [number, number, number], rgb2: [number, number, number]): number {
  const l1 = relativeLuminance(rgb1);
  const l2 = relativeLuminance(rgb2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// ---------------------------------------------------------------------------
// Theme token formulas — reproduced from :root in styles.css
// ---------------------------------------------------------------------------

export interface PresetDef { id: string; hue: number; sat: number }

export const PRESETS: PresetDef[] = [
  { id: "scrub", hue: 178, sat: 0.9 },
  { id: "ocean", hue: 214, sat: 1 },
  { id: "violet", hue: 262, sat: 1 },
  { id: "berry", hue: 322, sat: 0.95 },
  { id: "forest", hue: 142, sat: 0.8 },
  { id: "ember", hue: 14, sat: 0.95 },
  { id: "graphite", hue: 215, sat: 0.18 },
];

/** Reproduce the :root HSL formulas for a given --hue and --sat. */
export function tokenColors(hue: number, sat: number) {
  return {
    night:      { h: hue - 32, s: 50 * sat,  l: 9 }   as HSL,
    night2:     { h: hue - 34, s: 48 * sat,  l: 14 }  as HSL,
    panel:      { h: hue - 34, s: 45 * sat,  l: 16 }  as HSL,
    panelSolid: { h: hue - 36, s: 45 * sat,  l: 16 }  as HSL,
    panelLight: { h: hue - 37, s: 41 * sat,  l: 21 }  as HSL,
    ink:        { h: hue - 6,  s: 100 * sat, l: 98 }  as HSL,
    muted:      { h: hue - 37, s: 30 * sat,  l: 74 }  as HSL,
    // Post-fix formula: lightness raised from 57 to 65 to pass AA on all
    // presets including muted2-on-panelLight (the tightest pair).
    muted2:     { h: hue - 38, s: 23 * sat,  l: 65 }  as HSL,
    violet:     { h: hue - 13, s: 100 * sat, l: 80 }  as HSL,
  };
}

/** Fixed hex accent tokens (not driven by --hue/--sat). */
export const FIXED_ACCENTS = {
  mint:  "#72f0c5",
  cyan:  "#71d7fb",
  pink:  "#ff92bc",
  gold:  "#ffd58a",
} as const;

/** Fixed hex pairs in styles.css: the stats page paper cards. */
export const FIXED_PAIRS = {
  statsPaper: { fg: "#2a2418", bg: "#fffdf3" },
  statsSubtle: { fg: "#6b5f4a", bg: "#fffdf3" },
} as const;

/** Compute all gated contrast ratios for one preset. */
export function presetContrast(hue: number, sat: number) {
  const t = tokenColors(hue, sat);
  const rgb = {
    night:      hslToRgb(t.night),
    night2:     hslToRgb(t.night2),
    panel:      hslToRgb(t.panel),
    panelLight: hslToRgb(t.panelLight),
    ink:        hslToRgb(t.ink),
    muted:      hslToRgb(t.muted),
    muted2:     hslToRgb(t.muted2),
    violet:     hslToRgb(t.violet),
    mint:       hexToRgb(FIXED_ACCENTS.mint),
    cyan:       hexToRgb(FIXED_ACCENTS.cyan),
    pink:       hexToRgb(FIXED_ACCENTS.pink),
    gold:       hexToRgb(FIXED_ACCENTS.gold),
  };

  /** Normal text tokens: need 4.5:1 on the named backgrounds. */
  const textPairs = {
    ink_on_night:        contrastRatio(rgb.ink, rgb.night),
    ink_on_night2:       contrastRatio(rgb.ink, rgb.night2),
    ink_on_panel:        contrastRatio(rgb.ink, rgb.panel),
    ink_on_panelLight:   contrastRatio(rgb.ink, rgb.panelLight),
    muted_on_night:      contrastRatio(rgb.muted, rgb.night),
    muted_on_night2:     contrastRatio(rgb.muted, rgb.night2),
    muted_on_panel:      contrastRatio(rgb.muted, rgb.panel),
    muted_on_panelLight: contrastRatio(rgb.muted, rgb.panelLight),
    muted2_on_night:     contrastRatio(rgb.muted2, rgb.night),
    muted2_on_night2:    contrastRatio(rgb.muted2, rgb.night2),
    muted2_on_panel:     contrastRatio(rgb.muted2, rgb.panel),
    muted2_on_panelLight:contrastRatio(rgb.muted2, rgb.panelLight),
  };

  /** Accent tokens: large text / icons / focus indicators, need 3:1 on night and panel. */
  const accentPairs = {
    mint_on_night:   contrastRatio(rgb.mint, rgb.night),
    mint_on_panel:   contrastRatio(rgb.mint, rgb.panel),
    cyan_on_night:   contrastRatio(rgb.cyan, rgb.night),
    cyan_on_panel:   contrastRatio(rgb.cyan, rgb.panel),
    violet_on_night: contrastRatio(rgb.violet, rgb.night),
    violet_on_panel: contrastRatio(rgb.violet, rgb.panel),
    pink_on_night:   contrastRatio(rgb.pink, rgb.night),
    pink_on_panel:   contrastRatio(rgb.pink, rgb.panel),
    gold_on_night:   contrastRatio(rgb.gold, rgb.night),
    gold_on_panel:   contrastRatio(rgb.gold, rgb.panel),
  };

  return { textPairs, accentPairs };
}
