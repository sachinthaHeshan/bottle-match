import { describe, expect, it } from 'vitest';
import {
  MENU_SHEET,
  continueLevel,
  menuActions,
  menuFrame,
  noteLevelReached,
  noteLevelStars,
  readLevelStars,
  readUnlockedLevel,
} from './menu';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = { ...initial };
  return {
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null;
    },
    setItem(key: string, value: string) {
      values[key] = value;
    },
  };
}

describe('menuActions', () => {
  it('offers New game until a later level is unlocked', () => {
    expect(menuActions(1)).toEqual(['new-game', 'levels', 'settings']);
  });

  it('offers Continue once a later level is unlocked', () => {
    expect(menuActions(2)).toEqual(['continue', 'levels', 'settings']);
    expect(menuActions(7)).toEqual(['continue', 'levels', 'settings']);
  });
});

describe('level unlock', () => {
  it('starts on level 1 when nothing is saved', () => {
    expect(readUnlockedLevel(memoryStorage())).toBe(1);
    expect(continueLevel(1)).toBe(1);
  });

  it('remembers the furthest level and never moves backward', () => {
    const storage = memoryStorage();
    expect(noteLevelReached(2, storage)).toBe(2);
    expect(noteLevelReached(1, storage)).toBe(2);
    expect(readUnlockedLevel(storage)).toBe(2);
    expect(continueLevel(readUnlockedLevel(storage))).toBe(2);
  });

  it('stays on the last level after the final round', () => {
    const storage = memoryStorage();
    expect(noteLevelReached(8, storage)).toBe(7);
    expect(continueLevel(7)).toBe(7);
  });
});

describe('level stars', () => {
  it('starts with no stars saved', () => {
    expect(readLevelStars(memoryStorage())).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('keeps the best score and ignores a worse replay', () => {
    const storage = memoryStorage();
    expect(noteLevelStars(1, 2, storage)).toEqual([2, 0, 0, 0, 0, 0, 0]);
    expect(noteLevelStars(1, 1, storage)).toEqual([2, 0, 0, 0, 0, 0, 0]);
    expect(noteLevelStars(2, 3, storage)).toEqual([2, 3, 0, 0, 0, 0, 0]);
    expect(readLevelStars(storage)).toEqual([2, 3, 0, 0, 0, 0, 0]);
  });

  it('shows three stars once a level has earned all of them', () => {
    const storage = memoryStorage();
    expect(noteLevelStars(4, 5, storage)[3]).toBe(3);
  });

  it('ignores a broken save', () => {
    expect(readLevelStars(memoryStorage({ 'bottle-match-stars': 'nope' }))).toEqual([
      0, 0, 0, 0, 0, 0, 0,
    ]);
  });
});

describe('menuFrame', () => {
  it('crops each button inside the sheet without overlapping the next', () => {
    const frames = (['continue', 'new-game', 'levels', 'settings'] as const).map(menuFrame);
    for (const frame of frames) {
      expect(frame.x).toBeGreaterThanOrEqual(0);
      expect(frame.y).toBeGreaterThanOrEqual(0);
      expect(frame.x + frame.w).toBeLessThanOrEqual(MENU_SHEET.width);
      expect(frame.y + frame.h).toBeLessThanOrEqual(MENU_SHEET.height);
      expect(frame.w).toBeGreaterThan(800);
      expect(frame.h).toBeGreaterThan(200);
    }
    const bottoms = frames.map((frame) => frame.y + frame.h);
    expect(bottoms[0]).toBeLessThan(frames[1].y);
    expect(bottoms[1]).toBeLessThan(frames[2].y);
    expect(bottoms[2]).toBeLessThan(frames[3].y);
  });
});
