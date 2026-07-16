import Phaser from 'phaser';
import { DEPTH, WORLD } from '../config/balance';
import { hash2d } from './rng';

const DECAL_KEYS = ['decal-grass', 'decal-rock', 'decal-bones', 'decal-stain', 'decal-grass', 'decal-stain'];

/**
 * Infinite ground illusion: a screen-sized TileSprite whose tile offset
 * tracks the camera, plus deterministic decal chunks streamed in around
 * the player and culled when far away.
 */
export class GroundSystem {
  private tile: Phaser.GameObjects.TileSprite;
  private chunks = new Map<string, Phaser.GameObjects.Image[]>();

  constructor(private scene: Phaser.Scene) {
    this.tile = scene.add
      .tileSprite(0, 0, WORLD.width + 64, WORLD.height + 64, 'ground')
      .setOrigin(0)
      .setScrollFactor(0)
      .setPosition(-32, -32)
      .setDepth(DEPTH.ground);
  }

  update(px: number, py: number) {
    const cam = this.scene.cameras.main;
    this.tile.setTilePosition(cam.scrollX, cam.scrollY);

    const cs = WORLD.chunkSize;
    const cx = Math.floor(px / cs);
    const cy = Math.floor(py / cs);
    const range = 3; // 7x7 chunks covers the screen plus margin

    const needed = new Set<string>();
    for (let dx = -range; dx <= range; dx++) {
      for (let dy = -range; dy <= range; dy++) {
        const kx = cx + dx;
        const ky = cy + dy;
        const key = `${kx},${ky}`;
        needed.add(key);
        if (!this.chunks.has(key)) this.spawnChunk(kx, ky, key);
      }
    }
    for (const [key, sprites] of this.chunks) {
      if (!needed.has(key)) {
        sprites.forEach((s) => s.destroy());
        this.chunks.delete(key);
      }
    }
  }

  private spawnChunk(kx: number, ky: number, key: string) {
    const cs = WORLD.chunkSize;
    const sprites: Phaser.GameObjects.Image[] = [];
    const count = Math.floor(hash2d(kx, ky, 7) * (WORLD.decalsPerChunk + 1));
    for (let i = 0; i < count; i++) {
      const tex = DECAL_KEYS[Math.floor(hash2d(kx * 31 + i, ky * 17 + i, 11) * DECAL_KEYS.length)];
      const x = kx * cs + hash2d(kx + i, ky, 13) * cs;
      const y = ky * cs + hash2d(kx, ky + i, 17) * cs;
      const img = this.scene.add
        .image(x, y, tex)
        .setDepth(DEPTH.decals)
        .setAlpha(0.5 + hash2d(kx + i, ky + i, 19) * 0.4)
        .setAngle(hash2d(kx - i, ky, 23) * 360)
        .setScale(0.8 + hash2d(kx, ky - i, 29) * 0.7);
      sprites.push(img);
    }
    this.chunks.set(key, sprites);
  }

  destroy() {
    this.tile.destroy();
    for (const sprites of this.chunks.values()) sprites.forEach((s) => s.destroy());
    this.chunks.clear();
  }
}
