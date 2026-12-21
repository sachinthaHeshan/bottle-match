# CrazyGames SDK integration — design

Date: 2026-12-21
Status: steps 1-5 implemented (wrapper, lifecycle, landing in gameplay, platform mute,
midgame ad). Step 6, banners, not yet built.

## Intent

Publish Bottle Match on CrazyGames and earn ad revenue from it.

CrazyGames has two tiers. **Basic Launch** accepts the game but disables ads
and shares no revenue. **Full Launch** enables ads and revenue sharing, and
requires the SDK, a `gameplayStart` event, respect for the platform's mute
setting, and that the game *lands directly in gameplay*. We are building for
Full Launch; anything less makes the ad work pointless.

## Two findings that shape this

**The game has no fail state.** Moves and time count up, not down.
`victoryStars(moves, seconds, bestMoves)` uses them only to award 1–3 stars —
the player always wins eventually. The two standard rewarded-ad hooks,
"continue after death" and "refill lives", do not exist. The natural
alternative, a peek behind the curtain, is blocked by the platform rule
against rewarded-ad buttons on an active gameplay screen. **Rewarded ads are
therefore out of scope**; they need a game mechanic that does not exist yet.

**The game has seven levels.** `MAX_LEVEL = 7`, and a full playthrough runs a
few minutes. Midgame ads are capped at one per three minutes, so a complete
session supports roughly two. The revenue ceiling here is set by content, not
by ad wiring. Worth knowing before judging the result.

## Goals

- SDK initialised and reporting loading and gameplay lifecycle events.
- Midgame ad at the one legitimate break: Continue, between levels.
- Banners on the title menu and the level map.
- The platform mute setting honoured, taking priority over the in-game toggle.
- Game lands directly in gameplay.
- Game plays identically with no SDK, a `disabled` environment, or an adblocker.

## Non-goals

- Rewarded ads (no mechanic to attach one to — see above).
- Data module / progress sync to a CrazyGames account. Optional, must be opted
  into at submission, and the docs say to rely on it fully and drop local
  saves — a separate migration of the three existing `localStorage` keys.
- User module (CrazyGames username and avatar).
- In-game purchases.
- Adding levels. Named here because it, not this work, is what moves revenue.

## Anti-goals

These would make the integration a failure even if it technically worked:

- A player stranded behind an ad whose callbacks never fire.
- Audio left muted after an ad ends.
- Any ad during active play.
- The game breaking, stalling, or showing dead buttons when the SDK is absent
  or the player runs an adblocker.
- The boot sequence waiting on the SDK.

## Constraints

From the platform docs:

- Midgame: max one per 3 minutes, enforced by the platform via an `adCooldown`
  error. Not during active play. No chaining.
- Banners: only on screens open ≥5s average and not gameplay; max 2 per
  screen; 20s minimum between refreshes of the same banner; must sit fully
  inside the game window and must not block game UI.
- Ads must mute audio and pause the game on `adStarted`, and restore on
  `adFinished` / `adError`. UI blocked until one of those fires.
- Must work normally under adblock.
- Only SDK ads. No external ad code.
- Size: ≤50 MB initial download. We are at 5.4 MB, so this is free.

Technical constraint: the SDK loads from `sdk.crazygames.com` and cannot be
bundled. A plain script tag in `index.html` ships in *both* builds, which would
leave the deliberately self-contained `dist-single` artifact making a
third-party request everywhere *except* CrazyGames.

**My call:** the script tag is injected only for the normal `dist` build, via a
small `transformIndexHtml` hook in `vite.config.ts`. `dist-single` stays
self-contained and SDK-free; the wrapper's environment guard makes every call a
no-op there.

## Baseline

This work starts from a commit of the asset-optimization change already in the
working tree (WebP conversion, audio re-encode, `publicDir: false`,
precompression) together with the existing untracked `BootScene.ts` and
`assets.ts`. That lands first, so the SDK work has a clean, named base and the
two changes stay reviewable apart. Typecheck and all 48 unit tests are green on
that tree.

## Approaches considered

**A. Midgame ads only.** Request on Continue between levels. Rule-compliant,
no design changes, ~2 ads/session.

**B. Midgame + banners on the title menu and level map.** *Chosen.* Both are
static, non-gameplay screens that stay open well past the 5-second minimum, so
they qualify. Two extra surfaces for no game-design change. This is the full
revenue surface the game can legitimately support today.

**C. B + rewarded ads.** Rejected: needs a new mechanic, and the obvious
candidate is forbidden on gameplay screens.

For the SDK call sites, three shapes were considered:

**A thin guarded wrapper module.** *Chosen.* One module owns the SDK; scenes
never touch `window.CrazyGames`.

**Inline calls with optional chaining.** Rejected — optional chaining does not
help. On a non-CrazyGames domain the SDK object *is* present and its methods
**throw**, so every site needs a try/catch anyway. That is the wrapper, spread
thin.

**A Phaser global plugin.** Rejected as ceremony for five calls, and it ties
SDK lifecycle to Phaser's.

## Design

### New module: `src/game/crazygames.ts`

The only file that references `window.CrazyGames`. Exports:

- `initCrazyGames()` — called once at module load from `main.ts`. Never awaited
  by scene code.
- `loadingStart()`, `loadingStop()`
- `gameplayStart()`, `gameplayStop()`
- `requestMidgameAd(): Promise<void>` — resolves when the ad finishes, errors,
  or the watchdog fires. Never rejects.
- `showBanner(containerId)`, `clearBanners()`
- `onPlatformMuteChange(fn)` — fires with the current value and on change.

Internals:

- **Environment guard.** Every call is a no-op unless
  `SDK.environment` is `local` or `crazygames`. On any other domain `init()`
  waits ~7s and then every method throws, which is exactly what we avoid.
- **Serialized queue.** Each public call chains onto a single promise seeded by
  the `init()` promise. Ordering is preserved, calls made before init resolves
  are not lost, and if init never resolves nothing runs. Every link is
  try/caught so one failure cannot break the chain.
- **Non-blocking.** Nothing in the game ever awaits init. Asset loading runs in
  parallel, so a slow or absent SDK costs nothing.

### Audio

Three inputs, one effect, preserving today's semantics:

- `game.sound.mute = platformMuted || adPlaying` — silences *everything*,
  music and SFX alike, which is what the platform setting and ad rules require.
- The background track is still paused/resumed by the player's own mute flag,
  exactly as `music.ts` does now.

This keeps the existing behaviour that the in-game button is a *music* toggle
while SFX keep playing, and layers the platform's all-audio mute above it. The
button stays responsive and never feels broken; it simply cannot un-mute over
the platform. `onPlatformMuteChange` drives the first input.

### Ad flow (Continue button, `GameScene`)

The handler already calls `disableInteractive()` before advancing, so the UI
block is in place. Around it:

1. Continue pressed, `level < MAX_LEVEL` → `requestMidgameAd()`.
2. `adStarted` → set `adPlaying` (mutes all audio), pause scene tweens/timers.
3. `adFinished` or `adError` → clear `adPlaying`, restore audio, resume, then
   `hideVictory()` and `advanceLevel()` as today.
4. `adCooldown` arrives as an ordinary `adError`; the game simply continues.
   No client-side throttling — the platform owns frequency.

**Watchdog (my call):** if neither callback fires within 15 seconds, proceed as
if `adError` had fired. The docs do not ask for this, but stranding the player
is the worst outcome available and costs nothing to prevent.

The final level (`level === MAX_LEVEL`) keeps its current `startRound()` path
with no ad, so we never chain an ad into a restart.

### Banners

Responsive banners (`requestResponsiveBanner`) rather than fixed sizes, since
the game runs at many viewport sizes. One banner per screen, well under the
limit of two.

- `MenuScene` create → request; shutdown → clear.
- `LevelMapScene` create → request; shutdown → clear.
- `GameScene` → never.

Containers are `div`s inside `#game`, anchored bottom-centre, above the canvas,
hidden by default and shown only while their scene is active. `bannerCooldown`
errors (a player bouncing between menu and map inside 20s) are swallowed.

The exact anchoring is left to the builder, with one requirement: the banner
must not overlap the menu buttons, the level badges, or the sound button.

**Small screens — my call.** On a landscape phone the slack below the last menu
button is roughly 33 CSS px, less than the 50 px a banner needs. Rather than
reflow the menu (which means touching `stageFrame()` in `responsive.ts`, a
tested module, for ad revenue), the banner is simply not requested when the
available strip is under 50 CSS px. The level map has genuine room — `fitMap()`
letterboxes and the lowest badge sits at y≈0.72 — so it is unaffected. This
replaces the earlier claim that nothing about `MenuScene` changes: its layout
is untouched, but the banner is conditional on it.

**Expected traffic — accepted.** Landing directly in gameplay leaves both
banner screens two to three taps deep behind the pause button, so they will see
far less traffic than they would have as the opening screen. This is accepted:
midgame ads are the real revenue source, and the banner work is sequenced
*after* the ad work so the earning part lands first. Approach B is still worth
building — the surfaces cost nothing to add once the wrapper exists — but it
should not be judged on its own revenue.

### Scene flow: landing in gameplay

`BootScene.create()` currently calls `this.scene.start('MenuScene')`. It will
instead start `GameScene` at `continueLevel(readUnlockedLevel())` — level 1 for
a new player, who then meets the existing "Tap a Bottle" tutorial.

`MenuScene` stays reachable via the pause overlay's Menu button (`GameScene`
already wires `menu: () => this.scene.start("MenuScene")`) and via the level
map's Menu button. Its own layout is untouched; the only addition is the
conditional banner described above. Note that this change is what pushes both
banner screens behind the pause button — see "Expected traffic".

### Lifecycle call sites

- `loadingStart()` — `BootScene.preload()`.
- `loadingStop()` — `BootScene.create()`, once the page background resolves.
- `gameplayStart()` — `GameScene.startRound()` and `resumePlay()`.
- `gameplayStop()` — `GameScene.pausePlay()`, when the victory overlay shows,
  and on `GameScene` shutdown; also on `MenuScene` and `LevelMapScene` create.

Per the docs we do **not** call `gameplayStop` on focus loss or when the player
leaves the game area — the platform handles that.

### `index.html`

SDK script tag in `<head>` before the module script, plus the banner
containers.

## Verification

The repo has no browser test harness, and this work does not add one. An
earlier draft of this document claimed an "existing Playwright driver" would be
extended; that was wrong — the Playwright scripts used to check the asset
optimization were throwaway, outside the repo, and never committed. House style
here is node-only unit tests plus manual browser checks, and that is what this
follows.

**Automated.** `crazygames.ts` takes its SDK handle through an injectable
accessor rather than reaching for `window.CrazyGames` directly, so it can be
unit-tested in the existing node environment with a fake SDK — no jsdom, no
change to `vite.config.ts`'s `test` block. Cases worth covering: calls before
init resolves are queued and then run in order; a rejected or never-resolving
init leaves every method a silent no-op; a `disabled` environment issues no SDK
calls at all; `requestMidgameAd` resolves on `adFinished`, on `adError`, and on
the watchdog; and audio state is restored on each of those three paths.

**Manual, in `pnpm dev`.** Local mode renders ad overlays and logs every SDK
event to the console, so the real code paths are exercised: entering a level
fires `gameplayStart`; pause and the victory overlay fire `gameplayStop`;
Continue shows the ad overlay, silences audio, and advances only after it
closes; banners mount on menu and map and clear on exit. Adblock is simulated
by blocking `sdk.crazygames.com` in devtools — the game must boot, play and
advance with every ad path failing. `?useLocalSdk=true` forces local mode on a
non-localhost host; `?muteAudio=true` exercises the platform mute setting.

**Portal.** The real `crazygames` environment and real ad fills exist only in
the Developer Portal preview tool, and submission is the owner's to do. This
work therefore ends with a build plus a short checklist of what to confirm
there: ads actually fill, banners render at real sizes, the mute setting
arrives, and `gameplayStart` registers.

## Order of work

1. Commit the asset-optimization baseline.
2. Wrapper module + unit tests, with no call sites yet.
3. Lifecycle events (`loadingStart/Stop`, `gameplayStart/Stop`) and the
   landing-in-gameplay change.
4. Platform mute.
5. Midgame ad on Continue, with the watchdog. **The revenue lands here.**
6. Banners on menu and map.

Steps 3–5 are what Full Launch is assessed on. Step 6 can slip without
affecting acceptance or meaningful revenue.

## Left to the builder

- Exact banner anchoring and CSS, within the no-overlap requirement above.
- Whether the serialized queue is a promise chain or a small array — behaviour
  is specified, shape is not.
- How `adPlaying` is surfaced to `music.ts` (module state vs. a passed flag).
- The shape of the injectable SDK accessor used for testing.

## Calls made during review, not asked of the owner

- Script tag gated to the `dist` build only, keeping `dist-single` SDK-free.
- Banner suppressed below a 50 CSS px strip rather than reflowing the menu.
- Injectable SDK accessor so the wrapper is testable without jsdom.
- 15-second ad watchdog, which the platform docs do not require.
