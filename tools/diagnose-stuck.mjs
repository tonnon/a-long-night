// Diagnoses "1 monster left but it's not approaching" reports.
// Kills monsters down to exactly one (mirrors natural play, no teleporting),
// then samples the survivor's state for a long window to see whether the
// last one: (a) never spawned, (b) spawned but has zero velocity, or
// (c) spawned far away and is genuinely (slowly) closing distance.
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
// pad HP so the bot's aggressive melee-only play doesn't die mid-test —
// this diagnostic is about monster/counter bookkeeping, not survival
await page.evaluate(() => {
  const g = window.__game;
  g.player.stats.maxHp = 5000;
  g.player.hp = 5000;
});

const state = () =>
  page.evaluate(() => {
    const g = window.__game;
    if (!g || !g.player || !g.monsters || !g.scene.isActive()) return null;
    return {
      phase: g.phase,
      spawnedCount: g.spawnedCount,
      aliveCount: g.aliveCount,
      remainingCount: g.remainingCount,
      quota: 8,
      px: g.player.x,
      py: g.player.y,
      monsters: g.monsters.getMatching('active', true).map((m) => ({
        x: m.x,
        y: m.y,
        vx: Math.round(m.body.velocity.x),
        vy: Math.round(m.body.velocity.y),
        hp: m.hp,
        dying: m.dying,
        anim: m.anims.currentAnim?.key,
      })),
    };
  });

// Fight naturally (knife, chase nearest) but the INSTANT remainingCount hits 1,
// stop all input immediately and freeze — this is the exact scenario reported
// (player stops engaging once told "1 monster left" and just watches).
console.log('--- fighting down to remainingCount<=1, then freezing input ---');
await page.mouse.down();
const t0 = Date.now();
let lastAlive = -1;
let reachedOne = false;
while (Date.now() - t0 < 90000) {
  const s = await state();
  if (!s) break;
  if (s.monsters.length !== lastAlive) {
    console.log(
      `t=${Math.round((Date.now() - t0) / 1000)}s phase=${s.phase} alive=${s.monsters.length} spawned=${s.spawnedCount} remaining=${s.remainingCount}`
    );
    lastAlive = s.monsters.length;
  }
  if (s.phase === 'active' && s.remainingCount === 1 && s.spawnedCount > 0) {
    reachedOne = true;
    break; // freeze input right here, matching the reported scenario exactly
  }
  if (s.phase !== 'active' && s.spawnedCount > 0) {
    console.log('wave cleared before reaching remainingCount===1 — could not reproduce the checkpoint, retrying not supported in this run');
    break;
  }
  if (s.monsters.length > 0) {
    let best = null,
      bd = 1e9;
    for (const m of s.monsters) {
      const d = (m.x - s.px) ** 2 + (m.y - s.py) ** 2;
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    const dx = best.x - s.px,
      dy = best.y - s.py;
    for (const [k, v] of Object.entries({ w: dy < -30, s: dy > 30, a: dx < -30, d: dx > 30 })) {
      if (v) await page.keyboard.down(k);
      else await page.keyboard.up(k);
    }
  }
  await page.waitForTimeout(120);
}
for (const k of ['w', 'a', 's', 'd']) await page.keyboard.up(k);
await page.mouse.up();
console.log('reached remainingCount<=1 checkpoint:', reachedOne);

console.log('\n--- now observing the last monster for 40s WITHOUT any input ---');
for (let i = 0; i < 20; i++) {
  const s = await state();
  if (!s) {
    console.log('game scene gone');
    break;
  }
  const dists = s.monsters.map((m) => Math.round(Math.hypot(m.x - s.px, m.y - s.py)));
  console.log(
    `t=${i * 2}s phase=${s.phase} alive=${s.aliveCount} remaining=${s.remainingCount} player=(${Math.round(s.px)},${Math.round(s.py)}) distToPlayer=${JSON.stringify(dists)} monsters=${JSON.stringify(s.monsters)}`
  );
  if (s.phase !== 'active') {
    console.log('WAVE CLEARED / PHASE CHANGED — not stuck.');
    break;
  }
  await page.waitForTimeout(2000);
}
await page.screenshot({ path: path.join(outDir, 'diagnose-final.png') });
console.log('console errors:', errors.length ? [...new Set(errors)].slice(0, 10) : 'none');
await browser.close();
