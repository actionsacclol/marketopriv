// Dev-only: renders lab frames to PNG files in a hidden Electron window (real GPU, same Chromium as the hub).
//   electron scripts/models/lab/capture.cjs <out dir> <queries.txt>
// One query a line: a URL query string for lab.frame, e.g. "mode=person&move=walk&t=0.4" (# lines are skipped).
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith('capture.cjs')) + 1);
const outDir = args[0];
const queries = fs.readFileSync(args[1], 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 600, height: 900, webPreferences: { backgroundThrottling: false, offscreen: false } });
  win.webContents.on('console-message', (e) => {
    const level = e.level === 'error' ? 3 : e.level === 'warning' ? 2 : 1;
    const msg = e.message;
    if (!/Security Warning/.test(msg) && (level >= 2 || /studio|error|warn/i.test(msg))) console.log('[page]', msg);
  });
  await win.loadURL('http://localhost:5199/scripts/models/lab/index.html');
  for (let i = 0; i < 200; i++) {
    if (await win.webContents.executeJavaScript('!!window.labReady')) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  fs.mkdirSync(outDir, { recursive: true });
  let n = 0;
  for (const q of queries) {
    const obj = Object.fromEntries(new URLSearchParams(q));
    try {
      const took = await win.webContents.executeJavaScript(`window.lab.frame(${JSON.stringify(obj)})`);
      const png = await win.webContents.executeJavaScript(`document.getElementById('out').toDataURL('image/jpeg', 0.85)`);
      const file = path.join(outDir, `${String(n++).padStart(2, '0')}-${(obj.move || obj.t || 'f').toString().replace(/[^a-z0-9.]/gi, '')}.jpg`);
      fs.writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'));
      console.log('saved', file, took);
    } catch (e) {
      console.log('FAILED', q, String(e));
    }
  }
  app.quit();
});
