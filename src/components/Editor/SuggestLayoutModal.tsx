import { useMemo, useState } from 'react';
import { getCatalogItem } from '../../data/catalog';
import {
  generateLayoutSuggestions,
  inferRoomType,
  type FurnishRoomType,
  type LayoutOption,
} from '../../geometry/autoFurnish';
import { useDesignStore } from '../../store/useDesignStore';
import type { Room } from '../../types/design';

const ROOM_TYPES: readonly { id: FurnishRoomType; label: string }[] = [
  { id: 'living', label: 'Living' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'study', label: 'Study' },
];

function LayoutPreviewSvg({ option, room }: { option: LayoutOption; room: Room }) {
  const maxDim = Math.max(room.length, room.width);
  const scale = 112 / maxDim;
  const rw = room.length * scale;
  const rh = room.width * scale;
  const cx = 80;
  const cy = 62;

  return (
    <svg viewBox="0 0 160 124" width="100%" height="110" aria-hidden="true">
      <rect
        x={cx - rw / 2}
        y={cy - rh / 2}
        width={rw}
        height={rh}
        fill="#FFFFFF"
        stroke="#1C2B33"
        strokeWidth="2.5"
      />
      {option.items.map((item) => {
        const cat = getCatalogItem(item.catalogId);
        const isRug = Boolean(cat?.isRug) || item.height <= 0.05;
        const deg = -(item.rotationY * 180) / Math.PI;
        return (
          <g
            key={item.id}
            transform={`translate(${cx + item.x * scale}, ${cy + item.z * scale}) rotate(${deg})`}
          >
            <rect
              x={(-item.width * scale) / 2}
              y={(-item.depth * scale) / 2}
              width={item.width * scale}
              height={item.depth * scale}
              fill={item.color}
              fillOpacity={isRug ? 0.28 : 0.65}
              stroke={isRug ? '#9BA8AE' : '#1C2B33'}
              strokeWidth={isRug ? 0.7 : 0.9}
              strokeDasharray={isRug ? '2 2' : undefined}
            />
          </g>
        );
      })}
      {/* Highlight door positions in blueprint blue */}
      {room.openings
        .filter((o) => o.type === 'door')
        .map((op) => {
          const left = cx - rw / 2;
          const top = cy - rh / 2;
          if (op.wall === 'south') {
            return (
              <line
                key={op.id}
                x1={left + op.offset * scale}
                y1={top + rh}
                x2={left + (op.offset + op.width) * scale}
                y2={top + rh}
                stroke="#2457A7"
                strokeWidth="3.5"
              />
            );
          }
          if (op.wall === 'north') {
            return (
              <line
                key={op.id}
                x1={left + op.offset * scale}
                y1={top}
                x2={left + (op.offset + op.width) * scale}
                y2={top}
                stroke="#2457A7"
                strokeWidth="3.5"
              />
            );
          }
          return null;
        })}
    </svg>
  );
}

export function SuggestLayoutModal({ onClose }: { onClose: () => void }) {
  const room = useDesignStore((state) => state.design.room);
  const designName = useDesignStore((state) => state.design.name);
  const applyLayoutItems = useDesignStore((state) => state.applyLayoutItems);

  const [roomType, setRoomType] = useState<FurnishRoomType>(() =>
    inferRoomType(designName),
  );

  const options = useMemo(
    () => generateLayoutSuggestions(room, roomType),
    [room, roomType],
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="suggest-layout-title"
      onClick={onClose}
    >
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="suggest-layout-title" className="modal-title">
              Suggest a layout
            </h2>
            <p className="modal-subtitle">
              Rule-based furniture presets keeping doorways clear and ≥ 0.6 m walking lanes. Every option can be undone.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close suggest layout dialog"
          >
            ×
          </button>
        </div>

        <div className="suggest-body">
          <div className="chip-grid" role="tablist" aria-label="Room type">
            {ROOM_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={roomType === t.id}
                className={`category-chip${roomType === t.id ? ' is-active' : ''}`}
                onClick={() => setRoomType(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="suggest-grid">
            {options.map((opt) => (
              <article key={opt.id} className="suggest-card">
                <div className="suggest-preview">
                  <LayoutPreviewSvg option={opt} room={room} />
                </div>
                <div className="suggest-card-title">{opt.title}</div>
                <p className="suggest-card-desc">{opt.description}</p>
                <div className="suggest-card-meta">
                  <span>{opt.items.length} items</span>
                  <span>·</span>
                  <span>{opt.minClearanceNote}</span>
                </div>
                <button
                  type="button"
                  className="btn-primary-sm"
                  style={{ width: '100%' }}
                  onClick={() => {
                    applyLayoutItems(opt.items, opt.title);
                    onClose();
                  }}
                >
                  Apply layout
                </button>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
