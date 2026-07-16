import Phaser from 'phaser';
import { DEPTH, MONSTERS } from '../config/balance';
import type { MonsterCfg } from '../config/types';

/**
 * Wave monster. Seeks the player with light flocking separation;
 * tier behaviors add flavor (lunge burst, sine weave, telegraphed charge).
 */
export class Monster extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  cfg!: MonsterCfg;
  hp = 1;
  maxHp = 1;
  /** last time this monster damaged the player (contact cooldown) */
  lastContactAt = 0;
  private artAngleRad = 0;
  private behaviorT = 0;
  private lungeUntil = 0;
  private lungeReadyAt = 0;
  private chargeState: 'none' | 'winding' | 'charging' = 'none';
  private chargeVec = new Phaser.Math.Vector2();
  private stateUntil = 0;
  dying = false;
  shadow: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'monster1-idle', 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.shadow = scene.add.image(x, y, 'shadow').setVisible(false);
  }

  spawn(tier: number, x: number, y: number, hpMult: number) {
    // Cancel any leftover death-fade tween from this pooled object's previous
    // life — otherwise its onComplete can fire later and silently deactivate
    // this brand-new monster, desyncing the wave's alive/remaining counters.
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.killTweensOf(this.shadow);
    const cfg = MONSTERS[tier];
    this.cfg = cfg;
    this.dying = false;
    this.behaviorT = Math.random() * Math.PI * 2;
    this.lungeUntil = 0;
    this.lungeReadyAt = this.scene.time.now + 1500;
    this.chargeState = 'none';
    this.enableBody(true, x, y, true, true);
    this.setTexture(cfg.anims.idle.tex, cfg.anims.idle.start);
    this.setScale(cfg.scale);
    this.artAngleRad = Phaser.Math.DegToRad(cfg.artAngle);
    const texR = cfg.radius / cfg.scale;
    this.body.setCircle(texR, this.width / 2 - texR, this.height / 2 - texR);
    // no collision until the emerge tween below finishes — otherwise this
    // monster has a full-size hitbox while still invisible/tiny (alpha 0,
    // scale 0.2), silently swallowing player bullets that fly through the
    // portal before anything is visibly there to hit
    this.body.enable = false;
    this.maxHp = Math.round(cfg.hp * hpMult);
    this.hp = this.maxHp;
    this.setAlpha(0);
    this.setActive(true).setVisible(true);
    this.clearTint();

    this.shadow
      .setPosition(x, y + cfg.radius * 0.55)
      .setDisplaySize(cfg.radius * 2.3, cfg.radius * 1.15)
      .setAlpha(0)
      .setVisible(true);

    // emerge from the portal: scale+fade in, brief harmless period
    const targetScale = cfg.scale;
    this.setScale(targetScale * 0.2);
    this.lastContactAt = this.scene.time.now + 400;
    this.scene.tweens.add({
      targets: this,
      alpha: 1,
      scaleX: targetScale,
      scaleY: targetScale,
      duration: 450,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!this.dying) this.body.enable = true;
      },
    });
    this.scene.tweens.add({ targets: this.shadow, alpha: 1, duration: 450 });
    this.play(`m${cfg.tier}-move`, true);
  }

  /** returns true if the monster died */
  hurt(amount: number, knockback: number, fromX: number, fromY: number): boolean {
    if (this.dying) return false;
    this.hp -= amount;
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => {
      if (!this.dying) this.clearTint();
    });
    if (knockback > 0 && this.chargeState !== 'charging') {
      const ang = Phaser.Math.Angle.Between(fromX, fromY, this.x, this.y);
      this.body.velocity.x += Math.cos(ang) * knockback;
      this.body.velocity.y += Math.sin(ang) * knockback;
    }
    if (this.hp <= 0) {
      this.dying = true;
      return true;
    }
    return false;
  }

  updateAI(time: number, delta: number, player: Phaser.Math.Vector2, neighbors: Monster[]) {
    if (this.dying || !this.active) return;
    const cfg = this.cfg;
    const toPlayer = new Phaser.Math.Vector2(player.x - this.x, player.y - this.y);
    const dist = toPlayer.length();
    const dir = toPlayer.clone().normalize();
    this.behaviorT += delta / 1000;

    let vx = 0;
    let vy = 0;
    let speed = cfg.speed;

    switch (cfg.behavior) {
      case 'lunger':
        if (time < this.lungeUntil) {
          speed = cfg.speed * 2.6;
        } else if (dist < 240 && time > this.lungeReadyAt) {
          this.lungeUntil = time + 380;
          this.lungeReadyAt = time + 2600;
          this.play(`m${cfg.tier}-attack`, true);
        }
        vx = dir.x * speed;
        vy = dir.y * speed;
        break;
      case 'flyer': {
        // weave: sideways sine while closing in
        const side = new Phaser.Math.Vector2(-dir.y, dir.x);
        const weave = Math.sin(this.behaviorT * 3.2) * 0.85;
        vx = (dir.x + side.x * weave) * speed;
        vy = (dir.y + side.y * weave) * speed;
        break;
      }
      case 'brute':
        if (this.chargeState === 'winding') {
          if (time >= this.stateUntil) {
            this.chargeState = 'charging';
            this.stateUntil = time + 700;
            this.chargeVec.copy(dir);
          }
          vx = 0;
          vy = 0;
        } else if (this.chargeState === 'charging') {
          if (time >= this.stateUntil) {
            this.chargeState = 'none';
            this.stateUntil = time + 3500;
          }
          vx = this.chargeVec.x * cfg.speed * 3.4;
          vy = this.chargeVec.y * cfg.speed * 3.4;
        } else {
          if (dist < 340 && dist > 90 && time >= this.stateUntil) {
            this.chargeState = 'winding';
            this.stateUntil = time + 550;
            this.setTint(0xff8866);
            this.scene.time.delayedCall(550, () => {
              if (!this.dying) this.clearTint();
            });
            this.play(`m${cfg.tier}-attack`, true);
          }
          vx = dir.x * speed;
          vy = dir.y * speed;
        }
        break;
      default:
        vx = dir.x * speed;
        vy = dir.y * speed;
    }

    // separation so monsters don't stack
    let sepX = 0;
    let sepY = 0;
    for (const other of neighbors) {
      if (other === this || !other.active || other.dying) continue;
      const dx = this.x - other.x;
      const dy = this.y - other.y;
      const d2 = dx * dx + dy * dy;
      const minD = (this.cfg.radius + other.cfg.radius) * 1.15;
      if (d2 > 0.01 && d2 < minD * minD) {
        const d = Math.sqrt(d2);
        const push = (minD - d) / minD;
        sepX += (dx / d) * push * 90;
        sepY += (dy / d) * push * 90;
      }
    }

    this.setVelocity(vx + sepX, vy + sepY);
    if (vx !== 0 || vy !== 0) this.setRotation(Math.atan2(vy, vx) - this.artAngleRad);

    // animation: attack anim while close (biting), move otherwise
    const curKey = this.anims.currentAnim?.key;
    if (dist < this.cfg.radius + 40) {
      if (curKey !== `m${cfg.tier}-attack`) this.play(`m${cfg.tier}-attack`, true);
    } else if (this.chargeState === 'none' && time >= this.lungeUntil && curKey !== `m${cfg.tier}-move`) {
      this.play(`m${cfg.tier}-move`, true);
    }

    this.setDepth(DEPTH.actorBase + this.y);
    this.shadow.setPosition(this.x, this.y + this.cfg.radius * 0.55);
    this.shadow.setDepth(this.depth - 2);
  }

  destroy(fromScene?: boolean) {
    this.shadow.destroy();
    super.destroy(fromScene);
  }
}
