import { useEffect, useState } from 'react';

/**
 * Einfache Navigation über den Hash (#/verlauf/2026-12-01). GitHub Pages kennt keine
 * Weiterleitungen; mit dem Hash findet jede Adresse die App, auch offline.
 */
export type Route =
  | { seite: 'jetzt' }
  | { seite: 'verlauf'; datum?: string }
  | { seite: 'auswertung' }
  | { seite: 'einstellungen' }
  | { seite: 'protokoll' }
  | { seite: 'nachweis'; monat?: string };

export function leseRoute(hash: string): Route {
  const teile = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [seite, arg] = teile;
  switch (seite) {
    case 'verlauf':
      return { seite: 'verlauf', datum: arg && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : undefined };
    case 'auswertung':
      return { seite: 'auswertung' };
    case 'einstellungen':
      return { seite: 'einstellungen' };
    case 'protokoll':
      return { seite: 'protokoll' };
    case 'nachweis':
      return { seite: 'nachweis', monat: arg && /^\d{4}-\d{2}$/.test(arg) ? arg : undefined };
    default:
      return { seite: 'jetzt' };
  }
}

export function href(route: Route): string {
  switch (route.seite) {
    case 'jetzt':
      return '#/';
    case 'verlauf':
      return route.datum ? `#/verlauf/${route.datum}` : '#/verlauf';
    case 'nachweis':
      return route.monat ? `#/nachweis/${route.monat}` : '#/nachweis';
    default:
      return `#/${route.seite}`;
  }
}

export function geheZu(route: Route) {
  location.hash = href(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => leseRoute(location.hash));
  useEffect(() => {
    const neu = () => {
      setRoute(leseRoute(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', neu);
    return () => window.removeEventListener('hashchange', neu);
  }, []);
  return route;
}
