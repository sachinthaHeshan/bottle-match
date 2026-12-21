import type Phaser from 'phaser';
import pageBackgroundUrl from '../../images/bg2.webp';
import titlePng from '../../images/title.webp';
import soundPng from '../../images/mute-unmute.webp';
import rackPng from '../../images/rack2.webp';
import coverPng from '../../images/Cover.webp';
import bottlesPng from '../../images/bottles.webp';
import bottleShadowSrcPng from '../../images/bottle-shadow.webp';
import menuItemsPng from '../../images/menu-items.webp';
import menuBtnPng from '../../images/menu-btn.webp';
import pauseBtnPng from '../../images/pause-btn.webp';
import victoryPng from '../../images/victory-5.webp';
import continuePng from '../../images/continue-button.webp';
import starPng from '../../images/star.webp';
import tapBottlePng from '../../images/tap-a-bottle-tooltip.webp';
import tapSwapPng from '../../images/Tap Another to Swap Bottle.webp';
import numbersPng from '../../images/numbers.webp';
import correctPng from '../../images/correct.webp';
import levelsPng from '../../images/levels.webp';
import timeMovesPng from '../../images/time-moves.webp';
import mapPng from '../../images/map2.webp';
import lockPng from '../../images/lock.webp';
import bgAudio from '../../audio/bg.mp3';
import tapAudio from '../../audio/tap.wav';
import swapAudio from '../../audio/swap.wav';
import victoryAudio from '../../audio/victory.mp3';

/**
 * Every image the game uses, keyed the way the scenes look them up.
 * Imported (not public/ URLs) so the bundler can inline them for the single-file build.
 */
export const IMAGES: Readonly<Record<string, string>> = {
  title: titlePng,
  sound: soundPng,
  rack: rackPng,
  cover: coverPng,
  bottles: bottlesPng,
  'bottle-shadow-src': bottleShadowSrcPng,
  'menu-items': menuItemsPng,
  'menu-btn': menuBtnPng,
  'pause-btn': pauseBtnPng,
  victory: victoryPng,
  continue: continuePng,
  star: starPng,
  'tap-bottle': tapBottlePng,
  'tap-swap': tapSwapPng,
  numbers: numbersPng,
  correct: correctPng,
  levels: levelsPng,
  'time-moves': timeMovesPng,
  map: mapPng,
  lock: lockPng,
};

export const AUDIO: Readonly<Record<string, string>> = {
  bg: bgAudio,
  tap: tapAudio,
  swap: swapAudio,
  victory: victoryAudio,
};

/** Page background painted by CSS behind the canvas (same bundled URL style.css uses). */
export const PAGE_BACKGROUND = pageBackgroundUrl;

/**
 * Queue everything. Keys already in the cache are skipped by Phaser, so scenes
 * can call this from preload() as a safety net at no cost.
 */
export function queueAllAssets(scene: Phaser.Scene): void {
  for (const [key, url] of Object.entries(IMAGES)) {
    if (!scene.textures.exists(key)) {
      scene.load.image(key, url);
    }
  }
  for (const [key, url] of Object.entries(AUDIO)) {
    if (!scene.cache.audio.exists(key)) {
      scene.load.audio(key, url);
    }
  }
}
