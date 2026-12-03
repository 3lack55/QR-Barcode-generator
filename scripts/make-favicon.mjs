// แปลง assets/favicon.svg เป็น assets/favicon.png (64×64 พื้นโปร่งใส) ด้วย Chrome แบบ headless
// ใช้: node scripts/make-favicon.mjs "<path ของ chrome.exe>"
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const chromePath = process.argv[2];
if (!chromePath) throw new Error('ระบุ path ของ Chrome เช่น node scripts/make-favicon.mjs "C:/Program Files/Google/Chrome/Application/chrome.exe"');
const svg = readFileSync('assets/favicon.svg', 'utf8');
const port = 9391;
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'favicon-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, opened;
for (let i = 0; i < 50 && !ws; i++) {
  try {
    const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); opened = new Promise((r) => ws.addEventListener('open', r)); }
  } catch {}
  await sleep(200);
}
await opened;
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 64, height: 64, deviceScaleFactor: 1, mobile: false });
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
const html = `<html><body style="margin:0;background:transparent">${svg}</body></html>`;
await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
await sleep(800);
const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 64, height: 64, scale: 1 } });
writeFileSync('assets/favicon.png', Buffer.from(shot.result.data, 'base64'));
console.log('wrote assets/favicon.png');
ws.close();
chrome.kill();
process.exit(0);
