import type { FloorPlanRoom, Point2D } from '../types/design';

export interface PlanBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  length: number;
  width: number;
  cx: number;
  cz: number;
}

export interface PlanWallSegment {
  id: string;
  start: Point2D;
  end: Point2D;
  center: Point2D;
  span: number;
  /** Angle around Y axis so local X aligns with start -> end */
  rotationY: number;
  /** Outward horizontal normal (for exterior walls) */
  normal: [number, number];
  /** True when two connected rooms share this interior partition edge */
  shared: boolean;
  roomIds: string[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function createRectPolygon(
  length: number,
  width: number,
  cx = 0,
  cz = 0,
): Point2D[] {
  const hl = length / 2;
  const hw = width / 2;
  return [
    { x: round2(cx - hl), z: round2(cz - hw) },
    { x: round2(cx + hl), z: round2(cz - hw) },
    { x: round2(cx + hl), z: round2(cz + hw) },
    { x: round2(cx - hl), z: round2(cz + hw) },
  ];
}

/**
 * Generates a clockwise L-shaped polygon centred inside [length × width].
 * Removes the north-east cutout quadrant (`cutW × cutD`).
 */
export function createLShapePolygon(
  length: number,
  width: number,
  cutRatioX = 0.42,
  cutRatioZ = 0.42,
): Point2D[] {
  const hl = length / 2;
  const hw = width / 2;
  const cutX = round2(hl - length * cutRatioX);
  const cutZ = round2(-hw + width * cutRatioZ);
  return [
    { x: round2(-hl), z: round2(-hw) },
    { x: cutX, z: round2(-hw) },
    { x: cutX, z: cutZ },
    { x: round2(hl), z: cutZ },
    { x: round2(hl), z: round2(hw) },
    { x: round2(-hl), z: round2(hw) },
  ];
}

/**
 * Generates a clean clockwise regular hexagon inscribed in [length × width].
 */
export function createHexagonPolygon(length: number, width: number): Point2D[] {
  const rx = length / 2;
  const rz = width / 2;
  const points: Point2D[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    points.push({
      x: round2(Math.cos(angle) * rx),
      z: round2(Math.sin(angle) * rz),
    });
  }
  return ensureClockwise(points);
}

/**
 * Signed area in XZ top-down coordinates (+X right, +Z down).
 * Positive means clockwise visually on screen.
 */
export function getSignedPolygonArea(points: readonly Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

export function getPolygonArea(points: readonly Point2D[]): number {
  return Math.abs(getSignedPolygonArea(points));
}

export function getTotalPlanArea(rooms: readonly FloorPlanRoom[]): number {
  return rooms.reduce((total, room) => total + getPolygonArea(room.polygon), 0);
}

export function getPolygonPerimeter(points: readonly Point2D[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

export function ensureClockwise(points: readonly Point2D[]): Point2D[] {
  if (points.length < 3) return [...points];
  return getSignedPolygonArea(points) < 0 ? [...points].reverse() : [...points];
}

export function getPolygonCentroid(points: readonly Point2D[]): Point2D {
  if (points.length === 0) return { x: 0, z: 0 };
  const area = getSignedPolygonArea(points);
  if (Math.abs(area) < 1e-5) {
    const sx = points.reduce((acc, p) => acc + p.x, 0);
    const sz = points.reduce((acc, p) => acc + p.z, 0);
    return { x: sx / points.length, z: sz / points.length };
  }
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.z - b.x * a.z;
    cx += (a.x + b.x) * cross;
    cz += (a.z + b.z) * cross;
  }
  const factor = 1 / (6 * area);
  return { x: cx * factor, z: cz * factor };
}

export function getPolygonBounds(points: readonly Point2D[]): PlanBounds {
  if (points.length === 0) {
    return { minX: -2, maxX: 2, minZ: -2, maxZ: 2, length: 4, width: 4, cx: 0, cz: 0 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    length: Math.max(0.5, maxX - minX),
    width: Math.max(0.5, maxZ - minZ),
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
  };
}

export function getPlanBounds(rooms: readonly FloorPlanRoom[]): PlanBounds {
  const allPoints = rooms.flatMap((r) => r.polygon);
  return getPolygonBounds(allPoints);
}

/**
 * Ray-casting point-in-polygon check in XZ plane.
 */
export function isPointInPolygon(point: Point2D, polygon: readonly Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const zi = polygon[i].z;
    const xj = polygon[j].x;
    const zj = polygon[j].z;
    const intersect =
      zi > point.z !== zj > point.z &&
      point.x < ((xj - xi) * (point.z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function edgeKey(a: Point2D, b: Point2D): string {
  const k1 = `${Math.round(a.x * 20)},${Math.round(a.z * 20)}`;
  const k2 = `${Math.round(b.x * 20)},${Math.round(b.z * 20)}`;
  return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
}

/**
 * Returns deduplicated wall segments across one or more connected rooms.
 * Matching edges between adjacent rooms are merged into ONE `shared: true`
 * interior partition wall so 2D and 3D never render double walls or Z-fight.
 */
export function extractUniqueWalls(
  rooms: readonly FloorPlanRoom[],
): PlanWallSegment[] {
  const map = new Map<string, PlanWallSegment>();

  for (const room of rooms) {
    const pts = ensureClockwise(room.polygon);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const span = Math.hypot(dx, dz);
      if (span < 0.05) continue;

      const key = edgeKey(a, b);
      const existing = map.get(key);
      if (existing) {
        if (!existing.roomIds.includes(room.id)) {
          existing.roomIds.push(room.id);
          existing.shared = existing.roomIds.length > 1;
        }
        continue;
      }

      // Clockwise edge outward normal in (+X right, +Z down): (dz, -dx) normalized
      const nx = dz / span;
      const nz = -dx / span;
      // Three.js Y rotation mapping local +X to (dx, dz)
      const rotationY = -Math.atan2(dz, dx);

      map.set(key, {
        id: `wall-${key}`,
        start: a,
        end: b,
        center: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
        span,
        rotationY,
        normal: [nx, nz],
        shared: false,
        roomIds: [room.id],
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Translates all rooms so their combined bounding box stays centred at (0, 0).
 */
export function recenterRooms(rooms: readonly FloorPlanRoom[]): {
  rooms: FloorPlanRoom[];
  shiftX: number;
  shiftZ: number;
} {
  const bounds = getPlanBounds(rooms);
  const shiftX = -bounds.cx;
  const shiftZ = -bounds.cz;
  if (Math.abs(shiftX) < 0.001 && Math.abs(shiftZ) < 0.001) {
    return { rooms: rooms.map((r) => ({ ...r })), shiftX: 0, shiftZ: 0 };
  }
  return {
    rooms: rooms.map((room) => ({
      ...room,
      polygon: room.polygon.map((p) => ({
        x: round2(p.x + shiftX),
        z: round2(p.z + shiftZ),
      })),
    })),
    shiftX,
    shiftZ,
  };
}

/**
 * Detects whether the plan is a single standard axis-aligned rectangular room
 * so the existing v1 wall-dragging & opening-cutout pipeline can stay active.
 */
export function isSingleRectPlan(rooms: readonly FloorPlanRoom[]): boolean {
  if (rooms.length !== 1) return false;
  const r = rooms[0];
  return r.shape === 'rect' && r.polygon.length === 4;
}
