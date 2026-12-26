import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  SHORTCUT_REFERENCE,
  useKeyboardShortcuts,
} from '../../hooks/useKeyboardShortcuts';
import { getSceneExportHandle } from '../../export/sceneBridge';
import { useDesignStore } from '../../store/useDesignStore';
import { Toolbar } from './Toolbar';
import { CatalogPanel } from './CatalogPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { FloorPlan2D } from './FloorPlan2D';
import './EditorLayout.css';

// Lazy-load heavy 3D engine and optional dialogs so Home & 2D Plan stay fast
const RoomCanvas3D = lazy(() =>
  import('./RoomCanvas3D').then((m) => ({ default: m.RoomCanvas3D })),
);
const SuggestLayoutModal = lazy(() =>
  import('./SuggestLayoutModal').then((m) => ({ default: m.SuggestLayoutModal })),
);
const BudgetModal = lazy(() =>
  import('./BudgetModal').then((m) => ({ default: m.BudgetModal })),
);
const RenderPhotoModal = lazy(() =>
  import('./RenderPhotoModal').then((m) => ({ default: m.RenderPhotoModal })),
);
const ShareModal = lazy(() =>
  import('./ShareModal').then((m) => ({ default: m.ShareModal })),
);
const ArPreviewModal = lazy(() =>
  import('./ArPreviewModal').then((m) => ({ default: m.ArPreviewModal })),
);

function ViewportFallback() {
  return (
    <section
      className="canvas-stage drafting-grid-bg"
      aria-busy="true"
      aria-label="Loading 3D viewport"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--color-ink-muted)',
        fontSize: '13.5px',
      }}
    >
      Loading 3D scene…
    </section>
  );
}

export function EditorLayout() {
  const viewMode = useDesignStore((state) => state.viewMode);
  const isReadOnly = useDesignStore((state) => state.isReadOnly);
  const editSharedCopy = useDesignStore((state) => state.editSharedCopy);
  const setViewMode = useDesignStore((state) => state.setViewMode);
  const statusMessage = useDesignStore((state) => state.statusMessage);
  const setStatusMessage = useDesignStore((state) => state.setStatusMessage);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCatalog, setShowCatalog] = useState(true);
  const [showProperties, setShowProperties] = useState(true);
  const [showSuggest, setShowSuggest] = useState(false);
  const [showBudget, setShowBudget] = useState(false);
  const [showRender, setShowRender] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [arTarget, setArTarget] = useState<{ open: boolean; itemId: string | null }>({
    open: false,
    itemId: null,
  });
  const [pendingRender, setPendingRender] = useState(false);

  const openRenderPhoto = useCallback(() => {
    if (useDesignStore.getState().viewMode === '2d') {
      setStatusMessage('Opening 3D view for photo render…');
      setViewMode('3d');
      setPendingRender(true);
      return;
    }
    setShowRender(true);
  }, [setStatusMessage, setViewMode]);

  useEffect(() => {
    if (!pendingRender || viewMode === '2d') return;
    let cancelled = false;
    let rafId = 0;
    const deadline = performance.now() + 3000;
    const poll = () => {
      if (cancelled) return;
      if (getSceneExportHandle()?.getRenderContext()) {
        rafId = window.requestAnimationFrame(() => {
          if (cancelled) return;
          setPendingRender(false);
          setShowRender(true);
        });
        return;
      }
      if (performance.now() >= deadline) {
        setPendingRender(false);
        setStatusMessage('3D view took too long to load for rendering.');
        return;
      }
      rafId = window.requestAnimationFrame(poll);
    };
    rafId = window.requestAnimationFrame(poll);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [pendingRender, viewMode, setStatusMessage]);

  const toggleShortcuts = useCallback(() => {
    setShowShortcuts((prev) => !prev);
  }, []);

  useKeyboardShortcuts(toggleShortcuts);

  useEffect(() => {
    if (!statusMessage) return;
    const isError = statusMessage.toLowerCase().includes('fail');
    const delay = isError ? 5500 : 3000;
    const timer = window.setTimeout(() => setStatusMessage(null), delay);
    return () => window.clearTimeout(timer);
  }, [statusMessage, setStatusMessage]);

  const leftVisible = !isReadOnly && showCatalog;
  const rightVisible = !isReadOnly && showProperties;
  const workspaceClass = [
    'editor-workspace',
    !leftVisible ? 'no-left' : '',
    !rightVisible ? 'no-right' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="editor-shell">
      <Toolbar
        showCatalog={showCatalog}
        showProperties={showProperties}
        onToggleCatalog={() => setShowCatalog((prev) => !prev)}
        onToggleProperties={() => setShowProperties((prev) => !prev)}
        onToggleShortcuts={toggleShortcuts}
        onOpenBudget={() => setShowBudget(true)}
        onOpenRenderPhoto={openRenderPhoto}
        onOpenShare={() => setShowShare(true)}
        onOpenAr={() => {
          if (viewMode === '2d') setViewMode('3d');
          setArTarget({ open: true, itemId: null });
        }}
      />

      {isReadOnly && (
        <div className="readonly-banner" role="status">
          <span>
            <strong>Shared design (read-only)</strong> — you can orbit, walk through, view budget, and download.
          </span>
          <button type="button" className="btn-primary-sm" onClick={editSharedCopy}>
            Edit a copy
          </button>
        </div>
      )}

      <main className={workspaceClass}>
        <div
          className={`side-panel-slot${!leftVisible ? ' is-collapsed-left' : ''}`}
          aria-hidden={!leftVisible}
        >
          {!isReadOnly && <CatalogPanel onOpenSuggest={() => setShowSuggest(true)} />}
        </div>

        <div key={viewMode === '2d' ? '2d' : '3d'} className="viewport-transition">
          {viewMode === '2d' ? (
            <FloorPlan2D />
          ) : (
            <Suspense fallback={<ViewportFallback />}>
              <RoomCanvas3D />
            </Suspense>
          )}
        </div>

        <div
          className={`side-panel-slot side-panel-slot-right${!rightVisible ? ' is-collapsed-right' : ''}`}
          aria-hidden={!rightVisible}
        >
          {!isReadOnly && (
            <PropertiesPanel
              onOpenItemAr={(itemId) => {
                if (viewMode === '2d') setViewMode('3d');
                setArTarget({ open: true, itemId });
              }}
            />
          )}
        </div>
      </main>

      <Suspense fallback={null}>
        {showSuggest && <SuggestLayoutModal onClose={() => setShowSuggest(false)} />}
        {showBudget && <BudgetModal onClose={() => setShowBudget(false)} />}
        {showRender && <RenderPhotoModal onClose={() => setShowRender(false)} />}
        {showShare && <ShareModal onClose={() => setShowShare(false)} />}
        {arTarget.open && (
          <ArPreviewModal
            itemId={arTarget.itemId}
            onClose={() => setArTarget({ open: false, itemId: null })}
          />
        )}
      </Suspense>

      {statusMessage && (
        <div
          className={`status-toast${statusMessage.toLowerCase().includes('fail') ? ' is-error' : ''}`}
          role="status"
          aria-live="polite"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            className="alert-dismiss"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      {showShortcuts && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
          onClick={() => setShowShortcuts(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="shortcuts-title" className="modal-title">
                Keyboard shortcuts
              </h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowShortcuts(false)}
                aria-label="Close shortcuts dialog"
              >
                ×
              </button>
            </div>
            <dl className="shortcut-list">
              {SHORTCUT_REFERENCE.map((entry) => (
                <div key={entry.keys} className="shortcut-row">
                  <dt>
                    <kbd className="kbd">{entry.keys}</kbd>
                  </dt>
                  <dd>{entry.action}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
