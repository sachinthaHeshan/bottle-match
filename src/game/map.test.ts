import { describe, expect, it } from 'vitest';
import { LEVEL_NODES, MAP_SIZE, fitMap, placeLevelNodes } from './map';

describe('fitMap', () => {
  it('keeps the whole map inside a wide view', () => {
    const map = fitMap(1600, 800);
    expect(map.height).toBeCloseTo(800);
    expect(map.width).toBeLessThan(1600);
    expect(map.x).toBeGreaterThan(0);
    expect(map.y).toBeCloseTo(0);
  });

  it('keeps the whole map inside a tall view', () => {
    const map = fitMap(800, 900);
    expect(map.width).toBeCloseTo(800);
    expect(map.height).toBeLessThan(900);
    expect(map.y).toBeGreaterThan(0);
  });

  it('keeps the framed artwork in proportion', () => {
    const map = fitMap(1400, 800);
    expect(map.width / map.height).toBeCloseTo(MAP_SIZE.width / MAP_SIZE.height);
    const nodes = placeLevelNodes(map, 7, [3, 3, 3, 3, 3, 3, 3]);
    for (const node of nodes) {
      expect(node.x - node.radius).toBeGreaterThanOrEqual(map.x - 1);
      expect(node.x + node.radius).toBeLessThanOrEqual(map.x + map.width + 1);
      expect(node.y - node.radius).toBeGreaterThanOrEqual(map.y - 1);
      expect(node.y + node.radius).toBeLessThanOrEqual(map.y + map.height + 1);
    }
  });
});

describe('placeLevelNodes', () => {
  const map = fitMap(1536, 1024);

  it('has one node for every level on the artwork', () => {
    expect(LEVEL_NODES.map((node) => node.level)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const node of LEVEL_NODES) {
      expect(node.x).toBeGreaterThan(0);
      expect(node.x).toBeLessThan(1);
      expect(node.y).toBeGreaterThan(0);
      expect(node.y).toBeLessThan(1);
    }
  });

  it('locks only the levels the player has not opened', () => {
    const nodes = placeLevelNodes(map, 3, [3, 2, 0, 0, 0, 0, 0]);
    expect(nodes.map((node) => node.locked)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
  });

  it('puts the earned stars under each badge, three when the level is perfect', () => {
    const nodes = placeLevelNodes(map, 4, [3, 1, 2, 0, 0, 0, 0]);
    expect(nodes.map((node) => node.stars)).toEqual([3, 1, 2, 0, 0, 0, 0]);
    const perfect = nodes[0];
    expect(perfect.starPoints).toHaveLength(3);
    expect(perfect.starPoints[0].x).toBeLessThan(perfect.x);
    expect(perfect.starPoints[2].x).toBeGreaterThan(perfect.x);
    for (const star of perfect.starPoints) {
      expect(star.y).toBeGreaterThan(perfect.y + perfect.radius * 0.9);
    }
    expect(nodes[1].starPoints).toHaveLength(1);
    expect(nodes[1].starPoints[0].x).toBeCloseTo(nodes[1].x);
    expect(nodes[3].starPoints).toHaveLength(0);
  });
});
