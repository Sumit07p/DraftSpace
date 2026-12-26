import { describe, expect, it } from 'vitest';
import {
  clampItemToRoom,
  degreesToRadians,
  findClearSpotForItem,
  getOverlappingItemIds,
  getRotatedExtents,
  itemsOverlap,
  radiansToDegrees,
  snapItemPosition,
} from '../furniture';
import type { FurnitureItem } from '../../types/design';

const sampleRoom = { length: 5, width: 4, height: 2.8 };

function makeItem(overrides: Partial<FurnitureItem> = {}): FurnitureItem {
  return {
    id: 'item-1',
    catalogId: 'sofa-3-seater',
    name: 'Sofa',
    x: 0,
    z: 0,
    rotationY: 0,
    width: 2.0,
    depth: 1.0,
    height: 0.8,
    color: '#6E7F8A',
    ...overrides,
  };
}

describe('furniture geometry helpers', () => {
  it('computes rotated bounding extents accurately', () => {
    const straight = getRotatedExtents(2, 1, 0);
    expect(straight.halfW).toBeCloseTo(1, 6);
    expect(straight.halfD).toBeCloseTo(0.5, 6);

    const quarter = getRotatedExtents(2, 1, Math.PI / 2);
    expect(quarter.halfW).toBeCloseTo(0.5, 6);
    expect(quarter.halfD).toBeCloseTo(1, 6);
  });

  it('keeps items strictly inside the room including when rotated', () => {
    const farItem = makeItem({ x: 10, z: -10 });
    const clamped = clampItemToRoom(farItem, sampleRoom);
    expect(clamped.x).toBeCloseTo(1.5, 6); // 2.5 - 1.0
    expect(clamped.z).toBeCloseTo(-1.5, 6); // -2.0 + 0.5

    const rotated = clampItemToRoom(
      makeItem({ x: 10, z: 10, rotationY: Math.PI / 2 }),
      sampleRoom,
    );
    expect(rotated.x).toBeCloseTo(2.0, 6); // 2.5 - 0.5
    expect(rotated.z).toBeCloseTo(1.0, 6); // 2.0 - 1.0
  });

  it('snaps to grid and magnetically snaps flush to nearby walls', () => {
    const gridSnapped = snapItemPosition(
      makeItem({ x: 0.24, z: -0.36 }),
      sampleRoom,
      { snapToGrid: true, snapToWalls: false },
    );
    expect(gridSnapped.x).toBeCloseTo(0.2, 6);
    expect(gridSnapped.z).toBeCloseTo(-0.4, 6);

    // Near east wall (maxX = 1.5)
    const wallSnapped = snapItemPosition(
      makeItem({ x: 1.38, z: 0 }),
      sampleRoom,
      { snapToGrid: true, snapToWalls: true },
    );
    expect(wallSnapped.x).toBeCloseTo(1.5, 6);
  });

  it('detects overlapping items accurately including rotated boxes', () => {
    const a = makeItem({ id: 'a', x: 0, z: 0, width: 2, depth: 1 });
    const b = makeItem({ id: 'b', x: 1.2, z: 0, width: 1, depth: 1 });
    const c = makeItem({ id: 'c', x: 2.0, z: 0, width: 1, depth: 1 });

    expect(itemsOverlap(a, b)).toBe(true);
    expect(itemsOverlap(a, c)).toBe(false);

    // In Three.js Y-rotation, +45° maps local (+1, 0) to (+0.707, -0.707)
    const rotA = makeItem({
      id: 'ra',
      x: 0,
      z: 0,
      width: 2,
      depth: 0.6,
      rotationY: Math.PI / 4,
    });
    const hitCorner = makeItem({ id: 'rb-hit', x: 0.85, z: -0.85, width: 0.6, depth: 0.6 });
    const missCorner = makeItem({ id: 'rb-miss', x: 0.85, z: 0.85, width: 0.6, depth: 0.6 });
    expect(itemsOverlap(rotA, hitCorner)).toBe(true);
    expect(itemsOverlap(rotA, missCorner)).toBe(false);
  });

  it('ignores rugs when reporting overlapping solid items', () => {
    const rug = makeItem({
      id: 'rug',
      catalogId: 'area-rug',
      x: 0,
      z: 0,
      width: 3,
      depth: 2,
      height: 0.02,
    });
    const sofa = makeItem({ id: 'sofa', x: 0, z: 0, width: 2, depth: 0.9, height: 0.8 });
    const table = makeItem({ id: 'table', x: 0, z: 0.3, width: 1, depth: 0.6, height: 0.4 });

    const onlyRug = getOverlappingItemIds([rug, sofa], (cid) => cid === 'area-rug');
    expect(onlyRug.size).toBe(0);

    const withTable = getOverlappingItemIds(
      [rug, sofa, table],
      (cid) => cid === 'area-rug',
    );
    expect(withTable.has('sofa')).toBe(true);
    expect(withTable.has('table')).toBe(true);
    expect(withTable.has('rug')).toBe(false);
  });

  it('finds a non-overlapping spot when placing multiple items', () => {
    const first = makeItem({ id: 'a', x: 0, z: 0, width: 1.5, depth: 1 });
    const spot = findClearSpotForItem(1, 0.8, sampleRoom, [first]);
    const second = makeItem({ id: 'b', x: spot.x, z: spot.z, width: 1, depth: 0.8 });
    expect(itemsOverlap(first, second)).toBe(false);
  });

  it('converts angles cleanly between degrees and radians', () => {
    expect(radiansToDegrees(degreesToRadians(90))).toBe(90);
    expect(radiansToDegrees(degreesToRadians(-90))).toBe(270);
  });
});
