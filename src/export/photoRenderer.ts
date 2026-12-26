import { DirectionalLight, PerspectiveCamera } from 'three';
import { getSceneExportHandle } from './sceneBridge';

export interface PhotoRenderOptions {
  samples: number;
  backgroundHex: string;
  signal: AbortSignal;
  onProgress: (sample: number, total: number, previewDataUrl?: string) => void;
}

export interface PhotoRenderResult {
  ok: boolean;
  dataUrl?: string;
  usedFallback?: boolean;
  cancelled?: boolean;
  error?: string;
}

/**
 * Low-discrepancy Halton sequence generator for evenly distributed
 * sub-pixel camera jitter and soft area-light shadow sampling.
 */
export function halton(index: number, base: number): number {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

/**
 * Renders a progressive supersampled photo with stochastic soft-shadow
 * accumulation. Always restores the original camera & light state afterward,
 * and falls back cleanly to a standard screenshot on weaker/unsupported GPUs.
 */
export async function renderProgressivePhoto(
  options: PhotoRenderOptions,
): Promise<PhotoRenderResult> {
  const handle = getSceneExportHandle();
  if (!handle) {
    return {
      ok: false,
      error: 'Switch to 3D Orbit or Walk view before rendering a photo.',
    };
  }

  const ctx = handle.getRenderContext();
  if (!ctx) {
    const fallbackUrl = handle.captureSnapshot('image/png', options.backgroundHex);
    if (!fallbackUrl) {
      return { ok: false, error: 'Could not access the 3D renderer.' };
    }
    return { ok: true, dataUrl: fallbackUrl, usedFallback: true };
  }

  const { gl, scene, camera } = ctx;
  const sourceCanvas = gl.domElement;
  const width = Math.max(320, Math.min(1600, sourceCanvas.width));
  const height = Math.max(200, Math.min(1000, sourceCanvas.height));

  // Detect weak/tiny context and gracefully fall back
  const maxTex = gl.capabilities?.maxTextureSize ?? 0;
  if (maxTex > 0 && maxTex < 2048) {
    const fallbackUrl = handle.captureSnapshot('image/png', options.backgroundHex);
    return fallbackUrl
      ? { ok: true, dataUrl: fallbackUrl, usedFallback: true }
      : { ok: false, error: 'Renderer fallback failed on this device.' };
  }

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = width;
  sampleCanvas.height = height;
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');

  if (!sampleCtx || !outCtx) {
    const fallbackUrl = handle.captureSnapshot('image/png', options.backgroundHex);
    return fallbackUrl
      ? { ok: true, dataUrl: fallbackUrl, usedFallback: true }
      : { ok: false, error: '2D canvas context unavailable for accumulation.' };
  }

  const accum = new Float32Array(width * height * 3);
  const outImage = outCtx.createImageData(width, height);

  // Locate shadow-casting directional light for soft area-light penumbra jitter
  let keyLight: DirectionalLight | null = null;
  scene.traverse((obj) => {
    if (!keyLight && obj instanceof DirectionalLight && obj.castShadow) {
      keyLight = obj;
    }
  });
  const savedLightPos = keyLight ? (keyLight as DirectionalLight).position.clone() : null;
  const savedView =
    camera instanceof PerspectiveCamera && camera.view ? { ...camera.view } : null;

  const totalSamples = Math.max(4, Math.min(64, options.samples));

  try {
    for (let s = 1; s <= totalSamples; s++) {
      if (options.signal.aborted) {
        return { ok: false, cancelled: true };
      }

      // Sub-pixel Halton jitter for smooth anti-aliasing
      const jx = halton(s, 2) - 0.5;
      const jy = halton(s, 3) - 0.5;
      if (camera instanceof PerspectiveCamera) {
        camera.setViewOffset(
          sourceCanvas.width,
          sourceCanvas.height,
          jx * 0.9,
          jy * 0.9,
          sourceCanvas.width,
          sourceCanvas.height,
        );
      }

      // Subtle area-light jitter for naturally feathered soft shadows
      if (keyLight && savedLightPos) {
        const lx = (halton(s + 17, 5) - 0.5) * 1.15;
        const lz = (halton(s + 17, 7) - 0.5) * 1.15;
        (keyLight as DirectionalLight).position.set(
          savedLightPos.x + lx,
          savedLightPos.y,
          savedLightPos.z + lz,
        );
      }

      gl.render(scene, camera);

      sampleCtx.fillStyle = options.backgroundHex;
      sampleCtx.fillRect(0, 0, width, height);
      sampleCtx.drawImage(sourceCanvas, 0, 0, width, height);

      const framePixels = sampleCtx.getImageData(0, 0, width, height).data;
      const len = width * height;
      const invS = 1 / s;
      const outData = outImage.data;

      for (let i = 0; i < len; i++) {
        const p4 = i * 4;
        const p3 = i * 3;
        accum[p3] += framePixels[p4];
        accum[p3 + 1] += framePixels[p4 + 1];
        accum[p3 + 2] += framePixels[p4 + 2];

        outData[p4] = Math.min(255, accum[p3] * invS);
        outData[p4 + 1] = Math.min(255, accum[p3 + 1] * invS);
        outData[p4 + 2] = Math.min(255, accum[p3 + 2] * invS);
        outData[p4 + 3] = 255;
      }

      outCtx.putImageData(outImage, 0, 0);

      // Update live preview periodically to keep UI responsive
      const shouldSendPreview = s === 1 || s === totalSamples || s % 3 === 0;
      options.onProgress(
        s,
        totalSamples,
        shouldSendPreview ? outCanvas.toDataURL('image/jpeg', 0.86) : undefined,
      );

      await yieldFrame();
    }

    return {
      ok: true,
      dataUrl: outCanvas.toDataURL('image/png'),
      usedFallback: false,
    };
  } catch (err) {
    console.warn('Progressive photo render fell back to standard snapshot:', err);
    const fallbackUrl = handle.captureSnapshot('image/png', options.backgroundHex);
    if (fallbackUrl) {
      return { ok: true, dataUrl: fallbackUrl, usedFallback: true };
    }
    return { ok: false, error: 'Photo render failed on this device.' };
  } finally {
    // Always restore original camera framing and light position
    if (camera instanceof PerspectiveCamera) {
      if (savedView) {
        camera.setViewOffset(
          savedView.fullWidth,
          savedView.fullHeight,
          savedView.offsetX,
          savedView.offsetY,
          savedView.width,
          savedView.height,
        );
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
    }
    if (keyLight && savedLightPos) {
      (keyLight as DirectionalLight).position.copy(savedLightPos);
    }
    gl.render(scene, camera);
  }
}
