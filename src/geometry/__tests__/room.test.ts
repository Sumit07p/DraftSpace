import { describe, expect, it } from 'vitest';
import {
  clampDimension,
  getAllWallSegments,
  getRoomArea,
  getRoomBounds,
  getRoomVolume,
  getWallSegment,
  ROOM_LIMITS,
  shouldCutawayWall,
} from '../room';

const sampleRoom = {
  length: 5,
  width: 4,
  height: 2.8,
  wallThickness: 0.15,
};

describe('room geometry helpers', () => {
  it('clamps invalid, zero, negative, and oversized dimensions safely', () => {
    expect(clampDimension(0, 2, 20, 4)).toBe(2);
    expect(clampDimension(-5, 2, 20, 4)).toBe(2);
    expect(clampDimension(100, 2, 20, 4)).toBe(20);
    expect(clampDimension(Number.NaN, 2, 20, 4.5)).toBe(4.5);
    expect(clampDimension(3.456, 2, 20, 4)).toBe(3.46);
  });

  it('calculates area, volume, and centred interior bounds', () => {
    expect(getRoomArea(sampleRoom)).toBe(20);
    expect(getRoomVolume(sampleRoom)).toBeCloseTo(56, 6);
    expect(getRoomBounds(sampleRoom)).toEqual({
      minX: -2.5,
      maxX: 2.5,
      minZ: -2,
      maxZ: 2,
    });
  });

  it('places all four walls outside the interior footprint with sealed corners', () => {
    const walls = getAllWallSegments(sampleRoom);
    expect(walls).toHaveLength(4);

    const north = getWallSegment(sampleRoom, 'north');
    const east = getWallSegment(sampleRoom, 'east');
    const south = getWallSegment(sampleRoom, 'south');
    const west = getWallSegment(sampleRoom, 'west');

    // North & South extend by 2 * wallThickness to cap the corners
    expect(north.size[0]).toBeCloseTo(
      sampleRoom.length + sampleRoom.wallThickness * 2,
      6,
    );
    expect(south.size[0]).toBeCloseTo(north.size[0], 6);

    // Interior faces touch exact room bounds
    expect(north.center[2] + north.size[2] / 2).toBeCloseTo(-2, 6);
    expect(south.center[2] - south.size[2] / 2).toBeCloseTo(2, 6);
    expect(east.center[0] - east.size[0] / 2).toBeCloseTo(2.5, 6);
    expect(west.center[0] + west.size[0] / 2).toBeCloseTo(-2.5, 6);
  });

  it('cuts away only walls facing the camera from the outside', () => {
    const north = getWallSegment(sampleRoom, 'north');
    const south = getWallSegment(sampleRoom, 'south');
    const east = getWallSegment(sampleRoom, 'east');
    const west = getWallSegment(sampleRoom, 'west');

    // Camera standing in the south-east quadrant looking in
    const camSE: [number, number, number] = [6, 5, 6];
    expect(shouldCutawayWall(south, camSE)).toBe(true);
    expect(shouldCutawayWall(east, camSE)).toBe(true);
    expect(shouldCutawayWall(north, camSE)).toBe(false);
    expect(shouldCutawayWall(west, camSE)).toBe(false);

    // Camera directly overhead keeps all four walls up
    const camTop: [number, number, number] = [0, 12, 0];
    expect(shouldCutawayWall(north, camTop)).toBe(false);
    expect(shouldCutawayWall(south, camTop)).toBe(false);
    expect(shouldCutawayWall(east, camTop)).toBe(false);
    expect(shouldCutawayWall(west, camTop)).toBe(false);
  });

  it('defines sensible physical limits', () => {
    expect(ROOM_LIMITS.minLength).toBeGreaterThan(0);
    expect(ROOM_LIMITS.maxLength).toBeGreaterThan(ROOM_LIMITS.minLength);
    expect(ROOM_LIMITS.minHeight).toBeGreaterThanOrEqual(2);
  });
});
