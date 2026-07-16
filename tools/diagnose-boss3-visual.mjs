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

for (let i = 0; i < 30; i++) {
  const phase = await page.evaluate(() => window.__game?.phase);
  if (phase === 'active') break;
  await page.waitForTimeout(400);
}
await page.waitForTimeout(3000);

// count ALL sprites in the scene using boss3 textures — reveals duplicates
const dupCheck = await page.evaluate(() => {
  const g = window.__game;
  const bossTextures = new Set(['boss3-idle', 'boss3-move', 'boss3-attack', 'boss3-attack2', 'boss3-hurt']);
  const found = [];
  g.children.list.forEach((obj) => {
    if (obj.texture && bossTextures.has(obj.texture.key)) {
      found.push({ texture: obj.texture.key, x: Math.round(obj.x), y: Math.round(obj.y), active: obj.active, visible: obj.visible, alpha: obj.alpha, flipX: obj.flipX, rotation: obj.rotation, scale: obj.scale, isBossRef: obj === g.boss });
    }
  });
  return { count: found.length, list: found, gBossExists: !!g.boss };
});
console.log('duplicate check:', JSON.stringify(dupCheck, null, 2));

// hold still and watch several animation frames over time near the boss
for (let i = 0; i < 8; i++) {
  await page.screenshot({ path: path.join(outDir, `diag-boss-${i}.png`) });
  await page.waitForTimeout(500);
}

console.log('console errors:', errors.length ? [...new Set(errors)] : 'none');
await browser.close();
