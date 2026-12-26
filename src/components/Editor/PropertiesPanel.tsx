import { useEffect, useMemo, useState } from 'react';
import { getCatalogItem } from '../../data/catalog';
import {
  degreesToRadians,
  FURNITURE_LIMITS,
  getOverlappingItemIds,
  getRotatedExtents,
  radiansToDegrees,
} from '../../geometry/furniture';
import { getWallSpan, OPENING_LIMITS } from '../../geometry/openings';
import {
  getTotalPlanArea,
  isSingleRectPlan,
} from '../../geometry/polygon';
import {
  getRoomArea,
  getRoomVolume,
  ROOM_LIMITS,
  WALL_IDS,
} from '../../geometry/room';
import {
  feetToMetres,
  formatArea,
  formatLength,
  metresToFeet,
} from '../../geometry/units';
import { useArSupport } from '../../export/arSupport';
import { useDesignStore } from '../../store/useDesignStore';
import {
  FLOOR_MATERIAL_META,
  WALL_MATERIAL_META,
} from '../../three/materials';
import type {
  FloorMaterial,
  FurnitureItem,
  LengthUnit,
  Opening,
  WallId,
  WallMaterial,
} from '../../types/design';
import {
  CopyIcon,
  DoorIcon,
  MoonIcon,
  RotateLeftIcon,
  RotateRightIcon,
  SunIcon,
  TrashIcon,
  WindowIcon,
} from '../ui/Icons';

type DimensionFieldKey = 'length' | 'width' | 'height';

interface DimensionControlProps {
  id: string;
  label: string;
  axisHint: string;
  /** Always stored and committed in metres unless `isAngle` is true */
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: LengthUnit;
  isAngle?: boolean;
  decimals?: number;
  onCommit: (value: number) => void;
}

function DimensionControl({
  id,
  label,
  axisHint,
  value,
  min,
  max,
  step,
  unit = 'm',
  isAngle = false,
  decimals = 2,
  onCommit,
}: DimensionControlProps) {
  const convertToDisplay = (v: number) =>
    !isAngle && unit === 'ft' ? metresToFeet(v) : v;
  const convertFromDisplay = (v: number) =>
    !isAngle && unit === 'ft' ? feetToMetres(v) : v;

  const displayVal = convertToDisplay(value);
  const displayMin = convertToDisplay(min);
  const displayMax = convertToDisplay(max);
  const displayStep = !isAngle && unit === 'ft' ? Math.max(0.1, Math.round(metresToFeet(step) * 10) / 10) : step;
  const suffix = isAngle ? '°' : unit;

  const [draft, setDraft] = useState(displayVal.toFixed(decimals));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(displayVal.toFixed(decimals));
    setError(null);
  }, [displayVal, decimals]);

  const handleTextChange = (raw: string) => {
    setDraft(raw);
    if (raw.trim() === '') {
      setError(`Enter a value between ${displayMin.toFixed(decimals)} and ${displayMax.toFixed(decimals)} ${suffix}.`);
      return;
    }

    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setError('Enter a valid number.');
      return;
    }

    if (parsed < displayMin - 0.01 || parsed > displayMax + 0.01) {
      setError(`Must be between ${displayMin.toFixed(decimals)} and ${displayMax.toFixed(decimals)} ${suffix}.`);
      return;
    }

    setError(null);
    const stored = convertFromDisplay(parsed);
    onCommit(Math.min(Math.max(stored, min), max));
  };

  const handleBlur = () => {
    const parsed = Number(draft);
    if (!Number.isFinite(parsed) || draft.trim() === '') {
      setDraft(displayVal.toFixed(decimals));
      setError(null);
      return;
    }
    const clampedDisplay = Math.min(Math.max(parsed, displayMin), displayMax);
    const stored = Math.min(Math.max(convertFromDisplay(clampedDisplay), min), max);
    onCommit(stored);
    setDraft(convertToDisplay(stored).toFixed(decimals));
    setError(null);
  };

  return (
    <div className="dim-field">
      <div className="dim-field-row">
        <label htmlFor={id} className="dim-label">
          {label}
        </label>
        <span className="dim-value-hint">{axisHint}</span>
      </div>

      <div className={`dim-input-wrap${error ? ' has-error' : ''}`}>
        <input
          id={id}
          type="number"
          className="dim-input"
          value={draft}
          min={Number(displayMin.toFixed(decimals))}
          max={Number(displayMax.toFixed(decimals))}
          step={displayStep}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
        />
        <span className="dim-unit" aria-hidden="true">
          {suffix}
        </span>
      </div>

      <input
        type="range"
        className="dim-range"
        aria-label={`${label} slider`}
        min={min}
        max={max}
        step={step}
        value={Math.min(Math.max(value, min), max)}
        onChange={(e) => {
          const next = Number(e.target.value);
          setError(null);
          setDraft(convertToDisplay(next).toFixed(decimals));
          onCommit(next);
        }}
      />

      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function FurnitureInspector({
  item,
  overlapping,
  onOpenItemAr,
}: {
  item: FurnitureItem;
  overlapping: boolean;
  onOpenItemAr: (itemId: string) => void;
}) {
  const room = useDesignStore((state) => state.design.room);
  const unit = useDesignStore((state) => state.design.unit);
  const arSupported = useArSupport();
  const selectItem = useDesignStore((state) => state.selectItem);
  const updateItem = useDesignStore((state) => state.updateItem);
  const rotateItem = useDesignStore((state) => state.rotateItem);
  const duplicateItem = useDesignStore((state) => state.duplicateItem);
  const removeItem = useDesignStore((state) => state.removeItem);

  const catalog = getCatalogItem(item.catalogId);
  const { halfW, halfD } = getRotatedExtents(item.width, item.depth, item.rotationY);
  const maxX = Math.max(0, Math.round((room.length / 2 - halfW) * 100) / 100);
  const maxZ = Math.max(0, Math.round((room.width / 2 - halfD) * 100) / 100);
  const deg = radiansToDegrees(item.rotationY);

  return (
    <aside
      className="side-panel side-panel-right"
      aria-label={`${item.name} properties`}
    >
      <div className="panel-header">
        <h2 className="panel-title">Properties</h2>
        <span className="panel-badge panel-badge-selection">Item</span>
      </div>

      <div className="panel-section">
        <button
          type="button"
          className="link-back-btn"
          onClick={() => selectItem(null)}
        >
          ← Back to room dimensions
        </button>

        <div className="item-heading">{item.name}</div>

        {overlapping && (
          <div className="alert-banner" role="alert">
            <span>This item overlaps another object. Move or resize it to clear the collision.</span>
          </div>
        )}

        <div className="item-action-grid">
          <button
            type="button"
            className="panel-action-btn"
            onClick={() => rotateItem(item.id, -90)}
            title="Rotate 90° counter-clockwise (Shift+R)"
          >
            <RotateLeftIcon size={14} />
            <span>-90°</span>
          </button>
          <button
            type="button"
            className="panel-action-btn"
            onClick={() => rotateItem(item.id, 90)}
            title="Rotate 90° clockwise (R)"
          >
            <RotateRightIcon size={14} />
            <span>+90°</span>
          </button>
          <button
            type="button"
            className="panel-action-btn"
            onClick={() => duplicateItem(item.id)}
            title="Duplicate item (Ctrl+D)"
          >
            <CopyIcon size={14} />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            className="panel-action-btn btn-danger-subtle"
            onClick={() => removeItem(item.id)}
            title="Delete item (Delete)"
          >
            <TrashIcon size={14} />
            <span>Delete</span>
          </button>
        </div>

        {arSupported && (
          <button
            type="button"
            className="panel-action-btn is-selected"
            style={{ width: '100%' }}
            onClick={() => onOpenItemAr(item.id)}
          >
            View item in your space (AR)
          </button>
        )}
      </div>

      <div className="panel-section">
        <p className="section-label">Placement</p>

        <DimensionControl
          id="item-x-input"
          label="Position X"
          axisHint="West–East"
          value={item.x}
          min={-maxX}
          max={maxX}
          step={0.05}
          unit={unit}
          onCommit={(x) => updateItem(item.id, { x }, { skipSnap: true })}
        />

        <DimensionControl
          id="item-z-input"
          label="Position Z"
          axisHint="North–South"
          value={item.z}
          min={-maxZ}
          max={maxZ}
          step={0.05}
          unit={unit}
          onCommit={(z) => updateItem(item.id, { z }, { skipSnap: true })}
        />

        <DimensionControl
          id="item-rot-input"
          label="Rotation"
          axisHint="0° – 359°"
          value={deg}
          min={0}
          max={359}
          step={5}
          isAngle
          decimals={0}
          onCommit={(nextDeg) =>
            updateItem(item.id, { rotationY: degreesToRadians(nextDeg) }, { skipSnap: true })
          }
        />
      </div>

      <div className="panel-section">
        <p className="section-label">Size</p>

        <DimensionControl
          id="item-w-input"
          label="Width"
          axisHint="Local X"
          value={item.width}
          min={FURNITURE_LIMITS.minWidth}
          max={Math.min(FURNITURE_LIMITS.maxWidth, Math.max(room.length, room.width))}
          step={0.05}
          unit={unit}
          onCommit={(width) => updateItem(item.id, { width }, { skipSnap: true })}
        />

        <DimensionControl
          id="item-d-input"
          label="Depth"
          axisHint="Local Z"
          value={item.depth}
          min={FURNITURE_LIMITS.minDepth}
          max={Math.min(FURNITURE_LIMITS.maxDepth, Math.max(room.length, room.width))}
          step={0.05}
          unit={unit}
          onCommit={(depth) => updateItem(item.id, { depth }, { skipSnap: true })}
        />

        <DimensionControl
          id="item-h-input"
          label="Height"
          axisHint="Vertical"
          value={item.height}
          min={FURNITURE_LIMITS.minHeight}
          max={Math.min(FURNITURE_LIMITS.maxHeight, room.height)}
          step={0.05}
          unit={unit}
          onCommit={(height) => updateItem(item.id, { height }, { skipSnap: true })}
        />
      </div>

      <div className="panel-section">
        <p className="section-label">Colour</p>
        <div className="swatch-row">
          {(catalog?.colors ?? [item.color]).map((hex) => (
            <button
              key={hex}
              type="button"
              className={`colour-swatch${item.color.toLowerCase() === hex.toLowerCase() ? ' is-selected' : ''}`}
              style={{ backgroundColor: hex }}
              aria-label={`Set colour ${hex}`}
              aria-pressed={item.color.toLowerCase() === hex.toLowerCase()}
              onClick={() => updateItem(item.id, { color: hex }, { skipSnap: true })}
            />
          ))}
          <label className="colour-picker-label" title="Custom colour">
            <input
              type="color"
              className="colour-picker-input"
              value={item.color}
              onChange={(e) =>
                updateItem(item.id, { color: e.target.value }, { skipSnap: true })
              }
            />
          </label>
        </div>
      </div>
    </aside>
  );
}

function OpeningInspector({ opening }: { opening: Opening }) {
  const room = useDesignStore((state) => state.design.room);
  const unit = useDesignStore((state) => state.design.unit);
  const openingError = useDesignStore((state) => state.openingError);
  const updateOpening = useDesignStore((state) => state.updateOpening);
  const removeOpening = useDesignStore((state) => state.removeOpening);
  const selectOpening = useDesignStore((state) => state.selectOpening);
  const clearOpeningError = useDesignStore((state) => state.clearOpeningError);

  const wallSpan = getWallSpan(room, opening.wall);
  const maxWidth = Math.max(
    OPENING_LIMITS.minWidth,
    Math.min(OPENING_LIMITS.maxWidth, wallSpan - OPENING_LIMITS.minEdgeClearance * 2),
  );
  const maxOffset = Math.max(
    OPENING_LIMITS.minEdgeClearance,
    wallSpan - OPENING_LIMITS.minEdgeClearance - opening.width,
  );
  const maxHeight = Math.max(
    OPENING_LIMITS.minHeight,
    room.height - opening.sillHeight - OPENING_LIMITS.topClearance,
  );
  const maxSill = Math.max(
    OPENING_LIMITS.minWindowSill,
    room.height - OPENING_LIMITS.minHeight - OPENING_LIMITS.topClearance,
  );

  const wallLabel = (wall: WallId) =>
    wall.charAt(0).toUpperCase() + wall.slice(1);

  return (
    <aside
      className="side-panel side-panel-right"
      aria-label={`${opening.type} properties`}
    >
      <div className="panel-header">
        <h2 className="panel-title">Properties</h2>
        <span className="panel-badge panel-badge-selection">
          {opening.type === 'door' ? 'Door' : 'Window'}
        </span>
      </div>

      <div className="panel-section">
        <button
          type="button"
          className="link-back-btn"
          onClick={() => selectOpening(null)}
        >
          ← Back to room dimensions
        </button>

        {openingError && (
          <div className="alert-banner" role="alert">
            <span>{openingError}</span>
            <button
              type="button"
              className="alert-dismiss"
              onClick={clearOpeningError}
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        <div className="dim-field">
          <label htmlFor="opening-wall-select" className="dim-label">
            Wall
          </label>
          <select
            id="opening-wall-select"
            className="panel-select"
            value={opening.wall}
            onChange={(e) =>
              updateOpening(opening.id, { wall: e.target.value as WallId })
            }
          >
            {WALL_IDS.map((wall) => (
              <option key={wall} value={wall}>
                {wallLabel(wall)} wall
              </option>
            ))}
          </select>
        </div>

        <DimensionControl
          id="opening-offset-input"
          label="Position along wall"
          axisHint={opening.wall === 'north' || opening.wall === 'south' ? 'From West' : 'From North'}
          value={opening.offset}
          min={OPENING_LIMITS.minEdgeClearance}
          max={maxOffset}
          step={0.05}
          unit={unit}
          onCommit={(offset) => updateOpening(opening.id, { offset })}
        />

        <DimensionControl
          id="opening-width-input"
          label="Width"
          axisHint="Clear opening"
          value={opening.width}
          min={OPENING_LIMITS.minWidth}
          max={maxWidth}
          step={0.05}
          unit={unit}
          onCommit={(width) => updateOpening(opening.id, { width })}
        />

        <DimensionControl
          id="opening-height-input"
          label="Height"
          axisHint="Opening height"
          value={opening.height}
          min={OPENING_LIMITS.minHeight}
          max={maxHeight}
          step={0.05}
          unit={unit}
          onCommit={(height) => updateOpening(opening.id, { height })}
        />

        {opening.type === 'window' && (
          <DimensionControl
            id="opening-sill-input"
            label="Sill height"
            axisHint="From floor"
            value={opening.sillHeight}
            min={OPENING_LIMITS.minWindowSill}
            max={maxSill}
            step={0.05}
            unit={unit}
            onCommit={(sillHeight) => updateOpening(opening.id, { sillHeight })}
          />
        )}
      </div>

      <div className="panel-section">
        <button
          type="button"
          className="btn-danger-outline"
          onClick={() => removeOpening(opening.id)}
        >
          <TrashIcon size={15} />
          <span>Delete {opening.type}</span>
        </button>
      </div>
    </aside>
  );
}

export function PropertiesPanel({
  onOpenItemAr,
}: {
  onOpenItemAr: (itemId: string) => void;
}) {
  const room = useDesignStore((state) => state.design.room);
  const rooms = useDesignStore((state) => state.design.rooms);
  const activeRoomId = useDesignStore((state) => state.design.activeRoomId);
  const items = useDesignStore((state) => state.design.items);
  const unit = useDesignStore((state) => state.design.unit);
  const lighting = useDesignStore((state) => state.design.lighting);
  const selectedOpeningId = useDesignStore((state) => state.selectedOpeningId);
  const selectedItemId = useDesignStore((state) => state.selectedItemId);
  const openingError = useDesignStore((state) => state.openingError);
  const setRoomDimensions = useDesignStore((state) => state.setRoomDimensions);
  const setRoomFinishes = useDesignStore((state) => state.setRoomFinishes);
  const setLighting = useDesignStore((state) => state.setLighting);
  const selectRoom = useDesignStore((state) => state.selectRoom);
  const renameRoom = useDesignStore((state) => state.renameRoom);
  const setRoomShape = useDesignStore((state) => state.setRoomShape);
  const addConnectedRoom = useDesignStore((state) => state.addConnectedRoom);
  const removeRoom = useDesignStore((state) => state.removeRoom);
  const selectOpening = useDesignStore((state) => state.selectOpening);
  const selectItem = useDesignStore((state) => state.selectItem);
  const addOpening = useDesignStore((state) => state.addOpening);
  const clearOpeningError = useDesignStore((state) => state.clearOpeningError);

  const overlappingIds = useMemo(
    () => getOverlappingItemIds(items, (cid) => Boolean(getCatalogItem(cid)?.isRug)),
    [items],
  );

  const selectedItem = items.find((i) => i.id === selectedItemId);
  if (selectedItem) {
    return (
      <FurnitureInspector
        item={selectedItem}
        overlapping={overlappingIds.has(selectedItem.id)}
        onOpenItemAr={onOpenItemAr}
      />
    );
  }

  const selectedOpening = room.openings.find((o) => o.id === selectedOpeningId);
  if (selectedOpening) {
    return <OpeningInspector opening={selectedOpening} />;
  }

  const singleRect = isSingleRectPlan(rooms);
  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? rooms[0];
  const area = singleRect ? getRoomArea(room) : getTotalPlanArea(rooms);
  const volume = area * room.height;
  void getRoomVolume;

  const updateDimension = (key: DimensionFieldKey, next: number) => {
    setRoomDimensions({ [key]: next });
  };

  return (
    <aside
      className="side-panel side-panel-right"
      aria-label="Room properties"
    >
      <div className="panel-header">
        <h2 className="panel-title">Properties</h2>
        <span className="panel-badge">Room</span>
      </div>

      <div className="panel-section">
        <div className="dim-field-row">
          <p className="section-label">Floor plan &amp; rooms</p>
          <span className="dim-value-hint">{rooms.length} room{rooms.length === 1 ? '' : 's'}</span>
        </div>

        <div className="chip-grid" role="group" aria-label="Room shape">
          {(['rect', 'l-shape', 'polygon'] as const).map((shape) => (
            <button
              key={shape}
              type="button"
              className={`category-chip${activeRoom?.shape === shape ? ' is-active' : ''}`}
              aria-pressed={activeRoom?.shape === shape}
              onClick={() => setRoomShape(shape)}
            >
              {shape === 'rect' ? 'Rectangle' : shape === 'l-shape' ? 'L-Shape' : 'Hexagon'}
            </button>
          ))}
        </div>

        <div className="quick-add-row">
          <button
            type="button"
            className="panel-action-btn"
            onClick={() => addConnectedRoom('east')}
          >
            + Room East
          </button>
          <button
            type="button"
            className="panel-action-btn"
            onClick={() => addConnectedRoom('south')}
          >
            + Room South
          </button>
        </div>

        {rooms.length > 1 && (
          <ul className="opening-list">
            {rooms.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={`opening-item${r.id === activeRoomId ? ' is-selected-row' : ''}`}
                  onClick={() => selectRoom(r.id)}
                >
                  <span className="opening-item-title">{r.name}</span>
                  <span className="opening-item-size">
                    {formatArea(getTotalPlanArea([r]), unit)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {activeRoom && (
          <div className="dim-field">
            <label htmlFor="active-room-name" className="dim-label">
              Active room name
            </label>
            <div className="quick-add-row" style={{ gridTemplateColumns: rooms.length > 1 ? '1fr auto' : '1fr' }}>
              <input
                id="active-room-name"
                type="text"
                className="catalog-search"
                value={activeRoom.name}
                onChange={(e) => renameRoom(activeRoom.id, e.target.value)}
              />
              {rooms.length > 1 && (
                <button
                  type="button"
                  className="panel-action-btn btn-danger-subtle"
                  onClick={() => removeRoom(activeRoom.id)}
                  title="Remove active room"
                >
                  <TrashIcon size={14} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="panel-section">
        <p className="section-label">Interior dimensions</p>

        <DimensionControl
          id="room-length-input"
          label="Length"
          axisHint="East–West (X)"
          value={room.length}
          min={ROOM_LIMITS.minLength}
          max={ROOM_LIMITS.maxLength}
          step={0.1}
          unit={unit}
          onCommit={(val) => updateDimension('length', val)}
        />

        <DimensionControl
          id="room-width-input"
          label="Width"
          axisHint="North–South (Z)"
          value={room.width}
          min={ROOM_LIMITS.minWidth}
          max={ROOM_LIMITS.maxWidth}
          step={0.1}
          unit={unit}
          onCommit={(val) => updateDimension('width', val)}
        />

        <DimensionControl
          id="room-height-input"
          label="Ceiling height"
          axisHint="Floor–Top (Y)"
          value={room.height}
          min={ROOM_LIMITS.minHeight}
          max={ROOM_LIMITS.maxHeight}
          step={0.05}
          unit={unit}
          onCommit={(val) => updateDimension('height', val)}
        />
      </div>

      <div className="panel-section">
        <p className="section-label">Finishes &amp; lighting</p>

        <div className="dim-field">
          <span className="dim-label">Lighting preset</span>
          <div className="quick-add-row">
            <button
              type="button"
              className={`panel-action-btn${lighting === 'day' ? ' is-selected' : ''}`}
              aria-pressed={lighting === 'day'}
              onClick={() => setLighting('day')}
            >
              <SunIcon size={14} />
              <span>Day</span>
            </button>
            <button
              type="button"
              className={`panel-action-btn${lighting === 'evening' ? ' is-selected' : ''}`}
              aria-pressed={lighting === 'evening'}
              onClick={() => setLighting('evening')}
            >
              <MoonIcon size={14} />
              <span>Evening</span>
            </button>
          </div>
        </div>

        <div className="dim-field">
          <span className="dim-label">Wall material</span>
          <div className="chip-grid">
            {(Object.keys(WALL_MATERIAL_META) as WallMaterial[]).map((mat) => (
              <button
                key={mat}
                type="button"
                className={`category-chip${room.finishes.wallMaterial === mat ? ' is-active' : ''}`}
                aria-pressed={room.finishes.wallMaterial === mat}
                onClick={() =>
                  setRoomFinishes({
                    wallMaterial: mat,
                    wallColor: WALL_MATERIAL_META[mat].defaultColors[0],
                  })
                }
              >
                {WALL_MATERIAL_META[mat].label}
              </button>
            ))}
          </div>
          <div className="swatch-row">
            {WALL_MATERIAL_META[room.finishes.wallMaterial].defaultColors.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`colour-swatch${room.finishes.wallColor.toLowerCase() === hex.toLowerCase() ? ' is-selected' : ''}`}
                style={{ backgroundColor: hex }}
                aria-label={`Wall colour ${hex}`}
                onClick={() => setRoomFinishes({ wallColor: hex })}
              />
            ))}
            <label className="colour-picker-label" title="Custom wall colour">
              <input
                type="color"
                className="colour-picker-input"
                value={room.finishes.wallColor}
                onChange={(e) => setRoomFinishes({ wallColor: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="dim-field">
          <span className="dim-label">Floor material</span>
          <div className="chip-grid">
            {(Object.keys(FLOOR_MATERIAL_META) as FloorMaterial[]).map((mat) => (
              <button
                key={mat}
                type="button"
                className={`category-chip${room.finishes.floorMaterial === mat ? ' is-active' : ''}`}
                aria-pressed={room.finishes.floorMaterial === mat}
                onClick={() =>
                  setRoomFinishes({
                    floorMaterial: mat,
                    floorColor: FLOOR_MATERIAL_META[mat].defaultColors[0],
                  })
                }
              >
                {FLOOR_MATERIAL_META[mat].label}
              </button>
            ))}
          </div>
          <div className="swatch-row">
            {FLOOR_MATERIAL_META[room.finishes.floorMaterial].defaultColors.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`colour-swatch${room.finishes.floorColor.toLowerCase() === hex.toLowerCase() ? ' is-selected' : ''}`}
                style={{ backgroundColor: hex }}
                aria-label={`Floor colour ${hex}`}
                onClick={() => setRoomFinishes({ floorColor: hex })}
              />
            ))}
            <label className="colour-picker-label" title="Custom floor colour">
              <input
                type="color"
                className="colour-picker-input"
                value={room.finishes.floorColor}
                onChange={(e) => setRoomFinishes({ floorColor: e.target.value })}
              />
            </label>
          </div>
        </div>
      </div>

      <div className="panel-section">
        <div className="dim-field-row">
          <p className="section-label">Doors &amp; windows</p>
          <span className="dim-value-hint">{room.openings.length} total</span>
        </div>

        {openingError && (
          <div className="alert-banner" role="alert">
            <span>{openingError}</span>
            <button
              type="button"
              className="alert-dismiss"
              onClick={clearOpeningError}
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        <div className="quick-add-row">
          <button
            type="button"
            className="panel-action-btn"
            onClick={() => addOpening('door')}
          >
            <DoorIcon size={14} />
            <span>Add door</span>
          </button>
          <button
            type="button"
            className="panel-action-btn"
            onClick={() => addOpening('window')}
          >
            <WindowIcon size={14} />
            <span>Add window</span>
          </button>
        </div>

        {room.openings.length === 0 ? (
          <p className="muted-note">
            No doors or windows yet. Click above to add one to a wall.
          </p>
        ) : (
          <ul className="opening-list">
            {room.openings.map((op) => (
              <li key={op.id}>
                <button
                  type="button"
                  className="opening-item"
                  onClick={() => selectOpening(op.id)}
                >
                  <span className="opening-item-left">
                    {op.type === 'door' ? (
                      <DoorIcon size={14} />
                    ) : (
                      <WindowIcon size={14} />
                    )}
                    <span className="opening-item-title">
                      {op.type === 'door' ? 'Door' : 'Window'} · {op.wall}
                    </span>
                  </span>
                  <span className="opening-item-size">
                    {formatLength(op.width, unit)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {items.length > 0 && (
        <div className="panel-section">
          <div className="dim-field-row">
            <p className="section-label">Furniture</p>
            <span className="dim-value-hint">{items.length} placed</span>
          </div>
          <ul className="opening-list">
            {items.map((item) => {
              const isOverlapping = overlappingIds.has(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`opening-item${isOverlapping ? ' is-warning' : ''}`}
                    onClick={() => selectItem(item.id)}
                  >
                    <span className="opening-item-left">
                      <span
                        className="item-dot"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="opening-item-title">{item.name}</span>
                    </span>
                    <span className="opening-item-size">
                      {isOverlapping
                        ? 'Overlap'
                        : `${formatLength(item.width, unit, 1)}×${formatLength(item.depth, unit, 1)}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="panel-section">
        <p className="section-label">Calculated metrics</p>
        <div className="summary-grid">
          <div className="summary-card">
            <div className="summary-label">Floor area</div>
            <div className="summary-value">{formatArea(area, unit)}</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">Volume</div>
            <div className="summary-value">{volume.toFixed(1)} m³</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">Wall thickness</div>
            <div className="summary-value">
              {formatLength(room.wallThickness, unit)}
            </div>
          </div>
          <div className="summary-card">
            <div className="summary-label">Perimeter</div>
            <div className="summary-value">
              {formatLength(2 * (room.length + room.width), unit)}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
