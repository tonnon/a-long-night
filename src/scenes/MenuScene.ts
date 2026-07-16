import Phaser from 'phaser';
import type { AudioSystem } from '../systems/AudioSystem';

/** Title screen: black void, swirling purple nebula, blood-red title. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;

    this.add.rectangle(W / 2, H / 2, W, H, 0x05030a);

    // layered rotating nebulas echoing the cover art
    const neb1 = this.add.image(W / 2, H / 2 + 40, 'nebula').setScale(1.5).setAlpha(0.9).setBlendMode(Phaser.BlendModes.ADD);
    const neb2 = this.add.image(W / 2, H / 2 + 40, 'nebula').setScale(1.05).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD).setAngle(120);
    const swirl = this.add.image(W / 2, H / 2 + 40, 'portal-swirl1').setScale(2.2).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: neb1, angle: 360, duration: 90000, repeat: -1 });
    this.tweens.add({ targets: neb2, angle: -240, duration: 70000, repeat: -1 });
    this.tweens.add({ targets: swirl, angle: 360, duration: 24000, repeat: -1 });

    this.add.particles(W / 2, H / 2 + 40, 'spark', {
      speed: { min: 5, max: 40 },
      scale: { start: 0.5, end: 0 },
      alpha: { start: 0.7, end: 0 },
      lifespan: { min: 900, max: 2200 },
      frequency: 90,
      tint: [0xa044ff, 0x6a2aff, 0xff4488],
      emitZone: { type: 'random', source: new Phaser.Geom.Circle(0, 0, 260), quantity: 1 },
    });

    // soft glow behind the title (avoid text shadow: it renders as a slab)
    const glow = this.add
      .text(W / 2, 150, 'A LONG NIGHT', { fontFamily: 'Georgia, serif', fontSize: '84px', color: '#ff2222', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setAlpha(0.4)
      .setScale(1.04)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, alpha: 0.2, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const title = this.add
      .text(W / 2, 150, 'A LONG NIGHT', {
        fontFamily: 'Georgia, serif',
        fontSize: '84px',
        color: '#b81f1f',
        fontStyle: 'bold',
        stroke: '#3a0505',
        strokeThickness: 10,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: title, alpha: 0.82, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.add
      .text(W / 2, 218, 'Survive 15 waves. Slay what crawls out of the dark.', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#9b8cc0',
      })
      .setOrigin(0.5);

    const play = this.add
      .text(W / 2, H / 2 + 40, '▶  P L A Y', {
        fontFamily: 'Georgia, serif',
        fontSize: '40px',
        color: '#e8ddff',
        fontStyle: 'bold',
        stroke: '#2a0a4a',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: play, scale: 1.07, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    play.on('pointerover', () => play.setColor('#ffd84d'));
    play.on('pointerout', () => play.setColor('#e8ddff'));
    play.on('pointerdown', () => {
      (this.registry.get('audio') as AudioSystem).buy();
      this.cameras.main.fadeOut(500, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game'));
    });

    this.add
      .text(
        W / 2,
        H - 92,
        'WASD — move        MOUSE — aim & shoot        1-4 / wheel — switch weapon\nR — reload        SPACE — dash (unlock via level-up)        B — shop between waves        M — mute',
        { fontFamily: 'monospace', fontSize: '14px', color: '#66588a', align: 'center', lineSpacing: 8 }
      )
      .setOrigin(0.5);

    this.input.keyboard!.once('keydown-ENTER', () => play.emit('pointerdown'));
    this.input.keyboard!.once('keydown-SPACE', () => play.emit('pointerdown'));
  }
}
