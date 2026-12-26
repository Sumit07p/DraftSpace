import { describe, expect, it } from 'vitest';
import { createDesignFromTemplate } from '../../data/templates';
import {
  AUTOSAVE_STORAGE_KEY,
  clearAutosavedDesign,
  loadAutosavedDesign,
  parseDesignJson,
  saveDesignToStorage,
  serializeDesignJson,
  slugifyFilename,
  validateAndNormalizeDesign,
} from '../designIO';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => Array.from(map.keys())[index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('designIO persistence & validation', () => {
  it('round-trips a valid Design through JSON export and import', () => {
    const original = createDesignFromTemplate('living');
    const json = serializeDesignJson(original);
    const result = parseDesignJson(json);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.design.schemaVersion).toBe(2);
      expect(result.design.name).toBe('Living Room');
      expect(result.design.room.length).toBe(original.room.length);
      expect(result.design.room.openings).toHaveLength(original.room.openings.length);
      expect(result.design.rooms).toHaveLength(1);
    }
  });

  it('migrates legacy schemaVersion 1 designs to v2 with zero data loss', () => {
    const legacyV1 = {
      schemaVersion: 1,
      id: 'legacy-123',
      name: 'Old Living Room',
      updatedAt: '2026-01-01T10:00:00.000Z',
      unit: 'ft',
      lighting: 'evening',
      room: {
        length: 6,
        width: 4.5,
        height: 2.9,
        wallThickness: 0.15,
        finishes: {
          wallColor: '#E4EBF0',
          wallMaterial: 'paint',
          floorColor: '#7D5C40',
          floorMaterial: 'walnut',
          ceilingColor: '#FFFFFF',
        },
        openings: [
          { id: 'd1', type: 'door', wall: 'south', offset: 1, width: 0.9, height: 2.1, sillHeight: 0 },
        ],
      },
      items: [
        {
          id: 'sofa-1',
          catalogId: 'sofa-3-seater',
          name: '3-Seater Sofa',
          x: 0.5,
          z: -0.4,
          rotationY: 0,
          width: 2.1,
          depth: 0.9,
          height: 0.82,
          color: '#6E7F8A',
        },
      ],
    };

    const result = validateAndNormalizeDesign(legacyV1);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.design.schemaVersion).toBe(2);
      expect(result.design.id).toBe('legacy-123');
      expect(result.design.unit).toBe('ft');
      expect(result.design.lighting).toBe('evening');
      expect(result.design.room.finishes.floorMaterial).toBe('walnut');
      expect(result.design.room.openings).toHaveLength(1);
      expect(result.design.items).toHaveLength(1);
      expect(result.design.items[0].name).toBe('3-Seater Sofa');
      expect(result.design.rooms).toHaveLength(1);
      expect(result.design.rooms[0].polygon).toHaveLength(4);
      expect(result.warnings.some((w) => w.includes('Migrated'))).toBe(true);
    }
  });

  it('rejects broken JSON, missing schemaVersion, or unsupported version', () => {
    expect(parseDesignJson('').ok).toBe(false);
    expect(parseDesignJson('{not json').ok).toBe(false);
    expect(parseDesignJson('[]').ok).toBe(false);
    expect(parseDesignJson('{"room":{"length":5,"width":4,"height":2.8}}').ok).toBe(false);

    const badVer = validateAndNormalizeDesign({
      schemaVersion: 99,
      room: { length: 5, width: 4, height: 2.8 },
    });
    expect(badVer.ok).toBe(false);
  });

  it('clamps oversized/zero room sizes and skips malformed openings cleanly', () => {
    const result = validateAndNormalizeDesign({
      schemaVersion: 1,
      name: 'Edge Case Room',
      unit: 'ft',
      room: {
        length: 999,
        width: 0,
        height: 1,
        openings: [
          { id: 'bad', type: 'portal', wall: 'roof' },
          { id: 'good', type: 'door', wall: 'south', offset: 0.5, width: 0.9, height: 2.1, sillHeight: 0 },
        ],
      },
      items: [
        null,
        { id: 'i1', catalogId: 'sofa-3-seater', name: 'Sofa', x: 100, z: -100, rotationY: 0, width: 2, depth: 0.9, height: 0.8, color: 'not-hex' },
      ],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.design.room.length).toBe(20);
      expect(result.design.room.width).toBe(2);
      expect(result.design.room.height).toBe(2.1);
      expect(result.design.unit).toBe('ft');
      expect(result.design.room.openings).toHaveLength(1);
      expect(result.design.items).toHaveLength(1);
      expect(result.design.items[0].color).toBe('#8A969C');
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  });

  it('autosaves, restores, clears, and handles storage quota errors gracefully', () => {
    const storage = makeMemoryStorage();
    const design = createDesignFromTemplate('bedroom');

    const save = saveDesignToStorage(design, storage);
    expect(save.ok).toBe(true);

    const loaded = loadAutosavedDesign(storage);
    expect(loaded.error).toBeNull();
    expect(loaded.design?.name).toBe('Bedroom');

    clearAutosavedDesign(storage);
    expect(storage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();

    // Simulate full browser storage
    const fullStorage: Storage = {
      ...makeMemoryStorage(),
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    const quotaRes = saveDesignToStorage(design, fullStorage);
    expect(quotaRes.ok).toBe(false);
    if (!quotaRes.ok) {
      expect(quotaRes.error.toLowerCase()).toContain('full');
    }
  });

  it('creates clean filenames from design names', () => {
    expect(slugifyFilename('Living Room (Main)')).toBe('living-room-main');
    expect(slugifyFilename('   ')).toBe('untitled-room');
  });

  it('relocates overlapping imported openings instead of stacking them on the same wall', () => {
    const result = validateAndNormalizeDesign({
      schemaVersion: 1,
      name: 'Overlap Check',
      room: {
        length: 5,
        width: 4,
        height: 2.8,
        openings: [
          { id: 'd1', type: 'door', wall: 'south', offset: 1, width: 0.9, height: 2.1, sillHeight: 0 },
          { id: 'd2', type: 'door', wall: 'south', offset: 1, width: 0.9, height: 2.1, sillHeight: 0 },
        ],
      },
      items: [],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.design.room.openings).toHaveLength(2);
      const [a, b] = result.design.room.openings;
      expect(Math.abs(a.offset - b.offset)).toBeGreaterThanOrEqual(0.9);
      expect(result.warnings.some((w) => w.toLowerCase().includes('overlapping'))).toBe(true);
    }
  });
});
