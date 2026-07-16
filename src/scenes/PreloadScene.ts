import Phaser from 'phaser';
import { MONSTERS, BOSSES } from '../config/balance';
import type { AnimSpec } from '../config/types';

interface ManifestTexture {
  file: string;
  frameWidth: number;
  frameHeight: number;
  frames: number;
}

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    const { width, height } = this.scale;
    const barBg = this.add.rectangle(width / 2, height / 2, 460, 22, 0x1a0f2e).setStrokeStyle(2, 0x7a3aff);
    const bar = this.add.rectangle(width / 2 - 227, height / 2, 1, 16, 0x9b4dff).setOrigin(0, 0.5);
    this.add
      .text(width / 2, height / 2 - 46, 'A LONG NIGHT', { fontFamily: 'Georgia, serif', fontSize: '38px', color: '#c22a2a', fontStyle: 'bold' })
      .setOrigin(0.5);
    const pct = this.add
      .text(width / 2, height / 2 + 34, 'summoning...', { fontFamily: 'monospace', fontSize: '14px', color: '#8b7bb0' })
      .setOrigin(0.5);
    this.load.on('progress', (v: number) => {
      bar.width = 454 * v;
      pct.setText(`summoning... ${Math.round(v * 100)}%`);
    });
    barBg.setDepth(1);

    const manifest = this.cache.json.get('manifest') as { textures: Record<string, ManifestTexture> };
    for (const [key, t] of Object.entries(manifest.textures)) {
      this.load.spritesheet(key, t.file, { frameWidth: t.frameWidth, frameHeight: t.frameHeight });
    }
  }

  create() {
    const manifest = this.cache.json.get('manifest') as { textures: Record<string, ManifestTexture> };
    const frames = (key: string) => manifest.textures[key].frames;

    const mk = (animKey: string, tex: string, start: number, end: number, rate: number, repeat = -1) => {
      this.anims.create({
        key: animKey,
        frames: this.anims.generateFrameNumbers(tex, { start, end }),
        frameRate: rate,
        repeat,
      });
    };

    // ------- survivor: p-<weapon>-<state>
    for (const w of ['knife', 'handgun', 'rifle', 'shotgun']) {
      mk(`p-${w}-idle`, `survivor-${w}-idle`, 0, frames(`survivor-${w}-idle`) - 1, 16);
      mk(`p-${w}-move`, `survivor-${w}-move`, 0, frames(`survivor-${w}-move`) - 1, 20);
      if (w === 'knife') {
        mk('p-knife-melee', 'survivor-knife-melee', 0, frames('survivor-knife-melee') - 1, 42, 0);
      } else {
        mk(`p-${w}-shoot`, `survivor-${w}-shoot`, 0, frames(`survivor-${w}-shoot`) - 1, 30, 0);
        mk(`p-${w}-reload`, `survivor-${w}-reload`, 0, frames(`survivor-${w}-reload`) - 1, 15, 0);
      }
    }
    mk('feet-walk', 'feet-walk', 0, frames('feet-walk') - 1, 22);
    mk('feet-idle', 'feet-idle', 0, 0, 1);

    // ------- monsters & bosses from config anim specs
    const mkSpec = (animKey: string, spec: AnimSpec, repeat = -1) =>
      mk(animKey, spec.tex, spec.start, spec.end, spec.rate, repeat);

    for (const cfg of Object.values(MONSTERS)) {
      mkSpec(`m${cfg.tier}-idle`, cfg.anims.idle);
      mkSpec(`m${cfg.tier}-move`, cfg.anims.move);
      mkSpec(`m${cfg.tier}-attack`, cfg.anims.attack);
    }
    for (const cfg of Object.values(BOSSES)) {
      mkSpec(`boss${cfg.id}-idle`, cfg.anims.idle);
      mkSpec(`boss${cfg.id}-move`, cfg.anims.move);
      mkSpec(`boss${cfg.id}-attack`, cfg.anims.attack, 0);
      if (cfg.anims.attack2) mkSpec(`boss${cfg.id}-attack2`, cfg.anims.attack2, 0);
      if (cfg.anims.hurt) mkSpec(`boss${cfg.id}-hurt`, cfg.anims.hurt, 0);
    }
    // boss3 extra: extended cinematic death (collapse -> dissolve -> portal implosion)
    mk('boss3-death-anim', 'boss3-death', 0, frames('boss3-death') - 1, 9, 0);

    this.scene.start('Menu');
  }
}
