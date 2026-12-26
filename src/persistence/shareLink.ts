import type { Design } from '../types/design';
import {
  parseDesignJson,
  serializeDesignJson,
  type ValidationResult,
} from './designIO';

export const SHARE_HASH_PREFIX = '#d=';
export const MAX_SHARE_URL_LENGTH = 8000;
const MAX_DECOMPRESSED_BYTES = 512_000; // Guard against malicious zip-bomb hashes

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hasNativeCompression(): boolean {
  return (
    typeof CompressionStream !== 'undefined' &&
    typeof DecompressionStream !== 'undefined'
  );
}

async function compressDeflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  await writer.write(copy);
  await writer.close();
  const buffer = await new Response(stream.readable).arrayBuffer();
  return new Uint8Array(buffer);
}

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  await writer.write(copy);
  await writer.close();

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_DECOMPRESSED_BYTES) {
      await reader.cancel();
      throw new Error('Shared link payload exceeds maximum allowed size.');
    }
    chunks.push(value);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export type EncodeShareResult =
  | { ok: true; hash: string; url: string; length: number; compressed: boolean }
  | { ok: false; tooLong: boolean; length: number; error: string };

/**
 * Compresses a Design into a URL hash payload (`#d=z:...` using deflate-raw,
 * or `#d=j:...` fallback). Rejects links exceeding MAX_SHARE_URL_LENGTH so the
 * UI can offer JSON download instead.
 */
export async function encodeDesignToShareUrl(
  design: Design,
  baseUrl?: string,
): Promise<EncodeShareResult> {
  try {
    // Compact JSON removes unnecessary indentation whitespace before compression
    const compactJson = JSON.stringify(JSON.parse(serializeDesignJson(design)));
    const rawBytes = new TextEncoder().encode(compactJson);

    let payload: string;
    let compressed = false;
    if (hasNativeCompression()) {
      const zipped = await compressDeflateRaw(rawBytes);
      payload = `z:${bytesToBase64Url(zipped)}`;
      compressed = true;
    } else {
      payload = `j:${bytesToBase64Url(rawBytes)}`;
    }

    const hash = `${SHARE_HASH_PREFIX}${payload}`;
    const originBase =
      baseUrl ??
      (typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}${window.location.search}`
        : 'https://draftspace.app/');
    const url = `${originBase}${hash}`;

    if (url.length > MAX_SHARE_URL_LENGTH) {
      return {
        ok: false,
        tooLong: true,
        length: url.length,
        error: `This design is too large for a share link (${url.length.toLocaleString()} characters; limit is ${MAX_SHARE_URL_LENGTH.toLocaleString()}). Download the JSON file to share it instead.`,
      };
    }

    return { ok: true, hash, url, length: url.length, compressed };
  } catch {
    return {
      ok: false,
      tooLong: false,
      length: 0,
      error: 'Could not encode this design into a share link.',
    };
  }
}

/**
 * Reads and strictly validates a Design encoded in a URL hash.
 * Returns `null` when the hash does not contain a Draftspace share payload.
 */
export async function decodeDesignFromShareHash(
  hash: string,
): Promise<ValidationResult | null> {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) {
    return null;
  }

  const body = hash.slice(SHARE_HASH_PREFIX.length).trim();
  if (!body || body.length > MAX_SHARE_URL_LENGTH * 2) {
    return {
      ok: false,
      error: 'Invalid or truncated share link.',
    };
  }

  try {
    let jsonText: string;
    if (body.startsWith('z:')) {
      if (!hasNativeCompression()) {
        return {
          ok: false,
          error: 'Your browser cannot decompress this share link. Ask the sender for the JSON file instead.',
        };
      }
      const compressed = base64UrlToBytes(body.slice(2));
      const unzipped = await decompressDeflateRaw(compressed);
      jsonText = new TextDecoder().decode(unzipped);
    } else if (body.startsWith('j:')) {
      const bytes = base64UrlToBytes(body.slice(2));
      if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) {
        return { ok: false, error: 'Share link payload is too large.' };
      }
      jsonText = new TextDecoder().decode(bytes);
    } else {
      return {
        ok: false,
        error: 'Unrecognised share link format.',
      };
    }

    // Strictly validate every field via the standard v1/v2 design validator
    return parseDesignJson(jsonText);
  } catch {
    return {
      ok: false,
      error: 'Could not decode this share link. It may be corrupted or truncated.',
    };
  }
}
