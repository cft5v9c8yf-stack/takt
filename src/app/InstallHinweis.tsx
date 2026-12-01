import { useState } from 'react';

const SCHLUESSEL = 'stundenbuch:installhinweis-weg';

function istIOS(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function istInstalliert(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)
  );
}

/**
 * Nur in Safari auf dem iPhone: Safari und die App auf dem Home-Bildschirm speichern getrennt.
 * Wer erst im Tab einträgt und dann installiert, fände seine Einträge in der App nicht wieder.
 */
export function InstallHinweis() {
  const [weg, setWeg] = useState(() => {
    try {
      return localStorage.getItem(SCHLUESSEL) === '1';
    } catch {
      return false;
    }
  });
  if (weg || !istIOS() || istInstalliert()) return null;
  return (
    <section className="karte install-hinweis" aria-label="Zum Home-Bildschirm hinzufügen">
      <p>
        <strong>Leg das Stundenbuch auf deinen Home-Bildschirm.</strong> Tippe in Safari auf Teilen und dann auf „Zum
        Home-Bildschirm“. Dann startet es wie eine App und läuft auch ohne Internet.
      </p>
      <p>Trag deine Zeiten erst dort ein: Safari und die App auf dem Home-Bildschirm speichern getrennt.</p>
      <button
        type="button"
        className="textknopf links"
        onClick={() => {
          try {
            localStorage.setItem(SCHLUESSEL, '1');
          } catch {
            // Dann erscheint der Hinweis beim nächsten Öffnen wieder.
          }
          setWeg(true);
        }}
      >
        Ich nutze es bewusst in Safari
      </button>
    </section>
  );
}
