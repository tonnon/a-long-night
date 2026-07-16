// Verifies: (1) muzzle position tracks the gun as the sprite rotates,
// (2) bullets travel their full configured range without vanishing early,
// (3) monsters no longer stack on top of each other or the boss,
// (4) shadows render under player/monsters/boss.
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
  g.player.stats.maxHp = 5000;
  g.player.hp = 5000;
  g.player.acquire('handgun');
  g.player.acquire('rifle');
  g.player.money = 0;
});

// --- test 1+2: fire handgun in 8 directions, verify muzzle offset from
// player center matches the configured value, and bullets survive at least
// N frames while traveling (no early despawn near spawn point)
console.log('--- muzzle + range check (handgun) ---');
const muzzleSamples = [];
for (let i = 0; i < 8; i++) {
  const ang = (i / 8) * Math.PI * 2;
  await page.mouse.move(mid[0] + Math.cos(ang) * 220, mid[1] + Math.sin(ang) * 180);
  await page.mouse.down();
  await page.waitForTimeout(30); // let the game loop process the click and spawn the bullet
  const sample = await page.evaluate(() => {
    const g = window.__game;
    const p = g.player;
    // multiple bullets can be in flight at once (long range); the one we
    // just fired is whichever is CLOSEST to the player right now
    const bullets = g.bullets.getMatching('active', true);
    if (!bullets.length) return null;
    let best = null,
      bd = Infinity;
    for (const b of bullets) {
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return { px: p.x, py: p.y, bx: best.x, by: best.y, dist: bd };
  });
  muzzleSamples.push(sample);
  await page.mouse.up();
  await page.waitForTimeout(350); // let handgun cycle (semi-auto) before next shot
}
console.log('muzzle samples:', JSON.stringify(muzzleSamples));
const dists = muzzleSamples.filter(Boolean).map((s) => s.dist);
const avgDist = dists.reduce((a, b) => a + b, 0) / dists.length;
const maxDeviation = Math.max(...dists.map((d) => Math.abs(d - avgDist)));
console.log(`avg muzzle dist=${avgDist.toFixed(1)}px, max deviation=${maxDeviation.toFixed(1)}px (should be small & consistent across angles)`);

// --- test 3: track a single bullet's lifetime — does it keep existing/moving
// for a substantial time, or vanish almost immediately (the old bug)?
console.log('\n--- bullet lifetime check (handgun) ---');
await page.mouse.move(mid[0] + 300, mid[1]);
await page.mouse.down();
const positions = [];
for (let i = 0; i < 12; i++) {
  const p = await page.evaluate(() => {
    const g = window.__game;
    const b = g.bullets.getMatching('active', true)[0];
    return b ? { x: Math.round(b.x), y: Math.round(b.y), alpha: b.alpha } : null;
  });
  positions.push(p);
  await page.waitForTimeout(60);
}
await page.mouse.up();
console.log('bullet trajectory over ~720ms:', JSON.stringify(positions));
const aliveFrames = positions.filter(Boolean).length;
console.log(`bullet stayed alive for ${aliveFrames}/12 sampled frames (old bug: bullet vanished almost immediately)`);

// --- test 4: force many monsters to spawn at the SAME point, check they push apart
console.log('\n--- monster collision (no stacking) ---');
await page.evaluate(() => {
  const g = window.__game;
  for (let i = 0; i < 8; i++) {
    const m = g.monsters.get();
    if (m) m.spawn(1, g.player.x + 200, g.player.y, 1);
  }
});
await page.waitForTimeout(2000); // let physics separate them
const positions2 = await page.evaluate(() => window.__game.monsters.getMatching('active', true).map((m) => ({ x: Math.round(m.x), y: Math.round(m.y) })));
console.log('monster positions after forced overlap spawn + 2s of physics:', JSON.stringify(positions2));
let minPairDist = Infinity;
for (let i = 0; i < positions2.length; i++) {
  for (let j = i + 1; j < positions2.length; j++) {
    const d = Math.hypot(positions2[i].x - positions2[j].x, positions2[i].y - positions2[j].y);
    if (d < minPairDist) minPairDist = d;
  }
}
console.log(`closest pair distance: ${minPairDist.toFixed(1)}px (should be >0 and reasonably separated, not ~0 stacked)`);
await page.screenshot({ path: path.join(outDir, 'improve-1-monster-collision.png') });

// --- test 5: shadows present
const shadowCheck = await page.evaluate(() => {
  const g = window.__game;
  const m = g.monsters.getMatching('active', true)[0];
  return {
    playerShadowVisible: g.player['shadow']?.visible ?? 'no-access',
    monsterShadowVisible: m ? m.shadow.visible : null,
  };
});
console.log('\nshadow presence:', JSON.stringify(shadowCheck));

await page.screenshot({ path: path.join(outDir, 'improve-2-overview.png') });
console.log('\nconsole errors:', errors.length ? [...new Set(errors)].slice(0, 15) : 'none');
await browser.close();
