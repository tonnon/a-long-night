import { chromium } from 'playwright-core';
import path from 'node:path';

const outDir = process.argv[2] ?? '.';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 740 } })).newPage();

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

// freeze animation ticking so screenshot and frame-read are perfectly in sync
await page.evaluate(() => {
  window.__game.boss.anims.pause();
});

for (let i = 0; i < 24; i++) {
  const info = await page.evaluate(() => {
    const b = window.__game.boss;
    return { texture: b.texture.key, frameName: b.frame.name, flipX: b.flipX };
  });
  await page.screenshot({ path: path.join(outDir, `sync-${i}-${info.texture}-f${info.frameName}${info.flipX ? '-flip' : ''}.png`) });
  console.log(`shot ${i}:`, JSON.stringify(info));
  await page.evaluate(() => window.__game.boss.anims.nextFrame());
}

await browser.close();
