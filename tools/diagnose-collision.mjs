// Diagnoses why monsters still look stacked despite the collider:
// (1) confirms the physics collision RADIUS vs the actual RENDERED sprite
//     size (hypothesis: hitbox is much smaller than the art, so bodies can
//     be non-overlapping while sprites still visually overlap heavily).
// (2) tracks two forced-overlapping monsters over time to see how far the
//     collider + separation actually pushes them apart in practice.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 740 } })).newPage();
page.on('pageerror', (e) => console.log('pageerror', e));

await page.goto('http://localhost:5199', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(4500);
const canvas = await page.locator('canvas').boundingBox();
const mid = [canvas.x + canvas.width / 2, canvas.y + canvas.height / 2];
await page.mouse.click(mid[0], mid[1] + canvas.height * 0.055);
await page.waitForTimeout(1500);

// --- check 1: physics radius vs rendered sprite size, per tier
const sizeInfo = await page.evaluate(() => {
  const g = window.__game;
  const out = [];
  for (const tier of [1, 2, 3, 4, 5, 6]) {
    const m = g.monsters.get();
    if (!m) continue;
    m.spawn(tier, g.player.x + 2000, g.player.y, 1); // park it far away, harmless
    m.setScale(m.cfg.scale); // skip the emerge-in tween for this measurement
    out.push({
      tier,
      hitboxRadius: m.cfg.radius,
      renderedW: Math.round(m.displayWidth),
      renderedH: Math.round(m.displayHeight),
      bodyRadius: m.body.radius,
    });
    m.disableBody(true, true);
  }
  return out;
});
console.log('hitbox radius vs rendered sprite size:');
for (const s of sizeInfo) {
  console.log(
    `  tier${s.tier}: hitboxRadius=${s.hitboxRadius} bodyRadius=${s.bodyRadius.toFixed(1)} renderedSize=${s.renderedW}x${s.renderedH} (rendered half-width=${(s.renderedW / 2).toFixed(0)})`
  );
}


// --- check 2: two monsters forced to fully overlap, far from the player so
// their seek vectors are near-parallel (isolates collision-driven separation)
console.log('\ntracking 2 fully-overlapping tier1 monsters over 4s (player far away, near-parallel seek):');
const spawnResult = await page.evaluate(() => {
  const g = window.__game;
  const px = g.player.x,
    py = g.player.y;
  const spawnX = px + 3000,
    spawnY = py; // both monsters seek in nearly the same direction
  const m1 = g.monsters.get();
  if (m1) m1.spawn(1, spawnX, spawnY, 1); // must spawn (activates it) before the next get()
  const m2 = g.monsters.get();
  if (m2) m2.spawn(1, spawnX, spawnY, 1); // exact same point
  return {
    m1ok: !!m1,
    m2ok: !!m2,
    sameRef: m1 === m2,
    activeCountNow: g.monsters.getMatching('active', true).length,
    totalGroupSize: g.monsters.getLength(),
  };
});
console.log('spawn result:', JSON.stringify(spawnResult));
for (let i = 0; i < 20; i++) {
  const s = await page.evaluate(() => {
    const g = window.__game;
    const ms = g.monsters.getMatching('active', true);
    if (ms.length < 2) return null;
    const [a, b] = ms;
    return { d: Math.hypot(a.x - b.x, a.y - b.y), ax: Math.round(a.x), ay: Math.round(a.y), bx: Math.round(b.x), by: Math.round(b.y) };
  });
  console.log(`t=${(i * 0.2).toFixed(1)}s`, JSON.stringify(s));
  await page.waitForTimeout(200);
}

await browser.close();
