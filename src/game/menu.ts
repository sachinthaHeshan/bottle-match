import type Phaser from 'phaser';
import { addSharpSlice } from './sharpBottles';
import { MAX_LEVEL } from './rack';

export const LEVEL_MAP_SCENE = 'LevelMapScene';
export const UNLOCK_KEY = 'bottle-match-unlocked';

/** Pixel size of images/menu-items.webp. */
export const MENU_SHEET = { width: 1536, height: 1024 };

export type MenuAction = 'continue' | 'new-game' | 'levels' | 'settings';

const FRAMES: Record<MenuAction, { x: number; y: number; w: number; h: number }> = {
  continue: { x: 295, y: 22, w: 939, h: 254 },
  'new-game': { x: 296, y: 289, w: 936, h: 240 },
  levels: { x: 306, y: 533, w: 917, h: 242 },
  settings: { x: 298, y: 777, w: 940, h: 233 },
};

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function menuFrame(action: MenuAction): { x: number; y: number; w: number; h: number } {
  return FRAMES[action];
}

/** Continue after level 2 is open. A fresh save still shows New game. */
export function menuActions(unlockedLevel: number): MenuAction[] {
  return [unlockedLevel > 1 ? 'continue' : 'new-game', 'levels', 'settings'];
}

export function continueLevel(unlockedLevel: number): number {
  return playableLevel(unlockedLevel);
}

export function readUnlockedLevel(storage: Store = browserStorage()): number {
  try {
    const raw = storage.getItem(UNLOCK_KEY);
    if (raw == null || raw === '') {
      return 1;
    }
    return playableLevel(Number(raw));
  } catch {
    return 1;
  }
}

/** Remember the furthest level the player may open. Later wins never lock earlier ones. */
export function noteLevelReached(level: number, storage: Store = browserStorage()): number {
  const next = Math.max(readUnlockedLevel(storage), playableLevel(level));
  try {
    storage.setItem(UNLOCK_KEY, String(next));
  } catch {
    // Storage can be blocked; this visit still keeps the in-memory result.
  }
  return next;
}

export const STARS_KEY = 'bottle-match-stars';

/** Best star count for each level, from level 1. A missing save is all zeros. */
export function readLevelStars(storage: Store = browserStorage()): number[] {
  const empty = blankStars();
  try {
    const raw = storage.getItem(STARS_KEY);
    if (raw == null || raw === '') {
      return empty;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return empty;
    }
    return empty.map((star, index) => Math.max(star, clampStars(parsed[index])));
  } catch {
    return empty;
  }
}

/** Keep the best score for a cleared level. A worse replay never removes stars. */
export function noteLevelStars(
  level: number,
  stars: number,
  storage: Store = browserStorage(),
): number[] {
  const next = readLevelStars(storage);
  const index = Math.floor(level) - 1;
  if (index >= 0 && index < MAX_LEVEL) {
    next[index] = Math.max(next[index], clampStars(stars));
    try {
      storage.setItem(STARS_KEY, JSON.stringify(next));
    } catch {
      // Storage can be blocked; this visit still keeps the in-memory result.
    }
  }
  return next;
}

function blankStars(): number[] {
  return Array.from({ length: MAX_LEVEL }, () => 0);
}

function clampStars(value: unknown): number {
  const whole = Math.floor(Number(value));
  if (!Number.isFinite(whole) || whole < 1) {
    return 0;
  }
  return Math.min(3, whole);
}

export function sliceMenuButtons(scene: Phaser.Scene): void {
  (Object.keys(FRAMES) as MenuAction[]).forEach((action) => {
    const frame = FRAMES[action];
    addSharpSlice(scene, 'menu-items', `menu-${action}`, frame.x, frame.y, frame.w, frame.h);
  });
}

function playableLevel(level: number): number {
  const whole = Math.floor(level);
  if (!Number.isFinite(whole) || whole < 1) {
    return 1;
  }
  return Math.min(MAX_LEVEL, whole);
}

function browserStorage(): Store {
  return localStorage;
}
