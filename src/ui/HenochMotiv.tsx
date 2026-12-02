import { useId } from 'react';

/**
 * Das Henoch-Motiv: eine Horizontlinie, darauf die halbe Sonne mit drei Bogenringen,
 * darunter ein Weg, der in der Tiefe zur Sonne führt. Farben aus den Tokens, damit es
 * hell und dunkel stimmt. Der Verlauf auf dem Weg ist die einzige erlaubte Verlaufsfläche.
 */
export function HenochMotiv({ breite = 280, voll = false }: { breite?: number; voll?: boolean }) {
  // Über die ganze Breite: Horizont und Linien laufen bis an die Ränder, das Bild bleibt gleich groß.
  const links = voll ? -2000 : 236;
  const rechts = voll ? 3200 : 936;
  const id = useId();
  return (
    <svg
      className="henoch-motiv"
      viewBox="236 200 700 500"
      width={voll ? '100%' : breite}
      height={(breite * 5) / 7}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-weg`} x1="0" y1="455" x2="0" y2="760" gradientUnits="userSpaceOnUse">
          <stop offset="0.4" stopColor="var(--sheet)" />
          <stop offset="1" stopColor="var(--sheet)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-kante`} x1="0" y1="455" x2="0" y2="760" gradientUnits="userSpaceOnUse">
          <stop offset="0.5" stopColor="var(--ink)" />
          <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g fill="none" strokeWidth="3" stroke="var(--rule)">
        <path d="M443 455a143 143 0 0 1 286 0M390 455a196 196 0 0 1 392 0M336 455a250 250 0 0 1 500 0" />
        <path d={[482, 520, 578, 664].map((y) => `M${links} ${y}H${rechts}`).join('')} />
      </g>
      <path fill="var(--sun)" d="M500 455a86 86 0 0 1 172 0Z" />
      <path
        d="M586 455C560 540 530 610 440 680C370 735 270 790 195 850H905C870 760 820 700 740 630C660 560 600 520 586 455Z"
        fill={`url(#${id}-weg)`}
      />
      <path
        d="M195 850C270 790 370 735 440 680C530 610 560 540 586 455C600 520 660 560 740 630C820 700 870 760 905 850"
        fill="none"
        stroke={`url(#${id}-kante)`}
        strokeWidth="3"
      />
      <path stroke="var(--ink)" d={`M${links} 455H${rechts}`} strokeWidth="3.5" />
    </svg>
  );
}
