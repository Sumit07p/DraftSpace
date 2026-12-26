import { saveDesignToStorage } from '../persistence/designIO';
import { useDesignStore } from './useDesignStore';

const AUTOSAVE_DEBOUNCE_MS = 400;

/**
 * Starts a debounced localStorage autosave subscription while the editor is open.
 * Flushes any pending write immediately when leaving the editor or unloading the tab.
 */
export function startAutosaveSubscription(): () => void {
  let timer: number | null = null;
  let hasPending = false;
  let lastDesignRef = useDesignStore.getState().design;

  const flush = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    if (!hasPending) return;
    hasPending = false;

    const current = useDesignStore.getState();
    if (current.isReadOnly) return;
    const result = saveDesignToStorage(current.design);
    if (result.ok) {
      current.setSaveStatus('saved', result.savedAt, null);
    } else {
      current.setSaveStatus('error', undefined, result.error);
    }
  };

  const unsubscribe = useDesignStore.subscribe((state, prevState) => {
    // Flush pending edit if user exits the editor quickly before debounce fires
    if (prevState.screen === 'editor' && state.screen !== 'editor') {
      flush();
      return;
    }
    if (state.screen !== 'editor' || state.isReadOnly) return;
    if (state.design === lastDesignRef) return;
    lastDesignRef = state.design;

    hasPending = true;
    useDesignStore.getState().setSaveStatus('saving');

    if (timer !== null) {
      window.clearTimeout(timer);
    }

    timer = window.setTimeout(flush, AUTOSAVE_DEBOUNCE_MS);
  });

  const onBeforeUnload = () => flush();
  window.addEventListener('beforeunload', onBeforeUnload);

  return () => {
    flush();
    window.removeEventListener('beforeunload', onBeforeUnload);
    unsubscribe();
  };
}
