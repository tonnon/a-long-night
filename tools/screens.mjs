// Screen coverage test: level-up overlay, shotgun/rifle fire, victory, game over.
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

// intermission banner shot (fix verification: banner + countdown)
await page.screenshot({ path: path.join(outDir, 's1-intermission.png') });

// trigger level-up overlay
await page.evaluate(() => window.__game.addXp(30));
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(outDir, 's2-levelup.png') });
await page.keyboard.press('2');
await page.waitForTimeout(600);

// shotgun blast visual
await page.evaluate(() => {
  const g = window.__game;
  g.player.stats.maxHp = 5000;
  g.player.hp = 5000;
  g.player.acquire('shotgun');
});
// wait until wave active so there's something around
for (let i = 0; i < 30; i++) {
  const phase = await page.evaluate(() => window.__game.phase);
  if (phase === 'active') break;
  const lvlOpen = await page.evaluate(() => window.__game.scene.isActive('LevelUp'));
  if (lvlOpen) await page.keyboard.press('1');
  await page.waitForTimeout(400);
}
await page.waitForTimeout(2200);
await page.mouse.move(mid[0] + 180, mid[1] - 60);
await page.mouse.down();
await page.waitForTimeout(90);
await page.screenshot({ path: path.join(outDir, 's3-shotgun.png') });
await page.mouse.up();

// rifle burst
await page.evaluate(() => window.__game.player.acquire('rifle'));
await page.mouse.down();
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(outDir, 's4-rifle.png') });
await page.mouse.up();

// victory screen
await page.evaluate(() => window.__game.victory());
await page.waitForTimeout(2200);
await page.screenshot({ path: path.join(outDir, 's5-victory.png') });

// game over screen (fresh run)
await page.evaluate(() => {
  const mgr = window.__game ? window.__game.game.scene : null;
});
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(4500);
await page.mouse.click(mid[0], mid[1] + canvas.height * 0.055);
await page.waitForTimeout(1500);
await page.evaluate(() => window.__game.gameOver());
await page.waitForTimeout(2000);
await page.screenshot({ path: path.join(outDir, 's6-gameover.png') });

console.log('console errors:', errors.length ? [...new Set(errors)].slice(0, 10) : 'none');
await browser.close();
