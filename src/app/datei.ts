/**
 * Gibt eine Datei weiter: auf dem iPhone über das Teilen-Blatt („In Dateien sichern“),
 * am PC als Download.
 */
export async function dateiWeitergeben(name: string, inhalt: string | Uint8Array, typ: string): Promise<'geteilt' | 'geladen' | 'abgebrochen'> {
  const blob = new Blob([inhalt as BlobPart], { type: typ });
  const datei = new File([blob], name, { type: typ });
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [datei] })) {
    try {
      await navigator.share({ files: [datei], title: name });
      return 'geteilt';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'abgebrochen';
      // Sonst als Download versuchen.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'geladen';
}
