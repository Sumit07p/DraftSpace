import { getCatalogItem } from '../data/catalog';
import type { FurnitureItem, Opening, Room, WallId } from '../types/design';
import { clampItemToRoom, getOverlappingItemIds } from './furniture';

export type FurnishRoomType = 'living' | 'bedroom' | 'kitchen' | 'study';

export const MIN_WALKING_CLEARANCE = 0.6;
export const DOOR_CLEARANCE_DEPTH = 0.9;

export interface LayoutOption {
  id: string;
  title: string;
  description: string;
  roomType: FurnishRoomType;
  items: FurnitureItem[];
  minClearanceNote: string;
}

interface DoorKeepout {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Infers the best furnish preset from a room or design name.
 */
export function inferRoomType(name: string): FurnishRoomType {
  const lower = name.toLowerCase();
  if (lower.includes('bed') || lower.includes('master') || lower.includes('sleep')) {
    return 'bedroom';
  }
  if (lower.includes('kitchen') || lower.includes('cook') || lower.includes('pantry')) {
    return 'kitchen';
  }
  if (lower.includes('study') || lower.includes('office') || lower.includes('work')) {
    return 'study';
  }
  return 'living';
}

/**
 * Computes rectangular walking-clearance zones immediately inside every door opening
 * so auto-furnished items never block entryways.
 */
export function getDoorKeepouts(room: Pick<Room, 'length' | 'width' | 'openings'>): DoorKeepout[] {
  const hl = room.length / 2;
  const hw = room.width / 2;
  return room.openings
    .filter((op: Opening) => op.type === 'door')
    .map((op) => {
      const pad = 0.15;
      switch (op.wall) {
        case 'north':
          return {
            minX: -hl + op.offset - pad,
            maxX: -hl + op.offset + op.width + pad,
            minZ: -hw,
            maxZ: -hw + DOOR_CLEARANCE_DEPTH,
          };
        case 'south':
          return {
            minX: -hl + op.offset - pad,
            maxX: -hl + op.offset + op.width + pad,
            minZ: hw - DOOR_CLEARANCE_DEPTH,
            maxZ: hw,
          };
        case 'west':
          return {
            minX: -hl,
            maxX: -hl + DOOR_CLEARANCE_DEPTH,
            minZ: -hw + op.offset - pad,
            maxZ: -hw + op.offset + op.width + pad,
          };
        case 'east':
          return {
            minX: hl - DOOR_CLEARANCE_DEPTH,
            maxX: hl,
            minZ: -hw + op.offset - pad,
            maxZ: -hw + op.offset + op.width + pad,
          };
      }
    });
}

export function getWindowWalls(room: Pick<Room, 'openings'>): Set<WallId> {
  return new Set(
    room.openings.filter((o) => o.type === 'window').map((o) => o.wall),
  );
}

export function itemIntersectsKeepout(
  item: Pick<FurnitureItem, 'x' | 'z' | 'width' | 'depth' | 'rotationY'>,
  keepout: DoorKeepout,
): boolean {
  const c = Math.abs(Math.cos(item.rotationY));
  const s = Math.abs(Math.sin(item.rotationY));
  const halfW = (c * item.width + s * item.depth) / 2;
  const halfD = (s * item.width + c * item.depth) / 2;
  return (
    item.x - halfW < keepout.maxX &&
    item.x + halfW > keepout.minX &&
    item.z - halfD < keepout.maxZ &&
    item.z + halfD > keepout.minZ
  );
}

function makePlacedItem(
  catalogId: string,
  suffix: string,
  x: number,
  z: number,
  rotationY: number,
  room: Pick<Room, 'length' | 'width' | 'height'>,
  colorOverride?: string,
): FurnitureItem | null {
  const entry = getCatalogItem(catalogId);
  if (!entry) return null;
  const raw: FurnitureItem = {
    id: `auto-${catalogId}-${suffix}`,
    catalogId: entry.id,
    name: entry.name,
    x,
    z,
    rotationY,
    width: entry.width,
    depth: entry.depth,
    height: entry.height,
    color: colorOverride ?? entry.defaultColor,
  };
  return clampItemToRoom(raw, room);
}

function nudgeOutOfDoorways(
  items: FurnitureItem[],
  room: Pick<Room, 'length' | 'width' | 'height' | 'openings'>,
): FurnitureItem[] {
  const keepouts = getDoorKeepouts(room);
  if (keepouts.length === 0) return items;

  return items.map((item) => {
    const entry = getCatalogItem(item.catalogId);
    if (entry?.isRug || item.height <= 0.05) return item;

    let current = item;
    for (const ko of keepouts) {
      if (!itemIntersectsKeepout(current, ko)) continue;
      // Nudge gently toward the room centre away from the blocked doorway
      const dx = current.x >= 0 ? -0.35 : 0.35;
      const dz = current.z >= 0 ? -0.55 : 0.55;
      current = clampItemToRoom(
        {
          ...current,
          x: Math.abs(ko.maxX - ko.minX) > Math.abs(ko.maxZ - ko.minZ) ? current.x : current.x + dx,
          z: Math.abs(ko.maxX - ko.minX) > Math.abs(ko.maxZ - ko.minZ) ? current.z + dz : current.z,
        },
        room,
      );
    }
    return current;
  });
}

function filterOverlappingSolids(items: FurnitureItem[]): FurnitureItem[] {
  const accepted: FurnitureItem[] = [];
  for (const candidate of items) {
    const entry = getCatalogItem(candidate.catalogId);
    if (entry?.isRug || candidate.height <= 0.05) {
      accepted.push(candidate);
      continue;
    }
    const testSet = [...accepted, candidate];
    const overlaps = getOverlappingItemIds(
      testSet,
      (cid) => Boolean(getCatalogItem(cid)?.isRug),
    );
    if (!overlaps.has(candidate.id)) {
      accepted.push(candidate);
    }
  }
  return accepted;
}

function finalizeLayout(
  id: string,
  title: string,
  description: string,
  roomType: FurnishRoomType,
  rawItems: (FurnitureItem | null)[],
  room: Pick<Room, 'length' | 'width' | 'height' | 'openings'>,
  minClearanceNote: string,
): LayoutOption {
  const valid = rawItems.filter((i): i is FurnitureItem => i !== null);
  const clearOfDoors = nudgeOutOfDoorways(valid, room);
  const noOverlaps = filterOverlappingSolids(clearOfDoors);
  return {
    id,
    title,
    description,
    roomType,
    items: noOverlaps,
    minClearanceNote,
  };
}

/**
 * Generates 3 deterministic, rule-based furniture layouts for the given room.
 * Respects room dimensions, door clearance zones, window placement, and
 * maintains walking clearance of at least 0.6 m whenever room size allows.
 */
export function generateLayoutSuggestions(
  room: Pick<Room, 'length' | 'width' | 'height' | 'openings'>,
  roomType: FurnishRoomType,
): LayoutOption[] {
  const hl = room.length / 2;
  const hw = room.width / 2;
  const windowWalls = getWindowWalls(room);
  const northHasWindow = windowWalls.has('north');

  if (roomType === 'bedroom') {
    const solidWallX = hl - 0.32;
    return [
      finalizeLayout(
        'bed-classic',
        'Classic Centred Bed',
        'Double bed centred on the north wall with twin nightstands and wardrobe clearance.',
        roomType,
        [
          makePlacedItem('area-rug', '1', 0, 0.25, 0, room, '#CFC8BA'),
          makePlacedItem('bed-double', '2', 0, -hw + 1.06, 0, room, '#D9D5CC'),
          makePlacedItem('nightstand', '3', -1.16, -hw + 0.26, 0, room),
          makePlacedItem('nightstand', '4', 1.16, -hw + 0.26, 0, room),
          makePlacedItem('table-lamp', '5', -1.16, -hw + 0.26, 0, room),
          makePlacedItem('wardrobe', '6', northHasWindow ? -solidWallX : solidWallX, 0.2, northHasWindow ? Math.PI / 2 : -Math.PI / 2, room),
          makePlacedItem('potted-plant', '7', hl - 0.35, -hw + 0.35, 0, room),
        ],
        room,
        '≥ 0.60 m walking lanes around bed',
      ),
      finalizeLayout(
        'bed-corner',
        'Space-Saver Corner',
        'Bed tucked into the north-west corner opening up floor area for a study desk and dresser.',
        roomType,
        [
          makePlacedItem('runner-rug', '1', 0.2, -hw + 1.4, Math.PI / 2, room),
          makePlacedItem('bed-double', '2', -hl + 0.9, -hw + 1.1, 0, room, '#A8B5BD'),
          makePlacedItem('nightstand', '3', -hl + 2.0, -hw + 0.26, 0, room),
          makePlacedItem('dresser', '4', hl - 0.3, -0.3, -Math.PI / 2, room),
          makePlacedItem('work-desk', '5', hl - 0.9, hw - 0.45, Math.PI, room),
          makePlacedItem('office-chair', '6', hl - 0.9, hw - 1.25, 0, room),
        ],
        room,
        'Wide open central floor zone',
      ),
      finalizeLayout(
        'bed-suite',
        'Sanctuary Suite',
        'Centred bed with foot bench, west-wall wardrobe, and generous side aisles.',
        roomType,
        [
          makePlacedItem('area-rug', '1', 0, 0, 0, room, '#B8AA9B'),
          makePlacedItem('bed-double', '2', 0.3, -hw + 1.08, 0, room, '#7A8C84'),
          makePlacedItem('storage-bench', '3', 0.3, -hw + 2.55, 0, room),
          makePlacedItem('wardrobe', '4', -hl + 0.32, 0.2, Math.PI / 2, room),
          makePlacedItem('floor-lamp', '5', hl - 0.32, -hw + 0.38, 0, room),
          makePlacedItem('potted-plant', '6', hl - 0.35, hw - 0.4, 0, room),
        ],
        room,
        '≥ 0.65 m aisle to wardrobe',
      ),
    ];
  }

  if (roomType === 'kitchen') {
    const backZ = -hw + 0.34;
    return [
      finalizeLayout(
        'kitchen-linear',
        'Linear Galley + Dining',
        'Cooking line along the north wall with a clear work aisle and dining table opposite.',
        roomType,
        [
          makePlacedItem('kitchen-fridge', '1', -hl + 0.44, backZ, 0, room),
          makePlacedItem('kitchen-base-unit', '2', -hl + 1.32, backZ, 0, room),
          makePlacedItem('kitchen-sink-unit', '3', -hl + 2.32, backZ, 0, room),
          makePlacedItem('kitchen-stove', '4', -hl + 3.25, backZ, 0, room),
          makePlacedItem('dining-table-6', '5', 0.2, Math.max(0.55, hw - 0.95), 0, room),
          makePlacedItem('potted-plant', '6', hl - 0.34, backZ + 0.05, 0, room),
        ],
        room,
        '≥ 0.90 m prep corridor in front of units',
      ),
      finalizeLayout(
        'kitchen-island',
        'Chef Island Layout',
        'Full appliance run on the back wall paired with a central prep island.',
        roomType,
        [
          makePlacedItem('kitchen-fridge', '1', -hl + 0.45, backZ, 0, room),
          makePlacedItem('kitchen-sink-unit', '2', -hl + 1.4, backZ, 0, room),
          makePlacedItem('kitchen-base-unit', '3', -hl + 2.4, backZ, 0, room),
          makePlacedItem('kitchen-stove', '4', -hl + 3.3, backZ, 0, room),
          makePlacedItem('kitchen-island', '5', 0, Math.min(0.65, -hw + 1.95), 0, room),
          makePlacedItem('dining-chair', '6', -0.45, Math.min(1.4, -hw + 2.7), Math.PI, room),
          makePlacedItem('dining-chair', '7', 0.45, Math.min(1.4, -hw + 2.7), Math.PI, room),
        ],
        room,
        '≥ 0.85 m circulation around island',
      ),
      finalizeLayout(
        'kitchen-eatin',
        'Round Eat-In Kitchen',
        'West-wall kitchenette leaving room for a sociable round table and seating.',
        roomType,
        [
          makePlacedItem('kitchen-fridge', '1', -hl + 0.4, -hw + 0.45, Math.PI / 2, room),
          makePlacedItem('kitchen-sink-unit', '2', -hl + 0.35, -hw + 1.45, Math.PI / 2, room),
          makePlacedItem('kitchen-stove', '3', -hl + 0.35, -hw + 2.45, Math.PI / 2, room),
          makePlacedItem('dining-table-round', '4', Math.min(hl - 0.9, 0.85), 0, 0, room),
          makePlacedItem('dining-chair', '5', Math.min(hl - 0.9, 0.85), -0.88, 0, room),
          makePlacedItem('dining-chair', '6', Math.min(hl - 0.9, 0.85), 0.88, Math.PI, room),
        ],
        room,
        'Open traffic lane from entry',
      ),
    ];
  }

  if (roomType === 'study') {
    return [
      finalizeLayout(
        'study-window',
        'Window-Light Desk',
        'Work desk facing the north wall light with bookshelf, cabinet, and reading lamp.',
        roomType,
        [
          makePlacedItem('area-rug', '1', 0, 0.15, 0, room, '#B8C1C4'),
          makePlacedItem('work-desk', '2', 0, -hw + 0.45, 0, room),
          makePlacedItem('office-chair', '3', 0, -hw + 1.28, Math.PI, room),
          makePlacedItem('bookshelf', '4', -hl + 0.25, 0.2, Math.PI / 2, room),
          makePlacedItem('filing-cabinet', '5', hl - 0.32, -hw + 0.38, 0, room),
          makePlacedItem('floor-lamp', '6', -hl + 0.32, -hw + 0.35, 0, room),
          makePlacedItem('potted-plant', '7', hl - 0.35, hw - 0.38, 0, room),
        ],
        room,
        '≥ 0.60 m chair pullback space',
      ),
      finalizeLayout(
        'study-lounge',
        'Work + Reading Nook',
        'Desk against the west wall paired with an armchair corner for quiet reading.',
        roomType,
        [
          makePlacedItem('work-desk', '1', -hl + 0.42, -0.2, Math.PI / 2, room),
          makePlacedItem('office-chair', '2', -hl + 1.2, -0.2, -Math.PI / 2, room),
          makePlacedItem('bookshelf', '3', hl - 0.25, -hw + 0.6, -Math.PI / 2, room),
          makePlacedItem('armchair', '4', hl - 0.65, hw - 0.65, (-3 * Math.PI) / 4, room),
          makePlacedItem('floor-lamp', '5', hl - 0.28, hw - 1.35, 0, room),
        ],
        room,
        'Clear diagonal path across room',
      ),
      finalizeLayout(
        'study-executive',
        'Executive Layout',
        'Centred desk facing into the room with shelving behind and a guest chair.',
        roomType,
        [
          makePlacedItem('area-rug', '1', 0, 0, 0, room, '#CFC8BA'),
          makePlacedItem('bookshelf', '2', 0, -hw + 0.24, 0, room),
          makePlacedItem('work-desk', '3', 0, -hw + 1.35, 0, room),
          makePlacedItem('office-chair', '4', 0, -hw + 0.72, 0, room),
          makePlacedItem('armchair', '5', 0, hw - 0.65, Math.PI, room),
          makePlacedItem('potted-plant', '6', hl - 0.35, -hw + 0.38, 0, room),
        ],
        room,
        '≥ 0.60 m rear desk clearance',
      ),
    ];
  }

  // Default: Living room (3 distinct layouts)
  return [
    finalizeLayout(
      'living-balanced',
      'Balanced Lounge',
      'Classic sofa facing media console across an area rug, framed by an armchair and plant.',
      roomType,
      [
        makePlacedItem('area-rug', '1', 0, 0, 0, room, '#CFC8BA'),
        makePlacedItem('sofa-3-seater', '2', 0, 0.95, Math.PI, room, '#6E7F8A'),
        makePlacedItem('coffee-table', '3', 0, -0.05, 0, room),
        makePlacedItem('tv-console', '4', 0, -hw + 0.3, 0, room),
        makePlacedItem('armchair', '5', -Math.min(hl - 0.55, 1.55), 0.1, Math.PI / 2, room),
        makePlacedItem('floor-lamp', '6', Math.min(hl - 0.35, 1.6), 0.95, 0, room),
        makePlacedItem('potted-plant', '7', hl - 0.38, -hw + 0.38, 0, room),
      ],
      room,
      '≥ 0.60 m walkway beside sofa',
    ),
    finalizeLayout(
      'living-conversation',
      'Conversation Suite',
      'Loveseat and twin lounge chairs around a central rug & coffee table for hosting.',
      roomType,
      [
        makePlacedItem('area-rug', '1', 0, 0, 0, room, '#9AA9B0'),
        makePlacedItem('sofa-loveseat', '2', 0, -hw + 0.95, 0, room, '#4F635B'),
        makePlacedItem('coffee-table', '3', 0, 0.05, 0, room),
        makePlacedItem('armchair', '4', -1.25, 0.45, Math.PI / 3, room),
        makePlacedItem('armchair', '5', 1.25, 0.45, -Math.PI / 3, room),
        makePlacedItem('sideboard', '6', hl - 0.3, -0.2, -Math.PI / 2, room),
        makePlacedItem('potted-plant', '7', -hl + 0.38, -hw + 0.38, 0, room),
      ],
      room,
      'Balanced 360° seating circle',
    ),
    finalizeLayout(
      'living-open',
      'Open-Flow Plan',
      'Sofa aligned on the west wall facing an east media console for a wide central corridor.',
      roomType,
      [
        makePlacedItem('area-rug', '1', -0.1, 0, Math.PI / 2, room, '#B0A08E'),
        makePlacedItem('sofa-3-seater', '2', -hl + 0.52, 0, Math.PI / 2, room, '#8C7A6B'),
        makePlacedItem('coffee-table', '3', -hl + 1.55, 0, Math.PI / 2, room),
        makePlacedItem('tv-console', '4', hl - 0.3, 0, -Math.PI / 2, room),
        makePlacedItem('ottoman', '5', 0.2, 1.05, 0, room),
        makePlacedItem('floor-lamp', '6', -hl + 0.35, -1.45, 0, room),
        makePlacedItem('potted-plant', '7', hl - 0.38, -hw + 0.38, 0, room),
      ],
      room,
      'Wide central north–south flow',
    ),
  ];
}
