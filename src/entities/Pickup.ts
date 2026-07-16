import Phaser from 'phaser';
import { DEPTH } from '../config/balance';

export type PickupKind = 'xp' | 'money';

/**
 * XP orbs & coins dropped by monsters. Idle until the player comes within
 * magnet radius, then accelerate toward them and are consumed on contact.
 */
export class Pickup extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  kind: PickupKind = 'xp';
  value = 0;
  private attracted = false;
  private bobT = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'xp-orb');
    scene.add.existing(this);
    scene.physics.add.existing(this);
  }

  spawn(kind: PickupKind, x: number, y: number, value: number) {
    this.kind = kind;
    this.value = value;
    this.attracted = false;
    this.bobT = Math.random() * 10;
    this.enableBody(true, x, y, true, true);
    this.setTexture(kind === 'xp' ? 'xp-orb' : 'coin');
    this.setActive(true).setVisible(true).setAlpha(1);
    this.setScale(kind === 'xp' ? Math.min(1.5, 0.8 + value * 0.04) : 1);
    this.setDepth(DEPTH.pickup);
    // scatter a bit on drop
    const ang = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 90;
    this.setVelocity(Math.cos(ang) * sp, Math.sin(ang) * sp);
    this.body.setDrag(240, 240);
  }

  updatePickup(delta: number, px: number, py: number, magnetRadius: number): boolean {
    if (!this.active) return false;
    this.bobT += delta / 1000;
    const dx = px - this.x;
    const dy = py - this.y;
    const d2 = dx * dx + dy * dy;
    const radius = this.kind === 'money' ? magnetRadius * 1.3 : magnetRadius;
    if (!this.attracted && d2 < radius * radius) this.attracted = true;
    if (this.attracted) {
      const d = Math.max(12, Math.sqrt(d2));
      const speed = 420 + (radius - Math.min(radius, d)) * 2;
      this.setVelocity((dx / d) * speed, (dy / d) * speed);
      if (d2 < 28 * 28) return true; // consumed
    } else {
      this.setAlpha(0.85 + Math.sin(this.bobT * 4) * 0.15);
    }
    return false;
  }
}
