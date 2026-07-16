// Drive the game in headless Edge: menu shot, click Play, gameplay shots.
import { chromium } from 'playwright-core';
import path from 'node:path';

const outDir = process.argv[2] ?? '.';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 740 } })).newPage();

const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://localhost:5199', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(4500); // boot + preload + menu
await page.screenshot({ path: path.join(outDir, '01-menu.png') });

// click Play (canvas center-ish where the button sits)
const canvas = page.locator('canvas');
const box = await canvas.boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;
await page.mouse.click(cx, cy + box.height * 0.055); // "PLAY" at H/2+40 of 720
await page.waitForTimeout(2500); // fade + intermission banner
await page.screenshot({ path: path.join(outDir, '02-intermission.png') });

// hold W to walk up-left a bit, aim around
await page.keyboard.down('w');
await page.mouse.move(cx + 200, cy - 120);
await page.waitForTimeout(1600);
await page.keyboard.up('w');
await page.waitForTimeout(5500); // wave should start (7s intermission)
await page.screenshot({ path: path.join(outDir, '03-wave1.png') });

// fight: hold mouse down toward enemies for a few seconds
await page.mouse.move(cx - 260, cy - 60);
await page.mouse.down();
await page.waitForTimeout(2600);
await page.mouse.up();
await page.screenshot({ path: path.join(outDir, '04-combat.png') });

console.log('console errors:', errors.length ? errors.slice(0, 12) : 'none');
await browser.close();
