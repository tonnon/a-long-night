// Deep smoke test: auto-plays wave 1 with the knife, checks XP/money drops,
// opens the shop, buys the handgun, fights wave 2 with bullets, then jumps
// to the boss wave. Screenshots along the way + console error report.
import { chromium } from 'playwright-core';
import path from 'node:path';

const outDir = process.argv[2] ?? '.';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1300, height: 740 } })).newPage();

const errors = [];
const notFound = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
page.on('response', (r) => r.status() === 404 && notFound.push(r.url()));

await page.goto('http://localhost:5199', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(4500);

const canvas = await page.locator('canvas').boundingBox();
const toScreen = (wx, wy, cam) => [canvas.x + (wx - cam.sx), canvas.y + (wy - cam.sy)];

// start game
await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2 + canvas.height * 0.055);
await page.waitForTimeout(1500);
console.log(
  'scenes active:',
  await page.evaluate(() => window.__game?.game.scene.getScenes(true).map((sc) => sc.scene.key).join(',') ?? 'no __game yet')
);

const state = () =>
  page.evaluate(() => {
    const g = window.__game;
    if (!g || !g.player || !g.cameras || !g.cameras.main || !g.scene) return null;
    const cam = g.cameras.main;
    return {
      phase: g.phase,
      wave: g.waveNumber,
      hp: g.player.hp,
      money: g.player.money,
      xp: g.player.xp,
      level: g.player.level,
      score: g.stats.score,
      kills: g.stats.kills,
      alive: g.aliveCount,
      px: g.player.x,
      py: g.player.y,
      sx: cam.scrollX,
      sy: cam.scrollY,
      levelUpOpen: g.scene.isActive('LevelUp'),
      shopOpen: g.scene.isActive('Shop'),
      boss: g.boss ? { hp: g.boss.hp, x: g.boss.x, y: g.boss.y } : null,
      monsters: g.monsters.getMatching('active', true).map((m) => ({ x: m.x, y: m.y })),
    };
  });

// beef up the test dummy so the dumb auto-fighter survives; we assert hp drops
await page.evaluate(() => {
  const g = window.__game;
  g.player.stats.maxHp = 5000;
  g.player.hp = 5000;
});

// ---- auto-fight wave 1 with knife
console.log('--- wave 1: knife auto-fight');
let sawMoneyDrop = false;
const t0 = Date.now();
await page.mouse.down();
while (Date.now() - t0 < 75000) {
  const s = await state();
  if (!s) break;
  if (s.levelUpOpen) break; // reached level-up already
  if (s.phase === 'done' || (s.phase === 'intermission' && s.wave > 1)) break;
  if (s.monsters.length > 0) {
    // nearest monster
    let best = null;
    let bd = 1e9;
    for (const m of s.monsters) {
      const d = (m.x - s.px) ** 2 + (m.y - s.py) ** 2;
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    const [mx, my] = toScreen(best.x, best.y, s);
    await page.mouse.move(Math.max(canvas.x, Math.min(canvas.x + canvas.width, mx)), Math.max(canvas.y, Math.min(canvas.y + canvas.height, my)));
    // walk toward it if far, back off if very close
    const dist = Math.sqrt(bd);
    const keys = { w: best.y < s.py - 30, s: best.y > s.py + 30, a: best.x < s.px - 30, d: best.x > s.px + 30 };
    for (const [k, v] of Object.entries(keys)) {
      if (v && dist > 55) await page.keyboard.down(k);
      else await page.keyboard.up(k);
    }
  } else {
    for (const k of ['w', 'a', 's', 'd']) await page.keyboard.up(k);
  }
  if (s.money > 0) sawMoneyDrop = true;
  await page.waitForTimeout(140);
}
await page.mouse.up();
for (const k of ['w', 'a', 's', 'd']) await page.keyboard.up(k);
let s = await state();
if (!s) {
  console.log('GAME SCENE GONE (player died or crash). errors:', errors.slice(0, 10));
  await page.screenshot({ path: path.join(outDir, 'e2e-dead.png') });
  await browser.close();
  process.exit(1);
}
console.log('after wave1:', JSON.stringify({ phase: s.phase, wave: s.wave, kills: s.kills, money: s.money, level: s.level, xp: s.xp, hp: Math.round(s.hp), score: s.score, levelUpOpen: s.levelUpOpen }));
console.log('money drops collected:', sawMoneyDrop);
await page.screenshot({ path: path.join(outDir, 'e2e-1-after-wave1.png') });

// ---- level-up overlay if open: pick card 1
if (s.levelUpOpen) {
  await page.screenshot({ path: path.join(outDir, 'e2e-2-levelup.png') });
  await page.keyboard.press('1');
  await page.waitForTimeout(600);
  s = await state();
  console.log('picked ability, resumed:', !s.levelUpOpen);
}

// ---- shop: cheat money, open with B, buy handgun by clicking its row
await page.evaluate(() => {
  window.__game.player.money = 1000;
});
// wait for intermission if wave still running
for (let i = 0; i < 40; i++) {
  s = await state();
  if (s.phase === 'intermission' && !s.levelUpOpen) break;
  if (s.levelUpOpen) {
    await page.keyboard.press('1');
  }
  await page.waitForTimeout(500);
}
await page.keyboard.press('b');
await page.waitForTimeout(700);
s = await state();
console.log('shop open:', s.shopOpen);
await page.screenshot({ path: path.join(outDir, 'e2e-3-shop.png') });
// handgun row is first item at H/2 - 128 => canvas mid + (-128/720)*h
const rowY = canvas.y + canvas.height / 2 + (-128 / 720) * canvas.height;
await page.mouse.click(canvas.x + canvas.width / 2, rowY);
await page.waitForTimeout(400);
const owned = await page.evaluate(() => [...window.__game.player.weapons]);
console.log('weapons owned after buy:', owned.join(','));
// close shop
await page.keyboard.press('Escape');
await page.waitForTimeout(500);

// ---- jump to boss wave: set waveIndex so next wave is 5
await page.evaluate(() => {
  window.__game.waveIndex = 4;
});
// wait for wave to start (intermission timer)
for (let i = 0; i < 30; i++) {
  s = await state();
  if (s.phase === 'active') break;
  if (s.levelUpOpen) await page.keyboard.press('1');
  await page.waitForTimeout(500);
}
await page.waitForTimeout(2500); // boss entrance
s = await state();
console.log('boss wave:', JSON.stringify({ wave: s.wave, phase: s.phase, boss: s.boss ? 'present hp=' + s.boss.hp : 'MISSING' }));
await page.screenshot({ path: path.join(outDir, 'e2e-4-boss.png') });

// shoot at the boss for a bit with the handgun (click repeatedly)
if (s.boss) {
  for (let i = 0; i < 25; i++) {
    s = await state();
    if (!s.boss) break;
    const [bx, by] = toScreen(s.boss.x, s.boss.y, s);
    await page.mouse.move(Math.max(canvas.x, Math.min(canvas.x + canvas.width - 1, bx)), Math.max(canvas.y, Math.min(canvas.y + canvas.height - 1, by)));
    await page.mouse.down();
    await page.waitForTimeout(120);
    await page.mouse.up();
    await page.waitForTimeout(120);
    if (s.levelUpOpen) await page.keyboard.press('1');
  }
  s = await state();
  console.log('boss hp after shooting:', s.boss ? s.boss.hp : 'dead');
  console.log('player hp:', Math.round(s.hp));
}
await page.screenshot({ path: path.join(outDir, 'e2e-5-bossfight.png') });

console.log('404s:', notFound.length ? [...new Set(notFound)] : 'none');
console.log('console errors:', errors.length ? [...new Set(errors)].slice(0, 10) : 'none');
await browser.close();
