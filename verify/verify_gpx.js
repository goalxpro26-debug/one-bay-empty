// One Bay Empty (Game 37) - GamePix build headless verification.
// Usage (from project root): node verify/verify_gpx.js
// Loads dist/html5/One Bay Empty/index.html over file:// and calls
// EngineLoader.load('canvas', 'OneBayEmpty') manually (Chrome
// blocks loopback http). GamePix SDK checks: SDK load/API,
// soundOff/soundOn declaration + toggle both ways, loaded()/
// gameStart() flags, pre-roll + level-complete + endless NEXT
// interstitials observed with sawPause, no GD residue, save/load
// across reload with IndexedDB key check. Gameplay flow mirrors
// verify/verify.js (GD) via verify/harness.js helpers.
const { chromium } = require(
  '/home/hatch/workspace/tools/pw-shot/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const { XY, levelXY, drumXY, emptyXY, num, permOf, startOf,
        isWin, isLose, isRunover } = h;
const DEFS = h.parseLevels();
const PROOF = JSON.parse(fs.readFileSync(
  path.join(h.PROJ, 'tools', 'levels_proof.json'), 'utf8'));
const OUT = path.join(__dirname, 'gpx');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name +
    (detail ? '  [' + detail + ']' : ''));
}
async function shot(page, name, strict) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await page.screenshot(
        { path: path.join(OUT, name), timeout: 120000 });
    } catch (e) {
      console.log('SHOT RETRY ' + name + ': ' +
        e.message.split('\n')[0]);
      await h.sleep(3000);
    }
  }
  if (strict) throw new Error('screenshot failed: ' + name);
  console.log('SHOT FAILED (non-fatal): ' + name);
  return null;
}
async function gpxFlag(page, name) {
  try { return await page.evaluate((n) => (window[n] ? 1 : 0), name); }
  catch (e) { return 0; }
}
async function observeAd(page, timeoutMs, label) {
  const t0 = Date.now(); let sawPause = false; let unpaused = false;
  while (Date.now() - t0 < timeoutMs) {
    const p = await gpxFlag(page, '__gpx_paused');
    if (p === 1) sawPause = true;
    if (sawPause && p === 0) { unpaused = true; break; }
    if (!sawPause && Date.now() - t0 > 8000) { unpaused = true; break; }
    await h.sleep(200);
  }
  if (!unpaused) unpaused = (await gpxFlag(page, '__gpx_paused')) === 0;
  check(label, sawPause && unpaused,
    'sawPause=' + sawPause + ' unpaused=' + unpaused);
  return { sawPause, unpaused };
}
// Local CONNECT forwarder 127.0.0.1:3129 -> egress proxy from env
// (Rice at Closing fix; Chrome cannot auth to the egress proxy).
function startProxyForwarder() {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(process.env.https_proxy || process.env.HTTPS_PROXY || ''); }
    catch (e) { return resolve(null); }
    if (!u.hostname) return resolve(null);
    const net = require('net');
    const auth = 'Basic ' + Buffer.from(
      decodeURIComponent(u.username) + ':' +
      decodeURIComponent(u.password)).toString('base64');
    const srv = net.createServer((client) => {
      client.once('data', (buf) => {
        const head = buf.toString('latin1');
        const m = head.match(/^CONNECT ([^ ]+) HTTP/);
        const up = net.connect(parseInt(u.port || '3128'), u.hostname, () => {
          if (m) {
            up.write('CONNECT ' + m[1] + ' HTTP/1.1\r\nHost: ' + m[1] +
              '\r\nProxy-Authorization: ' + auth + '\r\n\r\n');
            let resp = Buffer.alloc(0);
            const onData = (d) => {
              resp = Buffer.concat([resp, d]);
              const idx = resp.indexOf('\r\n\r\n');
              if (idx < 0) return;
              up.removeListener('data', onData);
              if (/ 200 /.test(resp.slice(0, idx).toString())) {
                client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
                const rest = resp.slice(idx + 4);
                if (rest.length) client.write(rest);
                up.pipe(client); client.pipe(up);
              } else { client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); up.destroy(); }
            };
            up.on('data', onData);
          } else {
            const lines = head.split('\r\n');
            lines.splice(1, 0, 'Proxy-Authorization: ' + auth);
            up.write(Buffer.from(lines.join('\r\n'), 'latin1'));
            up.pipe(client); client.pipe(up);
          }
        });
        up.on('error', () => client.destroy());
      });
      client.on('error', () => {});
    });
    srv.on('error', (e) => {
      console.log('proxy forwarder error: ' + e.message);
      resolve(null);
    });
    srv.on('close', () =>
      console.log('proxy forwarder closed'));
    srv.listen(3129, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  console.log('levels parsed:', Object.keys(DEFS).length,
    DEFS[1] ? 'L1 ' + JSON.stringify(DEFS[1]) : '(no L1)');
  const bundle = path.join(h.PROJ, 'dist', 'html5', 'One Bay Empty');
  const url = process.argv[2] ||
    'file://' + encodeURI(path.join(bundle, 'index.html'));
  console.log('loading', url);
  let proxySrv = await startProxyForwarder();
  const browser = await chromium.launch({
    executablePath: '/opt/meta-chromium/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage',
      '--allow-file-access-from-files',
      '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hatch-webgl-allowed-domains-file=' +
        path.join(__dirname, 'webgl-policy-all.txt'),
      '--hatch-webgl-allowed-domains-sha256=' +
        '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-features=LocalNetworkAccessChecks,' +
        'BlockInsecurePrivateNetworkRequests,local-network-access-check',
      '--proxy-server=http://127.0.0.1:3129',
      '--proxy-bypass-list=localhost,127.0.0.1',
      '--single-process',
      '--js-flags=--max-old-space-size=1024',
      '--ignore-certificate-errors'],
  });
  const page = await browser.newPage({
    viewport: { width: h.W, height: h.H }, deviceScaleFactor: 1 });
  const errors = [];
  const logs = [];
  page.on('pageerror', (e) => {
    if (e.message.includes('browsingTopics')) {
      logs.push('IGNORED: ' + e.message); return;
    }
    errors.push('PAGEERROR: ' + e.message);
  });
  page.on('console', (m) => {
    const t = m.text();
    logs.push(m.type() + ': ' + t.slice(0, 300));
    if (t.includes('HeaderLift service response error')) return;
    if (t.includes('Cross-Origin-Opener-Policy header has ' +
        'been ignored')) return;
    if (t.includes('browsingTopics')) return;
    if (t.includes('Failed to load resource')) return;
    if (t.includes('PubMatic')) return;
    if (t.includes('frame-ancestors')) return;
    if (m.type() === 'error') {
      errors.push('CONSOLE: ' + t.slice(0, 300));
    }
  });
  page.on('requestfailed', (r) => {
    const u = r.url();
    let host = '';
    try { host = new URL(u).hostname; } catch (e) { host = u; }
    if (host !== 'localhost' && host !== '127.0.0.1') {
      logs.push('IGNORED-REQFAIL(ad): ' + u.slice(0, 160));
      return;
    }
    if (/favicon\.ico/.test(u)) {
      logs.push('IGNORED-REQFAIL(favicon)'); return;
    }
    errors.push('REQFAIL: ' + u.slice(0, 160) + ' ' +
      ((r.failure() || {}).errorText || ''));
  });
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  if (url.startsWith('file://')) {
    await h.sleep(2000);
    await page.evaluate(() => {
      if (location.protocol !== 'file:') return;
      const w = document.getElementById('running-from-file-warning');
      if (w) w.style.display = 'none';
      if (window.EngineLoader) {
        EngineLoader.load('canvas', 'OneBayEmpty');
      }
    }).catch(() => {});
  }
  await h.sleep(9000); // wasm engine boot

  const titleShot = await shot(page, '01-title.png', true);
  let s = await h.waitState(page, (x) => x.screen === 'title',
    60000, true);
  check('page loads, title state reported', s.screen === 'title',
    s._title);
  const distinct = h.pngDistinctColors(titleShot);
  check('canvas non-blank (title distinct colors)', distinct > 50,
    'distinct=' + distinct);
  check('level defs parsed (12 levels, L1/L12 bot score+coins)',
    Object.keys(DEFS).length === 12 && DEFS[1] && DEFS[12] &&
    DEFS[1].cols === 3 && DEFS[12].cols === 4 &&
    DEFS[1].botScore > 0 && DEFS[12].botScore > 0,
    'defs=' + Object.keys(DEFS).length +
    ' L1 bot=' + DEFS[1].botScore + '/' + DEFS[1].botCoins +
    ' L12 bot=' + DEFS[12].botScore + '/' + DEFS[12].botCoins);

  // GamePix SDK v3 checks (local simulation: no Player present).
  for (let i = 0; i < 30; i++) {
    if (await page.evaluate(
      () => typeof window.GamePix === 'object')
        .catch(() => false)) break;
    await h.sleep(1000);
  }
  const gpxApi = await page.evaluate(() => ({
    obj: typeof window.GamePix,
    lifecycle: (window.GamePix && window.GamePix.lifecycle)
      ? typeof window.GamePix.lifecycle.loaded : 'missing',
    ads: (window.GamePix && window.GamePix.ads)
      ? typeof window.GamePix.ads.interstitial : 'missing',
    events: (window.GamePix && window.GamePix.events)
      ? typeof window.GamePix.events.on : 'missing',
    soundOff: window.GamePix
      ? typeof window.GamePix.soundOff : 'missing',
    soundOn: window.GamePix
      ? typeof window.GamePix.soundOn : 'missing',
    onSoundOff: (window.GamePix && window.GamePix.on)
      ? typeof window.GamePix.on.soundOff : 'missing',
    onSoundOn: (window.GamePix && window.GamePix.on)
      ? typeof window.GamePix.on.soundOn : 'missing',
  })).catch(() => ({ obj: 'error' }));
  check('GamePix SDK loads (window.GamePix object)',
    gpxApi.obj === 'object', JSON.stringify(gpxApi));
  check('GamePix lifecycle/ads/events API present',
    gpxApi.lifecycle === 'function' && gpxApi.ads === 'function' &&
    gpxApi.events === 'function', JSON.stringify(gpxApi));
  check('soundOff/soundOn handlers declared ' +
    '(GamePix.soundOff + GamePix.on.*)',
    gpxApi.soundOff === 'function' &&
    gpxApi.soundOn === 'function' &&
    gpxApi.onSoundOff === 'function' &&
    gpxApi.onSoundOn === 'function', JSON.stringify(gpxApi));
  check('GamePix loaded() reported from Lua at title',
    (await gpxFlag(page, '__gpx_loaded_called')) === 1,
    'flag=' + (await gpxFlag(page, '__gpx_loaded_called')));
  const gdResidue = await page.evaluate(() => ({
    gdOptions: typeof window.GD_OPTIONS,
    gdsdk: typeof window.gdsdk,
  })).catch(() => ({ gdOptions: 'error', gdsdk: 'error' }));
  check('no GameDistribution residue in page ' +
    '(GD_OPTIONS/gdsdk absent)',
    gdResidue.gdOptions === 'undefined' &&
    gdResidue.gdsdk === 'undefined', JSON.stringify(gdResidue));

  // HOW TO opens + closes.
  s = await h.clickExpect(page, XY.titleHowto,
    (x) => x.screen === 'howto', 20000);
  await h.sleep(800);
  await shot(page, '02-howto.png');
  check('HOW TO opens overlay', s.screen === 'howto', s._title);
  s = await h.clickExpect(page, XY.howtoClose,
    (x) => x.screen === 'title');
  check('HOW TO close returns to title', s.screen === 'title',
    s._title);

  // LEVELS: locked level 12 refused on a fresh profile, BACK.
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  check('LEVELS opens level select (fresh profile, unlocked=1)',
    s.screen === 'levels' && num(s, 'unlocked') === 1, s._title);
  s = await h.clickOnce(page, levelXY(12),
    (x) => x.dbg === 'refuse-locked', 20000,
    (x) => x.screen === 'levels' && x.dbg !== 'refuse-locked');
  check('locked level 12 click refused, still on levels screen',
    s.dbg === 'refuse-locked' && s.screen === 'levels', s._title);
  s = await h.clickExpect(page, XY.levelsBack,
    (x) => x.screen === 'title');
  check('BACK returns to title', s.screen === 'title', s._title);

  // PLAY -> level 1.
  const L1 = DEFS[1];
  const prerollAd = observeAd(page, 30000,
    'pre-roll interstitial pauses then resumes');
  s = await h.clickExpect(page, XY.titlePlay,
    (x) => x.screen === 'play' && num(x, 'level') === 1 &&
      x.endless === '0', 30000);
  await prerollAd;
  check('GamePix gameStart() reported from Lua at first level',
    (await gpxFlag(page, '__gpx_started')) === 1,
    'flag=' + (await gpxFlag(page, '__gpx_started')));
  check('PLAY starts level 1 (perm=start, coins 0, budget from lua)',
    s.screen === 'play' && num(s, 'level') === 1 &&
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0 && num(s, 'budget') === L1.budget &&
    num(s, 'cols') === 3, s._title);
  await h.sleep(800);
  await shot(page, '03-play.png');

  // UNDO with empty history refused.
  s = await h.clickOnce(page, XY.undo,
    (x) => x.dbg === 'refuse-undo', 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 0 &&
      x.dbg !== 'refuse-undo');
  check('UNDO with empty history refused (refuse-undo, coins 0)',
    s.dbg === 'refuse-undo' && num(s, 'coins') === 0, s._title);

  // Empty bay refused: it stays empty.
  s = await h.clickOnce(page, emptyXY(L1.start, 3),
    (x) => x.dbg === 'refuse-empty', 20000,
    (x) => x.screen === 'play' && x.dbg !== 'refuse-empty');
  await shot(page, '04-refuse.png');
  check('empty bay click refused (refuse-empty, perm+coins same)',
    s.dbg === 'refuse-empty' &&
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0, s._title);

  // Far drum refused: only neighbours of the empty bay slide.
  const farDrum = L1.start.find((d) => d !== 0 &&
    !h.canSlide(L1.start, 3, d));
  s = await h.clickOnce(page, drumXY(L1.start, 3, farDrum),
    (x) => x.dbg === 'refuse-far', 20000,
    (x) => x.screen === 'play' && x.dbg !== 'refuse-far');
  check('far drum ' + farDrum + ' refused (refuse-far, coins 0)',
    s.dbg === 'refuse-far' &&
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0, s._title);

  // Manual mechanic: slide a neighbour drum into the empty bay;
  // coins = its weight. Mirror-check exact perm.
  const drum1 = L1.start.find((d) => d !== 0 &&
    h.canSlide(L1.start, 3, d));
  const after1 = h.slidePerm(L1.start, drum1);
  s = await h.clickOnce(page, drumXY(L1.start, 3, drum1),
    (x) => num(x, 'moves') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 0);
  check('slide drum ' + drum1 + ': perm matches JS mirror, ' +
    'coins=weight, last=drum',
    permOf(s).join(',') === after1.join(',') &&
    num(s, 'coins') === h.WEIGHT[drum1] &&
    num(s, 'last') === drum1, s._title);
  await shot(page, '11-thumb-source.png');

  // Same drum back: repeats=1, coins double, perm = start.
  s = await h.clickOnce(page, drumXY(after1, 3, drum1),
    (x) => num(x, 'moves') === 2, 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 1);
  check('slide same drum back: perm=start, coins=2x weight, ' +
    'repeats=1',
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 2 * h.WEIGHT[drum1] &&
    num(s, 'repeats') === 1, s._title);

  // UNDO twice returns to the start.
  s = await h.clickOnce(page, XY.undo,
    (x) => num(x, 'moves') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 2);
  s = await h.clickOnce(page, XY.undo,
    (x) => num(x, 'moves') === 0, 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 1);
  check('UNDO x2 returns to start perm, coins 0',
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0 && s.screen === 'play', s._title);

  // RESET after a slide restores the start.
  s = await h.clickOnce(page, drumXY(L1.start, 3, drum1),
    (x) => num(x, 'moves') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 0);
  check('slide registers again before RESET',
    num(s, 'moves') === 1, s._title);
  s = await h.clickOnce(page, XY.reset,
    (x) => num(x, 'moves') === 0 && x.dbg === 'reset', 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 1);
  check('RESET restores start perm, coins 0',
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0, s._title);

  // Keyboard core mechanic: slide, Z undoes, slide, R resets.
  s = await h.clickOnce(page, drumXY(L1.start, 3, drum1),
    (x) => num(x, 'moves') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 0);
  s = await h.tapKeyExpect(page, 'z',
    (x) => num(x, 'moves') === 0 && x.dbg === 'undo', 10000);
  check('Z key undoes the slide (perm=start, coins 0)',
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0, s._title);
  s = await h.clickOnce(page, drumXY(L1.start, 3, drum1),
    (x) => num(x, 'moves') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'moves') === 0);
  s = await h.tapKeyExpect(page, 'r',
    (x) => num(x, 'moves') === 0 && x.dbg === 'reset', 10000);
  check('R key resets to start perm, coins 0',
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0, s._title);

  // Pause via P: turn click refused while paused, RESUME resumes.
  s = await h.tapKeyExpect(page, 'p', (x) => x.paused === '1');
  check('P pauses in play', s.paused === '1', s._title);
  s = await h.clickOnce(page, drumXY(L1.start, 3, drum1),
    (x) => x.dbg === 'refuse-paused', 20000,
    (x) => x.paused === '1' && x.dbg !== 'refuse-paused');
  check('slide click while paused refused (refuse-paused, moves 0)',
    s.dbg === 'refuse-paused' && num(s, 'moves') === 0 &&
    s.paused === '1', s._title);
  s = await h.clickExpect(page, XY.pauseResume,
    (x) => x.paused === '0');
  check('RESUME button unpauses', s.paused === '0' &&
    s.screen === 'play', s._title);

  // Mute via M toggles and restores.
  const muteBefore = (await h.state(page)).muted;
  s = await h.tapKeyExpect(page, 'm',
    (x) => x.muted !== muteBefore, 10000);
  check('M key toggles mute', s.muted !== muteBefore,
    'muted ' + muteBefore + ' -> ' + s.muted);
  s = await h.tapKeyExpect(page, 'm',
    (x) => x.muted === muteBefore, 10000);
  check('M key toggles mute back', s.muted === muteBefore, s._title);

  // HUD pause button + RESUME.
  s = await h.clickOnce(page, XY.hudPause, (x) => x.paused === '1',
    20000, (x) => x.screen === 'play' && x.paused === '0');
  check('HUD pause button pauses', s.paused === '1', s._title);
  s = await h.clickExpect(page, XY.pauseResume,
    (x) => x.paused === '0');
  check('RESUME after HUD pause unpauses', s.paused === '0',
    s._title);

  // Autoplay wins L1 at exact bot score/coins, 3 stars, mission.
  s = await h.setBot(page, true);
  check('A toggles autoplay bot on', s.auto === '1', s._title);
  s = await h.waitState(page, (x) => isWin(x) || isLose(x),
    180000, true);
  check('autoplay wins L1 exact bot score/coins, stars=3, mission=1',
    isWin(s) && num(s, 'score') === L1.botScore &&
    num(s, 'coins') === L1.botCoins && num(s, 'stars') === 3 &&
    s.missionok === '1', s._title);
  await shot(page, '06-win.png');

  // NEXT LEVEL -> level 2 (interstitial); HUD MENU -> title.
  const nextAd = observeAd(page, 30000,
    'level-complete interstitial pauses then resumes');
  s = await h.clickExpect(page, XY.winNext,
    (x) => x.screen === 'play' && num(x, 'level') === 2, 30000);
  await nextAd;
  check('NEXT LEVEL starts level 2',
    s.screen === 'play' && num(s, 'level') === 2, s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('HUD MENU returns to title', s.screen === 'title', s._title);
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  check('LEVELS shows unlocked>=2 after L1 win',
    s.screen === 'levels' && num(s, 'unlocked') >= 2, s._title);
  s = await h.clickExpect(page, XY.levelsBack,
    (x) => x.screen === 'title');
  check('BACK from levels to title', s.screen === 'title', s._title);

  // U unlocks all; level 12 autoplay exact bot score/coins.
  const L12 = DEFS[12];
  s = await h.tapKeyExpect(page, 'u',
    (x) => num(x, 'unlocked') === 12);
  check('U on title unlocks all (unlocked=12)',
    num(s, 'unlocked') === 12 && s.screen === 'title', s._title);
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  s = await h.clickExpect(page, levelXY(12),
    (x) => x.screen === 'play' && num(x, 'level') === 12, 30000);
  check('level 12 entered from grid (perm=start, budget from lua)',
    s.screen === 'play' && num(s, 'level') === 12 &&
    permOf(s).join(',') === L12.start.join(',') &&
    num(s, 'budget') === L12.budget, s._title);
  s = await h.setBot(page, true);
  s = await h.waitState(page, (x) => isWin(x) || isLose(x),
    240000, true);
  check('autoplay wins L12 exact bot score/coins, stars=3, mission=1',
    isWin(s) && num(s, 'score') === L12.botScore &&
    num(s, 'coins') === L12.botCoins && num(s, 'stars') === 3 &&
    s.missionok === '1', s._title);
  await shot(page, '08-l12.png');
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.winMenu,
    (x) => x.screen === 'title');
  check('MENU via win panel returns to title',
    s.screen === 'title', s._title);

  // Lose path: slide one drum back and forth past budget.
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  s = await h.clickExpect(page, levelXY(1),
    (x) => x.screen === 'play' && num(x, 'level') === 1, 30000);
  s = await h.botOff(page);
  const plan1 = h.losePlan(L1.start, L1.cols, L1.budget);
  check('JS mirror finds a back-and-forth losing plan for L1',
    !!plan1 && plan1.coins > L1.budget, JSON.stringify(plan1));
  if (plan1) s = await h.playLosePlan(page, plan1);
  s = await h.waitState(page, (x) => isLose(x) || isWin(x),
    60000, true);
  await shot(page, '05-lose.png');
  check('losing plan reaches lose screen (coins > budget)',
    isLose(s) && num(s, 'coins') > L1.budget, s._title);
  s = await h.clickExpect(page, XY.losePrimary,
    (x) => x.screen === 'play' && num(x, 'moves') === 0, 30000);
  check('TRY AGAIN returns to play at start perm, coins 0',
    s.screen === 'play' && num(s, 'level') === 1 &&
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0, s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('HUD MENU from retry back to title', s.screen === 'title',
    s._title);

  // Endless wave 1: pause/mute, autoplay exact proof score/coins.
  const W1 = PROOF.endless[0];
  s = await h.clickExpect(page, XY.titleEndless,
    (x) => x.screen === 'play' && x.endless === '1' &&
      num(x, 'wave') === 1, 30000);
  check('ENDLESS starts wave 1 (fails=0, start/budget = proof)',
    s.screen === 'play' && s.endless === '1' &&
    num(s, 'wave') === 1 && num(s, 'fails') === 0 &&
    startOf(s).join(',') === W1.start.join(',') &&
    num(s, 'budget') === W1.budget, s._title);
  await h.sleep(800);
  await shot(page, '09-endless.png');
  s = await h.tapKeyExpect(page, 'p', (x) => x.paused === '1');
  check('P pauses in endless', s.paused === '1', s._title);
  s = await h.clickExpect(page, XY.pauseResume,
    (x) => x.paused === '0');
  check('RESUME unpauses in endless', s.paused === '0', s._title);
  const muteE = (await h.state(page)).muted;
  s = await h.tapKeyExpect(page, 'm', (x) => x.muted !== muteE,
    10000);
  check('M toggles mute in endless', s.muted !== muteE,
    'muted ' + muteE + ' -> ' + s.muted);
  s = await h.tapKeyExpect(page, 'm', (x) => x.muted === muteE,
    10000);
  check('M toggles mute back in endless', s.muted === muteE,
    s._title);
  s = await h.setBot(page, true);
  s = await h.waitState(page, (x) => isWin(x) || isLose(x),
    240000, true);
  check('autoplay wins endless wave 1 exact proof score/coins',
    isWin(s) && num(s, 'score') === W1.bot_score &&
    num(s, 'coins') === W1.bot_coins && s.missionok === '1',
    s._title + ' proof=' + W1.bot_score + '/' + W1.bot_coins);
  const waveAd = observeAd(page, 30000,
    'endless NEXT interstitial pauses then resumes');
  s = await h.clickExpect(page, XY.winNext,
    (x) => x.screen === 'play' && x.endless === '1' &&
      num(x, 'wave') === 2, 30000);
  await waveAd;
  check('NEXT starts endless wave 2',
    s.screen === 'play' && num(s, 'wave') === 2, s._title);
  s = await h.botOff(page);

  // Lose 3 waves with back-and-forth plans from live state.
  for (let fail = 1; fail <= 3; fail++) {
    s = await h.state(page);
    const plan = h.losePlan(startOf(s), num(s, 'cols'),
      num(s, 'budget'));
    check('endless losing plan ' + fail + ' from live state',
      !!plan && plan.coins > num(s, 'budget'),
      'wave=' + s.wave + ' start=' + s.start +
      ' budget=' + s.budget + ' plan=' + JSON.stringify(plan));
    if (plan) s = await h.playLosePlan(page, plan);
    s = await h.waitState(page,
      (x) => isLose(x) || isRunover(x) || isWin(x), 90000, true);
    if (fail < 3) {
      check('endless losing wave ' + fail +
        ' reaches lose (fails=' + fail + ')',
        isLose(s) && num(s, 'fails') === fail, s._title);
      s = await h.clickExpect(page, XY.losePrimary,
        (x) => x.screen === 'play' && x.endless === '1' &&
          num(x, 'moves') === 0, 30000);
      check('retry after endless fail ' + fail +
        ' restarts same wave fresh',
        s.screen === 'play' && s.endless === '1' &&
        num(s, 'moves') === 0 && num(s, 'fails') === fail,
        s._title);
      s = await h.botOff(page);
    } else {
      await shot(page, '10-runover.png');
      check('third endless fail reaches run-over (fails=3)',
        isRunover(s) && num(s, 'fails') === 3, s._title);
    }
  }
  s = await h.clickExpect(page, XY.runoverNewRun,
    (x) => x.screen === 'play' && x.endless === '1' &&
      num(x, 'wave') === 1, 30000);
  check('NEW RUN restarts endless (wave=1, fails=0)',
    s.screen === 'play' && num(s, 'wave') === 1 &&
    num(s, 'fails') === 0, s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('HUD MENU from new run back to title', s.screen === 'title',
    s._title);


  // Enter on title starts play.
  s = await h.tapKeyExpect(page, 'Enter',
    (x) => x.screen === 'play', 20000);
  check('Enter on title starts play', s.screen === 'play', s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('final HUD MENU back to title', s.screen === 'title',
    s._title);

  // Player sound toggle: invoke declared handlers both ways.
  {
    const ownMuted = (await h.state(page)).muted;
    await page.evaluate(() => {
      if (window.GamePix && window.GamePix.soundOff) {
        window.GamePix.soundOff();
      }
    });
    s = await h.waitState(page, (x) => x.pmuted === '1', 15000, true);
    check('soundOff handler mutes (pmuted=1, own mute unchanged)',
      s.pmuted === '1' && s.muted === ownMuted, s._title);
    await page.evaluate(() => {
      if (window.GamePix && window.GamePix.on) {
        window.GamePix.on.soundOn();
      }
    });
    s = await h.waitState(page, (x) => x.pmuted === '0', 15000, true);
    check('soundOn handler unmutes (pmuted=0, own mute unchanged)',
      s.pmuted === '0' && s.muted === ownMuted, s._title);
    check('no "soundOff function not declared" warning in logs',
      !logs.some((l) => /soundOff function not declared/i.test(l)),
      logs.filter((l) => /soundOff/i.test(l)).slice(0, 2)
        .join(' | '));
  }

  // Save/load across reload: force muted=1, IDBFS wait, reload.
  {
    if ((await h.state(page)).muted !== '1') {
      await h.tapKeyExpect(page, 'm', (x) => x.muted === '1', 30000);
    }
    const mutedSaved = (await h.state(page)).muted;
    const unlockedSaved = (await h.state(page)).unlocked;
    await h.sleep(5000);
    const idbKeys = await page.evaluate(async () => {
      try {
        const dbs = await indexedDB.databases();
        let out = dbs.map((d) => d.name + ':' + d.version).join(',');
        for (const d of dbs) {
          out += await new Promise((res) => {
            const rq = indexedDB.open(d.name);
            rq.onsuccess = () => {
              const db = rq.result;
              const stores = [...db.objectStoreNames];
              let str = ' stores=' + stores.join('/');
              let pending = stores.length;
              if (!pending) return res(str);
              for (const st of stores) {
                const kr = db.transaction(st, 'readonly')
                  .objectStore(st).getAllKeys();
                kr.onsuccess = () => {
                  str += ' ' + st + ' keys=' +
                    JSON.stringify(kr.result).slice(0, 400);
                  if (--pending === 0) res(str);
                };
                kr.onerror = () => { if (--pending === 0) res(str); };
              }
            };
            rq.onerror = () => res(' open-err');
          });
        }
        return out;
      } catch (e) { return 'err ' + e.message; }
    }).catch((e) => 'err ' + e.message);
    console.log('indexedDB before reload:', idbKeys);
    check('save file present in IndexedDB persistent mount ' +
      '(one-bay-empty)',
      /one-bay-empty/.test(idbKeys), idbKeys.slice(0, 300));
    // The SDK script must load again after reload for the
    // soundOff declaration check; restart the forwarder if it
    // died during the long run (run 1: ERR_PROXY_CONNECTION_FAILED
    // on reload, SDK never loaded, handlers undeclared).
    if (proxySrv) { try { proxySrv.close(); } catch (e) {} }
    await h.sleep(1000);
    proxySrv = await startProxyForwarder();
    console.log('proxy forwarder restarted before reload: ' +
      !!(proxySrv && proxySrv.listening));
    await page.reload({ waitUntil: 'load' });
    await h.sleep(2000);
    await page.evaluate(() => {
      if (location.protocol !== 'file:') return;
      const w = document.getElementById('running-from-file-warning');
      if (w) w.style.display = 'none';
      EngineLoader.load('canvas', 'OneBayEmpty');
    });
    await h.sleep(9000);
    s = await h.waitState(page, (x) => x.screen === 'title',
      60000, true);
    check('save/load: muted + unlocked persist across reload',
      s.screen === 'title' && s.muted === mutedSaved &&
      mutedSaved === '1' &&
      num(s, 'unlocked') >= parseInt(unlockedSaved || '1'),
      'screen=' + s.screen + ' muted ' + mutedSaved + ' -> ' +
      s.muted + ' unlocked ' + unlockedSaved + ' -> ' + s.unlocked);
    check('GamePix loaded() reported again after reload',
      (await gpxFlag(page, '__gpx_loaded_called')) === 1,
      'flag=' + (await gpxFlag(page, '__gpx_loaded_called')));
    let soundDeclared = false;
    for (let i = 0; i < 30 && !soundDeclared; i++) {
      soundDeclared = await page.evaluate(() => !!(window.GamePix &&
        typeof window.GamePix.soundOff === 'function' &&
        window.GamePix.on &&
        typeof window.GamePix.on.soundOn === 'function'))
        .catch(() => false);
      if (!soundDeclared) await h.sleep(1000);
    }
    check('soundOff/soundOn still declared after reload',
      soundDeclared, '');
  }

  const realErrors = errors.filter((e) =>
    !/favicon/i.test(e) &&
    !/gamepix/i.test(e) &&
    !/frame-ancestors|Framing .* violates/i.test(e) &&
    !/ERR_TIMED_OUT/.test(e) &&
    !/^CONSOLE: Failed to load resource/.test(e) &&
    !/imasdk|IMA/i.test(e) &&
    !/\[object Object\]|object%20Object/i.test(e) &&
    !/pubmatic|googlesyndication|doubleclick|googleads|adsense/i
      .test(e) &&
    !/Failed to fetch/.test(e) &&
    !/headerlift/i.test(e) &&
    !/loudecho|X-Frame-Options/i.test(e));
  check('no page/console errors (excluding favicon 404 + ' +
    'GamePix SDK noise)',
    realErrors.length === 0, realErrors.slice(0, 5).join(' | '));

  const passed = results.filter((r) => r.ok).length;
  console.log('\nVERIFY ' + passed + '/' + results.length + ' PASS');
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({
    passed, total: results.length, results, errors,
    logs: logs.slice(-40),
  }, null, 2));
  await browser.close();
  process.exit(passed === results.length ? 0 : 1);
})().catch(async (e) => {
  console.error('VERIFY CRASH', e);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({
    passed: results.filter((r) => r.ok).length,
    total: results.length, results,
    crash: String(e && e.stack || e),
  }, null, 2));
  process.exit(1);
});
