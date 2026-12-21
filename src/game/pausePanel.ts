import Phaser from 'phaser';
import { POINTER_CURSOR } from './cursors';
import { stageFrame } from './responsive';

/** Opaque pixels of images/pause-btn.webp. */
const PAUSE = { x: 353, y: 96, width: 814, height: 835 };

/** Opaque pixels of images/menu-btn.webp. */
const MENU = { x: 50, y: 166, width: 1660, height: 551 };

export type PausePanel = {
  layout: () => void;
  show: () => void;
  hide: () => void;
  /** Hides the corner button while a victory screen is up. */
  setAvailable: (available: boolean) => void;
};

export function createPausePanel(
  scene: Phaser.Scene,
  actions: { pause: () => void; resume: () => void; menu: () => void },
): PausePanel {
  const dim = scene.add
    .rectangle(0, 0, 10, 10, 0x140c08, 0.62)
    .setOrigin(0, 0)
    .setDepth(30)
    .setVisible(false);
  const pause = scene.add.image(0, 0, 'pause-btn').setOrigin(0, 0).setDepth(40);
  const resume = scene.add
    .image(0, 0, 'menu-continue')
    .setOrigin(0.5)
    .setDepth(32)
    .setVisible(false);
  const menu = scene.add
    .image(0, 0, 'menu-btn')
    .setOrigin(0, 0)
    .setDepth(32)
    .setVisible(false);

  let open = false;
  let available = true;
  /** Set once Menu is pressed: the scene is about to change, so ignore every other press. */
  let leaving = false;

  const arm = (
    button: Phaser.GameObjects.Image,
    run: () => void,
    hit?: Phaser.Geom.Rectangle,
  ) => {
    button.setInteractive(
      hit
        ? { cursor: POINTER_CURSOR, hitArea: hit, hitAreaCallback: Phaser.Geom.Rectangle.Contains }
        : { cursor: POINTER_CURSOR },
    );
    const rest = () => button.setScale(button.getData('base') as number);
    button.on('pointerover', () => {
      if (!leaving) {
        button.setScale((button.getData('base') as number) * 1.04);
      }
    });
    button.on('pointerout', () => {
      if (!leaving) {
        rest();
      }
    });
    button.on('pointerdown', () => {
      if (leaving || !button.visible) {
        return;
      }
      scene.tweens.killTweensOf(button);
      button.setScale((button.getData('base') as number) * 0.94);
      // Spring back even if the press is ignored, so the button never stays squashed.
      scene.time.delayedCall(90, () => {
        if (button.active && !leaving) {
          rest();
        }
      });
      run();
    });
  };

  arm(
    pause,
    () => {
      if (available && !open) {
        actions.pause();
      }
    },
    new Phaser.Geom.Rectangle(PAUSE.x, PAUSE.y, PAUSE.width, PAUSE.height),
  );
  arm(resume, () => {
    if (open) {
      actions.resume();
    }
  });
  arm(
    menu,
    () => {
      if (!open) {
        return;
      }
      leaving = true;
      actions.menu();
    },
    new Phaser.Geom.Rectangle(MENU.x, MENU.y, MENU.width, MENU.height),
  );

  const placePause = () => {
    const frame = stageFrame(scene.scale.width, scene.scale.height);
    const scale = frame.musicSize / PAUSE.height;
    pause.setData('base', scale);
    pause.setScale(scale);
    pause.setPosition(frame.pad - PAUSE.x * scale, frame.pad - PAUSE.y * scale);
    pause.setVisible(available && !open);
  };

  const placeChoices = () => {
    const width = scene.scale.width;
    const height = scene.scale.height;
    dim.setPosition(0, 0).setSize(width, height);
    const buttonWidth = Math.min(width * 0.42, height * 0.62);
    const gap = Math.max(16, height * 0.03);
    const resumeScale = buttonWidth / resume.width;
    const menuScale = buttonWidth / MENU.width;
    const resumeHeight = resume.height * resumeScale;
    const menuHeight = MENU.height * menuScale;
    const total = resumeHeight + gap + menuHeight;
    const top = (height - total) / 2;
    resume.setData('base', resumeScale).setScale(resumeScale);
    resume.setPosition(width / 2, top + resumeHeight / 2);
    menu.setData('base', menuScale).setScale(menuScale);
    menu.setPosition(
      width / 2 - (MENU.x + MENU.width / 2) * menuScale,
      top + resumeHeight + gap - MENU.y * menuScale,
    );
  };

  return {
    layout: () => {
      placePause();
      if (open) {
        placeChoices();
      }
    },
    show: () => {
      open = true;
      placePause();
      placeChoices();
      dim.setVisible(true).setAlpha(0);
      resume.setVisible(true).setAlpha(0);
      menu.setVisible(true).setAlpha(0);
      scene.tweens.add({ targets: [dim, resume, menu], alpha: 1, duration: 160 });
    },
    hide: () => {
      open = false;
      scene.tweens.killTweensOf([dim, resume, menu]);
      dim.setVisible(false);
      resume.setVisible(false).setAlpha(1);
      menu.setVisible(false).setAlpha(1);
      placePause();
    },
    setAvailable: (next) => {
      available = next;
      if (!next) {
        open = false;
        dim.setVisible(false);
        resume.setVisible(false);
        menu.setVisible(false);
      }
      placePause();
    },
  };
}
