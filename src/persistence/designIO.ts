import {
  DESIGN_SCHEMA_VERSION,
  LEGACY_SCHEMA_VERSION,
  type BudgetConfig,
  type Design,
  type FloorMaterial,
  type FloorPlanRoom,
  type FurnitureItem,
  type LengthUnit,
  type LightingPreset,
  type Opening,
  type OpeningType,
  type Point2D,
  type RoomFinishes,
  type RoomShape,
  type WallId,
  type WallMaterial,
} from '../types/design';
import { clampDimension, ROOM_LIMITS, WALL_IDS } from '../geometry/room';
import {
  clampOpeningToRoom,
  findAvailableOpeningOffset,
  openingsOverlap,
} from '../geometry/openings';
import { clampItemToRoom } from '../geometry/furniture';
import {
  createRectPolygon,
  ensureClockwise,
  getPlanBounds,
} from '../geometry/polygon';

export const AUTOSAVE_STORAGE_KEY = 'draftspace:autosave:v1';
export const MAX_IMPORTED_ITEMS = 200;
export const MAX_IMPORTED_OPENINGS = 40;
export const MAX_IMPORTED_ROOMS = 12;

const FLOOR_MATERIALS: readonly FloorMaterial[] = [
  'oak',
  'walnut',
  'tile',
  'concrete',
  'carpet',
];
const WALL_MATERIALS: readonly WallMaterial[] = [
  'plaster',
  'paint',
  'brick',
  'panel',
];
const OPENING_TYPES: readonly OpeningType[] = ['door', 'window'];
const ROOM_SHAPES: readonly RoomShape[] = ['rect', 'l-shape', 'polygon'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asString(value: unknown, fallback: string, maxLen = 80): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function asHexColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value) ? value : fallback;
}

function isWallId(value: unknown): value is WallId {
  return typeof value === 'string' && (WALL_IDS as readonly string[]).includes(value);
}

function parseFinishes(raw: unknown, fallback: RoomFinishes): RoomFinishes {
  const rec = isRecord(raw) ? raw : {};
  const floorMaterial: FloorMaterial =
    typeof rec.floorMaterial === 'string' &&
    (FLOOR_MATERIALS as readonly string[]).includes(rec.floorMaterial)
      ? (rec.floorMaterial as FloorMaterial)
      : fallback.floorMaterial;
  const wallMaterial: WallMaterial =
    typeof rec.wallMaterial === 'string' &&
    (WALL_MATERIALS as readonly string[]).includes(rec.wallMaterial)
      ? (rec.wallMaterial as WallMaterial)
      : fallback.wallMaterial;

  return {
    wallColor: asHexColor(rec.wallColor, fallback.wallColor),
    wallMaterial,
    floorColor: asHexColor(rec.floorColor, fallback.floorColor),
    floorMaterial,
    ceilingColor: asHexColor(rec.ceilingColor, fallback.ceilingColor),
  };
}

export type ValidationResult =
  | { ok: true; design: Design; warnings: string[] }
  | { ok: false; error: string };

/**
 * Validates and safely normalises an unknown parsed JSON object into a v2 Design.
 * Automatically migrates legacy `schemaVersion: 1` designs into `v2` without data loss.
 */
export function validateAndNormalizeDesign(raw: unknown): ValidationResult {
  if (!isRecord(raw)) {
    return {
      ok: false,
      error: 'Invalid design file: expected a JSON object at the top level.',
    };
  }

  if (typeof raw.schemaVersion !== 'number') {
    return {
      ok: false,
      error: 'Missing schema version. Please choose a design exported from Draftspace.',
    };
  }

  if (
    raw.schemaVersion !== DESIGN_SCHEMA_VERSION &&
    raw.schemaVersion !== LEGACY_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      error: `Unsupported schema version (${raw.schemaVersion}). Supported versions: ${LEGACY_SCHEMA_VERSION}, ${DESIGN_SCHEMA_VERSION}.`,
    };
  }

  if (!isRecord(raw.room)) {
    return {
      ok: false,
      error: 'Invalid design file: missing "room" dimensions.',
    };
  }

  const rawRoom = raw.room;
  const rawLength = rawRoom.length;
  const rawWidth = rawRoom.width;
  const rawHeight = rawRoom.height;

  if (
    typeof rawLength !== 'number' ||
    !Number.isFinite(rawLength) ||
    typeof rawWidth !== 'number' ||
    !Number.isFinite(rawWidth) ||
    typeof rawHeight !== 'number' ||
    !Number.isFinite(rawHeight)
  ) {
    return {
      ok: false,
      error: 'Invalid design file: room length, width, and height must be valid numbers.',
    };
  }

  const warnings: string[] = [];
  const isLegacyV1 = raw.schemaVersion === LEGACY_SCHEMA_VERSION;
  if (isLegacyV1) {
    warnings.push('Migrated design from schema v1 to v2.');
  }

  const defaultFinishes: RoomFinishes = {
    wallColor: '#F3F1EC',
    wallMaterial: 'plaster',
    floorColor: '#C4A57B',
    floorMaterial: 'oak',
    ceilingColor: '#FFFFFF',
  };
  const finishes = parseFinishes(rawRoom.finishes, defaultFinishes);

  const length = clampDimension(rawLength, ROOM_LIMITS.minLength, ROOM_LIMITS.maxLength, 5);
  const width = clampDimension(rawWidth, ROOM_LIMITS.minWidth, ROOM_LIMITS.maxWidth, 4);
  const height = clampDimension(rawHeight, ROOM_LIMITS.minHeight, ROOM_LIMITS.maxHeight, 2.8);
  const wallThickness = clampDimension(
    asFiniteNumber(rawRoom.wallThickness, ROOM_LIMITS.defaultWallThickness),
    0.08,
    0.45,
    ROOM_LIMITS.defaultWallThickness,
  );

  if (
    length !== Math.round(rawLength * 100) / 100 ||
    width !== Math.round(rawWidth * 100) / 100 ||
    height !== Math.round(rawHeight * 100) / 100
  ) {
    warnings.push('Some room dimensions were adjusted to stay within safe limits.');
  }

  // Parse v2 multi-room polygons (or migrate v1 single room seamlessly)
  const rooms: FloorPlanRoom[] = [];
  if (!isLegacyV1 && Array.isArray(raw.rooms) && raw.rooms.length > 0) {
    const roomSlice = raw.rooms.slice(0, MAX_IMPORTED_ROOMS);
    if (raw.rooms.length > MAX_IMPORTED_ROOMS) {
      warnings.push(`Only the first ${MAX_IMPORTED_ROOMS} rooms were imported.`);
    }
    const seenRoomIds = new Set<string>();
    roomSlice.forEach((entry, index) => {
      if (!isRecord(entry) || !Array.isArray(entry.polygon) || entry.polygon.length < 3) {
        warnings.push(`Skipped invalid room entry #${index + 1}.`);
        return;
      }
      const pts: Point2D[] = [];
      for (const p of entry.polygon) {
        if (!isRecord(p)) continue;
        const px = asFiniteNumber(p.x, Number.NaN);
        const pz = asFiniteNumber(p.z, Number.NaN);
        if (Number.isFinite(px) && Number.isFinite(pz)) {
          pts.push({
            x: Math.min(Math.max(px, -30), 30),
            z: Math.min(Math.max(pz, -30), 30),
          });
        }
      }
      if (pts.length < 3) {
        warnings.push(`Skipped room entry #${index + 1} with fewer than 3 valid corners.`);
        return;
      }
      let rid = asString(entry.id, `room-${index + 1}`, 64);
      if (seenRoomIds.has(rid)) {
        rid = `${rid}-${index + 1}`;
        warnings.push(`Renamed duplicate room ID to "${rid}".`);
      }
      seenRoomIds.add(rid);

      const shape: RoomShape =
        typeof entry.shape === 'string' &&
        (ROOM_SHAPES as readonly string[]).includes(entry.shape)
          ? (entry.shape as RoomShape)
          : pts.length === 4
            ? 'rect'
            : pts.length === 6
              ? 'l-shape'
              : 'polygon';

      rooms.push({
        id: rid,
        name: asString(entry.name, `Room ${index + 1}`, 60),
        shape,
        polygon: ensureClockwise(pts),
        finishes: parseFinishes(entry.finishes, finishes),
      });
    });
  }

  const designName = asString(raw.name, 'Imported Design', 60);

  if (rooms.length === 0) {
    rooms.push({
      id: 'room-1',
      name: designName,
      shape: 'rect',
      polygon: createRectPolygon(length, width),
      finishes,
    });
  }

  // Keep room envelope aligned with the v2 rooms bounding box when multi-room
  const planBounds = getPlanBounds(rooms);
  const effectiveLength =
    rooms.length > 1 || rooms[0].shape !== 'rect'
      ? Math.max(ROOM_LIMITS.minLength, Math.min(ROOM_LIMITS.maxLength, Math.round(planBounds.length * 100) / 100))
      : length;
  const effectiveWidth =
    rooms.length > 1 || rooms[0].shape !== 'rect'
      ? Math.max(ROOM_LIMITS.minWidth, Math.min(ROOM_LIMITS.maxWidth, Math.round(planBounds.width * 100) / 100))
      : width;

  const activeRoomId =
    typeof raw.activeRoomId === 'string' && rooms.some((r) => r.id === raw.activeRoomId)
      ? raw.activeRoomId
      : rooms[0].id;

  const unit: LengthUnit = raw.unit === 'ft' ? 'ft' : 'm';
  const lighting: LightingPreset = raw.lighting === 'evening' ? 'evening' : 'day';
  const roomDims = { length: effectiveLength, width: effectiveWidth, height };

  const openings: Opening[] = [];
  const seenOpeningIds = new Set<string>();
  if (Array.isArray(rawRoom.openings)) {
    const openingSlice = rawRoom.openings.slice(0, MAX_IMPORTED_OPENINGS);
    if (rawRoom.openings.length > MAX_IMPORTED_OPENINGS) {
      warnings.push(`Only the first ${MAX_IMPORTED_OPENINGS} openings were imported.`);
    }
    openingSlice.forEach((entry, index) => {
      if (!isRecord(entry)) {
        warnings.push(`Skipped invalid opening entry #${index + 1}.`);
        return;
      }
      const type =
        typeof entry.type === 'string' &&
        (OPENING_TYPES as readonly string[]).includes(entry.type)
          ? (entry.type as OpeningType)
          : null;
      if (!type || !isWallId(entry.wall)) {
        warnings.push(`Skipped invalid opening entry #${index + 1}.`);
        return;
      }
      let id = asString(entry.id, `opening-${index + 1}`, 64);
      if (seenOpeningIds.has(id)) {
        id = `${id}-${index + 1}`;
        warnings.push(`Renamed duplicate opening ID to "${id}".`);
      }
      seenOpeningIds.add(id);

      const candidate: Opening = {
        id,
        type,
        wall: entry.wall,
        offset: asFiniteNumber(entry.offset, 0.5),
        width: asFiniteNumber(entry.width, type === 'door' ? 0.9 : 1.4),
        height: asFiniteNumber(entry.height, type === 'door' ? 2.1 : 1.2),
        sillHeight: asFiniteNumber(entry.sillHeight, type === 'door' ? 0 : 0.9),
      };
      const clamped = clampOpeningToRoom(candidate, roomDims);
      const collides = openings.some((existing) =>
        openingsOverlap(clamped, existing, 0.04),
      );
      if (collides) {
        const freeOffset = findAvailableOpeningOffset(clamped.wall, clamped.width, {
          ...roomDims,
          openings,
        });
        if (freeOffset === null) {
          warnings.push(`Skipped overlapping ${clamped.type} on the ${clamped.wall} wall.`);
          return;
        }
        openings.push(clampOpeningToRoom({ ...clamped, offset: freeOffset }, roomDims));
        warnings.push(`Relocated overlapping ${clamped.type} on the ${clamped.wall} wall.`);
      } else {
        openings.push(clamped);
      }
    });
  }

  const items: FurnitureItem[] = [];
  const seenItemIds = new Set<string>();
  if (Array.isArray(raw.items)) {
    const itemSlice = raw.items.slice(0, MAX_IMPORTED_ITEMS);
    if (raw.items.length > MAX_IMPORTED_ITEMS) {
      warnings.push(`Only the first ${MAX_IMPORTED_ITEMS} furniture items were imported.`);
    }
    itemSlice.forEach((entry, index) => {
      if (!isRecord(entry)) {
        warnings.push(`Skipped invalid furniture entry #${index + 1}.`);
        return;
      }
      let id = asString(entry.id, `item-${index + 1}`, 64);
      if (seenItemIds.has(id)) {
        id = `${id}-${index + 1}`;
        warnings.push(`Renamed duplicate item ID to "${id}".`);
      }
      seenItemIds.add(id);

      const candidate: FurnitureItem = {
        id,
        catalogId: asString(entry.catalogId, 'cabinet', 64),
        name: asString(entry.name, 'Item', 60),
        x: asFiniteNumber(entry.x, 0),
        z: asFiniteNumber(entry.z, 0),
        rotationY: asFiniteNumber(entry.rotationY, 0),
        width: asFiniteNumber(entry.width, 0.8),
        depth: asFiniteNumber(entry.depth, 0.6),
        height: asFiniteNumber(entry.height, 0.75),
        color: asHexColor(entry.color, '#8A969C'),
      };
      items.push(clampItemToRoom(candidate, roomDims));
    });
  }

  let budget: BudgetConfig | undefined;
  if (isRecord(raw.budget)) {
    const overrides: Record<string, number> = {};
    if (isRecord(raw.budget.itemPriceOverrides)) {
      for (const [k, v] of Object.entries(raw.budget.itemPriceOverrides)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10_000_000) {
          overrides[k] = Math.round(v);
        }
      }
    }
    const wallRate = asFiniteNumber(raw.budget.wallRatePerSqm, 350);
    const floorRate = asFiniteNumber(raw.budget.floorRatePerSqm, 1200);
    budget = {
      wallRatePerSqm: Math.max(0, Math.min(100_000, Math.round(wallRate))),
      floorRatePerSqm: Math.max(0, Math.min(100_000, Math.round(floorRate))),
      itemPriceOverrides: overrides,
    };
  }

  const design: Design = {
    schemaVersion: DESIGN_SCHEMA_VERSION,
    id: asString(raw.id, `imported-${Date.now()}`, 64),
    name: designName,
    updatedAt: asString(raw.updatedAt, new Date().toISOString(), 40),
    unit,
    lighting,
    room: {
      length: effectiveLength,
      width: effectiveWidth,
      height,
      wallThickness,
      finishes,
      openings,
    },
    rooms,
    activeRoomId,
    items,
    ...(budget ? { budget } : {}),
  };

  return { ok: true, design, warnings };
}

export function serializeDesignJson(design: Design): string {
  return JSON.stringify(
    {
      ...design,
      schemaVersion: DESIGN_SCHEMA_VERSION,
    },
    null,
    2,
  );
}

export function parseDesignJson(text: string): ValidationResult {
  if (typeof text !== 'string' || text.trim() === '') {
    return { ok: false, error: 'The selected file is empty.' };
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return validateAndNormalizeDesign(parsed);
  } catch {
    return {
      ok: false,
      error: 'Could not read this file as valid JSON. Please check that it is an unmodified Draftspace export.',
    };
  }
}

export function saveDesignToStorage(
  design: Design,
  storage?: Storage,
): { ok: true; savedAt: string } | { ok: false; error: string } {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) {
      return { ok: false, error: 'Browser storage is unavailable.' };
    }
    const payload = serializeDesignJson(design);
    target.setItem(AUTOSAVE_STORAGE_KEY, payload);
    return { ok: true, savedAt: new Date().toISOString() };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage is full. Export your design as JSON to keep a backup.'
        : 'Could not save to browser storage.',
    };
  }
}

export function loadAutosavedDesign(storage?: Storage): {
  design: Design | null;
  error: string | null;
} {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) return { design: null, error: null };
    const raw = target.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return { design: null, error: null };

    const result = parseDesignJson(raw);
    if (!result.ok) {
      return {
        design: null,
        error: `Autosaved design could not be restored: ${result.error}`,
      };
    }
    return { design: result.design, error: null };
  } catch {
    return {
      design: null,
      error: 'Browser storage could not be accessed.',
    };
  }
}

export function clearAutosavedDesign(storage?: Storage): void {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    target?.removeItem(AUTOSAVE_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function slugifyFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'untitled-room';
}

export function downloadDesignJson(design: Design): void {
  const json = serializeDesignJson(design);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugifyFilename(design.name)}.draftspace.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
