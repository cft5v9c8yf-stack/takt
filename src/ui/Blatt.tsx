import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Blatt von unten. Esc oder ein Tipp neben das Blatt schließt es (wenn erlaubt).
 */
export function Blatt({
  titel,
  onSchliessen,
  rechts,
  children,
  klein,
}: {
  titel: string;
  onSchliessen?: () => void;
  rechts?: ReactNode;
  children: ReactNode;
  klein?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null;
    // Hat ein Feld im Blatt schon den Fokus (autoFocus, z. B. die Ticketnummer am PC), bleibt er dort.
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onSchliessen) {
        e.preventDefault();
        onSchliessen();
      }
    };
    document.addEventListener('keydown', taste);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', taste);
      document.body.style.overflow = '';
      vorher?.focus?.();
    };
  }, [onSchliessen]);
  return (
    <div className="blatt-hintergrund" onClick={(e) => e.target === e.currentTarget && onSchliessen?.()}>
      <div
        ref={ref}
        className={klein ? 'blatt blatt-klein' : 'blatt'}
        role="dialog"
        aria-modal="true"
        aria-label={titel}
        tabIndex={-1}
      >
        <div className="blatt-griff" aria-hidden="true" />
        <div className="blatt-kopf">
          <h2>{titel}</h2>
          {rechts ??
            (onSchliessen && (
              <button type="button" className="textknopf" onClick={onSchliessen}>
                Abbrechen
              </button>
            ))}
        </div>
        {children}
      </div>
    </div>
  );
}
