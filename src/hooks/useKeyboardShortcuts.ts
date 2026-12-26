import { useEffect } from 'react';
import { useDesignStore } from '../store/useDesignStore';

export const SHORTCUT_REFERENCE = [
  { keys: 'Ctrl / Cmd + Z', action: 'Undo' },
  { keys: 'Ctrl / Cmd + Y', action: 'Redo' },
  { keys: 'Ctrl / Cmd + D', action: 'Duplicate selected item' },
  { keys: 'R / Shift + R', action: 'Rotate selected item ±90°' },
  { keys: 'Delete / Backspace', action: 'Delete selected item or opening' },
  { keys: 'G', action: 'Toggle grid & wall snap' },
  { keys: 'U', action: 'Switch metres / feet' },
  { keys: '1 / 2 / 3', action: '2D Plan / 3D Orbit / Walk' },
  { keys: 'WASD / Arrows', action: 'Move in Walk mode' },
  { keys: 'L', action: 'Toggle Day / Evening lighting' },
  { keys: 'Escape', action: 'Clear selection / exit Walk' },
] as const;

export function useKeyboardShortcuts(onToggleHelp?: () => void): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditingText =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const state = useDesignStore.getState();

      if (state.screen !== 'editor') return;

      // View navigation & unit toggle work in both edit and read-only share modes
      if (!isEditingText && !mod && !e.altKey) {
        if (key === '?') {
          e.preventDefault();
          onToggleHelp?.();
          return;
        }
        if (key === '1') {
          e.preventDefault();
          state.setViewMode('2d');
          return;
        }
        if (key === '2') {
          e.preventDefault();
          state.setViewMode('3d');
          return;
        }
        if (key === '3') {
          e.preventDefault();
          state.setViewMode('walk');
          return;
        }
        if (key === 'u') {
          e.preventDefault();
          state.setUnit(state.design.unit === 'm' ? 'ft' : 'm');
          return;
        }
        if (key === 'l') {
          e.preventDefault();
          state.setLighting(state.design.lighting === 'day' ? 'evening' : 'day');
          return;
        }
      }

      if (state.isReadOnly) return;

      // Undo / Redo (allow even if focus is on sliders/buttons, skip text boxes so native text undo works)
      if (mod && !isEditingText) {
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          state.undo();
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          state.redo();
          return;
        }
        if (key === 'd' && state.selectedItemId) {
          e.preventDefault();
          state.duplicateItem(state.selectedItemId);
          return;
        }
      }

      if (isEditingText || mod || e.altKey) return;

      if (key === '?') {
        e.preventDefault();
        onToggleHelp?.();
      } else if (key === 'delete' || key === 'backspace') {
        if (state.selectedItemId) {
          e.preventDefault();
          state.removeItem(state.selectedItemId);
        } else if (state.selectedOpeningId) {
          e.preventDefault();
          state.removeOpening(state.selectedOpeningId);
        }
      } else if (key === 'escape') {
        if (state.viewMode === 'walk') {
          state.setViewMode('3d');
        } else {
          state.selectItem(null);
          state.selectOpening(null);
        }
      } else if (key === 'r' && state.selectedItemId) {
        e.preventDefault();
        state.rotateItem(state.selectedItemId, e.shiftKey ? -90 : 90);
      } else if (key === 'g') {
        e.preventDefault();
        state.toggleSnap();
      } else if (key === 'u') {
        e.preventDefault();
        state.setUnit(state.design.unit === 'm' ? 'ft' : 'm');
      } else if (key === '1') {
        e.preventDefault();
        state.setViewMode('2d');
      } else if (key === '2') {
        e.preventDefault();
        state.setViewMode('3d');
      } else if (key === '3') {
        e.preventDefault();
        state.setViewMode('walk');
      } else if (key === 'l') {
        e.preventDefault();
        state.setLighting(state.design.lighting === 'day' ? 'evening' : 'day');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onToggleHelp]);
}
