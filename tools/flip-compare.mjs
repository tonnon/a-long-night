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

// move the boss to a nice centered spot, force a specific frame, THEN pause
// the whole scene so nothing (AI, patterns, physics) can run between shots —
// the only difference between the two screenshots is the flipX toggle
await page.evaluate(() => {
  const g = window.__game;
  const b = g.boss;
  b.setPosition(g.player.x + 300, g.player.y);
  b.anims.play('boss3-move', true);
  b.anims.setCurrentFrame(b.anims.currentAnim.frames[7]);
  b.setFlipX(false);
  g.scene.pause();
});
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(outDir, 'flip-false.png') });

await page.evaluate(() => window.__game.boss.setFlipX(true));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(outDir, 'flip-true.png') });

// also dump the raw frame's cut rect + source image size Phaser thinks it has
const meta = await page.evaluate(() => {
  const b = window.__game.boss;
  const f = b.frame;
  return {
    frameName: f.name,
    cutX: f.cutX, cutY: f.cutY, cutWidth: f.cutWidth, cutHeight: f.cutHeight,
    sourceW: f.source.width, sourceH: f.source.height,
    textureKey: b.texture.key,
  };
});
console.log('frame meta:', JSON.stringify(meta, null, 2));

await browser.close();
