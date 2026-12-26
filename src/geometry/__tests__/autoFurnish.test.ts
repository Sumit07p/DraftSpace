import { describe, expect, it } from 'vitest';
import { getCatalogItem } from '../../data/catalog';
import { getOverlappingItemIds } from '../furniture';
import {
  generateLayoutSuggestions,
  getDoorKeepouts,
  inferRoomType,
  itemIntersectsKeepout,
} from '../autoFurnish';

const baseRoom = {
  length: 5.5,
  width: 4.5,
  height: 2.8,
  openings: [
    { id: 'd1', type: 'door' as const, wall: 'south' as const, offset: 0.9, width: 0.9, height: 2.1, sillHeight: 0 },
    { id: 'w1', type: 'window' as const, wall: 'north' as const, offset: 1.9, width: 1.6, height: 1.25, sillHeight: 0.9 },
  ],
};

describe('auto-furnish rule engine', () => {
  it('infers room types from plain room names', () => {
    expect(inferRoomType('Master Bedroom')).toBe('bedroom');
    expect(inferRoomType('Kitchen & Dining')).toBe('kitchen');
    expect(inferRoomType('Home Office Study')).toBe('study');
    expect(inferRoomType('Untitled Room')).toBe('living');
  });

  it('produces 3 distinct non-overlapping layout options for every room type', () => {
    for (const type of ['living', 'bedroom', 'kitchen', 'study'] as const) {
      const options = generateLayoutSuggestions(baseRoom, type);
      expect(options).toHaveLength(3);
      for (const opt of options) {
        expect(opt.items.length).toBeGreaterThanOrEqual(4);
        const overlaps = getOverlappingItemIds(
          opt.items,
          (cid) => Boolean(getCatalogItem(cid)?.isRug),
        );
        expect(overlaps.size).toBe(0);
      }
    }
  });

  it('keeps generated items inside room bounds even in a compact 3.2×3.0 m room', () => {
    const smallRoom = {
      length: 3.2,
      width: 3.0,
      height: 2.7,
      openings: [
        { id: 'd1', type: 'door' as const, wall: 'south' as const, offset: 0.3, width: 0.9, height: 2.1, sillHeight: 0 },
      ],
    };
    const options = generateLayoutSuggestions(smallRoom, 'bedroom');
    const keepouts = getDoorKeepouts(smallRoom);
    expect(keepouts).toHaveLength(1);

    for (const opt of options) {
      for (const item of opt.items) {
        expect(Math.abs(item.x)).toBeLessThanOrEqual(smallRoom.length / 2);
        expect(Math.abs(item.z)).toBeLessThanOrEqual(smallRoom.width / 2);
      }
    }

    // Verify keepout detector flags a blocking item right inside the doorway
    const blocker = { x: -0.85, z: 1.2, width: 0.9, depth: 0.6, rotationY: 0 };
    expect(itemIntersectsKeepout(blocker, keepouts[0])).toBe(true);
  });
});
