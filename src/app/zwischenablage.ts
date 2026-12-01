/**
 * Liest die Zwischenablage, nur nach einem Tipp (im selben Handler aufrufen).
 * Auf dem iPhone fragt iOS mit einer „Einsetzen“-Blase; ohne Zustimmung bleibt es still.
 */
export function leseZwischenablage(): Promise<string | null> {
  try {
    if (!navigator.clipboard?.readText) return Promise.resolve(null);
    return navigator.clipboard.readText().then(
      (t) => t,
      () => null,
    );
  } catch {
    return Promise.resolve(null);
  }
}

/** Grobe Zeiger (Touch): eigener Ziffernblock statt Bildschirmtastatur. */
export function istTouch(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}
