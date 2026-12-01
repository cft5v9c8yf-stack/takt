import { useRegisterSW } from 'virtual:pwa-register/react';

/** Zeigt eine neue Version an; geladen wird erst auf Tipp, nie mitten in einer Eingabe. */
export function UpdateLeiste() {
  const {
    needRefresh: [neu],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Beim Wiederkehren in die App nach einer neuen Version sehen.
      if (reg) document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update());
    },
  });
  if (!neu) return null;
  return (
    <div className="leiste leiste-oben" role="status">
      <span>Eine neue Version des Stundenbuchs ist da.</span>
      <button type="button" className="textknopf" onClick={() => updateServiceWorker(true)}>
        Neu laden
      </button>
    </div>
  );
}
