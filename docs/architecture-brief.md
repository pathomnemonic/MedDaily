# Roundsy architecture brief

Audience: AI agents reviewing or changing this repository in slices. You will usually see a few files at a time. This document records what cannot be inferred from one file: how the parts fit, which names look unrelated but are the same thing, and which rules break silently. Read section 7 (invariants) and section 9 (traps) before changing anything.

Verified against the `main` branch on Dec 4, 2026 (app version `1.9` in `src/support.ts`). Where something could not be confirmed from the repo, it says so. Paths are relative to the repo root.

## 1. What this is

Roundsy is a daily medical mini-game arcade: 23 listed games, each a different puzzle format over a curated medical content bank. It ships as three builds from one codebase:

- **Web / installed PWA**, hosted on GitHub Pages at `https://pathomnemonic.github.io/MedDaily/`.
- **iOS** and **Android** apps, Capacitor 8 shells that bundle the same web build (`android/`, `ios/`, committed).

Names, because they do not match: the product is **Roundsy**; the repo, the web address, the npm package (`meddaily`), the localStorage keys (`meddaily:*`), the service-worker cache (`meddaily-shell-v5`) and the Supabase schema (`meddaily`) all still say **MedDaily**. The app was briefly called Clinicle (see `docs/RENAME_NOTES.md`). The bundle/app id is `com.pathomnemonic.roundsy`. The operator in all legal text is **PathoMnemonic** (a trade name). Never write the owner's personal name anywhere in the repo (there is a standing rule and the Terms test guards the Terms page).

Product rules that shape the code (from the owner, recorded in `docs/MONETIZATION_PLAN.md`, `docs/TERMS_NOTES.md`):

- Fun first. No account is ever required to play. No patient data anywhere. Sound is on by default.
- One shared daily puzzle per game for everyone (UTC day). Spoiler-free, Wordle-style share text.
- No cross-game score. Each game scores itself; XP and trophies are layered on top in `App.tsx`.
- **Pro** (optional subscription, $0.99/month or $9.99/year, 7-day no-card trial): the past-days **archive** and two **streak freezes** a month. Pro needs an account. Everything else is free.
- The specialty-track picker is built but hidden (`SPECIALTY_TRACKS_VISIBLE = false` in `App.tsx`).

## 2. Stack and build

- React 19 + TypeScript (strict, `noUnusedLocals`, `noUnusedParameters`) + Vite 8 + Vitest 5. No router, no state library, no CSS framework.
- `vite.config.ts`: `base: "./"` (relative asset URLs, required so the same build runs from `/MedDaily/` on Pages and from `capacitor://localhost` in the shells), `target: es2022`, `sourcemap: true`, test timeout 30 s (several tests brute-force whole banks).
- `npm run build` is `tsc -b && vite build`. Type errors fail the build. `npm test` is `vitest run`.
- One big stylesheet: `src/styles.css` (global class names, no CSS modules). Fonts come from `@fontsource/*`.
- Lazy loading is deliberate and measured: `Games.tsx` (the whole game library, ~1.2 MB raw) loads via `React.lazy` from `App.tsx`; `@supabase/supabase-js`, `firebase`, `@sentry/browser`, `posthog-js` and `capacitor-plugin-cdv-purchase` are all dynamic imports. Keep the startup chunk small; a static import of any of these defeats this.
- Environment variables (all `VITE_*`, baked in at build time, so there is no runtime config): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ROOMS_PROVIDER` (`supabase`), `VITE_GOOGLE_CLIENT_ID`, `VITE_AUTH_APPLE` (`on` shows Sign in with Apple), `VITE_ACCOUNTS` (`off` hides accounts), `VITE_FIREBASE_*` (legacy). A build with no Supabase variables is a fully working offline game with no accounts and no live rooms.

CI and deploy (`.github/workflows/`):

- `ci.yml`: on PRs to `main` (and `feature/**` pushes) runs `npm install`, `npm test`, `npm run build`.
- `pages.yml`: on push to `main` (and manual dispatch), runs `npm ci`, `npm audit --audit-level=high`, `npm test`, `npm run build` with the `vars.VITE_*` repository variables, then deploys to Pages. **A high-severity audit finding or any failing test blocks the deploy**, silently from a user's point of view (the site just stays on the old build). `package-lock.json` is committed (since Dec 13, 2026) and every workflow uses `npm ci`, so installs are reproducible; before that the lockfile was gitignored and a newly published `tar` advisory blocked two deploys with no code change. To fix an audit failure, update the lockfile (`npm audit fix` or a targeted `npm update`) and commit it.
- `android-aab.yml`: manual; builds an unsigned release bundle with the Supabase values written into the file; sets `versionCode` to the run number.
- `codemagic.yaml` (iOS): `ios-release` workflow, manual start only. Details in `docs/IOS_RELEASE.md`. It sets `CURRENT_PROJECT_VERSION` from `$BUILD_NUMBER` with `sed` on the committed Xcode project and adds `ios-config/PrivacyInfo.xcprivacy` to the target.

## 3. Module map

Top level of `src/` (about 18,000 lines, of which most are content banks):

**Shell and routing**
- `main.tsx`: applies the saved theme before first paint, renders `<Atmosphere/>` and `<ErrorBoundary><App/></ErrorBoundary>`, then calls `startMonitoring()`.
- `App.tsx` (the shell, 672 lines): all app state, the screen switch, the game catalog `GAMES`, `HomePage`, `ArchivePage`, `FriendsPage` (Party), `StatsPage`, `SettingsPage`, `finishGame`, `openGame`. There is **no router**. Navigation is the `screen` state (`"home" | "stats" | "settings" | "friends" | "archive" | "pro"`) plus `activeGame`.
- `backNav.ts`: pure `backAction()` deciding what Back does (close completion card, close game, go home, exit). `App.tsx` pairs it with one `history.pushState` entry while away from home and Capacitor's hardware back button (`onBackButton` in `native.ts`).
- `ErrorBoundary.tsx`: wraps the whole app and each game. A game boundary resets on `activeGame + ":" + startAt`; it also forwards the error to `reportCrash` (`monitoring.ts`).

**Games** (all game UI is in the lazy chunk)
- `Games.tsx` (2,082 lines): `GameBoard` switch (`game: GameId` to component) and most game components: Deep Scan, Trivia Rumble, Letter Lab, Stat Word (`Medle`), Quad Squad (`Connections`), Differential (`DoctorDle`), Labline, Association Blitz (`MemoryMatch`), Anagram Sprint, Cell Sketch, What Has More? (`HigherLower`), Letter Rungs (`WordLadder`), Seven Cells (`SpellingHive`), Mime Time, Riddle Lab, Body Map Blitz, Crossword Clinic, Theme Trail. Shared helpers `World`, `Finish`, `pick`, `SPECIALTY_INDEX`.
- Separate files for the larger games: `Hoofbeats.tsx`, `BlackoutChart.tsx`, `Crossmatch.tsx`, `BranchLab.tsx` (+`BranchTree.tsx`), `ScaleLab.tsx`, `CasefileClinical.tsx`.
- Pure logic next to each (always test here, not in the component): `arcadeLogic.ts` (answer matcher, scoring helpers, Deep Scan tiers, ladders, Trivia Rumble turns), `lib.ts` (seeds, shuffle, normalize, word scoring, room codes, plural helpers), `hoofLogic.ts`, `blackoutLogic.ts`, `crossLogic.ts`, `branchLogic.ts`, `scaleLogic.ts`, `clinicalCase.ts` + `logicGenerator.ts` (Casefile generator), `trailLogic.ts`/`strandsLogic.ts` (Theme Trail), `crosswordGen.ts`, `sketchScore.ts`, `mimeTilt.ts`.
- `components/`: `GameArt.tsx` (home-card art for each game id), `Atmosphere.tsx` (floating background icons), `Splash.tsx`, `StageScene.tsx`, `DiveScene.tsx`, `HoofScene.tsx`, `Mascot.tsx`/`PipCompanion.tsx` (mascot Pip reacts to `pip` window events), `Icon.tsx`.

**Content banks** (`src/data*.ts`, about 50 files): plain exported arrays. Mechanics and content are kept apart. Several banks are assembled from a base file plus `*Expansion`/`*Year` files that push or spread into one exported array (for example `deepDivePrompts` in `dataArcade.ts` is extended from `dataDeepDiveExpansion.ts`, and the live Deep Scan list is `deepDivePromptsExpanded` from `dataDeepDiveExtra.ts`). Always import the assembled export that the game imports, not a partial.

**Player data, progress, accounts**
- `storage.ts`: `PlayerData`, `GameResult`, `loadPlayer`/`savePlayer`/`recordResult`, `playStreak`, `completedToday`. The only writer of `localStorage["meddaily:player:v1"]`.
- `levels.ts` (XP, levels, stars), `achievements.ts` (trophies via `computeTrophies`), `statsInsights.ts` (calendar, distribution), `dailyTime.ts` (local "next puzzles" label), `archive.ts` (archive day math, `ARCHIVE_START_DAY`), `freezes.ts` (`planFreezes`).
- `supabaseClient.ts` (`getSupabase`, schema `meddaily`, PKCE), `account.ts` (`makeAccounts`, all auth, sync, Pro and purchase calls), `accountSync.ts` (pure merge and row mapping), `useAccount.ts` (the React hook that owns sign-in state and sync), `AccountCard.tsx`.
- Pro UI and purchase layer: `usePurchases.ts`, `purchases.ts` (store connection, `PRO_PRODUCTS`), `Paywall.tsx`, `ProCard.tsx`.
- Rooms: `rooms.ts` (backend selector), `roomTypes.ts` (shared types and the `RoomsBackend` interface), `supabaseRooms.ts` (live backend), `firebase.ts` (legacy backend, dormant), `roomRank.ts`.
- `googleDrive.ts`: optional Google Drive backup; hidden unless `googleDriveConfigured()` (client id present).

**Platform and cross-cutting**
- `native.ts` (Capacitor detection, system browser, deep-link auth return `NATIVE_AUTH_REDIRECT`, share sheet, local-notification reminders), `monitoring.ts` (Sentry and PostHog, production web only), `tip.ts` (optional tip link), `eraseData.ts`, `support.ts` (`APP_VERSION`, report/feedback mailto), `theme.ts`, `audio.ts` (procedural Web Audio, no asset files), `haptics.ts`, `juice.ts` (rewards, bursts, `watchStage`).

**Outside `src/`**
- `public/`: `sw.js` (service worker), `terms.html`, `help.html`, manifest, icons. The Terms and Help pages are static HTML, guarded by `src/termsPage.test.ts`.
- `supabase/migrations/` (forward migrations, timestamp-named), `supabase/rollbacks/` (matching rollbacks; kept out of `migrations/` on purpose so a deploy never runs them), `supabase/tests/meddaily_rls.sql` (self-rolling-back SQL test), `supabase/functions/` (three Edge Functions plus `_shared`).
- `docs/`: product decisions and runbooks. `docs/SUPABASE_API_CONTRACT.md` is the database contract; `docs/ADDING_A_GAME.md` is the checklist for a new game; `docs/MULTIPLAYER_SETUP.md` is largely legacy (Firebase).
- `scripts/`: `export-social.ts` (builds `social/` posts from the real banks), `store-screenshots.mjs`, `restore-web-assets.mjs` (undoes what `capacitor-assets` does to the web manifest), review-packaging scripts.
- `social/`, `store/`, `review/`, `assets/`: marketing and store material, not part of the app.

## 4. The daily puzzle system

Everything a game shows is a pure function of `(seed, bank)`. That is the central design idea; most traps come from breaking it.

- **Day key**: `dailyDateKey()` in `lib.ts` returns the **UTC** date `YYYY-MM-DD`. Every player worldwide gets the same puzzle for the same UTC day. `dailyTime.ts` only reformats the next rollover into the player's local time for display.
- **Seed per game**, computed by `seedFor(game, day)` in `App.tsx`: the games `branch, blackout, trail, diagnosis, ladder, crossword, medle, connections, hive` use the **ordinal UTC day** (`Math.floor(Date.parse(day+"T00:00:00Z")/86400000)`); every other game uses `hashSeed(day + "|" + scope + "|" + game)`. `scope` is `"general"` (or `"specialty:<id>"` when the hidden tracks are on).
- **Ordinal-seeded games index a bank by day** through `permutedIndex(seed, size)` in `lib.ts` (stride coprime with the pool size, so consecutive days land far apart and nothing repeats until the whole pool is used). Medle, Connections, Seven Cells use it directly; Branch/Blackout/Trail/Differential/Ladder/Crossword use their own modulo or generator logic on the same ordinal seed.
- **The deterministic PRNG** is `seeded(seed)` (an LCG) and `shuffle(items, random)` (Fisher-Yates) in `lib.ts`. `hashSeed` is FNV-1a. Do not swap these for `Math.random` or a different shuffle: archive replays, support lookups ("which puzzle was on that date?") and social exports (`scripts/export-social.ts`) rely on exact reproduction.
- **Free Play** uses `hashSeed(id + "-free-" + Date.now())`, is unlimited and is **never recorded**. **Party** games use `roomSeed(code)`. **Archive** plays use `seedFor(game, pastDay)` (the official daily for that day).
- **Specialty tracks** are a mechanism, not a feature: `SPECIALTY_INDEX` in `Games.tsx` lists bank **indices** per specialty and `pick()` filters by them. Those are positional indices into the banks. They are dormant now, but reordering or deleting bank entries would silently change what a specialty slice contains. Treat bank order as part of the data.
- **Day stamping**: `App.tsx` keeps `date` (ticks every 30 s and on focus/visibility, so a session crossing UTC midnight advances) and `gameDate` (stamped in `openGame`/`openArchiveGame`). A result is stored under `gameDate`, the day the round started, not the day it ended. Preserve this.

## 5. Data model

### Local (the source of truth for play)

`PlayerData` in `storage.ts`, one JSON blob under `meddaily:player:v1`:

- `results: GameResult[]` with `{date, game, scope, score, maxScore, perfect, durationSeconds, archive?}`. Capped at the last 1,200. `recordResult` enforces **one result per `(date, game, scope)`**: a second attempt never replaces the standing result (only a better score can raise `bests`).
- `bests`, `xp` (clamped 0 to 1e9), `sound`, `music`, `haptics?`, `reducedMotion`, `hideStreaks`, `theme?: ThemeSettings`, `frozenDays?: string[]` (date keys).
- `loadPlayer()` sanitizes everything (bad rows dropped, XP clamped, `frozenDays` validated); old saves are migrated implicitly by defaults. `savePlayer` swallows storage errors.
- `archive: true` results (replays of past days under Pro) **never count toward the streak or the daily goal** (`playStreak`, `completedToday`, `planFreezes` all filter them out), but a better archive score can still raise `bests`.
- A **frozen day** counts as kept for the streak but not as played (`playStreak` adds `frozenDays` to the played-day set).
- Other `localStorage` keys: `meddaily:cloudsync` (auto-backup flag, absent or `"1"` means on), `meddaily:lastsync`, `meddaily:reminder`, `meddaily:hardmode`, `meddaily:contrast`, `meddaily:monitoring` (`"off"` when analytics are switched off), `sessionStorage["meddaily:splash"]`. The Supabase client stores its own `sb-*-auth-token` keys. `eraseData.ts` treats any key starting `meddaily` or matching `sb-*-auth-token(-code-verifier)` as erasable; a new key outside that pattern would survive "Erase data on this device".

### Cloud (optional, per signed-in account)

Shared Supabase project, schema `meddaily`. The same Supabase project serves other PathoMnemonic apps (one auth identity, per-app membership). Tables (see the migrations and `docs/SUPABASE_API_CONTRACT.md`):

- `profiles(user_id, display_name ≤ 20)` created by `ensure_profile()`. A profile **is** the Roundsy membership.
- `player_state(user_id, xp, bests jsonb, settings jsonb)` (settings holds preferences, theme and `frozenDays`).
- `results(user_id, day, game_id, scope, score, max_score, perfect, duration_seconds, archive)`, unique on `(user_id, day, game_id, scope)`; the client upserts with `ignoreDuplicates: true`, so a stored result is **never updated**. RLS: owner select/insert; the insert policy rejects `archive = true` unless the caller has Pro (server check behind the client check).
- `entitlements` (one summary row per user, written only by server functions), `pro_grants` (one row per user and source), `pro_store_purchases`, `trial_ledger` (no foreign key to `profiles`, so deleting an account never resets a used trial), `pro_stripe_customers`, `pro_stripe_events` (webhook idempotency).
- `rooms`, `room_players` (see section 6).
- All logic that matters runs in `security definer` functions with `search_path = ''` and fully qualified names (every new function must do the same).

### Sync (`useAccount.ts`, `accountSync.ts`, `account.ts`)

Sync is a **merge, never an overwrite**: `mergePlayerData(local, remote)`:

- results: union by `resultKey = date|game|scope`; local wins ties; sorted by date, capped at 1,200;
- `xp` and each `bests[game]`: the higher value;
- `frozenDays`: union (a freeze spent on any device counts everywhere);
- preferences (sound, theme, and so on): taken from the cloud **only on a fresh device** (no results and zero XP) so signing in never overwrites a look the person just chose.

`useAccount.sync()` pulls, **re-reads `loadPlayer()` after the pull** (because `finishGame` saves synchronously but React state lags, and a stale `playerRef` once clobbered a fresh result), merges, saves, then pushes only the results the cloud lacks plus the state row. Sync runs on sign-in, after each result (`afterResult()`, debounced 2.5 s, gated by the auto flag and sign-in), and when the browser comes back online. A failure never touches local data.

Accounts (`account.ts`): Google and Apple OAuth (`signInWith`; in the shells it opens the system browser and returns through `com.pathomnemonic.roundsy://auth`, completed by `completeNativeSignIn`), emailed one-time code, and email + password. `signInProvider()` derives the sign-in badge from the access token's `amr` claim, falling back to the most recent identity. Guests (anonymous Supabase users, used for rooms) are reported as **signed out** by `toUser`; an account is a non-anonymous user.

Deleting an account (`delete_my_account()`): refused with `cancel_subscription_first` while a Stripe/Apple/Google/Ko-fi subscription is active; otherwise it hands host duty over, removes room rows, and deletes the profile (cascading results, state, entitlement). It does **not** delete the shared auth user (other apps may use it) and does not revoke a Sign in with Apple token (known gap, see `docs/IOS_RELEASE.md`).

### Pro

- **Server decides.** `meddaily.has_pro()` is the only authority. The client holds `account.pro: boolean | null` (null means unknown/not signed in). Never gate paid behavior on local state alone; the client gate and the server rule must both exist (archive writes have the RLS check).
- `entitlements` is a **summary rebuilt from `pro_grants`** by `recompute_entitlement(user)`, one grant per source, so revoking one source (a store refund) cannot erase another. `has_pro()` treats `past_due` as Pro (payment grace) and treats a grant with no period end as valid only for sources `manual`/`promo`.
- Grants come from: `start_trial()` (one per account, tracked in `trial_ledger`, refused for guests and accounts that already have Pro), the Stripe webhook function, and the store-verification function.
- Edge Functions (`supabase/functions/`, plain JS, deployed with `--no-verify-jwt` and their own checks; secrets are `ROUNDSY_*`-prefixed because the project is shared): `roundsy-checkout` (Stripe Checkout / billing portal URLs), `roundsy-stripe-webhook` (signature-checked, idempotent via `pro_stripe_events`), `roundsy-iap-verify` (asks Apple/Google whether a purchase token is real and claims it for one account).
- **Edge Function authentication** (reviewed Dec 21, 2026; all three deploy with `--no-verify-jwt`, so each function authenticates inside its own code). `roundsy-checkout`: only `action: "prices"` is open (it returns public plan prices, cached for 5 minutes per instance); every other action requires a bearer token that `admin.auth.getUser(jwt)` validates server-side, and refuses guests and accounts without an email; the Stripe customer is looked up from that verified user id, never taken from the request, and the checkout `user_id` metadata, success and return URLs come from the verified user and server secrets. `roundsy-iap-verify` has the same token and non-guest gate before it touches a store. `roundsy-stripe-webhook` takes no user token at all; it refuses any request whose Stripe signature fails (constant-time compare, 5-minute window). Remaining nits, none exploitable: the open `prices` action can be hammered to make Stripe calls (bounded by the cache), error messages from Stripe are returned to the caller, and CORS is `*` (safe because every sensitive action needs the bearer token). If you add an action, put it behind the token check, not before it.
- Purchases on the client: web goes to Stripe via `account.checkoutUrl`; native uses `capacitor-plugin-cdv-purchase` through `purchases.ts` (prices always read from the store). There are no store server notifications: `usePurchases.verifyOwned()` re-verifies owned products **on every sign-in**, so renewals, refunds and cancellations land the next time a signed-in player opens the app.
- Freezes: `planFreezes(results, frozenDays, today, isPro)` returns the 1 or 2 missed days a freeze should cover (never more than 2 gap days, never more than the 2 per month left, never for non-Pro). `App.tsx` runs it in an effect once `account.pro === true`.
- **Server billing rules are tested** (`supabase/functions/_shared/billing.test.js`, run by `npm test`): webhook signature checks, the Stripe event decisions in `handleEvent`, Google/Apple purchase parsing and `grantFor`. The Edge Function `index.js` files are thin fetch-and-call wrappers around those pure modules; put new rules in the shared modules and test them there.
- **Known limits of the billing design** (audited Dec 13, 2026; none is a bug in the code as written, but each matters for operations): (1) **Phone-store refunds are noticed late.** There are no App Store Server Notifications or Google Real-time Developer Notifications, and the app only re-verifies products the store still reports as owned, so after a refund the grant runs to its period end plus a 2-day grace (up to a month for monthly, a year for yearly). Fixing it needs a notification endpoint per store. (2) **A payment for an account without a profile fails** with a foreign-key error (`pro_grants.user_id` references `profiles`): the webhook answers 500 and Stripe retries for days; it succeeds once the person opens the app and `ensure_profile` runs, and `roundsy-checkout` action `sync` also repairs it. (3) A store transaction id is not secret, and the first signed-in account to present it claims it (`claim_store_purchase`); acceptable for now. (4) Apple sandbox transactions are accepted in production on purpose, so App Review can test.
- Archive: `ARCHIVE_START_DAY = "2026-11-27"` in `archive.ts` is the first archive day and **must be moved to the real store launch day** if launch slips (its own comment says so).

## 6. Party rooms (multiplayer)

- A **room code** is six characters from `ROOM_ALPHABET` (no 0/1/I/O). The **first character encodes the game**: it indexes `PARTY_GAMES` in `lib.ts` (`roomGame(code)`); the rest seeds the puzzle (`roomSeed(code)`). Everyone with the code plays the same game and puzzle with no server involved. Consequences: **reordering or editing `PARTY_GAMES` changes the game behind existing codes**; hand-typed codes whose first char is out of range fall back to a hash.
- The backend is chosen at build time in `rooms.ts`: Supabase if `VITE_ROOMS_PROVIDER === "supabase"` and both Supabase variables exist, **otherwise Firebase**. Firebase is not configured in production, so without Supabase variables `multiplayerConfigured()` is false and rooms are offline-only (same puzzle, no scoreboard). `firebase.ts` and `firestore.rules` are legacy; do not extend them.
- `supabaseRooms.ts` implements `RoomsBackend` (`join`, `watch`, `submitScore`, `leave`) over RPCs `join_room`, `get_room_state`, `submit_score`, `leave_room`, `touch_room`. Guests sign in **anonymously, once**: the sign-in is a shared promise (`ready`) because parallel anonymous sign-ins create two different users and the watcher then sits outside the room the joiner entered. A rejected stale session is dropped and retried once. `watch` combines a debounced refetch, Realtime `postgres_changes` on `room_players` and `rooms`, an 8 s poll (staleness produces no Realtime event) and a 60 s `touch_room` heartbeat.
- Lifecycle rules live **in SQL** (`room_is_over`, `join_room`, `submit_score`, `leave_room`, `cleanup_rooms`; latest versions in `20261127000002_..._round_two.sql`): up to 8 players; a player is **active** when finished or seen in the last 5 minutes; quiet unfinished players are hidden from the list (the caller always sees themselves); a room is `finished` (derived, plus stamped into `rooms.status`) when at least one player is active and every active player has finished; new joiners are refused with `room_finished`; **existing** members may still rejoin, heartbeat and record a late score; a `room_mismatch` error means the code is in use for a different game, day, seed or scope. Error codes are mapped to messages in `friendlyRoomError`.
- **Scores are client-asserted** (the server validates only `0 ≤ score ≤ max`). Do not build prizes or public leaderboards on room scores.
- Room scores never touch `PlayerData.results`. A party round only adds XP (`finishGame` handles `partyRun` separately).

## 7. Contracts and invariants (do not break)

1. **Game component contract**: `function Game({ seed, onDone, onExit? })`. Derive all content from `seed`. Call `onDone(score, maxScore, perfect, shareText?)` **exactly once** per round (games guard with a `done` ref). `finishGame` in `App.tsx` handles recording, XP, stars, chest, share text, rooms and sync for every game. `maxScore` must be a real maximum (`starsFor` and the fallback share bar divide by it).
2. **`GameId` is a closed union** in `lib.ts` used by catalog, storage and the database (`game_id` column, max 32 chars). Adding a game touches: `GameId`, `LISTED_GAME_IDS`, `GameBoard`, `GAMES` in `App.tsx`, `GameArt.tsx`, optionally `PARTY_GAMES` (append only), a data file and its tests. `LISTED_GAME_IDS` (23) drives streaks, the daily goal and the "Arcade Cleared" trophy; `bodymap` exists but is not listed.
3. **A daily result is immutable and unique** per `(date, game, scope)`, locally (`recordResult`) and in the cloud (unique key, `ignoreDuplicates`). Never write code that edits a stored result.
4. **UTC day everywhere** for anything that decides puzzle, streak or freeze. Only display strings use local time.
5. **Pure logic stays in `*Logic.ts`/`arcadeLogic.ts`/`lib.ts`** with tests; components stay thin.
6. **No game text may reveal its own answer before the answer.** `leaks.test.ts`, `clinicalCase.test.ts` (word-overlap and root/acronym checks between patient, cause, descriptor and finding), `generatedText.test.ts`, `contentFraming.test.ts` and `triviaStems.test.ts` enforce this over whole banks. A "fix" to wording that fails these tests is almost always the tests doing their job; reword instead of loosening.
7. **Answer matching is shared**: `matchAnswer(input, answers, rivals)` in `arcadeLogic.ts` (exact after normalization with synonyms from `medSynonyms.ts`, then typo tolerance, "contains the answer", word-by-word) is used by Deep Scan, Hoofbeats, Crossmatch, Branch Lab, Blackout Chart and Differential. A fuzzy match must resolve to a **strictly closest** answer so a typo never lands on a sibling (hypokalemia vs hyperkalemia); the `rivals` list blocks a typed rival name. Changes here need the tests in `arcadeLogic.test.ts` and a manual look at the near-miss pairs.
8. **Server-side authority for money and membership**: `has_pro()`, `recompute_entitlement`, the grant functions and the Edge Functions. The client never writes `entitlements` or `pro_grants`.
9a. **Shared-platform discipline** (from the Dec 17 Supabase collision review). `meddaily` is **Roundsy's** schema, a rename fossil; there is no separate MedDaily app, so no cleanup may treat it as unused (the database now carries a schema comment saying so). The project is shared with other PathoMnemonic apps, so: (i) every Roundsy Edge Function slug starts with `roundsy-` (already true: `roundsy-checkout`, `roundsy-iap-verify`, `roundsy-stripe-webhook`) and every secret is `ROUNDSY_*`; (ii) **at the next schema migration, rename `meddaily.delete_my_account()` to `meddaily.delete_my_roundsy_account()`**, because another app has an identical-named function in `public` and the client is correct today only because it pins the `meddaily` schema (`getSupabase()` in `supabaseClient.ts`). Keep the old name until shipped app versions stop calling it (`account.ts` `deleteAccount` calls it), then drop it in a later migration; do the rename in the same migration that updates the client call and `docs/SUPABASE_API_CONTRACT.md`; (iii) Roundsy has **no push-sending function of its own** (reminders are local notifications); if one is ever added or redeployed, the shared notification platform's rule applies: do a two-app delivery probe after the deploy.
9. **Migrations are forward-only and numbered by timestamp.** Every migration has a self-contained rollback in `supabase/rollbacks/`. Security-definer functions use `set search_path = ''` and schema-qualified names. `supabase/tests/meddaily_rls.sql` must keep passing and stops on first error; extend it when you change room or entitlement behavior (section 9 of that file covers the room lifecycle).
10. **Privacy rules**: no patient information in content, display names or submissions; no personal names of the owner in any file; the Terms (`public/terms.html`) must stay true to shipped behavior. In particular they state: Sentry and PostHog run in the **production web build** with an Options switch (`meddaily:monitoring`), and **do not run in the iOS or Android apps**; the tip link is **web only**; contributions licence wording; arbitration and class-action waivers are deliberately absent (a test fails if they appear).
11. **Terms page edits** must keep the guard tests green (`termsPage.test.ts` pins required phrases, absence of paid-tier promises where undecided, and the section ids). Cross-references like "section 8" are hand-maintained; renumbering a section means fixing every reference.

## 8. Cross-cutting patterns

**State.** React `useState`/`useRef`/`useEffect` in `App.tsx`, no store. The player object is the one shared structure; it is replaced immutably (`setPlayer(cur => ...)`) and every write also calls `savePlayer` synchronously, so storage is ahead of React state. Code that reads progress later (sync) must re-read `loadPlayer()` rather than trust a ref.

**Navigation.** `screen` + `activeGame` + `completion` (the finish card) in `App.tsx`; `backAction` maps the Back button to one layer at a time. Games render either inline in `.game-stage` or, for the "worlds", through `World` (a portal to `document.body` with its own backdrop and top bar). Portal games sit outside `.game-stage`, so CSS and queries scoped to `.game-stage` do not reach them.

**Errors.** `ErrorBoundary` per game and for the app; a crash shows a Back/Reload card and reports to Sentry (production web). Account and room errors are translated to player-safe messages (`friendlyAccountError`, `friendlyRoomError`) and shown as notices; backend failure never blocks play. Network features degrade to local-only.

**Notices.** `notice` in `App.tsx` auto-clears (2.2 s for "saved/synced" style text, 5 s otherwise); `useAccount` has its own `notice` shown in the Account card.

**Theming.** `theme.ts`: two CSS variables (`--hue`, `--sat`) drive all colors; `PRESETS` are hue/saturation pairs; `normalizeTheme` accepts any old or imported value. `applyTheme` runs in `main.tsx` before first paint and again from an effect. `document.documentElement.dataset.motion` is `"reduced"` or `"full"`, and decorative code (`burst` in `juice.ts`) must respect it. Each game has its own visual identity in `styles.css` (world classes like `world-hoof`, `.hn`, `.tr`, `.dv`); changing a shared class can restyle several games.

**Feedback.** `reward(good, el, label)` in `juice.ts` plays sound, vibrates, bursts and signals the mascot. `watchStage` observes a stage for state classes (`GOOD = right, matched, found, ...`; `BAD = wrong, step-wrong, error-cell`) and plays sounds automatically, so **adding or removing those class names changes audio behavior**; a game with its own effects opts out by sitting inside `[data-own-sfx]`. `audio.ts` synthesizes everything with Web Audio (no files), starts after the first user gesture (`installAudioUnlock`), and has per-game "scenes".

**Keyboard.** One global key handler in `App.tsx` (digits/letters pick options, Enter advances, arrows choose in What Has More?, Esc closes the finish card). It finds elements by **class name** (`.rumble-options`, `.riddle-options`, `.higher-card`, `.full-button`, `.complete-overlay`). Renaming those classes breaks shortcuts without any type error.

**Offline.** `public/sw.js`: navigation requests are network-first (fall back to the cached shell); everything else is cache-first, with the shell and the built JS/CSS precached at install. The precache scan follows chunk names found in the entry script and **excludes by name prefix** `firebase|dist|prod|module` (those are the hashed names Vite currently gives the Firebase, Supabase, Sentry and PostHog chunks). If a library change renames a chunk, the exclusion silently stops matching and the offline cache grows by hundreds of KB. Bump `CACHE` when the strategy changes.

**Native shell.** `isNative()` (Capacitor) gates: reminders (`refreshReminders`, planned locally, no push), share sheet, system-browser OAuth, back button, store purchases. In the shells `window.location.hostname` is `localhost`, which the monitoring code treats as non-production, so monitoring is intentionally off there.

## 9. Known gotchas and traps

**Content and determinism**
- Changing the **length or order of a daily bank** changes which puzzle every future (and past, in the archive) date maps to, because the index is `seed % size` or a permutation of the bank. Removing an entry (the panel edits removed two Labline items) is a content-wide shift, not a local edit. Appending is the safe change; if you must remove, accept the shift and update count assertions (for example the Labline length check in `lib.test.ts`).
- Several guard tests assert **exact counts or minimums** (bank sizes, answer counts per Hoofbeats prompt: 4 to 16 answers with `h16` exempt from the long-tail rule, Deep Scan tiers filled, Casefile wording). They are deliberate; read the assertion before editing content.
- Some case banks store a clue as **cumulative prefixes** of one sentence. Differential reveals them progressively, so that is intentional, but any generator that joins clues (Trivia Rumble, Riddle Lab) must use `distinctClues` (`dataArcade.ts`) or the equivalent `increments` helper (`dataRiddlesExpansion.ts`) or the opening prints several times.
- Casefile findings may not share words with the patient, cause or descriptor (`clinicalCase.test.ts`), so natural clinical wording is sometimes rejected. Use circumlocution ("the ingested substance", "the spinal fluid").
- Labline prompts must not contain the keyed value (a prompt saying "99th percentile" with value 99 fails `leaks.test.ts`).
- Deep Scan tiers are curated by us (six buckets per prompt in `dataArcade.ts`), not crowd statistics; do not describe them as player rarity anywhere user-facing. The in-app daily set is `shuffle(deepDivePrompts, seeded(seed + 811)).slice(0, 7)`; the `+ 811` offset is part of the contract. Other games use their own offsets (for example hive letters `seed + 83`).
- Hoofbeats percentages are editorial teaching estimates; the UI shows the remainder as "Everything else", and rows over 8/12 answers switch to a denser layout (`.hn-sheet.dense`, `.denser`).

**Dates and ordering**
- Streaks and the daily goal exclude archive results and include frozen days. `playStreak` starts from today, and if today is unplayed it starts from yesterday, so a streak is not broken until a full day passes.
- `ARCHIVE_START_DAY` is a hard-coded date (see section 5).
- Free Play and Party never go through `recordResult`.

**Accounts and sync**
- `useAccount` guards against double sign-in handling with `signedInFor`; the Supabase client fires auth events more than once.
- `hasStoredSupabaseSession()` decides whether the Supabase library is even loaded at startup; a first-time visitor never loads it. Code that assumes the client exists must `await getSupabase()`/`listen()`.
- `toUser` treats anonymous users as signed out. A guest used for rooms is not an account, and `start_trial`, `ensure_profile` and Pro all refuse guests server-side.
- Native sign-in returns by deep link; `parseAuthCallback` only accepts URLs starting with `NATIVE_AUTH_REDIRECT`. The same string must be on the Supabase redirect allow-list and in the iOS `Info.plist` URL scheme and Android manifest.
- Email/password sign-up usually returns no session until the confirmation link is opened (`needsConfirmation`). Supabase answers an already-registered email with a user whose `identities` is empty, not an error; `signUpWithPassword` handles that.

**Rooms**
- First character of a room code selects the game. Hand-typed codes and `Random code` must preserve it (`withRoomGame`).
- Anonymous guests accumulate in the shared `auth.users` (cleanup is only designed, in `docs/ANON_USER_CLEANUP.md`).
- Realtime does not emit an event when a player merely goes stale; the poll and heartbeat cover it.

**Platform**
- Web assets inside `android/` and `ios/` (`public/`, generated `capacitor.config.json`) are gitignored and produced by `npx cap sync`. `capacitor-assets generate` rewrites `public/manifest.webmanifest`; run `scripts/restore-web-assets.mjs` after it (the `native:icons` script does).
- The iOS project is committed with Swift Package Manager (no Podfile); its plugin packages resolve from `node_modules`, so `npm ci` must run before `cap sync`/build.
- Monitoring/analytics never run in the native apps and the tip link never shows there; Apple and Google restrict outside-payment links in apps. Do not "fix" this by enabling them without updating the Terms, the privacy policy, and the iOS privacy manifest (`ios-config/PrivacyInfo.xcprivacy`) together.
- Sign in with Apple is hidden until `VITE_AUTH_APPLE=on`; the provider's client secret in Supabase expires within six months.
- `pages.yml` runs `npm audit --audit-level=high`; with the lockfile committed, a deploy blocks only when the pinned versions have a high advisory, which an `npm audit fix` plus a committed lockfile resolves. Keep `package-lock.json` in step with `package.json` (`npm ci` fails when they differ).

**Docs that are stale or partial**: `docs/MULTIPLAYER_SETUP.md` and parts of `docs/SETUP.md` describe the Firebase path. `docs/ADDING_A_GAME.md` is correct in outline but predates some wiring (`LISTED_GAME_IDS`, archive and Pro). `docs/ORION_PICKUP.md` is an operations queue, not architecture.

## 10. How to change things safely (short recipes)

- **Edit content**: change the `data*.ts` entry; run `npm test` (the integrity and leak tests are the safety net); do not reorder; if a count assertion fails because you removed an item, update it consciously.
- **Add a game**: follow `docs/ADDING_A_GAME.md` plus `LISTED_GAME_IDS`; add a `social`/share string in `onDone`; add a test file for the logic and the bank; check phone-sized and tablet-sized layouts; make sure `onDone` is called once.
- **Change scoring**: edit the pure function, update its test, and check `starsFor`/`xpForResult` assumptions (`maxScore`, `perfect`).
- **Change the database**: new timestamped migration + rollback in `supabase/rollbacks/` + extend `meddaily_rls.sql` + update `docs/SUPABASE_API_CONTRACT.md` and, if the client calls it, `account.ts`/`accountSync.ts`. Migrations are applied by the platform owner, not by CI.
- **Change legal text**: edit `public/terms.html`, update `src/termsPage.test.ts`, update the "last updated" date, and keep the privacy policy (hosted on a separate site, not in this repo) consistent.
- **Release**: bump `APP_VERSION` (`src/support.ts`; the footer shows it, which is how a live build is verified), merge to `main` through a pull request, and let `pages.yml` deploy. The native builds are separate manual workflows.
- **Before any push in this repo**: the git history was rewritten on Nov 30, 2026; always work from a fresh clone of `main`.
