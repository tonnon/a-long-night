import Phaser from 'phaser';
import { SHOP, WEAPONS } from '../config/balance';
import type { WeaponId } from '../config/types';
import type { AudioSystem } from '../systems/AudioSystem';
import type { GameScene } from './GameScene';

interface ShopData {
  game: GameScene;
}

/** Between-wave shop: weapons + medkit. Pauses the game scene. */
export class ShopScene extends Phaser.Scene {
  private game_!: GameScene;
  private audio!: AudioSystem;
  private moneyText!: Phaser.GameObjects.Text;
  private rows: { refresh: () => void }[] = [];

  constructor() {
    super('Shop');
  }

  create(data: ShopData) {
    this.game_ = data.game;
    this.audio = this.registry.get('audio') as AudioSystem;
    this.rows = [];
    const W = this.scale.width;
    const H = this.scale.height;

    this.add.rectangle(W / 2, H / 2, W, H, 0x050208, 0.8);
    const panel = this.add.rectangle(W / 2, H / 2, 640, 520, 0x120a20, 0.98).setStrokeStyle(2, 0x5a3a90);
    this.add
      .text(W / 2, H / 2 - 228, 'NIGHT MARKET', { fontFamily: 'Georgia, serif', fontSize: '34px', color: '#ffd84d', fontStyle: 'bold' })
      .setOrigin(0.5);
    this.moneyText = this.add
      .text(W / 2, H / 2 - 188, '', { fontFamily: 'monospace', fontSize: '18px', color: '#ffd84d' })
      .setOrigin(0.5);

    const items: { name: string; desc: string; price: () => number; owned: () => boolean; buy: () => void }[] = [];

    for (const id of ['handgun', 'shotgun', 'rifle'] as WeaponId[]) {
      const cfg = WEAPONS[id];
      const stats =
        id === 'handgun'
          ? `dmg ${cfg.damage} · ${cfg.fireRate}/s · mag ${cfg.magSize}`
          : id === 'shotgun'
            ? `${cfg.pellets}x${cfg.damage} dmg · ${cfg.fireRate}/s · mag ${cfg.magSize}`
            : `dmg ${cfg.damage} · ${cfg.fireRate}/s AUTO · mag ${cfg.magSize}`;
      items.push({
        name: cfg.name,
        desc: stats,
        price: () => cfg.price,
        owned: () => this.game_.player.weapons.has(id),
        buy: () => this.game_.player.acquire(id),
      });
    }
    items.push({
      name: 'Medkit',
      desc: `restore ${SHOP.medkitHeal} HP instantly`,
      price: () => SHOP.medkitPrice,
      owned: () => false,
      buy: () => this.game_.player.heal(SHOP.medkitHeal),
    });

    items.forEach((item, i) => {
      const y = H / 2 - 128 + i * 88;
      const row = this.add.rectangle(W / 2, y, 580, 74, 0x1a1030, 0.9).setStrokeStyle(1, 0x453a60);
      const name = this.add.text(W / 2 - 270, y - 20, item.name, { fontFamily: 'Georgia, serif', fontSize: '22px', color: '#e8ddff', fontStyle: 'bold' });
      this.add.text(W / 2 - 270, y + 8, item.desc, { fontFamily: 'monospace', fontSize: '13px', color: '#9b8cc0' });
      const priceText = this.add.text(W / 2 + 250, y, '', { fontFamily: 'monospace', fontSize: '18px', color: '#ffd84d' }).setOrigin(1, 0.5);

      const refresh = () => {
        const player = this.game_.player;
        if (item.owned()) {
          priceText.setText('OWNED').setColor('#5fae6e');
          row.setStrokeStyle(1, 0x2d4a35);
          name.setColor('#7a8a80');
        } else if (player.money < item.price()) {
          priceText.setText(`$ ${item.price()}`).setColor('#8a5555');
        } else {
          priceText.setText(`$ ${item.price()}`).setColor('#ffd84d');
        }
        this.moneyText.setText(`your gold: $ ${player.money}`);
      };
      refresh();
      this.rows.push({ refresh });

      row.setInteractive({ useHandCursor: true });
      row.on('pointerover', () => !item.owned() && row.setFillStyle(0x271845, 0.95));
      row.on('pointerout', () => row.setFillStyle(0x1a1030, 0.9));
      row.on('pointerdown', () => {
        const player = this.game_.player;
        if (item.owned() || player.money < item.price()) {
          this.audio.deny();
          return;
        }
        player.money -= item.price();
        item.buy();
        this.audio.buy();
        this.rows.forEach((r) => r.refresh());
      });
    });

    const close = this.add
      .text(W / 2, H / 2 + 230, '[ close — ESC / B ]', { fontFamily: 'monospace', fontSize: '16px', color: '#b8a8dd' })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    close.on('pointerover', () => close.setColor('#ffd84d'));
    close.on('pointerout', () => close.setColor('#b8a8dd'));
    const doClose = () => {
      this.scene.stop();
      this.scene.resume('Game');
    };
    close.on('pointerdown', doClose);
    this.input.keyboard!.on('keydown-ESC', doClose);
    this.input.keyboard!.on('keydown-B', doClose);
    panel.setInteractive(); // swallow clicks behind rows
  }
}
