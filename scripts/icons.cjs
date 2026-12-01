// Erzeugt die App-Symbole (PNG): Aus dem offenen Buch geht die Sonne auf, mit den Ringen wie bei Henoch.
// Aufruf: npm run icons  (nutzt das vorinstallierte Playwright mit Chromium)
const { chromium } = require('playwright');
const path = require('path');

const bg = '#1d2330', gold = '#d9ae00', hell = '#e8e3d8', ring = '#3e4a5e', seite = '#2b3547';
const zeichen = (vb) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%">
  <rect x="-300" y="-300" width="1200" height="1200" fill="${bg}"/>
  <g fill="none" stroke="${ring}" stroke-width="7"><path d="M146 300a110 110 0 0 1 220 0M106 300a150 150 0 0 1 300 0M66 300a190 190 0 0 1 380 0"/></g>
  <path d="M256 340C205 312 130 308 66 322V430C130 416 205 420 256 448Z" fill="${seite}" stroke="${hell}" stroke-width="9" stroke-linejoin="round"/>
  <path d="M256 340C307 312 382 308 446 322V430C382 416 307 420 256 448Z" fill="${seite}" stroke="${hell}" stroke-width="9" stroke-linejoin="round"/>
  <g stroke="${ring}" stroke-width="6" stroke-linecap="round" fill="none">
    <path d="M100 352C150 342 200 344 232 356M100 378C150 368 200 370 232 382M100 404C150 394 200 396 232 408"/>
    <path d="M412 352C362 342 312 344 280 356M412 378C362 368 312 370 280 382M412 404C362 394 312 396 280 408"/>
  </g>
  <path d="M196 330a60 60 0 0 1 120 0Z" fill="${gold}"/>
</svg>`;

// Das Zeichen reicht von x 62 bis 450 und y 105 bis 452; quadratisch und mittig zugeschnitten.
const normal = '-24 -2 560 560';
const maskable = '-44 -20 600 600'; // Rand für runde Masken (sichere Zone 80 %)
const ziele = [
  ['icon-512.png', 512, normal],
  ['icon-192.png', 192, normal],
  ['apple-touch-icon.png', 180, normal],
  ['favicon-64.png', 64, '6 28 500 500'],
  ['icon-maskable-512.png', 512, maskable],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [datei, groesse, vb] of ziele) {
    await page.setViewportSize({ width: groesse, height: groesse });
    await page.setContent(`<html><body style="margin:0">${zeichen(vb)}</body></html>`);
    await page.screenshot({ path: path.join(__dirname, '..', 'public', 'icons', datei) });
  }
  await browser.close();
})();
