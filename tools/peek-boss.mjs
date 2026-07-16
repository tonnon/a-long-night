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
await page.waitForTimeout(3000); // let the boss entrance finish
await page.screenshot({ path: path.join(outDir, 'peek-boss-1.png') });
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(outDir, 'peek-boss-2.png') });

const state = await page.evaluate(() => {
  const g = window.__game;
  const b = g?.boss;
  return b
    ? {
        texture: b.texture.key,
        anim: b.anims.currentAnim?.key,
        frame: b.anims.currentFrame?.index,
        frameName: b.frame?.name,
        scale: b.scale,
        alpha: b.alpha,
        visible: b.visible,
        w: b.width,
        h: b.height,
        displayW: b.displayWidth,
        displayH: b.displayHeight,
      }
    : { present: false };
});
console.log('boss state:', JSON.stringify(state, null, 2));
console.log('console errors:', errors.length ? [...new Set(errors)] : 'none');
await browser.close();
