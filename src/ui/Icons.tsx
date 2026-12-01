import type { ReactNode } from 'react';

/** Linien-Icons, Strichstärke 1,6, in der Textfarbe. Keine Emojis. */
function Icon({ groesse = 24, children }: { groesse?: number; children: ReactNode }) {
  return (
    <svg
      width={groesse}
      height={groesse}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

type P = { groesse?: number };

/** Halbe Sonne über dem Horizont (Reiter „Jetzt“). */
export const IconSonne = (p: P) => (
  <Icon {...p}>
    <path d="M3 16h18" />
    <path d="M7.5 16a4.5 4.5 0 0 1 9 0" />
    <path d="M12 6.5V8M5.6 9.6l1 1M18.4 9.6l-1 1M3.5 13h1.2M19.3 13h1.2" />
    <path d="M8 19.5h8" />
  </Icon>
);

/** Drei Linien (Reiter „Verlauf“). */
export const IconLinien = (p: P) => (
  <Icon {...p}>
    <path d="M5 7h14M5 12h14M5 17h9" />
  </Icon>
);

/** Balken (Reiter „Auswertung“). */
export const IconBalken = (p: P) => (
  <Icon {...p}>
    <path d="M4 20h16" />
    <path d="M7 17v-5M12 17V7M17 17v-8" />
  </Icon>
);

export const IconZahnrad = (p: P) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
    <circle cx="12" cy="12" r="6.2" />
  </Icon>
);

export const IconPfeilLinks = (p: P) => (
  <Icon {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);

export const IconPfeilRechts = (p: P) => (
  <Icon {...p}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);

export const IconZurueck = (p: P) => (
  <Icon {...p}>
    <path d="M20 12H5M11 6l-6 6 6 6" />
  </Icon>
);

/** Löschtaste des Ziffernblocks. */
export const IconLoeschtaste = (p: P) => (
  <Icon {...p}>
    <path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" />
    <path d="M12 9.5l5 5M17 9.5l-5 5" />
  </Icon>
);

export const IconPlus = (p: P) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const IconDrucken = (p: P) => (
  <Icon {...p}>
    <path d="M7 9V3h10v6" />
    <rect x="3" y="9" width="18" height="8" rx="2" />
    <path d="M7 14h10v7H7z" />
  </Icon>
);
