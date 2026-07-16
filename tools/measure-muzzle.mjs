import { PNG } from 'pngjs';
import fs from 'node:fs';

function analyze(file) {
  const png = PNG.sync.read(fs.readFileSync(file));
  const { width, height, data } = png;
  const cx = width / 2;
  const cy = height / 2;
  let best = null;
  let bestDist = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      if (a < 200) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r < 55 && g < 55 && b < 65) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > bestDist) {
          bestDist = d;
          best = { x, y };
        }
      }
    }
  }
  if (!best) {
    console.log(file, '-> no dark pixel found');
    return;
  }
  const dx = best.x - cx;
  const dy = best.y - cy;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  console.log(
    file,
    '| size',
    `${width}x${height}`,
    '| center',
    `${cx},${cy}`,
    '| tip',
    `${best.x},${best.y}`,
    '| localVec',
    `${dx.toFixed(1)},${dy.toFixed(1)}`,
    '| dist',
    bestDist.toFixed(1),
    '| angleDeg',
    angleDeg.toFixed(1)
  );
}

analyze('sprites/survivor/handgun/idle/survivor-idle_handgun_0.png');
analyze('sprites/survivor/handgun/shoot/survivor-shoot_handgun_1.png');
analyze('sprites/survivor/rifle/idle/survivor-idle_rifle_0.png');
analyze('sprites/survivor/rifle/shoot/survivor-shoot_rifle_1.png');
analyze('sprites/survivor/shotgun/idle/survivor-idle_shotgun_0.png');
analyze('sprites/survivor/shotgun/shoot/survivor-shoot_shotgun_1.png');
analyze('sprites/survivor/knife/idle/survivor-idle_knife_0.png');
analyze('sprites/survivor/knife/meleeattack/survivor-meleeattack_knife_7.png');
