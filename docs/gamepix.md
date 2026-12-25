# One Bay Empty — GamePix conversion notes

GamePix build: `dist/html5/One Bay Empty/` + upload pack
`dist/gpx-upload/` (zip 4,487,578 bytes, cover 1360x850, icon
256x256, description/instructions/tags). GamePix SDK v3, manual
lifecycle. One Bay Empty has NO GameDistribution portal entry
yet (game_id was PLACEHOLDER; the GD pack in `dist/gd-upload/`
is ready but unlisted), so the GD lane for this game is just the
local pack, untouched here. Converted Dec 24, 2026 (owner
authorized Dec 24: convert to GamePix; this conversion covers
verify/pack/push, dashboard submission is the parent step).
Repo goalxpro26-debug/one-bay-empty already existed.

## What the conversion changed (GamePix SDK v3, no native extension)

- `main/gpx.lua` + `tools/inject_gamepix.py`: copied verbatim
  from Paw on the Hub (diff-identical; includes the Player
  sound toggle handlers below). Pure-Lua bridge over `html5.run`
  (`pcall(require, "html5")`, so the game runs fully without the
  SDK). `loaded()` (once: `lifecycle.loading(100)` + `loaded()`,
  sets `window.__gpx_loaded_called=1`), `game_start()` (once,
  sets `window.__gpx_started=1`), `show_interstitial()`
  (fire-and-forget `GamePix.ads.interstitial()`),
  `happy_moment(kind)` / `sad_moment(kind)`, `poll_paused()`
  (true when `__gpx_paused` or `__gpx_hidden` is 1),
  `poll_sound_off()`, `sdk_present()`. All calls guarded.
- `main/game.script`: GD listener block (`gd.init` with the
  SDK_GAME_PAUSE / SDK_GAME_START callbacks) removed; new
  `update()` polls `gpx.poll_paused()` and
  `gpx.poll_sound_off()` once per frame and applies
  transitions, posting `ad_pause` / `ad_resume` /
  `set_player_mute` to the GUI; `gpx.show_interstitial()` for
  the pre-roll on first Play (or first Endless) tap and on Next
  Level / endless NEXT; `gpx.loaded()` in `show_title`
  (once-only guard inside); `gpx.game_start()` in `start_level`
  and `start_wave`; `happy_moment("level_complete")` on
  `level_won`; `sad_moment("game_over")` (endless) /
  `"level_failed"` (normal) on `level_lost`. Audio mute is
  centralised in `apply_mute(self)`: own mute OR ad pause OR
  user pause OR Player sound toggle.
- `main/gui.gui_script`: `ad_pause` / `ad_resume` handlers
  already existed (ad pause sets `self.paused` without the
  pause overlay so drum clicks refuse during ads, ad resume
  restores `user_paused`); `set_player_mute` handler added; the
  verify title string now carries `pmuted=`; `player_muted`
  initialised in `init`. Banner fix (below).
- `main/gd_ads.lua`: deleted (nothing references it after the
  game.script edit).
- `game.project`: `gamedistribution` removed from
  `[library] include_dirs` (now `audio,tweener,ludobits`) and
  the `[gamedistribution] game_id = PLACEHOLDER` section
  removed.
- `gamedistribution/` folder moved OUT of the project to
  sibling backup
  `~/workspace/defold/projects/one-bay-empty-gd-extension/`
  (Defold discovers extensions by scanning for `ext.manifest`;
  removing the game.project lines alone does NOT stop bob from
  using it). The backup holds the extension contents at its top
  level (`api/`, `ext.manifest`, `include/`, `lib/`,
  `manifests/`, `src/`).
- `tools/inject_gamepix.py`: post-processes the built
  `index.html` — inserts
  `window.GamePixConfig = { lifecycle: 'manual' }` + the SDK
  script (`https://integration.gamepix.com/sdk/v3/gamepix.sdk.js`)
  + glue JS as the first scripts in `<head>`; glue registers
  pause/resume handlers setting `window.__gpx_paused`, tracks
  visibility in `window.__gpx_hidden`, declares the soundOff /
  soundOn handlers (below), calls `lifecycle.loading(0)`; adds
  `body{touch-action:none}`; verifies SDK present and NO
  GameDistribution residue; idempotent. Run after every rebuild.
- Ads: pre-roll interstitial on first Play tap, interstitial on
  Next Level / endless NEXT (level complete). Pause during ads
  is automatic (SDK calls our pause handler before the ad,
  resume after); the game also mutes audio while paused. No
  rewarded ads (no reward flow in the game).

## Player sound toggle (soundOff / soundOn)

Same implementation as Flue Season / Inkweather (first shipped
Dec 16, proven in the real Player): the injected glue declares
all three SDK v3 forms (`GamePix.events.on('soundOff'/'soundOn',
fn)`, `GamePix.soundOff = fn` / `GamePix.soundOn = fn`,
`GamePix.on.soundOff` / `GamePix.on.soundOn`), handlers only
set `window.__gpx_sound_off` (1/0). Lua polls it via
`gpx.poll_sound_off()` in `update()` and applies it as a player
mute on top of the game's own mute (`apply_mute`): it does not
flip the game's SOUND label and is not persisted. Verified
headless both ways (pmuted 0->1->0, own mute unchanged), no
"not declared" warning, still declared after reload.

## Vendored addons (kept intact, all pure Lua)

- `audio/` (insality/defold-audio): folder MUST stay named
  `audio/`; game sounds live in `sounds/`. Grouped music/SFX,
  fades — exercised in verify (mute toggles flip state in play;
  audio not auditioned headless, standing gap).
- `tweener/` (insality/defold-tweener): drum slide animations
  in the GUI — exercised by every level in verify/sweep.
- `ludobits/` (britzl): util in the GUI; folder untouched,
  still in `include_dirs`.

## Audits: save path, banner, colon functions

- Save: ALREADY correct before this conversion (newer game):
  `SAVE_FILE = sys.get_save_file("one-bay-empty",
  "one-bay-empty.save")` with `pcall(sys.load/sys.save)`.
  Proven across an actual page reload in verify: muted forced
  to 1, 5s IDBFS sync wait, IndexedDB keys `["/data/.Defold",
  "/data/.one-bay-empty",
  "/data/.one-bay-empty/one-bay-empty.save"]`, reload reads
  muted=1 and unlocked=12. No save fix was needed.
- Mission/refusal banner: DEFECT FOUND AND FIXED in this
  conversion. The banner text faded out via `gui.animate`
  (delay 1.6s, fade 0.6s, regardless of the game-logic paused
  flag), but its dark backing box was never tracked, faded or
  deleted, so an empty dark strip stayed over the bays until
  the next screen render. Fix: the box is tracked as
  `self.banner_box`, faded with the text, and both nodes are
  deleted directly when the next banner shows (and cleared on
  screen clear). Verify shot 04 shows the banner; shot 11
  (after refusals) shows no leftover strip.
- Colon-defined functions: NONE in `main/`
  (`grep 'function [A-Za-z_]*:' main/` empty).

## Build (canonical, proven Nov 24, 2026)

From the project dir:

```
~/workspace/defold/run-bob.sh --platform wasm-web --variant release --archive --bundle-output dist/html5 resolve build bundle
python3 tools/inject_gamepix.py "dist/html5/One Bay Empty"
```

No `--build-server` needed (no native extensions in the GamePix
build; the three vendored addons are pure Lua). The
`resolve build bundle` verbs are REQUIRED. Bundle dir is
`dist/html5/One Bay Empty/` (title with spaces); engine name
for manual load: `OneBayEmpty`.

## Verify — Chrome LNA lesson (Nov 24, 2026)

Headless Chrome blocks navigation to ANY loopback http origin
with `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`. The working
route is **file://**: load
`file:///.../dist/html5/One%20Bay%20Empty/index.html`
directly and call `EngineLoader.load("canvas", "OneBayEmpty")`
manually. The GamePix SDK script loads from file:// (https CDN
via the local CONNECT forwarder on 127.0.0.1:3129 started by the
harness, injecting Proxy-Authorization from env — the Rice at
Closing proxy fix; the old 3129 forwarding proxy is dead).
Harness: `verify/verify_gpx.js` (adapted from the GD
`verify.js` flow via `verify/harness.js` helpers plus the
GamePix checks: SDK load/API, soundOff/soundOn declaration +
toggle both ways, loaded()/gameStart() flags, pre-roll on first
PLAY, level-complete and endless NEXT interstitials observed
with sawPause, no GD residue, save/load across reload with
IndexedDB key check, Z/R keyboard undo/reset). Screenshots +
results in `verify/gpx/`.
Full 12-level sweep: `verify/sweep_levels.js` (localhost server
route, unchanged).

Verify run 1 (Dec 24, 2026): **75/76** — sole failure was
"soundOff/soundOn still declared after reload": the SDK script
itself failed to load on reload
(`ERR_PROXY_CONNECTION_FAILED`, the harness CONNECT forwarder
had died during the long run), so no handlers could declare.
Harness fix: the forwarder is closed and restarted immediately
before the reload, and the post-reload declaration check waits
up to 30s as at boot. No game change.

Verify run 2 (Dec 24, 2026, final build): **76/76 PASS** —
GamePix SDK loads, lifecycle/ads/events API,
soundOff/soundOn declared in all forms and toggling pmuted
0->1->0 with own mute unchanged and no "not declared" warning,
loaded()/gameStart() from Lua, pre-roll + level-complete
(L1->L2) + endless NEXT interstitials pause then resume with
sawPause=true, no GD residue, no errors; gameplay: how-to
overlay, locked L12 refused, UNDO-empty / empty-bay / far-drum
refusals, manual slide + slide-back (JS mirror exact), UNDO
x2, RESET, Z undo + R reset keyboard, P pause + slide refused
while paused, RESUME, M mute both ways, HUD pause, autoplay
wins L1 (390/12) and L12 (380/31) at exact bot score/coins,
3 stars, mission met, NEXT LEVEL, MENU, U unlock-all, lose
plan reaches lose screen, TRY AGAIN, endless wave 1 autoplay
exact proof (430/17), pause/mute in endless, NEXT wave 2,
3 failed waves end the run, NEW RUN, Enter on title, save/load
across reload (muted 1->1, unlocked 12->12, IndexedDB
`/data/.one-bay-empty/one-bay-empty.save`), soundOff/soundOn
still declared after reload. See `verify/gpx/results.json` +
`verify/gpx-run2.log` (run 1: `verify/gpx-run1.log`).

Sweep run 1 (Dec 24, final build): **12/12 levels won by
autoplay at EXACT bot score and coins, all 3 stars, all
missions met, 0 errors** — L1 390/12, L2 390/16, L3 390/16,
L4 390/18, L5 390/18, L6 390/22, L7 380/25, L8 380/24,
L9 380/29, L10 380/22, L11 380/33, L12 380/31. See
`verify/sweep-gpx-run1.log`.

## Assets (all from real GamePix-build gameplay, verify/gpx/)

- Cover 1360x850 (`dist/gpx-upload/cover_1360x850.jpg`, 179,374
  bytes): shot 11 (L1 bays, EMPTY bay centre, coin panel
  right). Crop (0,40,1024,640) excluding the HUD bar;
  title low at 0.88, scale 0.68.
- Icon 256x256 (`dist/gpx-upload/icon_256x256.jpg`, 26,552
  bytes): same shot, crop (110,60,650,600), bays + EMPTY bay,
  two-line title at 0.86.
- Built with `~/workspace/defold/projects/tools/make_gpx_assets.py
  one-bay-empty` (scoped run; the one-bay-empty job was
  appended to the tool in this conversion). Both visually
  checked (title not clipped on either).

## Listing (GamePix dashboard)

- Title: One Bay Empty (13 chars, no colon; check not taken
  globally at submission; fallback "One Bay Empty Laundromat").
- Description: `dist/gpx-upload/description.txt` (318 chars,
  no em-dashes) — reused verbatim from the GD listing copy.
  Instructions: `dist/gpx-upload/instructions.txt` (303 chars)
  — also reused verbatim from GD. Tags:
  `dist/gpx-upload/tags.txt` — casual (main), brain, arcade.
  All from the proven GamePix vocabulary. The GD tags (logic,
  thinking, relaxing, matching) do not all exist on GamePix and
  were dropped.
- Orientation: Landscape (1136x640). Engine: HTML5-JS. SDK
  integration: checked. Desktop + Mobile friendly: both
  checked.
- "Allow Distribution": ON.
- REVIEW LOCK: submit only the verified final build.
- Owed preview tests: NONE specific to this game — every
  click-through was verified headless, all three interstitials
  were observed pausing then resuming, and the soundOff/soundOn
  handler path was invoked both ways. The dashboard preview
  still gets its normal play-test, including toggling the
  Player sound button. Headless gaps (standing, all factory
  games): real-browser / real-device input, the live GamePix
  Player ad fill, and audio audition (exercised headless, not
  heard) are not proven by the local SDK simulation.

## Re-enable GameDistribution (GD lane, do NOT do this for GamePix)

1. Copy the contents of
   `~/workspace/defold/projects/one-bay-empty-gd-extension/`
   back into the project as `gamedistribution/` (api/,
   ext.manifest, include/, lib/, manifests/, src/).
2. Restore `game.project`: `[library] include_dirs =
   gamedistribution,audio,tweener,ludobits` +
   `[gamedistribution] game_id = PLACEHOLDER` (no GD portal
   entry exists yet — get the real HEX ID from the portal
   Upload tab when one is created).
3. Restore `main/gd_ads.lua` and the GD listener block in
   `main/game.script` from the GD-era code (the pre-conversion
   commit has both; the GamePix edit replaced the `gd.init`
   block with the `update()` poll and deleted gd_ads.lua). The
   `apply_mute` centralisation, `ad_pause`/`ad_resume` GUI
   handlers and the `player_muted` flag are GamePix-only; GD
   pause can reuse `apply_mute` with `ad_paused`. The banner
   box fix is lane-neutral, keep it.
4. Rebuild with the extender reverse proxy + `--build-server
   http://127.0.0.1:8080` (GD extension needs the extender),
   verbs `resolve build bundle`, then re-zip into
   `dist/gd-upload/`.
5. The GamePix files (`main/gpx.lua`, injector, verify_gpx.js)
   stay in the repo unused by the GD build.
