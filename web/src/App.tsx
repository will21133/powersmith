import { useCallback, useEffect } from 'react';
import { Calculator } from './Calculator.tsx';
import { Toasts } from './ui.tsx';
import { runSelftest } from './selftest.ts';
import { online } from './api.ts';
import { t } from './i18n.ts';

/** The open calculation lives in the URL hash so a reload keeps it. */
function readHash() {
  if (online && location.search) {
    // A shared link becomes a calculation of its own; afterwards the address is short again
    const shared = online.fromLink(location.search, t('onlineShared'));
    history.replaceState(null, '', location.pathname + (shared ? `#/c/${shared}` : location.hash));
  }
  const m = location.hash.match(/^#\/c\/([A-Za-z0-9_-]{1,64})$/);
  return m ? m[1] : null;
}

export function App() {
  const open = useCallback((id: string) => {
    if (readHash() !== id) history.replaceState(null, '', `#/c/${id}`);
  }, []);

  // Commands from the native menu of the desktop app
  useEffect(() => {
    (window as any).__powersmith = {
      command: (id: string) => {
        // Undo inside a text field undoes the typing, not the calculation
        const el = document.activeElement as HTMLElement | null;
        if ((id === 'undo' || id === 'redo') && el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) {
          document.execCommand(id);
          return;
        }
        (window as any).__powersmithEditor?.(id);
      },
    };
    if (new URLSearchParams(location.search).get('selftest') === '1') runSelftest();
  }, []);

  return (
    <>
      <Calculator initialId={readHash()} onOpen={open} />
      <Toasts />
    </>
  );
}
