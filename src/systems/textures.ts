import Phaser from 'phaser';
import { hash2d } from './rng';

/**
 * Generates every procedural texture the game needs (ground, decals,
 * portal vortex layers, orbs, bullets, glows, vignette) on a canvas.
 * Called once from BootScene.
 */
export function generateTextures(scene: Phaser.Scene): void {
  ground(scene);
  decals(scene);
  portal(scene);
  particlesAndOrbs(scene);
  vignette(scene);
  menuNebula(scene);
  shadow(scene);
}

function makeCanvas(scene: Phaser.Scene, key: string, w: number, h: number) {
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  return { tex, ctx };
}

// Dark night-soil ground tile, 512x512, seamless enough at low light.
function ground(scene: Phaser.Scene) {
  const S = 512;
  const { tex, ctx } = makeCanvas(scene, 'ground', S, S);
  ctx.fillStyle = '#17121f';
  ctx.fillRect(0, 0, S, S);

  // large soft blotches (wrapped so the tile is seamless)
  for (let i = 0; i < 90; i++) {
    const x = hash2d(i, 1) * S;
    const y = hash2d(i, 2) * S;
    const r = 20 + hash2d(i, 3) * 70;
    const tone = hash2d(i, 4);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    const col = tone < 0.5 ? '26, 20, 36' : '12, 9, 18';
    g.addColorStop(0, `rgba(${col}, ${0.22 + tone * 0.15})`);
    g.addColorStop(1, `rgba(${col}, 0)`);
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S], [S, S], [-S, -S], [S, -S], [-S, S]]) {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  }
  // fine speckle
  for (let i = 0; i < 2600; i++) {
    const x = hash2d(i, 10) * S;
    const y = hash2d(i, 11) * S;
    const v = hash2d(i, 12);
    ctx.fillStyle = v < 0.55 ? 'rgba(0,0,0,0.20)' : v < 0.85 ? 'rgba(80,66,110,0.10)' : 'rgba(120,100,160,0.08)';
    ctx.fillRect(x, y, 1 + v * 2, 1 + v * 2);
  }
  // faint cracks
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 22; i++) {
    let x = hash2d(i, 20) * S;
    let y = hash2d(i, 21) * S;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 3 + Math.floor(hash2d(i, 22) * 4);
    for (let s2 = 0; s2 < segs; s2++) {
      x += (hash2d(i, 30 + s2) - 0.5) * 60;
      y += (hash2d(i, 40 + s2) - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  tex.refresh();
}

// Small decoration decals scattered over the infinite ground.
function decals(scene: Phaser.Scene) {
  // dark grass tuft
  {
    const { tex, ctx } = makeCanvas(scene, 'decal-grass', 48, 32);
    for (let i = 0; i < 9; i++) {
      const bx = 8 + i * 4 + hash2d(i, 50) * 3;
      ctx.strokeStyle = `rgba(${40 + hash2d(i, 51) * 25}, ${52 + hash2d(i, 52) * 30}, ${46}, 0.85)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx, 30);
      ctx.quadraticCurveTo(bx + (hash2d(i, 53) - 0.5) * 10, 16, bx + (hash2d(i, 54) - 0.5) * 16, 4 + hash2d(i, 55) * 8);
      ctx.stroke();
    }
    tex.refresh();
  }
  // rock
  {
    const { tex, ctx } = makeCanvas(scene, 'decal-rock', 40, 30);
    ctx.fillStyle = '#241e30';
    ctx.beginPath();
    ctx.ellipse(20, 18, 14, 9, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#332a44';
    ctx.beginPath();
    ctx.ellipse(17, 15, 9, 5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
  // bones
  {
    const { tex, ctx } = makeCanvas(scene, 'decal-bones', 44, 26);
    ctx.strokeStyle = 'rgba(180,170,150,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(6, 18);
    ctx.lineTo(30, 10);
    ctx.moveTo(16, 22);
    ctx.lineTo(38, 16);
    ctx.stroke();
    ctx.fillStyle = 'rgba(180,170,150,0.55)';
    for (const [x, y] of [[6, 18], [30, 10], [16, 22], [38, 16]]) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    tex.refresh();
  }
  // dark puddle / stain
  {
    const { tex, ctx } = makeCanvas(scene, 'decal-stain', 64, 44);
    const g = ctx.createRadialGradient(32, 22, 2, 32, 22, 28);
    g.addColorStop(0, 'rgba(8,5,14,0.5)');
    g.addColorStop(1, 'rgba(8,5,14,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 44);
    tex.refresh();
  }
}

// Portal vortex: black core + two spiral-arm layers + outer ring glow.
function portal(scene: Phaser.Scene) {
  const S = 256;
  const C = S / 2;

  // black hole core with purple rim
  {
    const { tex, ctx } = makeCanvas(scene, 'portal-core', S, S);
    const g = ctx.createRadialGradient(C, C, 8, C, C, C - 10);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(5,2,12,1)');
    g.addColorStop(0.8, 'rgba(30,8,55,0.9)');
    g.addColorStop(0.94, 'rgba(120,40,200,0.55)');
    g.addColorStop(1, 'rgba(160,70,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(C, C, C - 4, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }

  // spiral arms (drawn twice with different params for two layers)
  const spiral = (key: string, arms: number, alpha: number, width: number) => {
    const { tex, ctx } = makeCanvas(scene, key, S, S);
    ctx.lineCap = 'round';
    for (let a = 0; a < arms; a++) {
      const baseAngle = (a / arms) * Math.PI * 2;
      for (let t = 0; t < 1; t += 0.02) {
        const angle = baseAngle + t * 3.6;
        const r = 14 + t * (C - 26);
        const x = C + Math.cos(angle) * r;
        const y = C + Math.sin(angle) * r;
        const fade = Math.sin(t * Math.PI);
        ctx.fillStyle = `rgba(${150 + fade * 60}, ${50 + fade * 40}, 255, ${alpha * fade})`;
        ctx.beginPath();
        ctx.arc(x, y, width * (0.5 + fade * 0.8), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    tex.refresh();
  };
  spiral('portal-swirl1', 3, 0.55, 7);
  spiral('portal-swirl2', 4, 0.4, 4.5);

  // soft outer glow ring
  {
    const { tex, ctx } = makeCanvas(scene, 'portal-glow', S, S);
    const g = ctx.createRadialGradient(C, C, C * 0.55, C, C, C);
    g.addColorStop(0, 'rgba(140,50,255,0)');
    g.addColorStop(0.75, 'rgba(140,50,255,0.35)');
    g.addColorStop(1, 'rgba(90,20,180,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    tex.refresh();
  }
}

function particlesAndOrbs(scene: Phaser.Scene) {
  // generic soft round particle (tintable white)
  {
    const { tex, ctx } = makeCanvas(scene, 'spark', 32, 32);
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    tex.refresh();
  }
  // hard round dot
  {
    const { tex, ctx } = makeCanvas(scene, 'dot', 16, 16);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8, 8, 6, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
  // bullet tracer (elongated, points +x)
  {
    const { tex, ctx } = makeCanvas(scene, 'bullet', 26, 8);
    const g = ctx.createLinearGradient(0, 0, 26, 0);
    g.addColorStop(0, 'rgba(255,210,130,0)');
    g.addColorStop(0.6, 'rgba(255,220,150,0.85)');
    g.addColorStop(1, 'rgba(255,255,230,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(13, 4, 12, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
  // enemy orb projectile
  {
    const { tex, ctx } = makeCanvas(scene, 'enemy-orb', 24, 24);
    const g = ctx.createRadialGradient(12, 12, 1, 12, 12, 11);
    g.addColorStop(0, 'rgba(255,240,255,1)');
    g.addColorStop(0.35, 'rgba(200,80,255,0.95)');
    g.addColorStop(0.8, 'rgba(110,20,190,0.7)');
    g.addColorStop(1, 'rgba(80,0,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 24, 24);
    tex.refresh();
  }
  // XP orb (cyan-green gem)
  {
    const { tex, ctx } = makeCanvas(scene, 'xp-orb', 18, 18);
    const g = ctx.createRadialGradient(9, 9, 1, 9, 9, 8);
    g.addColorStop(0, 'rgba(220,255,240,1)');
    g.addColorStop(0.45, 'rgba(80,255,170,0.95)');
    g.addColorStop(1, 'rgba(10,120,80,0.15)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(9, 9, 8, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
  // money (gold coin)
  {
    const { tex, ctx } = makeCanvas(scene, 'coin', 18, 18);
    ctx.fillStyle = '#c9971c';
    ctx.beginPath();
    ctx.arc(9, 9, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath();
    ctx.arc(9, 9, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9971c';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('$', 6, 12.5);
    tex.refresh();
  }
  // medkit icon
  {
    const { tex, ctx } = makeCanvas(scene, 'medkit', 28, 28);
    ctx.fillStyle = '#e8e4ee';
    ctx.fillRect(3, 6, 22, 17);
    ctx.fillStyle = '#d43a3a';
    ctx.fillRect(11, 9, 6, 11);
    ctx.fillRect(8.5, 11.5, 11, 6);
    tex.refresh();
  }
  // telegraph ring for boss AoE (white, tinted at runtime)
  {
    const S = 160;
    const { tex, ctx } = makeCanvas(scene, 'telegraph', S, S);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
    ctx.stroke();
    const g = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2 - 4);
    g.addColorStop(0, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(255,255,255,0.25)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
  }
}

// Screen-space darkness with a clear pool around the center (the player).
function vignette(scene: Phaser.Scene) {
  const W = 1280;
  const H = 720;
  const { tex, ctx } = makeCanvas(scene, 'vignette', W, H);
  const g = ctx.createRadialGradient(W / 2, H / 2, 130, W / 2, H / 2, 620);
  g.addColorStop(0, 'rgba(4,2,10,0)');
  g.addColorStop(0.55, 'rgba(4,2,10,0.28)');
  g.addColorStop(1, 'rgba(4,2,10,0.78)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  tex.refresh();
}

// Purple energy nebula for the menu, echoing the cover art.
function menuNebula(scene: Phaser.Scene) {
  const S = 512;
  const C = S / 2;
  const { tex, ctx } = makeCanvas(scene, 'nebula', S, S);
  for (let i = 0; i < 260; i++) {
    const ang = hash2d(i, 70) * Math.PI * 2;
    const dist = Math.pow(hash2d(i, 71), 0.6) * C * 0.95;
    const x = C + Math.cos(ang + dist * 0.012) * dist;
    const y = C + Math.sin(ang + dist * 0.012) * dist;
    const r = 6 + hash2d(i, 72) * 30 * (dist / C);
    const bright = 1 - dist / C;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${140 + bright * 100}, ${40 + bright * 120}, 255, ${0.10 + bright * 0.22})`);
    g.addColorStop(1, 'rgba(80,10,160,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // bright core
  const g = ctx.createRadialGradient(C, C, 2, C, C, 90);
  g.addColorStop(0, 'rgba(255,250,255,0.95)');
  g.addColorStop(0.35, 'rgba(210,140,255,0.55)');
  g.addColorStop(1, 'rgba(120,30,220,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  tex.refresh();
}

// Soft squashed drop-shadow blob used under every world actor (player,
// monsters, bosses) to sell a top-down sense of ground depth.
function shadow(scene: Phaser.Scene) {
  const W = 128;
  const H = 64;
  const { tex, ctx } = makeCanvas(scene, 'shadow', W, H);
  const g = ctx.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W / 2 - 4);
  g.addColorStop(0, 'rgba(0,0,0,0.5)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(W / 2, H / 2, W / 2 - 4, H / 2 - 4, 0, 0, Math.PI * 2);
  ctx.fill();
  tex.refresh();
}
