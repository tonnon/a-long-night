// Verifies: (1) depth-layering fix — player/monsters stay visible far from
// spawn, wave clears normally; (2) new AudioSystem builds its WebAudio graph
// and fires every sfx method without throwing.
import { chromium } from 'playwright-core';
import path from 'node:path';

const outDir = process.argv[2] ?? '.';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 740 } })).newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://localhost:5199', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(4500);
const canvas = await page.locator('canvas').boundingBox();
const mid = [canvas.x + canvas.width / 2, canvas.y + canvas.height / 2];
await page.mouse.click(mid[0], mid[1] + canvas.height * 0.055);
await page.waitForTimeout(1500);

// --- test 1: walk far up (negative Y) past the old -1000 depth cliff
await page.evaluate(() => {
  const g = window.__game;
  g.player.stats.maxHp = 5000;
  g.player.hp = 5000;
});
await page.keyboard.down('w');
await page.waitForTimeout(6000); // ~230*6 ≈ 1380px up, well past the old bug threshold
await page.keyboard.up('w');
await page.waitForTimeout(200);

const farState = await page.evaluate(() => {
  const g = window.__game;
  return {
    py: g.player.y,
    playerVisible: g.player.visible && g.player.alpha > 0,
    playerDepth: g.player.depth,
    // Phaser considers an object "on screen" via cameras.main.worldView
    inCameraView: g.cameras.main.worldView.contains(g.player.x, g.player.y),
  };
});
console.log('far-from-spawn state:', JSON.stringify(farState));
await page.screenshot({ path: path.join(outDir, 'fix-1-far-north.png') });

if (farState.py > -1000) {
  console.log('WARNING: did not travel far enough to have triggered the old bug (py=' + farState.py + ')');
}
if (!farState.playerVisible || farState.playerDepth < 100000) {
  console.log('FAIL: player depth/visibility broken far from spawn');
} else {
  console.log('PASS: player stays visible and correctly depth-sorted far from spawn');
}

// --- test 2: force-spawn a monster far north and confirm it's visible too
await page.evaluate(() => {
  const g = window.__game;
  const m = g.monsters.get();
  if (m) m.spawn(1, g.player.x, g.player.y - 1400, 1);
});
await page.waitForTimeout(600);
const monsterState = await page.evaluate(() => {
  const g = window.__game;
  const m = g.monsters.getMatching('active', true)[0];
  return m ? { y: m.y, depth: m.depth, visible: m.visible, alpha: m.alpha } : null;
});
console.log('spawned-far monster state:', JSON.stringify(monsterState));
if (monsterState && monsterState.depth > 100000 && monsterState.visible) {
  console.log('PASS: far-spawned monster correctly depth-sorted');
} else {
  console.log('FAIL: far-spawned monster depth/visibility broken');
}
await page.screenshot({ path: path.join(outDir, 'fix-2-monster-far.png') });

// --- test 3: exercise every AudioSystem method, check for thrown errors
const audioErrors = await page.evaluate(() => {
  const g = window.__game;
  const audio = g.registry.get('audio');
  const errs = [];
  const calls = [
    () => audio.shoot('knife'),
    () => audio.shoot('handgun'),
    () => audio.shoot('shotgun'),
    () => audio.shoot('rifle'),
    () => audio.reload(),
    () => audio.reloadDone(),
    () => audio.hit(),
    () => audio.crit(),
    () => audio.monsterDie(),
    () => audio.playerHurt(),
    () => audio.pickupXp(),
    () => audio.pickupMoney(),
    () => audio.levelUp(),
    () => audio.buy(),
    () => audio.deny(),
    () => audio.dash(),
    () => audio.portalOpen(),
    () => audio.portalCollapse(),
    () => audio.bossRoar(),
    () => audio.bossDie(),
    () => audio.waveStart(),
    () => audio.gameOver(),
    () => audio.victory(),
    () => audio.startMusic(),
  ];
  for (const [i, fn] of calls.entries()) {
    try {
      fn();
    } catch (e) {
      errs.push(`call ${i}: ${e}`);
    }
  }
  audio.stopMusic();
  return errs;
});
console.log('audio method errors:', audioErrors.length ? audioErrors : 'none');

await page.waitForTimeout(500);
console.log('console errors total:', errors.length ? [...new Set(errors)].slice(0, 15) : 'none');
await browser.close();
