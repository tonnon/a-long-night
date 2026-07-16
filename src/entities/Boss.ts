import Phaser from 'phaser';
import { BOSSES, DEPTH } from '../config/balance';
import type { BossCfg } from '../config/types';

type PatternFn = (boss: Boss, time: number) => void;

/**
 * Boss with per-id attack pattern rotations:
 *  1 GLUTTON  — hopping charges + 5-way spit fan
 *  2 HYDRA    — 7-way fans, 360° rings, summons
 *  3 THE NIGHT— teleports, telegraphed AoE slams, dense rings, summons; enrages
 * All bosses summon minions at 66%/33% hp.
 */
export class Boss extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  cfg!: BossCfg;
  hp = 1;
  maxHp = 1;
  lastContactAt = 0;
  dying = false;
  private artAngleRad = 0;
  private nextPatternAt = 0;
  private patternIdx = 0;
  private chargeUntil = 0;
  private chargeVec = new Phaser.Math.Vector2();
  private windingUntil = 0;
  private summonThresholds: number[] = [];
  private enraged = false;
  private teleporting = false;
  shadow: Phaser.GameObjects.Image;

  onFireRadial: (x: number, y: number, count: number, arcDeg: number, aimAngle: number, speed: number) => void = () => {};
  onSummon: (tier: number, count: number) => void = () => {};
  onAoE: (x: number, y: number, radius: number) => void = () => {};
  onHpChanged: () => void = () => {};

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'boss1', 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.shadow = scene.add.image(x, y, 'shadow').setVisible(false);
  }

  spawn(id: number, x: number, y: number) {
    const cfg = BOSSES[id];
    this.cfg = cfg;
    this.dying = false;
    this.enraged = false;
    this.teleporting = false;
    this.patternIdx = 0;
    this.summonThresholds = [0.66, 0.33];
    this.enableBody(true, x, y, true, true);
    this.setTexture(cfg.anims.idle.tex, cfg.anims.idle.start);
    this.artAngleRad = Phaser.Math.DegToRad(cfg.artAngle);
    this.setScale(cfg.scale);
    const texR = cfg.radius / cfg.scale;
    this.body.setCircle(texR, this.width / 2 - texR, this.height / 2 - texR);
    // no collision until the emerge tween below finishes — same fix as
    // Monster.spawn(): a full-size hitbox on an invisible/tiny boss silently
    // swallows bullets fired through the entrance portal
    this.body.enable = false;
    this.maxHp = cfg.hp;
    this.hp = cfg.hp;
    this.nextPatternAt = this.scene.time.now + 2500; // grace after entrance
    this.setActive(true).setVisible(true);

    this.shadow
      .setPosition(x, y + cfg.radius * 0.55)
      .setDisplaySize(cfg.radius * 2.6, cfg.radius * 1.3)
      .setAlpha(0)
      .setVisible(true);

    // dramatic emergence
    this.setAlpha(0);
    this.setScale(cfg.scale * 0.1);
    this.scene.tweens.add({
      targets: this,
      alpha: 1,
      scaleX: cfg.scale,
      scaleY: cfg.scale,
      duration: 1100,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!this.dying) this.body.enable = true;
      },
    });
    this.scene.tweens.add({ targets: this.shadow, alpha: 1, duration: 1100 });
    this.play(`boss${cfg.id}-move`, true);
  }

  hurt(amount: number): boolean {
    if (this.dying) return false;
    this.hp -= amount;
    this.onHpChanged();
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(60, () => {
      if (!this.dying) this.clearTint();
    });
    // hp-threshold summons — a dramatic beat, so flash the dedicated hurt
    // animation (if this boss has one) before the minions burst out
    while (this.summonThresholds.length && this.hp / this.maxHp <= this.summonThresholds[0]) {
      this.summonThresholds.shift();
      if (this.cfg.anims.hurt && !this.dying) this.play(`boss${this.cfg.id}-hurt`, true);
      this.onSummon(this.cfg.minionTier, this.cfg.id === 3 ? 3 : 2);
    }
    if (!this.enraged && this.cfg.id === 3 && this.hp / this.maxHp <= 0.3) {
      this.enraged = true;
      this.setTint(0xff6666);
      this.scene.cameras.main.shake(400, 0.01);
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      return true;
    }
    return false;
  }

  private patterns(): PatternFn[] {
    switch (this.cfg.id) {
      case 1:
        return [Boss.charge, Boss.fan5, Boss.charge];
      case 2:
        return [Boss.fan7, Boss.ring, Boss.fan7, Boss.summonPattern];
      default:
        return [Boss.teleportSlam, Boss.ring, Boss.fan7, Boss.summonPattern];
    }
  }

  // ---------------------------------------------------------- pattern fns

  private static charge(b: Boss, time: number) {
    b.windingUntil = time + 600;
    b.setTint(0xffaa66);
    b.scene.time.delayedCall(600, () => {
      if (b.dying || !b.active) return;
      b.clearTint();
      const player = b.playerPos();
      const ang = Phaser.Math.Angle.Between(b.x, b.y, player.x, player.y);
      b.chargeVec.set(Math.cos(ang), Math.sin(ang));
      b.chargeUntil = b.scene.time.now + 650;
      b.play(`boss${b.cfg.id}-attack`, true);
    });
  }

  private static fan5(b: Boss, _time: number) {
    const player = b.playerPos();
    const aim = Phaser.Math.Angle.Between(b.x, b.y, player.x, player.y);
    b.play(`boss${b.cfg.id}-attack`, true);
    b.onFireRadial(b.x, b.y, 5, 55, aim, 260);
  }

  private static fan7(b: Boss, _time: number) {
    const player = b.playerPos();
    const aim = Phaser.Math.Angle.Between(b.x, b.y, player.x, player.y);
    b.play(`boss${b.cfg.id}-attack`, true);
    b.onFireRadial(b.x, b.y, 7, 80, aim, 280);
  }

  private static ring(b: Boss, _time: number) {
    // boss3 has a dedicated tentacle-lash animation — a perfect fit for an
    // all-directions burst, distinct from its scythe-sweep charge/fan attack
    const animKey = b.cfg.anims.attack2 ? `boss${b.cfg.id}-attack2` : `boss${b.cfg.id}-attack`;
    b.play(animKey, true);
    b.onFireRadial(b.x, b.y, b.cfg.id === 3 ? 16 : 12, 360, 0, 230);
  }

  private static summonPattern(b: Boss, _time: number) {
    b.onSummon(b.cfg.minionTier, 2);
  }

  private static teleportSlam(b: Boss, _time: number) {
    b.teleporting = true;
    b.body.enable = false; // vanished mid-teleport — don't leave a full-size invisible hitbox behind to silently eat bullets
    const player = b.playerPos();
    b.scene.tweens.add({
      targets: b,
      alpha: 0,
      scaleX: b.cfg.scale * 0.3,
      scaleY: b.cfg.scale * 0.3,
      duration: 420,
      onComplete: () => {
        if (b.dying || !b.active) {
          b.teleporting = false;
          return;
        }
        const ang = Math.random() * Math.PI * 2;
        const d = 190;
        b.setPosition(player.x + Math.cos(ang) * d, player.y + Math.sin(ang) * d);
        b.shadow.setPosition(b.x, b.y + b.cfg.radius * 0.55);
        b.onAoE(b.x, b.y, 190);
        b.play(`boss${b.cfg.id}-attack`, true);
        b.scene.tweens.add({
          targets: b,
          alpha: 1,
          scaleX: b.cfg.scale,
          scaleY: b.cfg.scale,
          duration: 420,
          ease: 'Back.easeOut',
          onComplete: () => {
            b.teleporting = false;
            if (!b.dying) b.body.enable = true;
          },
        });
      },
    });
    b.scene.tweens.add({ targets: b.shadow, alpha: 0, duration: 420, yoyo: true, hold: 0 });
  }

  /** injected by GameScene */
  playerPos: () => Phaser.Math.Vector2 = () => new Phaser.Math.Vector2();

  updateAI(time: number, _delta: number) {
    if (this.dying || !this.active || this.teleporting) {
      if (this.teleporting) this.setVelocity(0, 0);
      return;
    }
    const player = this.playerPos();
    const dir = new Phaser.Math.Vector2(player.x - this.x, player.y - this.y);
    const dist = dir.length();
    dir.normalize();

    const speedMult = this.enraged ? 1.4 : 1;

    if (time < this.windingUntil) {
      this.setVelocity(0, 0);
    } else if (time < this.chargeUntil) {
      this.setVelocity(this.chargeVec.x * this.cfg.speed * 3.6, this.chargeVec.y * this.cfg.speed * 3.6);
    } else if (dist > this.cfg.radius + 30) {
      this.setVelocity(dir.x * this.cfg.speed * speedMult, dir.y * this.cfg.speed * speedMult);
    } else {
      this.setVelocity(0, 0);
    }

    if (this.cfg.noRotate) {
      // 3/4-view art: stay upright, just mirror to face the player left/right
      this.setRotation(0);
      if (Math.abs(player.x - this.x) > 4) this.setFlipX(player.x < this.x);
    } else {
      this.setRotation(Math.atan2(player.y - this.y, player.x - this.x) - this.artAngleRad);
    }

    // run the pattern rotation
    if (time >= this.nextPatternAt) {
      const cooldown = this.cfg.attackCooldown * 1000 * (this.enraged ? 0.6 : 1);
      this.nextPatternAt = time + cooldown;
      const list = this.patterns();
      list[this.patternIdx % list.length](this, time);
      this.patternIdx++;
    }

    // keep move anim running outside one-shot attack/hurt anims
    const cur = this.anims.currentAnim?.key;
    const isOneShot = cur === `boss${this.cfg.id}-attack` || cur === `boss${this.cfg.id}-attack2` || cur === `boss${this.cfg.id}-hurt`;
    if (isOneShot && !this.anims.isPlaying) {
      this.play(`boss${this.cfg.id}-move`, true);
    }

    this.setDepth(DEPTH.actorBase + this.y);
    if (!this.teleporting) {
      this.shadow.setPosition(this.x, this.y + this.cfg.radius * 0.55);
    }
    this.shadow.setDepth(this.depth - 2);
  }

  destroy(fromScene?: boolean) {
    this.shadow.destroy();
    super.destroy(fromScene);
  }
}
