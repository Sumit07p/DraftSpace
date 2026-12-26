import { create } from 'zustand';
import type {
  Design,
  FloorPlanRoom,
  FurnitureItem,
  LengthUnit,
  LightingPreset,
  Opening,
  OpeningType,
  Point2D,
  RoomFinishes,
  RoomShape,
  TemplateId,
  ViewMode,
  WallId,
} from '../types/design';
import { clampDimension, ROOM_LIMITS } from '../geometry/room';
import {
  createHexagonPolygon,
  createLShapePolygon,
  createRectPolygon,
  ensureClockwise,
  getPlanBounds,
  getPolygonBounds,
  isSingleRectPlan,
  recenterRooms,
} from '../geometry/polygon';
import {
  clampOpeningToRoom,
  findAvailableOpeningOffset,
  findOpeningPlacement,
  openingsOverlap,
} from '../geometry/openings';
import {
  clampItemToRoom,
  degreesToRadians,
  findClearSpotForItem,
  snapItemPosition,
} from '../geometry/furniture';
import { getCatalogItem } from '../data/catalog';
import { getEffectiveBudgetConfig } from '../geometry/budget';
import { createDesignFromTemplate } from '../data/templates';

export type Screen = 'home' | 'editor';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const MAX_HISTORY = 50;
const COALESCE_WINDOW_MS = 600;

interface ActionResult {
  ok: boolean;
  error?: string;
}

interface DesignStoreState {
  screen: Screen;
  viewMode: ViewMode;
  design: Design;
  isReadOnly: boolean;
  past: Design[];
  future: Design[];
  selectedItemId: string | null;
  selectedOpeningId: string | null;
  snapEnabled: boolean;
  openingError: string | null;
  statusMessage: string | null;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;
  saveError: string | null;
  cameraResetSignal: number;

  // Navigation & meta
  openTemplate: (templateId: TemplateId) => void;
  openDesign: (design: Design, notice?: string) => void;
  openSharedDesign: (design: Design, notice?: string) => void;
  editSharedCopy: () => void;
  goHome: () => void;
  setViewMode: (mode: ViewMode) => void;
  setDesignName: (name: string) => void;
  setUnit: (unit: LengthUnit) => void;
  setLighting: (lighting: LightingPreset) => void;
  setRoomFinishes: (patch: Partial<RoomFinishes>) => void;
  toggleSnap: () => void;
  setRoomDimensions: (
    patch: Partial<{ length: number; width: number; height: number }>,
  ) => void;
  setStatusMessage: (msg: string | null) => void;

  // Version 2 multi-room & polygon shapes
  selectRoom: (roomId: string) => void;
  renameRoom: (roomId: string, name: string) => void;
  setRoomShape: (shape: RoomShape) => void;
  addConnectedRoom: (side?: WallId) => void;
  removeRoom: (roomId: string) => void;
  movePolygonVertex: (roomId: string, vertexIndex: number, point: Point2D) => void;

  // History
  undo: () => void;
  redo: () => void;

  // Save status
  setSaveStatus: (status: SaveStatus, savedAt?: string, error?: string | null) => void;

  // Openings
  selectOpening: (id: string | null) => void;
  clearOpeningError: () => void;
  addOpening: (type: OpeningType, preferredWall?: WallId) => ActionResult;
  updateOpening: (
    id: string,
    patch: Partial<
      Pick<Opening, 'wall' | 'offset' | 'width' | 'height' | 'sillHeight'>
    >,
  ) => ActionResult;
  removeOpening: (id: string) => void;

  // Furniture items
  selectItem: (id: string | null) => void;
  addItemFromCatalog: (
    catalogId: string,
    position?: { x: number; z: number },
  ) => void;
  updateItem: (
    id: string,
    patch: Partial<
      Pick<
        FurnitureItem,
        'x' | 'z' | 'rotationY' | 'width' | 'depth' | 'height' | 'color' | 'name'
      >
    >,
    options?: { skipSnap?: boolean },
  ) => void;
  rotateItem: (id: string, deltaDegrees: number) => void;
  duplicateItem: (id: string) => void;
  removeItem: (id: string) => void;
  applyLayoutItems: (items: FurnitureItem[], label: string) => void;
  setBudgetRates: (patch: { wallRatePerSqm?: number; floorRatePerSqm?: number }) => void;
  setCatalogItemPrice: (catalogId: string, price: number) => void;

  triggerCameraReset: () => void;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

// Track rapid continuous edits (dragging, sliders, typing) so they coalesce into one undo step
let lastCoalesceTag: string | null = null;
let lastCoalesceTime = 0;

function pushHistory(
  state: DesignStoreState,
  tag?: string,
): { past: Design[]; future: Design[] } {
  const now = Date.now();
  if (tag && tag === lastCoalesceTag && now - lastCoalesceTime < COALESCE_WINDOW_MS) {
    lastCoalesceTime = now;
    return { past: state.past, future: [] };
  }
  lastCoalesceTag = tag ?? null;
  lastCoalesceTime = now;

  const nextPast = [...state.past, state.design];
  if (nextPast.length > MAX_HISTORY) {
    nextPast.shift();
  }
  return { past: nextPast, future: [] };
}

function resetCoalesce(): void {
  lastCoalesceTag = null;
  lastCoalesceTime = 0;
}

export const useDesignStore = create<DesignStoreState>((set, get) => ({
  screen: 'home',
  viewMode: '2d',
  design: createDesignFromTemplate('living'),
  isReadOnly: false,
  past: [],
  future: [],
  selectedItemId: null,
  selectedOpeningId: null,
  snapEnabled: true,
  openingError: null,
  statusMessage: null,
  saveStatus: 'idle',
  lastSavedAt: null,
  saveError: null,
  cameraResetSignal: 0,

  openTemplate: (templateId) => {
    resetCoalesce();
    set({
      screen: 'editor',
      viewMode: '2d',
      isReadOnly: false,
      design: createDesignFromTemplate(templateId),
      past: [],
      future: [],
      selectedItemId: null,
      selectedOpeningId: null,
      openingError: null,
      statusMessage: null,
      saveStatus: 'idle',
      saveError: null,
      cameraResetSignal: 0,
    });
  },

  openDesign: (design, notice) => {
    resetCoalesce();
    set({
      screen: 'editor',
      viewMode: '2d',
      isReadOnly: false,
      design,
      past: [],
      future: [],
      selectedItemId: null,
      selectedOpeningId: null,
      openingError: null,
      statusMessage: notice ?? null,
      saveStatus: 'saved',
      lastSavedAt: design.updatedAt,
      saveError: null,
      cameraResetSignal: 0,
    });
  },

  openSharedDesign: (design, notice) => {
    resetCoalesce();
    set({
      screen: 'editor',
      viewMode: '3d',
      isReadOnly: true,
      design,
      past: [],
      future: [],
      selectedItemId: null,
      selectedOpeningId: null,
      openingError: null,
      statusMessage: notice ?? 'Opened shared design in read-only mode.',
      saveStatus: 'idle',
      saveError: null,
      cameraResetSignal: 0,
    });
  },

  editSharedCopy: () => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#d=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    set((state) => ({
      isReadOnly: false,
      statusMessage: 'Editing your own copy — changes now autosave locally.',
      design: {
        ...state.design,
        id: makeId('copy'),
        name: state.design.name.includes('(Copy)')
          ? state.design.name
          : `${state.design.name} (Copy)`,
        updatedAt: new Date().toISOString(),
      },
    }));
  },

  goHome: () => {
    resetCoalesce();
    set({
      screen: 'home',
      isReadOnly: false,
      selectedItemId: null,
      selectedOpeningId: null,
      openingError: null,
      statusMessage: null,
    });
  },

  setViewMode: (viewMode) => set({ viewMode, openingError: null }),

  setDesignName: (name) =>
    set((state) => {
      const history = pushHistory(state, 'design-name');
      return {
        ...history,
        design: {
          ...state.design,
          name,
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  setUnit: (unit) =>
    set((state) => {
      if (state.design.unit === unit) return state;
      const history = pushHistory(state);
      return {
        ...history,
        design: {
          ...state.design,
          unit,
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  setLighting: (lighting) =>
    set((state) => {
      if (state.design.lighting === lighting) return state;
      const history = pushHistory(state);
      return {
        ...history,
        statusMessage: lighting === 'evening' ? 'Evening lighting preset' : 'Day lighting preset',
        design: {
          ...state.design,
          lighting,
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  setRoomFinishes: (patch) =>
    set((state) => {
      const history = pushHistory(state, 'room-finishes');
      const nextFinishes: RoomFinishes = {
        ...state.design.room.finishes,
        ...patch,
      };
      const nextRooms = state.design.rooms.map((r) =>
        r.id === state.design.activeRoomId
          ? { ...r, finishes: { ...r.finishes, ...patch } }
          : r,
      );
      return {
        ...history,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          room: {
            ...state.design.room,
            finishes: nextFinishes,
          },
          rooms: nextRooms,
        },
      };
    }),

  selectRoom: (roomId) =>
    set((state) => {
      const found = state.design.rooms.find((r) => r.id === roomId);
      if (!found) return state;
      return {
        design: {
          ...state.design,
          activeRoomId: roomId,
          room: {
            ...state.design.room,
            finishes: found.finishes,
          },
        },
        selectedItemId: null,
        selectedOpeningId: null,
      };
    }),

  renameRoom: (roomId, name) =>
    set((state) => {
      const history = pushHistory(state, `room-name-${roomId}`);
      return {
        ...history,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          rooms: state.design.rooms.map((r) =>
            r.id === roomId ? { ...r, name: name.slice(0, 40) } : r,
          ),
        },
      };
    }),

  setRoomShape: (shape) =>
    set((state) => {
      const active =
        state.design.rooms.find((r) => r.id === state.design.activeRoomId) ??
        state.design.rooms[0];
      if (!active) return state;
      const b = getPolygonBounds(active.polygon);
      const nextPoly =
        shape === 'l-shape'
          ? createLShapePolygon(b.length, b.width)
          : shape === 'polygon'
            ? createHexagonPolygon(b.length, b.width)
            : createRectPolygon(b.length, b.width);

      // Translate around the room's existing centroid/box centre
      const shiftedPoly = nextPoly.map((p) => ({
        x: Math.round((p.x + b.cx) * 100) / 100,
        z: Math.round((p.z + b.cz) * 100) / 100,
      }));

      const rawRooms = state.design.rooms.map((r) =>
        r.id === active.id ? { ...r, shape, polygon: shiftedPoly } : r,
      );
      const { rooms: centeredRooms, shiftX, shiftZ } = recenterRooms(rawRooms);
      const bounds = getPlanBounds(centeredRooms);
      const history = pushHistory(state);

      return {
        ...history,
        statusMessage:
          shape === 'l-shape'
            ? 'Converted room to L-shape — drag corners in 2D.'
            : shape === 'polygon'
              ? 'Converted room to custom polygon — drag corners in 2D.'
              : 'Converted room to rectangle.',
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          room: {
            ...state.design.room,
            length: Math.max(ROOM_LIMITS.minLength, Math.min(ROOM_LIMITS.maxLength, Math.round(bounds.length * 100) / 100)),
            width: Math.max(ROOM_LIMITS.minWidth, Math.min(ROOM_LIMITS.maxWidth, Math.round(bounds.width * 100) / 100)),
            openings: shape === 'rect' ? state.design.room.openings : [],
          },
          rooms: centeredRooms,
          items: state.design.items.map((item) => ({
            ...item,
            x: Math.round((item.x + shiftX) * 100) / 100,
            z: Math.round((item.z + shiftZ) * 100) / 100,
          })),
        },
      };
    }),

  addConnectedRoom: (side = 'east') =>
    set((state) => {
      if (state.design.rooms.length >= 12) {
        return { statusMessage: 'Maximum of 12 rooms reached.' };
      }
      const active =
        state.design.rooms.find((r) => r.id === state.design.activeRoomId) ??
        state.design.rooms[0];
      const b = getPolygonBounds(active.polygon);
      const newL = Math.max(2.6, Math.min(4.2, Math.round(b.length * 0.78 * 10) / 10));
      const newW = b.width;
      let cx = b.maxX + newL / 2;
      let cz = b.cz;
      if (side === 'west') {
        cx = b.minX - newL / 2;
      } else if (side === 'south') {
        cx = b.cx;
        cz = b.maxZ + Math.max(2.6, Math.min(4, b.width * 0.75)) / 2;
      } else if (side === 'north') {
        cx = b.cx;
        cz = b.minZ - Math.max(2.6, Math.min(4, b.width * 0.75)) / 2;
      }
      const roomLen = side === 'north' || side === 'south' ? b.length : newL;
      const roomWid =
        side === 'north' || side === 'south'
          ? Math.max(2.6, Math.min(4, b.width * 0.75))
          : newW;

      const newRoom: FloorPlanRoom = {
        id: makeId('room'),
        name: `Room ${state.design.rooms.length + 1}`,
        shape: 'rect',
        polygon: createRectPolygon(roomLen, roomWid, cx, cz),
        finishes: {
          ...active.finishes,
          floorMaterial: active.finishes.floorMaterial === 'oak' ? 'walnut' : 'oak',
          floorColor: active.finishes.floorMaterial === 'oak' ? '#8F6D4D' : '#C4A57B',
        },
      };

      const { rooms: centeredRooms, shiftX, shiftZ } = recenterRooms([
        ...state.design.rooms,
        newRoom,
      ]);
      const bounds = getPlanBounds(centeredRooms);
      const history = pushHistory(state);

      return {
        ...history,
        statusMessage: `Added "${newRoom.name}" sharing an interior wall.`,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          activeRoomId: newRoom.id,
          room: {
            ...state.design.room,
            length: Math.max(ROOM_LIMITS.minLength, Math.min(ROOM_LIMITS.maxLength, Math.round(bounds.length * 100) / 100)),
            width: Math.max(ROOM_LIMITS.minWidth, Math.min(ROOM_LIMITS.maxWidth, Math.round(bounds.width * 100) / 100)),
            finishes: newRoom.finishes,
          },
          rooms: centeredRooms,
          items: state.design.items.map((item) => ({
            ...item,
            x: Math.round((item.x + shiftX) * 100) / 100,
            z: Math.round((item.z + shiftZ) * 100) / 100,
          })),
        },
      };
    }),

  removeRoom: (roomId) =>
    set((state) => {
      if (state.design.rooms.length <= 1) return state;
      const remaining = state.design.rooms.filter((r) => r.id !== roomId);
      const { rooms: centeredRooms, shiftX, shiftZ } = recenterRooms(remaining);
      const bounds = getPlanBounds(centeredRooms);
      const nextActive = centeredRooms[0];
      const history = pushHistory(state);
      return {
        ...history,
        statusMessage: 'Removed room from floor plan.',
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          activeRoomId: nextActive.id,
          room: {
            ...state.design.room,
            length: Math.max(ROOM_LIMITS.minLength, Math.min(ROOM_LIMITS.maxLength, Math.round(bounds.length * 100) / 100)),
            width: Math.max(ROOM_LIMITS.minWidth, Math.min(ROOM_LIMITS.maxWidth, Math.round(bounds.width * 100) / 100)),
            finishes: nextActive.finishes,
          },
          rooms: centeredRooms,
          items: state.design.items.map((item) =>
            clampItemToRoom(
              {
                ...item,
                x: Math.round((item.x + shiftX) * 100) / 100,
                z: Math.round((item.z + shiftZ) * 100) / 100,
              },
              {
                length: Math.max(ROOM_LIMITS.minLength, bounds.length),
                width: Math.max(ROOM_LIMITS.minWidth, bounds.width),
                height: state.design.room.height,
              },
            ),
          ),
        },
      };
    }),

  movePolygonVertex: (roomId, vertexIndex, point) =>
    set((state) => {
      if (state.isReadOnly) return state;
      const target = state.design.rooms.find((r) => r.id === roomId);
      if (!target || vertexIndex < 0 || vertexIndex >= target.polygon.length) {
        return state;
      }
      const nextX = Math.max(-12, Math.min(12, Math.round(point.x * 10) / 10));
      const nextZ = Math.max(-12, Math.min(12, Math.round(point.z * 10) / 10));
      const prevPt = target.polygon[vertexIndex];
      if (prevPt.x === nextX && prevPt.z === nextZ) return state;

      const updatedPoly = target.polygon.map((p, idx) =>
        idx === vertexIndex ? { x: nextX, z: nextZ } : p,
      );
      const nextRooms = state.design.rooms.map((r) =>
        r.id === roomId
          ? {
              ...r,
              shape: r.shape === 'rect' ? ('polygon' as RoomShape) : r.shape,
              polygon: ensureClockwise(updatedPoly),
            }
          : r,
      );
      const bounds = getPlanBounds(nextRooms);
      const history = pushHistory(state, `vertex-${roomId}-${vertexIndex}`);

      return {
        ...history,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          room: {
            ...state.design.room,
            length: Math.max(ROOM_LIMITS.minLength, Math.min(ROOM_LIMITS.maxLength, Math.round(bounds.length * 100) / 100)),
            width: Math.max(ROOM_LIMITS.minWidth, Math.min(ROOM_LIMITS.maxWidth, Math.round(bounds.width * 100) / 100)),
          },
          rooms: nextRooms,
        },
      };
    }),

  toggleSnap: () =>
    set((state) => ({
      snapEnabled: !state.snapEnabled,
      statusMessage: !state.snapEnabled ? 'Snap enabled (0.1 m grid & walls)' : 'Snap disabled',
    })),

  setStatusMessage: (statusMessage) => set({ statusMessage }),

  setSaveStatus: (saveStatus, savedAt, error = null) =>
    set((state) => ({
      saveStatus,
      lastSavedAt: savedAt ?? state.lastSavedAt,
      saveError: error,
    })),

  undo: () => {
    resetCoalesce();
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      const nextFuture = [state.design, ...state.future].slice(0, MAX_HISTORY);

      const validItem = previous.items.some((i) => i.id === state.selectedItemId)
        ? state.selectedItemId
        : null;
      const validOpening = previous.room.openings.some(
        (o) => o.id === state.selectedOpeningId,
      )
        ? state.selectedOpeningId
        : null;

      return {
        design: previous,
        past: nextPast,
        future: nextFuture,
        selectedItemId: validItem,
        selectedOpeningId: validOpening,
        openingError: null,
        statusMessage: 'Undid last change',
      };
    });
  },

  redo: () => {
    resetCoalesce();
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const nextFuture = state.future.slice(1);
      const nextPast = [...state.past, state.design].slice(-MAX_HISTORY);

      const validItem = next.items.some((i) => i.id === state.selectedItemId)
        ? state.selectedItemId
        : null;
      const validOpening = next.room.openings.some(
        (o) => o.id === state.selectedOpeningId,
      )
        ? state.selectedOpeningId
        : null;

      return {
        design: next,
        past: nextPast,
        future: nextFuture,
        selectedItemId: validItem,
        selectedOpeningId: validOpening,
        openingError: null,
        statusMessage: 'Redid change',
      };
    });
  },

  setRoomDimensions: (patch) =>
    set((state) => {
      if (state.isReadOnly) return state;
      const current = state.design.room;
      const nextLength =
        patch.length === undefined
          ? current.length
          : clampDimension(
              patch.length,
              ROOM_LIMITS.minLength,
              ROOM_LIMITS.maxLength,
              current.length,
            );
      const nextWidth =
        patch.width === undefined
          ? current.width
          : clampDimension(
              patch.width,
              ROOM_LIMITS.minWidth,
              ROOM_LIMITS.maxWidth,
              current.width,
            );
      const nextHeight =
        patch.height === undefined
          ? current.height
          : clampDimension(
              patch.height,
              ROOM_LIMITS.minHeight,
              ROOM_LIMITS.maxHeight,
              current.height,
            );

      if (
        nextLength === current.length &&
        nextWidth === current.width &&
        nextHeight === current.height
      ) {
        return state;
      }

      const history = pushHistory(state, 'room-dims');
      const nextRoomDims = {
        length: nextLength,
        width: nextWidth,
        height: nextHeight,
      };
      const clampedOpenings = current.openings.map((op) =>
        clampOpeningToRoom(op, nextRoomDims),
      );
      const clampedItems = state.design.items.map((item) =>
        clampItemToRoom(item, nextRoomDims),
      );
      const nextRooms = isSingleRectPlan(state.design.rooms)
        ? [
            {
              ...state.design.rooms[0],
              polygon: createRectPolygon(nextLength, nextWidth),
            },
          ]
        : state.design.rooms;

      return {
        ...history,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          room: {
            ...current,
            ...nextRoomDims,
            openings: clampedOpenings,
          },
          rooms: nextRooms,
          items: clampedItems,
        },
      };
    }),

  selectOpening: (id) =>
    set({
      selectedOpeningId: id,
      selectedItemId: id ? null : get().selectedItemId,
      openingError: null,
    }),

  clearOpeningError: () => set({ openingError: null }),

  addOpening: (type, preferredWall) => {
    const state = get();
    const defaultWall: WallId = type === 'door' ? 'south' : 'north';
    const placement = findOpeningPlacement(
      type,
      state.design.room,
      preferredWall ?? defaultWall,
    );

    if (!placement) {
      const error = `No space left on any wall for another ${type}. Make a wall longer or resize an existing opening.`;
      set({ openingError: error });
      return { ok: false, error };
    }

    const newOpening: Opening = {
      id: makeId(type),
      ...placement,
    };
    const history = pushHistory(state);

    set({
      ...history,
      selectedOpeningId: newOpening.id,
      selectedItemId: null,
      openingError: null,
      design: {
        ...state.design,
        updatedAt: new Date().toISOString(),
        room: {
          ...state.design.room,
          openings: [...state.design.room.openings, newOpening],
        },
      },
    });
    return { ok: true };
  },

  updateOpening: (id, patch) => {
    const state = get();
    if (state.isReadOnly) return { ok: false, error: 'Shared view is read-only.' };
    const current = state.design.room.openings.find((o) => o.id === id);
    if (!current) return { ok: false, error: 'Opening not found.' };

    const targetWall = patch.wall ?? current.wall;
    const rawCandidate: Opening = {
      ...current,
      ...patch,
      wall: targetWall,
    };

    let candidate = clampOpeningToRoom(rawCandidate, state.design.room);

    if (patch.wall && patch.wall !== current.wall) {
      const clearOffset = findAvailableOpeningOffset(
        targetWall,
        candidate.width,
        state.design.room,
        id,
      );
      if (clearOffset === null) {
        const error = `No clear space on the ${targetWall} wall for this ${current.type}.`;
        set({ openingError: error });
        return { ok: false, error };
      }
      candidate = clampOpeningToRoom(
        { ...candidate, offset: clearOffset },
        state.design.room,
      );
    }

    const collides = state.design.room.openings.some(
      (other) => other.id !== id && openingsOverlap(candidate, other, 0.04),
    );
    if (collides) {
      const error = `Cannot overlap another opening on the ${candidate.wall} wall.`;
      set({ openingError: error });
      return { ok: false, error };
    }

    const unchanged =
      candidate.wall === current.wall &&
      candidate.offset === current.offset &&
      candidate.width === current.width &&
      candidate.height === current.height &&
      candidate.sillHeight === current.sillHeight;
    if (unchanged) return { ok: true };

    const history = pushHistory(state, `opening-${id}`);

    set({
      ...history,
      openingError: null,
      design: {
        ...state.design,
        updatedAt: new Date().toISOString(),
        room: {
          ...state.design.room,
          openings: state.design.room.openings.map((o) =>
            o.id === id ? candidate : o,
          ),
        },
      },
    });
    return { ok: true };
  },

  removeOpening: (id) =>
    set((state) => {
      if (!state.design.room.openings.some((o) => o.id === id)) return state;
      const history = pushHistory(state);
      return {
        ...history,
        selectedOpeningId:
          state.selectedOpeningId === id ? null : state.selectedOpeningId,
        openingError: null,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          room: {
            ...state.design.room,
            openings: state.design.room.openings.filter((o) => o.id !== id),
          },
        },
      };
    }),

  selectItem: (id) =>
    set({
      selectedItemId: id,
      selectedOpeningId: id ? null : get().selectedOpeningId,
      openingError: null,
    }),

  addItemFromCatalog: (catalogId, position) => {
    const entry = getCatalogItem(catalogId);
    if (!entry) return;

    const state = get();
    const room = state.design.room;
    const spot =
      position ??
      findClearSpotForItem(
        entry.width,
        entry.depth,
        room,
        state.design.items,
        entry.isRug,
      );

    const rawItem: FurnitureItem = {
      id: makeId('item'),
      catalogId: entry.id,
      name: entry.name,
      x: spot.x,
      z: spot.z,
      rotationY: 0,
      width: entry.width,
      depth: entry.depth,
      height: entry.height,
      color: entry.defaultColor,
    };

    const placed = state.snapEnabled
      ? snapItemPosition(rawItem, room, { snapToGrid: true, snapToWalls: true })
      : clampItemToRoom(rawItem, room);

    const history = pushHistory(state);

    set({
      ...history,
      selectedItemId: placed.id,
      selectedOpeningId: null,
      openingError: null,
      design: {
        ...state.design,
        updatedAt: new Date().toISOString(),
        items: [...state.design.items, placed],
      },
    });
  },

  updateItem: (id, patch, options) =>
    set((state) => {
      if (state.isReadOnly) return state;
      const current = state.design.items.find((i) => i.id === id);
      if (!current) return state;

      const merged: FurnitureItem = { ...current, ...patch };
      const moving = patch.x !== undefined || patch.z !== undefined;
      const shouldSnap = state.snapEnabled && moving && !options?.skipSnap;

      const nextItem = shouldSnap
        ? snapItemPosition(merged, state.design.room, {
            snapToGrid: true,
            snapToWalls: true,
          })
        : clampItemToRoom(merged, state.design.room);

      const unchanged =
        nextItem.x === current.x &&
        nextItem.z === current.z &&
        nextItem.rotationY === current.rotationY &&
        nextItem.width === current.width &&
        nextItem.depth === current.depth &&
        nextItem.height === current.height &&
        nextItem.color === current.color &&
        nextItem.name === current.name;
      if (unchanged) return state;

      const history = pushHistory(state, `item-${id}`);

      return {
        ...history,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          items: state.design.items.map((item) =>
            item.id === id ? nextItem : item,
          ),
        },
      };
    }),

  rotateItem: (id, deltaDegrees) => {
    const state = get();
    const current = state.design.items.find((i) => i.id === id);
    if (!current) return;
    resetCoalesce();
    get().updateItem(
      id,
      { rotationY: current.rotationY + degreesToRadians(deltaDegrees) },
      { skipSnap: true },
    );
  },

  duplicateItem: (id) => {
    const state = get();
    const current = state.design.items.find((i) => i.id === id);
    if (!current) return;

    const spot = findClearSpotForItem(
      current.width,
      current.depth,
      state.design.room,
      state.design.items,
      getCatalogItem(current.catalogId)?.isRug,
    );

    const copy: FurnitureItem = clampItemToRoom(
      {
        ...current,
        id: makeId('item'),
        x: spot.x === 0 && spot.z === 0 ? current.x + 0.4 : spot.x,
        z: spot.x === 0 && spot.z === 0 ? current.z + 0.4 : spot.z,
      },
      state.design.room,
    );

    const history = pushHistory(state);

    set({
      ...history,
      selectedItemId: copy.id,
      selectedOpeningId: null,
      design: {
        ...state.design,
        updatedAt: new Date().toISOString(),
        items: [...state.design.items, copy],
      },
    });
  },

  removeItem: (id) =>
    set((state) => {
      if (!state.design.items.some((i) => i.id === id)) return state;
      const history = pushHistory(state);
      return {
        ...history,
        selectedItemId: state.selectedItemId === id ? null : state.selectedItemId,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          items: state.design.items.filter((i) => i.id !== id),
        },
      };
    }),

  applyLayoutItems: (items, label) =>
    set((state) => {
      const history = pushHistory(state);
      const uniqueItems = items.map((item, idx) => ({
        ...item,
        id: makeId(`auto-${idx}`),
      }));
      return {
        ...history,
        selectedItemId: null,
        selectedOpeningId: null,
        statusMessage: `Applied "${label}" (${uniqueItems.length} items). Press Ctrl+Z to undo.`,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          items: uniqueItems,
        },
      };
    }),

  setBudgetRates: (patch) =>
    set((state) => {
      const current = getEffectiveBudgetConfig(state.design);
      const wallRate =
        patch.wallRatePerSqm !== undefined && Number.isFinite(patch.wallRatePerSqm)
          ? Math.max(0, Math.min(100_000, Math.round(patch.wallRatePerSqm)))
          : current.wallRatePerSqm;
      const floorRate =
        patch.floorRatePerSqm !== undefined && Number.isFinite(patch.floorRatePerSqm)
          ? Math.max(0, Math.min(100_000, Math.round(patch.floorRatePerSqm)))
          : current.floorRatePerSqm;
      const history = pushHistory(state, 'budget-rates');
      return {
        ...history,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          budget: {
            ...current,
            wallRatePerSqm: wallRate,
            floorRatePerSqm: floorRate,
          },
        },
      };
    }),

  setCatalogItemPrice: (catalogId, price) =>
    set((state) => {
      const current = getEffectiveBudgetConfig(state.design);
      const safe = Number.isFinite(price)
        ? Math.max(0, Math.min(10_000_000, Math.round(price)))
        : 0;
      const history = pushHistory(state, `budget-item-${catalogId}`);
      return {
        ...history,
        design: {
          ...state.design,
          updatedAt: new Date().toISOString(),
          budget: {
            ...current,
            itemPriceOverrides: {
              ...current.itemPriceOverrides,
              [catalogId]: safe,
            },
          },
        },
      };
    }),

  triggerCameraReset: () =>
    set((state) => ({ cameraResetSignal: state.cameraResetSignal + 1 })),
}));
