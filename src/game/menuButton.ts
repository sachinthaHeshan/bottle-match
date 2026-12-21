import Phaser from 'phaser';
import { POINTER_CURSOR } from './cursors';
import { stageFrame } from './responsive';

/** Opaque pixels of images/menu-btn.webp. The file has empty padding around the pill. */
const ART = { x: 50, y: 166, contentWidth: 1660, contentHeight: 551 };

const buttons = new WeakMap<Phaser.Scene, Phaser.GameObjects.Image>();

export function createMenuButton(
  scene: Phaser.Scene,
  onPress: () => void,
): Phaser.GameObjects.Image {
  const button = scene.add.image(0, 0, 'menu-btn').setOrigin(0, 0).setDepth(40);
  buttons.set(scene, button);
  layoutMenuButton(scene);
  button.setInteractive({
    cursor: POINTER_CURSOR,
    hitArea: new Phaser.Geom.Rectangle(ART.x, ART.y, ART.contentWidth, ART.contentHeight),
    hitAreaCallback: Phaser.Geom.Rectangle.Contains,
  });

  button.on('pointerover', () => {
    if (button.getData('pressed')) {
      return;
    }
    button.setScale((button.getData('base') as number) * 1.04);
  });
  button.on('pointerout', () => {
    if (button.getData('pressed')) {
      return;
    }
    button.setScale(button.getData('base') as number);
  });
  button.on('pointerdown', () => {
    if (button.getData('pressed')) {
      return;
    }
    button.setData('pressed', true);
    button.disableInteractive();
    const base = button.getData('base') as number;
    scene.tweens.killTweensOf(button);
    scene.tweens.add({
      targets: button,
      scale: base * 0.94,
      duration: 70,
      yoyo: true,
      onComplete: () => onPress(),
    });
  });
  return button;
}

/**
 * Places the pill in the top-left, the same height as the sound button.
 * `maxRight` keeps it out of a map opening when the screen is narrow.
 */
export function layoutMenuButton(scene: Phaser.Scene, maxRight?: number): void {
  const button = buttons.get(scene);
  if (!button?.active) {
    return;
  }
  const frame = stageFrame(scene.scale.width, scene.scale.height);
  let scale = frame.musicSize / ART.contentHeight;
  if (maxRight !== undefined) {
    const room = maxRight - frame.pad;
    const fitted = room / ART.contentWidth;
    if (fitted < scale) {
      scale = Math.max(fitted, frame.musicSize * 0.62 / ART.contentHeight);
    }
  }
  button.setData('base', scale);
  button.setScale(scale);
  button.setPosition(frame.pad - ART.x * scale, frame.pad - ART.y * scale);
}
