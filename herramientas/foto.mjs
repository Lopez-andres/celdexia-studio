// Saca la portada de un video: node herramientas/foto.mjs <id>
import { chromium } from '/Users/andy/Documents/celdexia-video/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const base = join(dirname(fileURLToPath(import.meta.url)), '..'), id = process.argv[2] || '';
if (!/^[a-z0-9-]+$/.test(id)) { console.error('Uso: node foto.mjs <id>'); process.exit(1); }
const conf = JSON.parse(readFileSync(join(base, 'config.json'), 'utf8')), raiz = conf.rutas.videos_codigo.replace(/^~/, homedir());
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2240, height: 1920 } });
try {
  await p.goto(pathToFileURL(join(raiz, id, 'portada/index.html')).href);
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
  const sal = join(process.env.STUDIO_DATOS || join(base, 'videos'), id, 'portada.png');
  await p.locator('#A').screenshot({ path: sal, timeout: 15000 }); console.log(sal);
} catch (e) { console.error(e.message.split('\n')[0]); process.exitCode = 1; }
await b.close();
