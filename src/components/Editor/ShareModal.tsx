import { useEffect, useState } from 'react';
import { downloadDesignJson } from '../../persistence/designIO';
import {
  encodeDesignToShareUrl,
  MAX_SHARE_URL_LENGTH,
} from '../../persistence/shareLink';
import { useDesignStore } from '../../store/useDesignStore';
import { CopyIcon, DownloadIcon } from '../ui/Icons';

export function ShareModal({ onClose }: { onClose: () => void }) {
  const design = useDesignStore((state) => state.design);
  const setStatusMessage = useDesignStore((state) => state.setStatusMessage);

  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [urlLength, setUrlLength] = useState<number>(0);
  const [compressed, setCompressed] = useState<boolean>(false);
  const [tooLong, setTooLong] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const generate = async () => {
      const res = await encodeDesignToShareUrl(design);
      if (!active) return;
      if (res.ok) {
        setShareUrl(res.url);
        setUrlLength(res.length);
        setCompressed(res.compressed);
        setTooLong(false);
        setError(null);
      } else {
        setShareUrl(null);
        setUrlLength(res.length);
        setTooLong(res.tooLong);
        setError(res.error);
      }
    };
    void generate();
    return () => {
      active = false;
    };
  }, [design]);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setStatusMessage('Share link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMessage('Select the link text and copy manually (Ctrl+C).');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card modal-card-wide"
        style={{ maxWidth: '520px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="share-modal-title" className="modal-title">
              Share link (no server)
            </h2>
            <p className="modal-subtitle">
              Your design is compressed directly into the URL hash — recipients open a read-only view with &ldquo;Edit a copy&rdquo;.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close share dialog"
          >
            ×
          </button>
        </div>

        <div className="suggest-body">
          {error ? (
            <>
              <div className="alert-banner" role="alert">
                <span>{error}</span>
              </div>
              {tooLong && (
                <button
                  type="button"
                  className="btn-primary-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  onClick={() => {
                    downloadDesignJson(design);
                    setStatusMessage('Downloaded JSON file for sharing.');
                    onClose();
                  }}
                >
                  <DownloadIcon size={14} />
                  <span>Download JSON instead</span>
                </button>
              )}
            </>
          ) : shareUrl ? (
            <>
              <div className="dim-field">
                <label htmlFor="share-url-field" className="dim-label">
                  Shareable link
                </label>
                <input
                  id="share-url-field"
                  type="text"
                  readOnly
                  className="catalog-search"
                  value={shareUrl}
                  onFocus={(e) => e.target.select()}
                />
                <span className="dim-value-hint">
                  {urlLength.toLocaleString()} / {MAX_SHARE_URL_LENGTH.toLocaleString()} characters
                  {compressed ? ' · deflated' : ' · base64url'}
                </span>
              </div>

              <div className="quick-add-row">
                <button
                  type="button"
                  className="btn-primary-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  onClick={() => void handleCopy()}
                >
                  <CopyIcon size={14} />
                  <span>{copied ? 'Copied!' : 'Copy link'}</span>
                </button>
                <button
                  type="button"
                  className="panel-action-btn"
                  onClick={() => {
                    downloadDesignJson(design);
                    setStatusMessage('Downloaded JSON backup.');
                  }}
                >
                  <DownloadIcon size={14} />
                  <span>Download JSON</span>
                </button>
              </div>
            </>
          ) : (
            <p className="muted-note">Compressing design into link…</p>
          )}
        </div>
      </div>
    </div>
  );
}
