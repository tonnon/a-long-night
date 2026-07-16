import Phaser from 'phaser';
import type { RunStats } from '../config/types';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create(data: { stats: RunStats }) {
    const W = this.scale.width;
    const H = this.scale.height;
    const s = data.stats;

    this.add.rectangle(W / 2, H / 2, W, H, 0x05030a);
    const neb = this.add.image(W / 2, H / 2, 'nebula').setScale(1.4).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setTint(0xff3344);
    this.tweens.add({ targets: neb, angle: 360, duration: 80000, repeat: -1 });

    this.add
      .text(W / 2, 160, 'THE NIGHT TOOK YOU', {
        fontFamily: 'Georgia, serif',
        fontSize: '58px',
        color: '#c22a2a',
        fontStyle: 'bold',
        stroke: '#2a0505',
        strokeThickness: 8,
        shadow: { offsetX: 0, offsetY: 0, blur: 20, color: '#ff2222', fill: true },
      })
      .setOrigin(0.5);

    const mins = Math.floor(s.timeMs / 60000);
    const secs = Math.floor((s.timeMs % 60000) / 1000);
    this.add
      .text(
        W / 2,
        H / 2 + 10,
        [
          `SCORE            ${s.score}`,
          '',
          `wave reached     ${s.wave} / 15`,
          `level reached    ${s.level}`,
          `monsters slain   ${s.kills}`,
          `bosses slain     ${s.bossKills}`,
          `gold earned      $${s.moneyEarned}`,
          `survived         ${mins}m ${secs}s`,
        ].join('\n'),
        { fontFamily: 'monospace', fontSize: '19px', color: '#b8a8dd', align: 'left', lineSpacing: 8 }
      )
      .setOrigin(0.5);

    const retry = this.add
      .text(W / 2, H - 110, '↻  TRY AGAIN', { fontFamily: 'Georgia, serif', fontSize: '32px', color: '#e8ddff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    retry.on('pointerover', () => retry.setColor('#ffd84d'));
    retry.on('pointerout', () => retry.setColor('#e8ddff'));
    retry.on('pointerdown', () => this.scene.start('Game'));
    this.input.keyboard!.once('keydown-ENTER', () => this.scene.start('Game'));
  }
}
