// Renders the app icons from the game's own tower art (needs `npm run dev` running on :5173)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
for (const [hash, sizes] of [['', [[512, 'icon-512'], [192, 'icon-192'], [180, 'apple-touch-icon']]], ['?maskable', [[512, 'icon-maskable-512']]]]) {
  await p.goto('http://127.0.0.1:5173/scripts/icon.html' + hash);
  await p.waitForFunction(() => window.done);
  for (const [size, name] of sizes) {
    const data = await p.evaluate((s) => { const o = document.createElement('canvas'); o.width = o.height = s; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(document.getElementById('c'), 0, 0, s, s); return o.toDataURL('image/png'); }, size);
    const fs = await import('fs');
    fs.writeFileSync(`public/icons/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
    console.log('wrote', name);
  }
}
await b.close();
