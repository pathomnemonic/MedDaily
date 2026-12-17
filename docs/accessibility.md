# Accessibility & Localization Hardening — Package 8

## What was gated

### Contrast (reconciliation D)

A pure TypeScript module (`src/contrast.ts`) computes WCAG 2.x relative luminance
and contrast ratio for the theme token formulas in `:root`. Tests in
`src/contrast.test.ts` assert AA compliance for all 7 presets:

| Token pair (foreground on background) | Required ratio | Applies to |
|---|---|---|
| `--ink` on `--night`, `--night-2`, `--panel`, `--panel-light` | 4.5:1 | Normal text |
| `--muted` on `--night`, `--night-2`, `--panel`, `--panel-light` | 4.5:1 | Normal text |
| `--muted-2` on `--night`, `--night-2`, `--panel`, `--panel-light` | 4.5:1 | Normal text |
| `--mint`, `--cyan`, `--violet`, `--pink`, `--gold` on `--night` and `--panel` | 3:1 | Large text, icons, focus indicators |

**Fix applied:** `--muted-2` lightness raised from 57% to 65% in the `:root`
block. At the original 57%, berry failed at 4.33:1 and ember at 4.38:1 on
`--panel`. At the intermediate 62% tested in a prior attempt, `--muted-2` on
`--panel-light` failed across most presets (scrub 4.30, ocean 4.24, berry 4.49,
forest 4.35, ember 4.49). At 65%, all pairs pass on all backgrounds across all
7 presets. No preset's hue or saturation identity changed; only the lightness
lever moved.

**Fixed hex pairs checked:** `#2a2418` on `#fffdf3` (stats paper) and `#6b5f4a`
on `#fffdf3` (stats subtle text) both pass 4.5:1.

**Custom slider range:** The gate covers the 7 presets only. The custom hue/sat
slider range cannot be guaranteed for every combination a user can pick.

### Font scaling (reconciliation C)

- A `html { font-size: 16px }` rule establishes the rem baseline.
- Shell and shared component `font-size` declarations converted from px to rem
  (value / 16). The in-app interface size setting (`#root { zoom: var(--ui-scale, 1) }`)
  continues to work on top.

**No min-height changes were made.** The six classes named in the prior attempt
(`.friends-hero`, `.onboarding-card`, `.splash-center`, `.complete-card`,
`.paywall-plan`, `.setting-row`) do not declare a fixed `height` in the base
file, so the change was a no-op and was removed.

**Areas kept in px (not converted):**

| Selector group | Reason |
|---|---|
| `.game-*`, `.medle-*`, `.conn-*`, `.dx-*`, `.lab-*`, `.glyph-*`, `.case-*`, `.trivia-*`, `.sketch-*`, `.anatomy-*`, `.crossword-*`, `.mime-*` | Game internals with fixed artwork geometry |
| `.trophy-icon` font-size | Icon inside fixed badge artwork |
| `.stats-page .trophy b` font shorthand | Shorthand in trophy badge |
| `.confetti i`, `.splash-floaters span` | Decorative, aria-hidden |
| `.ambient-scene *`, `.stage-*`, `.pip-*` | Background particles and mascot |
| Inline `fontSize` in ReminderCard labels | Component inline styles (2 instances) |

### Semantics (reconciliation B)

**Completed:**
- App.tsx: completion overlay string refs, challenge notice aria-live, under-game string refs
- Paywall.tsx: region landmark, aria-labels on plan buttons, all string references
- ReviewScreen.tsx: region landmarks on all states, aria-live on reveals and progress
- Onboarding.tsx: role="status" on dots indicator, string references
- Splash.tsx: aria-live on hint, string references
- AccountCard.tsx: aria-live on backup toggle, string references
- ProCard.tsx: string references (proDetails under S.pro)
- ReminderCard.tsx: aria-live on status message, string references
- Games.tsx: `role="region" aria-label="Game"` wrapper on GameBoard

**Game surfaces NOT DONE:**
- Medle internal semantics (input aria-label, feedback aria-live) — full file not provided, specific anchors unknown
- DoctorDle internal semantics (clue aria-live) — full file not provided
- Connections internal semantics (feedback aria-live) — full file not provided
- Labline internal semantics (reorder button labels) — full file not provided
- Glyph — canvas-like image reveal; labelling pass insufficient
- CaseFile — complex branching UI; full file not provided
- Sketch — freehand canvas input; requires alternative UX
- Anatomy — spatial SVG tap targets; requires alternative input modes
- Crossword — specialised grid navigation pattern; full file not provided
- Mime — accelerometer input; requires alternative input mode
- Trivia Rumble — full file not provided
- Exit button aria-labels across all games — full file not provided, cannot confirm which lack labels

**Reading order** across game screens: NOT VERIFIED. DOM order confirmed by code
inspection; no CSS reordering found. Device testing required.

### String extraction (reconciliation E)

`src/strings.ts` holds all user-facing interface strings for the app shell:
App.tsx chrome, Paywall.tsx, AccountCard.tsx, ProCard.tsx, ReminderCard.tsx,
Onboarding.tsx, Splash.tsx, and ReviewScreen.tsx. Every value is character-for-
character identical to what the component rendered before extraction. No wording
was changed. Every entry in the string table is referenced by the component
changes; no orphan entries exist.

`proDetails` ("Pro details") is in `S.pro`, not `S.paywall`, because ProCard.tsx
renders that button.

**NOT extracted in this pass:**
- Games.tsx internal game strings (all game surfaces)
- `src/data*.ts` content banks (questions, cases, clues)

These follow in a later package. The strings module is the single home for shell
copy and the unblock for future translation.

## NOT VERIFIED (device / owner side)

The following acceptance criteria from the plan require device testing and cannot
be proven from the repository:

- [ ] VoiceOver can navigate and play a full Daily Round and Free Play game
      without sighted assistance
- [ ] TalkBack can navigate and play a full Daily Round and Free Play game
      without sighted assistance
- [ ] No text truncation at the largest system font size on a phone
- [ ] All colour pairs pass AA when checked on device with a contrast analyser

No screen reader was run. No device font scaling test was performed. The repo-
side work (semantics, rem sizing, contrast gate) makes these checks possible;
the checks themselves are owner-side.

## No SQL

This package contains no SQL. No database changes were needed.
