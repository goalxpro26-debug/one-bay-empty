# One Bay Empty - GameDistribution notes

Defold 1.14.0, HTML5 wasm-web, 1136x640 stretch. Vendored
gd-defold SDK in `gamedistribution/`, plus library addons
audio/tweener/ludobits via include_dirs.

- `game.project`: `[gamedistribution] game_id = PLACEHOLDER`,
  `include_dirs = gamedistribution,audio,tweener,ludobits`.
  Replace PLACEHOLDER with the HEX Game ID from the portal
  Upload tab (not the numeric entry number), rebuild with the
  extender reverse proxy, re-verify, then upload.
- Ads: pre-roll on first Play tap, interstitial on Next after
  level/wave complete, pause + mute on SDK_GAME_PAUSE, resume
  on SDK_GAME_START / CONTENT_RESUME_REQUESTED, resume on
  SDK_ERROR / AD_ERROR / AD_SDK_CANCELED if ad-paused.
- Pack: `dist/gd-upload/` zip (index.html at root), 5
  thumbnails from real gameplay, description/instructions
  200-500 chars, 5 portal-verified tags, activation.txt
  (Language English, all five Age Groups, Male + Female,
  Sub Type Javascript, Genre Casual).
- Portal session expired since Nov 27, 2026: owner sign-in
  needed before entry creation, upload, preview ad watch and
  activation. Weekly limit: 2 activation requests per week;
  Jewel Grove, Turbo Hills Rider, Ember and Frost and Pocket
  Escape are ahead in the queue.
- Verify proves SDK 4/4 headless (window.gdsdk object,
  GD_OPTIONS gameId PLACEHOLDER, GD_DEFOLD.onEvent, SDK_READY).
  Real-browser click-through, full ad watch and
  save-across-reload remain owed at portal preview.
