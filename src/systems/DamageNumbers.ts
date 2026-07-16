import Phaser from 'phaser';
import { DEPTH } from '../config/balance';

/** Floating damage/heal/money numbers with a small pool. */
export class DamageNumbers {
  private pool: Phaser.GameObjects.Text[] = [];

  constructor(private scene: Phaser.Scene) {}

  show(x: number, y: number, text: string, color = '#ffe27a', size = 15) {
    let t = this.pool.pop();
    if (!t) {
      t = this.scene.add.text(0, 0, '', {
        fontFamily: 'monospace',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      });
    }
    t.setText(text)
      .setFontSize(size)
      .setColor(color)
      .setPosition(x + Phaser.Math.Between(-8, 8), y - 10)
      .setAlpha(1)
      .setActive(true)
      .setVisible(true)
      .setDepth(DEPTH.damageNumbers)
      .setScale(1);
    this.scene.tweens.add({
      targets: t,
      y: y - 46,
      alpha: 0,
      scale: 0.85,
      duration: 700,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        t!.setVisible(false).setActive(false);
        this.pool.push(t!);
      },
    });
  }

  damage(x: number, y: number, amount: number, crit: boolean) {
    if (crit) this.show(x, y, `${Math.round(amount)}!`, '#ff5b4d', 20);
    else this.show(x, y, `${Math.round(amount)}`, '#ffe27a', 15);
  }
}
