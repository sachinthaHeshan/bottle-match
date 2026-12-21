import { MAX_LEVEL } from './rack';

/** Pixel size of images/map2.webp. Badge centers were measured on this image. */
export const MAP_SIZE = { width: 1535, height: 1024 };

/** Gold-rim radius of a level badge, as a fraction of the map width. */
export const BADGE_RADIUS = 48 / MAP_SIZE.width;

/**
 * Center of each numbered badge on images/map2.webp, as fractions of the image.
 * Level 1 is the cottage, then the path climbs to the castle at level 7.
 */
export const LEVEL_NODES: readonly { level: number; x: number; y: number }[] = [
  { level: 1, x: 283 / MAP_SIZE.width, y: 733 / MAP_SIZE.height },
  { level: 2, x: 649 / MAP_SIZE.width, y: 686 / MAP_SIZE.height },
  { level: 3, x: 366 / MAP_SIZE.width, y: 378 / MAP_SIZE.height },
  { level: 4, x: 707 / MAP_SIZE.width, y: 381 / MAP_SIZE.height },
  { level: 5, x: 904 / MAP_SIZE.width, y: 246 / MAP_SIZE.height },
  { level: 6, x: 1175 / MAP_SIZE.width, y: 515 / MAP_SIZE.height },
  { level: 7, x: 1265 / MAP_SIZE.width, y: 290 / MAP_SIZE.height },
];

export type MapRect = { x: number; y: number; width: number; height: number };

export type StarPoint = { x: number; y: number; size: number };

export type PlacedNode = {
  level: number;
  x: number;
  y: number;
  radius: number;
  locked: boolean;
  stars: number;
  starPoints: StarPoint[];
};

/** Fit the whole framed map inside the view without stretching it. */
export function fitMap(viewWidth: number, viewHeight: number): MapRect {
  const aspect = MAP_SIZE.width / MAP_SIZE.height;
  const viewAspect = viewWidth / Math.max(1, viewHeight);
  const width = viewAspect > aspect ? viewHeight * aspect : viewWidth;
  const height = width / aspect;
  return {
    x: (viewWidth - width) / 2,
    y: (viewHeight - height) / 2,
    width,
    height,
  };
}

/** Display width of images/lock.webp so the padlock covers the badge. */
export function lockDisplayWidth(radius: number): number {
  return radius * 2 * 1.42;
}

/**
 * Place locks and earned stars on the map.
 * A level at or below `unlockedLevel` can be played. Stars are the best score, up to 3.
 */
export function placeLevelNodes(
  map: MapRect,
  unlockedLevel: number,
  stars: readonly number[],
): PlacedNode[] {
  const openThrough = Math.min(MAX_LEVEL, Math.max(1, Math.floor(unlockedLevel) || 1));
  return LEVEL_NODES.map((node) => {
    const x = map.x + node.x * map.width;
    const y = map.y + node.y * map.height;
    const radius = map.width * BADGE_RADIUS;
    const earned = shownStars(stars[node.level - 1]);
    return {
      level: node.level,
      x,
      y,
      radius,
      locked: node.level > openThrough,
      stars: earned,
      starPoints: starRow(x, y, radius, earned),
    };
  });
}

function shownStars(value: number | undefined): number {
  const whole = Math.floor(value ?? 0);
  if (!Number.isFinite(whole) || whole < 1) {
    return 0;
  }
  return Math.min(3, whole);
}

function starRow(x: number, y: number, radius: number, count: number): StarPoint[] {
  if (count <= 0) {
    return [];
  }
  const size = radius * 0.62;
  const gap = size * 0.12;
  const span = count * size + (count - 1) * gap;
  const left = x - span / 2 + size / 2;
  const starY = y + radius * 0.82 + size / 2;
  return Array.from({ length: count }, (_, index) => ({
    x: left + index * (size + gap),
    y: starY,
    size,
  }));
}
