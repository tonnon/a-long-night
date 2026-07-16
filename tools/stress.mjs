// Late-game stress test: wave 13 horde with a maxed build, FPS sampling.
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

await page.evaluate(() => {
  const g = window.__game;
  g.player.stats.maxHp = 100000;
  g.player.hp = 100000;
  g.player.acquire('rifle');
  g.player.stats.pierce = 3;
  g.player.stats.extraProjectiles = 2;
  g.player.stats.damageMult = 1.45;
  g.player.stats.fireRateMult = 1.36;
  g.player.stats.dashLevel = 1;
  g.player.stats.pickupRadius = 200;
  g.waveIndex = 12; // next wave = 13
});

// wait for wave active
for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => ({ phase: window.__game.phase, lvl: window.__game.scene.isActive('LevelUp') }));
  if (s.lvl) await page.keyboard.press('1');
  if (s.phase === 'active') break;
  await page.waitForTimeout(400);
}

// fight for 25s: spin aim + hold fire + occasional dash, sample fps
await page.mouse.down();
const fps = [];
for (let i = 0; i < 50; i++) {
  const ang = i * 0.35;
  await page.mouse.move(mid[0] + Math.cos(ang) * 240, mid[1] + Math.sin(ang) * 200);
  if (i % 12 === 0) await page.keyboard.press(' ');
  if (i % 10 === 5) {
    const st = await page.evaluate(() => ({
      fps: Math.round(window.__game.game.loop.actualFps),
      alive: window.__game.aliveCount,
      lvl: window.__game.scene.isActive('LevelUp'),
    }));
    if (st.lvl) await page.keyboard.press('2');
    fps.push(st);
  }
  if (i === 25) await page.screenshot({ path: path.join(outDir, 'stress-horde.png') });
  await page.waitForTimeout(450);
}
await page.mouse.up();
console.log('fps/alive samples:', JSON.stringify(fps));
const s = await page.evaluate(() => ({
  kills: window.__game.stats.kills,
  hpLost: 100000 - Math.round(window.__game.player.hp),
  money: window.__game.player.money,
  phase: window.__game.phase,
  remaining: window.__game.remainingCount,
}));
console.log('end state:', JSON.stringify(s));
await page.screenshot({ path: path.join(outDir, 'stress-end.png') });
console.log('console errors:', errors.length ? [...new Set(errors)].slice(0, 10) : 'none');
await browser.close();
