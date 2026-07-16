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
  g.player.stats.maxHp = 20000;
  g.player.hp = 20000;
  g.waveIndex = 3; // jump to wave 4, mixed tiers, matches the user's reported screenshot (wave 4)
});

// wait for wave 4 to actually start
for (let i = 0; i < 30; i++) {
  const phase = await page.evaluate(() => window.__game.phase);
  if (phase === 'active') break;
  await page.waitForTimeout(400);
}
await page.waitForTimeout(4000); // let a horde build up and start converging on the player, same as the report

await page.screenshot({ path: path.join(outDir, 'real-wave4-combat.png') });
const state = await page.evaluate(() => {
  const g = window.__game;
  const monsters = g.monsters.getMatching('active', true);
  // find the closest pair distance among all currently-alive monsters
  let minPair = Infinity;
  for (let i = 0; i < monsters.length; i++) {
    for (let j = i + 1; j < monsters.length; j++) {
      const d = Math.hypot(monsters[i].x - monsters[j].x, monsters[i].y - monsters[j].y);
      if (d < minPair) minPair = d;
    }
  }
  return { alive: monsters.length, minPairDist: minPair === Infinity ? null : Math.round(minPair) };
});
console.log('real wave-4 combat state:', JSON.stringify(state));

await browser.close();
