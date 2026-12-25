// Celdexia Studio: servidor local. Sin dependencias. Solo escucha en este computador.
//   node servidor.mjs [--abrir]
// El flujo está en flujo.json, lo que hace cada agente en agentes/ y pasos/. Aquí solo está el motor.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join, dirname, extname, resolve, sep, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const BASE = dirname(fileURLToPath(import.meta.url));
const lee = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const conf = lee(process.env.STUDIO_CONFIG || join(BASE, 'config.json')); // las variables STUDIO_* son solo para probar sin tocar lo real
const R = Object.fromEntries(Object.entries(conf.rutas).map(([k, v]) => [k, v.replace(/^~/, homedir())]));
const DATOS = process.env.STUDIO_DATOS || join(BASE, 'videos');
const PUERTO = +(process.env.STUDIO_PUERTO || conf.puerto);
const MODELO = process.env.STUDIO_MODELO || conf.modelo;
const ESFUERZO = conf.esfuerzo || 'medium';
const ID = /^[a-z0-9][a-z0-9-]{1,48}$/;
fs.mkdirSync(DATOS, { recursive: true });

// ---------- flujo ----------
const flujo = lee(join(BASE, 'flujo.json'));
const PASOS = flujo.fases.flatMap(f => f.pasos.map(p => ({ ...p, fase: f.id })));
const paso = id => PASOS.find(p => p.id === id), pos = id => PASOS.findIndex(p => p.id === id);
for (const p of PASOS) if (p.vuelve && pos(p.vuelve) < 0) throw Error(`flujo.json: «${p.id}» vuelve a un paso que no existe: ${p.vuelve}`);

// ---------- estado de cada video: videos/<id>/estado.json ----------
const V = new Map();
const carpeta = v => join(DATOS, v.id), proyecto = v => join(R.videos_codigo, v.id);
const enC = (v, f) => join(carpeta(v), f), hay = f => fs.existsSync(f);
const guarda = v => { const f = enC(v, 'estado.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 1)); fs.renameSync(f + '.tmp', f); notifica(v); avisa(); };
const anota = (v, quien, texto) => { v.historia.push({ t: Date.now(), paso: v.paso, quien, texto: String(texto).slice(0, 4000) }); };
for (const d of fs.readdirSync(DATOS)) {
  const f = join(DATOS, d, 'estado.json'); if (!hay(f)) continue;
  try {
    const v = lee(f);
    if (['trabajando', 'cola'].includes(v.estado)) { v.estado = 'fallo'; v.error = 'El estudio se cerró a mitad de este paso. Dale a «Reintentar» para seguir.'; }
    V.set(v.id, v);
  } catch (e) { console.error('No pude leer', f, e.message); }
}

// ---------- notificaciones del Mac ----------
const APP = join(BASE, 'Avisos Celdexia.app'), BUZON = join(BASE, '.aviso.txt');
function mac(titulo, texto) { // una app propia, para que aparezca con su nombre en Ajustes > Notificaciones
  if (process.env.STUDIO_SILENCIO) return console.log('AVISO:', titulo, '|', texto);
  porAvisar.push(`${titulo.replace(/\n/g, ' ')}\n${texto.replace(/\n/g, ' ')}`); if (!avisando) avisaMac();
}
const porAvisar = []; let avisando = false;
function avisaMac() { // de uno en uno: todos usan el mismo archivo, y así tampoco se juntan los sonidos
  const t = porAvisar.shift(); if (!(avisando = t !== undefined)) return;
  fs.writeFileSync(BUZON, t); setTimeout(avisaMac, 2500);
  spawn('open', ['-n', '-g', APP], { stdio: 'ignore' }).on('error', e => console.error(e.message)).on('close', c => { if (c) console.error('No pude mostrar el aviso. Corre app/avisos.sh para armar «Avisos Celdexia.app».'); });
}
const marca = v => ({ clave: `${v.paso}|${v.estado}|${v.espera}`, fase: v.estado === 'terminado' ? null : paso(v.paso)?.fase });
const vistos = new Map([...V].map(([id, v]) => [id, marca(v)]));
function notifica(v) {
  const antes = vistos.get(v.id), m = marca(v); if (antes?.clave === m.clave) return; vistos.set(v.id, m);
  const lista = antes?.fase && antes.fase !== m.fase && flujo.fases.findIndex(f => f.id === antes.fase) < (m.fase ? flujo.fases.findIndex(f => f.id === m.fase) : flujo.fases.length)
    ? `Sección lista: ${flujo.fases.find(f => f.id === antes.fase).nombre}. ` : '';
  const p = paso(v.paso);
  const pide = v.estado === 'fallo' ? `Se detuvo en «${p.titulo}»` : v.estado === 'terminado' ? 'Video terminado. Pídele a Claude actualizar el banco en Figma' : v.estado !== 'te_toca' ? ''
    : v.espera === 'respuesta' ? 'Claude te hizo una pregunta' : v.espera === 'material' ? 'Falta material' : v.espera === 'revision' ? 'La revisión necesita que decidas' : `Te toca: ${p.titulo}`;
  if (lista || pide) mac(v.titulo, lista + pide);
}

// ---------- avisos en vivo a la página ----------
const oyentes = new Set(); let pend = null; const vivo = {}; // vivo: lo que está haciendo ahora cada video (no se guarda)
const foto = () => ({ videos: [...V.values()].sort((a, b) => b.creado - a.creado).map(v => ({ ...v, vivo: vivo[v.id] || null, archivos: archivos(v) })), limite });
const avisa = () => { pend ||= setTimeout(() => { pend = null; const s = `data: ${JSON.stringify(foto())}\n\n`; oyentes.forEach(r => r.write(s)); }, 120); };
let limite = null;
const archivos = v => { try { return Object.fromEntries(fs.readdirSync(carpeta(v), { withFileTypes: true }).filter(e => e.isFile() && !e.name.startsWith('estado')).map(e => [e.name, Math.round(fs.statSync(enC(v, e.name)).mtimeMs)])); } catch { return {}; } };

// ---------- procesos ----------
const hijos = new Map(); // id del video -> proceso en marcha
const ENV = { ...process.env, PATH: [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', process.env.PATH].join(':') };
for (const k of Object.keys(ENV)) if (/^(ANTHROPIC_|CLAUDE)/.test(k)) delete ENV[k]; // siempre la suscripción, nunca una clave de API
const mata = p => { try { process.kill(-p.pid, 'SIGTERM'); } catch { } };
const corre = (v, cmd, args, { cwd = R.videos_codigo, entrada, linea } = {}) => new Promise((ok, mal) => {
  const p = spawn(cmd, args, { cwd, env: ENV, detached: true, stdio: ['pipe', 'pipe', 'pipe'] }); hijos.set(v.id, p);
  const reloj = setTimeout(() => { p.vencio = true; mata(p); }, conf.minutos_max_por_paso * 60e3);
  let sal = '', err = '', resto = '';
  p.stdout.setEncoding('utf8').on('data', d => { sal = (sal + d).slice(-200000); if (linea) { resto += d; const L = resto.split('\n'); resto = L.pop(); L.forEach(linea); } });
  p.stderr.setEncoding('utf8').on('data', d => { err = (err + d).slice(-20000); });
  p.on('error', e => { clearTimeout(reloj); hijos.delete(v.id); mal(Error(`No pude abrir ${cmd}: ${e.message}`)); });
  p.on('close', c => {
    clearTimeout(reloj); if (hijos.get(v.id) === p) hijos.delete(v.id); if (linea && resto) linea(resto);
    if (p.detenido) return mal(Object.assign(Error('Detenido'), { detenido: true }));
    if (p.vencio) return mal(Error(`Pasó de ${conf.minutos_max_por_paso} minutos y lo detuve.`));
    ok({ c, sal: sal.trim(), err: err.trim() });
  });
  p.stdin.on('error', () => { }); p.stdin.end(entrada || '');
});
const py = async (v, ...a) => { const r = await corre(v, 'python3', a); if (r.c) throw Object.assign(Error((r.sal + '\n' + r.err).trim().slice(-3000) || 'Falló sin decir por qué'), { salida: r.sal }); return r.sal; };

// un trabajo de Claude y uno pesado del computador a la vez, para no pelear por el límite ni por el procesador
const filas = { claude: Promise.resolve(), pc: Promise.resolve() };
const turno = (tipo, f) => { const r = filas[tipo].then(f, f); filas[tipo] = r.catch(() => { }); return r; };

// ---------- pasos del computador (0 tokens) ----------
const dur = v => lee(join(proyecto(v), 'events.json')).dur;
const devuelve = txt => { throw Object.assign(Error(txt), { corregir: true }); }; // lo arregla el paso anterior de Claude
// si falla el computador y no el video, no se le manda a Claude: no lo puede arreglar y gasta tokens
const delVideo = (v, m) => { const fuera = /ENOENT[^']*'([^']+)'/.exec(m); if (/Traceback \(most recent|Cannot find (module|package)/.test(m) || (fuera && !fuera[1].startsWith(proyecto(v) + sep))) throw Error('Falló una herramienta del computador, no el video: ' + m.slice(-600)); devuelve(m); };
const ACC = {
  async tiempos(v) {
    if (!v.proyecto_creado) {
      if (hay(proyecto(v))) throw Error(`Ya existe la carpeta celdexia-video/${v.id} y no la creó el estudio. No la toco: crea el video con otro nombre.`);
      await py(v, 'tools/video.py', 'nuevo', v.id); v.proyecto_creado = true; guarda(v);
    }
    const s = await py(v, 'tools/video.py', 'voz', v.id, enC(v, 'voz.mp3'), enC(v, 'guion.txt'));
    fs.writeFileSync(enC(v, 'tiempos.txt'), s); return s.split('\n').slice(-6).join('\n');
  },
  async material(v) {
    const L = hay(enC(v, 'material.json')) ? lee(enC(v, 'material.json')) : [], listo = [], falta = [];
    const I = join(proyecto(v), 'img/material'); fs.mkdirSync(I, { recursive: true });
    for (const m of L) {
      const n = String(m.nombre || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40) || 'material';
      if (m.tipo === 'video') {
        try { await py(v, 'tools/clips.py', 'poner', v.id, n, String(m.id), '--desde', String(+m.desde || 0), '--dura', String(+m.dura || 3), '--caja', /^\d+x\d+$/.test(m.caja) ? m.caja : '900x640'); listo.push(`- toma «${n}» (canvas data-clip="${n}"), ${m.para || ''}`); }
        catch (e) { if (e.detenido) throw e; falta.push({ ...m, nombre: n, que: `La toma ${m.id} no se pudo poner: ${e.message.split('\n').pop()}` }); }
      } else if (m.tipo === 'archivo') {
        const o = resolve(R.videos_codigo, String(m.ruta || ''));
        if (o.startsWith(R.videos_codigo + sep) && hay(o) && fs.statSync(o).isFile()) { fs.copyFileSync(o, join(I, n + extname(o))); listo.push(`- img/material/${n}${extname(o)}, ${m.para || ''}`); }
        else falta.push({ ...m, nombre: n, que: m.que || `No existe ${m.ruta}` });
      } else falta.push({ ...m, nombre: n });
    }
    const M = enC(v, 'material'); if (hay(M)) for (const f of fs.readdirSync(M)) { fs.copyFileSync(join(M, f), join(I, f)); listo.push(`- img/material/${f}, subido por Andrés`); }
    fs.writeFileSync(enC(v, 'material.txt'), listo.join('\n') + (falta.length ? '\n\nNo hay, resuélvelo sin inventar pantallas:\n' + falta.map(f => `- ${f.nombre}: ${f.que || ''} (${f.para || ''})`).join('\n') : ''));
    v.falta = falta;
    if (falta.length && !v.falta_vista) { v.falta_vista = true; throw Object.assign(Error('material'), { espera: 'material' }); }
    return `${listo.length} listos${falta.length ? `, ${falta.length} sin conseguir` : ''}`;
  },
  async sonidos(v) {
    let s; try { s = await py(v, 'tools/video.py', 'revisar', v.id); } catch (e) { if (e.detenido) throw e; delVideo(v, e.message); }
    const L = [...new Set(lee(join(proyecto(v), 'events.json')).ev.map(e => e.k))];
    if (L.length > 5) devuelve(`Hay ${L.length} sonidos distintos y el máximo es 5: ${L.join(', ')}`);
    return L.length ? `${L.length} distintos: ${L.join(', ')}` : 'Sin efectos, solo voz y música';
  },
  async revisar(v) { try { return await py(v, 'tools/video.py', 'revisar', v.id); } catch (e) { if (e.detenido) throw e; delVideo(v, e.message); } },
  async render(v) { const s = Math.round(dur(v) * 3.9 / 60); if (vivo[v.id]) vivo[v.id].texto = `Tarda cerca de ${Math.max(1, s)} min`; avisa(); await py(v, 'tools/video.py', 'render', v.id); return 'Video sin sonido listo, al doble de tamaño'; },
  async final(v) {
    const n = (v.version || 0) + 1, f = `video-v${n}.mp4`, s = await py(v, 'tools/video.py', 'final', v.id, enC(v, f));
    v.version = n; v.video = f; return s.slice(s.lastIndexOf(f) + f.length).trim(); // solo la medición, sin la lista de revisión
  },
  // antes y después de un paso de Claude
  async guardaBorrador(v) { // una sola vez: lo que Andrés aprobó antes del acabado
    if (v.borrador) return; v.borrador = v.video; const D = enC(v, 'versiones/borrador'); fs.mkdirSync(D, { recursive: true });
    for (const f of ['index.html', 'escenas.js']) if (hay(join(proyecto(v), f))) fs.copyFileSync(join(proyecto(v), f), join(D, f));
  },
  async hojas(v) {
    const d = dur(v), t = Array.from({ length: Math.ceil(d / 2) }, (_, i) => String(i * 2)), F = [];
    for (let i = 0; i * 12 < t.length; i++) { const f = enC(v, `hoja-${i + 1}.jpg`); await py(v, 'tools/video.py', 'hoja', v.id, f, ...t.slice(i * 12, i * 12 + 12)); F.push(`- ${f} (segundos ${t[i * 12]} a ${t[Math.min(t.length, i * 12 + 12) - 1]})`); }
    v.hojas = F.join('\n');
  },
  async cuadros(v) {
    const t = [...new Set([].concat(lee(enC(v, 'cuadros.json')).tiempos ?? []).map(Number).filter(x => x >= 0))].slice(0, 3); if (t.length < 3) throw Error('cuadros.json debe traer tres segundos distintos en «tiempos»');
    const D = enC(v, 'cuadros'); fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D);
    const r = await corre(v, 'node', ['core/render/still.mjs', proyecto(v), ...t.map(String), '--size', '1080x1920', '--out', D], { cwd: R.render });
    if (r.c) throw Error(r.err.slice(-1500) || 'No pude sacar los cuadros');
    [1, 2, 3].forEach(i => fs.rmSync(enC(v, `cuadro-${i}.jpg`), { force: true })); // que no quede uno de la vuelta anterior
    t.forEach((x, i) => fs.renameSync(join(D, `t_${x}.jpg`), enC(v, `cuadro-${i + 1}.jpg`))); fs.rmdirSync(D);
  },
  async textoVoz(v) {
    const g = lee(enC(v, 'guion.json')); if (!Array.isArray(g.bloques) || !g.bloques.length) throw Error('El guion quedó sin bloques');
    const M = lee(enC(v, 'material.json')); if (!Array.isArray(M) || M.some(m => !m || typeof m !== 'object')) throw Error('material.json debe ser una lista de objetos: [{…}, {…}]');
    fs.writeFileSync(enC(v, 'voz.txt'), g.bloques.map(b => b.voz.trim()).join(' <break time="0.3s" />\n'));
    fs.writeFileSync(enC(v, 'guion.txt'), g.bloques.map(b => b.voz.trim()).join('\n'));
  },
  async entregar(v) {
    fs.mkdirSync(R.entregas, { recursive: true }); const T = v.titulo.replace(/[/\\:]/g, ' ').toLowerCase(), F = [];
    const L = [[v.video, 'video'], ['caption.txt', 'caption'], ['portada.png', 'portada']];
    const destino = (o, tipo, n) => join(R.entregas, `${tipo} - ${T}${n > 1 ? ` v${n}` : ''}${extname(o)}`);
    if (v.entregados?.length === 3) { // corrección de algo ya entregado: reemplaza sus propios archivos y guarda los anteriores
      const falta = L.find(([o]) => !o || !hay(enC(v, o))); if (falta) mal(`No se puede entregar: falta ${falta[1]}.`);
      const D = enC(v, `versiones/entrega-${Date.now()}`); fs.mkdirSync(D, { recursive: true });
      L.forEach(([o], i) => { const d = join(R.entregas, v.entregados[i]); if (hay(d)) fs.copyFileSync(d, join(D, v.entregados[i])); fs.copyFileSync(enC(v, o), d); });
      return anotaBanco(v.entregados[0].slice(8, -4), { gancho: ganchoDe(v), presentacion: presentacionDe(v) });
    }
    const falta = L.find(([o]) => !o || !hay(enC(v, o))); if (falta) mal(`No se puede entregar: falta ${falta[1]}.`);
    let n = 1; while (L.some(([o, tipo]) => hay(destino(o, tipo, n)))) n++; // mismo número para los tres, y nunca pisa nada
    for (const [o, tipo] of L) { fs.copyFileSync(enC(v, o), destino(o, tipo, n)); F.push(basename(destino(o, tipo, n))); }
    v.entregados = F;
    anotaBanco(F[0].slice(8, -4), { titulo: v.titulo, servicio: v.servicio, gancho: ganchoDe(v), presentacion: presentacionDe(v), idea: v.pedido.ideas || v.titulo, accion: v.pedido.accion, tomas: tomasDe(proyecto(v)) });
  },
};

// ---------- banco de lo producido: banco.json guarda lo que la carpeta de contenido no dice ----------
const BANCO = process.env.STUDIO_DATOS ? join(DATOS, 'banco.json') : join(BASE, 'banco.json');
const leeBanco = () => { try { return lee(BANCO); } catch { return {}; } };
const anotaBanco = (nombre, d) => fs.writeFileSync(BANCO, JSON.stringify({ ...leeBanco(), [nombre]: { ...leeBanco()[nombre], ...d } }, null, 1));
const ganchoDe = v => { try { return lee(enC(v, 'guion.json')).gancho || ''; } catch { return ''; } };
const tomasDe = dir => { try { const s = fs.readFileSync(join(dir, 'clips/clips.json'), 'utf8'); return [...new Set([...s.matchAll(/"(?:id|de|origen|clip)"\s*:\s*"?([a-z0-9-]+)"?/gi)].map(m => m[1]))]; } catch { return []; } };
const tomasUsadas = v => { try { return fs.readdirSync(R.videos_codigo).filter(d => d !== v.id).map(d => [d, tomasDe(join(R.videos_codigo, d))]).filter(([, t]) => t.length).map(([d, t]) => `- ${d}: ${t.join(', ')}`).join('\n') || '- ninguna'; } catch { return '- ninguna'; } };
const ganchosUsados = () => Object.values(leeBanco()).filter(x => x.gancho).map(x => `- ${x.gancho}${x.presentacion ? ` (presentación: ${x.presentacion})` : ''}`).join('\n') || '- ninguno';
const presentacionDe = v => { try { return lee(enC(v, 'guion.json')).presentacion || ''; } catch { return ''; } };
// lo que Andrés dijo de los últimos videos: la tabla que llena el paso «bitácora». Así cada experto empieza sabiendo más
const lecciones = () => { try { const s = fs.readFileSync(join(R.notas, 'celdexia-flujo-video-v2.md'), 'utf8').split('## Bitácora de Andrés')[1].split('\n## ')[0]; const F = s.split('\n').filter(l => l.startsWith('|')); return [...F.slice(0, 2), ...F.slice(2).slice(-12)].join('\n'); } catch { return ''; } };
const captionEjemplo = v => { // el último del mismo servicio que traiga viñetas: un saludo de fecha especial no sirve de modelo
  try { const B = leeBanco(); return fs.readdirSync(R.entregas).filter(f => /^caption - .*\.txt$/.test(f) && !v.entregados?.includes(f) && B[f.slice(10, -4)]?.servicio === v.servicio).map(f => join(R.entregas, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).map(f => fs.readFileSync(f, 'utf8').trim().slice(0, 1500)).find(t => t.includes('✅')) || 'no hay'; } catch { return 'no hay'; }
};

// ---------- pasos de Claude ----------
const REDES = ['tiktok', 'facebook', 'instagram'];
const ESQ = { type: 'object', properties: { resumen: { type: 'string' }, preguntas: { type: 'array', items: { type: 'string' } }, sugerencias: { type: 'array', items: { type: 'string' } } }, required: ['resumen', 'preguntas', 'sugerencias'] };
const ESQ_REV = { type: 'object', properties: { resumen: { type: 'string' }, aprobado: { type: 'boolean' }, cambios: { type: 'array', items: { type: 'string' } } }, required: ['resumen', 'aprobado', 'cambios'] };
const HACE = { Read: 'Lee', Write: 'Escribe', Edit: 'Edita', Glob: 'Busca archivos', Grep: 'Busca', WebFetch: 'Consulta' };
const ORDEN = [[/video\.py palabras/, 'Mira el segundo de cada palabra'], [/video\.py revisar/, 'Revisa errores del video'], [/video\.py hoja/, 'Saca cuadros para mirarlos'], [/clips\.py lista/, 'Busca en la biblioteca de videos'], [/clips\.py ver/, 'Mira una toma'], [/clips\.py poner/, 'Pone una toma en el video'], [/encuadrar/, 'Encuadra una pantalla'], [/foto\.mjs/, 'Genera la portada']];
const cuenta = (n, i = {}) => n === 'StructuredOutput' ? 'Termina el paso' : n === 'Bash' ? (ORDEN.find(([r]) => r.test(i.command))?.[1] || 'Revisa archivos') : `${HACE[n] || n} ${i.file_path ? basename(i.file_path) : (i.url || '').replace(/^https?:\/\//, '')}`.trim();
const lista = L => (L || []).map(x => '- ' + x).join('\n');

const pedidos = v => v.historia.filter(h => h.quien === 'tu' && h.texto !== 'Aprobado');
function encargo(v, p) {
  const s = conf.servicios[v.servicio], q = v.pedido;
  const pedido = [`Título: ${v.titulo}`, `Servicio: ${s.nombre}`, `Qué debe hacer quien lo vea: ${q.accion || 'sin decir'}`, `Oferta, precio o fecha: ${q.oferta || 'sin decir'}`, `Ideas o referencias: ${q.ideas || 'sin decir'}`].join('\n');
  const X = { pedido, id: v.id, carpeta: carpeta(v), proyecto: proyecto(v), skill: R.skill, notas: R.notas, vault: R.vault, web: s.web, color: s.color, foto: join(BASE, 'herramientas/foto.mjs'), hojas: v.hojas || '',
    fecha: new Date().toLocaleDateString('sv'), material: hay(enC(v, 'material.txt')) ? fs.readFileSync(enC(v, 'material.txt'), 'utf8') : 'nada',
    peticiones: pedidos(v).map(h => `- En «${paso(h.paso)?.titulo}»: ${h.texto}`).join('\n') || '- nada',
    captionEjemplo: p.id === 'cpt' ? captionEjemplo(v) : '',
    revisiones: v.historia.filter(h => h.paso === 'fot' && h.quien === 'claude').map(h => h.texto).join('\n') || '- es la primera',
    cambios: v.cambios ? `\nEs una corrección. Cambios pedidos:\n${v.cambios}\n` : '' };
  let t = fs.readFileSync(join(BASE, 'pasos', p.id + '.md'), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => X[k] ?? m);
  if (p.id === 'gan' || p.id === 'gui') t += `\n\nGanchos de videos ya hechos. No los repitas ni los parafrasees:\n${ganchosUsados()}\n\nSi existe ${join(R.notas, 'celdexia-rendimiento.md')}, léelo y aplica sus lecciones sobre qué funcionó en redes.`;
  if (p.id === 'gui' || p.id === 'est') t += `\n\nTomas de video ya usadas en otros videos. No las repitas salvo que no haya otra que sirva:\n${tomasUsadas(v)}`;
  if (['gui', 'est', 'ani', 'aca', 'cpt', 'por'].includes(p.id) && !v.cambios && lecciones()) t += `\n\nLo que Andrés dijo de los videos anteriores. Repite lo que funciona, evita lo que falla:\n${lecciones()}`;
  if (!p.revisa) t += '\n\nCorre cada comando solo y tal como está escrito: ya estás en la carpeta correcta, así que sin `cd`, sin tuberías y sin unir varios. Para ver archivos usa Read, Glob y Grep. Si te niegan un comando es por la forma; los del paso sí están permitidos.';
  if (p.escribe_proyecto) t += '\n\nOtro experto, o Andrés al volver a una versión, pudo cambiar el proyecto desde tu último turno: relee lo que vayas a editar.';
  if (['cpt', 'por'].includes(p.id) && !v.cambios && hay(enC(v, p.deja[0]))) t += `\n\nYa existe ${enC(v, p.deja[0])}, hecho antes de que cambiara el video. Consérvalo y cambia solo lo que el video nuevo haya dejado sin sentido.`;
  if (v.respuesta) t += `\n\nAndrés respondió a tus preguntas:\n${v.respuesta}\n\nCon esto termina el paso sin volver a preguntar: lo que quede abierto, decídelo tú y dilo en el resumen.`;
  return t;
}
// lo que un experto necesita saber al entrar: lo ya hecho, sin arrastrar la conversación de los demás
function traspaso(v, p) {
  const antes = PASOS.filter(x => x.quien === 'claude' && x.id !== p.id && v.pasos[x.id]?.resumen).map(x => `- ${x.titulo}: ${v.pasos[x.id].resumen}`).join('\n');
  const hay_ = ['datos.md', 'guion.json', 'material.txt', 'tiempos.txt', 'cuadros.json'].filter(f => hay(enC(v, f))).map(f => enC(v, f)).join(', ');
  return `Entras a un video que ya está en marcha («${v.titulo}»). Lee solo lo que tu paso necesite.\nLo hecho hasta ahora:\n${antes || '- nada todavía'}\nArchivos del video: ${hay_ || 'ninguno todavía'}\nGuía de estilo: ${join(R.skill, 'references/estilo.md')}\nLo que Andrés ha pedido: ${pedidos(v).map(h => h.texto).join(' | ') || 'nada'}\n\n`;
}
function permisos(v, p) {
  const A = [`Edit(/${carpeta(v)}/**)`], b = c => A.push(`Bash(python3 tools/${c})`);
  if (p.revisa) return { tools: 'Read,Glob,Grep', A: [] };
  b('clips.py lista'); b('clips.py lista *'); b('clips.py ver *');
  if (p.escribe_proyecto) {
    A.push(`Edit(/${proyecto(v)}/**)`); ['palabras', 'revisar', 'hoja'].forEach(c => { b(`video.py ${c} ${v.id}`); b(`video.py ${c} ${v.id} *`); });
    b(`clips.py poner ${v.id} *`); b('encuadrar.py *'); A.push(`Bash(node ${join(BASE, 'herramientas/foto.mjs')} ${v.id})`);
  }
  if (p.escribe_vault) A.push(`Edit(/${R.notas}/celdexia-${v.id}.md)`, `Edit(/${R.notas}/celdexia-flujo-video-v2.md)`, `Edit(/${R.notas}/celdexia-publicaciones.md)`, `Edit(/${R.vault}/wiki/log.md)`);
  for (const w of new Set([...Object.values(conf.servicios).map(s => s.web).filter(Boolean), 'celdexia.co'])) A.push(`WebFetch(domain:${w})`);
  return { tools: 'Read,Glob,Grep,Edit,Write,Bash,WebFetch', A };
}
async function claude(v, p) {
  const rev = !!p.revisa, { tools, A } = permisos(v, p), previa = rev ? null : v.sesiones?.[p.agente], nueva = !previa, sesion = previa || randomUUID(); // cada experto tiene su conversación
  const args = ['-p', '--safe-mode', '--strict-mcp-config', '--setting-sources', 'project', '--permission-mode', 'dontAsk', '--model', process.env.STUDIO_MODELO || p.modelo || MODELO, '--effort', p.esfuerzo || ESFUERZO,
    nueva ? '--session-id' : '--resume', sesion, '--tools', tools, '--append-system-prompt', ['comun', p.agente].map(n => fs.readFileSync(join(BASE, 'agentes', n + '.md'), 'utf8')).join('\n'),
    '--output-format', 'stream-json', '--verbose', '--json-schema', JSON.stringify(rev ? ESQ_REV : ESQ), '--add-dir', carpeta(v), R.skill, R.notas];
  if (A.length) args.push('--allowedTools', ...A);
  let fin = null;
  const r = await corre(v, 'claude', args, { entrada: (nueva && !rev ? traspaso(v, p) : '') + encargo(v, p), linea(l) {
    let d; try { d = JSON.parse(l); } catch { return; }
    if (d.type === 'system' && d.subtype === 'init') { if (!rev) v.sesiones = { ...v.sesiones, [p.agente]: sesion }; if (d.apiKeySource && d.apiKeySource !== 'none') { v.error = 'api'; mata(hijos.get(v.id)); } }
    if (d.type === 'rate_limit_event') { const i = d.rate_limit_info || {}; limite = { estado: i.status, vuelve: (i.resetsAt || 0) * 1000 }; }
    if (d.type === 'assistant') for (const c of d.message.content) if (c.type === 'tool_use') { const k = vivo[v.id]; if (k) { k.texto = cuenta(c.name, c.input); k.hecho = [...(k.hecho || []), k.texto].slice(-40); avisa(); } }
    if (d.type === 'result') fin = d;
  } });
  if (v.error === 'api') { v.error = null; throw Error('Claude Code iba a usar una clave de API en vez de tu suscripción. Lo detuve.'); }
  if (!fin || fin.is_error || !fin.structured_output) {
    if (previa && /no conversation found/i.test(r.err + r.sal)) { delete v.sesiones[p.agente]; return claude(v, p); } // conversación vencida: empieza otra
    const m = String(fin?.result || r.err || r.sal.slice(-400) || 'Claude Code cerró sin responder');
    throw Error(/limit/i.test(m) && limite?.vuelve ? `Se acabó el uso de tu plan. Vuelve ${new Date(limite.vuelve).toLocaleString('es-CO', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.` : m.slice(0, 1200));
  }
  const u = fin.usage || {}, o = fin.structured_output;
  o.tokens = { nuevos: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0), releidos: u.cache_read_input_tokens || 0, escritos: u.output_tokens || 0 };
  o.negados = (fin.permission_denials || []).map(x => `${x.tool_name} ${x.tool_input?.command || x.tool_input?.file_path || x.tool_input?.url || ''}`.slice(0, 200)); return o;
}
const respalda = (v, p) => { // una copia antes de corregir, para poder volver
  const n = (v.vueltas[p.id] = (v.vueltas[p.id] || 0) + 1), D = enC(v, `versiones/${p.id}-${n}`); fs.mkdirSync(D, { recursive: true });
  for (const f of [...(p.deja || []).map(x => enC(v, x)), ...(p.escribe_proyecto ? ['index.html', 'escenas.js'].map(x => join(proyecto(v), x)) : [])]) if (hay(f)) fs.copyFileSync(f, join(D, basename(f)));
};

// ---------- motor ----------
function llega(v, id) { // deja el video en un paso y, si no es tuyo, lo pone a andar
  v.paso = id; v.error = v.espera = v.preguntas = null; const p = paso(id), e = v.pasos[id] = { ...(v.pasos[id] || {}), inicio: Date.now(), fin: null };
  if (p.quien === 'tu') { v.estado = 'te_toca'; e.estado = 'te_toca'; return guarda(v); }
  if (p.quien === 'opcional') { e.estado = 'omitido'; return siguiente(v); }
  v.estado = 'cola'; e.estado = 'cola'; guarda(v); turno(p.quien, () => trabaja(v, p)).catch(x => console.error(x));
}
function siguiente(v) { const n = PASOS[pos(v.paso) + 1]; if (n) return llega(v, n.id); v.estado = 'terminado'; v.terminado = Date.now(); guarda(v); }
function vuelve(v, a, texto, quien, extra = '') { // regresa a un paso con una lista de cambios
  anota(v, quien, texto); v.cambios = texto + extra; v.respuesta = null;
  for (let i = pos(a); i <= pos(v.paso); i++) if (v.pasos[PASOS[i].id]) v.pasos[PASOS[i].id].estado = 'pendiente';
  llega(v, a);
}
async function trabaja(v, p) {
  if (V.get(v.id) !== v || v.paso !== p.id || v.estado !== 'cola') return; // lo detuvieron mientras hacía fila
  const e = v.pasos[p.id]; v.estado = e.estado = 'trabajando'; e.inicio = Date.now(); vivo[v.id] = { desde: Date.now(), texto: '', hecho: [] }; guarda(v);
  try {
    let o;
    if (p.quien === 'claude') {
      if (v.cambios && !p.revisa) respalda(v, p);
      if (p.antes) await ACC[p.antes](v);
      o = await claude(v, p); const T = e.tokens || { nuevos: 0, releidos: 0, escritos: 0 }; for (const k in T) T[k] += o.tokens[k]; e.tokens = T;
      e.resumen = o.resumen; e.sugerencias = (o.sugerencias || []).slice(0, 3); anota(v, 'dijo', o.resumen); if (o.negados.length) anota(v, 'estudio', 'Permisos negados: ' + o.negados.join('; '));
      if (o.preguntas?.length) { delete vivo[v.id]; v.estado = e.estado = 'te_toca'; v.espera = 'respuesta'; v.preguntas = o.preguntas; v.respuesta = null; anota(v, 'claude', 'Pregunta: ' + o.preguntas.join(' ')); return guarda(v); }
      for (const f of p.deja || []) if (!hay(enC(v, f))) throw Error(`El paso terminó, pero falta ${f}. Reinténtalo.`);
      if (p.despues) try { await ACC[p.despues](v); } catch (x) { // al reintentar, el agente sabe qué quedó mal
        const m = `\nEl programa no pudo usar lo que dejaste: ${x.message}`; if (!x.detenido && !v.cambios?.includes(m)) v.cambios = (v.cambios || 'Corrige solo esto.') + m; throw x;
      }
      if (p.revisa && !o.aprobado && o.cambios?.length) throw Object.assign(Error(lista(o.cambios)), { corregir: true });
    } else e.resumen = await ACC[p.accion](v);
    delete vivo[v.id]; if (v.paso !== p.id || v.estado !== 'trabajando') return;
    e.estado = 'listo'; e.fin = Date.now(); if (p.quien === 'claude') { v.respuesta = null; if (p.id !== 'cpt') v.cambios = null; }
    if (p.vuelve) v.auto = { ...v.auto, [p.id]: 0 };
    if (v.solo === p.id) { v.solo = v.cambios = null; return llega(v, 'ap'); } // se pidió cambiar solo esta pieza
    siguiente(v);
  } catch (x) {
    delete vivo[v.id]; if (V.get(v.id) !== v) return;
    if (x.detenido) { v.estado = e.estado = 'pausado'; return guarda(v); }
    if (x.espera) { v.estado = e.estado = 'te_toca'; v.espera = x.espera; return guarda(v); }
    if (x.corregir && p.vuelve) {
      const n = v.auto?.[p.id] || 0;
      if (n < conf.vueltas_automaticas) { v.auto = { ...v.auto, [p.id]: n + 1 }; e.resumen = 'Encontró errores y los devolvió a corregir'; return vuelve(v, p.vuelve, x.message, p.quien === 'pc' ? 'pc' : 'claude'); }
      v.estado = e.estado = 'te_toca'; v.espera = 'revision'; v.error = x.message; return guarda(v);
    }
    v.estado = e.estado = 'fallo'; v.error = x.message; anota(v, 'estudio', 'Falló: ' + x.message); guarda(v);
  }
}

// ---------- lo que haces tú ----------
const mal = (m, c = 400) => { throw Object.assign(Error(m), { codigo: c }); };
const HAZ = {
  async aprobar(v, { salta, borrador } = {}) {
    const p = paso(v.paso); if (v.estado !== 'te_toca') mal('Este video no está esperando tu respuesta');
    if (v.espera === 'respuesta') mal('Primero responde las preguntas');
    if (p.tipo === 'voz' && !hay(enC(v, 'voz.mp3'))) mal('Falta subir el MP3 de la voz');
    if (p.al_aprobar) { // un solo clic entrega una vez, y si la entrega falla el video no avanza
      if (v.entregando) mal('Ya se está preparando la entrega'); Object.defineProperty(v, 'entregando', { value: true, configurable: true });
      try { await ACC[p.al_aprobar](v); } finally { delete v.entregando; }
    }
    if (salta && p.salta) { // sin acabado: esos pasos quedan omitidos
      anota(v, 'tu', p.salta.boton); v.auto = {}; v.cambios = null; Object.assign(v.pasos[v.paso], { estado: 'listo', fin: Date.now() });
      for (let i = pos(v.paso) + 1; i < pos(p.salta.a); i++) v.pasos[PASOS[i].id] = { estado: 'omitido' };
      return llega(v, p.salta.a);
    }
    if (borrador && p.alterna && v.borrador) {
      v.video = v.borrador; anota(v, 'tu', p.alterna);
      const A = enC(v, 'versiones/acabado'); fs.mkdirSync(A, { recursive: true }); // por si luego quiere algo del acabado
      for (const f of ['index.html', 'escenas.js']) if (hay(join(proyecto(v), f))) fs.copyFileSync(join(proyecto(v), f), join(A, f));
      for (const f of ['index.html', 'escenas.js']) { const o = enC(v, 'versiones/borrador/' + f); if (hay(o)) fs.copyFileSync(o, join(proyecto(v), f)); }
    }
    if (v.espera === 'material') return llega(v, v.paso); // vuelve a mirar qué hay y sigue
    if (p.tipo === 'aprobar') anota(v, 'tu', 'Aprobado'); if (p.vuelve) { v.auto = {}; v.cambios = null; }
    Object.assign(v.pasos[v.paso], { estado: 'listo', fin: Date.now() }); siguiente(v);
  },
  cambios(v, { texto }) {
    const p = paso(v.paso); if (!['te_toca', 'fallo'].includes(v.estado) || !p.vuelve) mal('En este paso no se piden cambios');
    if (!texto?.trim()) mal('Escribe qué hay que cambiar'); v.auto = {}; v.solo = null;
    vuelve(v, p.vuelve, texto.trim(), 'tu', v.estado === 'fallo' && v.error ? `\n\nEl paso «${p.titulo}» se detuvo con esto:\n${v.error.slice(-1500)}` : '');
  },
  otravoz(v) { // el MP3 estaba dañado o era de otro video: vuelve a pedirlo
    if (!(v.paso === 'tie' && v.estado === 'fallo') && !(v.paso === 'ae' && v.estado === 'te_toca' && !v.espera)) mal('Ahora no se puede cambiar la voz');
    vuelve(v, 'voz', 'Cambiar la voz', 'tu'); if (!hay(enC(v, 'cuadros.json'))) v.cambios = null; else v.cambios = 'Andrés cambió la voz. Revisa que los cuadros y sus tiempos sigan cuadrando con ella y corrige solo lo que se haya corrido.';
    fs.rmSync(enC(v, 'voz-anterior.mp3'), { force: true }); if (hay(enC(v, 'voz.mp3'))) fs.renameSync(enC(v, 'voz.mp3'), enC(v, 'voz-anterior.mp3')); guarda(v);
  },
  borrar(v) { // nada se destruye: todo va a la papelera del estudio
    if (['trabajando', 'cola'].includes(v.estado) || v.entregando) mal('Está trabajando: deténlo antes de borrarlo');
    const P = join(dirname(DATOS), 'papelera', `${v.id}-${Date.now()}`);
    if (v.entregados) aPapelera(P, v.entregados[0].slice(8, -4), v.entregados);
    if (v.proyecto_creado && hay(proyecto(v))) mueve(proyecto(v), join(P, 'proyecto'));
    mueve(carpeta(v), join(P, 'estudio')); V.delete(v.id); vistos.delete(v.id); avisa();
  },
  editar(v, { que, texto }) { // video, caption o portada, también después de entregado
    const id = { video: paso('av').vuelve, caption: 'cpt', portada: 'por' }[que];
    if (!id || !(v.estado === 'terminado' || (v.estado === 'te_toca' && ['ap', 'pub'].includes(v.paso) && !v.espera))) mal('Ahora no se puede editar eso');
    if (!texto?.trim()) mal('Escribe qué hay que cambiar');
    delete v.terminado; v.respuesta = null; v.auto = {};
    if (que === 'video') { v.solo = null; delete v.borrador; return vuelve(v, id, texto.trim(), 'tu'); } // sigue el flujo completo desde ahí
    anota(v, 'tu', texto.trim()); v.solo = id;
    v.cambios = `Solo cambia ${que === 'caption' ? 'el caption' : 'la portada'}: ${texto.trim()}`;
    for (const x of [id, 'ap', 'bit', 'pub']) if (v.pasos[x]) v.pasos[x].estado = 'pendiente';
    llega(v, id);
  },
  responder(v, { texto }) { if (v.espera !== 'respuesta') mal('No hay preguntas pendientes'); if (!texto?.trim()) mal('Escribe tu respuesta'); anota(v, 'tu', texto.trim()); v.respuesta = v.preguntas.map(q => 'Pregunta: ' + q).join('\n') + '\n\n' + texto.trim(); llega(v, v.paso); },
  reintentar(v) { if (!['fallo', 'pausado'].includes(v.estado)) mal('No hay nada que reintentar'); llega(v, v.paso); },
  detener(v) { if (v.estado === 'cola') { v.estado = v.pasos[v.paso].estado = 'pausado'; return guarda(v); } const h = hijos.get(v.id); if (!h) mal('No hay nada en marcha'); h.detenido = true; mata(h); setTimeout(() => { try { process.kill(-h.pid, 'SIGKILL'); } catch { } }, 4000).unref(); },
  publicar(v, { enlace }) { if (paso(v.paso).tipo !== 'publicar' || v.estado !== 'te_toca') mal('Todavía no toca publicar'); v.enlace = /^https:\/\//.test(enlace || '') ? enlace : ''; v.pasos[v.paso] = { ...v.pasos[v.paso], estado: 'listo', fin: Date.now() }; siguiente(v); },
  redes(v, { red, on }) {
    if (!(v.estado === 'terminado' || paso(v.paso).tipo === 'publicar')) mal('Las redes se marcan cuando el video está listo');
    if (!REDES.includes(red)) mal('Red desconocida');
    v.redes = { ...v.redes }; if (on) v.redes[red] = Date.now(); else delete v.redes[red];
    if (v.entregados) anotaBanco(v.entregados[0].slice(8, -4), { redes: v.redes });
    guarda(v);
  },
  carpeta(v, { cual }) { const d = { estudio: carpeta(v), entregas: R.entregas, proyecto: proyecto(v) }[cual]; if (!d || !hay(d)) mal('Esa carpeta todavía no existe'); spawn('open', [d], { stdio: 'ignore', detached: true }).unref(); },
};
function crea({ titulo, servicio, accion, oferta, ideas }) {
  titulo = String(titulo || '').trim().slice(0, 90); if (!titulo) mal('Ponle un nombre al video'); if (!conf.servicios[servicio]) mal('Elige el servicio');
  let b = titulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, ''); if (!ID.test(b)) b = 'video-' + (b || 'nuevo');
  let id = b, n = 2; while (V.has(id) || hay(join(R.videos_codigo, id)) || hay(join(DATOS, id))) id = `${b}-${n++}`;
  const c = x => String(x || '').trim().slice(0, 3000), v = { id, titulo, servicio, pedido: { accion: c(accion), oferta: c(oferta), ideas: c(ideas) }, creado: Date.now(), paso: 'ped', estado: 'cola', pasos: { ped: { estado: 'listo', fin: Date.now() } }, vueltas: {}, auto: {}, historia: [], version: 0 };
  fs.mkdirSync(carpeta(v)); V.set(id, v); siguiente(v); return v;
}

// ---------- servidor ----------
const TIPO = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const json = (r, d, c = 200) => { r.writeHead(c, { 'content-type': TIPO['.json'], 'cache-control': 'no-store' }); r.end(JSON.stringify(d)); };
function sirve(q, r, raiz, rel) {
  const f = resolve(raiz, '.' + sep + rel), t = TIPO[extname(f).toLowerCase()];
  if (!f.startsWith(raiz + sep) || !t || !hay(f) || !fs.statSync(f).isFile()) return json(r, { error: 'No existe' }, 404);
  const n = fs.statSync(f).size, h = { 'content-type': t, 'accept-ranges': 'bytes', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }, m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '');
  let a = 0, z = n - 1, c = 200;
  if (m && (m[1] || m[2])) { a = m[1] ? +m[1] : Math.max(0, n - +m[2]); z = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; if (a > z) { r.writeHead(416, { 'content-range': `bytes */${n}` }); return r.end(); } h['content-range'] = `bytes ${a}-${z}/${n}`; c = 206; }
  r.writeHead(c, { ...h, 'content-length': n ? z - a + 1 : 0 }); if (!n || q.method === 'HEAD') return r.end();
  const s = fs.createReadStream(f, { start: a, end: z }); s.on('error', () => r.destroy()); r.on('close', () => s.destroy()); s.pipe(r);
}
const cuerpo = q => new Promise((ok, no) => { let s = ''; q.setEncoding('utf8').on('data', d => { s += d; if (s.length > 2e5) { no(Object.assign(Error('Demasiado texto'), { codigo: 413 })); q.destroy(); } }).on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { no(Object.assign(Error('Datos mal formados'), { codigo: 400 })); } }).on('error', no); });
const recibe = (q, dest, max) => new Promise((ok, no) => { // se guarda aparte y solo reemplaza si llegó completo
  const t = dest + '.parte', w = fs.createWriteStream(t); let n = 0; const fin = e => { w.destroy(); fs.rmSync(t, { force: true }); no(e); };
  q.on('data', d => { n += d.length; if (n > max) { q.unpipe(w); fin(Object.assign(Error('El archivo es demasiado grande'), { codigo: 413 })); q.resume(); } }).on('aborted', () => fin(Error('Se cortó la subida'))); w.on('error', fin);
  w.on('finish', () => { if (!n) return fin(Object.assign(Error('El archivo está vacío'), { codigo: 400 })); fs.renameSync(t, dest); ok(n); }); q.pipe(w);
});
const banco = () => { const B = leeBanco(); return listos().map(l => ({ ...l, ...(B[l.nombre] || {}), nombre: l.nombre, id: delBanco(l.video)?.id })); };
const delBanco = video => [...V.values()].find(v => v.entregados?.[0] === video);
const mueve = (de, a) => { fs.mkdirSync(dirname(a), { recursive: true }); try { fs.renameSync(de, a); } catch (x) { if (x.code !== 'EXDEV') throw x; fs.cpSync(de, a, { recursive: true }); fs.rmSync(de, { recursive: true }); } };
function aPapelera(P, nombre, archivos) { // los entregados y su ficha del banco
  for (const f of archivos) if (f && hay(join(R.entregas, f))) mueve(join(R.entregas, f), join(P, 'entregados', f));
  const B = leeBanco(); if (B[nombre]) { fs.mkdirSync(P, { recursive: true }); fs.writeFileSync(join(P, 'ficha.json'), JSON.stringify({ [nombre]: B[nombre] }, null, 1)); delete B[nombre]; fs.writeFileSync(BANCO, JSON.stringify(B, null, 1)); }
}
const listos = () => { try { const L = fs.readdirSync(R.entregas); return L.filter(f => /^video - .*\.mp4$/.test(f)).map(f => { const n = f.slice(8, -4), de = (t, x) => L.find(y => y === `${t} - ${n}${x}`) || null; return { nombre: n, video: f, portada: de('portada', '.png'), caption: de('caption', '.txt'), fecha: fs.statSync(join(R.entregas, f)).mtimeMs }; }).sort((a, b) => b.fecha - a.fecha); } catch { return []; } };
const casa = new Set([`127.0.0.1:${PUERTO}`, `localhost:${PUERTO}`]);

const srv = createServer(async (q, r) => {
  try {
    if (!casa.has(q.headers.host)) return json(r, { error: 'Solo desde este computador' }, 403);
    if (q.method !== 'GET' && q.method !== 'HEAD' && (q.headers['x-estudio'] !== '1' || (q.headers.origin && !casa.has(q.headers.origin.replace(/^http:\/\//, ''))))) return json(r, { error: 'Pedido no permitido' }, 403);
    const u = new URL(q.url, 'http://x'), P = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (P[0] === 'api') {
      if (P[1] === 'inicio') return json(r, { nombre: conf.nombre, flujo, servicios: conf.servicios, voz: conf.voz, modelo: MODELO, esfuerzo: ESFUERZO, banco: banco(), vueltas: conf.vueltas_automaticas, listos: listos(), ...foto() });
      if (P[1] === 'vivo') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write(`data: ${JSON.stringify(foto())}\n\n`); oyentes.add(r); const k = setInterval(() => r.write(': sigo\n\n'), 25000); q.on('close', () => { clearInterval(k); oyentes.delete(r); }); return; }
      if (P[1] === 'banco' && q.method === 'POST') { // historial de redes de lo que ya está en la carpeta de contenido
        const { nombre, red, on, borrar } = await cuerpo(q); const l = listos().find(l => l.nombre === nombre); if (!l) mal('No existe');
        if (borrar) { const d = delBanco(l.video); if (d) HAZ.borrar(d); else aPapelera(join(dirname(DATOS), 'papelera', `${nombre.replace(/[^\p{L}\p{N}]+/gu, '-')}-${Date.now()}`), nombre, [l.video, l.portada, l.caption]); return json(r, { ok: true }); }
        if (!REDES.includes(red)) mal('No existe');
        const redes = { ...leeBanco()[nombre]?.redes }; if (on) redes[red] = Date.now(); else delete redes[red]; anotaBanco(nombre, { redes });
        const d = delBanco(l.video); if (d) { d.redes = redes; guarda(d); }
        return json(r, { ok: true });
      }
      if (P[1] === 'videos' && q.method === 'POST' && !P[2]) return json(r, { id: crea(await cuerpo(q)).id });
      const v = P[1] === 'videos' && V.get(P[2]); if (!v) mal('No existe ese video', 404);
      if (q.method === 'PUT' && P[3] === 'voz') { if (paso(v.paso).tipo !== 'voz') mal('Ahora no toca subir la voz'); const n = await recibe(q, enC(v, 'voz.mp3'), 60e6); guarda(v); return json(r, { bytes: n }); }
      if (q.method === 'PUT' && P[3] === 'material') {
        if (v.espera !== 'material') mal('Ahora no toca subir material'); const n = basename(P[4] || '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-'); if (!/^[a-z0-9-][a-z0-9.-]*\.(png|jpe?g|webp)$/.test(n)) mal('Solo imágenes PNG, JPG o WEBP');
        fs.mkdirSync(enC(v, 'material'), { recursive: true }); await recibe(q, enC(v, 'material/' + n), 60e6); v.subidos = [...new Set([...(v.subidos || []), n])]; guarda(v); return json(r, { nombre: n });
      }
      if (q.method === 'POST' && Object.hasOwn(HAZ, P[3])) { const d = await cuerpo(q); await HAZ[P[3]](v, d); return json(r, { ok: true }); }
      mal('No existe', 404);
    }
    if (q.method !== 'GET' && q.method !== 'HEAD') mal('No existe', 404);
    if (P[0] === 'archivo' && V.has(P[1])) return sirve(q, r, join(DATOS, P[1]), P.slice(2).join('/'));
    if (P[0] === 'entrega') return sirve(q, r, R.entregas, P.slice(1).join('/'));
    return sirve(q, r, join(BASE, 'publico'), P.join('/') || 'index.html');
  } catch (e) { if (!e.codigo) console.error(e); if (!r.headersSent) json(r, { error: e.codigo ? e.message : 'Algo falló en el estudio: ' + e.message }, e.codigo || 500); else r.end(); }
});
const URLX = `http://localhost:${PUERTO}`, abre = () => process.argv.includes('--abrir') && spawn('open', [URLX], { stdio: 'ignore' });
srv.on('error', e => { if (e.code === 'EADDRINUSE') { console.log(`El estudio ya está abierto en ${URLX}`); abre(); setTimeout(() => process.exit(0), 500); } else throw e; });
srv.listen(PUERTO, '127.0.0.1', () => { console.log(`${conf.nombre} abierto en ${URLX}`); abre(); });
const cierra = () => { hijos.forEach(mata); process.exit(0); };
process.on('SIGINT', cierra); process.on('SIGTERM', cierra); // Cualquier falla queda escrita en estudio.log en vez de apagar el estudio sin explicación.
process.on('uncaughtException', e => console.error(new Date().toISOString(), e)); process.on('unhandledRejection', e => console.error(new Date().toISOString(), e));
