import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { FloorMaterial, WallMaterial } from '../types/design';

export interface MaterialMeta {
  id: string;
  label: string;
  roughness: number;
  metalness: number;
  defaultColors: readonly string[];
}

export const FLOOR_MATERIAL_META: Record<FloorMaterial, MaterialMeta> = {
  oak: {
    id: 'oak',
    label: 'Oak',
    roughness: 0.72,
    metalness: 0.03,
    defaultColors: ['#C4A57B', '#B89B74', '#D4B992', '#A68358', '#917047'],
  },
  walnut: {
    id: 'walnut',
    label: 'Walnut',
    roughness: 0.66,
    metalness: 0.04,
    defaultColors: ['#7D5C40', '#634731', '#8F6D4D', '#523A28'],
  },
  tile: {
    id: 'tile',
    label: 'Tile',
    roughness: 0.34,
    metalness: 0.08,
    defaultColors: ['#D6D8D5', '#E5E3DD', '#B8C0C4', '#C8BEB3', '#96A0A6'],
  },
  concrete: {
    id: 'concrete',
    label: 'Concrete',
    roughness: 0.88,
    metalness: 0.02,
    defaultColors: ['#C7C4BC', '#B5B8BA', '#D8D6D0', '#9EA3A6'],
  },
  carpet: {
    id: 'carpet',
    label: 'Carpet',
    roughness: 0.96,
    metalness: 0,
    defaultColors: ['#CFC8BA', '#AEB8BC', '#B8AA9B', '#8E9E93', '#C9B3A6'],
  },
};

export const WALL_MATERIAL_META: Record<WallMaterial, MaterialMeta> = {
  plaster: {
    id: 'plaster',
    label: 'Plaster',
    roughness: 0.9,
    metalness: 0.01,
    defaultColors: ['#F3F1EC', '#F5F4F0', '#EBE6DC', '#E6ECEB', '#EDE5DC'],
  },
  paint: {
    id: 'paint',
    label: 'Paint',
    roughness: 0.8,
    metalness: 0.02,
    defaultColors: ['#EEF1F0', '#E4EBF0', '#E8EDE7', '#F2E7DF', '#DFE3E6', '#D4DCE3'],
  },
  brick: {
    id: 'brick',
    label: 'Brick',
    roughness: 0.92,
    metalness: 0.01,
    defaultColors: ['#B36A52', '#C28A73', '#9E5B47', '#D6CCC4', '#8A837D'],
  },
  panel: {
    id: 'panel',
    label: 'Panel',
    roughness: 0.72,
    metalness: 0.03,
    defaultColors: ['#E6E2DA', '#D2C6B5', '#BAC5C8', '#A68B6B', '#DCE1DE'],
  },
};

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

// Deterministic pseudo-random helper so textures look consistent across renders
function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a neutral grayscale-tinted albedo pattern that multiplies cleanly
 * with Three.js `material.color`, so any user-chosen colour works seamlessly.
 */
function buildFloorCanvas(material: FloorMaterial): HTMLCanvasElement | null {
  const created = createCanvas(256);
  if (!created) return null;
  const [canvas, ctx] = created;
  const rand = seeded(material === 'oak' ? 11 : material === 'walnut' ? 23 : 41);

  // Neutral white-grey base so multiplying by material.color preserves exact tint
  ctx.fillStyle = '#EAEAEA';
  ctx.fillRect(0, 0, 256, 256);

  if (material === 'oak' || material === 'walnut') {
    const planks = 6;
    const plankH = 256 / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const tone = 222 + Math.floor(rand() * 30);
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      ctx.fillRect(0, y, 256, plankH);

      // Subtle wood grain streaks
      for (let g = 0; g < 18; g++) {
        const gy = y + rand() * plankH;
        const alpha = 0.04 + rand() * 0.07;
        ctx.strokeStyle = `rgba(40,30,20,${alpha})`;
        ctx.lineWidth = 0.7 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(85, gy + (rand() - 0.5) * 3, 170, gy + (rand() - 0.5) * 3, 256, gy);
        ctx.stroke();
      }

      // Plank seams
      ctx.fillStyle = 'rgba(40,30,20,0.22)';
      ctx.fillRect(0, y, 256, 1.5);
      const staggerX = ((i * 97 + 40) % 216) + 20;
      ctx.fillRect(staggerX, y, 1.5, plankH);
    }
  } else if (material === 'tile') {
    const tiles = 4;
    const step = 256 / tiles;
    for (let r = 0; r < tiles; r++) {
      for (let c = 0; c < tiles; c++) {
        const shade = 236 + Math.floor(rand() * 18);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
      }
    }
    ctx.strokeStyle = 'rgba(60,70,75,0.28)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(256, i * step);
      ctx.stroke();
    }
  } else if (material === 'concrete') {
    ctx.fillStyle = '#E6E6E6';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 1 + rand() * 4;
      const shade = 195 + Math.floor(rand() * 55);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Expansion joint
    ctx.strokeStyle = 'rgba(50,58,62,0.12)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, 0, 256, 256);
  } else if (material === 'carpet') {
    ctx.fillStyle = '#E2E2E2';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      for (let x = 0; x < 256; x += 3) {
        const shade = 205 + Math.floor(rand() * 42);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  return canvas;
}

function buildWallCanvas(material: WallMaterial): HTMLCanvasElement | null {
  const created = createCanvas(256);
  if (!created) return null;
  const [canvas, ctx] = created;
  const rand = seeded(material === 'brick' ? 77 : 53);

  ctx.fillStyle = '#F2F2F2';
  ctx.fillRect(0, 0, 256, 256);

  if (material === 'plaster') {
    for (let i = 0; i < 380; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 2 + rand() * 7;
      const shade = 225 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.28)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (material === 'paint') {
    for (let i = 0; i < 160; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const shade = 238 + Math.floor(rand() * 16);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.25)`;
      ctx.fillRect(x, y, 6, 6);
    }
  } else if (material === 'brick') {
    // Light mortar base
    ctx.fillStyle = '#DCDCDC';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 4;
    const bh = 256 / rows;
    const bw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : bw / 2;
      for (let c = -1; c <= cols; c++) {
        const shade = 205 + Math.floor(rand() * 44);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
  } else if (material === 'panel') {
    const slats = 8;
    const sw = 256 / slats;
    for (let i = 0; i < slats; i++) {
      const shade = 230 + Math.floor(rand() * 20);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(i * sw, 0, sw, 256);
      ctx.fillStyle = 'rgba(40,48,52,0.18)';
      ctx.fillRect(i * sw, 0, 1.5, 256);
    }
  }

  return canvas;
}

const floorTextureCache = new Map<FloorMaterial, CanvasTexture>();
const wallTextureCache = new Map<WallMaterial, CanvasTexture>();

export function getFloorTexture(
  material: FloorMaterial,
  roomLength: number,
  roomWidth: number,
): CanvasTexture | null {
  let tex = floorTextureCache.get(material);
  if (!tex) {
    const canvas = buildFloorCanvas(material);
    if (!canvas) return null;
    tex = makeTexture(canvas, 1, 1);
    floorTextureCache.set(material, tex);
  }
  const tileSize = material === 'tile' ? 1.4 : material === 'concrete' ? 2.6 : 1.8;
  tex.repeat.set(Math.max(1, roomLength / tileSize), Math.max(1, roomWidth / tileSize));
  return tex;
}

export function getWallTexture(
  material: WallMaterial,
  span: number,
  height: number,
): CanvasTexture | null {
  let tex = wallTextureCache.get(material);
  if (!tex) {
    const canvas = buildWallCanvas(material);
    if (!canvas) return null;
    tex = makeTexture(canvas, 1, 1);
    wallTextureCache.set(material, tex);
  }
  const tileSize = material === 'brick' ? 1.2 : material === 'panel' ? 1.4 : 2.0;
  tex.repeat.set(Math.max(1, span / tileSize), Math.max(1, height / tileSize));
  return tex;
}

export function disposeCachedTextures(): void {
  floorTextureCache.forEach((tex) => tex.dispose());
  wallTextureCache.forEach((tex) => tex.dispose());
  floorTextureCache.clear();
  wallTextureCache.clear();
}
