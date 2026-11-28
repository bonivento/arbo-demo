import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'fs';
const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(process.argv[2])), disableFontFace: true }).promise;
const page = await doc.getPage(1);
const vp = page.getViewport({ scale: 2.5 });
const tc = await page.getTextContent();
const out = [];
for (const it of tc.items) {
  const s = it.str.trim(); if (!s) continue;
  const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
  const w = it.width * 2.5, h = Math.hypot(it.transform[2], it.transform[3]) * 2.5;
  if (x < 1800 || x > 4680 || y < 1370 || y > 2870) continue;
  out.push({ s, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
const freq = {}; for (const o of out) freq[o.s] = (freq[o.s] || 0) + 1;
console.log(out.length, 'textos'); console.log(Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => `${k}(${v})`).join(' | '));
console.log(out.filter((o) => /TIPO|ALCOBA|SALA|SALON|HIDROMASAJE/.test(o.s)).map((o) => `${o.s}@${o.x},${o.y}`).join('\n'));
