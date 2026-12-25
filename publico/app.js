const $ = (s, r = document) => r.querySelector(s), app = $('#app'), dlg = $('#dlg');
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let K, E = { videos: [] }, viendo = null, pintado = '', borrador = {};
const QUIEN = { tu: 'Tú', claude: 'Claude', pc: 'El Mac', opcional: 'Opcional' };
// un solo código de color, como los botones de macOS: rojo requiere de ti, amarillo se ejecuta, verde sección lista
const SENAL = { listo: ['✓', 'Listo'], lista: ['✓', 'Lista para continuar'], toca: ['!', 'Requiere de ti'], anda: ['', 'Ejecutando'], mal: ['×', 'Con error'], pausa: ['‖', 'En pausa'], falta: ['', 'Pendiente'] };
const LUZ = { toca: 'r', mal: 'r', pausa: 'r', anda: 'y', lista: 'g', listo: 'g' };
const enMarcha = v => { if (['trabajando', 'cola'].includes(v.estado)) return 'anda'; if (v.estado === 'fallo') return 'mal'; if (v.estado === 'pausado') return 'pausa'; if (v.estado === 'terminado') return 'listo';
  const p = paso(v.paso); return !v.espera && (p.tipo === 'aprobar' || p.tipo === 'publicar' || (p.tipo === 'voz' && v.archivos['voz.mp3'])) ? 'lista' : 'toca'; };
const agente = p => K.flujo.agentes[p.agente]?.nombre || 'Claude';
const quien = p => p.quien === 'claude' ? agente(p) : QUIEN[p.quien];
const faseEstado = (v, f) => v.estado === 'terminado' ? 'listo' : paso(v.paso).fase.id === f.id ? enMarcha(v) : f.pasos.every(p => ['listo', 'omitido'].includes(v.pasos[p.id]?.estado)) && f.pasos.some(p => v.pasos[p.id].estado === 'listo') ? 'listo' : 'falta';
const punto = s => `<i class="punto ${s}" aria-hidden="true">${SENAL[s][0]}</i>`;
const abiertas = {};
const vista = () => location.hash === '#/banco' ? 'banco' : 'inicio';
const ruta = () => { const m = /^#\/video\/([a-z0-9-]+)/.exec(location.hash); return m && m[1]; };
const pasos = () => K.flujo.fases.flatMap(f => f.pasos.map(p => ({ ...p, fase: f })));
const paso = id => pasos().find(p => p.id === id);
const arch = (v, f) => v.archivos[f] ? `/archivo/${v.id}/${f}?${v.archivos[f]}` : null;
const nota = t => { const n = $('#nota'); n.textContent = t; n.classList.add('on'); clearTimeout(nota.k); nota.k = setTimeout(() => n.classList.remove('on'), 3800); };
const APAGADO = 'El estudio está apagado. Abre «Abrir Celdexia Studio» y vuelve a intentar.';
const pide = async (m, u, b, crudo) => { const r = await fetch(u, { method: m, headers: { 'x-estudio': '1', ...(crudo ? {} : { 'content-type': 'application/json' }) }, body: crudo ? b : JSON.stringify(b || {}) }).catch(() => { throw Error(APAGADO); }), d = await r.json().catch(() => ({})); if (!r.ok) throw Error(d.error || 'No se pudo'); return d; };
const haz = async (v, que, b) => { try { await pide('POST', `/api/videos/${v.id}/${que}`, b); return true; } catch (e) { nota(e.message); return false; } };
const luzDe = v => { const s = enMarcha(v); return [s, s === 'anda' ? (v.estado === 'cola' ? 'En fila' : paso(v.paso).quien === 'claude' ? `${agente(paso(v.paso))} trabaja` : 'El Mac trabaja') : s === 'mal' ? 'Se detuvo' : SENAL[s][1]]; };
const luz = ([c, t]) => `<span class="luz ${c}">${punto(c)}${t}</span>`;
const cartel = (v, extra = '') => { const s = K.servicios[v.servicio], i = arch(v, 'portada.png') || arch(v, 'cuadro-1.jpg'); return `<button class="cartel" style="--c:${s.color}" data-ir="${v.id}" aria-label="Abrir ${h(v.titulo)}" ${extra}>${i ? `<img src="${i}" alt="">` : `<span class="tx">${h(v.titulo)}</span>`}</button>`; };

// ---------- inicio: el edificio ----------
function inicio() {
  const act = E.videos.filter(v => v.estado !== 'terminado'), toca = act.filter(v => ['te_toca', 'fallo', 'pausado'].includes(v.estado));
  const corriendo = act.filter(v => ['trabajando', 'cola'].includes(v.estado));
  const peso = v => ({ fallo: 0, te_toca: 1, trabajando: 2, cola: 3, pausado: 4 })[v.estado];
  return `<div class="pag">${cabeza('inicio')}
  <main><div class="edificio">${K.flujo.fases.map(f => { const L = act.filter(v => paso(v.paso).fase.id === f.id).sort((a, b) => peso(a) - peso(b));
    return `<div class="sala ${L.length ? luzDe(L[0])[0] : ''}" ${L.length ? `data-ir="${L[0].id}"` : ''}>${sala(f.id, 'xMidYMax meet')}<div class="cab"><span class="nom">${h(f.nombre)}</span>${L.length ? luz(luzDe(L[0])) : '<span class="luz falta">Libre</span>'}</div>
    <div class="marcos">${L.slice(0, 2).map(v => `<div class="marco">${cartel(v)}</div>`).join('')}${L.length > 2 ? `<span class="mas">y ${L.length - 2} más</span>` : ''}</div></div>`; }).join('')}</div><div class="suelo"></div>
  <div class="leyenda">${[['toca', 'Requiere de ti'], ['anda', 'Ejecutando'], ['lista', 'Sección lista']].map(([s, t]) => `<span>${punto(s)}${t}</span>`).join('')}</div>
  ${corriendo.length ? `<section class="bloque"><div class="tit"><h2>En ejecución</h2><span class="cont">${corriendo.length}</span></div>${corriendo.map(v => `<div class="fila">${cartel(v, 'tabindex="-1"')}<div><b>${h(v.titulo)}</b><span class="g">${punto('anda')} ${h(paso(v.paso).fase.nombre)}: ${h(luzDe(v)[1].toLowerCase())}</span></div><button class="bt" data-ir="${v.id}">Ver</button></div>`).join('')}</section>` : ''}
  <section class="bloque"><div class="tit"><h2>Pendiente</h2><span class="cont">${toca.length}</span></div>${toca.length ? toca.map(v => `<div class="fila">${cartel(v, 'tabindex="-1"')}<div><b>${h(v.titulo)}</b><span class="g">${punto(enMarcha(v))} ${h(que(v))}</span></div><button class="bt si" data-ir="${v.id}">Abrir</button></div>`).join('') : `<p class="vacio">${act.length ? 'No hay nada pendiente de tu parte.' : 'No hay videos en marcha. Pide uno con «Nuevo video».'}</p>`}</section>
  <section class="bloque">${recientes()}</section></main></div>`;
}
const POR_PAG = 10;
function recientes() {
  const n = K.banco.length, total = Math.max(1, Math.ceil(n / POR_PAG)); hoja = Math.min(hoja, total - 1); const a = hoja * POR_PAG;
  return `<div class="tit"><h2>Videos recientes</h2><span class="cont">${n}</span><span class="esp"></span><a href="#/banco">Abrir el banco</a><div class="paginas"><button class="bt ico" data-hoja="-1" aria-label="Página anterior" ${hoja ? '' : 'disabled'}>${flecha('izq')}</button><span class="datos">${hoja + 1} de ${total}</span><button class="bt ico" data-hoja="1" aria-label="Página siguiente" ${hoja < total - 1 ? '' : 'disabled'}>${flecha('der')}</button></div></div>
  ${n ? `<div class="repisa">${K.banco.slice(a, a + POR_PAG).map((l, i) => tarjeta(l, a + i)).join('')}</div>` : '<p class="vacio">Aquí aparecen los videos de tu carpeta de contenido.</p>'}`;
}
let hoja = 0;
const flecha = d => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d === 'izq' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
const cabeza = activa => `<header class="barraSup"><h1>${h(K.nombre)}</h1><nav><a href="#/" class="${activa === 'inicio' ? 'on' : ''}">Estudio</a><a href="#/banco" class="${activa === 'banco' ? 'on' : ''}">Banco de videos</a></nav><span class="esp"></span>${botonTema()}<button class="bt si" data-nuevo>Nuevo video</button></header>`;
const medio = f => `/entrega/${encodeURIComponent(f)}`;
const tarjeta = (l, i) => `<figure><button class="cartel" data-listo="${i}" aria-label="Ver ${h(l.nombre)}">${l.portada ? `<img src="${medio(l.portada)}" alt="" loading="lazy">` : `<video src="${medio(l.video)}#t=1" preload="metadata" muted playsinline tabindex="-1"></video>`}</button><figcaption>${h(l.titulo || l.nombre)}</figcaption></figure>`;
const acciones = (l, i) => `<div class="acciones">${l.id ? `<button class="bt" data-ir="${l.id}">Abrir en el editor</button>` : ''}<button class="bt peligro" data-borra="${i}">Borrar</button></div>`;
const confirma = (nombre, attr) => abreDlg(`<div class="in"><h2>¿Borrar «${h(nombre)}»?</h2><p>Se quita del estudio y del banco, junto con sus archivos de tu carpeta de contenido. Todo queda en la carpeta «papelera» del estudio, por si lo quieres recuperar. Lo ya publicado en redes no se borra.</p><div class="bts"><button class="bt" data-cierra>Cancelar</button><button class="bt peligro" ${attr}>Borrar</button></div></div>`);
const banco = () => `<div class="pag">${cabeza('banco')}<main>${K.banco.length ? `<div class="banco">${K.banco.map((l, i) => `<article>${tarjeta(l, i)}<div><p class="datos">${[K.servicios[l.servicio]?.nombre, new Date(l.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })].filter(Boolean).map(h).join(', ')}</p>${l.gancho ? `<p><b>Gancho</b> ${h(l.gancho)}</p>` : ''}<p><b>Idea</b> ${h(l.idea || 'Sin anotar')}</p>${l.caption ? `<button class="bt" data-caption="${i}">Copiar caption</button>` : '<p class="datos">Sin caption guardado.</p>'}<div class="pub-en"><span class="datos">Publicado en</span>${botonesRed(l.redes, `data-banco="${i}"`)}</div>${acciones(l, i)}</div></article>`).join('')}</div>` : '<p class="vacio">Todavía no hay videos producidos.</p>'}</main></div>`;
const que = v => { const p = paso(v.paso); if (v.estado === 'fallo') return `«${p.titulo}» se detuvo por un error`; if (v.estado === 'pausado') return `En pausa en «${p.titulo}»`;
  if (v.espera === 'respuesta') return 'Claude te hizo una pregunta'; if (v.espera === 'material') return 'Falta material para montar'; if (v.espera === 'revision') return 'La revisión sigue encontrando errores';
  return { ag: 'Leer y aprobar el guion', voz: 'Grabar la voz y subir el MP3', ae: 'Aprobar los 3 cuadros de estilo', av: 'Ver el borrador y aprobarlo', af: 'Comparar borrador y acabado', ap: 'Aprobar el caption y la portada', pub: 'Publicarlo en las redes' }[p.id] || p.titulo; };

// ---------- un video ----------
const cache = new Map();
const texto = async (v, f) => { const u = arch(v, f); if (!u) return null; if (!cache.has(u)) cache.set(u, fetch(u).then(r => r.ok ? r.text() : null).catch(() => null)); return cache.get(u); };
const datos = async (v, f) => { try { return JSON.parse(await texto(v, f)); } catch { return null; } };
const PIEZA = {
  async guion(v, activo) {
    const [G, g] = await Promise.all([datos(v, 'ganchos.json'), datos(v, 'guion.json')]); if (!Array.isArray(g?.bloques)) return G ? PIEZA.ganchos(v) : '';
    const dudas = [].concat(g.dudas || []).filter(Boolean), pal = g.bloques.map(b => b.voz).join(' ').split(/\s+/).length;
    return `${dudas.length ? `<div class="aviso"><b>Antes de aprobar</b>\n${dudas.map(h).join('\n')}</div>` : ''}
    <section><table class="guion"><thead><tr><th>Parte</th><th>Lo que dice la voz</th><th>Lo que se ve</th><th>Sale de</th></tr></thead><tbody>${g.bloques.map(b => `<tr><td>${h(b.nombre)}</td><td class="vz">${h(b.voz)}</td><td>${h(b.ve)}</td><td class="de">${h(b.de)}</td></tr>`).join('')}</tbody></table>
    <p class="datos" style="margin-top:10px">${pal} palabras, cerca de ${Math.round(pal / 2.5)} segundos de voz.</p></section>${G ? await PIEZA.ganchos(v, activo, g.gancho) : ''}`; },
  async ganchos(v, activo, elegido) { const G = await datos(v, 'ganchos.json'); if (!Array.isArray(G)) return '';
    return `<section><h3>Ganchos</h3><div class="gan">${G.map(x => `<button class="${x.texto === elegido ? 'el' : ''}" ${activo ? `data-gancho="${h(x.texto)}"` : 'disabled'}><span class="n">${h(x.nota)}</span><span><b>${h(x.texto)}</b><small>${h(x.porque)}</small></span></button>`).join('')}</div>${activo ? '<p class="datos">Haz clic en otro gancho para pedir el cambio.</p>' : ''}</section>`; },
  async voz(v, activo) { const t = await texto(v, 'voz.txt'), z = K.voz, a = arch(v, 'voz.mp3');
    return `<section><h3>Texto para ElevenLabs</h3><pre class="voz" id="vz">${h(t)}</pre><p style="margin-top:12px"><button class="bt" data-copia="#vz">Copiar texto</button></p><p class="datos" style="margin-top:12px">Voz ${h(z.nombre)}, estabilidad ${z.estabilidad}, similitud ${z.similitud}.</p></section>
    ${a ? `<section><h3>Voz recibida</h3><audio controls src="${a}" style="width:100%;max-width:560px"></audio></section>` : ''}${activo ? `<label class="sube" data-sube="voz"><input type="file" accept="audio/mpeg,.mp3"><strong>${a ? 'Cambiar el MP3' : 'Arrastra aquí el MP3'}</strong><span class="g">o haz clic para buscarlo</span></label>` : ''}`; },
  async tiempos(v) { const t = await texto(v, 'tiempos.txt'); return t ? `<section><h3>Voz contra guion</h3><pre class="voz">${h(t)}</pre></section>` : ''; },
  async material(v, activo) { const L = v.falta || [], S = v.subidos || [], t = await texto(v, 'material.txt');
    return `${L.length ? `<section><h3>Lo que falta</h3><table class="guion"><tbody>${L.map(f => `<tr><td>${h(f.nombre)}</td><td>${h(f.que || 'Sin descripción')}</td><td class="de">${h(f.para)}</td></tr>`).join('')}</tbody></table></section>` : ''}
    ${S.length ? `<div class="aviso"><b>Ya subiste</b>\n${S.map(h).join('\n')}</div>` : ''}${activo ? '<label class="sube" data-sube="material"><input type="file" accept="image/png,image/jpeg,image/webp" multiple><strong>Arrastra aquí las imágenes</strong><span class="g">Ponles el nombre de la primera columna para que Claude sepa cuál es cuál</span></label>' : t ? `<section><h3>Material listo</h3><pre class="voz">${h(t)}</pre></section>` : ''}`; },
  async cuadros(v) { const L = [1, 2, 3].map(i => arch(v, `cuadro-${i}.jpg`)).filter(Boolean); return L.length ? `<section class="cuadros">${L.map((u, i) => `<button data-img="${u}" aria-label="Ampliar el cuadro ${i + 1}"><img src="${u}" alt="Cuadro ${i + 1}"></button>`).join('')}</section>` : ''; },
  async hojas(v) { const L = Object.keys(v.archivos).filter(f => /^hoja-\d+\.jpg$/.test(f)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5))); return L.length ? `<section class="cuadros">${L.map(f => `<button data-img="${arch(v, f)}" aria-label="Ampliar"><img src="${arch(v, f)}" alt="Hoja de cuadros"></button>`).join('')}</section>` : ''; },
  async video(v, activo, cual) { const f = cual || v.video, u = f && arch(v, f); return u ? `<video controls playsinline preload="metadata" src="${u}"></video>` : ''; },
  async caption(v) { const t = await texto(v, 'caption.txt'), p = arch(v, 'portada.png');
    return `<div class="pant">${p ? `<section class="unica"><button style="border:0;padding:0;background:none" data-img="${p}" aria-label="Ampliar la portada"><img src="${p}" alt="Portada"></button></section>` : '<span></span>'}${t ? `<section><h3>Caption</h3><pre class="voz" id="cp">${h(t)}</pre><p style="margin-top:12px"><button class="bt" data-copia="#cp">Copiar caption</button></p></section>` : ''}</div>`; },
};
const MUESTRA = { gan: ['ganchos'], gui: ['guion'], ag: ['guion'], voz: ['voz'], tie: ['tiempos'], cap: ['material'], est: ['cuadros'], ae: ['cuadros'], fot: ['hojas'], med: ['video'], av: ['video'], cpt: ['caption'], por: ['caption'], ap: ['caption'], pub: ['caption', 'video'] };
const DICE = { ag: 'Léelo de corrido, como lo va a oír un dueño de negocio. ¿Aprobamos el guion?', voz: 'Genera el audio en ElevenLabs y súbelo en el centro. De ahí sigo solo hasta los cuadros de estilo.', ae: 'Así se va a ver el video. Cambiarlo ahora cuesta poco; después de animar, mucho.', av: 'Este es el borrador. Míralo con sonido y pide todos los cambios juntos.', af: 'Compara el acabado con el borrador y quédate con el que prefieras.', ap: 'Al aprobar, video, caption y portada quedan en tu carpeta de contenido.', pub: 'Publícalo (pásalo por AirDrop o Drive, nunca por WhatsApp) y marca arriba las redes.' };
const DEFECTO = { gui: ['Usar otro gancho', 'Acortar el guion', 'Lenguaje más sencillo'], est: ['Letra más grande', 'Menos elementos en pantalla', 'Mostrar más el programa real'], ani: ['Transiciones más suaves', 'Arranque más rápido', 'Textos más grandes'], aca: ['Transiciones más suaves', 'Arranque más rápido', 'Menos movimiento'], cpt: ['Más corto', 'Otra pregunta de entrada', 'Lenguaje más sencillo'], por: ['Otro título', 'Otra idea visual', 'Letra más grande'] };
const VER = { idea: 'ag', voz: 'ae', prod: 'ani', control: 'av', acabado: 'af', pub: 'ap' };
let cual = null, escrito = {}, marcadas = {}, editando = {}, plegado = (() => { try { return localStorage.plegado === '1'; } catch { return false; } })();

const ICONO = { tiktok: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.4 2.700 2.200 4.300 5 4.500"/>', facebook: '<circle cx="12" cy="12" r="9"/><path d="M15 8h-1.500A2 2 0 0 0 11.500 10v10.800M9 13h5.500"/>', instagram: '<rect x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.010"/>' };
const RED = { tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram' };
const oscuro = () => document.documentElement.dataset.tema === 'oscuro';
const botonTema = () => `<button class="bt ico tema" data-tema-cambiar aria-label="${oscuro() ? 'Usar modo claro' : 'Usar modo oscuro'}" title="${oscuro() ? 'Usar modo claro' : 'Usar modo oscuro'}"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">${oscuro() ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19"/>' : '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>'}</svg></button>`;
const botonesRed = (marcados, attr, apagado) => `<span class="redes">${Object.keys(RED).map(k => { const on = !!marcados?.[k]; return `<button class="red ${on ? 'on' : ''}" data-red="${k}" ${attr} aria-pressed="${on}" aria-label="Publicado en ${RED[k]}" title="${apagado ? 'Se marca cuando el video esté listo' : on ? `Publicado en ${RED[k]}` : `Marcar como publicado en ${RED[k]}`}" ${apagado ? 'disabled' : ''}><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONO[k]}</svg></button>`; }).join('')}</span>`;
const puedeEditar = v => v.estado === 'terminado' || (v.estado === 'te_toca' && ['ap', 'pub'].includes(v.paso) && !v.espera);
const listoParaRedes = v => v.estado === 'terminado' || (paso(v.paso).tipo === 'publicar' && v.estado === 'te_toca');

// ---------- centro: caption y portada a un lado, lo que se revisa al otro ----------
const hueso = t => `<div class="hueso"><span>${t}</span></div>`; // quieto: falta por hacer, no está cargando
async function centro(v) {
  const id = viendo || v.paso, act = !viendo && v.estado === 'te_toca';
  const cap = await texto(v, 'caption.txt'), por = arch(v, 'portada.png');
  const lado = `<div class="minis"><section><h2>Caption</h2><div class="caja cap">${cap ? `<pre id="cp" tabindex="0" aria-label="Caption">${h(cap)}</pre><button class="bt" data-copia="#cp">Copiar caption</button>` : hueso('Falta el caption')}</div></section>
    <section><h2>Portada</h2><div class="caja por">${por ? `<button data-img="${por}" aria-label="Ampliar la portada"><img src="${por}" alt="Portada"></button>` : hueso('Falta la portada')}</div></section></div>`;
  let titulo = 'Video', cuerpo = '';
  if (['dat', 'gan', 'gui', 'ag'].includes(id)) { const x = await PIEZA.guion(v, act); if (x) { titulo = 'Guion'; cuerpo = x; } }
  else if (id === 'voz') { titulo = 'Voz'; cuerpo = await PIEZA.voz(v, act); }
  else if (v.espera === 'material' && !viendo) { titulo = 'Falta material'; cuerpo = await PIEZA.material(v, true); }
  else if (['est', 'ae'].includes(id)) { const x = await PIEZA.cuadros(v); if (x) { titulo = 'Cuadros de estilo'; cuerpo = x; } }
  let video = '';
  if (!cuerpo) {
    const comparar = v.borrador && v.borrador !== v.video && id === 'af' && v.video;
    const u = await PIEZA.video(v, act, (comparar && cual === 'borrador') || id === 'av' && viendo ? v.borrador : null);
    video = `${comparar ? `<div class="compara" role="group" aria-label="Versión"><button class="${cual ? '' : 'on'}" data-cual="">Acabado</button><button class="${cual ? 'on' : ''}" data-cual="borrador">Borrador</button></div>` : ''}<div class="caja vid9">${u || hueso('Falta el video')}</div>`;
  }
  return `${lado}<section class="foco"><h2>${titulo}</h2>${cuerpo ? `<div class="hoja">${cuerpo}</div>` : video}</section>`;
}

// ---------- chat ----------
function mensajes(v) {
  const M = v.historia.filter(x => ['tu', 'dijo', 'claude', 'pc'].includes(x.quien)).map(x => ({ t: x.t, p: x.paso, yo: x.quien === 'tu', txt: x.texto }));
  const dichos = new Set(v.historia.filter(x => x.quien === 'dijo').map(x => x.paso)); // videos anteriores a este cambio solo guardaban el resumen del paso
  for (const p of pasos()) { const e = v.pasos[p.id]; if (p.quien === 'claude' && e?.resumen && !dichos.has(p.id)) M.push({ t: e.fin || e.inicio || 0, p: p.id, txt: e.resumen }); }
  return M.sort((a, b) => a.t - b.t).slice(-30);
}
const nombreDe = id => { const p = paso(id); return !p ? 'Claude' : p.quien === 'claude' ? agente(p) : p.quien === 'pc' ? 'Revisión del Mac' : 'Claude'; };
const globo = (txt, de, cls = '') => `<div class="globo ${cls}">${de ? `<small>${h(de)}</small>` : ''}<p>${h(txt)}</p></div>`;
const letra = i => String.fromCharCode(65 + i);
function chat(v) {
  const p = paso(v.paso), e = v.pasos[v.paso] || {}, act = !viendo && v.estado === 'te_toca', anda = ['trabajando', 'cola'].includes(v.estado);
  const destino = p.vuelve && paso(p.vuelve), puedePedir = !viendo && ['te_toca', 'fallo'].includes(v.estado) && !!destino && v.espera !== 'material';
  const quienHabla = p.quien === 'claude' ? agente(p) : destino?.quien === 'claude' ? agente(destino) : nombreDe(ultimo(v)[0]);
  let G = mensajes(v).map(m => m.yo ? globo(m.txt, '', 'yo') : globo(m.txt, nombreDe(m.p))).join(''), B = [], envia = puedePedir ? 'cambios' : '';
  const b = (t, attr, cls = '') => B.push(`<button class="bt ${cls}" ${attr}>${h(t)}</button>`);
  if (viendo) { G += globo('Estás viendo una etapa anterior.', '', 'nota'); b('Volver al paso actual', 'data-ver=""'); envia = ''; }
  else if (v.estado === 'terminado') { G += globo('Video terminado. Falta agregarlo al Banco de videos de Figma: pídemelo en Claude Code.', 'Claude'); b('Abrir la carpeta', 'data-carpeta="entregas"'); }
  else if (anda) { G += `<div class="globo escribe"><small>${h(luzDe(v)[1])}</small><p><span class="puntos"><i></i><i></i><i></i></span> <span id="vivo"></span> <span class="reloj" id="reloj"></span></p></div>${v.cambios ? globo('Estoy corrigiendo: ' + v.cambios, '', 'nota') : ''}`; b('Detener', 'data-haz="detener"'); }
  else if (['fallo', 'pausado'].includes(v.estado)) { G += globo(v.estado === 'fallo' ? `«${p.titulo}» se detuvo. ${v.error || ''}` : `En pausa en «${p.titulo}».`, 'Claude', 'mal'); b(v.estado === 'fallo' ? 'Reintentar' : 'Seguir', 'data-haz="reintentar"', 'si'); if (puedePedir) b('Pedir cambios', 'data-cambios'); if (v.paso === 'tie' && v.estado === 'fallo') b('Cambiar la voz', 'data-haz="otravoz"'); b('Abrir la carpeta', 'data-carpeta="estudio"'); }
  else if (v.espera === 'respuesta') { G += globo((v.preguntas || []).join('\n'), agente(p)); envia = 'responder'; }
  else if (v.espera === 'material') { G += globo('Sube en el centro lo que tengas. Si sigues sin eso, lo resuelvo con lo que hay, sin inventar pantallas.', 'Claude'); b(v.subidos?.length ? 'Seguir con lo que subí' : 'Seguir sin eso', 'data-haz="aprobar"', 'si'); }
  else if (v.espera === 'revision') { G += globo(`Ya se corrigió ${K.vueltas} veces y sigue así: ${v.error || ''}`, 'Claude', 'mal'); b('Seguir así', 'data-haz="aprobar"', 'si'); if (puedePedir) b('Pedir cambios', 'data-cambios'); }
  else {
    G += globo(DICE[v.paso] || p.detalle, 'Claude');
    if (p.tipo === 'publicar') b('Ya lo publiqué', 'data-publicado', 'si');
    else if (p.tipo === 'voz') b('Usar esta voz', `data-haz="aprobar" ${arch(v, 'voz.mp3') ? '' : 'disabled'}`, 'si');
    else { b(p.boton || 'Aprobar', 'data-haz="aprobar"', 'si'); if (p.vuelve && v.paso !== 'ap') b('Pedir cambios', 'data-cambios'); if (v.paso === 'ae') b('Cambiar la voz', 'data-haz="otravoz"'); if (p.alterna && v.borrador) b(p.alterna, 'data-borrador', 'ancho'); if (p.salta) b(p.salta.boton, 'data-salta', 'ancho'); }
  }
  if (!viendo && puedeEditar(v)) { b('Editar video', 'data-editar="video"', 'ancho'); b('Editar caption', 'data-editar="caption"'); b('Editar portada', 'data-editar="portada"'); }
  let pie = `<div class="bts">${B.join('')}</div>`;
  const pieza = !viendo && puedeEditar(v) && editando[v.id];
  if (pieza) {
    const L = DEFECTO[{ video: 'ani', caption: 'cpt', portada: 'por' }[pieza]];
    pie = `<form class="opciones" data-form="editar" data-que="${pieza}"><b>¿Qué cambiamos ${{ video: 'del video', caption: 'del caption', portada: 'de la portada' }[pieza]}?</b>${L.map((t, i) => `<label><input type="checkbox" name="op" value="${h(t)}" ${marcadas[v.id]?.includes(t) ? 'checked' : ''}><i>${letra(i)}</i><span>${h(t)}</span></label>`).join('')}
      <label class="otra"><i>${letra(L.length)}</i><textarea name="texto" id="tx" rows="2" placeholder="Otra cosa: escribe lo que quieras cambiar" aria-label="Otra cosa">${h(borrador[v.id] || '')}</textarea></label>
      <div class="bts"><button type="button" class="bt" data-nocambios>Cancelar</button><button class="bt si">Enviar cambios</button></div></form>`;
  }
  if (!pieza && puedePedir && borrador[v.id] !== undefined) {
    const sug = v.pasos[destino.id]?.sugerencias, L = sug?.length ? sug : DEFECTO[destino.id] || [];
    pie = `<form class="opciones" data-form="cambios"><b>¿Qué cambiamos?</b>${L.map((t, i) => `<label><input type="checkbox" name="op" value="${h(t)}" ${marcadas[v.id]?.includes(t) ? 'checked' : ''}><i>${letra(i)}</i><span>${h(t)}</span></label>`).join('')}
      <label class="otra"><i>${letra(L.length)}</i><textarea name="texto" id="tx" rows="2" placeholder="Otra cosa: escribe lo que quieras cambiar" aria-label="Otra cosa">${h(borrador[v.id])}</textarea></label>
      <div class="bts"><button type="button" class="bt" data-nocambios>Cancelar</button><button class="bt si">Enviar cambios</button></div></form>`;
  }
  const escribir = pieza || (puedePedir && borrador[v.id] !== undefined) ? '' : `<form class="escribir" data-form="${envia || 'nada'}"><textarea name="texto" id="msj" rows="1" aria-label="Mensaje" placeholder="${envia === 'responder' ? 'Escribe tu respuesta' : envia ? 'Escribe qué quieres cambiar' : 'Podrás escribir cuando haya algo para revisar'}" ${envia ? '' : 'disabled'} required>${h(escrito[v.id] || '')}</textarea><button class="bt si ico" aria-label="Enviar" ${envia ? '' : 'disabled'}>${flecha('der')}</button></form>`;
  return `<div class="chat-cab"><button class="bt ico" data-plegar aria-label="${plegado ? 'Mostrar el chat' : 'Ocultar el chat'}">${flecha(plegado ? 'izq' : 'der')}</button><b>Claude</b><span class="quien">${h(quienHabla)}</span></div><div class="msjs" tabindex="0" role="log" aria-label="Conversación">${G}</div><div class="pie">${pie}${escribir}</div>`;
}
const ultimo = v => pasos().filter(p => p.quien === 'claude' && v.pasos[p.id]?.estado === 'listo' && v.pasos[p.id].resumen).slice(-1).map(p => p.id);
const etapas = v => { const actual = paso(viendo || v.paso)?.fase.id;
  return `<nav class="etapas" aria-label="Etapas del video"><ol>${K.flujo.fases.map(f => { const s = faseEstado(v, f), aqui = f.id === actual && (v.estado !== 'terminado' || viendo), va = !aqui && (s !== 'falta');
    return `<li class="${aqui ? 'aqui' : s === 'falta' ? '' : 'hecha'}"><button ${aqui ? 'aria-current="step"' : ''} ${va || (aqui && viendo) ? `data-etapa="${f.id}"` : ''}>${h(f.nombre)}</button></li>`; }).join('')}</ol></nav>`; };
const semaforo = v => { const s = enMarcha(v), t = `${paso(v.paso)?.fase.nombre || 'Video'}: ${SENAL[s][1]}`;
  return `<div class="trafico" role="status" aria-label="${h(t)}" title="${h(t)}">${[['r', s === 'mal' ? '×' : s === 'pausa' ? '‖' : '!'], ['y', '…'], ['g', '✓']].map(([c, g]) => `<i class="${c} ${LUZ[s] === c ? 'on' : ''}">${g}</i>`).join('')}</div>`; };

// ---------- pintar solo cuando algo cambió, para no borrar lo que estás escribiendo ----------
async function pinta(fuerza) {
  const id = ruta(), v = id && E.videos.find(x => x.id === id); if (id && !v) { location.hash = '#/'; return; }
  const toca = E.videos.filter(x => ['te_toca', 'fallo'].includes(x.estado)).length;
  const sello = v ? JSON.stringify([id, v.paso, v.estado, v.espera, v.archivos, v.subidos, v.redes, v.historia.length, viendo, cual, plegado, borrador[id] !== undefined, editando[id]]) : JSON.stringify([vista(), K.banco.map(l => [l.nombre, l.redes]), E.videos.map(x => [x.id, x.paso, x.estado, x.espera, x.archivos['portada.png'], x.archivos['cuadro-1.jpg']])]);
  if (fuerza || sello !== pintado) {
    const clave = v ? id : vista(), mismo = app.dataset.id === clave; pintado = sello; let H;
    if (v) { const c = await centro(v); if (pintado !== sello) return; H = `<div class="pag video ${plegado ? 'plegado' : ''}"><header class="arriba"><button class="atras" data-inicio aria-label="Volver al estudio" title="Volver al estudio">${flecha('izq')}</button><h1>${h(v.titulo)}</h1><div class="derecha"><button class="atras" data-borrar aria-label="Borrar video" title="Borrar video"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/></svg></button>${botonTema()}${botonesRed(v.redes, 'data-video', !listoParaRedes(v))}${semaforo(v)}</div></header><div class="cuerpo"><main class="izq"><div class="lienzo">${c}</div>${etapas(v)}</main><aside class="chat" aria-label="Chat con Claude">${chat(v)}</aside></div></div>`; } else H = vista() === 'banco' ? banco() : inicio();
    const a = document.activeElement, foco = a?.id, ini = a?.selectionStart, fin = a?.selectionEnd, antes = mismo && $('.vid9 video'), andaba = antes && !antes.paused, y = scrollY;
    app.innerHTML = H; app.dataset.id = clave; scrollTo(0, mismo ? y : 0);
    const nuevo_ = antes && $('.vid9 video'); if (nuevo_ && nuevo_.getAttribute('src') === antes.getAttribute('src')) { nuevo_.replaceWith(antes); if (andaba) antes.play().catch(() => { }); } // el mismo video sigue donde iba
    const m = $('.msjs'); if (m) m.scrollTop = m.scrollHeight; if (mismo && foco) { const t = $('#' + foco); t?.focus(); if (ini != null) t?.setSelectionRange?.(ini, fin); }
  }
  document.title = (toca ? `(${toca}) ` : '') + (v ? `${v.titulo}, ${K.nombre}` : K.nombre);
  late();
}
function late() { // lo que se mueve cada segundo
  const v = E.videos.find(x => x.id === ruta()), a = $('#vivo'); if (!a || !v) return; const k = v.vivo;
  a.textContent = v.estado === 'cola' ? 'Espera a que termine otro video' : k?.texto || 'Empezando';
  if (k) { const s = Math.max(0, Math.round((Date.now() - k.desde) / 1000)); $('#reloj').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
}
setInterval(late, 1000);

// ---------- ventanas ----------
const abreDlg = (H, ancha) => { dlg.className = ancha ? 'ancha' : ''; dlg.innerHTML = H; dlg.showModal(); };
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener('close', () => { dlg.innerHTML = ''; });
const nuevo = () => abreDlg(`<form data-form="nuevo"><h2>Nuevo video</h2><div><label for="n1">¿De qué trata?</label><input type="text" id="n1" name="titulo" required maxlength="90" placeholder="Abrir y cerrar la caja en Celdexia POS" autofocus></div>
  <fieldset class="serv"><legend>¿De qué servicio es?</legend>${Object.entries(K.servicios).map(([k, s], i) => `<label style="--c:${s.color}"><input type="radio" name="servicio" value="${k}" required ${i ? '' : 'checked'}>${h(s.nombre)}</label>`).join('')}</fieldset>
  <div><label for="n2">¿Qué debe hacer quien lo vea?</label><input type="text" id="n2" name="accion" value="Escribir al WhatsApp"></div>
  <div><label for="n3">¿Hay oferta, precio o fecha límite? <small>Si no, déjalo vacío: Claude mira la página</small></label><input type="text" id="n3" name="oferta"></div>
  <div><label for="n4">¿Alguna idea, referencia o pantalla que quieras que salga? <small>Opcional</small></label><textarea id="n4" name="ideas"></textarea></div>
  <div class="bts"><button type="button" class="bt" data-cierra>Cancelar</button><button class="bt si">Pedir video</button></div></form>`);

// ---------- clics ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('button,[data-ver],[data-ir]'); if (!b) return; const d = b.dataset, v = E.videos.find(x => x.id === ruta());
  if (d.caption) { const t = fetch(medio(K.banco[+d.caption].caption)).then(r => r.text()); // Safari y la app solo copian si se pide en el mismo clic
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': t.then(x => new Blob([x], { type: 'text/plain' })) })]); nota('Copiado'); } catch { abreDlg(`<div class="in"><pre class="voz">${h(await t)}</pre></div>`); } return; }
  if (d.hoja) { hoja += +d.hoja; return pinta(true); }
  if ('temaCambiar' in d) { const t = oscuro() ? 'claro' : 'oscuro'; document.documentElement.dataset.tema = t; try { localStorage.tema = t; } catch { } return pinta(true); }
  if ('plegar' in d) { plegado = !plegado; try { localStorage.plegado = plegado ? '1' : ''; } catch { } return pinta(true); }
  if (d.red) { const on = b.getAttribute('aria-pressed') !== 'true';
    if ('video' in d) return v && haz(v, 'redes', { red: d.red, on });
    try { await pide('POST', '/api/banco', { nombre: K.banco[+d.banco].nombre, red: d.red, on }); K.banco = (await (await fetch('/api/inicio')).json()).banco; pinta(true); } catch (x) { nota(x.message); } return; }
  if ('nuevo' in d) return nuevo(); if ('cierra' in d) return dlg.close(); if ('inicio' in d) return void (location.hash = '#/');
  if (d.ir) { if (dlg.open) dlg.close(); return void (location.hash = `#/video/${d.ir}`); }
  if (d.borra) { const l = K.banco[+d.borra]; return confirma(l.titulo || l.nombre, `data-borra-banco="${h(l.nombre)}"`); }
  if ('borrar' in d) return v && confirma(v.titulo, `data-borra-video="${v.id}"`);
  if (d.borraBanco || d.borraVideo) { b.disabled = true; try {
      if (d.borraVideo) await pide('POST', `/api/videos/${d.borraVideo}/borrar`, {}); else await pide('POST', '/api/banco', { nombre: d.borraBanco, borrar: true });
      dlg.close(); await carga(); if (d.borraVideo) location.hash = '#/'; pinta(true); nota('Borrado. Quedó en la papelera del estudio.');
    } catch (x) { nota(x.message); b.disabled = false; } return; }
  if (d.listo) { const l = K.banco[+d.listo], c = l.caption ? await fetch('/entrega/' + encodeURIComponent(l.caption)).then(r => r.text()) : ''; return abreDlg(`<div class="in"><h2>${h(l.titulo || l.nombre)}</h2>${acciones(l, +d.listo)}<div class="pant"><video controls playsinline src="/entrega/${encodeURIComponent(l.video)}" ${l.portada ? `poster="/entrega/${encodeURIComponent(l.portada)}"` : ''}></video><div>${c ? `<pre class="voz" id="cl">${h(c)}</pre><p style="margin-top:12px"><button class="bt" data-copia="#cl">Copiar caption</button></p>` : '<p class="g">Este video no tiene caption guardado con el mismo nombre.</p>'}</div></div><div class="bts"><button class="bt" data-cierra>Cerrar</button></div></div>`, true); }
  if (d.img) return abreDlg(`<div class="in"><img class="g" src="${d.img}" alt=""><div class="bts"><button class="bt" data-cierra>Cerrar</button></div></div>`, true);
  if (d.copia) { try { await navigator.clipboard.writeText($(d.copia).textContent); nota('Copiado'); } catch { getSelection().selectAllChildren($(d.copia)); nota('Seleccionado: usa Cmd+C'); } return; }
  if (!v) return;
  if (d.etapa) { const x = VER[d.etapa]; viendo = x && x !== v.paso && paso(v.paso).fase.id !== d.etapa ? x : null; return pinta(true); }
  if (d.cual !== undefined) { cual = d.cual || null; return pinta(true); }
  if ('salta' in d || 'borrador' in d) { b.disabled = true; if (!await haz(v, 'aprobar', 'salta' in d ? { salta: true } : { borrador: true })) b.disabled = false; return; }
  if ('publicado' in d) { b.disabled = true; if (!await haz(v, 'publicar', {})) b.disabled = false; return; }
  if (d.ver !== undefined) { viendo = d.ver && d.ver !== v.paso ? d.ver : null; return pinta(true).then(() => scrollTo(0, 0)); }
  if (d.haz) { b.disabled = true; if (!await haz(v, d.haz)) b.disabled = false; return; }
  if (d.carpeta) return haz(v, 'carpeta', { cual: d.carpeta });
  if ('cambios' in d || d.gancho) { borrador[v.id] = d.gancho ? `Usa este gancho: «${d.gancho}»` : ''; delete marcadas[v.id]; await pinta(true); const t = $('#tx'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } return; }
  if (d.editar) { editando[v.id] = d.editar; delete borrador[v.id]; delete marcadas[v.id]; return pinta(true); }
  if ('nocambios' in d) { delete borrador[v.id]; delete editando[v.id]; pinta(true); }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, k = f.dataset.form, datos_ = new FormData(f), d = Object.fromEntries(datos_), b = $('.bt.si', f); if (k === 'nada') return; b.disabled = true;
  if (k === 'nuevo') { try { const r = await pide('POST', '/api/videos', d); dlg.close(); setTimeout(() => { location.hash = `#/video/${r.id}`; }, 200); } catch (x) { nota(x.message); b.disabled = false; } return; }
  const v = E.videos.find(x => x.id === ruta());
  if (k === 'editar') d.que = f.dataset.que;
  if (k === 'cambios' || k === 'editar') d.texto = [...datos_.getAll('op'), d.texto?.trim()].filter(Boolean).join('\n');
  if (!d.texto?.trim() && k !== 'publicar') { nota('Elige una opción o escribe el cambio'); b.disabled = false; return; }
  if (await haz(v, k, { texto: d.texto, que: d.que })) { delete editando[v.id]; delete borrador[v.id]; delete escrito[v.id]; delete marcadas[v.id]; } else b.disabled = false;
});
document.addEventListener('input', e => { const v = ruta(); if (!v) return; if (e.target.id === 'msj') escrito[v] = e.target.value; if (e.target.id === 'tx') borrador[v] = e.target.value; if (e.target.name === 'op') marcadas[v] = [...document.querySelectorAll('input[name=op]:checked')].map(x => x.value); });
document.addEventListener('keydown', e => { if (e.target.id === 'msj' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } });
const sube = async (z, L) => { const v = E.videos.find(x => x.id === ruta()), t = z.dataset.sube; nota('Subiendo');
  try { for (const f of t === 'voz' ? [L[0]] : L) { if (t === 'voz' && !/\.mp3$/i.test(f.name)) throw Error('La voz tiene que ser un MP3'); await pide('PUT', `/api/videos/${v.id}/${t}${t === 'voz' ? '' : '/' + encodeURIComponent(f.name)}`, f, true); } nota('Recibido'); } catch (x) { nota(x.message); } };
document.addEventListener('change', e => { const z = e.target.closest('[data-sube]'); if (z && e.target.files.length) sube(z, [...e.target.files]); });
for (const n of ['dragover', 'dragleave', 'drop']) document.addEventListener(n, e => { e.preventDefault(); const z = e.target.closest?.('[data-sube]'); if (!z) return; z.classList.toggle('en', n === 'dragover'); if (n === 'drop' && e.dataTransfer.files.length) sube(z, [...e.dataTransfer.files]); });
document.addEventListener('toggle', e => { const d = e.target.dataset?.fase; if (d) abiertas[d] = e.target.open; }, true);
addEventListener('hashchange', () => { viendo = null; cual = null; pinta(true); });

// ---------- arranque ----------
const carga = async () => { K = await (await fetch('/api/inicio')).json(); E = K; };
carga().then(() => pinta(true)).then(() => {
  const s = new EventSource('/api/vivo'); let cayo = false;
  s.onmessage = async m => { const n = JSON.parse(m.data), ya = E.videos.filter(v => ['pub', 'ap'].includes(v.paso)).length; E = n; if (cayo || ya || n.videos.some(v => v.paso === 'pub')) { cayo = false; try { K.banco = (await (await fetch('/api/inicio')).json()).banco; } catch { } } const v = E.videos.find(x => x.id === ruta()); if (v && viendo === v.paso) viendo = null; pinta(); };
  s.onerror = () => { if (!cayo) nota('El estudio está cerrado. Ábrelo de nuevo para seguir.'); cayo = true; };
}).catch(() => { app.innerHTML = '<div class="pag"><h1>El estudio no respondió</h1><p class="g">Vuelve a abrir «Abrir Celdexia Studio».</p></div>'; });
