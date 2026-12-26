import { useMemo, useRef, type ChangeEvent } from 'react';
import { useArSupport } from '../../export/arSupport';
import { computeDesignBudget, formatINR } from '../../geometry/budget';
import { parseDesignJson } from '../../persistence/designIO';
import { useDesignStore } from '../../store/useDesignStore';
import { ExportMenu } from './ExportMenu';
import {
  CubeIcon,
  DoorIcon,
  GridSnapIcon,
  HelpIcon,
  HomeIcon,
  MoonIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PlanIcon,
  RedoIcon,
  ResetIcon,
  SunIcon,
  UndoIcon,
  UploadIcon,
  WalkIcon,
  WindowIcon,
} from '../ui/Icons';

export function Toolbar({
  showCatalog,
  showProperties,
  onToggleCatalog,
  onToggleProperties,
  onToggleShortcuts,
  onOpenBudget,
  onOpenRenderPhoto,
  onOpenShare,
  onOpenAr,
}: {
  showCatalog: boolean;
  showProperties: boolean;
  onToggleCatalog: () => void;
  onToggleProperties: () => void;
  onToggleShortcuts: () => void;
  onOpenBudget: () => void;
  onOpenRenderPhoto: () => void;
  onOpenShare: () => void;
  onOpenAr: () => void;
}) {
  const design = useDesignStore((state) => state.design);
  const arSupported = useArSupport();
  const isReadOnly = useDesignStore((state) => state.isReadOnly);
  const editSharedCopy = useDesignStore((state) => state.editSharedCopy);
  const budget = useMemo(() => computeDesignBudget(design), [design]);
  const viewMode = useDesignStore((state) => state.viewMode);
  const snapEnabled = useDesignStore((state) => state.snapEnabled);
  const canUndo = useDesignStore((state) => state.past.length > 0);
  const canRedo = useDesignStore((state) => state.future.length > 0);
  const saveStatus = useDesignStore((state) => state.saveStatus);
  const saveError = useDesignStore((state) => state.saveError);

  const goHome = useDesignStore((state) => state.goHome);
  const setDesignName = useDesignStore((state) => state.setDesignName);
  const setViewMode = useDesignStore((state) => state.setViewMode);
  const setUnit = useDesignStore((state) => state.setUnit);
  const setLighting = useDesignStore((state) => state.setLighting);
  const toggleSnap = useDesignStore((state) => state.toggleSnap);
  const undo = useDesignStore((state) => state.undo);
  const redo = useDesignStore((state) => state.redo);
  const addOpening = useDesignStore((state) => state.addOpening);
  const openDesign = useDesignStore((state) => state.openDesign);
  const setStatusMessage = useDesignStore((state) => state.setStatusMessage);
  const triggerCameraReset = useDesignStore((state) => state.triggerCameraReset);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseDesignJson(text);
      if (!result.ok) {
        setStatusMessage(`Import failed: ${result.error}`);
        return;
      }
      const notice =
        result.warnings.length > 0
          ? `Imported "${result.design.name}" (${result.warnings.length} adjustment${result.warnings.length === 1 ? '' : 's'}).`
          : `Imported "${result.design.name}".`;
      openDesign(result.design, notice);
    } catch {
      setStatusMessage('Could not read the selected file.');
    }
  };

  const saveLabel =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
        ? 'Saved'
        : saveStatus === 'error'
          ? 'Save failed'
          : '';

  return (
    <header className="editor-toolbar">
      {/* Row 1: Primary navigation, view mode, budget, share & download */}
      <div className="toolbar-row toolbar-row-primary">
        <div className="toolbar-group toolbar-group-left">
          {!isReadOnly && (
            <button
              type="button"
              className={`toolbar-btn toolbar-btn-icon toolbar-btn-bordered${showCatalog ? ' is-toggled' : ''}`}
              aria-pressed={showCatalog}
              aria-label={showCatalog ? 'Hide catalog panel' : 'Show catalog panel'}
              title={showCatalog ? 'Hide catalog panel' : 'Show catalog panel'}
              onClick={onToggleCatalog}
            >
              <PanelLeftIcon size={15} />
            </button>
          )}

          <button
            type="button"
            className="toolbar-btn"
            onClick={goHome}
            aria-label="Back to home screen"
          >
            <HomeIcon size={16} />
            <span>Home</span>
          </button>

          <span className="toolbar-divider" aria-hidden="true" />

          <label htmlFor="design-name-field" className="sr-only">
            Design name
          </label>
          <input
            id="design-name-field"
            type="text"
            className="design-name-input"
            value={design.name}
            readOnly={isReadOnly}
            onChange={(e) => setDesignName(e.target.value)}
            placeholder="Untitled Room"
            maxLength={60}
          />

          {saveLabel && (
            <span
              className={`save-indicator${saveStatus === 'error' ? ' is-error' : ''}`}
              title={saveError ?? 'Autosaved to browser storage'}
            >
              {saveLabel}
            </span>
          )}
        </div>

        <nav className="view-switcher" aria-label="View mode">
          <button
            type="button"
            className="view-tab"
            aria-pressed={viewMode === '2d'}
            onClick={() => setViewMode('2d')}
            title="2D floor plan (1)"
          >
            <PlanIcon size={15} />
            <span>2D Plan</span>
          </button>
          <button
            type="button"
            className="view-tab"
            aria-pressed={viewMode === '3d'}
            onClick={() => setViewMode('3d')}
            title="3D orbit view (2)"
          >
            <CubeIcon size={15} />
            <span>3D Orbit</span>
          </button>
          <button
            type="button"
            className="view-tab"
            aria-pressed={viewMode === 'walk'}
            onClick={() => setViewMode('walk')}
            title="First-person walkthrough (3)"
          >
            <WalkIcon size={15} />
            <span>Walk</span>
          </button>
        </nav>

        <div className="toolbar-group toolbar-group-right">
          <button
            type="button"
            className="toolbar-btn toolbar-btn-bordered budget-chip-btn"
            onClick={onOpenBudget}
            title="View & edit estimated budget in rupees"
          >
            <span>Est. {formatINR(budget.grandTotal)}</span>
          </button>

          {isReadOnly ? (
            <button
              type="button"
              className="toolbar-btn toolbar-btn-primary"
              onClick={editSharedCopy}
            >
              <span>Edit a copy</span>
            </button>
          ) : (
            <button
              type="button"
              className="toolbar-btn toolbar-btn-bordered"
              onClick={onOpenShare}
              title="Create a read-only share link (no server)"
            >
              <span>Share</span>
            </button>
          )}

          <ExportMenu onOpenRenderPhoto={onOpenRenderPhoto} />

          {!isReadOnly && (
            <button
              type="button"
              className={`toolbar-btn toolbar-btn-icon toolbar-btn-bordered${showProperties ? ' is-toggled' : ''}`}
              aria-pressed={showProperties}
              aria-label={showProperties ? 'Hide properties panel' : 'Show properties panel'}
              title={showProperties ? 'Hide properties panel' : 'Show properties panel'}
              onClick={onToggleProperties}
            >
              <PanelRightIcon size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Calm drafting controls strip (undo/redo, units, lighting, snap, openings, import) */}
      <div className="toolbar-row toolbar-row-secondary">
        <div className="toolbar-group">
          {!isReadOnly && (
            <>
              <button
                type="button"
                className="toolbar-btn toolbar-btn-sm toolbar-btn-icon"
                disabled={!canUndo}
                onClick={undo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
              >
                <UndoIcon size={14} />
              </button>
              <button
                type="button"
                className="toolbar-btn toolbar-btn-sm toolbar-btn-icon"
                disabled={!canRedo}
                onClick={redo}
                title="Redo (Ctrl+Y)"
                aria-label="Redo"
              >
                <RedoIcon size={14} />
              </button>
              <span className="toolbar-divider toolbar-divider-sm" aria-hidden="true" />
            </>
          )}

          <div className="unit-switcher" role="group" aria-label="Display unit">
            <button
              type="button"
              className="unit-tab"
              aria-pressed={design.unit === 'm'}
              onClick={() => setUnit('m')}
              title="Display in metres (U)"
            >
              m
            </button>
            <button
              type="button"
              className="unit-tab"
              aria-pressed={design.unit === 'ft'}
              onClick={() => setUnit('ft')}
              title="Display in feet (U)"
            >
              ft
            </button>
          </div>

          <button
            type="button"
            className={`toolbar-btn toolbar-btn-sm toolbar-btn-bordered${design.lighting === 'evening' ? ' is-toggled' : ''}`}
            aria-pressed={design.lighting === 'evening'}
            onClick={() => setLighting(design.lighting === 'day' ? 'evening' : 'day')}
            title="Toggle Day / Evening lighting (L)"
          >
            {design.lighting === 'evening' ? <MoonIcon size={14} /> : <SunIcon size={14} />}
            <span>{design.lighting === 'evening' ? 'Evening' : 'Day'}</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              className={`toolbar-btn toolbar-btn-sm toolbar-btn-bordered${snapEnabled ? ' is-toggled' : ''}`}
              aria-pressed={snapEnabled}
              onClick={toggleSnap}
              title="Snap to grid and walls (G)"
            >
              <GridSnapIcon size={14} />
              <span>Snap</span>
            </button>
          )}
        </div>

        <div className="toolbar-group">
          {!isReadOnly && (
            <>
              <button
                type="button"
                className="toolbar-btn toolbar-btn-sm toolbar-btn-bordered"
                onClick={() => addOpening('door')}
              >
                <DoorIcon size={14} />
                <span>Add door</span>
              </button>
              <button
                type="button"
                className="toolbar-btn toolbar-btn-sm toolbar-btn-bordered"
                onClick={() => addOpening('window')}
              >
                <WindowIcon size={14} />
                <span>Add window</span>
              </button>
              <span className="toolbar-divider toolbar-divider-sm" aria-hidden="true" />
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={handleImportFile}
                aria-label="Import JSON design file"
              />
              <button
                type="button"
                className="toolbar-btn toolbar-btn-sm toolbar-btn-bordered"
                onClick={() => fileInputRef.current?.click()}
                title="Import JSON design"
              >
                <UploadIcon size={13} />
                <span>Import JSON</span>
              </button>
            </>
          )}

          {arSupported && (
            <button
              type="button"
              className="toolbar-btn toolbar-btn-sm toolbar-btn-bordered"
              onClick={onOpenAr}
              title="Preview room in AR at true-to-life scale"
            >
              <span>AR View</span>
            </button>
          )}

          {viewMode === '3d' && (
            <button
              type="button"
              className="toolbar-btn toolbar-btn-sm toolbar-btn-bordered"
              onClick={triggerCameraReset}
              title="Reset 3D camera view"
            >
              <ResetIcon size={13} />
              <span>Reset view</span>
            </button>
          )}

          <button
            type="button"
            className="toolbar-btn toolbar-btn-sm toolbar-btn-icon"
            onClick={onToggleShortcuts}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
          >
            <HelpIcon size={15} />
          </button>
        </div>
      </div>
    </header>
  );
}
