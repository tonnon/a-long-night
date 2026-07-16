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
  g.player.acquire('handgun');
  g.player.switchTo('handgun');
});

// zoom in on the camera for a clear close-up shot
await page.evaluate(() => {
  window.__game.cameras.main.setZoom(2.2);
});
await page.waitForTimeout(300);

// aim right and fire, screenshot mid-flight to see muzzle alignment
await page.mouse.move(mid[0] + 260, mid[1]);
await page.mouse.down();
await page.waitForTimeout(15);
await page.screenshot({ path: path.join(outDir, 'muzzle-east.png') });
await page.mouse.up();
await page.waitForTimeout(300);

// aim down-left and fire
await page.mouse.move(mid[0] - 200, mid[1] + 200);
await page.mouse.down();
await page.waitForTimeout(15);
await page.screenshot({ path: path.join(outDir, 'muzzle-southwest.png') });
await page.mouse.up();
await page.waitForTimeout(300);

// aim up and fire
await page.mouse.move(mid[0], mid[1] - 260);
await page.mouse.down();
await page.waitForTimeout(15);
await page.screenshot({ path: path.join(outDir, 'muzzle-north.png') });
await page.mouse.up();

// zoom back and show a lone monster with shadow
await page.evaluate(() => {
  const g = window.__game;
  g.cameras.main.setZoom(1.6);
  const m = g.monsters.get();
  if (m) m.spawn(6, g.player.x + 140, g.player.y + 40, 1); // tier6 brute, big shadow
});
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(outDir, 'shadow-closeup.png') });

await browser.close();
