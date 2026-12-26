import { describe, expect, it } from 'vitest';
import {
  clampOpeningToRoom,
  findAvailableOpeningOffset,
  findOpeningPlacement,
  getOpeningWorldPose,
  getWallPieces,
  getWallPieceWorldBox,
  openingsOverlap,
} from '../openings';
import type { Opening } from '../../types/design';

const sampleRoom = {
  length: 5,
  width: 4,
  height: 2.8,
  wallThickness: 0.15,
  openings: [] as Opening[],
};

describe('opening geometry helpers', () => {
  it('clamps doors to floor and keeps openings inside wall corners', () => {
    const raw: Opening = {
      id: 'd1',
      type: 'door',
      wall: 'south',
      offset: -1,
      width: 1.0,
      height: 2.1,
      sillHeight: 0.5,
    };
    const clamped = clampOpeningToRoom(raw, sampleRoom);
    expect(clamped.sillHeight).toBe(0);
    expect(clamped.offset).toBe(0.15);

    const farWindow: Opening = {
      id: 'w1',
      type: 'window',
      wall: 'east',
      offset: 99,
      width: 1.4,
      height: 1.2,
      sillHeight: 0.9,
    };
    const clampedWin = clampOpeningToRoom(farWindow, sampleRoom);
    expect(clampedWin.offset).toBeCloseTo(4 - 0.15 - 1.4, 6);
    expect(clampedWin.sillHeight).toBe(0.9);
  });

  it('shrinks opening width and height when a room becomes very small', () => {
    const bigWin: Opening = {
      id: 'w2',
      type: 'window',
      wall: 'north',
      offset: 1,
      width: 3.5,
      height: 2.5,
      sillHeight: 0.9,
    };
    const tinyRoom = { length: 2, width: 2, height: 2.1 };
    const clamped = clampOpeningToRoom(bigWin, tinyRoom);
    expect(clamped.width).toBeCloseTo(1.7, 6);
    expect(clamped.sillHeight + clamped.height).toBeLessThanOrEqual(2.06);
  });

  it('detects overlapping openings on the same wall only', () => {
    const a: Opening = {
      id: 'a',
      type: 'door',
      wall: 'south',
      offset: 1,
      width: 0.9,
      height: 2.1,
      sillHeight: 0,
    };
    const b: Opening = { ...a, id: 'b', offset: 1.5 };
    const c: Opening = { ...a, id: 'c', offset: 2.5 };
    const d: Opening = { ...a, id: 'd', wall: 'north', offset: 1 };

    expect(openingsOverlap(a, b)).toBe(true);
    expect(openingsOverlap(a, c)).toBe(false);
    expect(openingsOverlap(a, d)).toBe(false);
  });

  it('finds clear non-overlapping placement for multiple openings', () => {
    const first = findOpeningPlacement('door', sampleRoom, 'south');
    expect(first).not.toBeNull();

    const roomWithDoor = {
      ...sampleRoom,
      openings: [{ id: 'd1', ...first! }],
    };

    const secondOffset = findAvailableOpeningOffset('south', 0.9, roomWithDoor);
    expect(secondOffset).not.toBeNull();
    expect(
      openingsOverlap(
        { wall: 'south', offset: secondOffset!, width: 0.9 },
        roomWithDoor.openings[0],
      ),
    ).toBe(false);
  });

  it('splits a wall cleanly around doors and windows into solid boxes', () => {
    const openings: Opening[] = [
      {
        id: 'd1',
        type: 'door',
        wall: 'south',
        offset: 0.5,
        width: 1.0,
        height: 2.1,
        sillHeight: 0,
      },
      {
        id: 'w1',
        type: 'window',
        wall: 'south',
        offset: 2.5,
        width: 1.5,
        height: 1.2,
        sillHeight: 0.9,
      },
    ];

    const pieces = getWallPieces(5, 2.8, openings);
    // Expected: left pillar, door header, middle pillar, window sill, window header, right pillar
    expect(pieces).toHaveLength(6);

    const doorHeader = pieces[1];
    expect(doorHeader.yBottom).toBeCloseTo(2.1, 6);
    expect(doorHeader.yTop).toBeCloseTo(2.8, 6);

    const windowSill = pieces[3];
    expect(windowSill.yBottom).toBe(0);
    expect(windowSill.yTop).toBeCloseTo(0.9, 6);

    const worldBox = getWallPieceWorldBox(sampleRoom, 'south', pieces[0]);
    expect(worldBox.position[0]).toBeCloseTo(-2.25, 6);
    expect(worldBox.size[0]).toBeCloseTo(0.5, 6);
  });

  it('computes consistent 3D world pose for openings on all four walls', () => {
    const eastWin: Opening = {
      id: 'w-e',
      type: 'window',
      wall: 'east',
      offset: 1.3,
      width: 1.4,
      height: 1.2,
      sillHeight: 0.9,
    };
    const pose = getOpeningWorldPose(eastWin, sampleRoom);
    expect(pose.position[0]).toBeCloseTo(2.575, 6);
    expect(pose.position[1]).toBeCloseTo(1.5, 6);
    expect(pose.position[2]).toBeCloseTo(0, 6);
    expect(pose.rotationY).toBeCloseTo(-Math.PI / 2, 6);
  });
});
