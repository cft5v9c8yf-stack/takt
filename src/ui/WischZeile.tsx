import { useRef, useState, type ReactNode } from 'react';

/** So weit liegt der Knopf „Löschen“ frei, wenn die Zeile offen steht. */
const KNOPF = 92;

/**
 * Eine Zeile, die sich nach links wischen lässt: Ein kurzes Wischen legt „Löschen“ frei,
 * ein Wischen über mehr als die halbe Breite löscht gleich. Ein Tipp ohne Wischen geht
 * wie gewohnt an den Inhalt; steht die Zeile offen, schließt er sie nur.
 */
export function WischZeile({
  offen,
  aus,
  onOffen,
  onLoeschen,
  children,
}: {
  offen: boolean;
  /** Laufende Einträge lassen sich nicht löschen. */
  aus?: boolean;
  onOffen: (offen: boolean) => void;
  onLoeschen: () => void;
  children: ReactNode;
}) {
  const [zug, setZug] = useState<number | null>(null);
  const start = useRef<{ x: number; y: number; basis: number; richtung: 'h' | 'v' | null; id: number } | null>(null);
  const gewischt = useRef(false);
  const inhalt = useRef<HTMLDivElement>(null);

  const basis = offen ? -KNOPF : 0;
  const x = zug ?? basis;

  const ende = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.richtung !== 'h' || zug === null) return setZug(null);
    const breite = inhalt.current?.offsetWidth ?? 360;
    setZug(null);
    if (zug < -breite * 0.5) onLoeschen();
    else onOffen(zug < -KNOPF / 2);
  };

  return (
    <div className={`wisch${offen || zug !== null ? ' wisch-aktiv' : ''}`}>
      {!aus && (
        <button type="button" className="wisch-loeschen" tabIndex={offen ? 0 : -1} aria-hidden={!offen} onClick={onLoeschen}>
          Löschen
        </button>
      )}
      <div
        ref={inhalt}
        className="wisch-inhalt"
        style={{ transform: x ? `translateX(${x}px)` : undefined, transition: zug === null ? undefined : 'none' }}
        onPointerDown={(e) => {
          if (aus || (e.pointerType === 'mouse' && e.button !== 0)) return;
          gewischt.current = false;
          start.current = { x: e.clientX, y: e.clientY, basis, richtung: null, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s || s.id !== e.pointerId) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (s.richtung === null) {
            if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
              s.richtung = 'h';
              gewischt.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            } else if (Math.abs(dy) > 8) {
              s.richtung = 'v';
            }
          }
          if (s.richtung === 'h') setZug(Math.min(0, s.basis + dx));
        }}
        onPointerUp={ende}
        onPointerCancel={() => {
          start.current = null;
          setZug(null);
        }}
        onClickCapture={(e) => {
          // Nach einem Wischen oder bei offener Zeile ist ein Tipp kein „Bearbeiten“.
          if (!gewischt.current && !offen) return;
          e.preventDefault();
          e.stopPropagation();
          // Der Klick direkt nach dem Wischen gehört noch zum Wischen.
          if (gewischt.current) gewischt.current = false;
          else onOffen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
