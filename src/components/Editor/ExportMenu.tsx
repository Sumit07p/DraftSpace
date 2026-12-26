import { useEffect, useRef, useState } from 'react';
import { getSceneExportHandle } from '../../export/sceneBridge';
import { downloadDesignJson } from '../../persistence/designIO';
import { useDesignStore } from '../../store/useDesignStore';
import { DownloadIcon } from '../ui/Icons';

type PendingExport = 'png' | 'jpg' | 'pdf' | 'glb' | 'obj' | null;

export function ExportMenu({ onOpenRenderPhoto }: { onOpenRenderPhoto: () => void }) {
  const design = useDesignStore((state) => state.design);
  const viewMode = useDesignStore((state) => state.viewMode);
  const setViewMode = useDesignStore((state) => state.setViewMode);
  const setStatusMessage = useDesignStore((state) => state.setStatusMessage);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingExport>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const runExport = async (kind: 'png' | 'jpg' | 'pdf' | 'glb' | 'obj') => {
    setBusy(true);
    try {
      const exporters = await import('../../export/exporters');
      let res: { ok: boolean; error?: string };
      if (kind === 'png' || kind === 'jpg') {
        res = exporters.exportImageSnapshot(kind, design);
      } else if (kind === 'pdf') {
        res = exporters.exportPdfReport(design);
      } else if (kind === 'glb') {
        res = await exporters.exportGlb(design);
      } else {
        res = exporters.exportObj(design);
      }

      if (res.ok) {
        setStatusMessage(`Downloaded ${kind.toUpperCase()} file.`);
      } else {
        setStatusMessage(`Export failed: ${res.error ?? 'Unknown error.'}`);
      }
    } finally {
      setBusy(false);
    }
  };

  // When exporting a 3D format from 2D view, wait via rAF for the scene bridge to mount (up to 3s)
  useEffect(() => {
    if (!pending || viewMode === '2d') return;
    let cancelled = false;
    let rafId = 0;
    const deadline = performance.now() + 3000;

    const poll = () => {
      if (cancelled) return;
      const handle = getSceneExportHandle();
      if (handle?.getRoomGroup()) {
        // Give Three.js one extra frame to paint lighting/textures cleanly
        rafId = window.requestAnimationFrame(() => {
          if (cancelled) return;
          const target = pending;
          setPending(null);
          void runExport(target);
        });
        return;
      }
      if (performance.now() >= deadline) {
        const target = pending;
        setPending(null);
        setStatusMessage(`Export failed: 3D scene took too long to load for ${target.toUpperCase()}.`);
        return;
      }
      rafId = window.requestAnimationFrame(poll);
    };

    rafId = window.requestAnimationFrame(poll);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, viewMode]);

  const handleSelect = (kind: 'png' | 'jpg' | 'pdf' | 'glb' | 'obj' | 'json') => {
    setOpen(false);
    if (kind === 'json') {
      downloadDesignJson(design);
      setStatusMessage('Downloaded JSON design file.');
      return;
    }

    if (viewMode === '2d') {
      setStatusMessage(`Opening 3D view to generate ${kind.toUpperCase()}…`);
      setViewMode('3d');
      setPending(kind);
      return;
    }

    void runExport(kind);
  };

  return (
    <div className="export-menu-wrap" ref={containerRef}>
      <button
        type="button"
        className="toolbar-btn toolbar-btn-primary"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((prev) => !prev)}
      >
        <DownloadIcon size={14} />
        <span>{busy ? 'Exporting…' : 'Download'}</span>
      </button>

      {open && (
        <div className="export-dropdown" role="menu" aria-label="Download formats">
          <button
            type="button"
            role="menuitem"
            className="export-option"
            onClick={() => {
              setOpen(false);
              onOpenRenderPhoto();
            }}
          >
            <strong>Render photo</strong>
            <span>Progressive soft-shadow PNG render</span>
          </button>
          <div className="export-divider" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="export-option"
            onClick={() => handleSelect('png')}
          >
            <strong>Download PNG</strong>
            <span>Current 3D view, high resolution</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-option"
            onClick={() => handleSelect('jpg')}
          >
            <strong>Download JPG</strong>
            <span>Current 3D view, compact photo</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-option"
            onClick={() => handleSelect('pdf')}
          >
            <strong>Download PDF</strong>
            <span>Floor plan, 3D snapshot &amp; item list</span>
          </button>
          <div className="export-divider" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="export-option"
            onClick={() => handleSelect('glb')}
          >
            <strong>Download GLB</strong>
            <span>3D scene for Blender &amp; viewers</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-option"
            onClick={() => handleSelect('obj')}
          >
            <strong>Download OBJ</strong>
            <span>3D mesh geometry</span>
          </button>
          <div className="export-divider" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="export-option"
            onClick={() => handleSelect('json')}
          >
            <strong>Download JSON</strong>
            <span>Editable design file to re-import</span>
          </button>
        </div>
      )}
    </div>
  );
}
