# One Bay Empty - spec

Game 37, Casual, DIY theme. Defold 1.14.0, HTML5 wasm-web,
1136x640 stretch. GD SDK vendored in `gamedistribution/`,
game_id PLACEHOLDER (portal session expired since Nov 27).

## Mechanic

Two rows of washer bays (cols x 2 slots, row-major, top row
first; cols 3 on L1-3, cols 4 on L4-12 and endless). Drums
1..2*cols-1 occupy bays; one bay is empty, the only workspace.
Clicking a drum adjacent (up/down/left/right) to the empty bay
slides it in and costs coins equal to the drum weight:
drum weights 1..7 are 2,1,3,1,2,3,1. Solved: drums in order
left to right, top row then bottom row, empty bay last.
Win: solved with coins <= budget. Lose: coins > budget.
Score = (budget - coins + 20) * 10 + 150 if mission complete.
Stars: 3 at coins <= star3, 2 at <= star2, 1 at <= budget.

## Missions (one per level, cycle of six)

- alternate: never slide the same drum twice in a row
- gentle: slide 3-coin drums at most param times
- weights: slide at least one drum of each weight 1, 2, 3
- rest: slide the biggest drum at most param times
- swift: solve in at most param slides
- frugal: finish with coins at most param

Param logic and solver: `tools/gen_levels.py`, mirrored exactly
by `main/model.lua` (Dijkstra over perm/last/counter; endless
LCG 1664525). Endless: cols 4, scramble 8+min(wave,8) slides,
budget = optimal + max(3, 9-wave), 3 fails end the run.

## Screens and input

Title (PLAY / LEVELS / ENDLESS / HOW TO PLAY / sound), how-to
overlay, level select with locks and stars, play (bays, coin
budget bar, mission, UNDO/RESET, pause, mute, menu), win panel
(stars, score, NEXT/REPLAY/MENU), lose panel (TRY AGAIN/MENU),
pause overlay (RESUME/RESTART/MENU), run-over (NEW RUN/MENU).
Keys: P/Esc pause, M mute, Z undo, R reset, Enter primary.
QA aids: A autoplay solver bot, X bot-hold, U unlock all.

## Ads (GD)

Pre-roll on first Play tap only, interstitial on Next after a
level/wave complete. SDK_GAME_PAUSE pauses + mutes;
SDK_GAME_START / CONTENT_RESUME_REQUESTED resumes;
SDK_ERROR / AD_ERROR / AD_SDK_CANCELED resume if ad-paused.
Stale-pause fix: show_play resets user_paused. All pcall-guarded
in `main/gd_ads.lua`.

## Save

`sys.get_save_file("one-bay-empty", "one-bay-empty.save")`:
unlocked, stars per level, endless best wave/score, muted,
played_once.

## document.title state (verify harness)

OBE|screen=|level=|cols=|perm=|start=|coins=|budget=|moves=|
last=|repeats=|heavy=|big=|weights=|mission=|param=|missionok=|
score=|stars=|unlocked=|endless=|wave=|fails=|paused=|muted=|
auto=|dbg=

## Assets

Art: original PIL-drawn (`tools/make_art.py`, 17 sprites).
Audio: numpy-synthesized (`tools/synth_audio.py`, 12 SFX +
2 music loops). No AI-generated images, text or audio. English
only, no external links, no non-GD ads, no watermarks.
