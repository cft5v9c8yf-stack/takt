import { useEffect } from 'react';
import { href, type Route } from './route';
import { ReiterAuswertung, ReiterJetzt, ReiterVerlauf } from '../ui/Icons';

// „Jetzt“ in der Mitte, Verlauf links, Auswertung rechts (Andreas, 02.12.2026).
const reiter = [
  { seite: 'verlauf', titel: 'Verlauf', Icon: ReiterVerlauf },
  { seite: 'jetzt', titel: 'Jetzt', Icon: ReiterJetzt },
  { seite: 'auswertung', titel: 'Auswertung', Icon: ReiterAuswertung },
] as const;

const istFeld = (e: EventTarget | null) =>
  e instanceof HTMLElement && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT');

/** Die Leiste unten wie in Henoch und Streiter: eine schwebende Glaskapsel, der aktive Reiter mit Goldring. */
export function Tabbar({ route }: { route: Route }) {
  // Während du tippst, tritt die Leiste zur Seite; sonst schwebt sie über der Tastatur.
  useEffect(() => {
    const an = (e: FocusEvent) => istFeld(e.target) && document.documentElement.classList.add('tippt');
    const aus = () => document.documentElement.classList.remove('tippt');
    document.addEventListener('focusin', an);
    document.addEventListener('focusout', aus);
    return () => {
      document.removeEventListener('focusin', an);
      document.removeEventListener('focusout', aus);
    };
  }, []);
  return (
    <nav className="tabbar" aria-label="Hauptnavigation">
      <ul>
        {reiter.map(({ seite, titel, Icon }) => (
          <li key={seite}>
            <a href={href({ seite })} aria-current={route.seite === seite ? 'page' : undefined}>
              <span className="reiter-symbol">
                <Icon />
              </span>
              {titel}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
