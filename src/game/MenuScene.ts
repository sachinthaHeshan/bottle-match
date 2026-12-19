import Phaser from 'phaser';
import type { BottleColor } from './types';
import { POINTER_CURSOR, useArrowCursor } from './cursors';
import {
  createMusicButton,
  isMusicMuted,
  layoutMusicButton,
  playBackgroundMusic,
  toggleMusicMuted,
} from './music';
import { stageFrame, type StageFrame } from './responsive';
import { addBottleShadow, sliceBottleSheet, useSharpTextures } from './sharpBottles';
import {
  LEVEL_MAP_SCENE,
  continueLevel,
  menuActions,
  readUnlockedLevel,
  sliceMenuButtons,
  type MenuAction,
} from './menu';

const SLOT_X = [295 / 1380, 558 / 1380, 821 / 1380, 1084 / 1380];
const TOP_SHELF_Y = 318 / 1140;
const BOTTOM_SHELF_Y = 748 / 1140;
const BOTTOM_BOTTLE_HEIGHT = 0.23;
const SHADOW_HEIGHT = BOTTOM_BOTTLE_HEIGHT * 0.94;
const LIP_TOP = 330;
const LIP_HEIGHT = 96;
const DISPLAY_ORDER: BottleColor[] = ['red', 'yellow', 'blue', 'green'];
const DIM_COLOR = 0x140c08;
const DIM_ALPHA = 0.4;

type MenuButton = Phaser.GameObjects.Image;

export class MenuScene extends Phaser.Scene {
  private rack!: Phaser.GameObjects.Image;
  private lip!: Phaser.GameObjects.Image;
  private title!: Phaser.GameObjects.Image;
  private cover!: Phaser.GameObjects.Image;
  private dim!: Phaser.GameObjects.Rectangle;
  private menuBottles: Phaser.GameObjects.Image[] = [];
  private shadows: Phaser.GameObjects.Image[] = [];
  private buttons: MenuButton[] = [];
  private settingsRoot!: Phaser.GameObjects.Container;
  private settingsBlocker!: Phaser.GameObjects.Rectangle;
  private settingsShield!: Phaser.GameObjects.Zone;
  private settingsPanel!: Phaser.GameObjects.Graphics;
  private settingsTitle!: Phaser.GameObjects.Text;
  private settingsLabel!: Phaser.GameObjects.Text;
  private settingsHint!: Phaser.GameObjects.Text;
  private settingsSound!: Phaser.GameObjects.Image;
  private pressed = false;
  private settingsOpen = false;

  constructor() {
    super('MenuScene');
  }

  preload(): void {
    this.load.image('title', 'images/title.png');
    this.load.image('sound', 'images/mute-unmute.png');
    this.load.audio('bg', 'audio/bg.mp3');
    this.load.image('rack', 'images/rack2.png');
    this.load.image('cover', 'images/Cover.png');
    this.load.image('bottles', 'images/bottles.png');
    this.load.image('bottle-shadow-src', 'images/bottle-shadow.png');
    this.load.image('menu-items', 'images/menu-items.png');
  }

  create(): void {
    this.pressed = false;
    this.settingsOpen = false;
    useArrowCursor(this);
    useSharpTextures(this);
    sliceBottleSheet(this);
    sliceMenuButtons(this);
    document.body.classList.add('menu-dim');

    this.rack = this.add.image(0, 0, 'rack', '__BASE').setDepth(2);
    this.lip = this.add.image(0, 0, 'rack').setDepth(6);
    this.addShelfLipFrame();

    this.menuBottles = DISPLAY_ORDER.map((color) =>
      this.add.image(0, 0, color).setOrigin(0.5, 1).setDepth(5),
    );

    this.cover = this.add.image(0, 0, 'cover').setDepth(4);
    addBottleShadow(this);
    this.shadows = DISPLAY_ORDER.map(() =>
      this.add.image(0, 0, 'bottle-shadow').setOrigin(0.5, 1).setDepth(5).setAlpha(0.88),
    );
    this.softenBackdrop();

    this.dim = this.add
      .rectangle(0, 0, 10, 10, DIM_COLOR, DIM_ALPHA)
      .setOrigin(0, 0)
      .setDepth(7);

    this.title = this.add.image(0, 0, 'title').setDepth(8);
    this.buttons = menuActions(readUnlockedLevel()).map((action) => this.makeButton(action));
    this.buildSettings();

    const music = createMusicButton(this);
    music.setDepth(40);
    playBackgroundMusic(this);
    this.layoutMenu();

    this.scale.on('resize', this.layoutMenu, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layoutMenu, this);
      document.body.classList.remove('menu-dim');
    });
  }

  private softenBackdrop(): void {
    for (const image of [this.rack, this.lip, this.cover, ...this.menuBottles, ...this.shadows]) {
      image.preFX?.addBlur(0, 1, 1, 1, 0xffffff, 4);
    }
  }

  private makeButton(action: MenuAction): MenuButton {
    const button = this.add.image(0, 0, `menu-${action}`).setDepth(9).setAlpha(0);
    button.setData('action', action);
    button.setData('ready', false);
    button.setData('hover', false);
    return button;
  }

  private playIntro(): void {
    this.buttons.forEach((button, index) => {
      if (button.getData('intro') || button.getData('ready') || !button.active) {
        return;
      }
      const homeY = button.getData('homeY') as number;
      const base = button.getData('baseScale') as number;
      if (!Number.isFinite(homeY) || !Number.isFinite(base)) {
        return;
      }
      button.setData('intro', true);
      button.setAlpha(0).setY(homeY + 36).setScale(base * 0.86);
      this.tweens.add({
        targets: button,
        alpha: 1,
        y: homeY,
        scale: base,
        delay: index * 170,
        duration: 340,
        ease: 'Back.out',
        onComplete: () => this.finishIntro(button),
      });
    });
  }

  private finishIntro(button: MenuButton): void {
    if (!button.active) {
      return;
    }
    button.setData('ready', true);
    button.setY(button.getData('homeY') as number);
    button.setScale(button.getData('baseScale') as number);
    button.setAlpha(1);
    this.bindButton(button);
  }

  private bindButton(button: MenuButton): void {
    if (button.getData('bound')) {
      return;
    }
    button.setData('bound', true);
    const hitW = button.width * 0.88;
    const hitH = button.height * 0.78;
    button.setInteractive({
      cursor: POINTER_CURSOR,
      hitArea: new Phaser.Geom.Rectangle(
        (button.width - hitW) / 2,
        (button.height - hitH) / 2,
        hitW,
        hitH,
      ),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
    });
    button.on('pointerover', () => this.hoverButton(button, true));
    button.on('pointerout', () => this.hoverButton(button, false));
    button.on('pointerdown', () => this.pressButton(button));
  }

  private hoverButton(button: MenuButton, over: boolean): void {
    if (this.pressed || this.settingsOpen || !button.getData('ready')) {
      return;
    }
    button.setData('hover', over);
    const base = button.getData('baseScale') as number;
    const homeY = button.getData('homeY') as number;
    const lift = button.height * base * 0.05;
    this.tweens.killTweensOf(button);
    this.tweens.add({
      targets: button,
      scale: over ? base * 1.06 : base,
      y: over ? homeY - lift : homeY,
      duration: over ? 160 : 140,
      ease: over ? 'Back.out' : 'Sine.out',
    });
  }

  private pressButton(button: MenuButton): void {
    if (this.pressed || this.settingsOpen || !button.getData('ready')) {
      return;
    }
    this.pressed = true;
    const action = button.getData('action') as MenuAction;
    const base = button.getData('baseScale') as number;
    this.buttons.forEach((item) => item.disableInteractive());
    this.tweens.killTweensOf(button);
    this.tweens.add({
      targets: button,
      scale: base * 0.92,
      duration: 80,
      yoyo: true,
      ease: 'Quad.out',
      onComplete: () => this.runAction(action),
    });
  }

  private runAction(action: MenuAction): void {
    if (action === 'continue') {
      this.scene.start('GameScene', { level: continueLevel(readUnlockedLevel()) });
      return;
    }
    if (action === 'new-game') {
      this.scene.start('GameScene', { level: 1 });
      return;
    }
    if (action === 'levels') {
      if (this.scene.get(LEVEL_MAP_SCENE)) {
        this.scene.start(LEVEL_MAP_SCENE);
        return;
      }
      this.releaseButtons();
      return;
    }
    this.openSettings();
  }

  private releaseButtons(): void {
    this.pressed = false;
    this.buttons.forEach((button) => {
      button.setData('hover', false);
      button.setY(button.getData('homeY') as number);
      button.setScale(button.getData('baseScale') as number);
      if (button.getData('ready')) {
        button.setInteractive();
      }
    });
  }

  private buildSettings(): void {
    this.settingsBlocker = this.add
      .rectangle(0, 0, 10, 10, 0x140c08, 0.45)
      .setOrigin(0, 0);
    this.settingsPanel = this.add.graphics();
    this.settingsShield = this.add.zone(0, 0, 10, 10);
    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Arial Rounded MT Bold", "Trebuchet MS", sans-serif',
      color: '#fff6dc',
      stroke: '#5c2e0c',
      strokeThickness: 6,
    };
    this.settingsTitle = this.add.text(0, 0, 'Settings', labelStyle).setOrigin(0.5);
    this.settingsLabel = this.add.text(0, 0, 'Sound', labelStyle).setOrigin(1, 0.5);
    this.settingsHint = this.add
      .text(0, 0, 'Tap outside to close', {
        fontFamily: '"Trebuchet MS", sans-serif',
        color: '#fff6dc',
      })
      .setOrigin(0.5);
    this.settingsSound = this.add
      .image(0, 0, 'sound', isMusicMuted() ? 'muted' : 'on')
      .setOrigin(0.5);
    this.settingsSound.on('pointerdown', () => {
      const muted = toggleMusicMuted(this);
      this.settingsSound.setFrame(muted ? 'muted' : 'on');
      this.tweens.killTweensOf(this.settingsSound);
      const rest = this.settingsSound.getData('baseScale') as number;
      this.settingsSound.setScale(rest);
      this.tweens.add({
        targets: this.settingsSound,
        scale: rest * 0.9,
        duration: 70,
        yoyo: true,
      });
    });
    this.settingsSound.on('pointerover', () => {
      const rest = this.settingsSound.getData('baseScale') as number;
      this.tweens.killTweensOf(this.settingsSound);
      this.tweens.add({
        targets: this.settingsSound,
        scale: rest * 1.08,
        duration: 120,
        ease: 'Back.out',
      });
    });
    this.settingsSound.on('pointerout', () => {
      const rest = this.settingsSound.getData('baseScale') as number;
      this.tweens.killTweensOf(this.settingsSound);
      this.tweens.add({
        targets: this.settingsSound,
        scale: rest,
        duration: 120,
        ease: 'Sine.out',
      });
    });
    this.settingsBlocker.on('pointerdown', () => this.closeSettings());

    this.settingsRoot = this.add
      .container(0, 0, [
        this.settingsBlocker,
        this.settingsPanel,
        this.settingsShield,
        this.settingsTitle,
        this.settingsLabel,
        this.settingsSound,
        this.settingsHint,
      ])
      .setDepth(30)
      .setVisible(false);
    this.setSettingsInput(false);
  }

  private setSettingsInput(on: boolean): void {
    if (on) {
      this.settingsBlocker.setInteractive();
      this.settingsShield.setInteractive();
      this.settingsSound.setInteractive({ cursor: POINTER_CURSOR });
      return;
    }
    this.settingsBlocker.disableInteractive();
    this.settingsShield.disableInteractive();
    this.settingsSound.disableInteractive();
  }

  private openSettings(): void {
    this.settingsOpen = true;
    this.buttons.forEach((button) => {
      button.disableInteractive();
      button.setData('hover', false);
      button.setScale(button.getData('baseScale') as number);
      button.setY(button.getData('homeY') as number);
    });
    this.settingsSound.setFrame(isMusicMuted() ? 'muted' : 'on');
    this.layoutSettings(stageFrame(this.scale.width, this.scale.height));
    this.settingsRoot.setVisible(true).setAlpha(0);
    this.setSettingsInput(true);
    this.tweens.add({
      targets: this.settingsRoot,
      alpha: 1,
      duration: 160,
      ease: 'Sine.out',
    });
  }

  private closeSettings(): void {
    if (!this.settingsOpen) {
      return;
    }
    this.settingsOpen = false;
    this.setSettingsInput(false);
    this.tweens.killTweensOf(this.settingsRoot);
    this.settingsRoot.setVisible(false);
    this.releaseButtons();
  }

  private layoutMenu = (): void => {
    if (!this.title?.active) {
      return;
    }
    const frame = stageFrame(this.scale.width, this.scale.height);
    layoutMusicButton(this);
    this.dim.setPosition(0, 0).setSize(frame.width, frame.height);

    const landscapePhone = !frame.portrait && frame.kind === 'phone';
    const titleScale = Math.min(
      (frame.portrait
        ? frame.width * 0.76
        : landscapePhone
          ? frame.width * 0.32
          : Math.min(frame.width * 0.34, frame.height * 0.62)) / this.title.width,
      (frame.height * (frame.portrait ? 0.13 : landscapePhone ? 0.11 : 0.16)) / this.title.height,
    );
    this.title.setScale(titleScale);
    const gap = frame.pad * (frame.portrait ? 1 : 0.65);
    const topLimit = frame.pad + this.title.displayHeight + gap;
    const bottomLimit = frame.height - frame.pad;
    const rackScale = Math.min(
      Math.max(48, bottomLimit - topLimit) / this.rack.height,
      (frame.width - frame.pad * 2) / this.rack.width,
    );
    this.rack.setScale(rackScale);
    this.title.setPosition(frame.centerX, frame.pad + this.title.displayHeight / 2);
    const rackTop = this.title.y + this.title.displayHeight / 2 + gap;
    const rackRoom = Math.max(this.rack.displayHeight, bottomLimit - rackTop);
    this.rack.setPosition(
      frame.centerX,
      rackTop + (rackRoom - this.rack.displayHeight) / 2 + this.rack.displayHeight / 2,
    );
    this.layoutMenuPieces();
    this.layoutButtons(frame);
    this.layoutSettings(frame);
  };

  private layoutButtons(frame: StageFrame): void {
    const count = this.buttons.length;
    if (count === 0) {
      return;
    }
    const gap = Math.max(10, frame.pad * 0.9);
    const titleBottom = this.title.y + this.title.displayHeight / 2;
    const areaTop = titleBottom + gap;
    const areaBottom = frame.height - frame.pad;
    const widestAspect = Math.max(...this.buttons.map((button) => button.width / button.height));
    const maxWidth = frame.portrait
      ? frame.width * 0.8
      : Math.min(frame.width * 0.48, frame.height * 0.92);
    let targetH = (Math.max(areaBottom - areaTop, targetFallback(frame)) - gap * (count - 1)) / count;
    if (targetH * widestAspect > maxWidth) {
      targetH = maxWidth / widestAspect;
    }
    targetH = Math.min(targetH, frame.height * (frame.portrait ? 0.16 : 0.2));
    const stackHeight = targetH * count + gap * (count - 1);
    const stackTop = areaTop + Math.max(0, (areaBottom - areaTop - stackHeight) / 2);

    this.buttons.forEach((button, index) => {
      const scale = targetH / button.height;
      const y = stackTop + targetH / 2 + index * (targetH + gap);
      button.setData('homeY', y);
      button.setData('baseScale', scale);
      button.setX(frame.centerX);
      if (button.getData('ready') && !button.getData('hover') && !this.pressed) {
        button.setY(y).setScale(scale).setAlpha(1);
      }
    });
    this.playIntro();
  }

  private layoutSettings(frame: StageFrame): void {
    const width = Math.min(frame.width * (frame.portrait ? 0.78 : 0.5), frame.height * 0.9);
    const height = Math.min(frame.height * 0.4, width * 0.7);
    const x = frame.centerX - width / 2;
    const y = (frame.height - height) / 2;
    const radius = Math.max(18, height * 0.1);
    const stroke = Math.max(6, height * 0.028);
    this.settingsBlocker.setPosition(0, 0).setSize(frame.width, frame.height);
    resizeHitArea(this.settingsBlocker, frame.width, frame.height);
    this.settingsPanel.clear();
    this.settingsPanel.fillStyle(0x6b3a16, 1);
    this.settingsPanel.fillRoundedRect(x, y, width, height, radius);
    this.settingsPanel.lineStyle(stroke, 0xf0c14a, 1);
    this.settingsPanel.strokeRoundedRect(x, y, width, height, radius);
    this.settingsShield.setPosition(frame.centerX, frame.height / 2).setSize(width, height);
    resizeHitArea(this.settingsShield, width, height);
    const titleSize = Math.round(height * 0.16);
    this.settingsTitle.setFontSize(titleSize).setPosition(frame.centerX, y + height * 0.28);
    this.settingsTitle.setStroke('#5c2e0c', Math.max(4, titleSize * 0.08));
    const rowY = y + height * 0.56;
    const soundScale = Math.min(frame.musicSize, height * 0.28) / this.settingsSound.height;
    this.settingsSound.setData('baseScale', soundScale);
    if (!this.tweens.isTweening(this.settingsSound)) {
      this.settingsSound.setScale(soundScale);
    }
    this.settingsSound.setPosition(frame.centerX + width * 0.12, rowY);
    this.settingsLabel.setFontSize(Math.round(height * 0.11));
    this.settingsLabel.setPosition(this.settingsSound.x - this.settingsSound.displayWidth * 0.72, rowY);
    this.settingsHint.setFontSize(Math.round(height * 0.075));
    this.settingsHint.setPosition(frame.centerX, y + height * 0.82);
  }

  private layoutMenuPieces(): void {
    const rack = this.rack;
    const rackScale = rack.scaleX;
    const lipCenter = LIP_TOP + LIP_HEIGHT / 2;
    this.lip
      .setPosition(rack.x, rack.y + (lipCenter - rack.height / 2) * rackScale)
      .setScale(rackScale);

    this.menuBottles.forEach((sprite, index) => {
      const point = this.slotPoint(rack, index, TOP_SHELF_Y);
      const art = this.textures.getFrame(DISPLAY_ORDER[index]);
      sprite.setPosition(point.x, point.y).setScale((rack.displayHeight * 0.26) / art.height);
    });

    this.cover.setScale((rack.displayWidth * 0.9) / this.cover.width);
    const topShelf = this.slotPoint(rack, 0, TOP_SHELF_Y).y;
    this.cover.setPosition(rack.x, topShelf + this.cover.displayHeight * 0.42);

    const shadowHeight = rack.displayHeight * SHADOW_HEIGHT;
    this.shadows.forEach((shadow, index) => {
      const bottom = this.slotPoint(rack, index, BOTTOM_SHELF_Y);
      shadow.setPosition(bottom.x, bottom.y).setScale(shadowHeight / shadow.height);
    });
  }

  private slotPoint(
    rack: Phaser.GameObjects.Image,
    index: number,
    yFrac: number,
  ): { x: number; y: number } {
    return {
      x: rack.x - rack.displayWidth / 2 + SLOT_X[index] * rack.displayWidth,
      y: rack.y - rack.displayHeight / 2 + yFrac * rack.displayHeight,
    };
  }

  private addShelfLipFrame(): void {
    const rackTexture = this.textures.get('rack');
    if (!rackTexture.has('lip')) {
      rackTexture.add('lip', 0, 0, LIP_TOP, this.rack.width, LIP_HEIGHT);
    }
    this.lip.setTexture('rack', 'lip');
  }
}

function targetFallback(frame: StageFrame): number {
  return frame.height * 0.45;
}

function resizeHitArea(
  object: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Zone,
  width: number,
  height: number,
): void {
  const hit = object.input?.hitArea;
  if (hit instanceof Phaser.Geom.Rectangle) {
    hit.setTo(0, 0, width, height);
  }
}
