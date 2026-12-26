import { useEffect, useRef, useState } from 'react';
import { renderProgressivePhoto } from '../../export/photoRenderer';
import { slugifyFilename } from '../../persistence/designIO';
import { useDesignStore } from '../../store/useDesignStore';
import { DownloadIcon } from '../ui/Icons';

const SAMPLE_PRESETS = [
  { id: 12, label: 'Quick (12 samples)' },
  { id: 24, label: 'Balanced (24 samples)' },
  { id: 48, label: 'High (48 samples)' },
] as const;

export function RenderPhotoModal({ onClose }: { onClose: () => void }) {
  const design = useDesignStore((state) => state.design);
  const [samples, setSamples] = useState<number>(24);
  const [progress, setProgress] = useState(0);
  const [currentSample, setCurrentSample] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [finalUrl, setFinalUrl] = useState<string | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const startRender = async (sampleCount: number) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRendering(true);
    setError(null);
    setFinalUrl(null);
    setUsedFallback(false);
    setProgress(0);
    setCurrentSample(0);

    const bg = design.lighting === 'evening' ? '#1E2630' : '#EDF1F0';
    const result = await renderProgressivePhoto({
      samples: sampleCount,
      backgroundHex: bg,
      signal: controller.signal,
      onProgress: (s, total, preview) => {
        setCurrentSample(s);
        setProgress(Math.round((s / total) * 100));
        if (preview) setPreviewUrl(preview);
      },
    });

    if (controller.signal.aborted) return;
    setRendering(false);

    if (result.cancelled) return;
    if (!result.ok || !result.dataUrl) {
      setError(result.error ?? 'Render failed.');
      return;
    }

    setPreviewUrl(result.dataUrl);
    setFinalUrl(result.dataUrl);
    setUsedFallback(Boolean(result.usedFallback));
    setProgress(100);
  };

  useEffect(() => {
    void startRender(samples);
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCancel = () => {
    abortRef.current?.abort();
    setRendering(false);
  };

  const handleDownload = () => {
    if (!finalUrl) return;
    const a = document.createElement('a');
    a.href = finalUrl;
    a.download = `${slugifyFilename(design.name)}-photo.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="render-photo-title"
      onClick={() => {
        handleCancel();
        onClose();
      }}
    >
      <div
        className="modal-card modal-card-wide"
        style={{ maxWidth: '720px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="render-photo-title" className="modal-title">
              Render photo
            </h2>
            <p className="modal-subtitle">
              Progressive anti-aliased WebGL render with soft-shadow accumulation (falls back to snapshot on weaker GPUs).
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={() => {
              handleCancel();
              onClose();
            }}
            aria-label="Close photo render dialog"
          >
            ×
          </button>
        </div>

        <div className="suggest-body">
          <div className="chip-grid" role="group" aria-label="Render quality">
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={rendering}
                className={`category-chip${samples === preset.id ? ' is-active' : ''}`}
                onClick={() => {
                  setSamples(preset.id);
                  void startRender(preset.id);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="render-preview-frame">
            {previewUrl ? (
              <img src={previewUrl} alt="Rendered 3D room preview" />
            ) : (
              <div className="render-placeholder">Preparing render…</div>
            )}
          </div>

          <div className="render-progress-bar" aria-label="Render progress">
            <div
              className="render-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="render-footer-row">
            <span className="dim-value-hint">
              {error
                ? error
                : rendering
                  ? `Accumulating sample ${currentSample} of ${samples} (${progress}%)…`
                  : usedFallback
                    ? 'Completed using standard snapshot fallback.'
                    : finalUrl
                      ? 'Render complete.'
                      : 'Cancelled.'}
            </span>

            <div className="toolbar-group">
              {rendering ? (
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={handleCancel}
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  className="panel-action-btn"
                  onClick={() => void startRender(samples)}
                >
                  Re-render
                </button>
              )}
              <button
                type="button"
                className="btn-primary-sm"
                disabled={!finalUrl}
                onClick={handleDownload}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <DownloadIcon size={14} />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
