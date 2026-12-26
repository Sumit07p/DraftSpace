import { describe, expect, it } from 'vitest';
import { createDesignFromTemplate } from '../../data/templates';
import {
  decodeDesignFromShareHash,
  encodeDesignToShareUrl,
  SHARE_HASH_PREFIX,
} from '../shareLink';

describe('shareLink URL-hash encoder/decoder', () => {
  it('round-trips a design through a compressed URL hash and validates strictly', async () => {
    const original = createDesignFromTemplate('living');
    original.items = [
      {
        id: 's1',
        catalogId: 'sofa-3-seater',
        name: '3-Seater Sofa',
        x: 0,
        z: 0.4,
        rotationY: Math.PI,
        width: 2.1,
        depth: 0.9,
        height: 0.82,
        color: '#6E7F8A',
      },
    ];

    const encoded = await encodeDesignToShareUrl(original, 'https://example.com/');
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;

    expect(encoded.hash.startsWith(SHARE_HASH_PREFIX)).toBe(true);
    const decoded = await decodeDesignFromShareHash(encoded.hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.ok).toBe(true);
    if (decoded && decoded.ok) {
      expect(decoded.design.name).toBe('Living Room');
      expect(decoded.design.items).toHaveLength(1);
      expect(decoded.design.items[0].name).toBe('3-Seater Sofa');
    }
  });

  it('returns null for normal hashes and rejects corrupted/invalid share payloads', async () => {
    expect(await decodeDesignFromShareHash('')).toBeNull();
    expect(await decodeDesignFromShareHash('#section-1')).toBeNull();

    const badFormat = await decodeDesignFromShareHash('#d=x:hello');
    expect(badFormat?.ok).toBe(false);

    const badBase64 = await decodeDesignFromShareHash('#d=j:!!!invalid!!!');
    expect(badBase64?.ok).toBe(false);

    // Valid base64 JSON missing schemaVersion must be rejected by validator
    const badSchema = btoa(JSON.stringify({ room: { length: 5, width: 4, height: 2.8 } }));
    const rejected = await decodeDesignFromShareHash(`#d=j:${badSchema}`);
    expect(rejected?.ok).toBe(false);
  });
});
