export const DESIGN_SCHEMA_VERSION = 2 as const;
export const LEGACY_SCHEMA_VERSION = 1 as const;

export type LengthUnit = 'm' | 'ft';
export type ViewMode = '2d' | '3d' | 'walk';
export type LightingPreset = 'day' | 'evening';
export type WallId = 'north' | 'east' | 'south' | 'west';
export type RoomShape = 'rect' | 'l-shape' | 'polygon';

export type FloorMaterial = 'oak' | 'walnut' | 'tile' | 'concrete' | 'carpet';
export type WallMaterial = 'plaster' | 'paint' | 'brick' | 'panel';

export type OpeningType = 'door' | 'window';

export interface Point2D {
  /** World X coordinate in metres */
  x: number;
  /** World Z coordinate in metres */
  z: number;
}

export interface Opening {
  id: string;
  type: OpeningType;
  wall: WallId;
  /** Metres from the start of the wall segment */
  offset: number;
  width: number;
  height: number;
  /** Metres from floor surface (0 for doors) */
  sillHeight: number;
}

export interface RoomFinishes {
  wallColor: string;
  wallMaterial: WallMaterial;
  floorColor: string;
  floorMaterial: FloorMaterial;
  ceilingColor: string;
}

/**
 * Primary bounding room envelope kept for full compatibility with v1 helpers,
 * openings, furniture bounds, and camera framing.
 */
export interface Room {
  /** Interior length along the X axis (metres) */
  length: number;
  /** Interior width along the Z axis (metres) */
  width: number;
  /** Floor-to-ceiling height along the Y axis (metres) */
  height: number;
  /** Structural wall thickness (metres) */
  wallThickness: number;
  finishes: RoomFinishes;
  openings: Opening[];
}

/**
 * Individual room polygon in a Version 2 single- or multi-room floor plan.
 */
export interface FloorPlanRoom {
  id: string;
  name: string;
  shape: RoomShape;
  /** Ordered polygon vertices in metres (clockwise in XZ top-down view) */
  polygon: Point2D[];
  finishes: RoomFinishes;
}

export interface FurnitureItem {
  id: string;
  catalogId: string;
  name: string;
  /** Centre X position relative to plan origin (metres) */
  x: number;
  /** Centre Z position relative to plan origin (metres) */
  z: number;
  /** Rotation around the Y axis (radians) */
  rotationY: number;
  width: number;
  depth: number;
  height: number;
  color: string;
}

export interface BudgetConfig {
  /** Paint / wall finish cost per square metre (INR) */
  wallRatePerSqm: number;
  /** Flooring cost per square metre (INR) */
  floorRatePerSqm: number;
  /** Optional user price overrides per catalog ID (INR) */
  itemPriceOverrides: Record<string, number>;
}

/**
 * Single serialisable source of truth for the entire design (Schema v2).
 * All lengths are stored in metres and converted to feet only for display.
 * v1 designs migrate losslessly into v2 on import or autosave restore.
 */
export interface Design {
  schemaVersion: typeof DESIGN_SCHEMA_VERSION;
  id: string;
  name: string;
  updatedAt: string;
  unit: LengthUnit;
  lighting: LightingPreset;
  room: Room;
  /** Version 2 rooms (single rect, L-shape, custom polygon, or connected rooms) */
  rooms: FloorPlanRoom[];
  activeRoomId: string;
  items: FurnitureItem[];
  budget?: BudgetConfig;
}

export type TemplateId =
  | 'bedroom'
  | 'living'
  | 'kitchen'
  | 'study'
  | 'blank'
  | 'l-shape'
  | 'two-room';

export interface RoomTemplate {
  id: TemplateId;
  name: string;
  description: string;
  length: number;
  width: number;
  height: number;
  wallColor: string;
  floorColor: string;
  floorMaterial: FloorMaterial;
  wallMaterial: WallMaterial;
  shape?: RoomShape;
  isMultiRoom?: boolean;
}
