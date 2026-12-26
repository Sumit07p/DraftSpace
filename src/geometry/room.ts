import type { Room, WallId } from '../types/design';

export const ROOM_LIMITS = {
  minLength: 2,
  maxLength: 20,
  minWidth: 2,
  maxWidth: 20,
  minHeight: 2.1,
  maxHeight: 6,
  defaultWallThickness: 0.15,
} as const;

export const WALL_IDS: readonly WallId[] = [
  'north',
  'east',
  'south',
  'west',
] as const;

export interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WallSegment {
  id: WallId;
  /** World-space centre of the wall box [x, y, z] */
  center: [number, number, number];
  /** Box dimensions [widthX, heightY, depthZ] */
  size: [number, number, number];
  /** Horizontal unit vector pointing outward from the room interior */
  outwardNormal: [number, number];
  /** Interior span length along this wall */
  span: number;
}

/**
 * Clamps a numeric room dimension safely into [min, max].
 * Non-finite inputs (NaN, Infinity) fall back to the provided safe default.
 */
export function clampDimension(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) {
    return Math.min(Math.max(fallback, min), max);
  }
  const rounded = Math.round(value * 100) / 100;
  return Math.min(Math.max(rounded, min), max);
}

export function getRoomArea(room: Pick<Room, 'length' | 'width'>): number {
  return room.length * room.width;
}

export function getRoomVolume(
  room: Pick<Room, 'length' | 'width' | 'height'>,
): number {
  return room.length * room.width * room.height;
}

export function getRoomBounds(room: Pick<Room, 'length' | 'width'>): RoomBounds {
  const halfL = room.length / 2;
  const halfW = room.width / 2;
  return {
    minX: -halfL,
    maxX: halfL,
    minZ: -halfW,
    maxZ: halfW,
  };
}

/**
 * Computes world-space geometry for a rectangular room's four exterior walls.
 * North/South walls extend to cover the corner thickness so corners meet cleanly.
 */
export function getWallSegment(
  room: Pick<Room, 'length' | 'width' | 'height' | 'wallThickness'>,
  wall: WallId,
): WallSegment {
  const t = room.wallThickness;
  const halfL = room.length / 2;
  const halfW = room.width / 2;
  const cy = room.height / 2;

  switch (wall) {
    case 'north':
      return {
        id: 'north',
        center: [0, cy, -halfW - t / 2],
        size: [room.length + t * 2, room.height, t],
        outwardNormal: [0, -1],
        span: room.length,
      };
    case 'south':
      return {
        id: 'south',
        center: [0, cy, halfW + t / 2],
        size: [room.length + t * 2, room.height, t],
        outwardNormal: [0, 1],
        span: room.length,
      };
    case 'east':
      return {
        id: 'east',
        center: [halfL + t / 2, cy, 0],
        size: [t, room.height, room.width],
        outwardNormal: [1, 0],
        span: room.width,
      };
    case 'west':
      return {
        id: 'west',
        center: [-halfL - t / 2, cy, 0],
        size: [t, room.height, room.width],
        outwardNormal: [-1, 0],
        span: room.width,
      };
  }
}

export function getAllWallSegments(
  room: Pick<Room, 'length' | 'width' | 'height' | 'wallThickness'>,
): WallSegment[] {
  return WALL_IDS.map((id) => getWallSegment(room, id));
}

/**
 * Returns true when the camera is on the exterior side of a wall segment,
 * so the 3D orbit view can cut that wall down to reveal the room interior.
 */
export function shouldCutawayWall(
  wall: Pick<WallSegment, 'center' | 'outwardNormal'>,
  cameraPos: [number, number, number],
  threshold = 0.05,
): boolean {
  const dx = cameraPos[0] - wall.center[0];
  const dz = cameraPos[2] - wall.center[2];
  const distOutside = dx * wall.outwardNormal[0] + dz * wall.outwardNormal[1];
  return distOutside > threshold;
}
