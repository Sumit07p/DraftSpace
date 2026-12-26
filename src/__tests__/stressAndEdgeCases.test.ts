import { describe, expect, it } from 'vitest';
import {
  clampItemToRoom,
  getItemCorners,
  getOverlappingItemIds,
} from '../geometry/furniture';
import { clampOpeningToRoom } from '../geometry/openings';
import {
  loadAutosavedDesign,
  MAX_IMPORTED_ITEMS,
  parseDesignJson,
  validateAndNormalizeDesign,
} from '../persistence/designIO';
import type { FurnitureItem, Opening } from '../types/design';

describe('stress and edge-case QA suite', () => {
  it('keeps a 45°-rotated oversized rug strictly inside a tiny 2×2 m room', () => {
    const tinyRoom = { length: 2, width: 2, height: 2.1 };
    const hugeRug: FurnitureItem = {
      id: 'big-rug',
      catalogId: 'area-rug',
      name: 'Huge Rug',
      x: 5,
      z: -5,
      rotationY: Math.PI / 4,
      width: 4.5,
      depth: 3.5,
      height: 0.02,
      color: '#CFC8BA',
    };

    const clamped = clampItemToRoom(hugeRug, tinyRoom);
    const corners = getItemCorners(clamped);
    for (const c of corners) {
      expect(Math.abs(c.x)).toBeLessThanOrEqual(tinyRoom.length / 2 + 0.02);
      expect(Math.abs(c.z)).toBeLessThanOrEqual(tinyRoom.width / 2 + 0.02);
    }
  });

  it('guards openings against NaN and Infinity dimensions', () => {
    const broken: Opening = {
      id: 'nan-op',
      type: 'window',
      wall: 'north',
      offset: Number.NaN,
      width: Number.POSITIVE_INFINITY,
      height: Number.NaN,
      sillHeight: Number.NEGATIVE_INFINITY,
    };

    const safe = clampOpeningToRoom(broken, {
      length: Number.NaN,
      width: 0,
      height: Number.NaN,
    });

    expect(Number.isFinite(safe.offset)).toBe(true);
    expect(Number.isFinite(safe.width)).toBe(true);
    expect(Number.isFinite(safe.height)).toBe(true);
    expect(Number.isFinite(safe.sillHeight)).toBe(true);
    expect(safe.width).toBeGreaterThanOrEqual(0.4);
  });

  it('caps huge JSON imports and deduplicates colliding item and opening IDs', () => {
    const hugeItems = Array.from({ length: 350 }, (_, idx) => ({
      id: idx < 2 ? 'dup-item' : `item-${idx}`,
      catalogId: 'dining-chair',
      name: `Chair ${idx}`,
      x: (idx % 10) * 0.5 - 2,
      z: Math.floor(idx / 10) * 0.5 - 2,
      rotationY: 0,
      width: 0.45,
      depth: 0.45,
      height: 0.8,
      color: '#8B6D4E',
    }));

    const result = validateAndNormalizeDesign({
      schemaVersion: 1,
      name: 'Stress Import',
      room: {
        length: 500,
        width: -12,
        height: 0,
        openings: [
          { id: 'dup-op', type: 'door', wall: 'south', offset: 0.5, width: 0.9, height: 2.1, sillHeight: 0 },
          { id: 'dup-op', type: 'window', wall: 'north', offset: 0.5, width: 1.2, height: 1.2, sillHeight: 0.9 },
        ],
      },
      items: hugeItems,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.design.room.length).toBe(20);
      expect(result.design.room.width).toBe(2);
      expect(result.design.room.height).toBe(2.1);
      expect(result.design.items).toHaveLength(MAX_IMPORTED_ITEMS);
      const uniqueItemIds = new Set(result.design.items.map((i) => i.id));
      expect(uniqueItemIds.size).toBe(result.design.items.length);
      const uniqueOpeningIds = new Set(result.design.room.openings.map((o) => o.id));
      expect(uniqueOpeningIds.size).toBe(2);
      expect(result.warnings.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('handles 100 furniture items quickly during overlap checking', () => {
    const items: FurnitureItem[] = Array.from({ length: 100 }, (_, i) => ({
      id: `grid-${i}`,
      catalogId: 'dining-chair',
      name: `Item ${i}`,
      x: (i % 10) * 1.1 - 5,
      z: Math.floor(i / 10) * 1.1 - 5,
      rotationY: (i % 4) * (Math.PI / 6),
      width: 0.5,
      depth: 0.5,
      height: 0.8,
      color: '#6E7F8A',
    }));

    const start = performance.now();
    const overlaps = getOverlappingItemIds(items);
    const elapsedMs = performance.now() - start;

    expect(overlaps.size).toBe(0);
    expect(elapsedMs).toBeLessThan(200);
  });

  it('reports corrupted autosave cleanly without throwing', () => {
    const badStorage: Storage = {
      length: 1,
      clear: () => {},
      getItem: () => '{corrupted',
      key: () => 'draftspace:autosave:v1',
      removeItem: () => {},
      setItem: () => {},
    };
    const res = loadAutosavedDesign(badStorage);
    expect(res.design).toBeNull();
    expect(res.error).toContain('could not be restored');

    expect(parseDesignJson('null').ok).toBe(false);
    expect(parseDesignJson('{"schemaVersion": "1"}').ok).toBe(false);
  });
});
