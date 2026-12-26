import type { FurnitureItem, Room } from '../types/design';

export const GRID_SNAP_STEP = 0.1;
export const WALL_SNAP_THRESHOLD = 0.18;

export const FURNITURE_LIMITS = {
  minWidth: 0.2,
  maxWidth: 6.0,
  minDepth: 0.2,
  maxDepth: 6.0,
  minHeight: 0.01,
  maxHeight: 3.5,
} as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Axis-aligned half-extents of a rotated rectangular footprint in the XZ plane.
 */
export function getRotatedExtents(
  width: number,
  depth: number,
  rotationY: number,
): { halfW: number; halfD: number } {
  const c = Math.abs(Math.cos(rotationY));
  const s = Math.abs(Math.sin(rotationY));
  return {
    halfW: (c * width + s * depth) / 2,
    halfD: (s * width + c * depth) / 2,
  };
}

/**
 * Keeps an item's dimensions valid and its full rotated footprint strictly
 * inside the room interior bounds.
 */
export function clampItemToRoom(
  item: FurnitureItem,
  room: Pick<Room, 'length' | 'width' | 'height'>,
): FurnitureItem {
  const safeRoomLength = Math.max(FURNITURE_LIMITS.minWidth, safeFinite(room.length, 5));
  const safeRoomWidth = Math.max(FURNITURE_LIMITS.minDepth, safeFinite(room.width, 4));
  const safeRoomHeight = Math.max(FURNITURE_LIMITS.minHeight, safeFinite(room.height, 2.8));
  const rotationY = safeFinite(item.rotationY, 0);

  let width = Math.min(
    Math.max(safeFinite(item.width, 0.8), FURNITURE_LIMITS.minWidth),
    FURNITURE_LIMITS.maxWidth,
  );
  let depth = Math.min(
    Math.max(safeFinite(item.depth, 0.6), FURNITURE_LIMITS.minDepth),
    FURNITURE_LIMITS.maxDepth,
  );
  const height = round2(
    Math.min(
      Math.max(safeFinite(item.height, 0.75), FURNITURE_LIMITS.minHeight),
      Math.min(FURNITURE_LIMITS.maxHeight, safeRoomHeight),
    ),
  );

  // If the rotated footprint exceeds the room interior, scale down uniformly
  // so corners never poke through the walls even at 45° in tiny rooms.
  const initialExtents = getRotatedExtents(width, depth, rotationY);
  const scaleX = initialExtents.halfW * 2 > safeRoomLength ? safeRoomLength / (initialExtents.halfW * 2) : 1;
  const scaleZ = initialExtents.halfD * 2 > safeRoomWidth ? safeRoomWidth / (initialExtents.halfD * 2) : 1;
  const fitScale = Math.min(scaleX, scaleZ);
  if (fitScale < 1) {
    width = Math.max(FURNITURE_LIMITS.minWidth, width * fitScale);
    depth = Math.max(FURNITURE_LIMITS.minDepth, depth * fitScale);
  }
  width = round2(width);
  depth = round2(depth);

  const { halfW, halfD } = getRotatedExtents(width, depth, rotationY);
  const maxX = Math.max(0, safeRoomLength / 2 - halfW);
  const maxZ = Math.max(0, safeRoomWidth / 2 - halfD);

  const x = round2(Math.min(Math.max(safeFinite(item.x, 0), -maxX), maxX));
  const z = round2(Math.min(Math.max(safeFinite(item.z, 0), -maxZ), maxZ));

  return {
    ...item,
    rotationY,
    width,
    depth,
    height,
    x,
    z,
  };
}

export interface SnapOptions {
  snapToGrid?: boolean;
  snapToWalls?: boolean;
  gridSize?: number;
  wallThreshold?: number;
}

/**
 * Snaps an item to the drafting grid and magnetically snaps its edges flush
 * against nearby interior walls, then clamps strictly inside the room.
 */
export function snapItemPosition(
  item: FurnitureItem,
  room: Pick<Room, 'length' | 'width' | 'height'>,
  options: SnapOptions = {},
): FurnitureItem {
  const snapToGrid = options.snapToGrid ?? true;
  const snapToWalls = options.snapToWalls ?? true;
  const gridSize = options.gridSize ?? GRID_SNAP_STEP;
  const wallThreshold = options.wallThreshold ?? WALL_SNAP_THRESHOLD;

  const { halfW, halfD } = getRotatedExtents(item.width, item.depth, item.rotationY);
  const minX = -room.length / 2 + halfW;
  const maxX = room.length / 2 - halfW;
  const minZ = -room.width / 2 + halfD;
  const maxZ = room.width / 2 - halfD;

  let x = snapToGrid ? Math.round(item.x / gridSize) * gridSize : item.x;
  let z = snapToGrid ? Math.round(item.z / gridSize) * gridSize : item.z;

  if (snapToWalls) {
    if (Math.abs(x - minX) <= wallThreshold) x = minX;
    else if (Math.abs(maxX - x) <= wallThreshold) x = maxX;

    if (Math.abs(z - minZ) <= wallThreshold) z = minZ;
    else if (Math.abs(maxZ - z) <= wallThreshold) z = maxZ;
  }

  return clampItemToRoom({ ...item, x, z }, room);
}

interface Vec2 {
  x: number;
  z: number;
}

/**
 * Returns the 4 world-space corner points of a furniture item's rotated footprint.
 */
export function getItemCorners(item: Pick<FurnitureItem, 'x' | 'z' | 'width' | 'depth' | 'rotationY'>): Vec2[] {
  const hw = item.width / 2;
  const hd = item.depth / 2;
  const cos = Math.cos(item.rotationY);
  const sin = Math.sin(item.rotationY);

  const local: Vec2[] = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];

  // Three.js Y-axis rotation: x' = x*cos + z*sin, z' = -x*sin + z*cos
  return local.map((p) => ({
    x: item.x + p.x * cos + p.z * sin,
    z: item.z - p.x * sin + p.z * cos,
  }));
}

function projectCorners(corners: Vec2[], axis: Vec2): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const c of corners) {
    const proj = c.x * axis.x + c.z * axis.z;
    if (proj < min) min = proj;
    if (proj > max) max = proj;
  }
  return { min, max };
}

/**
 * Exact 2D Oriented Bounding Box (OBB) overlap check via Separating Axis Theorem.
 * Supports arbitrary rotation angles; touching edges within `margin` do not warn.
 */
export function itemsOverlap(
  a: Pick<FurnitureItem, 'x' | 'z' | 'width' | 'depth' | 'rotationY'>,
  b: Pick<FurnitureItem, 'x' | 'z' | 'width' | 'depth' | 'rotationY'>,
  margin = 0.01,
): boolean {
  const cornersA = getItemCorners(a);
  const cornersB = getItemCorners(b);

  const axes: Vec2[] = [
    { x: cornersA[1].x - cornersA[0].x, z: cornersA[1].z - cornersA[0].z },
    { x: cornersA[3].x - cornersA[0].x, z: cornersA[3].z - cornersA[0].z },
    { x: cornersB[1].x - cornersB[0].x, z: cornersB[1].z - cornersB[0].z },
    { x: cornersB[3].x - cornersB[0].x, z: cornersB[3].z - cornersB[0].z },
  ];

  for (const rawAxis of axes) {
    const len = Math.hypot(rawAxis.x, rawAxis.z);
    if (len < 1e-6) continue;
    const axis = { x: rawAxis.x / len, z: rawAxis.z / len };
    const pA = projectCorners(cornersA, axis);
    const pB = projectCorners(cornersB, axis);
    if (pA.max - margin <= pB.min || pB.max - margin <= pA.min) {
      return false;
    }
  }

  return true;
}

/**
 * Returns the set of item IDs that currently overlap another solid item.
 * Flat floor rugs (`height <= 0.05` or `isRug`) are ignored so furniture can sit on them.
 */
export function getOverlappingItemIds(
  items: readonly FurnitureItem[],
  isRugFn?: (catalogId: string) => boolean,
): Set<string> {
  const overlapping = new Set<string>();
  const solid = items.filter(
    (item) => item.height > 0.05 && !(isRugFn?.(item.catalogId) ?? false),
  );
  // Precompute bounding radii so distant items skip exact SAT checks (keeps 100+ items fast)
  const radii = solid.map((item) => Math.hypot(item.width, item.depth) / 2);

  for (let i = 0; i < solid.length; i++) {
    const a = solid[i];
    const rA = radii[i];
    for (let j = i + 1; j < solid.length; j++) {
      const b = solid[j];
      const maxDist = rA + radii[j];
      const dx = a.x - b.x;
      const dz = a.z - b.z;
      if (dx * dx + dz * dz > maxDist * maxDist) continue;
      if (itemsOverlap(a, b)) {
        overlapping.add(a.id);
        overlapping.add(b.id);
      }
    }
  }

  return overlapping;
}

/**
 * Finds an unoccupied position inside the room for a newly placed item.
 * Tries the centre first, then searches outward in a coarse grid spiral.
 */
export function findClearSpotForItem(
  width: number,
  depth: number,
  room: Pick<Room, 'length' | 'width' | 'height'>,
  existing: readonly FurnitureItem[],
  isRug = false,
): { x: number; z: number } {
  if (isRug) return { x: 0, z: 0 };

  const solid = existing.filter((i) => i.height > 0.05);
  const probe = (x: number, z: number): boolean => {
    const candidate: FurnitureItem = {
      id: 'probe',
      catalogId: 'probe',
      name: 'probe',
      x,
      z,
      rotationY: 0,
      width,
      depth,
      height: 1,
      color: '#000',
    };
    const clamped = clampItemToRoom(candidate, room);
    return solid.every((other) => !itemsOverlap(clamped, other, 0.02));
  };

  if (probe(0, 0)) return { x: 0, z: 0 };

  const maxR = Math.max(room.length, room.width) / 2;
  const step = 0.4;
  for (let r = step; r <= maxR; r += step) {
    for (let gx = -r; gx <= r + 0.01; gx += step) {
      for (const gz of [-r, r]) {
        const cx = round2(gx);
        const cz = round2(gz);
        if (probe(cx, cz)) {
          const clamped = clampItemToRoom(
            { id: 'p', catalogId: 'p', name: 'p', x: cx, z: cz, rotationY: 0, width, depth, height: 1, color: '#000' },
            room,
          );
          return { x: clamped.x, z: clamped.z };
        }
      }
    }
    for (let gz = -r + step; gz < r; gz += step) {
      for (const gx of [-r, r]) {
        const cx = round2(gx);
        const cz = round2(gz);
        if (probe(cx, cz)) {
          const clamped = clampItemToRoom(
            { id: 'p', catalogId: 'p', name: 'p', x: cx, z: cz, rotationY: 0, width, depth, height: 1, color: '#000' },
            room,
          );
          return { x: clamped.x, z: clamped.z };
        }
      }
    }
  }

  return { x: 0, z: 0 };
}

export function radiansToDegrees(rad: number): number {
  const deg = (rad * 180) / Math.PI;
  return ((Math.round(deg) % 360) + 360) % 360;
}

export function degreesToRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}
