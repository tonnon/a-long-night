import Phaser from 'phaser';
import { generateTextures } from '../systems/textures';
import { AudioSystem } from '../systems/AudioSystem';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    this.load.json('manifest', 'sprites/gen/manifest.json');
  }

  create() {
    generateTextures(this);
    this.registry.set('audio', new AudioSystem());
    this.scene.start('Preload');
  }
}
