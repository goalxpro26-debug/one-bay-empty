// One Bay Empty (Game 37) - full gameplay verification.
// Usage (from project root): node verify/verify.js
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const { XY, levelXY, drumXY, emptyXY, num, permOf, startOf,
        isWin, isLose, isRunover } = h;
const DEFS = h.parseLevels();
const PROOF = JSON.parse(fs.readFileSync(
  path.join(h.PROJ, 'tools', 'levels_proof.json'), 'utf8'));

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name +
    (detail ? '  [' + detail + ']' : ''));
}

(async () => {
  console.log('levels parsed:', Object.keys(DEFS).length,
    DEFS[1] ? 'L1 ' + JSON.stringify(DEFS[1]) : '(no L1)');
  const { browser, server, page, errors, logs } =
    await h.launch(8947);

  const titleShot = await h.shot(page, '01-title.png', true);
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

  // GD SDK presence 4/4.
  let sdk = null;
  const sdkT0 = Date.now();
  while (Date.now() - sdkT0 < 30000) {
    sdk = await page.evaluate(() => ({
      gdsdk: typeof window.gdsdk,
      gameId: window.GD_OPTIONS ? window.GD_OPTIONS.gameId : null,
      gdDefoldOnEvent: window.GD_DEFOLD
        ? typeof window.GD_DEFOLD.onEvent : null,
    }));
    if (sdk.gdsdk === 'object') break;
    await h.sleep(1000);
  }
  check('GD SDK present (window.gdsdk object)',
    sdk.gdsdk === 'object', JSON.stringify(sdk));
  check('GD_OPTIONS gameId is PLACEHOLDER',
    sdk.gameId === 'PLACEHOLDER', 'gameId=' + sdk.gameId);
  check('GD_DEFOLD.onEvent present',
    sdk.gdDefoldOnEvent === 'function', JSON.stringify(sdk));
  let sdkReady = logs.some((l) => /SDK_READY/i.test(l));
  if (!sdkReady) {
    const t0 = Date.now();
    while (!sdkReady && Date.now() - t0 < 20000) {
      await h.sleep(1000);
      sdkReady = logs.some((l) => /SDK_READY/i.test(l));
    }
  }
  check('SDK_READY in console logs', sdkReady,
    'logs=' + logs.filter((l) => /SDK|GD_/i.test(l))
      .slice(0, 3).join(' | '));

  // HOW TO opens + closes.
  s = await h.clickExpect(page, XY.titleHowto,
    (x) => x.screen === 'howto', 20000);
  await h.sleep(800);
  await h.shot(page, '02-howto.png');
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
  s = await h.clickExpect(page, XY.titlePlay,
    (x) => x.screen === 'play' && num(x, 'level') === 1 &&
      x.endless === '0', 30000);
  check('PLAY starts level 1 (perm=start, coins 0, budget from lua)',
    s.screen === 'play' && num(s, 'level') === 1 &&
    permOf(s).join(',') === L1.start.join(',') &&
    num(s, 'coins') === 0 && num(s, 'budget') === L1.budget &&
    num(s, 'cols') === 3, s._title);
  await h.sleep(800);
  await h.shot(page, '03-play.png');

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
  await h.shot(page, '04-refuse.png');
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
  await h.shot(page, '11-thumb-source.png');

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

  // Autoplay wins L1 at exact bot score/wear, 3 stars, mission.
  s = await h.setBot(page, true);
  check('A toggles autoplay bot on', s.auto === '1', s._title);
  s = await h.waitState(page, (x) => isWin(x) || isLose(x),
    180000, true);
  check('autoplay wins L1 exact bot score/coins, stars=3, mission=1',
    isWin(s) && num(s, 'score') === L1.botScore &&
    num(s, 'coins') === L1.botCoins && num(s, 'stars') === 3 &&
    s.missionok === '1', s._title);
  await h.shot(page, '06-win.png');

  // NEXT LEVEL -> level 2; HUD MENU -> title; unlocked>=2.
  s = await h.clickExpect(page, XY.winNext,
    (x) => x.screen === 'play' && num(x, 'level') === 2, 30000);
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

  // U unlocks all; level 12 autoplay exact bot score/wear.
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
  await h.shot(page, '08-l12.png');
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
  await h.shot(page, '05-lose.png');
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

  // Endless wave 1: pause/mute, autoplay exact proof score/wear.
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
  await h.shot(page, '09-endless.png');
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
  s = await h.clickExpect(page, XY.winNext,
    (x) => x.screen === 'play' && x.endless === '1' &&
      num(x, 'wave') === 2, 30000);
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
      await h.shot(page, '10-runover.png');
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

  const realErrors = errors.filter((e) =>
    !/favicon/i.test(e) &&
    !/gamedistribution|doubleclick|googlesyndication|pubmatic|improvedigital|headerlift/i
      .test(e));
  check('no page/console errors beyond favicon + GD ad noise',
    realErrors.length === 0, realErrors.slice(0, 5).join(' | '));

  const passed = results.filter((r) => r.ok).length;
  console.log('\nVERIFY ' + passed + '/' + results.length + ' PASS');
  fs.writeFileSync(path.join(h.OUT, 'results.json'), JSON.stringify({
    passed, total: results.length, results,
    errors, logs: logs.slice(-40),
  }, null, 2));
  await browser.close();
  if (server) server.close();
  process.exit(passed === results.length ? 0 : 1);
})().catch(async (e) => {
  console.error('VERIFY CRASH', e);
  fs.writeFileSync(path.join(h.OUT, 'results.json'), JSON.stringify({
    passed: results.filter((r) => r.ok).length,
    total: results.length, results,
    crash: String(e && e.stack || e),
  }, null, 2));
  process.exit(1);
});
