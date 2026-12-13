import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only: serves the scene lab page with the repo's public/ (so /models/... resolves) and the @shared alias,
// plus /kokoro/<file> from the hub's installed voice model (for the voice test mode).
const root = path.resolve(__dirname, '../../..');
const kokoroDir = ['Krypt Marketo', 'Krypt Editor', 'Krypt Studio'].map((a) => path.join(process.env.APPDATA ?? '', a, 'models', 'kokoro')).find((d) => fs.existsSync(path.join(d, 'model.onnx'))) ?? '';

const kokoro = (): Plugin => ({
  name: 'lab-kokoro',
  configureServer(server) {
    server.middlewares.use('/kokoro/', (req, res, next) => {
      const name = path.basename(decodeURIComponent((req.url ?? '').split('?')[0]));
      const file = path.join(kokoroDir, name);
      if (!name || !fs.existsSync(file)) return next();
      res.setHeader('Content-Type', 'application/octet-stream');
      fs.createReadStream(file).pipe(res);
    });
  },
});

export default defineConfig({
  root,
  publicDir: path.join(root, 'public'),
  resolve: { alias: { '@shared': path.join(root, 'shared') } },
  server: { port: 5199, strictPort: true },
  plugins: [kokoro()],
  clearScreen: false,
});
