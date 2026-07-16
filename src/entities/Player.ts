import Phaser from 'phaser';
import { DEPTH, PLAYER, WEAPONS } from '../config/balance';
import type { PlayerStats, WeaponCfg, WeaponId } from '../config/types';
import { baseStats } from '../systems/abilities';
import type { AudioSystem } from '../systems/AudioSystem';

const WEAPON_ORDER: WeaponId[] = ['knife', 'handgun', 'shotgun', 'rifle'];

export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  stats: PlayerStats = baseStats();
  hp = PLAYER.baseHp;
  level = 1;
  xp = 0;
  money = 0;

  weapons = new Set<WeaponId>(['knife']);
  current: WeaponId = 'knife';
  /** ammo left in magazine per weapon */
  mag: Record<string, number> = { handgun: 0, shotgun: 0, rifle: 0 };
  reloadingUntil = 0;
  private reloadStarted = 0;
  private reloadSeq = 0; // invalidates pending reload completions on weapon switch
  private nextFireAt = 0;
  private meleeHitAt = 0; // pending knife damage application time
  private meleeDone = true;

  invulnUntil = 0;
  private clickQueued = false;
  private dashUntil = 0;
  private dashReadyAt = 0;
  dashDir = new Phaser.Math.Vector2(1, 0);

  private feet: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Image;
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  private audio: AudioSystem;

  /** set by GameScene: applies knife sweep damage in the world */
  onMeleeSweep: (range: number, arcDeg: number) => void = () => {};
  onShoot: (cfg: WeaponCfg, angle: number) => void = () => {};
  onDied: () => void = () => {};

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'survivor-knife-idle', 0);
    this.audio = scene.registry.get('audio') as AudioSystem;

    this.shadow = scene.add.image(x, y + PLAYER.radius * 0.55, 'shadow').setDisplaySize(PLAYER.radius * 2.3, PLAYER.radius * 1.15);
    this.feet = scene.add.sprite(x, y, 'feet-walk', 0).setScale(PLAYER.scale);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setScale(PLAYER.scale);
    const texR = PLAYER.radius / PLAYER.scale;
    this.body.setCircle(texR, this.width / 2 - texR, this.height / 2 - texR);

    const kb = scene.input.keyboard!;
    this.keys = {
      W: kb.addKey('W'),
      A: kb.addKey('A'),
      S: kb.addKey('S'),
      D: kb.addKey('D'),
      R: kb.addKey('R'),
      SPACE: kb.addKey('SPACE'),
      ONE: kb.addKey('ONE'),
      TWO: kb.addKey('TWO'),
      THREE: kb.addKey('THREE'),
      FOUR: kb.addKey('FOUR'),
    };
    kb.on('keydown-R', () => this.startReload());
    for (const [key, idx] of [['keydown-ONE', 0], ['keydown-TWO', 1], ['keydown-THREE', 2], ['keydown-FOUR', 3]] as const) {
      kb.on(key, () => this.switchTo(WEAPON_ORDER[idx]));
    }
    scene.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      const owned = WEAPON_ORDER.filter((w) => this.weapons.has(w));
      const i = owned.indexOf(this.current);
      this.switchTo(owned[(i + (dy > 0 ? 1 : owned.length - 1)) % owned.length]);
    });
    scene.input.on('pointerdown', () => {
      this.clickQueued = true;
    });

    this.play('p-knife-idle');
  }

  get weaponCfg(): WeaponCfg {
    return WEAPONS[this.current];
  }

  get maxHp(): number {
    return this.stats.maxHp;
  }

  get isDashing(): boolean {
    return this.scene.time.now < this.dashUntil;
  }

  get dashCooldownLeft(): number {
    return Math.max(0, this.dashReadyAt - this.scene.time.now);
  }

  get isReloading(): boolean {
    return this.scene.time.now < this.reloadingUntil;
  }

  get reloadProgress(): number {
    if (!this.isReloading) return 1;
    const total = this.reloadingUntil - this.reloadStarted;
    return (this.scene.time.now - this.reloadStarted) / total;
  }

  // ---------------------------------------------------------------- weapons

  acquire(id: WeaponId) {
    this.weapons.add(id);
    this.mag[id] = WEAPONS[id].magSize;
    this.switchTo(id);
  }

  switchTo(id: WeaponId) {
    if (!this.weapons.has(id) || id === this.current) return;
    this.current = id;
    this.reloadingUntil = 0;
    this.reloadSeq++;
    this.anims.timeScale = 1;
    this.play(`p-${id}-idle`, true);
  }

  startReload() {
    const cfg = this.weaponCfg;
    if (cfg.magSize === 0 || this.isReloading || this.mag[cfg.id] >= cfg.magSize) return;
    const dur = cfg.reloadSec * this.stats.reloadMult * 1000;
    this.reloadStarted = this.scene.time.now;
    this.reloadingUntil = this.reloadStarted + dur;
    const seq = ++this.reloadSeq;
    this.audio.reload();
    const anim = this.scene.anims.get(`p-${cfg.id}-reload`);
    if (anim) {
      this.anims.timeScale = anim.duration / dur;
      this.play(`p-${cfg.id}-reload`, true);
    }
    this.scene.time.delayedCall(dur, () => {
      if (seq === this.reloadSeq && this.current === cfg.id && !this.isReloading) {
        this.mag[cfg.id] = cfg.magSize;
        this.anims.timeScale = 1;
        this.audio.reloadDone();
      }
    });
  }

  private tryFire(time: number) {
    const cfg = this.weaponCfg;
    if (time < this.nextFireAt || this.isReloading) return;
    if (cfg.magSize > 0 && this.mag[cfg.id] <= 0) {
      this.startReload();
      return;
    }
    this.nextFireAt = time + 1000 / (cfg.fireRate * this.stats.fireRateMult);

    if (cfg.id === 'knife') {
      this.anims.timeScale = 1;
      this.play('p-knife-melee', true);
      this.meleeHitAt = time + 140; // damage lands mid-swing
      this.meleeDone = false;
      this.audio.shoot('knife');
      return;
    }

    this.mag[cfg.id]--;
    this.anims.timeScale = 1;
    this.play(`p-${cfg.id}-shoot`, true);
    this.audio.shoot(cfg.id);
    this.onShoot(cfg, this.rotation);
    if (this.mag[cfg.id] <= 0) this.scene.time.delayedCall(120, () => this.startReload());
  }

  // ------------------------------------------------------------------ dash

  private tryDash(time: number) {
    if (this.stats.dashLevel <= 0 || time < this.dashReadyAt || this.isDashing) return;
    const move = this.moveVector();
    const dir = move.lengthSq() > 0 ? move : new Phaser.Math.Vector2(Math.cos(this.rotation), Math.sin(this.rotation));
    this.dashDir.copy(dir.normalize());
    this.dashUntil = time + PLAYER.dashMs;
    this.dashReadyAt = time + PLAYER.dashCooldownMs[this.stats.dashLevel];
    this.invulnUntil = Math.max(this.invulnUntil, this.dashUntil + 60);
    this.audio.dash();
    // ghost afterimages
    for (let i = 0; i < 4; i++) {
      this.scene.time.delayedCall(i * 45, () => {
        const ghost = this.scene.add
          .image(this.x, this.y, this.texture.key, this.frame.name)
          .setScale(this.scaleX)
          .setRotation(this.rotation)
          .setTint(0x7a3aff)
          .setAlpha(0.4)
          .setDepth(this.depth - 1);
        this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => ghost.destroy() });
      });
    }
  }

  // ------------------------------------------------------------------- hp

  takeDamage(amount: number): boolean {
    const time = this.scene.time.now;
    if (time < this.invulnUntil || this.hp <= 0) return false;
    this.invulnUntil = time + PLAYER.hurtGraceMs;
    this.hp -= amount;
    this.audio.playerHurt();
    this.setTintFill(0xff4444);
    this.scene.time.delayedCall(90, () => this.clearTint());
    this.scene.cameras.main.shake(120, 0.006);
    if (this.hp <= 0) {
      this.hp = 0;
      this.onDied();
    }
    return true;
  }

  heal(amount: number) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  // ---------------------------------------------------------------- update

  private moveVector(): Phaser.Math.Vector2 {
    const v = new Phaser.Math.Vector2(
      (this.keys.D.isDown ? 1 : 0) - (this.keys.A.isDown ? 1 : 0),
      (this.keys.S.isDown ? 1 : 0) - (this.keys.W.isDown ? 1 : 0)
    );
    return v.normalize();
  }

  update(time: number, delta: number) {
    if (this.hp <= 0) {
      this.setVelocity(0, 0);
      this.feet.setVisible(false);
      return;
    }

    // regen
    if (this.stats.regenPerSec > 0) this.hp = Math.min(this.maxHp, this.hp + (this.stats.regenPerSec * delta) / 1000);

    // movement
    const move = this.moveVector();
    if (this.isDashing) {
      this.setVelocity(this.dashDir.x * PLAYER.dashSpeed, this.dashDir.y * PLAYER.dashSpeed);
    } else {
      const speed = PLAYER.baseSpeed * this.stats.moveSpeedMult;
      this.setVelocity(move.x * speed, move.y * speed);
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) this.tryDash(time);

    // aim at pointer
    const pointer = this.scene.input.activePointer;
    const world = pointer.positionToCamera(this.scene.cameras.main) as Phaser.Math.Vector2;
    this.setRotation(Phaser.Math.Angle.Between(this.x, this.y, world.x, world.y));

    // fire: auto weapons while held, semi-auto once per click
    const cfg = this.weaponCfg;
    if (cfg.auto ? pointer.isDown : this.clickQueued) this.tryFire(time);
    this.clickQueued = false;

    // pending knife hit
    if (!this.meleeDone && time >= this.meleeHitAt) {
      this.meleeDone = true;
      this.onMeleeSweep(WEAPONS.knife.meleeRange, WEAPONS.knife.meleeArcDeg);
    }

    // body animation state (one-shots take priority while playing)
    const curKey = this.anims.currentAnim?.key ?? '';
    const oneShot = /-(shoot|reload|melee)$/.test(curKey) && this.anims.isPlaying;
    if (!oneShot) {
      this.anims.timeScale = 1;
      const want = move.lengthSq() > 0 ? `p-${this.current}-move` : `p-${this.current}-idle`;
      if (curKey !== want) this.play(want, true);
    }

    // feet
    this.setDepth(DEPTH.actorBase + this.y);

    this.shadow.setPosition(this.x, this.y + PLAYER.radius * 0.55);
    this.shadow.setDepth(this.depth - 2);

    this.feet.setPosition(this.x, this.y);
    this.feet.setDepth(this.depth - 1);
    if (move.lengthSq() > 0) {
      this.feet.setVisible(true);
      this.feet.setRotation(Math.atan2(move.y, move.x));
      if (this.feet.anims.currentAnim?.key !== 'feet-walk' || !this.feet.anims.isPlaying) this.feet.play('feet-walk', true);
    } else {
      this.feet.anims.stop();
      this.feet.setVisible(false);
    }

    // dash i-frame flicker
    this.setAlpha(time < this.invulnUntil && Math.floor(time / 60) % 2 === 0 ? 0.55 : 1);
  }

  destroy(fromScene?: boolean) {
    this.feet.destroy();
    this.shadow.destroy();
    super.destroy(fromScene);
  }
}
