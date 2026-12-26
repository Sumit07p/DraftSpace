import { useEffect, useState } from 'react';
import { getSceneExportHandle } from '../../export/sceneBridge';
import { slugifyFilename } from '../../persistence/designIO';
import { useDesignStore } from '../../store/useDesignStore';
import { DownloadIcon } from '../ui/Icons';

const MODEL_VIEWER_SRC =
  'https://unpkg.com/@google/model-viewer@4.1.0/dist/model-viewer.min.js';

function loadModelViewerScript(): Promise<void> {
  if (typeof customElements !== 'undefined' && customElements.get('model-viewer')) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${MODEL_VIEWER_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load model-viewer')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.type = 'module';
    script.src = MODEL_VIEWER_SRC;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load model-viewer'));
    document.head.appendChild(script);
  });
}

export function ArPreviewModal({
  itemId,
  onClose,
}: {
  itemId?: string | null;
  onClose: () => void;
}) {
  const design = useDesignStore((state) => state.design);
  const selectedItem = itemId
    ? design.items.find((i) => i.id === itemId) ?? null
    : null;

  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const [viewerReady, setViewerReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scaleNote, setScaleNote] = useState('1:1 true-to-life scale (metres)');

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    const prepare = async () => {
      // Wait briefly if transitioning from 2D view into 3D WebGL
      const deadline = performance.now() + 3000;
      while (!getSceneExportHandle()?.getRoomGroup() && performance.now() < deadline) {
        if (!active) return;
        await new Promise((r) => window.requestAnimationFrame(() => r(null)));
      }
      if (!active) return;

      const { exportGlbBlob } = await import('../../export/exporters');
      const res = await exportGlbBlob(itemId ?? null);
      if (!active) return;
      if (!res.ok) {
        setError(res.error);
        return;
      }
      objectUrl = URL.createObjectURL(res.blob);
      setGlbUrl(objectUrl);
      setScaleNote(res.scaleNote);

      try {
        await loadModelViewerScript();
        if (active) setViewerReady(true);
      } catch {
        if (active) {
          setError('Could not load AR viewer script while offline. You can download the GLB file below.');
        }
      }
    };

    void prepare();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [itemId]);

  const handleDownloadGlb = () => {
    if (!glbUrl) return;
    const a = document.createElement('a');
    a.href = glbUrl;
    const label = selectedItem ? selectedItem.name : design.name;
    a.download = `${slugifyFilename(label)}-ar.glb`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ar-preview-title"
      onClick={onClose}
    >
      <div
        className="modal-card modal-card-wide"
        style={{ maxWidth: '560px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="ar-preview-title" className="modal-title">
              AR Preview — {selectedItem ? selectedItem.name : design.name}
            </h2>
            <p className="modal-subtitle">{scaleNote}</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close AR preview"
          >
            ×
          </button>
        </div>

        <div className="suggest-body">
          {error && (
            <div className="alert-banner" role="alert">
              <span>{error}</span>
            </div>
          )}

          <div className="render-preview-frame" style={{ height: '320px' }}>
            {glbUrl && viewerReady ? (
              <model-viewer
                src={glbUrl}
                alt={selectedItem ? selectedItem.name : design.name}
                ar
                ar-modes="webxr scene-viewer quick-look"
                ar-scale="fixed"
                camera-controls
                auto-rotate
                shadow-intensity="0.8"
                style={{ width: '100%', height: '100%', backgroundColor: '#EDF1F0' }}
              >
                <button
                  slot="ar-button"
                  type="button"
                  className="btn-primary-sm"
                  style={{
                    position: 'absolute',
                    bottom: '12px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                  }}
                >
                  View in your space
                </button>
              </model-viewer>
            ) : (
              <div className="render-placeholder">
                {error ? 'AR viewer unavailable offline.' : 'Preparing true-to-life GLB model…'}
              </div>
            )}
          </div>

          <div className="render-footer-row">
            <span className="dim-value-hint">
              Powered by Google &lt;model-viewer&gt; · Fixed 1:1 metre scale
            </span>
            <button
              type="button"
              className="panel-action-btn"
              disabled={!glbUrl}
              onClick={handleDownloadGlb}
            >
              <DownloadIcon size={14} />
              <span>Download GLB</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
