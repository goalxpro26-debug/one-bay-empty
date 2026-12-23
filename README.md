# One Bay Empty

Game 37 of the GameDistribution factory. Casual. Defold 1.14.0,
HTML5 `wasm-web`, 1136x640 stretch.

A snowy coin laundromat in Hokkaido, after closing. You refit
salvaged washer drums into two rows of bays before morning, but
only one bay is ever empty: it is your only workspace. Tap a
drum next to the empty bay to slide it in. Each slide costs
coins equal to the drum's weight (gold pips: 1, 2 or 3). Line
the drums up in order, left to right, top row then bottom row,
empty bay last, inside the coin budget.

12 levels + endless waves, missions, stars, saved progress,
level select, how to play, pause, mute. All art original
PIL-drawn (`tools/make_art.py`), all audio numpy-synthesized
(`tools/synth_audio.py`), no AI-generated assets.

## Proof

`python3 tools/gen_levels.py` regenerates `main/levels.lua` and
proves: the mission-constrained optimal bot wins all 12 levels
within budget at the exact `bot_score` values; greedy
fewest-misplaced play fails all 12 (coin budget blown); endless
waves 1-10 are bot-winnable with mission. The Lua model
(`main/model.lua`) mirrors the Python rules, solver optimum and
endless LCG exactly, so proof scores match the shipped game.

## Build

Proxies first (extender reverse proxy 127.0.0.1:8080, egress
forwarder 127.0.0.1:3129), then:

```bash
setsid nohup python3 ~/workspace/tools/extender-reverse-proxy.py \
  >/tmp/extender-rproxy.log 2>&1 &
setsid nohup python3 ~/workspace/tools/egress-proxy-forward.py \
  >/tmp/egress-forward.log 2>&1 &
cd ~/workspace/defold/projects/one-bay-empty
export JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true \
  -Djavax.net.ssl.trustStore=$HOME/workspace/tools/egress-truststore.jks \
  -Djavax.net.ssl.trustStorePassword=changeit"
~/workspace/defold/run-bob.sh --build-server http://127.0.0.1:8080 \
  --platform wasm-web --variant release --archive \
  --bundle-output dist/html5 resolve build bundle
```

## Verify

```bash
node verify/verify.js        # full gameplay drive, SDK 4/4
node verify/sweep_levels.js  # autoplay wins all 12, exact scores
python3 tools/make_thumbnails.py
python3 tools/pack_gd_upload.py
```

## QA aids (hidden, documented)

A autoplay bot (solver path), X bot-hold, U on title unlocks
all levels, Z undo, R reset, P/Esc pause, M mute, Enter primary
button. State is reported in `document.title` (see SPEC.md).

## Portal state

`game_id = PLACEHOLDER`: the GameDistribution portal session is
expired and the owner must sign in. Replace PLACEHOLDER with
the HEX Game ID from the portal Upload tab, rebuild, re-verify,
then upload `dist/gd-upload/OneBayEmpty-gd-upload.zip`.
