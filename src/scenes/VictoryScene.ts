import Phaser from 'phaser';
import type { RunStats } from '../config/types';

export class VictoryScene extends Phaser.Scene {
  constructor() {
    super('Victory');
  }

  create(data: { stats: RunStats }) {
    const W = this.scale.width;
    const H = this.scale.height;
    const s = data.stats;

    this.add.rectangle(W / 2, H / 2, W, H, 0x05030a);
    const neb = this.add.image(W / 2, H / 2, 'nebula').setScale(1.5).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffcc66);
    this.tweens.add({ targets: neb, angle: -360, duration: 90000, repeat: -1 });

    this.add.particles(W / 2, -10, 'spark', {
      x: { min: -W / 2, max: W / 2 },
      speedY: { min: 30, max: 90 },
      scale: { start: 0.5, end: 0 },
      lifespan: 5000,
      frequency: 120,
      tint: [0xffd84d, 0xc077ff, 0xffffff],
    });

    this.add
      .text(W / 2, 130, 'DAWN BREAKS', {
        fontFamily: 'Georgia, serif',
        fontSize: '64px',
        color: '#ffd84d',
        fontStyle: 'bold',
        stroke: '#3a2a05',
        strokeThickness: 8,
        shadow: { offsetX: 0, offsetY: 0, blur: 24, color: '#ffaa22', fill: true },
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 190, 'you survived the long night — all 15 waves conquered', { fontFamily: 'monospace', fontSize: '16px', color: '#b8a8dd' })
      .setOrigin(0.5);

    const mins = Math.floor(s.timeMs / 60000);
    const secs = Math.floor((s.timeMs % 60000) / 1000);
    this.add
      .text(
        W / 2,
        H / 2 + 30,
        [
          `FINAL SCORE      ${s.score}`,
          '',
          `level reached    ${s.level}`,
          `monsters slain   ${s.kills}`,
          `bosses slain     ${s.bossKills}`,
          `gold earned      $${s.moneyEarned}`,
          `damage dealt     ${Math.round(s.damageDealt)}`,
          `night lasted     ${mins}m ${secs}s`,
        ].join('\n'),
        { fontFamily: 'monospace', fontSize: '19px', color: '#d8cce8', align: 'left', lineSpacing: 8 }
      )
      .setOrigin(0.5);

    const again = this.add
      .text(W / 2, H - 90, '↻  FACE ANOTHER NIGHT', { fontFamily: 'Georgia, serif', fontSize: '30px', color: '#e8ddff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    again.on('pointerover', () => again.setColor('#ffd84d'));
    again.on('pointerout', () => again.setColor('#e8ddff'));
    again.on('pointerdown', () => this.scene.start('Game'));
    this.input.keyboard!.once('keydown-ENTER', () => this.scene.start('Game'));
  }
}
