import { describe, expect, it } from 'vitest';
import {
  createHexagonPolygon,
  createLShapePolygon,
  createRectPolygon,
  ensureClockwise,
  extractUniqueWalls,
  getPlanBounds,
  getPolygonArea,
  getPolygonCentroid,
  getTotalPlanArea,
  isPointInPolygon,
  recenterRooms,
} from '../polygon';
import type { FloorPlanRoom, RoomFinishes } from '../../types/design';

const baseFinishes: RoomFinishes = {
  wallColor: '#F3F1EC',
  wallMaterial: 'plaster',
  floorColor: '#C4A57B',
  floorMaterial: 'oak',
  ceilingColor: '#FFFFFF',
};

describe('polygon & multi-room geometry helpers', () => {
  it('computes accurate areas for rectangle, L-shape, and hexagon rooms', () => {
    const rect = createRectPolygon(6, 4);
    expect(getPolygonArea(rect)).toBeCloseTo(24, 5);

    const lShape = createLShapePolygon(6, 4, 0.5, 0.5);
    // Removes top-right 3 × 2 = 6 m² quadrant from 24 m²
    expect(getPolygonArea(lShape)).toBeCloseTo(18, 5);

    const hex = createHexagonPolygon(4, 4);
    expect(hex).toHaveLength(6);
    expect(getPolygonArea(hex)).toBeGreaterThan(9);
    expect(getPolygonArea(hex)).toBeLessThan(12);
  });

  it('normalizes winding order to clockwise and checks point-in-polygon', () => {
    const ccw = createRectPolygon(4, 4).reverse();
    const cw = ensureClockwise(ccw);
    expect(cw).toHaveLength(4);
    expect(isPointInPolygon({ x: 0, z: 0 }, cw)).toBe(true);
    expect(isPointInPolygon({ x: 5, z: 0 }, cw)).toBe(false);

    // L-shape cutout corner (north-east) must be OUTSIDE the polygon
    const lShape = createLShapePolygon(6, 4, 0.5, 0.5);
    expect(isPointInPolygon({ x: -1, z: -1 }, lShape)).toBe(true);
    expect(isPointInPolygon({ x: 2, z: -1.5 }, lShape)).toBe(false);
  });

  it('merges shared interior wall between two connected rooms', () => {
    const rooms: FloorPlanRoom[] = [
      {
        id: 'living',
        name: 'Living Room',
        shape: 'rect',
        polygon: createRectPolygon(4, 4, -2, 0),
        finishes: baseFinishes,
      },
      {
        id: 'bedroom',
        name: 'Bedroom',
        shape: 'rect',
        polygon: createRectPolygon(4, 4, 2, 0),
        finishes: baseFinishes,
      },
    ];

    const walls = extractUniqueWalls(rooms);
    // 2 rectangles = 8 raw edges; 1 edge is shared -> 7 unique walls!
    expect(walls).toHaveLength(7);
    const sharedWalls = walls.filter((w) => w.shared);
    expect(sharedWalls).toHaveLength(1);
    expect(sharedWalls[0].roomIds).toEqual(['living', 'bedroom']);
    expect(getTotalPlanArea(rooms)).toBeCloseTo(32, 5);
  });

  it('computes combined bounds, centroid, and recentring', () => {
    const rooms: FloorPlanRoom[] = [
      {
        id: 'r1',
        name: 'Main',
        shape: 'rect',
        polygon: createRectPolygon(4, 4, 3, 2),
        finishes: baseFinishes,
      },
    ];
    const centered = recenterRooms(rooms);
    const bounds = getPlanBounds(centered.rooms);
    expect(bounds.cx).toBeCloseTo(0, 5);
    expect(bounds.cz).toBeCloseTo(0, 5);
    const centroid = getPolygonCentroid(centered.rooms[0].polygon);
    expect(centroid.x).toBeCloseTo(0, 5);
    expect(centroid.z).toBeCloseTo(0, 5);
  });
});
