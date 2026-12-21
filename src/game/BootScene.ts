import Phaser from 'phaser';
import { PAGE_BACKGROUND, queueAllAssets } from './assets';
import { loadingStart, loadingStop, onPlatformMuteChange } from './crazygames';
import { continueLevel, readUnlockedLevel } from './menu';
import { registerSoundManager, setPlatformMuted } from './music';

export const BOOT_SCENE = 'BootScene';

const BAR_FILL = 0xf0c14a;
const BAR_TRACK = 0x3b200d;
const BAR_EDGE = 0xfff6dc;

/** Downloads every asset behind a progress bar, then opens the title menu. */
export class BootScene extends Phaser.Scene {
  private track!: Phaser.GameObjects.Graphics;
  private fill!: Phaser.GameObjects.Graphics;
  private label!: Phaser.GameObjects.Text;
  private percent!: Phaser.GameObjects.Text;
  private progress = 0;
  private pageBackground: Promise<void> = Promise.resolve();

  constructor() {
    super(BOOT_SCENE);
  }

  preload(): void {
    document.body.classList.add('booting');
    registerSoundManager(this);
    void onPlatformMuteChange(setPlatformMuted);
    void loadingStart();
    this.pageBackground = loadPageImage(PAGE_BACKGROUND);

    const textStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Arial Rounded MT Bold", "Trebuchet MS", sans-serif',
      color: '#fff6dc',
      stroke: '#5c2e0c',
    };
    this.track = this.add.graphics();
    this.fill = this.add.graphics();
    this.label = this.add.text(0, 0, 'Loading…', textStyle).setOrigin(0.5, 1);
    this.percent = this.add.text(0, 0, '0%', textStyle).setOrigin(0.5, 0);
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));

    this.load.on('progress', (value: number) => {
      this.progress = value;
      this.drawFill();
    });
    queueAllAssets(this);
  }

  create(): void {
    this.progress = 1;
    this.drawFill();
    this.pageBackground.then(() => {
      document.body.classList.remove('booting');
      void loadingStop();
      // CrazyGames' Full Launch tier requires landing directly in gameplay, so
      // we open on the player's current level rather than the title menu. The
      // menu is still reachable from the pause overlay and the level map.
      this.scene.start('GameScene', { level: continueLevel(readUnlockedLevel()) });
    });
  }

  private bar(): { x: number; y: number; width: number; height: number } {
    const width = Math.min(this.scale.width * 0.6, 560);
    const height = Math.max(14, Math.min(28, this.scale.height * 0.035));
    return {
      x: (this.scale.width - width) / 2,
      y: (this.scale.height - height) / 2,
      width,
      height,
    };
  }

  private layout = (): void => {
    const bar = this.bar();
    const radius = bar.height / 2;
    this.track.clear();
    this.track.fillStyle(BAR_TRACK, 0.9);
    this.track.fillRoundedRect(bar.x, bar.y, bar.width, bar.height, radius);
    this.track.lineStyle(Math.max(2, bar.height * 0.12), BAR_EDGE, 0.9);
    this.track.strokeRoundedRect(bar.x, bar.y, bar.width, bar.height, radius);

    const size = Math.round(Math.max(18, bar.height * 1.3));
    this.label
      .setFontSize(size)
      .setStroke('#5c2e0c', Math.max(3, size * 0.14))
      .setPosition(this.scale.width / 2, bar.y - bar.height * 0.8);
    this.percent
      .setFontSize(Math.round(size * 0.8))
      .setStroke('#5c2e0c', Math.max(3, size * 0.12))
      .setPosition(this.scale.width / 2, bar.y + bar.height * 1.6);
    this.drawFill();
  };

  private drawFill(): void {
    if (!this.fill?.active) {
      return;
    }
    const bar = this.bar();
    const inset = Math.max(3, bar.height * 0.18);
    const innerH = bar.height - inset * 2;
    const innerW = (bar.width - inset * 2) * Phaser.Math.Clamp(this.progress, 0, 1);
    this.fill.clear();
    if (innerW > 0) {
      this.fill.fillStyle(BAR_FILL, 1);
      this.fill.fillRoundedRect(
        bar.x + inset,
        bar.y + inset,
        Math.max(innerW, innerH),
        innerH,
        innerH / 2,
      );
    }
    this.percent.setText(`${Math.round(this.progress * 100)}%`);
  }
}

/** Resolves once the CSS background image is downloaded and decoded (or failed). */
function loadPageImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      (image.decode ? image.decode() : Promise.resolve()).then(
        () => resolve(),
        () => resolve(),
      );
    };
    image.onerror = () => resolve();
    image.src = url;
  });
}
