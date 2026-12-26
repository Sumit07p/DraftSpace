import type {
  Design,
  FloorPlanRoom,
  RoomFinishes,
  RoomTemplate,
  TemplateId,
} from '../types/design';
import { DESIGN_SCHEMA_VERSION } from '../types/design';
import {
  createLShapePolygon,
  createRectPolygon,
} from '../geometry/polygon';
import { ROOM_LIMITS } from '../geometry/room';

export const ROOM_TEMPLATES: readonly RoomTemplate[] = [
  {
    id: 'living',
    name: 'Living Room',
    description: 'Bright open seating space for sofas, tables, and media.',
    length: 5.5,
    width: 4.5,
    height: 2.8,
    wallColor: '#F3F1EC',
    floorColor: '#C4A57B',
    floorMaterial: 'oak',
    wallMaterial: 'plaster',
    shape: 'rect',
  },
  {
    id: 'bedroom',
    name: 'Bedroom',
    description: 'Comfortable primary bedroom with wall space for a wardrobe.',
    length: 4.4,
    width: 3.8,
    height: 2.7,
    wallColor: '#EEF1F0',
    floorColor: '#B89B74',
    floorMaterial: 'oak',
    wallMaterial: 'paint',
    shape: 'rect',
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    description: 'Practical layout suited for counters, cabinets, and dining.',
    length: 4.8,
    width: 3.6,
    height: 2.7,
    wallColor: '#F5F6F4',
    floorColor: '#D6D8D5',
    floorMaterial: 'tile',
    wallMaterial: 'plaster',
    shape: 'rect',
  },
  {
    id: 'study',
    name: 'Study',
    description: 'Focused home office with room for a desk, chair, and shelving.',
    length: 3.6,
    width: 3.2,
    height: 2.7,
    wallColor: '#E9ECEF',
    floorColor: '#8B6D4E',
    floorMaterial: 'walnut',
    wallMaterial: 'paint',
    shape: 'rect',
  },
  {
    id: 'blank',
    name: 'Blank Room',
    description: 'Start from a clean rectangular shell and set every dimension.',
    length: 5.0,
    width: 4.0,
    height: 2.8,
    wallColor: '#F5F4F0',
    floorColor: '#D5D2CA',
    floorMaterial: 'concrete',
    wallMaterial: 'plaster',
    shape: 'rect',
  },
  {
    id: 'l-shape',
    name: 'L-Shape Living',
    description: 'Open living & dining nook with draggable polygon corners.',
    length: 6.4,
    width: 5.0,
    height: 2.8,
    wallColor: '#F3F1EC',
    floorColor: '#C4A57B',
    floorMaterial: 'oak',
    wallMaterial: 'plaster',
    shape: 'l-shape',
  },
  {
    id: 'two-room',
    name: '2-Room Suite',
    description: 'Connected Living Room + Bedroom sharing an interior wall.',
    length: 8.4,
    width: 4.4,
    height: 2.8,
    wallColor: '#F3F1EC',
    floorColor: '#C4A57B',
    floorMaterial: 'oak',
    wallMaterial: 'plaster',
    shape: 'rect',
    isMultiRoom: true,
  },
] as const;

export function getTemplateById(id: TemplateId): RoomTemplate {
  return ROOM_TEMPLATES.find((t) => t.id === id) ?? ROOM_TEMPLATES[4];
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `design-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDesignFromTemplate(templateId: TemplateId): Design {
  const template = getTemplateById(templateId);
  const id = generateId();

  const baseFinishes: RoomFinishes = {
    wallColor: template.wallColor,
    wallMaterial: template.wallMaterial,
    floorColor: template.floorColor,
    floorMaterial: template.floorMaterial,
    ceilingColor: '#FFFFFF',
  };

  let rooms: FloorPlanRoom[];
  if (template.id === 'two-room') {
    rooms = [
      {
        id: `${id}-room-living`,
        name: 'Living Room',
        shape: 'rect',
        polygon: createRectPolygon(4.8, 4.4, -1.8, 0),
        finishes: baseFinishes,
      },
      {
        id: `${id}-room-bedroom`,
        name: 'Bedroom',
        shape: 'rect',
        polygon: createRectPolygon(3.6, 4.4, 2.4, 0),
        finishes: {
          ...baseFinishes,
          wallColor: '#EEF1F0',
          floorColor: '#B89B74',
          floorMaterial: 'walnut',
        },
      },
    ];
  } else if (template.id === 'l-shape') {
    rooms = [
      {
        id: `${id}-room-1`,
        name: 'L-Shape Living',
        shape: 'l-shape',
        polygon: createLShapePolygon(template.length, template.width),
        finishes: baseFinishes,
      },
    ];
  } else {
    rooms = [
      {
        id: `${id}-room-1`,
        name: template.id === 'blank' ? 'Main Room' : template.name,
        shape: 'rect',
        polygon: createRectPolygon(template.length, template.width),
        finishes: baseFinishes,
      },
    ];
  }

  const defaultOpenings =
    template.id === 'blank' || template.id === 'l-shape' || template.id === 'two-room'
      ? []
      : [
          {
            id: `${id}-door-1`,
            type: 'door' as const,
            wall: 'south' as const,
            offset: Math.round(template.length * 0.16 * 100) / 100,
            width: 0.9,
            height: 2.1,
            sillHeight: 0,
          },
          {
            id: `${id}-win-1`,
            type: 'window' as const,
            wall: 'north' as const,
            offset: Math.round(((template.length - 1.6) / 2) * 100) / 100,
            width: 1.6,
            height: 1.25,
            sillHeight: 0.9,
          },
        ];

  return {
    schemaVersion: DESIGN_SCHEMA_VERSION,
    id,
    name: template.id === 'blank' ? 'Untitled Room' : template.name,
    updatedAt: new Date().toISOString(),
    unit: 'm',
    lighting: 'day',
    room: {
      length: template.length,
      width: template.width,
      height: template.height,
      wallThickness: ROOM_LIMITS.defaultWallThickness,
      finishes: baseFinishes,
      openings: defaultOpenings,
    },
    rooms,
    activeRoomId: rooms[0].id,
    items: [],
  };
}
