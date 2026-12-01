import { IconLoeschtaste } from './Icons';

/** Ziffernblock 3×4 mit Löschtaste, Tasten in sheet. */
export function Ziffernblock({ onZiffer, onLoeschen }: { onZiffer: (z: string) => void; onLoeschen: () => void }) {
  const tasten = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'loeschen'];
  return (
    <div className="ziffernblock">
      {tasten.map((t, i) =>
        t === '' ? (
          <span key={i} />
        ) : t === 'loeschen' ? (
          <button key={i} type="button" className="taste" onClick={onLoeschen} aria-label="Letzte Ziffer löschen">
            <IconLoeschtaste groesse={26} />
          </button>
        ) : (
          <button key={i} type="button" className="taste zahl" onClick={() => onZiffer(t)}>
            {t}
          </button>
        ),
      )}
    </div>
  );
}
