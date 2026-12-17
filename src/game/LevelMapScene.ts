import Phaser from 'phaser';
import { ARROW_CURSOR, POINTER_CURSOR, useArrowCursor } from './cursors';
import {
  LEVEL_NODES,
  fitMap,
  lockDisplayWidth,
  placeLevelNodes,
  type MapRect,
  type PlacedNode,
} from './map';
import { LEVEL_MAP_SCENE, readLevelStars, readUnlockedLevel } from './menu';
import { createMenuButton, layoutMenuButton } from './menuButton';
import {
  createMusicButton,
  layoutMusicButton,
  playBackgroundMusic,
} from './music';
import { useSharpTextures } from './sharpBottles';

type LevelNode = {
  zone: Phaser.GameObjects.Zone;
  lock: Phaser.GameObjects.Image;
  stars: Phaser.GameObjects.Image[];
};

const BACKDROP = 0x000000;

export class LevelMapScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Rectangle;
  private mapImage!: Phaser.GameObjects.Image;
  private nodes: LevelNode[] = [];
  private leaving = false;

  constructor() {
    super(LEVEL_MAP_SCENE);
  }

  preload(): void {
    this.load.image('map', 'images/map2.png');
    this.load.image('lock', 'images/lock.png');
    this.load.image('star', 'images/star.png');
    this.load.image('menu-btn', 'images/menu-btn.png');
    this.load.image('sound', 'images/mute-unmute.png');
    this.load.audio('bg', 'audio/bg.mp3');
  }

  create(): void {
    useArrowCursor(this);
    useSharpTextures(this);
    this.leaving = false;
    document.body.classList.add('level-map');

    this.backdrop = this.add
      .rectangle(0, 0, 10, 10, BACKDROP, 1)
      .setOrigin(0, 0)
      .setDepth(0);
    this.mapImage = this.add.image(0, 0, 'map').setDepth(1);
    this.nodes = LEVEL_NODES.map(() => this.makeNode());
    createMenuButton(this, () => this.backToMenu());

    const music = createMusicButton(this);
    music.setDepth(40);
    playBackgroundMusic(this);
    this.layout();

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this);
      document.body.classList.remove('level-map');
    });
  }

  private makeNode(): LevelNode {
    const zone = this.add.zone(0, 0, 10, 10).setDepth(5);
    zone.on('pointerdown', () => {
      const level = zone.getData('level') as number;
      this.pressLevel(level);
    });
    const lock = this.add.image(0, 0, 'lock').setVisible(false).setDepth(6).setAlpha(0.55);
    const stars = [0, 1, 2].map(() =>
      this.add.image(0, 0, 'star').setOrigin(0.5).setVisible(false).setDepth(6),
    );
    return { zone, lock, stars };
  }

  private pressLevel(level: number): void {
    if (this.leaving) {
      return;
    }
    const placed = this.placedNodes().find((node) => node.level === level);
    if (!placed || placed.locked) {
      this.shakeLock(level);
      return;
    }
    this.leaving = true;
    this.scene.start('GameScene', { level });
  }

  private shakeLock(level: number): void {
    const widget = this.nodes[level - 1];
    if (!widget?.lock.visible) {
      return;
    }
    const home = widget.lock.getData('homeX') as number;
    this.tweens.killTweensOf(widget.lock);
    widget.lock.setX(home);
    this.tweens.add({
      targets: widget.lock,
      x: home + widget.lock.displayWidth * 0.06,
      duration: 45,
      yoyo: true,
      repeat: 3,
    });
  }

  private backToMenu(): void {
    if (this.leaving) {
      return;
    }
    this.leaving = true;
    this.scene.start('MenuScene');
  }

  private placedNodes(): PlacedNode[] {
    return placeLevelNodes(fitMap(this.scale.width, this.scale.height), readUnlockedLevel(), readLevelStars());
  }

  private layout = (): void => {
    if (!this.mapImage?.active) {
      return;
    }
    const map = fitMap(this.scale.width, this.scale.height);
    this.backdrop.setPosition(-4, -4).setSize(this.scale.width + 8, this.scale.height + 8);
    this.placeImage(this.mapImage, map);

    const placed = placeLevelNodes(map, readUnlockedLevel(), readLevelStars());
    placed.forEach((node, index) => this.layoutNode(this.nodes[index], node));
    layoutMenuButton(this);
    layoutMusicButton(this);
  };

  private placeImage(image: Phaser.GameObjects.Image, rect: MapRect): void {
    image
      .setDisplaySize(rect.width, rect.height)
      .setPosition(rect.x + rect.width / 2, rect.y + rect.height / 2);
  }

  private layoutNode(widget: LevelNode, node: PlacedNode): void {
    const diameter = node.radius * 2;
    widget.zone.setPosition(node.x, node.y).setSize(diameter, diameter);
    widget.zone.setData('level', node.level);
    const circle = new Phaser.Geom.Circle(node.radius, node.radius, node.radius);
    if (!widget.zone.input) {
      widget.zone.setInteractive({
        hitArea: circle,
        hitAreaCallback: Phaser.Geom.Circle.Contains,
        cursor: node.locked ? ARROW_CURSOR : POINTER_CURSOR,
      });
    } else {
      widget.zone.input.hitArea = circle;
      widget.zone.input.cursor = node.locked ? ARROW_CURSOR : POINTER_CURSOR;
    }

    this.tweens.killTweensOf(widget.lock);
    const lockWidth = lockDisplayWidth(node.radius);
    widget.lock
      .setVisible(node.locked)
      .setPosition(node.x, node.y)
      .setData('homeX', node.x)
      .setDisplaySize(lockWidth, lockWidth * (widget.lock.height / widget.lock.width));

    widget.stars.forEach((star, index) => {
      const point = node.starPoints[index];
      if (!point) {
        star.setVisible(false);
        return;
      }
      star
        .setVisible(true)
        .setPosition(point.x, point.y)
        .setDisplaySize(point.size, point.size * (star.height / star.width));
    });
  }
}
