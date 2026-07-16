import Phaser from 'phaser';
import type { AbilityCfg, AbilityId } from '../config/types';
import type { AudioSystem } from '../systems/AudioSystem';

interface LevelUpData {
  choices: AbilityCfg[];
  levels: Map<AbilityId, number>;
  onChoose: (id: AbilityId) => void;
}

/** Vampire-Survivors-style pick-1-of-3 overlay. Game scene is paused. */
export class LevelUpScene extends Phaser.Scene {
  constructor() {
    super('LevelUp');
  }

  create(data: LevelUpData) {
    const W = this.scale.width;
    const H = this.scale.height;
    const audio = this.registry.get('audio') as AudioSystem;

    this.add.rectangle(W / 2, H / 2, W, H, 0x050208, 0.78);
    this.add
      .text(W / 2, 128, 'LEVEL UP', {
        fontFamily: 'Georgia, serif',
        fontSize: '52px',
        color: '#ffd84d',
        fontStyle: 'bold',
        stroke: '#3a2a05',
        strokeThickness: 8,
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 178, 'choose one gift of the night', { fontFamily: 'monospace', fontSize: '15px', color: '#9b8cc0' })
      .setOrigin(0.5);

    const cardW = 300;
    const cardH = 300;
    const gap = 40;
    const total = data.choices.length * cardW + (data.choices.length - 1) * gap;
    const x0 = W / 2 - total / 2 + cardW / 2;

    data.choices.forEach((ability, i) => {
      const x = x0 + i * (cardW + gap);
      const y = H / 2 + 60;
      const nextLevel = (data.levels.get(ability.id) ?? 0) + 1;

      const card = this.add.container(x, y + 30).setAlpha(0);
      const bg = this.add.rectangle(0, 0, cardW, cardH, 0x140b26, 0.97).setStrokeStyle(2, 0x5a3a90);
      const icon = this.add.text(0, -95, ability.icon, { fontSize: '54px' }).setOrigin(0.5);
      const name = this.add
        .text(0, -32, ability.name, { fontFamily: 'Georgia, serif', fontSize: '24px', color: '#e8ddff', fontStyle: 'bold', align: 'center', wordWrap: { width: cardW - 30 } })
        .setOrigin(0.5);
      const lvl = this.add
        .text(0, 4, `level ${nextLevel} / ${ability.maxLevel}`, { fontFamily: 'monospace', fontSize: '13px', color: '#ffd84d' })
        .setOrigin(0.5);
      const desc = this.add
        .text(0, 62, ability.describe(nextLevel), { fontFamily: 'monospace', fontSize: '15px', color: '#b8a8dd', align: 'center', wordWrap: { width: cardW - 40 }, lineSpacing: 6 })
        .setOrigin(0.5);
      const hint = this.add
        .text(0, 126, `[ ${i + 1} ]`, { fontFamily: 'monospace', fontSize: '13px', color: '#66588a' })
        .setOrigin(0.5);
      card.add([bg, icon, name, lvl, desc, hint]);

      this.tweens.add({ targets: card, alpha: 1, y, duration: 300, delay: i * 110, ease: 'Cubic.easeOut' });

      bg.setInteractive({ useHandCursor: true });
      const select = () => {
        audio.buy();
        this.tweens.add({ targets: card, scale: 1.06, duration: 90, yoyo: true });
        this.time.delayedCall(140, () => {
          this.scene.stop();
          data.onChoose(ability.id);
        });
      };
      bg.on('pointerover', () => bg.setStrokeStyle(3, 0xc077ff).setFillStyle(0x1d1136, 0.97));
      bg.on('pointerout', () => bg.setStrokeStyle(2, 0x5a3a90).setFillStyle(0x140b26, 0.97));
      bg.on('pointerdown', select);
      this.input.keyboard!.once(`keydown-${['ONE', 'TWO', 'THREE'][i]}`, select);
    });
  }
}
