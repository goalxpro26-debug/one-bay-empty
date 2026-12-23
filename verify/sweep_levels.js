// One Bay Empty - full-gameplay sweep: autoplay bot must win
// ALL 12 levels with mission complete, 3 stars, exact bot score
// and coins from main/levels.lua. Fresh context, U unlocks all,
// each level opened from the grid, exited via win panel MENU.
// Usage: node verify/sweep_levels.js
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const { XY, levelXY, num, isWin, isLose } = h;
const DEFS = h.parseLevels();

(async () => {
  const { browser, server, page, errors, logs } =
    await h.launch(8948);
  let s = await h.waitState(page, (x) => x.screen === 'title',
    60000, true);
  console.log('title:', s._title);
  s = await h.tapKeyExpect(page, 'u',
    (x) => num(x, 'unlocked') === 12);
  console.log('unlocked:', s.unlocked);
  const rows = [];
  let passed = 0;
  for (let n = 1; n <= 12; n++) {
    const def = DEFS[n];
    s = await h.clickExpect(page, XY.titleLevels,
      (x) => x.screen === 'levels', 20000);
    s = await h.clickExpect(page, levelXY(n),
      (x) => x.screen === 'play' && num(x, 'level') === n, 30000);
    const startOk = h.permOf(s).join(',') === def.start.join(',');
    s = await h.setBot(page, true);
    s = await h.waitState(page, (x) => isWin(x) || isLose(x),
      240000, true);
    const ok = startOk && isWin(s) &&
      num(s, 'score') === def.botScore &&
      num(s, 'coins') === def.botCoins &&
      num(s, 'stars') === 3 && s.missionok === '1';
    if (ok) passed++;
    rows.push({ level: n, name: def.name, ok,
      score: num(s, 'score'), botScore: def.botScore,
      coins: num(s, 'coins'), botCoins: def.botCoins,
      stars: num(s, 'stars'), missionok: s.missionok,
      screen: s.screen });
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + n + ' ' +
      def.name + ' score=' + s.score + '/' + def.botScore +
      ' coins=' + s.coins + '/' + def.botCoins +
      ' stars=' + s.stars + ' missionok=' + s.missionok);
    s = await h.botOff(page);
    if (isWin(s)) {
      s = await h.clickExpect(page, XY.winMenu,
        (x) => x.screen === 'title', 20000);
    } else {
      s = await h.clickExpect(page, XY.loseMenu,
        (x) => x.screen === 'title', 20000);
    }
  }
  const realErrors = errors.filter((e) =>
    !/favicon/i.test(e) &&
    !/gamedistribution|doubleclick|googlesyndication|pubmatic|improvedigital|headerlift/i
      .test(e));
  console.log('errors=' + realErrors.length,
    realErrors.slice(0, 5).join(' | '));
  console.log('\nSWEEP ' + passed + '/12 PASS');
  fs.writeFileSync(path.join(h.OUT, 'sweep_results.json'),
    JSON.stringify({ passed, total: 12, rows,
      errors: realErrors, logs: logs.slice(-20) }, null, 2));
  await browser.close();
  if (server) server.close();
  process.exit(passed === 12 && realErrors.length === 0 ? 0 : 1);
})().catch((e) => {
  console.error('SWEEP CRASH', e);
  process.exit(1);
});
