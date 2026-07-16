import Phaser from 'phaser';
import { BOSSES, DEPTH, INTERMISSION_SEC, PLAYER, PORTAL, WAVES, WAVE_CLEAR_SCORE, WEAPONS, xpToNext, MAX_LEVEL } from '../config/balance';
import type { AbilityId, RunStats, WeaponCfg } from '../config/types';
import { Boss } from '../entities/Boss';
import { Monster } from '../entities/Monster';
import { Pickup } from '../entities/Pickup';
import { Player } from '../entities/Player';
import { Portal } from '../entities/Portal';
import { computeStats, rollChoices } from '../systems/abilities';
import type { AudioSystem } from '../systems/AudioSystem';
import { DamageNumbers } from '../systems/DamageNumbers';
import { GroundSystem } from '../systems/GroundSystem';

export type WavePhase = 'intermission' | 'active' | 'done';

export class GameScene extends Phaser.Scene {
  player!: Player;
  boss: Boss | null = null;
  private ground!: GroundSystem;
  private monsters!: Phaser.Physics.Arcade.Group;
  private bullets!: Phaser.Physics.Arcade.Group;
  private enemyBullets!: Phaser.Physics.Arcade.Group;
  private pickups!: Phaser.Physics.Arcade.Group;
  private portals: Portal[] = [];
  dmgNumbers!: DamageNumbers;
  private audio!: AudioSystem;

  waveIndex = 0; // 0-based into WAVES
  phase: WavePhase = 'intermission';
  intermissionTimer?: Phaser.Time.TimerEvent;
  private spawnedCount = 0;
  private spawnTimer?: Phaser.Time.TimerEvent;
  aliveCount = 0;
  remainingCount = 0;

  abilityLevels = new Map<AbilityId, number>();
  private pendingLevelUps = 0;

  stats: RunStats = { kills: 0, bossKills: 0, moneyEarned: 0, damageDealt: 0, damageTaken: 0, timeMs: 0, wave: 1, level: 1, score: 0 };

  constructor() {
    super('Game');
  }

  create() {
    (window as unknown as Record<string, unknown>).__game = this; // dev/testing hook
    this.audio = this.registry.get('audio') as AudioSystem;
    this.waveIndex = 0;
    this.phase = 'intermission';
    this.boss = null;
    this.portals = [];
    this.pendingLevelUps = 0;
    this.abilityLevels = new Map();
    this.stats = { kills: 0, bossKills: 0, moneyEarned: 0, damageDealt: 0, damageTaken: 0, timeMs: 0, wave: 1, level: 1, score: 0 };

    this.ground = new GroundSystem(this);
    this.dmgNumbers = new DamageNumbers(this);

    this.player = new Player(this, 0, 0);
    this.player.onShoot = (cfg, angle) => this.firePlayerBullets(cfg, angle);
    this.player.onMeleeSweep = (range, arc) => this.meleeSweep(range, arc);
    this.player.onDied = () => this.gameOver();

    this.monsters = this.physics.add.group({ classType: Monster, maxSize: 60, runChildUpdate: false });
    this.bullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 120 });
    this.enemyBullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 80 });
    this.pickups = this.physics.add.group({ classType: Pickup, maxSize: 160 });

    this.physics.add.overlap(this.bullets, this.monsters, (b, m) => this.bulletHitsMonster(b as Phaser.Physics.Arcade.Image, m as Monster));
    this.physics.add.overlap(this.player, this.monsters, (_p, m) => this.monsterTouchesPlayer(m as Monster));
    this.physics.add.overlap(this.player, this.enemyBullets, (_p, b) => this.enemyBulletHitsPlayer(b as Phaser.Physics.Arcade.Image));
    // solid-body collision so monsters (and the boss) push each other apart
    // instead of stacking/walking on top of one another
    this.physics.add.collider(this.monsters, this.monsters);

    this.cameras.main.startFollow(this.player, false, 0.12, 0.12);

    // screen-space darkness
    this.add.image(640, 360, 'vignette').setScrollFactor(0).setDepth(DEPTH.vignette).setAlpha(0.95);

    this.scene.launch('Hud');

    this.input.keyboard!.on('keydown-M', () => this.audio.toggleMute());
    this.input.keyboard!.on('keydown-B', () => {
      if (this.phase === 'intermission') this.openShop();
    });
    this.input.keyboard!.on('keydown-ESC', () => {
      if (this.phase === 'intermission') this.openShop();
    });

    this.audio.startMusic();
    this.startIntermission();

    this.events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.audio.stopMusic();
      this.ground.destroy();
    });
  }

  // ------------------------------------------------------------ wave flow

  get waveNumber(): number {
    return this.waveIndex + 1;
  }

  private startIntermission() {
    this.phase = 'intermission';
    this.intermissionTimer = this.time.delayedCall(INTERMISSION_SEC * 1000, () => {
      if (this.phase === 'intermission') this.startWave();
    });
    this.events.emit('intermission', this.waveNumber);
  }

  private startWave() {
    const wave = WAVES[this.waveIndex];
    this.phase = 'active';
    this.spawnedCount = 0;
    this.aliveCount = 0;
    this.remainingCount = wave.quota + (wave.boss ? 1 : 0);
    this.stats.wave = this.waveNumber;
    this.audio.waveStart();
    this.events.emit('wave-start', this.waveNumber);

    // open portals at random positions around the player
    const positions = this.rollPortalPositions(wave.portals);
    this.portals = positions.map(([x, y]) => new Portal(this, x, y, false));
    this.audio.portalOpen();

    if (wave.boss) this.bossEntrance(wave.boss);

    // spawn pump: one shared timer; distributes monsters across portals
    this.spawnTimer?.remove();
    this.spawnTimer = this.time.addEvent({
      delay: (wave.spawnInterval * 1000) / Math.max(1, wave.portals),
      loop: true,
      callback: () => {
        if (this.phase !== 'active' || this.spawnedCount >= wave.quota) return;
        if (this.aliveCount >= wave.maxAlive) return;
        this.spawnMonsterFromPortal();
      },
    });
  }

  private rollPortalPositions(count: number): [number, number][] {
    const px = this.player.x;
    const py = this.player.y;
    const out: [number, number][] = [];
    for (let i = 0; i < count; i++) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = PORTAL.minDistFromPlayer + Math.random() * (PORTAL.maxDistFromPlayer - PORTAL.minDistFromPlayer);
        const x = px + Math.cos(ang) * dist;
        const y = py + Math.sin(ang) * dist;
        if (out.every(([ox, oy]) => Phaser.Math.Distance.Between(x, y, ox, oy) >= PORTAL.minDistBetween)) {
          out.push([x, y]);
          break;
        }
        if (attempt === 29) out.push([x, y]);
      }
    }
    return out;
  }

  private pickTier(): number {
    const wave = WAVES[this.waveIndex];
    const entries = Object.entries(wave.mix);
    let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
    for (const [tier, w] of entries) {
      r -= w;
      if (r <= 0) return Number(tier);
    }
    return Number(entries[0][0]);
  }

  private spawnMonsterFromPortal() {
    const alive = this.portals.filter((p) => !p.collapsing);
    if (alive.length === 0) return;
    const portal = Phaser.Utils.Array.GetRandom(alive);
    const monster = this.monsters.get() as Monster | null;
    if (!monster) return;
    const wave = WAVES[this.waveIndex];
    monster.spawn(this.pickTier(), portal.x + Phaser.Math.Between(-20, 20), portal.y + Phaser.Math.Between(-14, 14), wave.hpMult);
    this.spawnedCount++;
    this.aliveCount++;
  }

  private summonMinions(tier: number, count: number) {
    // boss minions come through the wave portals (or near the boss if none)
    for (let i = 0; i < count; i++) {
      const monster = this.monsters.get() as Monster | null;
      if (!monster) return;
      const src = this.portals.length && !this.portals[0].collapsing ? Phaser.Utils.Array.GetRandom(this.portals) : this.boss;
      const x = (src?.x ?? this.player.x + 300) + Phaser.Math.Between(-30, 30);
      const y = (src?.y ?? this.player.y) + Phaser.Math.Between(-30, 30);
      monster.spawn(tier, x, y, 1);
      this.aliveCount++;
      this.remainingCount++;
    }
  }

  private bossEntrance(id: number) {
    const cfg = BOSSES[id];
    const px = this.player.x;
    const py = this.player.y;
    const ang = Math.random() * Math.PI * 2;
    const x = px + Math.cos(ang) * 520;
    const y = py + Math.sin(ang) * 520;

    const bigPortal = new Portal(this, x, y, true);
    this.portals.push(bigPortal);
    this.audio.bossRoar();
    this.cameras.main.shake(900, 0.012);
    this.cameras.main.flash(300, 60, 0, 90);

    this.time.delayedCall(1000, () => {
      if (this.phase !== 'active') return;
      this.boss = new Boss(this, x, y);
      this.boss.playerPos = () => new Phaser.Math.Vector2(this.player.x, this.player.y);
      this.boss.onFireRadial = (bx, by, count, arc, aim, speed) => this.fireEnemyRadial(bx, by, count, arc, aim, speed, cfg.projectileDamage);
      this.boss.onSummon = (tier, count) => this.summonMinions(tier, count);
      this.boss.onAoE = (ax, ay, radius) => this.telegraphAoE(ax, ay, radius, cfg.projectileDamage * 1.6);
      this.boss.onHpChanged = () => this.events.emit('boss-hp', this.boss?.hp ?? 0, this.boss?.maxHp ?? 1);
      this.boss.spawn(id, x, y);
      this.physics.add.overlap(this.bullets, this.boss, (bo, bu) => this.bulletHitsBoss(bu as Phaser.Physics.Arcade.Image));
      this.physics.add.overlap(this.player, this.boss, () => this.bossTouchesPlayer(cfg.contactDamage));
      this.physics.add.collider(this.monsters, this.boss); // minions can't stack on top of the boss either
      this.events.emit('boss-spawn', cfg.name, cfg.hp);
    });
  }

  private waveCleared() {
    this.phase = 'done';
    this.spawnTimer?.remove();
    this.stats.score += this.waveNumber * WAVE_CLEAR_SCORE;
    this.audio.portalCollapse();
    for (const p of this.portals) p.collapse();
    this.portals = [];
    this.events.emit('wave-clear', this.waveNumber);

    if (this.waveNumber >= WAVES.length) {
      this.victory();
      return;
    }
    this.waveIndex++;
    this.time.delayedCall(1200, () => this.startIntermission());
  }

  // ------------------------------------------------------------- shooting

  private firePlayerBullets(cfg: WeaponCfg, aimAngle: number) {
    const s = this.player.stats;
    const shots = cfg.pellets + s.extraProjectiles;
    const spread = Phaser.Math.DegToRad(cfg.spreadDeg + (cfg.pellets > 1 ? s.extraProjectiles * 4 : 0));
    // Muzzle position tracks the actual gun barrel as measured from the
    // sprite art (see WEAPONS.*.muzzleAngleDeg/muzzleDist), so it rotates
    // correctly with the character instead of a guessed offset that made
    // shots look like they came from the arm.
    const muzzleAngle = aimAngle + Phaser.Math.DegToRad(cfg.muzzleAngleDeg);
    const muzzleDist = cfg.muzzleDist * PLAYER.scale;
    const muzzleX = this.player.x + Math.cos(muzzleAngle) * muzzleDist;
    const muzzleY = this.player.y + Math.sin(muzzleAngle) * muzzleDist;

    for (let i = 0; i < shots; i++) {
      const bullet = this.bullets.get() as Phaser.Physics.Arcade.Image | null;
      if (!bullet) break;
      this.tweens.killTweensOf(bullet); // cancel any leftover expiry fade from a previous life
      let ang = aimAngle;
      if (shots > 1) ang += spread * (i / (shots - 1) - 0.5);
      ang += Phaser.Math.FloatBetween(-0.5, 0.5) * Phaser.Math.DegToRad(cfg.spreadDeg) * 0.35;

      const crit = Math.random() < s.critChance;
      const dmg = cfg.damage * s.damageMult * (crit ? 2 : 1);

      bullet.enableBody(true, muzzleX, muzzleY, true, true);
      bullet.setTexture('bullet').setRotation(ang).setAlpha(1).setDepth(DEPTH.actorBase + this.player.y + 1);
      bullet.setScale(crit ? 1.35 : 1);
      bullet.body!.setSize(10, 10);
      this.physics.velocityFromRotation(ang, cfg.bulletSpeed, (bullet.body as Phaser.Physics.Arcade.Body).velocity);
      bullet.setData({ damage: dmg, pierce: s.pierce, knockback: cfg.knockback, crit, hitSet: new Set<Monster | Boss>() });

      this.time.delayedCall(cfg.bulletLifeMs, () => this.expireProjectile(bullet));
    }

    if (cfg.shake > 0) this.cameras.main.shake(60, cfg.shake);
    // muzzle flash
    const flash = this.add
      .image(muzzleX, muzzleY, 'spark')
      .setScale(0.9)
      .setTint(0xffdd88)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH.actorBase + this.player.y + 2);
    this.tweens.add({ targets: flash, alpha: 0, scale: 0.2, duration: 90, onComplete: () => flash.destroy() });
  }

  private meleeSweep(range: number, arcDeg: number) {
    const s = this.player.stats;
    const arc = Phaser.Math.DegToRad(arcDeg);
    const aim = this.player.rotation;
    const dmgBase = WEAPONS.knife.damage * s.damageMult;
    const hitAny = { v: false };

    const applyTo = (target: Monster | Boss) => {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, target.x, target.y);
      const reach = range + ('cfg' in target && target.cfg ? target.cfg.radius : 20);
      if (d > reach) return;
      const angTo = Phaser.Math.Angle.Between(this.player.x, this.player.y, target.x, target.y);
      if (Math.abs(Phaser.Math.Angle.Wrap(angTo - aim)) > arc / 2) return;
      const crit = Math.random() < s.critChance;
      const dmg = dmgBase * (crit ? 2 : 1);
      hitAny.v = true;
      this.applyDamage(target, dmg, crit, 180);
    };

    for (const m of this.monsters.getMatching('active', true) as Monster[]) applyTo(m);
    if (this.boss?.active) applyTo(this.boss);
    if (hitAny.v) this.audio.hit();
  }

  private fireEnemyRadial(x: number, y: number, count: number, arcDeg: number, aimAngle: number, speed: number, damage: number) {
    const arc = Phaser.Math.DegToRad(arcDeg);
    for (let i = 0; i < count; i++) {
      const bullet = this.enemyBullets.get() as Phaser.Physics.Arcade.Image | null;
      if (!bullet) break;
      this.tweens.killTweensOf(bullet);
      const ang = arcDeg >= 360 ? (i / count) * Math.PI * 2 : aimAngle + arc * (count === 1 ? 0 : i / (count - 1) - 0.5);
      bullet.enableBody(true, x, y, true, true);
      bullet.setTexture('enemy-orb').setAlpha(1).setDepth(DEPTH.actorBase + y + 1).setScale(1.2);
      bullet.body!.setCircle(6, 6, 6);
      this.physics.velocityFromRotation(ang, speed, (bullet.body as Phaser.Physics.Arcade.Body).velocity);
      bullet.setData('damage', damage);
      this.time.delayedCall(4200, () => this.expireProjectile(bullet));
    }
  }

  /** Projectiles that reach max range fade out gracefully instead of popping out of existence. */
  private expireProjectile(bullet: Phaser.Physics.Arcade.Image) {
    if (!bullet.active) return;
    bullet.disableBody(true, false); // stop colliding, stay visible for the fade
    this.tweens.add({
      targets: bullet,
      alpha: 0,
      duration: 140,
      onComplete: () => bullet.setVisible(false).setActive(false),
    });
  }

  private telegraphAoE(x: number, y: number, radius: number, damage: number) {
    const ring = this.add
      .image(x, y, 'telegraph')
      .setTint(0xff3344)
      .setAlpha(0)
      .setDepth(DEPTH.telegraph)
      .setScale((radius * 2) / 160);
    this.tweens.add({ targets: ring, alpha: 0.85, duration: 200, yoyo: true, repeat: 2 });
    this.time.delayedCall(950, () => {
      ring.destroy();
      const burst = this.add.particles(x, y, 'spark', {
        speed: { min: 60, max: 320 },
        scale: { start: 0.9, end: 0 },
        lifespan: 450,
        quantity: 30,
        tint: [0xff4455, 0xff88aa, 0xaa22ff],
        emitting: false,
      });
      burst.explode(30, 0, 0);
      this.time.delayedCall(700, () => burst.destroy());
      this.cameras.main.shake(220, 0.01);
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) <= radius) {
        this.damagePlayer(damage);
      }
    });
  }

  // ------------------------------------------------------------- combat

  private applyDamage(target: Monster | Boss, dmg: number, crit: boolean, knockback: number) {
    this.stats.damageDealt += dmg;
    this.dmgNumbers.damage(target.x, target.y, dmg, crit);
    if (crit) this.audio.crit();

    // lifesteal
    const s = this.player.stats;
    if (s.lifesteal > 0) this.player.heal(dmg * s.lifesteal);

    if (target instanceof Boss) {
      if (target.hurt(dmg)) this.killBoss(target);
    } else {
      if (target.hurt(dmg, knockback, this.player.x, this.player.y)) this.killMonster(target);
    }
  }

  private bulletHitsMonster(bullet: Phaser.Physics.Arcade.Image, monster: Monster) {
    if (!bullet.active || !monster.active || monster.dying) return;
    const hitSet = bullet.getData('hitSet') as Set<Monster | Boss>;
    if (hitSet.has(monster)) return;
    hitSet.add(monster);
    this.audio.hit();
    this.applyDamage(monster, bullet.getData('damage'), bullet.getData('crit'), bullet.getData('knockback'));
    const pierce = bullet.getData('pierce') as number;
    if (pierce <= 0) bullet.disableBody(true, true);
    else bullet.setData('pierce', pierce - 1);
  }

  private bulletHitsBoss(bullet: Phaser.Physics.Arcade.Image) {
    if (!bullet.active || !this.boss?.active || this.boss.dying) return;
    const hitSet = bullet.getData('hitSet') as Set<Monster | Boss>;
    if (hitSet.has(this.boss)) return;
    hitSet.add(this.boss);
    this.audio.hit();
    this.applyDamage(this.boss, bullet.getData('damage'), bullet.getData('crit'), 0);
    const pierce = bullet.getData('pierce') as number;
    if (pierce <= 0) bullet.disableBody(true, true);
    else bullet.setData('pierce', pierce - 1);
  }

  private monsterTouchesPlayer(monster: Monster) {
    if (!monster.active || monster.dying) return;
    const now = this.time.now;
    if (now < monster.lastContactAt + 800) return;
    monster.lastContactAt = now;
    const didHit = this.damagePlayer(monster.cfg.damage);
    if (didHit && this.player.stats.thorns > 0) {
      this.applyDamage(monster, this.player.stats.thorns, false, 120);
    }
  }

  private bossTouchesPlayer(damage: number) {
    if (!this.boss?.active || this.boss.dying) return;
    const now = this.time.now;
    if (now < this.boss.lastContactAt + 800) return;
    this.boss.lastContactAt = now;
    const didHit = this.damagePlayer(damage);
    if (didHit && this.player.stats.thorns > 0) {
      this.applyDamage(this.boss, this.player.stats.thorns, false, 120);
    }
  }

  private enemyBulletHitsPlayer(bullet: Phaser.Physics.Arcade.Image) {
    if (!bullet.active) return;
    if (this.damagePlayer(bullet.getData('damage'))) bullet.disableBody(true, true);
  }

  private damagePlayer(amount: number): boolean {
    const took = this.player.takeDamage(amount);
    if (took) {
      this.stats.damageTaken += amount;
      this.dmgNumbers.show(this.player.x, this.player.y, `-${Math.round(amount)}`, '#ff5b4d', 16);
    }
    return took;
  }

  private killMonster(monster: Monster) {
    this.aliveCount--;
    this.remainingCount--;
    this.stats.kills++;
    this.stats.score += monster.cfg.score;
    this.audio.monsterDie();

    // death burst
    const burst = this.add.particles(monster.x, monster.y, 'spark', {
      speed: { min: 40, max: 180 },
      scale: { start: 0.6, end: 0 },
      lifespan: 380,
      quantity: 12,
      tint: [0x8899aa, 0x445566, 0xaa3344],
      emitting: false,
    });
    burst.explode(12, 0, 0);
    this.time.delayedCall(600, () => burst.destroy());

    this.dropLoot(monster.x, monster.y, monster.cfg.xp, monster.cfg.money);

    monster.disableBody(true, false);
    this.tweens.add({
      targets: monster,
      alpha: 0,
      scale: monster.scale * 0.6,
      duration: 220,
      onComplete: () => {
        monster.setVisible(false).setActive(false);
      },
    });
    this.tweens.add({ targets: monster.shadow, alpha: 0, duration: 220 });

    this.checkWaveEnd();
  }

  private killBoss(boss: Boss) {
    // the killing blow's hit-flash (setTintFill in Boss.hurt) is deliberately
    // left uncleared while dying so it doesn't race with anything else, but
    // nothing clears it afterward — without this the death animation plays
    // back as a solid white silhouette instead of its actual sprite frames
    boss.clearTint();
    this.remainingCount--;
    this.stats.kills++;
    this.stats.bossKills++;
    this.stats.score += boss.cfg.score;
    this.audio.bossDie();
    this.cameras.main.shake(700, 0.015);
    this.cameras.main.flash(500, 120, 20, 160);
    this.events.emit('boss-dead');

    // generous loot fountain
    const { x, y } = boss;
    for (let i = 0; i < 10; i++) {
      this.dropLoot(x + Phaser.Math.Between(-60, 60), y + Phaser.Math.Between(-60, 60), Math.ceil(boss.cfg.xp / 10), Math.ceil(boss.cfg.money / 10));
    }

    const burst = this.add.particles(x, y, 'spark', {
      speed: { min: 80, max: 420 },
      scale: { start: 1.4, end: 0 },
      lifespan: 900,
      quantity: 60,
      tint: [0xaa44ff, 0xff4488, 0xffffff],
      emitting: false,
    });
    burst.explode(60, 0, 0);
    this.time.delayedCall(1100, () => burst.destroy());

    if (boss.cfg.id === 3) {
      // Just disable the physics body (stop collisions/movement) instead of
      // disableBody(true, ...), which also sets active=false — Phaser skips
      // preUpdate (and therefore animation ticking) on inactive game objects,
      // which would freeze the extended death animation on its first frame.
      boss.body.enable = false;
      boss.setVelocity(0, 0);
      // let the extended collapse -> dissolve -> portal-implosion animation
      // play out fully before fading, instead of the generic scale+fade
      boss.play('boss3-death-anim', true);
      this.tweens.add({
        targets: boss,
        alpha: 0,
        duration: 400,
        delay: 950,
        onComplete: () => boss.setVisible(false).setActive(false),
      });
      this.tweens.add({ targets: boss.shadow, alpha: 0, duration: 400, delay: 950 });
    } else {
      boss.disableBody(true, false);
      this.tweens.add({
        targets: boss,
        alpha: 0,
        scale: boss.scale * 1.3,
        duration: 700,
        onComplete: () => boss.setVisible(false).setActive(false),
      });
      this.tweens.add({ targets: boss.shadow, alpha: 0, duration: 700 });
    }
    this.boss = null;
    this.checkWaveEnd();
  }

  private dropLoot(x: number, y: number, xp: number, money: number) {
    const orb = this.pickups.get() as Pickup | null;
    if (orb) orb.spawn('xp', x, y, xp);
    if (money > 0) {
      const coin = this.pickups.get() as Pickup | null;
      if (coin) coin.spawn('money', x + 8, y + 4, money);
    }
  }

  private checkWaveEnd() {
    const wave = WAVES[this.waveIndex];
    if (this.phase !== 'active') return;
    const quotaDone = this.spawnedCount >= wave.quota;
    if (quotaDone && this.aliveCount <= 0 && !this.boss) this.waveCleared();
  }

  // -------------------------------------------------------- xp / leveling

  private collectPickup(p: Pickup) {
    const sparkle = this.add.particles(p.x, p.y, 'spark', {
      speed: { min: 30, max: 110 },
      scale: { start: 0.4, end: 0 },
      lifespan: 260,
      quantity: 5,
      tint: p.kind === 'xp' ? [0x50ffaa, 0xbfffe0] : [0xffd84d, 0xfff2b0],
      emitting: false,
    });
    sparkle.explode(5, 0, 0);
    this.time.delayedCall(400, () => sparkle.destroy());

    if (p.kind === 'xp') {
      this.audio.pickupXp();
      this.addXp(p.value);
    } else {
      const gain = Math.round(p.value * this.player.stats.moneyMult);
      this.player.money += gain;
      this.stats.moneyEarned += gain;
      this.audio.pickupMoney();
      this.dmgNumbers.show(p.x, p.y, `+$${gain}`, '#ffd84d', 13);
    }
    p.disableBody(true, true);
  }

  private addXp(amount: number) {
    if (this.player.level >= MAX_LEVEL) return;
    this.player.xp += amount;
    while (this.player.level < MAX_LEVEL && this.player.xp >= xpToNext(this.player.level)) {
      this.player.xp -= xpToNext(this.player.level);
      this.player.level++;
      this.stats.level = this.player.level;
      this.pendingLevelUps++;
    }
    if (this.pendingLevelUps > 0) this.showLevelUp();
  }

  private showLevelUp() {
    if (this.scene.isActive('LevelUp')) return;
    const choices = rollChoices(this.abilityLevels);
    if (choices.length === 0) {
      this.pendingLevelUps = 0;
      return;
    }
    this.audio.levelUp();
    this.scene.pause();
    this.scene.launch('LevelUp', {
      choices,
      levels: this.abilityLevels,
      onChoose: (id: AbilityId) => {
        this.abilityLevels.set(id, (this.abilityLevels.get(id) ?? 0) + 1);
        const prevMax = this.player.stats.maxHp;
        this.player.stats = computeStats(this.abilityLevels);
        // maxHp picks heal the gained amount
        if (this.player.stats.maxHp > prevMax) this.player.hp += this.player.stats.maxHp - prevMax;
        this.pendingLevelUps--;
        this.scene.resume();
        if (this.pendingLevelUps > 0) this.time.delayedCall(50, () => this.showLevelUp());
      },
    });
  }

  // ----------------------------------------------------------- shop / end

  private openShop() {
    if (this.scene.isActive('Shop') || this.scene.isActive('LevelUp')) return;
    this.scene.pause();
    this.scene.launch('Shop', { game: this });
  }

  private gameOver() {
    this.stats.timeMs = this.time.now;
    this.audio.stopMusic();
    this.audio.gameOver();
    this.time.delayedCall(900, () => {
      this.scene.stop('Hud');
      this.scene.stop();
      this.scene.start('GameOver', { stats: this.stats });
    });
  }

  private victory() {
    this.stats.timeMs = this.time.now;
    this.audio.stopMusic();
    this.audio.victory();
    this.time.delayedCall(1400, () => {
      this.scene.stop('Hud');
      this.scene.stop();
      this.scene.start('Victory', { stats: this.stats });
    });
  }

  // --------------------------------------------------------------- update

  update(time: number, delta: number) {
    this.stats.timeMs = time;
    this.player.update(time, delta);
    this.ground.update(this.player.x, this.player.y);

    const playerPos = new Phaser.Math.Vector2(this.player.x, this.player.y);
    const monsters = this.monsters.getMatching('active', true) as Monster[];
    for (const m of monsters) m.updateAI(time, delta, playerPos, monsters);
    this.boss?.updateAI(time, delta);

    for (const p of this.pickups.getMatching('active', true) as Pickup[]) {
      if (p.updatePickup(delta, playerPos.x, playerPos.y, this.player.stats.pickupRadius)) this.collectPickup(p);
    }
  }
}
