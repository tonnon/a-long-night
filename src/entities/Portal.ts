import Phaser from 'phaser';
import { PORTAL } from '../config/balance';

/**
 * Interdimensional portal: a top-down vortex (black core, rotating purple
 * spiral arms, glow ring, rising particles). Opens with a burst, stays for
 * the wave, collapses with an implosion when the wave is cleared.
 */
export class Portal extends Phaser.GameObjects.Container {
  private core: Phaser.GameObjects.Image;
  private swirl1: Phaser.GameObjects.Image;
  private swirl2: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private emitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private pulse = 0;
  private baseScale: number;
  collapsing = false;

  constructor(scene: Phaser.Scene, x: number, y: number, big = false) {
    super(scene, x, y);
    const s = big ? 1.35 : 0.85;
    this.baseScale = s;

    this.glow = scene.add.image(0, 0, 'portal-glow').setScale(s * 1.25).setBlendMode(Phaser.BlendModes.ADD);
    this.core = scene.add.image(0, 0, 'portal-core').setScale(s);
    this.swirl1 = scene.add.image(0, 0, 'portal-swirl1').setScale(s).setBlendMode(Phaser.BlendModes.ADD);
    this.swirl2 = scene.add.image(0, 0, 'portal-swirl2').setScale(s * 0.8).setBlendMode(Phaser.BlendModes.ADD);
    if (big) {
      this.swirl1.setTint(0xff5577);
      this.glow.setTint(0xff3366);
    }
    this.add([this.glow, this.core, this.swirl1, this.swirl2]);

    // squash for top-down perspective (a hole in the ground)
    this.setScale(1, 0.62);
    this.setDepth(-800 + y * 0.001);
    scene.add.existing(this);
    scene.sys.updateList.add(this); // containers need this for preUpdate

    this.emitter = scene.add.particles(x, y, 'spark', {
      speed: { min: 8, max: 45 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.45 * s, end: 0 },
      alpha: { start: 0.8, end: 0 },
      lifespan: { min: 400, max: 900 },
      frequency: big ? 35 : 70,
      tint: big ? [0xa044ff, 0xff4488, 0x6a2aff] : [0xa044ff, 0x6a2aff, 0xc077ff],
      emitZone: {
        type: 'random',
        source: new Phaser.Geom.Ellipse(0, 0, 150 * s, 95 * s),
        quantity: 1,
      },
    });
    this.emitter.setDepth(-790);

    // open animation
    const targetSX = this.scaleX;
    const targetSY = this.scaleY;
    this.setScale(0.01, 0.01);
    scene.tweens.add({
      targets: this,
      scaleX: targetSX,
      scaleY: targetSY,
      duration: PORTAL.openMs,
      ease: 'Back.easeOut',
    });
  }

  preUpdate(_time: number, delta: number) {
    this.pulse += delta / 1000;
    this.swirl1.rotation += delta * 0.0016;
    this.swirl2.rotation -= delta * 0.0024;
    this.glow.setAlpha(0.75 + Math.sin(this.pulse * 2.3) * 0.25);
    if (!this.collapsing) this.core.setScale(this.baseScale * (1 + Math.sin(this.pulse * 3.1) * 0.06));
  }

  collapse(onDone?: () => void) {
    if (this.collapsing) return;
    this.collapsing = true;
    this.emitter.stop();
    // implosion: particles rush inward, then the vortex shrinks out
    const burst = this.scene.add.particles(this.x, this.y, 'spark', {
      speed: { min: -260, max: -120 }, // negative: toward center via radial
      angle: { min: 0, max: 360 },
      scale: { start: 0.5, end: 0.05 },
      alpha: { start: 1, end: 0 },
      lifespan: 420,
      quantity: 26,
      tint: [0xc077ff, 0x8844ff],
      emitting: false,
    });
    burst.setDepth(this.depth + 1);
    burst.explode(26, 0, 0);
    this.scene.tweens.add({
      targets: this,
      scaleX: 0.01,
      scaleY: 0.01,
      alpha: 0,
      duration: PORTAL.collapseMs,
      ease: 'Back.easeIn',
      onComplete: () => {
        this.scene.time.delayedCall(600, () => {
          burst.destroy();
          this.emitter.destroy();
        });
        onDone?.();
        this.destroy();
      },
    });
  }

  destroy(fromScene?: boolean) {
    if (this.emitter && this.emitter.active && !this.collapsing) this.emitter.destroy();
    super.destroy(fromScene);
  }
}
