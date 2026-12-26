import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { getCatalogItem } from '../../data/catalog';
import { getOverlappingItemIds } from '../../geometry/furniture';
import { clampOpeningToRoom, getWallSpan } from '../../geometry/openings';
import {
  extractUniqueWalls,
  getPolygonArea,
  getPolygonCentroid,
  isSingleRectPlan,
} from '../../geometry/polygon';
import { ROOM_LIMITS } from '../../geometry/room';
import { formatArea, formatLength } from '../../geometry/units';
import { useDesignStore } from '../../store/useDesignStore';
import type { FurnitureItem, Opening, WallId } from '../../types/design';
import { CATALOG_DRAG_MIME } from './CatalogPanel';

const PPM = 80; // SVG coordinate units per metre
const PAD = 112;

interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragState =
  | {
      kind: 'wall';
      wall: WallId;
      startClientX: number;
      startClientY: number;
      startLength: number;
      startWidth: number;
      pxPerMetre: number;
    }
  | {
      kind: 'opening';
      openingId: string;
      wall: WallId;
      startClientX: number;
      startClientY: number;
      startOffset: number;
      pxPerMetre: number;
    }
  | {
      kind: 'item';
      itemId: string;
      startClientX: number;
      startClientY: number;
      startX: number;
      startZ: number;
      pxPerMetre: number;
    }
  | {
      kind: 'vertex';
      roomId: string;
      vertexIndex: number;
      startClientX: number;
      startClientY: number;
      startX: number;
      startZ: number;
      pxPerMetre: number;
    };

function roundStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function getRoomViewBox(length: number, width: number, wallT: number): ViewBox {
  const halfL = (length / 2 + wallT) * PPM;
  const halfW = (width / 2 + wallT) * PPM;
  return {
    x: -halfL - PAD,
    y: -halfW - PAD,
    w: (halfL + PAD) * 2,
    h: (halfW + PAD) * 2,
  };
}

function DimTick({ x, y }: { x: number; y: number }) {
  return (
    <line
      x1={x - 5}
      y1={y + 5}
      x2={x + 5}
      y2={y - 5}
      stroke="#2457A7"
      strokeWidth="1.5"
    />
  );
}

function DimLabel({
  x,
  y,
  text,
  accent = false,
}: {
  x: number;
  y: number;
  text: string;
  accent?: boolean;
}) {
  const estWidth = Math.max(46, text.length * 6.8 + 12);
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <rect
        x={-estWidth / 2}
        y={-10}
        width={estWidth}
        height={20}
        rx={3}
        fill="#F5F7F6"
        stroke={accent ? '#D99A00' : '#CDD5D8'}
        strokeWidth="1"
      />
      <text
        x="0"
        y="4"
        textAnchor="middle"
        fill={accent ? '#9A6D00' : '#2457A7'}
        fontSize="11.5"
        fontWeight="600"
        fontFamily="Figtree, system-ui, sans-serif"
      >
        {text}
      </text>
    </g>
  );
}

const FurnitureSymbol2D = memo(function FurnitureSymbol2D({
  item,
  selected,
  overlapping,
  onPointerDown,
}: {
  item: FurnitureItem;
  selected: boolean;
  overlapping: boolean;
  onPointerDown: (e: ReactPointerEvent<SVGGElement>, item: FurnitureItem) => void;
}) {
  const catalog = getCatalogItem(item.catalogId);
  const shape = catalog?.shape ?? 'cabinet';
  const wPx = item.width * PPM;
  const dPx = item.depth * PPM;
  const hw = wPx / 2;
  const hd = dPx / 2;
  const deg = -(item.rotationY * 180) / Math.PI;
  const stroke = overlapping ? '#B43C2F' : selected ? '#D99A00' : '#1C2B33';
  const strokeW = overlapping || selected ? 2.4 : 1.25;
  const isRound = shape === 'round-table' || shape === 'lamp' || shape === 'table-lamp' || shape === 'plant';
  const isRug = Boolean(catalog?.isRug) || item.height <= 0.05;

  return (
    <g
      transform={`translate(${item.x * PPM}, ${item.z * PPM}) rotate(${deg})`}
      className="plan-furniture"
      role="button"
      tabIndex={0}
      aria-label={`${item.name}${overlapping ? ' (overlapping)' : ''}`}
      aria-pressed={selected}
      onPointerDown={(e) => onPointerDown(e, item)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          useDesignStore.getState().selectItem(item.id);
        }
      }}
      style={{ cursor: 'grab' }}
    >
      {isRound ? (
        <ellipse
          cx={0}
          cy={0}
          rx={hw}
          ry={hd}
          fill={item.color}
          fillOpacity={shape === 'plant' ? 0.52 : 0.36}
          stroke={stroke}
          strokeWidth={strokeW}
        />
      ) : (
        <rect
          x={-hw}
          y={-hd}
          width={wPx}
          height={dPx}
          rx={shape === 'sofa' || shape === 'armchair' ? 4 : 1.5}
          fill={item.color}
          fillOpacity={isRug ? 0.22 : 0.32}
          stroke={stroke}
          strokeWidth={strokeW}
          strokeDasharray={isRug ? '5 4' : undefined}
        />
      )}

      {/* Architectural interior drafting lines per furniture archetype */}
      {shape === 'bed' && (
        <g style={{ pointerEvents: 'none' }} stroke={stroke} strokeOpacity="0.65" strokeWidth="1">
          {/* Headboard band */}
          <line x1={-hw} y1={-hd + 7} x2={hw} y2={-hd + 7} />
          {/* Duvet fold */}
          <line x1={-hw} y1={-hd * 0.15} x2={hw} y2={-hd * 0.15} />
          {/* Pillows */}
          {item.width >= 1.25 ? (
            <>
              <rect x={-hw + 8} y={-hd + 14} width={hw - 12} height={dPx * 0.18} rx={3} fill="#FFFFFF" fillOpacity="0.8" />
              <rect x={4} y={-hd + 14} width={hw - 12} height={dPx * 0.18} rx={3} fill="#FFFFFF" fillOpacity="0.8" />
            </>
          ) : (
            <rect x={-hw + 10} y={-hd + 14} width={wPx - 20} height={dPx * 0.18} rx={3} fill="#FFFFFF" fillOpacity="0.8" />
          )}
        </g>
      )}

      {(shape === 'sofa' || shape === 'armchair') && (
        <g style={{ pointerEvents: 'none' }} stroke={stroke} strokeOpacity="0.6" strokeWidth="1">
          {/* Backrest */}
          <line x1={-hw} y1={-hd + Math.min(18, dPx * 0.25)} x2={hw} y2={-hd + Math.min(18, dPx * 0.25)} />
          {/* Armrests */}
          <line x1={-hw + Math.min(13, wPx * 0.12)} y1={-hd} x2={-hw + Math.min(13, wPx * 0.12)} y2={hd} />
          <line x1={hw - Math.min(13, wPx * 0.12)} y1={-hd} x2={hw - Math.min(13, wPx * 0.12)} y2={hd} />
        </g>
      )}

      {shape === 'kitchen-sink' && (
        <g style={{ pointerEvents: 'none' }} stroke={stroke} strokeOpacity="0.7" strokeWidth="1">
          <rect x={-wPx * 0.28} y={-dPx * 0.28} width={wPx * 0.56} height={dPx * 0.56} rx={3} fill="#FFFFFF" fillOpacity="0.7" />
          <circle cx={0} cy={-dPx * 0.22} r={2.5} fill="#52636C" />
        </g>
      )}

      {shape === 'kitchen-stove' && (
        <g style={{ pointerEvents: 'none' }} stroke={stroke} strokeOpacity="0.75" strokeWidth="1.2" fill="none">
          <circle cx={-wPx * 0.2} cy={-dPx * 0.18} r={Math.min(wPx, dPx) * 0.13} />
          <circle cx={wPx * 0.2} cy={-dPx * 0.18} r={Math.min(wPx, dPx) * 0.13} />
          <circle cx={-wPx * 0.2} cy={dPx * 0.18} r={Math.min(wPx, dPx) * 0.13} />
          <circle cx={wPx * 0.2} cy={dPx * 0.18} r={Math.min(wPx, dPx) * 0.13} />
        </g>
      )}

      {shape === 'wardrobe' && (
        <line x1={0} y1={-hd} x2={0} y2={hd} stroke={stroke} strokeOpacity="0.5" strokeWidth="1" style={{ pointerEvents: 'none' }} />
      )}

      {/* Subtle item label when large enough */}
      {!isRug && wPx >= 52 && dPx >= 32 && (
        <text
          x="0"
          y="4"
          textAnchor="middle"
          fill="#1C2B33"
          fillOpacity="0.72"
          fontSize="9.5"
          fontWeight="600"
          fontFamily="Figtree, system-ui, sans-serif"
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {item.name.length > 14 ? item.name.slice(0, 12) + '…' : item.name}
        </text>
      )}

      {/* Amber / red selection halo */}
      {(selected || overlapping) && !isRound && (
        <rect
          x={-hw - 3}
          y={-hd - 3}
          width={wPx + 6}
          height={dPx + 6}
          fill="none"
          stroke={overlapping ? '#B43C2F' : '#D99A00'}
          strokeWidth="1.5"
          strokeDasharray={overlapping ? '4 2' : undefined}
          style={{ pointerEvents: 'none' }}
        />
      )}
    </g>
  );
});

interface OpeningSymbolProps {
  opening: Opening;
  length: number;
  width: number;
  wallThickness: number;
  selected: boolean;
  onPointerDown: (e: ReactPointerEvent<SVGGElement>, op: Opening) => void;
}

function OpeningSymbol({
  opening,
  length,
  width,
  wallThickness,
  selected,
  onPointerDown,
}: OpeningSymbolProps) {
  const halfL = (length / 2) * PPM;
  const halfW = (width / 2) * PPM;
  const wt = wallThickness * PPM;
  const wPx = opening.width * PPM;
  const offPx = opening.offset * PPM;

  const strokeColor = selected ? '#D99A00' : '#1C2B33';
  const glassColor = selected ? '#D99A00' : '#2457A7';

  let transform = '';
  switch (opening.wall) {
    case 'north':
      transform = `translate(${-halfL + offPx}, ${-halfW}) rotate(0)`;
      break;
    case 'south':
      transform = `translate(${-halfL + offPx + wPx}, ${halfW}) rotate(180)`;
      break;
    case 'east':
      transform = `translate(${halfL}, ${-halfW + offPx}) rotate(90)`;
      break;
    case 'west':
      transform = `translate(${-halfL}, ${-halfW + offPx + wPx}) rotate(-90)`;
      break;
  }

  return (
    <g
      transform={transform}
      className="plan-opening"
      role="button"
      tabIndex={0}
      aria-label={`${opening.type} on ${opening.wall} wall, ${opening.width.toFixed(2)} m wide`}
      aria-pressed={selected}
      onPointerDown={(e) => onPointerDown(e, opening)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          useDesignStore.getState().selectOpening(opening.id);
        }
      }}
      style={{
        cursor:
          opening.wall === 'north' || opening.wall === 'south'
            ? 'ew-resize'
            : 'ns-resize',
      }}
    >
      <rect x={0} y={-wt - 1.5} width={wPx} height={wt + 3} fill="#FFFFFF" />
      <rect
        x={-4}
        y={-wt - 8}
        width={wPx + 8}
        height={opening.type === 'door' ? wt + wPx * 0.55 : wt + 16}
        fill="transparent"
      />

      {opening.type === 'door' ? (
        <>
          <line x1={0} y1={-wt} x2={0} y2={0} stroke={strokeColor} strokeWidth="2" />
          <line x1={wPx} y1={-wt} x2={wPx} y2={0} stroke={strokeColor} strokeWidth="2" />
          <line
            x1={0}
            y1={0}
            x2={0}
            y2={wPx}
            stroke={strokeColor}
            strokeWidth={selected ? '3.5' : '2.8'}
          />
          <path
            d={`M 0 ${wPx} A ${wPx} ${wPx} 0 0 0 ${wPx} 0`}
            fill={selected ? 'rgba(217, 154, 0, 0.08)' : 'rgba(36, 87, 167, 0.04)'}
            stroke={selected ? '#D99A00' : '#2457A7'}
            strokeWidth="1.2"
            strokeDasharray="4 3"
          />
        </>
      ) : (
        <>
          <line x1={0} y1={-wt} x2={wPx} y2={-wt} stroke={strokeColor} strokeWidth="1.4" />
          <line x1={0} y1={0} x2={wPx} y2={0} stroke={strokeColor} strokeWidth="1.4" />
          <line x1={0} y1={-wt} x2={0} y2={0} stroke={strokeColor} strokeWidth="2" />
          <line x1={wPx} y1={-wt} x2={wPx} y2={0} stroke={strokeColor} strokeWidth="2" />
          <line
            x1={0}
            y1={-wt * 0.62}
            x2={wPx}
            y2={-wt * 0.62}
            stroke={glassColor}
            strokeWidth={selected ? '2' : '1.4'}
          />
          <line
            x1={0}
            y1={-wt * 0.38}
            x2={wPx}
            y2={-wt * 0.38}
            stroke={glassColor}
            strokeWidth={selected ? '2' : '1.4'}
          />
        </>
      )}
    </g>
  );
}

function SelectedOpeningDimensions({
  opening,
  length,
  width,
  wallThickness,
  unit,
}: {
  opening: Opening;
  length: number;
  width: number;
  wallThickness: number;
  unit: 'm' | 'ft';
}) {
  const halfL = (length / 2) * PPM;
  const halfW = (width / 2) * PPM;
  const wt = wallThickness * PPM;
  const span = getWallSpan({ length, width }, opening.wall);
  const start = opening.offset;
  const end = start + opening.width;
  const remaining = Math.max(0, span - end);
  const offsetDist = 30;

  if (opening.wall === 'north' || opening.wall === 'south') {
    const isNorth = opening.wall === 'north';
    const y = isNorth ? -halfW - wt - offsetDist : halfW + wt + offsetDist;
    const x0 = -halfL;
    const x1 = -halfL + start * PPM;
    const x2 = -halfL + end * PPM;
    const x3 = halfL;

    return (
      <g className="opening-subdims" style={{ pointerEvents: 'none' }}>
        <line x1={x0} y1={y} x2={x3} y2={y} stroke="#D99A00" strokeWidth="1" />
        <line x1={x0} y1={y - 7} x2={x0} y2={y + 7} stroke="#D99A00" strokeWidth="1" />
        <line x1={x1} y1={y - 7} x2={x1} y2={y + 7} stroke="#D99A00" strokeWidth="1" />
        <line x1={x2} y1={y - 7} x2={x2} y2={y + 7} stroke="#D99A00" strokeWidth="1" />
        <line x1={x3} y1={y - 7} x2={x3} y2={y + 7} stroke="#D99A00" strokeWidth="1" />

        {start > 0.25 && (
          <DimLabel x={(x0 + x1) / 2} y={y} text={formatLength(start, unit)} accent />
        )}
        <DimLabel x={(x1 + x2) / 2} y={y} text={formatLength(opening.width, unit)} accent />
        {remaining > 0.25 && (
          <DimLabel x={(x2 + x3) / 2} y={y} text={formatLength(remaining, unit)} accent />
        )}
      </g>
    );
  }

  const isEast = opening.wall === 'east';
  const x = isEast ? halfL + wt + offsetDist : -halfL - wt - offsetDist;
  const y0 = -halfW;
  const y1 = -halfW + start * PPM;
  const y2 = -halfW + end * PPM;
  const y3 = halfW;

  return (
    <g className="opening-subdims" style={{ pointerEvents: 'none' }}>
      <line x1={x} y1={y0} x2={x} y2={y3} stroke="#D99A00" strokeWidth="1" />
      <line x1={x - 7} y1={y0} x2={x + 7} y2={y0} stroke="#D99A00" strokeWidth="1" />
      <line x1={x - 7} y1={y1} x2={x + 7} y2={y1} stroke="#D99A00" strokeWidth="1" />
      <line x1={x - 7} y1={y2} x2={x + 7} y2={y2} stroke="#D99A00" strokeWidth="1" />
      <line x1={x - 7} y1={y3} x2={x + 7} y2={y3} stroke="#D99A00" strokeWidth="1" />

      {start > 0.25 && (
        <DimLabel x={x} y={(y0 + y1) / 2} text={formatLength(start, unit)} accent />
      )}
      <DimLabel x={x} y={(y1 + y2) / 2} text={formatLength(opening.width, unit)} accent />
      {remaining > 0.25 && (
        <DimLabel x={x} y={(y2 + y3) / 2} text={formatLength(remaining, unit)} accent />
      )}
    </g>
  );
}

export function FloorPlan2D() {
  const room = useDesignStore((state) => state.design.room);
  const rooms = useDesignStore((state) => state.design.rooms);
  const activeRoomId = useDesignStore((state) => state.design.activeRoomId);
  const items = useDesignStore((state) => state.design.items);
  const unit = useDesignStore((state) => state.design.unit);
  const selectedOpeningId = useDesignStore((state) => state.selectedOpeningId);
  const selectedItemId = useDesignStore((state) => state.selectedItemId);
  const setRoomDimensions = useDesignStore((state) => state.setRoomDimensions);
  const selectRoom = useDesignStore((state) => state.selectRoom);
  const selectOpening = useDesignStore((state) => state.selectOpening);
  const selectItem = useDesignStore((state) => state.selectItem);
  const updateOpening = useDesignStore((state) => state.updateOpening);
  const updateItem = useDesignStore((state) => state.updateItem);
  const movePolygonVertex = useDesignStore((state) => state.movePolygonVertex);
  const addItemFromCatalog = useDesignStore((state) => state.addItemFromCatalog);

  const singleRect = isSingleRectPlan(rooms);
  const planWalls = useMemo(() => extractUniqueWalls(rooms), [rooms]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [hoveredWall, setHoveredWall] = useState<WallId | null>(null);
  const [activeWall, setActiveWall] = useState<WallId | null>(null);
  const [lockedViewBox, setLockedViewBox] = useState<ViewBox | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const overlappingIds = useMemo(
    () => getOverlappingItemIds(items, (cid) => Boolean(getCatalogItem(cid)?.isRug)),
    [items],
  );

  // Draw rugs beneath solid furniture so chairs/sofas always sit cleanly on top
  const orderedItems = useMemo(() => {
    const rugs = items.filter(
      (i) => Boolean(getCatalogItem(i.catalogId)?.isRug) || i.height <= 0.05,
    );
    const solids = items.filter(
      (i) => !(Boolean(getCatalogItem(i.catalogId)?.isRug) || i.height <= 0.05),
    );
    return [...rugs, ...solids];
  }, [items]);

  const computedBox = getRoomViewBox(room.length, room.width, room.wallThickness);
  const viewBox = lockedViewBox ?? computedBox;

  const halfL = (room.length / 2) * PPM;
  const halfW = (room.width / 2) * PPM;
  const wt = room.wallThickness * PPM;

  const selectedOpening = room.openings.find((o) => o.id === selectedOpeningId) ?? null;

  const getPxPerMetre = (box: ViewBox): number => {
    const svg = svgRef.current;
    if (!svg) return PPM;
    const rect = svg.getBoundingClientRect();
    const scaleX = rect.width / box.w;
    const scaleY = rect.height / box.h;
    return Math.min(scaleX, scaleY) * PPM;
  };

  const clientToRoomMetres = (clientX: number, clientY: number): { x: number; z: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const box = lockedViewBox ?? computedBox;
    const scale = Math.min(rect.width / box.w, rect.height / box.h);
    const renderedW = box.w * scale;
    const renderedH = box.h * scale;
    const offsetX = rect.left + (rect.width - renderedW) / 2;
    const offsetY = rect.top + (rect.height - renderedH) / 2;
    const svgX = box.x + (clientX - offsetX) / scale;
    const svgY = box.y + (clientY - offsetY) / scale;
    return { x: svgX / PPM, z: svgY / PPM };
  };

  const handleWallPointerDown = (e: ReactPointerEvent<SVGRectElement>, wall: WallId) => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    svg.setPointerCapture(e.pointerId);

    selectOpening(null);
    selectItem(null);
    const box = getRoomViewBox(room.length, room.width, room.wallThickness);
    setLockedViewBox(box);
    setActiveWall(wall);

    dragRef.current = {
      kind: 'wall',
      wall,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startLength: room.length,
      startWidth: room.width,
      pxPerMetre: getPxPerMetre(box),
    };
  };

  const handleOpeningPointerDown = (e: ReactPointerEvent<SVGGElement>, op: Opening) => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    svg.setPointerCapture(e.pointerId);

    selectOpening(op.id);
    const box = getRoomViewBox(room.length, room.width, room.wallThickness);
    setLockedViewBox(box);

    dragRef.current = {
      kind: 'opening',
      openingId: op.id,
      wall: op.wall,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffset: op.offset,
      pxPerMetre: getPxPerMetre(box),
    };
  };

  const handleItemPointerDown = useCallback(
    (e: ReactPointerEvent<SVGGElement>, item: FurnitureItem) => {
      e.stopPropagation();
      const svg = svgRef.current;
      if (!svg) return;
      svg.setPointerCapture(e.pointerId);

      const currentRoom = useDesignStore.getState().design.room;
      selectItem(item.id);
      const box = getRoomViewBox(
        currentRoom.length,
        currentRoom.width,
        currentRoom.wallThickness,
      );
      setLockedViewBox(box);

      dragRef.current = {
        kind: 'item',
        itemId: item.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startX: item.x,
        startZ: item.z,
        pxPerMetre: getPxPerMetre(box),
      };
    },
    [selectItem],
  );

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;

    const dxM = (e.clientX - drag.startClientX) / drag.pxPerMetre;
    const dyM = (e.clientY - drag.startClientY) / drag.pxPerMetre;

    if (drag.kind === 'wall') {
      if (drag.wall === 'east') {
        const nextL = roundStep(drag.startLength + dxM * 2, 0.1);
        setRoomDimensions({
          length: Math.min(Math.max(nextL, ROOM_LIMITS.minLength), ROOM_LIMITS.maxLength),
        });
      } else if (drag.wall === 'west') {
        const nextL = roundStep(drag.startLength - dxM * 2, 0.1);
        setRoomDimensions({
          length: Math.min(Math.max(nextL, ROOM_LIMITS.minLength), ROOM_LIMITS.maxLength),
        });
      } else if (drag.wall === 'south') {
        const nextW = roundStep(drag.startWidth + dyM * 2, 0.1);
        setRoomDimensions({
          width: Math.min(Math.max(nextW, ROOM_LIMITS.minWidth), ROOM_LIMITS.maxWidth),
        });
      } else if (drag.wall === 'north') {
        const nextW = roundStep(drag.startWidth - dyM * 2, 0.1);
        setRoomDimensions({
          width: Math.min(Math.max(nextW, ROOM_LIMITS.minWidth), ROOM_LIMITS.maxWidth),
        });
      }
    } else if (drag.kind === 'opening') {
      const op = room.openings.find((o) => o.id === drag.openingId);
      if (!op) return;
      const delta = drag.wall === 'north' || drag.wall === 'south' ? dxM : dyM;
      const clamped = clampOpeningToRoom(
        { ...op, offset: roundStep(drag.startOffset + delta, 0.05) },
        room,
      );
      updateOpening(op.id, { offset: clamped.offset });
    } else if (drag.kind === 'item') {
      updateItem(drag.itemId, {
        x: drag.startX + dxM,
        z: drag.startZ + dyM,
      });
    } else if (drag.kind === 'vertex') {
      movePolygonVertex(drag.roomId, drag.vertexIndex, {
        x: drag.startX + dxM,
        z: drag.startZ + dyM,
      });
    }
  };

  const endDrag = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setActiveWall(null);
    setLockedViewBox(null);
  };

  const handleDragOver = (e: ReactDragEvent<HTMLElement>) => {
    if (
      e.dataTransfer.types.includes(CATALOG_DRAG_MIME) ||
      e.dataTransfer.types.includes('text/plain')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOver) setIsDragOver(true);
    }
  };

  const handleDrop = (e: ReactDragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const catalogId =
      e.dataTransfer.getData(CATALOG_DRAG_MIME) ||
      e.dataTransfer.getData('text/plain');
    if (!catalogId) return;
    const pos = clientToRoomMetres(e.clientX, e.clientY);
    addItemFromCatalog(catalogId, pos);
  };

  const wallFill = (wall: WallId) => {
    if (activeWall === wall) return '#2457A7';
    if (hoveredWall === wall) return '#3568B8';
    return '#1C2B33';
  };

  const gridLinesX: number[] = [];
  const halfStepsX = Math.floor(room.length / 2 / 0.5);
  for (let i = -halfStepsX; i <= halfStepsX; i++) gridLinesX.push(i * 0.5 * PPM);
  const gridLinesY: number[] = [];
  const halfStepsY = Math.floor(room.width / 2 / 0.5);
  for (let i = -halfStepsY; i <= halfStepsY; i++) gridLinesY.push(i * 0.5 * PPM);

  const dimSouthY = halfW + wt + 62;
  const dimEastX = halfL + wt + 66;

  return (
    <section
      className={`canvas-stage plan2d-stage drafting-grid-bg${isDragOver ? ' is-drag-over' : ''}`}
      aria-label="2D floor plan canvas"
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <svg
        ref={svgRef}
        className="plan2d-svg"
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerDown={() => {
          selectOpening(null);
          selectItem(null);
        }}
      >
        {/* Room floor fills (supports single rect, L-shape, custom polygon, and multi-room) */}
        {singleRect ? (
          <rect
            x={-halfL}
            y={-halfW}
            width={halfL * 2}
            height={halfW * 2}
            fill={room.finishes.floorColor}
            fillOpacity="0.16"
          />
        ) : (
          <g className="plan-multi-floors">
            {rooms.map((r) => {
              const polyPts = r.polygon.map((p) => `${p.x * PPM},${p.z * PPM}`).join(' ');
              const c = getPolygonCentroid(r.polygon);
              const isActive = r.id === activeRoomId;
              return (
                <g key={r.id}>
                  <polygon
                    points={polyPts}
                    fill={r.finishes.floorColor}
                    fillOpacity={isActive ? 0.24 : 0.14}
                    stroke={isActive ? '#2457A7' : 'none'}
                    strokeWidth={isActive ? 2 : 0}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      selectRoom(r.id);
                    }}
                  />
                  <text
                    x={c.x * PPM}
                    y={c.z * PPM - 2}
                    textAnchor="middle"
                    fill="#1C2B33"
                    fillOpacity="0.52"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="Figtree, system-ui, sans-serif"
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {r.name}
                  </text>
                  <text
                    x={c.x * PPM}
                    y={c.z * PPM + 12}
                    textAnchor="middle"
                    fill="#52636C"
                    fillOpacity="0.65"
                    fontSize="10"
                    fontWeight="500"
                    fontFamily="Figtree, system-ui, sans-serif"
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {formatArea(getPolygonArea(r.polygon), unit)}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Interior subtle drafting grid */}
        <g style={{ pointerEvents: 'none' }}>
          {gridLinesX.map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={gx}
              y1={-halfW}
              x2={gx}
              y2={halfW}
              stroke="#2457A7"
              strokeWidth={Math.abs(gx % PPM) < 0.1 ? '0.65' : '0.35'}
              strokeOpacity={Math.abs(gx % PPM) < 0.1 ? '0.16' : '0.09'}
            />
          ))}
          {gridLinesY.map((gy) => (
            <line
              key={`gy-${gy}`}
              x1={-halfL}
              y1={gy}
              x2={halfL}
              y2={gy}
              stroke="#2457A7"
              strokeWidth={Math.abs(gy % PPM) < 0.1 ? '0.65' : '0.35'}
              strokeOpacity={Math.abs(gy % PPM) < 0.1 ? '0.16' : '0.09'}
            />
          ))}
        </g>

        {/* Subtle centre area watermark when empty */}
        {items.length === 0 && (
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fill="#1C2B33"
            fillOpacity="0.22"
            fontSize="13"
            fontWeight="600"
            fontFamily="Figtree, system-ui, sans-serif"
            style={{ pointerEvents: 'none', userSelect: 'none' }}
          >
            {formatArea(room.length * room.width, unit)}
          </text>
        )}

        {/* Placed furniture items (rugs beneath solid items) */}
        <g className="plan-furniture-layer">
          {orderedItems.map((item) => (
            <FurnitureSymbol2D
              key={item.id}
              item={item}
              selected={item.id === selectedItemId}
              overlapping={overlappingIds.has(item.id)}
              onPointerDown={handleItemPointerDown}
            />
          ))}
        </g>

        {/* Four draggable walls in single-rect mode, or deduplicated polygon/shared walls in v2 mode */}
        {singleRect ? (
          <>
            <g className="plan-walls">
              <rect
                x={-halfL - wt}
                y={-halfW - wt}
                width={halfL * 2 + wt * 2}
                height={wt}
                fill={wallFill('north')}
                style={{ cursor: 'ns-resize' }}
                onPointerEnter={() => setHoveredWall('north')}
                onPointerLeave={() => setHoveredWall(null)}
                onPointerDown={(e) => handleWallPointerDown(e, 'north')}
              />
              <rect
                x={-halfL - wt}
                y={halfW}
                width={halfL * 2 + wt * 2}
                height={wt}
                fill={wallFill('south')}
                style={{ cursor: 'ns-resize' }}
                onPointerEnter={() => setHoveredWall('south')}
                onPointerLeave={() => setHoveredWall(null)}
                onPointerDown={(e) => handleWallPointerDown(e, 'south')}
              />
              <rect
                x={halfL}
                y={-halfW}
                width={wt}
                height={halfW * 2}
                fill={wallFill('east')}
                style={{ cursor: 'ew-resize' }}
                onPointerEnter={() => setHoveredWall('east')}
                onPointerLeave={() => setHoveredWall(null)}
                onPointerDown={(e) => handleWallPointerDown(e, 'east')}
              />
              <rect
                x={-halfL - wt}
                y={-halfW}
                width={wt}
                height={halfW * 2}
                fill={wallFill('west')}
                style={{ cursor: 'ew-resize' }}
                onPointerEnter={() => setHoveredWall('west')}
                onPointerLeave={() => setHoveredWall(null)}
                onPointerDown={(e) => handleWallPointerDown(e, 'west')}
              />
            </g>

            {/* Midpoint wall resize grip ticks */}
            <g style={{ pointerEvents: 'none' }} opacity={0.85}>
              <rect x={-16} y={-halfW - wt / 2 - 1.5} width={32} height={3} rx={1.5} fill="#FFFFFF" fillOpacity={hoveredWall === 'north' || activeWall === 'north' ? 0.95 : 0.45} />
              <rect x={-16} y={halfW + wt / 2 - 1.5} width={32} height={3} rx={1.5} fill="#FFFFFF" fillOpacity={hoveredWall === 'south' || activeWall === 'south' ? 0.95 : 0.45} />
              <rect x={halfL + wt / 2 - 1.5} y={-16} width={3} height={32} rx={1.5} fill="#FFFFFF" fillOpacity={hoveredWall === 'east' || activeWall === 'east' ? 0.95 : 0.45} />
              <rect x={-halfL - wt / 2 - 1.5} y={-16} width={3} height={32} rx={1.5} fill="#FFFFFF" fillOpacity={hoveredWall === 'west' || activeWall === 'west' ? 0.95 : 0.45} />
            </g>
          </>
        ) : (
          <g className="plan-polygon-walls">
            {planWalls.map((wall) => (
              <line
                key={wall.id}
                x1={wall.start.x * PPM}
                y1={wall.start.z * PPM}
                x2={wall.end.x * PPM}
                y2={wall.end.z * PPM}
                stroke={wall.shared ? '#2457A7' : '#1C2B33'}
                strokeWidth={wt}
                strokeLinecap="square"
              />
            ))}
            {/* Draggable corner vertex handles on the active room */}
            {rooms
              .filter((r) => r.id === activeRoomId)
              .map((activeRoom) =>
                activeRoom.polygon.map((pt, idx) => (
                  <circle
                    key={`${activeRoom.id}-v-${idx}`}
                    cx={pt.x * PPM}
                    cy={pt.z * PPM}
                    r={7}
                    fill="#FFFFFF"
                    stroke="#D99A00"
                    strokeWidth={2.5}
                    style={{ cursor: 'move' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const svg = svgRef.current;
                      if (!svg) return;
                      svg.setPointerCapture(e.pointerId);
                      const box = getRoomViewBox(room.length, room.width, room.wallThickness);
                      setLockedViewBox(box);
                      dragRef.current = {
                        kind: 'vertex',
                        roomId: activeRoom.id,
                        vertexIndex: idx,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        startX: pt.x,
                        startZ: pt.z,
                        pxPerMetre: getPxPerMetre(box),
                      };
                    }}
                  />
                )),
              )}
          </g>
        )}

        {/* Cardinal wall labels */}
        <g
          fill="#52636C"
          fontSize="10"
          fontWeight="600"
          fontFamily="Figtree, system-ui, sans-serif"
          letterSpacing="0.08em"
          style={{ pointerEvents: 'none' }}
        >
          <text x="0" y={-halfW - wt - 10} textAnchor="middle">NORTH</text>
          <text x="0" y={halfW + wt + 18} textAnchor="middle">SOUTH</text>
          <text x={halfL + wt + 10} y="4" textAnchor="start">E</text>
          <text x={-halfL - wt - 10} y="4" textAnchor="end">W</text>
        </g>

        {singleRect &&
          room.openings.map((op) => (
            <OpeningSymbol
              key={op.id}
              opening={op}
              length={room.length}
              width={room.width}
              wallThickness={room.wallThickness}
              selected={op.id === selectedOpeningId}
              onPointerDown={handleOpeningPointerDown}
            />
          ))}

        {singleRect && selectedOpening && (
          <SelectedOpeningDimensions
            opening={selectedOpening}
            length={room.length}
            width={room.width}
            wallThickness={room.wallThickness}
            unit={unit}
          />
        )}

        {/* Overall Length dimension line */}
        <g style={{ pointerEvents: 'none' }}>
          <line x1={-halfL} y1={halfW + wt + 24} x2={-halfL} y2={dimSouthY + 10} stroke="#2457A7" strokeWidth="0.7" strokeOpacity="0.45" />
          <line x1={halfL} y1={halfW + wt + 24} x2={halfL} y2={dimSouthY + 10} stroke="#2457A7" strokeWidth="0.7" strokeOpacity="0.45" />
          <line x1={-halfL} y1={dimSouthY} x2={halfL} y2={dimSouthY} stroke="#2457A7" strokeWidth="1.2" />
          <DimTick x={-halfL} y={dimSouthY} />
          <DimTick x={halfL} y={dimSouthY} />
          <DimLabel x={0} y={dimSouthY} text={formatLength(room.length, unit)} />
        </g>

        {/* Overall Width dimension line */}
        <g style={{ pointerEvents: 'none' }}>
          <line x1={halfL + wt + 24} y1={-halfW} x2={dimEastX + 10} y2={-halfW} stroke="#2457A7" strokeWidth="0.7" strokeOpacity="0.45" />
          <line x1={halfL + wt + 24} y1={halfW} x2={dimEastX + 10} y2={halfW} stroke="#2457A7" strokeWidth="0.7" strokeOpacity="0.45" />
          <line x1={dimEastX} y1={-halfW} x2={dimEastX} y2={halfW} stroke="#2457A7" strokeWidth="1.2" />
          <DimTick x={dimEastX} y={-halfW} />
          <DimTick x={dimEastX} y={halfW} />
          <DimLabel x={dimEastX} y={0} text={formatLength(room.width, unit)} />
        </g>

        {/* North Arrow (top-right margin, clear of top-left info chip) */}
        <g
          transform={`translate(${viewBox.x + viewBox.w - 36}, ${viewBox.y + 38})`}
          style={{ pointerEvents: 'none' }}
        >
          <circle cx="0" cy="0" r="14" fill="#FFFFFF" stroke="#CDD5D8" strokeWidth="1" />
          <polygon points="0,-10 4.5,6 0,3 -4.5,6" fill="#2457A7" />
          <text x="0" y="26" textAnchor="middle" fill="#52636C" fontSize="9" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">N</text>
        </g>

        {/* 1m scale bar (bottom-right margin, clear of bottom-left HUD chip) */}
        <g
          transform={`translate(${viewBox.x + viewBox.w - PPM - 24}, ${viewBox.y + viewBox.h - 24})`}
          style={{ pointerEvents: 'none' }}
        >
          <line x1="0" y1="0" x2={PPM} y2="0" stroke="#1C2B33" strokeWidth="1.5" />
          <line x1="0" y1="-4" x2="0" y2="4" stroke="#1C2B33" strokeWidth="1.5" />
          <line x1={PPM / 2} y1="-3" x2={PPM / 2} y2="3" stroke="#1C2B33" strokeWidth="1" />
          <line x1={PPM} y1="-4" x2={PPM} y2="4" stroke="#1C2B33" strokeWidth="1.5" />
          <text x={PPM / 2} y="-8" textAnchor="middle" fill="#52636C" fontSize="10" fontWeight="600" fontFamily="Figtree, system-ui, sans-serif">
            {unit === 'ft' ? '3.28 ft (1 m)' : '1.00 m'}
          </text>
        </g>
      </svg>

      <div className="canvas-dims-chip">
        2D Floor Plan · {formatLength(room.length, unit)} × {formatLength(room.width, unit)}
      </div>

      {overlappingIds.size > 0 && (
        <div className="canvas-warning-chip" role="status">
          {overlappingIds.size} items overlap
        </div>
      )}

      <div className="canvas-hud">
        <span>
          <strong>{singleRect ? 'Drag walls' : 'Drag amber corners'}</strong> to reshape
        </span>
        <span>·</span>
        <span><strong>Drag furniture</strong> to move</span>
      </div>
    </section>
  );
}
