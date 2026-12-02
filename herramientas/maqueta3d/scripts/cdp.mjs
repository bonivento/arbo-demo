// Uso: node cdp.mjs <url> <salida.png> <ancho> <alto> <espera_ms> [js_a_ejecutar_despues] [espera2_ms]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
const [url, out, W = '1440', H = '900', espera = '8000', js = '', espera2 = '0'] = process.argv.slice(2);
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const prof = mkdtempSync(process.env.TMPDIR + 'cdp-');
const port = 9300 + Math.floor(Math.random() * 500);
const p = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const dormir = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pend = new Map(); const logs = [];
async function conectar() {
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); const l = await r.json(); const pg = l.find(x => x.type === 'page'); if (pg) return pg.webSocketDebuggerUrl; } catch {} await dormir(200); }
  throw new Error('sin chrome');
}
const cmd = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
try {
  ws = new WebSocket(await conectar());
  await new Promise(r => ws.onopen = r);
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.args.map(a => a.value ?? a.description).join(' ')); if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); };
  await cmd('Runtime.enable'); await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 600 });
  await cmd('Page.navigate', { url });
  await dormir(+espera);
  if (js) { const r = await cmd('Runtime.evaluate', { expression: js, awaitPromise: false }); if (r?.exceptionDetails) logs.push('EVAL ' + r.exceptionDetails.text); await dormir(+espera2); }
  const shot = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(logs.filter(l => !/GL Driver|preload/.test(l)).slice(-15).join('\n'));
} finally { ws && ws.close(); p.kill('SIGKILL'); }
