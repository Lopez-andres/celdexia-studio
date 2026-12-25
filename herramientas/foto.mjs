// Saca la portada de un video y una miniatura junto a las últimas del perfil: node herramientas/foto.mjs <id>
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const base = join(dirname(fileURLToPath(import.meta.url)), '..'), id = process.argv[2] || '';
if (!/^[a-z0-9-]+$/.test(id)) { console.error('Uso: node foto.mjs <id>'); process.exit(1); }
const conf = JSON.parse(readFileSync(process.env.STUDIO_CONFIG || join(base, 'config.json'), 'utf8')), ruta = k => conf.rutas[k].replace(/^~/, homedir());
const raiz = ruta('videos_codigo'), D = join(process.env.STUDIO_DATOS || join(base, 'videos'), id);
const { chromium } = await import(pathToFileURL(join(raiz, 'node_modules/playwright/index.mjs')).href);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2240, height: 1920 } });
const listas = () => p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
try {
  await p.goto(pathToFileURL(join(raiz, id, 'portada/index.html')).href); await listas();
  const sal = join(D, 'portada.png');
  await p.locator('#A').screenshot({ path: sal, timeout: 15000 }); console.log(sal);
  let suyas = []; try { suyas = JSON.parse(readFileSync(join(D, 'estado.json'), 'utf8')).entregados || []; } catch { }
  let otras = []; try { otras = readdirSync(ruta('entregas')).filter(f => /^portada - .*\.png$/.test(f) && !suyas.includes(f)).map(f => join(ruta('entregas'), f)).sort((x, y) => statSync(y).mtimeMs - statSync(x).mtimeMs).slice(0, 3); } catch { }
  const img = f => `<img src="data:image/png;base64,${readFileSync(f).toString('base64')}">`;
  await p.setContent(`<style>body{margin:0}#m{display:inline-flex;gap:8px;padding:8px;background:#fff}img{width:180px;height:240px;object-fit:cover}</style><div id="m">${[sal, ...otras].map(img).join('')}</div>`); await listas();
  await p.locator('#m').screenshot({ path: join(D, 'portada-mini.png') }); console.log(join(D, 'portada-mini.png'));
} catch (e) { console.error(e.message.split('\n')[0]); process.exitCode = 1; }
await b.close();
