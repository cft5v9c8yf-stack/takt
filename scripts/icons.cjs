// Erzeugt die App-Symbole (PNG) aus dem Henoch-Motiv auf dunklem Grund.
// Aufruf: node scripts/icons.cjs  (nutzt das vorinstallierte Playwright mit Chromium)
const { chromium } = require('playwright');
const path = require('path');

const motiv = (vb) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%">
  <defs>
    <linearGradient id="weg" x1="0" y1="455" x2="0" y2="800" gradientUnits="userSpaceOnUse">
      <stop offset="0.35" stop-color="#2b3547"/><stop offset="1" stop-color="#2b3547" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="kante" x1="0" y1="455" x2="0" y2="800" gradientUnits="userSpaceOnUse">
      <stop offset="0.45" stop-color="#e8e3d8"/><stop offset="1" stop-color="#e8e3d8" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="-500" y="-500" width="2500" height="2500" fill="#1d2330"/>
  <g fill="none" stroke-width="7" stroke="#3e4a5e">
    <path d="M443 455a143 143 0 0 1 286 0M390 455a196 196 0 0 1 392 0M336 455a250 250 0 0 1 500 0"/>
  </g>
  <g fill="none" stroke-width="5" stroke="#323d50">
    <path d="M0 492H1200M0 545H1200M0 625H1200M0 745H1200"/>
  </g>
  <path fill="#d9ae00" d="M500 455a86 86 0 0 1 172 0Z"/>
  <path d="M586 455C560 540 530 610 440 680C370 735 270 790 195 850H905C870 760 820 700 740 630C660 560 600 520 586 455Z" fill="url(#weg)"/>
  <path d="M195 850C270 790 370 735 440 680C530 610 560 540 586 455C600 520 660 560 740 630C820 700 870 760 905 850" fill="none" stroke="url(#kante)" stroke-width="7"/>
  <path stroke="#e8e3d8" d="M0 455H1200" stroke-width="8"/>
</svg>`;

const normal = '271 175 630 630';
const maskable = '186 90 800 800';
const ziele = [
  ['icon-512.png', 512, normal],
  ['icon-192.png', 192, normal],
  ['apple-touch-icon.png', 180, normal],
  ['favicon-64.png', 64, '311 215 550 550'],
  ['icon-maskable-512.png', 512, maskable],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [datei, groesse, vb] of ziele) {
    await page.setViewportSize({ width: groesse, height: groesse });
    await page.setContent(`<html><body style="margin:0">${motiv(vb)}</body></html>`);
    await page.screenshot({ path: path.join(__dirname, '..', 'public', 'icons', datei), omitBackground: false });
  }
  await browser.close();
})();
