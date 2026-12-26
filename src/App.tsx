import { useEffect } from 'react';
import { decodeDesignFromShareHash } from './persistence/shareLink';
import { startAutosaveSubscription } from './store/autosave';
import { useDesignStore } from './store/useDesignStore';
import { HomeScreen } from './components/Home/HomeScreen';
import { EditorLayout } from './components/Editor/EditorLayout';

export default function App() {
  const screen = useDesignStore((state) => state.screen);

  useEffect(() => {
    const stopAutosave = startAutosaveSubscription();

    const loadFromHash = async () => {
      if (!window.location.hash.startsWith('#d=')) return;
      const res = await decodeDesignFromShareHash(window.location.hash);
      if (!res) return;
      if (!res.ok) {
        useDesignStore.getState().setStatusMessage(`Share link error: ${res.error}`);
        return;
      }
      const notice =
        res.warnings.length > 0
          ? `Shared design opened (${res.warnings.length} adjustment${res.warnings.length === 1 ? '' : 's'}).`
          : 'Viewing shared design (read-only). Click "Edit a copy" to customise.';
      useDesignStore.getState().openSharedDesign(res.design, notice);
    };

    void loadFromHash();
    return stopAutosave;
  }, []);

  return screen === 'home' ? <HomeScreen /> : <EditorLayout />;
}
