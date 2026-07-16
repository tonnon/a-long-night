// Visual confirmation: force a dense same-point horde spawn (worst case)
// and screenshot after physics settles, plus a real shotgun-range check.
import { chromium } from 'playwright-core';
import path from 'node:path';

const outDir = process.argv[2] ?? '.';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 740 } })).newPage();
page.on('pageerror', (e) => console.log('pageerror', e));

await page.goto('http://localhost:5199', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(4500);
const canvas = await page.locator('canvas').boundingBox();
const mid = [canvas.x + canvas.width / 2, canvas.y + canvas.height / 2];
await page.mouse.click(mid[0], mid[1] + canvas.height * 0.055);
await page.waitForTimeout(1500);

await page.evaluate(() => {
  const g = window.__game;
  g.player.stats.maxHp = 5000;
  g.player.hp = 5000;
  g.player.acquire('shotgun');
  // dense mixed-tier horde, all at the exact same point
  const tiers = [1, 1, 2, 2, 3, 3, 5, 5, 6];
  for (const t of tiers) {
    const m = g.monsters.get();
    if (m) m.spawn(t, g.player.x + 220, g.player.y, 1);
  }
});
await page.waitForTimeout(2500); // let collision physics settle
await page.screenshot({ path: path.join(outDir, 'horde-after-collision.png') });

// shotgun range check: fire at max portal spawn distance (640px) and confirm the pellet arrives
console.log('--- shotgun range check ---');
await page.evaluate(() => {
  const g = window.__game;
  for (const m of g.monsters.getMatching('active', true)) m.disableBody(true, true); // clear the horde
  g.player.switchTo('shotgun');
});
await page.mouse.move(mid[0] + 260, mid[1]); // aim east
await page.waitForTimeout(50);
const shotgunResult = await page.evaluate(() => {
  const g = window.__game;
  const target = g.monsters.get();
  target.spawn(1, g.player.x + 640, g.player.y, 1); // right at max portal spawn distance
  target.setAlpha(1); // skip emerge fade so it's hittable immediately
  target.lastContactAt = 0;
  const hpBefore = target.hp;
  return { hpBefore, targetX: target.x, playerX: g.player.x };
});
await page.mouse.down();
await page.waitForTimeout(250); // pellets (bulletSpeed 820) need ~640/820=780ms to arrive; sample partway + after
await page.mouse.up();
await page.waitForTimeout(700);
const after = await page.evaluate(() => {
  const g = window.__game;
  const m = g.monsters.getMatching('active', true)[0];
  return m ? { hp: m.hp, stillAlive: true } : { stillAlive: false, note: 'died or none active' };
});
console.log('shotgun-at-640px result:', JSON.stringify({ ...shotgunResult, after }));

await browser.close();
