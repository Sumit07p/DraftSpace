import { useEffect, useState } from 'react';

/**
 * Checks synchronously whether the device likely supports iOS AR Quick Look
 * or Android Scene Viewer.
 */
export function detectBasicArSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const anchor = document.createElement('a');
  const supportsQuickLook = Boolean(anchor.relList?.supports?.('ar'));
  if (supportsQuickLook) return true;

  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPad|iPhone|iPod/i.test(ua);
  return isAndroid || isIOS;
}

/**
 * React hook that checks WebXR `immersive-ar` plus Quick Look / Scene Viewer.
 * Returns `false` on unsupported desktop browsers so AR buttons stay hidden.
 */
export function useArSupport(): boolean {
  const [supported, setSupported] = useState<boolean>(() => detectBasicArSupport());

  useEffect(() => {
    let active = true;
    const xr = navigator.xr;
    if (xr && typeof xr.isSessionSupported === 'function') {
      xr.isSessionSupported('immersive-ar')
        .then((ok) => {
          if (active && ok) setSupported(true);
        })
        .catch(() => {
          // Ignore XR query failures
        });
    }
    return () => {
      active = false;
    };
  }, []);

  return supported;
}
