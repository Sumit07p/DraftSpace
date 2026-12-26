import type { Opening, OpeningType, Room, WallId } from '../types/design';
import { getWallSegment, WALL_IDS } from './room';

export const OPENING_DEFAULTS: Record<
  OpeningType,
  { width: number; height: number; sillHeight: number }
> = {
  door: { width: 0.9, height: 2.1, sillHeight: 0 },
  window: { width: 1.4, height: 1.2, sillHeight: 0.9 },
};

export const OPENING_LIMITS = {
  minEdgeClearance: 0.15,
  minWidth: 0.4,
  maxWidth: 4.0,
  minHeight: 0.4,
  minWindowSill: 0.2,
  topClearance: 0.05,
} as const;

export interface WallPiece {
  /** Local start along wall interior span [0..span] */
  start: number;
  /** Local end along wall interior span [0..span] */
  end: number;
  /** Bottom height from floor [0..roomHeight] */
  yBottom: number;
  /** Top height from floor [0..roomHeight] */
  yTop: number;
}

export interface OpeningWorldPose {
  /** World-space centre [x, y, z] inside the wall plane */
  position: [number, number, number];
  /** Rotation around Y axis so local X aligns with wall span and local Z points outward */
  rotationY: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function getWallSpan(
  room: Pick<Room, 'length' | 'width'>,
  wall: WallId,
): number {
  return wall === 'north' || wall === 'south' ? room.length : room.width;
}

/**
 * Clamps an opening cleanly inside its wall span and room height.
 * Guarantees doors stay on the floor (sillHeight = 0) and windows keep valid sills.
 */
export function clampOpeningToRoom(
  opening: Opening,
  room: Pick<Room, 'length' | 'width' | 'height'>,
): Opening {
  const safeRoomLength = Math.max(1, safeFinite(room.length, 5));
  const safeRoomWidth = Math.max(1, safeFinite(room.width, 4));
  const safeRoomHeight = Math.max(1.5, safeFinite(room.height, 2.8));
  const span = getWallSpan({ length: safeRoomLength, width: safeRoomWidth }, opening.wall);
  const margin = OPENING_LIMITS.minEdgeClearance;
  const maxAllowedWidth = Math.max(
    OPENING_LIMITS.minWidth,
    Math.min(OPENING_LIMITS.maxWidth, span - margin * 2),
  );
  const rawWidth = safeFinite(opening.width, OPENING_DEFAULTS[opening.type].width);
  const width = round2(
    Math.min(Math.max(rawWidth, OPENING_LIMITS.minWidth), maxAllowedWidth),
  );

  const rawSill = safeFinite(opening.sillHeight, OPENING_DEFAULTS[opening.type].sillHeight);
  const sillHeight =
    opening.type === 'door'
      ? 0
      : round2(
          Math.min(
            Math.max(rawSill, OPENING_LIMITS.minWindowSill),
            Math.max(
              OPENING_LIMITS.minWindowSill,
              safeRoomHeight - OPENING_LIMITS.minHeight - OPENING_LIMITS.topClearance,
            ),
          ),
        );

  const maxAllowedHeight = Math.max(
    OPENING_LIMITS.minHeight,
    safeRoomHeight - sillHeight - OPENING_LIMITS.topClearance,
  );
  const rawHeight = safeFinite(opening.height, OPENING_DEFAULTS[opening.type].height);
  const height = round2(
    Math.min(Math.max(rawHeight, OPENING_LIMITS.minHeight), maxAllowedHeight),
  );

  const minOffset = Math.min(margin, Math.max(0, (span - width) / 2));
  const maxOffset = Math.max(minOffset, span - margin - width);
  const rawOffset = safeFinite(opening.offset, minOffset);
  const offset = round2(
    Math.min(Math.max(rawOffset, minOffset), maxOffset),
  );

  return {
    ...opening,
    offset,
    width,
    height,
    sillHeight,
  };
}

/**
 * Returns true if two openings on the same wall overlap horizontally.
 */
export function openingsOverlap(
  a: Pick<Opening, 'wall' | 'offset' | 'width'>,
  b: Pick<Opening, 'wall' | 'offset' | 'width'>,
  gap = 0.05,
): boolean {
  if (a.wall !== b.wall) return false;
  const aStart = a.offset - gap;
  const aEnd = a.offset + a.width + gap;
  const bStart = b.offset;
  const bEnd = b.offset + b.width;
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Finds the best non-overlapping horizontal offset on a wall for a new opening.
 * Tries the wall centre first, then sweeps outward in 0.1 m increments.
 */
export function findAvailableOpeningOffset(
  wall: WallId,
  width: number,
  room: Pick<Room, 'length' | 'width' | 'openings'>,
  ignoreOpeningId?: string,
): number | null {
  const span = getWallSpan(room, wall);
  const margin = OPENING_LIMITS.minEdgeClearance;
  const maxOffset = span - margin - width;
  if (maxOffset < margin - 0.001) return null;

  const existing = room.openings.filter(
    (o) => o.wall === wall && o.id !== ignoreOpeningId,
  );

  const centre = round2((span - width) / 2);
  const isClear = (candidateOffset: number) =>
    existing.every(
      (o) =>
        !openingsOverlap(
          { wall, offset: candidateOffset, width },
          o,
          0.08,
        ),
    );

  if (isClear(centre)) return centre;

  for (let delta = 0.1; delta <= span; delta += 0.1) {
    const right = round2(centre + delta);
    if (right <= maxOffset && isClear(right)) return right;
    const left = round2(centre - delta);
    if (left >= margin && isClear(left)) return left;
  }

  return null;
}

/**
 * Returns the first wall with space for a new opening, starting with preferredWall.
 */
export function findOpeningPlacement(
  type: OpeningType,
  room: Pick<Room, 'length' | 'width' | 'height' | 'openings'>,
  preferredWall: WallId,
): Omit<Opening, 'id'> | null {
  const defaults = OPENING_DEFAULTS[type];
  const order: WallId[] = [
    preferredWall,
    ...WALL_IDS.filter((w) => w !== preferredWall),
  ];

  for (const wall of order) {
    const span = getWallSpan(room, wall);
    const width = round2(
      Math.min(defaults.width, Math.max(OPENING_LIMITS.minWidth, span - OPENING_LIMITS.minEdgeClearance * 2)),
    );
    const offset = findAvailableOpeningOffset(wall, width, room);
    if (offset !== null) {
      const candidate: Opening = {
        id: 'temp',
        type,
        wall,
        offset,
        width,
        height: defaults.height,
        sillHeight: defaults.sillHeight,
      };
      const clamped = clampOpeningToRoom(candidate, room);
      const { id: _ignored, ...rest } = clamped;
      return rest;
    }
  }

  return null;
}

/**
 * Splits a single wall interior span into solid rectangular wall pieces
 * around all doors and windows on that wall (no CSG needed).
 */
export function getWallPieces(
  wallSpan: number,
  wallHeight: number,
  openings: readonly Opening[],
): WallPiece[] {
  const sorted = [...openings]
    .filter((o) => o.width > 0 && o.offset < wallSpan && o.offset + o.width > 0)
    .sort((a, b) => a.offset - b.offset);

  const pieces: WallPiece[] = [];
  let cursor = 0;

  for (const op of sorted) {
    const start = Math.max(cursor, Math.max(0, op.offset));
    const end = Math.min(wallSpan, op.offset + op.width);
    if (end <= start) continue;

    // Solid pillar before this opening
    if (start > cursor + 0.001) {
      pieces.push({ start: cursor, end: start, yBottom: 0, yTop: wallHeight });
    }

    // Sill section below window
    if (op.sillHeight > 0.001) {
      pieces.push({
        start,
        end,
        yBottom: 0,
        yTop: Math.min(wallHeight, op.sillHeight),
      });
    }

    // Header/lintel section above door or window
    const topOfOpening = op.sillHeight + op.height;
    if (topOfOpening < wallHeight - 0.001) {
      pieces.push({
        start,
        end,
        yBottom: Math.max(0, topOfOpening),
        yTop: wallHeight,
      });
    }

    cursor = end;
  }

  // Remaining solid wall after last opening
  if (cursor < wallSpan - 0.001) {
    pieces.push({ start: cursor, end: wallSpan, yBottom: 0, yTop: wallHeight });
  }

  return pieces;
}

/**
 * Converts a local wall piece [start..end, yBottom..yTop] into 3D world box
 * position and size matching getWallSegment coordinates.
 */
export function getWallPieceWorldBox(
  room: Pick<Room, 'length' | 'width' | 'height' | 'wallThickness'>,
  wall: WallId,
  piece: WallPiece,
): { position: [number, number, number]; size: [number, number, number] } {
  const seg = getWallSegment(room, wall);
  const t = room.wallThickness;
  const pieceLen = piece.end - piece.start;
  const pieceHeight = piece.yTop - piece.yBottom;
  const midLocal = (piece.start + piece.end) / 2 - seg.span / 2;
  const cy = piece.yBottom + pieceHeight / 2;

  if (wall === 'north' || wall === 'south') {
    return {
      position: [midLocal, cy, seg.center[2]],
      size: [pieceLen, pieceHeight, t],
    };
  }

  return {
    position: [seg.center[0], cy, midLocal],
    size: [t, pieceHeight, pieceLen],
  };
}

/**
 * Returns the 3D world centre and Y rotation for an opening frame/door/glass.
 */
export function getOpeningWorldPose(
  opening: Opening,
  room: Pick<Room, 'length' | 'width' | 'height' | 'wallThickness'>,
): OpeningWorldPose {
  const seg = getWallSegment(room, opening.wall);
  const midLocal = opening.offset + opening.width / 2 - seg.span / 2;
  const cy = opening.sillHeight + opening.height / 2;

  switch (opening.wall) {
    case 'north':
      return {
        position: [midLocal, cy, seg.center[2]],
        rotationY: 0,
      };
    case 'south':
      return {
        position: [midLocal, cy, seg.center[2]],
        rotationY: Math.PI,
      };
    case 'east':
      return {
        position: [seg.center[0], cy, midLocal],
        rotationY: -Math.PI / 2,
      };
    case 'west':
      return {
        position: [seg.center[0], cy, midLocal],
        rotationY: Math.PI / 2,
      };
  }
}
