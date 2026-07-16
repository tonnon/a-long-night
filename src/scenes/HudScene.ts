import Phaser from 'phaser';
import { WAVES, WEAPONS, xpToNext, MAX_LEVEL } from '../config/balance';
import type { WeaponId } from '../config/types';
import type { GameScene } from './GameScene';

const WEAPON_ORDER: WeaponId[] = ['knife', 'handgun', 'shotgun', 'rifle'];

export class HudScene extends Phaser.Scene {
  private game_!: GameScene;
  private hpBar!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private xpBar!: Phaser.GameObjects.Rectangle;
  private levelText!: Phaser.GameObjects.Text;
  private moneyText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private remainText!: Phaser.GameObjects.Text;
  private ammoText!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private bossName!: Phaser.GameObjects.Text;
  private bossBarBg!: Phaser.GameObjects.Rectangle;
  private bossBar!: Phaser.GameObjects.Rectangle;
  private weaponSlots: { box: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }[] = [];

  constructor() {
    super('Hud');
  }

  create() {
    this.game_ = this.scene.get('Game') as GameScene;
    const W = this.scale.width;
    const H = this.scale.height;

    const style = { fontFamily: 'monospace', fontSize: '15px', color: '#cfc4e8' };

    // HP
    this.add.rectangle(20, 20, 240, 20, 0x120a20).setOrigin(0).setStrokeStyle(1, 0x5a4a80);
    this.hpBar = this.add.rectangle(22, 22, 236, 16, 0x44dd66).setOrigin(0);
    this.hpText = this.add.text(140, 22, '', { ...style, fontSize: '12px', color: '#0b1408', fontStyle: 'bold' }).setOrigin(0.5, 0);

    // XP
    this.add.rectangle(20, 46, 240, 10, 0x120a20).setOrigin(0).setStrokeStyle(1, 0x5a4a80);
    this.xpBar = this.add.rectangle(22, 48, 236, 6, 0x9b4dff).setOrigin(0);
    this.levelText = this.add.text(268, 40, '', style);

    this.moneyText = this.add.text(20, 66, '', { ...style, color: '#ffd84d' });
    this.scoreText = this.add.text(W - 20, 20, '', { ...style, fontSize: '17px', color: '#e8e0f8' }).setOrigin(1, 0);
    this.waveText = this.add.text(W - 20, 44, '', { ...style, color: '#b8a8dd' }).setOrigin(1, 0);
    this.remainText = this.add.text(W - 20, 66, '', { ...style, fontSize: '13px', color: '#8b7bb0' }).setOrigin(1, 0);

    // weapon slots
    for (let i = 0; i < 4; i++) {
      const x = 24 + i * 92;
      const box = this.add.rectangle(x, H - 26, 86, 34, 0x120a20, 0.85).setOrigin(0, 0.5).setStrokeStyle(1, 0x5a4a80);
      const label = this.add.text(x + 8, H - 26, '', { ...style, fontSize: '12px' }).setOrigin(0, 0.5);
      this.weaponSlots.push({ box, label });
    }
    this.ammoText = this.add.text(24 + 4 * 92 + 10, H - 26, '', { ...style, fontSize: '18px', color: '#ffe27a' }).setOrigin(0, 0.5);

    // wave banner
    this.banner = this.add
      .text(W / 2, H / 2 - 130, '', { fontFamily: 'Georgia, serif', fontSize: '42px', color: '#c22a2a', fontStyle: 'bold', stroke: '#000', strokeThickness: 5 })
      .setOrigin(0.5)
      .setVisible(false);
    this.bannerSub = this.add
      .text(W / 2, H / 2 - 88, '', { ...style, fontSize: '16px', color: '#b8a8dd' })
      .setOrigin(0.5)
      .setVisible(false);

    // boss bar
    this.bossName = this.add
      .text(W / 2, 26, '', { fontFamily: 'Georgia, serif', fontSize: '20px', color: '#ff5b6e', fontStyle: 'bold', stroke: '#000', strokeThickness: 4 })
      .setOrigin(0.5)
      .setVisible(false);
    this.bossBarBg = this.add.rectangle(W / 2, 48, 520, 16, 0x1a0510).setStrokeStyle(2, 0x8a2038).setVisible(false);
    this.bossBar = this.add.rectangle(W / 2 - 258, 48, 516, 12, 0xdd2244).setOrigin(0, 0.5).setVisible(false);

    this.add.text(W - 20, H - 16, 'WASD move · mouse aim · 1-4/wheel weapons · R reload · SPACE dash · B shop · M mute', {
      ...style,
      fontSize: '11px',
      color: '#66588a',
    }).setOrigin(1, 1);

    // events from GameScene
    const g = this.game_.events;
    g.on('intermission', (wave: number) => {
      this.banner.setText(`Wave ${wave} incoming...`).setVisible(true).setAlpha(1);
      this.bannerSub.setText('Press  B  to open the shop').setVisible(true);
    });
    g.on('wave-start', () => {
      this.bannerSub.setVisible(false);
      this.tweens.add({ targets: this.banner, alpha: 0, duration: 600, onComplete: () => this.banner.setVisible(false) });
    });
    g.on('wave-clear', (wave: number) => {
      this.banner.setText(`Wave ${wave} cleared!`).setVisible(true).setAlpha(1);
      this.tweens.add({ targets: this.banner, alpha: 0, duration: 900, delay: 900 });
    });
    g.on('boss-spawn', (name: string) => {
      this.bossName.setText(name).setVisible(true);
      this.bossBarBg.setVisible(true);
      this.bossBar.setVisible(true).width = 516;
    });
    g.on('boss-hp', (hp: number, max: number) => {
      this.bossBar.width = 516 * Phaser.Math.Clamp(hp / max, 0, 1);
    });
    g.on('boss-dead', () => {
      this.bossName.setVisible(false);
      this.bossBarBg.setVisible(false);
      this.bossBar.setVisible(false);
    });

    // the first intermission event fires before this scene exists
    if (this.game_.phase === 'intermission') {
      this.banner.setText(`Wave ${this.game_.waveNumber} incoming...`).setVisible(true).setAlpha(1);
      this.bannerSub.setText('Press  B  to open the shop').setVisible(true);
    }

    this.events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
      g.off('intermission');
      g.off('wave-start');
      g.off('wave-clear');
      g.off('boss-spawn');
      g.off('boss-hp');
      g.off('boss-dead');
    });
  }

  update() {
    const g = this.game_;
    if (!g.player) return;
    const p = g.player;

    // hp with green->yellow->red
    const frac = Phaser.Math.Clamp(p.hp / p.maxHp, 0, 1);
    this.hpBar.width = 236 * frac;
    const color = frac > 0.55 ? 0x44dd66 : frac > 0.25 ? 0xf0c030 : 0xe03535;
    this.hpBar.fillColor = color;
    this.hpText.setText(`${Math.ceil(p.hp)} / ${p.maxHp}`);

    const need = xpToNext(p.level);
    this.xpBar.width = p.level >= MAX_LEVEL ? 236 : 236 * Phaser.Math.Clamp(p.xp / need, 0, 1);
    this.levelText.setText(`Lv ${p.level}${p.level >= MAX_LEVEL ? ' MAX' : ''}`);
    this.moneyText.setText(`$ ${p.money}`);
    this.scoreText.setText(`Score ${g.stats.score}`);
    this.waveText.setText(`Wave ${g.waveNumber}/${WAVES.length}`);
    if (g.phase === 'active') {
      this.remainText.setText(`${Math.max(0, g.remainingCount)} monsters left`);
    } else if (g.phase === 'intermission') {
      const secs = Math.max(0, Math.ceil(g.intermissionTimer?.getRemainingSeconds() ?? 0));
      this.remainText.setText(`next wave in ${secs}s`);
    } else {
      this.remainText.setText('');
    }

    // weapons
    WEAPON_ORDER.forEach((id, i) => {
      const slot = this.weaponSlots[i];
      const owned = p.weapons.has(id);
      const selected = p.current === id;
      slot.box.setStrokeStyle(selected ? 2 : 1, selected ? 0xc077ff : owned ? 0x5a4a80 : 0x2a2240);
      slot.box.fillAlpha = selected ? 0.95 : 0.7;
      slot.label.setText(`${i + 1} ${WEAPONS[id].name}`);
      slot.label.setColor(selected ? '#e8ddff' : owned ? '#9b8cc0' : '#453a60');
    });
    const cfg = p.weaponCfg;
    if (cfg.magSize > 0) {
      this.ammoText.setText(p.isReloading ? `reloading ${Math.round(p.reloadProgress * 100)}%` : `${p.mag[cfg.id]} / ${cfg.magSize}`);
      this.ammoText.setColor(p.isReloading ? '#ff9a66' : p.mag[cfg.id] === 0 ? '#e03535' : '#ffe27a');
    } else {
      this.ammoText.setText('∞');
      this.ammoText.setColor('#8b7bb0');
    }
  }
}
