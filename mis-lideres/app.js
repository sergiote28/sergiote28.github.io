'use strict';
/* Mis Líderes — gestión de los líderes de La Virginia (PWA)
   Todo se guarda en el celular y funciona sin internet. Al entrar con Google se
   copia a la nube (Firebase) y se comparte con los demás administradores. */

// ---------- utilidades ----------
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const hoy = () => iso(new Date());
const num = n => Number(n || 0).toLocaleString('es-CO');
const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
const parseF = f => { const [y, m, d] = String(f || '').split('-').map(Number); return y ? new Date(y, m - 1, d) : null; };
const fechaBonita = f => { const d = parseF(f); return d ? d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }) : ''; };
const fechaTs = t => t ? new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const diasHasta = f => { const t = parseF(f); if (!t) return null; const n = new Date(); n.setHours(0, 0, 0, 0); return Math.round((t - n) / 864e5); };
const diasDesde = t => Math.floor((Date.now() - t) / 864e5);
const cuando = d => d === 0 ? 'hoy' : d === 1 ? 'mañana' : d > 1 ? `en ${d} días` : d === -1 ? 'ayer' : `hace ${-d} días`;
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const telWa = t => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 10 && d[0] === '3') d = '57' + d; return d; };
const telOk = t => { const d = telWa(t); return d.length >= 11 && d.length <= 15; };
const primer = n => String(n || '').trim().split(/\s+/)[0] || '';
const porNombre = (a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es');
const plural = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;

function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms); }
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
let onClose = null;
function openModal(html, cb) { $('#modalBox').innerHTML = html; $('#modal').hidden = false; onClose = cb || null; }
function closeModal() { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; const f = onClose; onClose = null; if (f) f(); rerender(); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
function ask(txt, si = 'Sí, borrar', cls = 'bad') {
  return new Promise(ok => {
    let r = false;
    openModal(`<p style="margin-top:0;font-weight:700">${esc(txt)}</p><button class="btn big ${cls}" id="askY">${esc(si)}</button><button class="btn big sec" id="askN" style="margin-top:.5rem">Cancelar</button>`, () => ok(r));
    $('#askY').onclick = () => { r = true; closeModal(); }; $('#askN').onclick = closeModal;
  });
}
const abrir = u => window.open(u, '_blank', 'noopener');
const waShare = txt => abrir('https://wa.me/?text=' + encodeURIComponent(txt));
const waUrl = (tel, txt) => `https://wa.me/${telWa(tel)}${txt ? '?text=' + encodeURIComponent(txt) : ''}`;
function descargar(nombre, tipo, txt) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- datos de fábrica ----------
const DEFAULT_CFG = {
  candidato: 'Javier Ocampo López', cargo: 'Alcaldía', municipio: 'La Virginia', partido: 'Partido Liberal Colombiano',
  lema: 'Unidos por La Virginia', periodo: '2028 – 2031', fecha: '2027-10-31', foto: '', color: '#D7141A'
};
const BARRIOS = ['Alfonso López', 'Bairon Gaviria', 'Balsillas', 'Bavaria', 'Buenos Aires', 'El Ciprés', 'El Edén', 'El Prado', 'El Progreso', 'Expansión Norte', 'Los Gavilanes', 'La Magdalena', 'La Playa', 'Las Américas', 'Los Libertadores', 'Los Almendros', 'Luis Carlos Galán', 'Obrero', 'Pedro Pablo Bello', 'Pío XII', 'Portobelo', 'Restrepo', 'San Antonio', 'San Carlos', 'San Cayetano', 'San Fernando', 'Santa Fe', 'Siete de Enero', 'Sigifredo Zuleta', 'Tangarife I', 'Tangarife II', 'Zona Central', 'La Milagrosa', 'Portal de la Virginia'];
const VEREDAS = ['La Palma', 'El Aguacate'];
const PLANTILLAS = [
  ['m-cumple', 'Feliz cumpleaños', '¡Feliz cumpleaños, {nombre}! 🎉🎂 Que Dios te bendiga hoy y siempre. Un abrazo de {candidato} y todo su equipo.'],
  ['m-invita', 'Invitación a reunión', 'Hola {nombre} 👋. Te invitamos a una reunión con {candidato}. 📅 Día: ___ ⏰ Hora: ___ 📍 Lugar: ___. ¡Te esperamos!'],
  ['m-entrega', 'Tengo algo para entregarte', 'Hola {nombre} 👋. Tengo algo para entregarte: {actividad}. ¿A qué hora te puedo encontrar?'],
  ['m-recuerda', 'Recordatorio', 'Hola {nombre} 👋. Te recuerdo: {actividad}. {fecha} {lugar} ¡Contamos contigo!'],
  ['m-gracias', 'Agradecimiento', 'Gracias, {nombre}, por tu apoyo a {candidato} 🙌. Juntos vamos a construir una mejor {municipio}.'],
  ['m-saludo', 'Saludo', 'Hola {nombre} 👋, ¿cómo estás? ¿Cómo van las cosas en {barrio}?']
];
const TIPOS_L = ['Comunal (JAC)', 'Religioso', 'Deportivo', 'Juvenil', 'Mujeres', 'Adulto mayor', 'Comerciante', 'Rural', 'Otro'];
const TIPOS_A = [['🎁', 'Regalo'], ['✉️', 'Invitación'], ['📄', 'Volantes'], ['👕', 'Camisetas'], ['🤝', 'Reunión'], ['🚶', 'Recorrido'], ['📋', 'Otra']];
const icoAct = t => (TIPOS_A.find(x => x[1] === t) || ['📋'])[0];
const COLS = ['zonas', 'lideres', 'compromisos', 'actividades', 'notas', 'mensajes'];
const C = { zonas: '#00897B', lideres: '#8E24AA', compromisos: '#C0CA33', actividades: '#FB8C00', wa: '#25D366', mensajes: '#1E88E5', cumples: '#EC407A', informe: '#00ACC1', equipo: '#546E7A' };

// ---------- guardado en el celular ----------
const LS = 'mis_lideres_v1';
let S;
function cargar() {
  try { S = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { S = {}; }
  S.cfg = Object.assign({}, DEFAULT_CFG, S.cfg || {}); S.ui = Object.assign({ fs: 1, dark: false }, S.ui || {});
  S.data = S.data || {}; COLS.forEach(c => S.data[c] = S.data[c] || []); S.ops = S.ops || []; S.cloud = S.cloud || {};
}
cargar();
function persist() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { toast('⚠️ El celular no tiene espacio para guardar más.', 5000); } }
window.addEventListener('storage', e => { if (e.key === LS && e.newValue) { cargar(); rerender(); } });

// Fotos y avisos: IndexedDB (la misma base que usa sw.js)
const IDB = {
  db: null,
  open() {
    return this.db || (this.db = new Promise((ok, no) => {
      const r = indexedDB.open('mislideres', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('fotos'); r.result.createObjectStore('kv'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    }));
  },
  async run(store, mode, fn) {
    const db = await this.open();
    return new Promise((ok, no) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); });
  },
  get(s, k) { return this.run(s, 'readonly', o => o.get(k)); },
  set(s, k, v) { return this.run(s, 'readwrite', o => o.put(v, k)); },
  del(s, k) { return this.run(s, 'readwrite', o => o.delete(k)); }
};

// Cambios por campo: dos administradores pueden chequear la misma lista sin pisarse.
const DEL = '__borrar__';
function aplicar(item, patch) {
  for (const [k, v] of Object.entries(patch)) {
    const ps = k.split('.'); let o = item;
    ps.slice(0, -1).forEach(p => o = (o[p] && typeof o[p] === 'object') ? o[p] : (o[p] = {}));
    if (v === DEL) delete o[ps.at(-1)]; else o[ps.at(-1)] = v;
  }
  return item;
}
const DB = {
  list(col) { return S.data[col] || []; },
  get(col, id) { return this.list(col).find(x => x.id === id); },
  add(col, item, silencioso) {
    item.id = item.id || newId(); item.col = col; item.creado = item.creado || Date.now(); item.upd = silencioso ? 0 : Date.now();
    S.data[col] = this.list(col).filter(x => x.id !== item.id).concat([item]);
    this.op({ t: 'set', col, id: item.id, v: item }); return item;
  },
  patch(col, id, patch) {
    const it = this.get(col, id); if (!it) return;
    patch = Object.assign({}, patch, { upd: Date.now() });
    aplicar(it, patch); this.op({ t: 'upd', col, id, v: patch });
  },
  del(col, id) { S.data[col] = this.list(col).filter(x => x.id !== id); this.op({ t: 'del', col, id }); },
  // Cola de envíos: solo hace falta cuando ya hay equipo en la nube. Se borra cuando el servidor confirma.
  op(o) {
    if (S.cloud.team) { o.n = newId(); S.ops.push(JSON.parse(JSON.stringify(o))); }
    persist(); Cloud.flush();
  }
};

function seed() {
  if (S.seeded || S.cloud.pending) return;
  BARRIOS.forEach(n => DB.add('zonas', { id: 'z-' + slug(n), nombre: n, tipo: 'Barrio', notas: '' }, true));
  VEREDAS.forEach(n => DB.add('zonas', { id: 'v-' + slug(n), nombre: n, tipo: 'Vereda', notas: '' }, true));
  PLANTILLAS.forEach(([id, titulo, texto]) => DB.add('mensajes', { id, titulo, texto }, true));
  S.seeded = true; persist();
}

// ---------- consultas ----------
const L = id => DB.get('lideres', id);
const zNombre = id => { const z = DB.get('zonas', id); return z ? (z.tipo === 'Vereda' ? 'Vereda ' : '') + z.nombre : ''; };
const lideres = () => DB.list('lideres').slice().sort(porNombre);
const zonas = () => DB.list('zonas').slice().sort(porNombre);
const deZona = z => lideres().filter(l => l.zona === z);
const entradas = a => Object.entries(a.lid || {}).filter(([id]) => L(id));
const avance = a => { const e = entradas(a), ok = e.filter(([, v]) => v.ok).length, ps = Object.values(a.pasos || {}); return { ok, tot: e.length, pok: ps.filter(p => p.ok).length, ptot: ps.length, listo: e.length > 0 && ok === e.length && ps.every(p => p.ok) }; };
const faltan = a => entradas(a).filter(([, v]) => !v.ok).map(([id]) => id);
const atrasado = c => !c.hecho && c.limite && diasHasta(c.limite) < 0;
const cmpFecha = k => (a, b) => (a[k] || '9999').localeCompare(b[k] || '9999');
// Semáforo: solo cuentan las listas donde es el líder quien debe cumplir.
function semaforo(l) {
  let bien = 0, mal = 0;
  DB.list('actividades').forEach(a => { const e = a.quien === 'lider' && (a.lid || {})[l.id]; if (!e) return; if (e.ok) bien++; else if (a.fecha && diasHasta(a.fecha) < 0) mal++; });
  const t = bien + mal, p = pct(bien, t);
  return !t ? { c: '', t: 'Sin datos todavía' } : { c: p >= 80 ? 'g' : p >= 50 ? 'y' : 'r', t: `${p >= 80 ? 'Cumple' : p >= 50 ? 'Va regular' : 'Está quedado'} (${bien} de ${t})` };
}
function cumple(l) {
  const n = parseF(l.nac); if (!n) return null;
  const h = new Date(); h.setHours(0, 0, 0, 0);
  const en = y => { const d = new Date(y, n.getMonth(), n.getDate()); return d.getMonth() === n.getMonth() ? d : new Date(y, 1, 28); };
  let d = en(h.getFullYear()); if (d < h) d = en(h.getFullYear() + 1);
  return { l, d, dias: Math.round((d - h) / 864e5), edad: n.getFullYear() > 1900 ? d.getFullYear() - n.getFullYear() : null };
}
const cumples = () => lideres().map(cumple).filter(Boolean).sort((a, b) => a.dias - b.dias);
const contacto = l => Math.max(l.ultWa || 0, ...DB.list('notas').filter(n => n.lider === l.id).map(n => (parseF(n.fecha) || 0).valueOf()), 0);
const olvidados = () => lideres().filter(l => diasDesde(Math.max(contacto(l), l.creado || 0)) >= 15);
const FALTA = { dir: 'dirección', nac: 'cumpleaños', tipo: 'tipo', votos: 'votos' };
const leFalta = l => Object.keys(FALTA).filter(k => !l[k]).map(k => FALTA[k]);
function fill(t, l, a) {
  return String(t || '').replaceAll('{nombre}', l ? primer(l.nombre) : 'líderes').replaceAll('{barrio}', l && l.zona ? zNombre(l.zona) : 'el barrio')
    .replaceAll('{candidato}', S.cfg.candidato).replaceAll('{municipio}', S.cfg.municipio)
    .replaceAll('{actividad}', a ? a.titulo : '___').replaceAll('{fecha}', a && a.fecha ? `📅 ${fechaBonita(a.fecha)}${a.hora ? ', ' + a.hora : ''}.` : '').replaceAll('{lugar}', a && a.lugar ? `📍 ${a.lugar}.` : '')
    .replace(/ {2,}/g, ' ').trim();
}

// ---------- tema, encabezado y rutas ----------
let editando = false, installEvt = null, filtros = {};
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; rerender(); });
const fotoUrl = () => /^data:image\//.test(S.cfg.foto) ? S.cfg.foto : 'icons/candidato.jpg';
const fotoHtml = cls => `<img class="${cls}" src="${esc(fotoUrl())}" alt="Foto de ${esc(S.cfg.candidato)}">`;
function applyTheme() { document.documentElement.style.setProperty('--fs', S.ui.fs || 1); document.body.classList.toggle('dark', !!S.ui.dark); }
function header(back) {
  $('#brand').innerHTML = `${fotoHtml('')}<div style="min-width:0"><div class="t1">Mis Líderes</div><div class="t2">${esc(S.cfg.candidato)} · ${esc(S.cfg.municipio)}</div></div>`;
  $('#btnBack').hidden = !back;
}
$('#btnBack').addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/'; });
const pinta = h => { $('#app').innerHTML = h; };
const band = (ic, t, c, tc = '#fff') => `<div class="band" style="background:${c};color:${tc}"><span class="ic">${ic}</span><h1>${esc(t)}</h1></div>`;
const vacio = (ic, t) => `<div class="empty"><div class="ic">${ic}</div><p>${esc(t)}</p></div>`;
const RUTAS = {
  '': home, cumples: vCumples, barrios: vBarrios, barrio: vBarrio, 'barrio-f': fBarrio, lideres: vLideres, lider: vLider, 'lider-f': fLider,
  compromisos: vCompromisos, 'compromiso-f': fCompromiso, actividades: vActividades, actividad: vActividad, 'actividad-f': fActividad,
  enviar: vEnviar, cola: vCola, mensajes: vMensajes, 'mensaje-f': fMensaje, informe: vInforme, ajustes: vAjustes, equipo: vEquipo, ayuda: vAyuda
};
let ultima = null;
function route() {
  const [p, ...a] = location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  const misma = ultima === location.hash; ultima = location.hash; editando = false;
  header(!!p);
  try { (Object.hasOwn(RUTAS, p) ? RUTAS[p] : home)(...a); } catch (e) { console.error(e); pinta(`<div class="alert r">Ocurrió un error: ${esc(e.message)}</div><a class="btn big" href="#/">Volver al inicio</a>`); }
  if (!misma) scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if (!$('#modal').hidden) closeModal(); route(); });
let _rr;
function rerender() { clearTimeout(_rr); _rr = setTimeout(() => { if (editando || !$('#modal').hidden || (document.activeElement && document.activeElement.id === 'q')) return; const y = scrollY; route(); scrollTo(0, y); }, 120); }
const ir = h => { if (location.hash === h) route(); else location.hash = h; };
const volver = h => { history.length > 1 ? history.back() : ir(h); };

// Acciones de los botones: <button data-a="accion" data-id="...">
const A = {};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) { e.preventDefault(); A[b.dataset.a](b.dataset.id, b); } });

// ---------- INICIO ----------
function home() {
  const c = S.cfg, d = diasHasta(c.fecha), ls = lideres(), zs = zonas(), con = new Set(ls.map(l => l.zona)), conL = zs.filter(z => con.has(z.id)).length;
  const acts = DB.list('actividades'), abiertas = acts.filter(a => !avance(a).listo), comp = DB.list('compromisos').filter(x => !x.hecho);
  const cu = cumples().filter(x => x.dias <= 7), late = comp.filter(atrasado), prox = comp.filter(x => x.limite && diasHasta(x.limite) >= 0 && diasHasta(x.limite) <= 3);
  const deHoy = abiertas.filter(a => a.fecha && diasHasta(a.fecha) <= 0).sort(cmpFecha('fecha')), olv = olvidados();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let h = `<div class="hero">${fotoHtml('foto')}<div><div class="nom">${esc(c.candidato)}</div><div class="car">${esc(c.cargo)} de ${esc(c.municipio)} ${c.periodo ? '· ' + esc(c.periodo) : ''}</div>
    <div class="car small">${esc(c.partido)}</div>${c.lema ? `<div class="lema">“${esc(c.lema)}”</div>` : ''}</div></div>
  <div class="count"><div><b>${d == null ? '—' : d < 0 ? '✔' : num(d)}</b><span>${d < 0 ? 'elecciones pasaron' : 'días para votar'}</span></div>
    <div><b>${num(ls.length)}</b><span>líderes</span></div><div><b>${conL}/${zs.length}</b><span>barrios con líder</span></div></div>`;
  h += Cloud.tarjeta();
  h += cu.length ? tarjetaCumples(cu) : '';
  const tile = (href, ic, t, dd, col, n, tc) => `<a class="tile" href="${href}" style="background:${col};${tc ? `color:${tc}` : ''}"><span class="ic">${ic}</span>${n != null ? `<span class="num">${num(n)}</span>` : ''}<span>${t}<br><small>${dd}</small></span></a>`;
  h += `<div class="grid">
    ${tile('#/barrios', '🏘️', 'Barrios', 'Y veredas', C.zonas, zs.length)}${tile('#/lideres', '🧑‍🤝‍🧑', 'Líderes', 'Sus datos e historial', C.lideres, ls.length)}
    ${tile('#/compromisos', '🤝', 'Compromisos', 'Del candidato con ellos', C.compromisos, comp.length, '#2b2f00')}${tile('#/actividades', '✅', 'Actividades', 'Listas de chequeo', C.actividades, abiertas.length, '#3a1f00')}
    ${tile('#/enviar', '💬', 'Escribir a todos', 'Por WhatsApp', C.wa, null, '#063b1b')}${tile('#/cumples', '🎂', 'Cumpleaños', 'Para no olvidar ninguno', C.cumples, null)}
    ${tile('#/mensajes', '📝', 'Mensajes listos', 'Tus plantillas', C.mensajes, null)}${tile('#/informe', '📊', 'Informe', 'Para enviar y Excel', C.informe, null, '#00282e')}</div>`;
  const filas = [];
  if (S.cola) filas.push(`<a class="plain mini" href="#/cola"><span>💬</span><span class="grow"><b>Envío sin terminar</b><br><small class="muted">Vas en ${S.cola.i} de ${S.cola.ids.length}</small></span>›</a>`);
  late.sort(cmpFecha('limite')).concat(prox.sort(cmpFecha('limite'))).slice(0, 5).forEach(x => filas.push(`<a class="plain mini" href="#/compromisos"><span>🤝</span><span class="grow"><b>${esc(x.titulo)}</b><br><small class="muted">${esc((L(x.lider) || {}).nombre || '')}</small> <span class="chip ${atrasado(x) ? 'r' : 'y'}">${atrasado(x) ? 'Atrasado' : 'Vence ' + cuando(diasHasta(x.limite))}</span></span>›</a>`));
  deHoy.slice(0, 5).forEach(a => { const v = avance(a); filas.push(`<a class="plain mini" href="#/actividad/${esc(a.id)}"><span>${icoAct(a.tipo)}</span><span class="grow"><b>${esc(a.titulo)}</b><br><small class="muted">${v.ok} de ${v.tot} líderes · era para ${cuando(diasHasta(a.fecha))}</small></span>›</a>`); });
  if (olv.length) filas.push(`<a class="plain mini" href="#/lideres" data-a="verOlvidados"><span>📵</span><span class="grow"><b>${plural(olv.length, 'líder', 'líderes')} sin contacto</b><br><small class="muted">Hace 15 días o más que no les escribes ni los visitas</small></span>›</a>`);
  if (ls.length && conL < zs.length) filas.push(`<a class="plain mini" href="#/barrios" data-a="verSinLider"><span>🏘️</span><span class="grow"><b>${plural(zs.length - conL, 'barrio', 'barrios')} sin líder</b><br><small class="muted">Toca para ver dónde buscar</small></span>›</a>`);
  h += `<div class="card" style="margin-top:.9rem"><b>📌 Pendientes</b>${filas.length ? filas.join('') : `<p class="muted small" style="margin:.4rem 0 0">${ls.length ? 'Todo al día. 👏' : 'Empieza agregando tu primer líder.'}</p>${ls.length ? '' : `<a class="btn big" href="#/lider-f" style="background:${C.lideres};margin-top:.6rem">➕ Agregar líder</a>`}`}</div>`;
  if (!standalone) h += `<div class="card" style="border:3px dashed var(--main)"><b>📲 Instala la app en tu celular</b><p class="small muted" style="margin:.3rem 0 .6rem">Queda como un ícono más y abre sin internet.</p>${installEvt ? '<button class="btn big" data-a="instalar">Instalar ahora</button>' : '<a class="btn big" href="#/ayuda">Ver cómo instalarla</a>'}</div>`;
  pinta(h);
}
A.verOlvidados = () => { filtros.lid = 'olv'; ir('#/lideres'); };
A.verSinLider = () => { filtros.bar = 'sin'; ir('#/barrios'); };
A.instalar = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; route(); };

// ---------- CUMPLEAÑOS ----------
const filaCumple = x => `<div class="mini"><span class="grow"><a class="plain" href="#/lider/${esc(x.l.id)}"><b>${esc(x.l.nombre)}</b><br><small>${x.dias === 0 ? '¡Hoy!' : x.d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}${x.edad ? ` · cumple ${x.edad}` : ''}${x.l.felic === x.d.getFullYear() ? ' · ✅ ya felicitado' : ''}</small></a></span>${x.dias === 0 ? `<button class="btn sm wa" data-a="felicitar" data-id="${esc(x.l.id)}">🎉 Felicitar</button>` : ''}</div>`;
const tarjetaCumples = cu => `<div class="cumple"><b>🎂 ${cu[0].dias === 0 ? 'Hoy hay cumpleaños' : 'Cumpleaños de esta semana'}</b>${cu.map(filaCumple).join('')}</div>`;
A.felicitar = id => { const l = L(id), m = DB.get('mensajes', 'm-cumple'); if (!telOk(l.tel)) return toast('Revisa el celular de este líder.'); abrir(waUrl(l.tel, fill(m ? m.texto : PLANTILLAS[0][2], l))); DB.patch('lideres', id, { ultWa: Date.now(), felic: new Date().getFullYear() }); rerender(); };
function vCumples() {
  const cu = cumples(), sin = lideres().filter(l => !l.nac), g = [['🎉 Hoy', cu.filter(x => x.dias === 0)], ['📅 Próximos 7 días', cu.filter(x => x.dias > 0 && x.dias <= 7)], ['🗓️ Este mes que viene', cu.filter(x => x.dias > 7 && x.dias <= 31)], ['⏳ Más adelante', cu.filter(x => x.dias > 31)]];
  let h = band('🎂', 'Cumpleaños', C.cumples);
  h += g.filter(x => x[1].length).map(([t, a]) => `<div class="card"><b>${t}</b>${a.map(filaCumple).join('')}</div>`).join('') || vacio('🎂', 'Escribe la fecha de nacimiento en la ficha de cada líder y aquí saldrán en orden.');
  h += `<div class="card"><b>🔔 Que el celular te avise</b><p class="small muted">Lo más seguro es pasarlos a tu calendario. En la ficha de cada líder hay un botón que lo crea y se repite cada año.</p>
    ${'Notification' in window ? `<button class="btn big sec" data-a="activarAvisos">${Notification.permission === 'granted' ? '✅ Avisos activados' : '🔔 Activar avisos de esta app'}</button><p class="small muted" style="margin-bottom:0">En Android, con la app instalada, avisa cuando el celular lo permite. No es exacto; por eso el calendario es el respaldo.</p>` : ''}
    ${cu.length ? '<button class="btn big sec" data-a="ics" style="margin-top:.6rem">📆 Descargar todos para el calendario</button>' : ''}</div>`;
  if (sin.length) h += `<div class="card"><b>Sin fecha de cumpleaños (${sin.length})</b>${sin.slice(0, 30).map(l => `<a class="plain mini" href="#/lider-f/${esc(l.id)}"><span class="grow">${esc(l.nombre)}</span>✏️</a>`).join('')}</div>`;
  pinta(h);
}
A.activarAvisos = async () => {
  const p = await Notification.requestPermission(); if (p !== 'granted') return toast('No diste permiso. Puedes activarlo en los ajustes del celular.', 4500);
  await avisosCumple(true); toast('🔔 Avisos activados'); rerender();
};
async function avisosCumple(registrar) {
  try {
    await IDB.set('kv', 'cumples', lideres().filter(l => l.nac).map(l => ({ n: l.nombre, md: l.nac.slice(5) })));
    if (!('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return;
    const r = await navigator.serviceWorker.ready; if (r.active) r.active.postMessage('avisar');
    if (registrar && r.periodicSync) await r.periodicSync.register('cumples', { minInterval: 12 * 36e5 }).catch(() => { });
  } catch (e) { console.warn(e); }
}
const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
A.ics = () => {
  const ev = cumples().map(x => { const f = iso(x.d).replace(/-/g, ''); return `BEGIN:VEVENT\r\nUID:cumple-${x.l.id}@mislideres\r\nDTSTAMP:${f}T000000Z\r\nDTSTART:${f}T080000\r\nDURATION:PT30M\r\nRRULE:FREQ=YEARLY\r\nSUMMARY:${icsEsc('🎂 Cumpleaños de ' + x.l.nombre)}\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Cumpleaños\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT`; });
  descargar('cumpleanos-lideres.ics', 'text/calendar', `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Mis Lideres//ES\r\n${ev.join('\r\n')}\r\nEND:VCALENDAR\r\n`); toast('Descargado. Ábrelo para agregarlos a tu calendario.', 4500);
};
function gcal({ titulo, fecha, hora, lugar, notas, anual }) {
  const d = fecha.replace(/-/g, ''); let dates;
  if (hora) { const [h, m] = hora.split(':').map(Number), s = parseF(fecha); s.setHours(h, m); const e = new Date(s.valueOf() + (anual ? 18e5 : 36e5)); dates = `${d}T${p2(h)}${p2(m)}00/${iso(e).replace(/-/g, '')}T${p2(e.getHours())}${p2(e.getMinutes())}00`; }
  else { const e = parseF(fecha); e.setDate(e.getDate() + 1); dates = `${d}/${iso(e).replace(/-/g, '')}`; }
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titulo)}&dates=${dates}&ctz=America/Bogota${anual ? '&recur=RRULE:FREQ%3DYEARLY' : ''}&location=${encodeURIComponent(lugar || '')}&details=${encodeURIComponent(notas || '')}`;
}
A.calCumple = id => { const x = cumple(L(id)); abrir(gcal({ titulo: '🎂 Cumpleaños de ' + x.l.nombre, fecha: iso(x.d), hora: '08:00', anual: true, notas: 'Felicitar por WhatsApp: ' + x.l.tel })); };

// ---------- listas con buscador ----------
function chipsFil(k, ops) { return `<div class="fil">${ops.map(([v, t]) => `<button data-a="fil" data-id="${k}|${v}" class="${(filtros[k] || ops[0][0]) === v ? 'on' : ''}">${t}</button>`).join('')}</div>`; }
A.fil = v => { const [k, x] = v.split('|'); filtros[k] = x; route(); };
function buscador(txt, items, card) {
  // items: [{t: texto para buscar, x}] — vuelve a pintar solo la lista mientras se escribe
  setTimeout(() => { const q = $('#q'); if (q) q.oninput = () => { const s = norm(q.value); $('#lista').innerHTML = items.filter(i => i.t.includes(s)).map(i => card(i.x)).join('') || vacio('🔎', 'No encontré nada con ese nombre.'); }; });
  return `<input id="q" type="search" placeholder="${esc(txt)}" aria-label="${esc(txt)}">`;
}

// ---------- BARRIOS ----------
const cardBarrio = z => { const n = deZona(z.id).length; return `<a class="plain item" href="#/barrio/${esc(z.id)}" style="--c:${n ? C.zonas : '#C62828'}"><div class="tt">${z.tipo === 'Vereda' ? '🌳 Vereda ' : ''}${esc(z.nombre)}</div><span class="chip ${n ? 'g' : 'r'}">${n ? '🧑‍🤝‍🧑 ' + plural(n, 'líder', 'líderes') : '⚠️ Sin líder'}</span></a>`; };
function vBarrios() {
  const f = filtros.bar || 'todos', con = new Set(DB.list('lideres').map(l => l.zona)), all = zonas(), zs = all.filter(z => f === 'todos' || (f === 'con') === con.has(z.id)), n = all.filter(z => con.has(z.id)).length;
  pinta(`${band('🏘️', 'Barrios y veredas', C.zonas)}<div class="card"><div class="row"><b class="grow">Barrios con líder</b><b>${n} de ${all.length}</b></div><div class="bar" style="margin-top:.5rem"><i style="width:${pct(n, all.length)}%"></i></div></div>
  ${buscador('Buscar barrio…', zs.map(x => ({ t: norm(x.tipo + ' ' + x.nombre), x })), cardBarrio)}${chipsFil('bar', [['todos', `Todos (${all.length})`], ['sin', `⚠️ Sin líder (${all.length - n})`], ['con', `Con líder (${n})`]])}
  <div id="lista">${zs.map(cardBarrio).join('') || vacio('👏', 'No hay barrios en este grupo.')}</div><a class="btn fab" href="#/barrio-f" style="background:${C.zonas}">➕ Barrio</a>`);
}
function vBarrio(id) {
  const z = DB.get('zonas', id); if (!z) return ir('#/barrios'); const ls = deZona(id);
  pinta(`${band(z.tipo === 'Vereda' ? '🌳' : '🏘️', zNombre(id), C.zonas)}<div class="stat"><div><b>${ls.length}</b><span>líderes</span></div><div><b>${num(ls.reduce((s, l) => s + Number(l.votos || 0), 0))}</b><span>votos que prometen</span></div><div><b>${ls.filter(l => l.nac).length}</b><span>con cumpleaños</span></div></div>
  ${z.notas ? `<div class="card"><b>📝 Notas</b><div class="pre">${esc(z.notas)}</div></div>` : ''}
  <div class="row" style="margin-bottom:.8rem"><a class="btn grow" href="#/lider-f/nuevo/${esc(id)}" style="background:${C.lideres}">➕ Agregar líder aquí</a>${ls.length ? `<a class="btn wa grow" href="#/enviar/barrio/${esc(id)}">💬 Escribirles</a>` : ''}</div>
  ${ls.map(cardLider).join('') || vacio('🧑‍🤝‍🧑', 'Este barrio todavía no tiene líder.')}<a class="btn big sec" href="#/barrio-f/${esc(id)}">✏️ Editar barrio</a>`);
}

// ---------- formularios ----------
function campo(f, v) {
  v = v ?? ''; const l = `<span>${esc(f.l)}${f.req ? ' *' : ''}</span>`;
  if (f.type === 'textarea') return `<label class="f">${l}<textarea name="${f.k}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea></label>`;
  if (f.type === 'check') return `<label class="chk"><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''}><span>${esc(f.l)}</span></label>`;
  if (f.type === 'select') return `<label class="f">${l}<select name="${f.k}"><option value="">— Escoge —</option>${f.opts.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></label>`;
  if (f.type === 'seg') return `<div style="font-weight:700;margin-bottom:.3rem;font-size:.95rem">${esc(f.l)}</div><div class="seg" data-seg="${f.k}">${f.opts.map(([val, t]) => `<button type="button" data-v="${esc(val)}" class="${val === v ? 'on' : ''}">${esc(t)}</button>`).join('')}</div><input type="hidden" name="${f.k}" value="${esc(v)}">`;
  return `<label class="f">${l}<input name="${f.k}" type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="numeric" min="0"' : ''} ${f.max ? `max="${f.max}"` : ''} placeholder="${esc(f.ph || '')}" value="${esc(v)}"></label>`;
}
function formulario({ ic, t, c, tc, campos, x, extra = '', antes = '', guardar, borrar }) {
  editando = true;
  pinta(`${band(ic, t, c, tc)}${antes}<form id="frm" class="card" autocomplete="off" novalidate>${campos.map(f => campo(f, x[f.k])).join('')}${extra}<button class="btn big" type="submit" style="background:${c};color:${tc || '#fff'}">💾 Guardar</button>${borrar ? '<button class="btn big bad" type="button" id="del" style="margin-top:.6rem">🗑️ Borrar</button>' : ''}</form>`);
  $$('[data-seg]').forEach(g => g.onclick = e => { const b = e.target.closest('button'); if (!b) return; g.querySelectorAll('button').forEach(z => z.classList.toggle('on', z === b)); const i = $(`#frm [name="${g.dataset.seg}"]`); i.value = b.dataset.v; i.dispatchEvent(new Event('change', { bubbles: true })); });
  $('#frm').onsubmit = async e => {
    e.preventDefault(); const v = {};
    for (const f of campos) { const i = $(`#frm [name="${f.k}"]`); v[f.k] = f.type === 'check' ? i.checked : f.type === 'number' ? (i.value === '' ? '' : Math.max(0, Number(i.value) || 0)) : i.value.trim(); if (f.req && !v[f.k]) { i.focus(); return toast(f.type === 'check' ? 'Falta marcar la autorización del líder.' : 'Falta: ' + f.l, 3500); } }
    await guardar(v);
  };
  if (borrar) $('#del').onclick = borrar;
}
// Guarda solo los campos que cambiaron
function guardarCambios(col, x, v) { const p = {}; for (const k in v) if (JSON.stringify(v[k]) !== JSON.stringify(x[k])) p[k] = v[k]; if (Object.keys(p).length) DB.patch(col, x.id, p); }

function fBarrio(id) {
  const x = id ? DB.get('zonas', id) : { tipo: 'Barrio' }; if (!x) return ir('#/barrios');
  formulario({
    ic: '🏘️', t: id ? 'Editar barrio' : 'Nuevo barrio', c: C.zonas, x,
    campos: [{ k: 'nombre', l: 'Nombre', req: 1 }, { k: 'tipo', l: 'Tipo', type: 'seg', opts: [['Barrio', 'Barrio'], ['Vereda', 'Vereda']] }, { k: 'notas', l: 'Notas (necesidades, puntos de encuentro…)', type: 'textarea' }],
    guardar(v) {
      if (DB.list('zonas').some(z => z.id !== id && z.tipo === v.tipo && norm(z.nombre) === norm(v.nombre))) return toast('Ese barrio ya está en la lista.');
      if (id) guardarCambios('zonas', x, v); else DB.add('zonas', v);
      toast('Guardado ✅'); volver('#/barrios');
    },
    borrar: id && (async () => { const n = deZona(id).length; if (n) return toast(`Este barrio tiene ${plural(n, 'líder', 'líderes')}. Primero cámbialos de barrio.`, 4500); if (await ask(`¿Borrar ${x.nombre}?`)) { DB.del('zonas', id); ir('#/barrios'); } })
  });
}

// ---------- LÍDERES ----------
const cardLider = l => {
  const s = semaforo(l), c = cumple(l), comp = DB.list('compromisos').filter(x => x.lider === l.id && !x.hecho).length, fal = leFalta(l);
  return `<div class="item" style="--c:${C.lideres}"><a class="plain" href="#/lider/${esc(l.id)}"><div class="tt">${s.c ? `<span class="dot ${s.c}" role="img" aria-label="${esc(s.t)}"></span> ` : ''}${esc(l.nombre)}</div><div class="small muted">${esc([zNombre(l.zona) || 'Sin barrio', l.tipo].filter(Boolean).join(' · '))}</div>
  ${c && c.dias <= 7 ? `<span class="chip r">🎂 Cumple ${cuando(c.dias)}</span>` : ''}${comp ? `<span class="chip y">🤝 ${plural(comp, 'compromiso', 'compromisos')}</span>` : ''}${l.votos ? `<span class="chip g">🎯 ${num(l.votos)} votos</span>` : ''}${fal.length ? `<span class="chip">Falta: ${esc(fal.join(', '))}</span>` : ''}</a>
  <div class="acts"><button class="btn sm wa" data-a="wa" data-id="${esc(l.id)}">💬 WhatsApp</button><a class="btn sm sec" href="tel:${esc(String(l.tel).replace(/[^\d+]/g, ''))}">📞 Llamar</a></div></div>`;
};
function vLideres() {
  const f = filtros.lid || 'todos', zf = filtros.lidZ || '', all = lideres(), olv = new Set(olvidados().map(l => l.id));
  const ls = all.filter(l => (!zf || l.zona === zf) && (f === 'todos' || (f === 'olv' ? olv.has(l.id) : f === 'inc' ? leFalta(l).length : semaforo(l).c === f)));
  const imp = pendientesCP(), zs = zonas().filter(z => all.some(l => l.zona === z.id));
  pinta(`${band('🧑‍🤝‍🧑', 'Líderes', C.lideres)}${imp.length ? `<div class="card"><b>📥 En CampañaPro tienes ${plural(imp.length, 'líder', 'líderes')} más</b><button class="btn big sec" data-a="importar" style="margin-top:.6rem">Traerlos aquí</button></div>` : ''}
  ${all.length ? `${buscador('Buscar por nombre, barrio o celular…', ls.map(x => ({ t: norm([x.nombre, zNombre(x.zona), x.tel, x.tipo].join(' ')), x })), cardLider)}
  ${chipsFil('lid', [['todos', `Todos (${all.length})`], ['g', '🟢 Cumplen'], ['y', '🟡 Regular'], ['r', '🔴 Quedados'], ['olv', '📵 Sin contacto'], ['inc', '📝 Datos incompletos']])}
  <select id="zf" aria-label="Filtrar por barrio" style="margin-bottom:.8rem"><option value="">Todos los barrios</option>${zs.map(z => `<option value="${esc(z.id)}" ${z.id === zf ? 'selected' : ''}>${esc(zNombre(z.id))}</option>`).join('')}</select>` : ''}
  <div id="lista">${ls.map(cardLider).join('') || vacio('🧑‍🤝‍🧑', all.length ? 'No hay líderes en este grupo.' : 'Todavía no hay líderes. Toca “➕ Líder” para agregar el primero.')}</div><a class="btn fab" href="#/lider-f" style="background:${C.lideres}">➕ Líder</a>`);
  if ($('#zf')) $('#zf').onchange = e => { filtros.lidZ = e.target.value; route(); };
}
let borrador = null;
function fLider(id, zona) {
  if (id === 'nuevo') id = ''; const x = id ? L(id) : Object.assign({ zona: zona || '' }, borrador); borrador = null; if (!x) return ir('#/lideres');
  formulario({
    ic: '🧑‍🤝‍🧑', t: id ? 'Editar líder' : 'Nuevo líder', c: C.lideres, x,
    antes: !id && navigator.contacts && navigator.contacts.select ? '<button class="btn big sec" data-a="contacto" style="margin-bottom:.8rem">📇 Traer de mis contactos</button>' : '',
    campos: [{ k: 'nombre', l: 'Nombre completo', req: 1 }, { k: 'tel', l: 'Celular (WhatsApp)', type: 'tel', req: 1, ph: '300 123 4567' }, { k: 'zona', l: 'Barrio o vereda', type: 'select', req: 1, opts: zonas().map(z => [z.id, zNombre(z.id)]) },
    { k: 'nac', l: 'Fecha de nacimiento (para recordarte su cumpleaños)', type: 'date', max: hoy() }, { k: 'dir', l: 'Dirección' }, { k: 'tipo', l: 'Tipo de líder', type: 'select', opts: TIPOS_L }, { k: 'votos', l: 'Votos que promete', type: 'number' },
    { k: 'notas', l: 'Notas (familia, gustos, talla de camiseta…)', type: 'textarea' }, { k: 'autoriza', l: 'El líder AUTORIZÓ guardar sus datos para la campaña (Ley 1581 de 2012).', type: 'check', req: 1 }],
    guardar(v) {
      if (!telOk(v.tel)) { $('#frm [name=tel]').focus(); return toast('Revisa el celular: deben ser 10 números y empezar por 3.', 4000); }
      const rep = DB.list('lideres').find(l => l.id !== id && telWa(l.tel) === telWa(v.tel)); if (rep) return toast(`Ese celular ya lo tiene ${rep.nombre}.`, 4000);
      if (id) guardarCambios('lideres', x, v); else id = DB.add('lideres', v).id;
      avisosCumple(); toast('Guardado ✅'); history.replaceState(null, '', '#/lider/' + id); route();
    },
    borrar: id && (async () => { if (await ask(`¿Borrar a ${x.nombre}? También se borran su historial, sus compromisos y sus chequeos. No se puede deshacer.`)) { borrarLider(id); toast('Borrado'); ir('#/lideres'); } })
  });
}
function borrarLider(id) {
  DB.list('actividades').forEach(a => { const e = (a.lid || {})[id]; if (!e) return; if (e.foto) borrarFoto(a.id, id); DB.patch('actividades', a.id, { ['lid.' + id]: DEL }); });
  ['compromisos', 'notas'].forEach(c => DB.list(c).filter(x => x.lider === id).forEach(x => DB.del(c, x.id)));
  DB.del('lideres', id); avisosCumple();
}
A.contacto = async () => { try { const [c] = await navigator.contacts.select(['name', 'tel']); if (!c) return; const f = $('#frm'); if (c.name && c.name[0]) f.nombre.value = c.name[0]; if (c.tel && c.tel[0]) f.tel.value = c.tel[0].replace(/^\+57/, '').trim(); } catch (e) { toast('No se pudo abrir los contactos.'); } };

// Traer líderes de CampañaPro (solo lectura: nunca se escribe en esa app)
function datosCP() { try { return (JSON.parse(localStorage.getItem('campanapro_web_v1')) || {}).data || {}; } catch (e) { return {}; } }
function pendientesCP() { const t = new Set(DB.list('lideres').map(l => telWa(l.tel))); return (datosCP().lideres || []).filter(l => l && l.nombre && telOk(l.tel) && !t.has(telWa(l.tel))); }
A.importar = () => {
  const p = pendientesCP();
  openModal(`<h2 style="margin-top:0">📥 Traer ${plural(p.length, 'líder', 'líderes')}</h2><p>${esc(p.map(l => l.nombre).slice(0, 12).join(', '))}${p.length > 12 ? '…' : ''}</p><p class="small muted">Se copian. En CampañaPro no cambia nada.</p><label class="chk"><input type="checkbox" id="impOk"><span>Estos líderes autorizaron guardar sus datos (Ley 1581).</span></label><button class="btn big" id="impGo" style="background:${C.lideres}">Traerlos</button>`);
  $('#impGo').onclick = () => {
    if (!$('#impOk').checked) return toast('Falta marcar la autorización.');
    p.forEach(l => {
      const n = norm(l.zona).replace(/^vereda /, ''); let z = n && DB.list('zonas').find(q => norm(q.nombre) === n); if (n && !z) z = DB.add('zonas', { nombre: String(l.zona).trim(), tipo: 'Barrio', notas: '' });
      DB.add('lideres', { nombre: l.nombre, tel: l.tel, zona: z ? z.id : '', nac: '', dir: '', tipo: TIPOS_L.includes(l.tipo) ? l.tipo : '', votos: Number(l.prometidos) || '', notas: l.notas || '', autoriza: true });
    });
    closeModal(); toast(`Listo: ${plural(p.length, 'líder copiado', 'líderes copiados')} ✅`); route();
  };
};

function vLider(id) {
  const l = L(id); if (!l) return ir('#/lideres'); const s = semaforo(l), c = cumple(l), comp = DB.list('compromisos').filter(x => x.lider === id).sort((a, b) => (!!a.hecho - !!b.hecho) || cmpFecha('limite')(a, b)), acts = DB.list('actividades').filter(a => (a.lid || {})[id]), uc = contacto(l);
  const hist = DB.list('notas').filter(n => n.lider === id).map(n => ({ f: (parseF(n.fecha) || 0).valueOf(), ic: { Visita: '🚶', Llamada: '📞', Reunión: '🤝', Entrega: '🎁' }[n.tipo] || '📝', t: n.tipo, d: n.texto, id: n.id }))
    .concat(comp.filter(x => x.hecho).map(x => ({ f: x.hechoAt || x.upd, ic: '🤝', t: 'Compromiso cumplido', d: x.titulo })), acts.filter(a => a.lid[id].ok).map(a => ({ f: a.lid[id].at, ic: icoAct(a.tipo), t: a.titulo, d: [a.lid[id].cant && 'Cantidad: ' + a.lid[id].cant, a.lid[id].nota].filter(Boolean).join(' · '), act: a.id, foto: a.lid[id].foto }))).sort((a, b) => b.f - a.f);
  const dato = (t, v) => v ? `<div class="mini"><span class="muted small" style="width:7.2rem;flex:none">${t}</span><span class="grow">${esc(v)}</span></div>` : '';
  pinta(`${band('👤', l.nombre, C.lideres)}<div class="row" style="margin-bottom:.8rem"><button class="btn wa grow" data-a="wa" data-id="${esc(id)}">💬 WhatsApp</button><a class="btn sec grow" href="tel:${esc(String(l.tel).replace(/[^\d+]/g, ''))}">📞 Llamar</a></div>
  ${c && c.dias === 0 ? tarjetaCumples([c]) : ''}
  <div class="card"><div style="margin-bottom:.4rem"><span class="dot ${s.c}"></span> <b>${esc(s.t)}</b></div>${dato('Celular', l.tel)}${dato('Barrio', zNombre(l.zona))}${dato('Dirección', l.dir)}${c ? dato('Cumpleaños', `${c.d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })} (${cuando(c.dias)})`) : ''}${dato('Tipo', l.tipo)}${dato('Votos', l.votos && num(l.votos) + ' que promete')}${dato('Último contacto', uc ? fechaTs(uc) : 'Ninguno todavía')}${dato('Notas', l.notas)}
    ${leFalta(l).length ? `<span class="chip y">Falta: ${esc(leFalta(l).join(', '))}</span>` : ''}
    <div class="acts row" style="margin-top:.7rem"><a class="btn sm sec" href="#/lider-f/${esc(id)}">✏️ Editar</a>${c ? `<button class="btn sm sec" data-a="calCumple" data-id="${esc(id)}">🎂 Cumpleaños a mi calendario</button>` : ''}</div></div>
  <div class="sub"><span>🤝 Compromisos del candidato</span><a class="btn sm" href="#/compromiso-f/nuevo/${esc(id)}" style="background:${C.compromisos};color:#2b2f00">➕</a></div>${comp.map(x => cardComp(x, true)).join('') || '<p class="muted small">Sin compromisos.</p>'}
  <div class="sub"><span>✅ Listas de chequeo</span></div>${acts.length ? `<div class="card">${acts.map(a => `<a class="plain mini" href="#/actividad/${esc(a.id)}"><span>${icoAct(a.tipo)}</span><span class="grow">${esc(a.titulo)}</span><span class="chip ${a.lid[id].ok ? 'g' : 'y'}">${a.lid[id].ok ? '✔ Listo' : 'Pendiente'}</span></a>`).join('')}</div>` : '<p class="muted small">No está en ninguna lista.</p>'}
  <div class="sub"><span>🕘 Historial</span><button class="btn sm" data-a="nota" data-id="${esc(id)}" style="background:${C.lideres}">➕ Anotar</button></div>${hist.length ? `<div class="card">${hist.map(x => `<div class="mini"><span>${x.ic}</span><span class="grow"><b>${esc(x.t)}</b>${x.d ? ' · ' + esc(x.d) : ''}<br><small class="muted">${fechaTs(x.f)}</small></span>${x.foto ? `<button class="btn sm sec" data-a="verFoto" data-id="${esc(x.act)}|${esc(id)}" aria-label="Ver foto">📷</button>` : ''}${x.id ? `<button class="btn sm sec" data-a="delNota" data-id="${esc(x.id)}" aria-label="Borrar">🗑️</button>` : ''}</div>`).join('')}</div>` : '<p class="muted small">Anota aquí visitas, llamadas y reuniones.</p>'}`);
}
A.nota = id => {
  openModal(`<h2 style="margin-top:0">📝 Anotar en el historial</h2><div class="seg" id="nt">${['Visita', 'Llamada', 'Reunión', 'Entrega', 'Otro'].map((t, i) => `<button type="button" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div><label class="f"><span>Fecha</span><input type="date" id="nf" value="${hoy()}" max="${hoy()}"></label><label class="f"><span>¿Qué pasó?</span><textarea id="nx"></textarea></label><button class="btn big" id="ng" style="background:${C.lideres}">💾 Guardar</button>`);
  $('#nt').onclick = e => { const b = e.target.closest('button'); if (b) $$('#nt button').forEach(z => z.classList.toggle('on', z === b)); };
  $('#ng').onclick = () => { DB.add('notas', { lider: id, tipo: $('#nt .on').textContent, fecha: $('#nf').value || hoy(), texto: $('#nx').value.trim() }); closeModal(); toast('Anotado ✅'); };
};
A.delNota = async id => { if (await ask('¿Borrar esta nota del historial?')) { DB.del('notas', id); rerender(); } };
// WhatsApp a un líder: escoger plantilla o escribir
A.wa = (id, b, act) => {
  const l = L(id); if (!telOk(l.tel)) return toast('Revisa el celular de este líder.');
  const ms = DB.list('mensajes');
  openModal(`<h2 style="margin-top:0">💬 ${esc(l.nombre)}</h2><label class="f"><span>Mensaje listo</span><select id="wm"><option value="">Escribir uno nuevo</option>${ms.map(m => `<option value="${esc(m.id)}">${esc(m.titulo)}</option>`).join('')}</select></label><label class="f"><span>Texto</span><textarea id="wt" placeholder="Puedes dejarlo vacío y escribir en WhatsApp"></textarea></label><button class="btn big wa" id="wg">Abrir WhatsApp</button>`);
  const poner = () => { const m = DB.get('mensajes', $('#wm').value); $('#wt').value = m ? fill(m.texto, l, act) : ''; }; $('#wm').onchange = poner; if (act) { $('#wm').value = act.quien === 'lider' ? 'm-recuerda' : 'm-entrega'; poner(); }
  $('#wg').onclick = () => { const t = $('#wt').value; if (t.includes('___')) return toast('Completa los espacios “___” antes de enviar.', 3500); abrir(waUrl(l.tel, t)); DB.patch('lideres', id, { ultWa: Date.now() }); closeModal(); };
};

// ---------- COMPROMISOS (del candidato con cada líder) ----------
const cardComp = (x, corto) => {
  const l = L(x.lider), d = x.limite ? diasHasta(x.limite) : null;
  return `<div class="item ${x.hecho ? 'done' : ''}" style="--c:${atrasado(x) ? '#C62828' : C.compromisos}"><div class="tt">${esc(x.titulo)}</div>${corto ? '' : `<div class="small muted">Con ${l ? esc(l.nombre) + ' · ' + esc(zNombre(l.zona)) : '—'}</div>`}${x.notas ? `<div class="small">${esc(x.notas)}</div>` : ''}
  ${x.hecho ? `<span class="chip g">✔ Cumplido${x.hechoAt ? ' el ' + fechaTs(x.hechoAt) : ''}</span>` : d == null ? '<span class="chip">Sin fecha</span>' : `<span class="chip ${d < 0 ? 'r' : d <= 3 ? 'y' : 'b'}">${d < 0 ? '⚠️ Atrasado: ' : ''}${esc(fechaBonita(x.limite))} (${cuando(d)})</span>`}
  <div class="acts"><button class="btn sm ${x.hecho ? 'sec' : 'ok'}" data-a="cumplir" data-id="${esc(x.id)}">${x.hecho ? '↩️ Reabrir' : '✔️ Cumplido'}</button>${!x.hecho && x.limite ? `<button class="btn sm sec" data-a="calComp" data-id="${esc(x.id)}">📆 Calendario</button>` : ''}<a class="btn sm sec" href="#/compromiso-f/${esc(x.id)}">✏️ Editar</a></div></div>`;
};
A.cumplir = id => { const x = DB.get('compromisos', id); DB.patch('compromisos', id, x.hecho ? { hecho: false, hechoAt: DEL } : { hecho: true, hechoAt: Date.now() }); rerender(); };
A.calComp = id => { const x = DB.get('compromisos', id), l = L(x.lider); abrir(gcal({ titulo: `🤝 ${x.titulo}${l ? ' (' + l.nombre + ')' : ''}`, fecha: x.limite, hora: '08:00', notas: x.notas })); };
function vCompromisos() {
  const f = filtros.com || 'pen', all = DB.list('compromisos'), g = { pen: all.filter(x => !x.hecho), late: all.filter(atrasado), ok: all.filter(x => x.hecho) }, xs = g[f].slice().sort(f === 'ok' ? (a, b) => (b.hechoAt || 0) - (a.hechoAt || 0) : cmpFecha('limite'));
  pinta(`${band('🤝', 'Compromisos', C.compromisos, '#2b2f00')}<p class="muted small">Lo que ${esc(S.cfg.candidato)} se comprometió a hacer con cada líder.</p>${chipsFil('com', [['pen', `Pendientes (${g.pen.length})`], ['late', `⚠️ Atrasados (${g.late.length})`], ['ok', `Cumplidos (${g.ok.length})`]])}
  ${xs.map(x => cardComp(x)).join('') || vacio('🤝', f === 'pen' ? 'No hay compromisos pendientes.' : 'Nada por aquí.')}<a class="btn fab" href="#/compromiso-f" style="background:${C.compromisos};color:#2b2f00">➕ Compromiso</a>`);
}
function fCompromiso(id, lid) {
  if (id === 'nuevo') id = ''; const x = id ? DB.get('compromisos', id) : { lider: lid || '' }; if (!x) return ir('#/compromisos');
  if (!lideres().length) { toast('Primero agrega un líder.'); return ir('#/lider-f'); }
  formulario({
    ic: '🤝', t: id ? 'Editar compromiso' : 'Nuevo compromiso', c: C.compromisos, tc: '#2b2f00', x,
    campos: [{ k: 'lider', l: '¿Con qué líder?', type: 'select', req: 1, opts: lideres().map(l => [l.id, `${l.nombre} (${zNombre(l.zona) || 'sin barrio'})`]) }, { k: 'titulo', l: '¿A qué se comprometió el candidato?', req: 1 }, { k: 'limite', l: '¿Para cuándo?', type: 'date' }, { k: 'notas', l: 'Detalles', type: 'textarea' }],
    guardar(v) { if (id) guardarCambios('compromisos', x, v); else DB.add('compromisos', Object.assign(v, { hecho: false })); toast('Guardado ✅'); volver('#/compromisos'); },
    borrar: id && (async () => { if (await ask('¿Borrar este compromiso?')) { DB.del('compromisos', id); volver('#/compromisos'); } })
  });
}

// ---------- ACTIVIDADES (listas de chequeo) ----------
const cardAct = a => { const v = avance(a), d = a.fecha ? diasHasta(a.fecha) : null; return `<a class="plain item" href="#/actividad/${esc(a.id)}" style="--c:${v.listo ? '#2E7D32' : C.actividades}"><div class="tt">${icoAct(a.tipo)} ${esc(a.titulo)}</div><div class="bar" style="margin:.5rem 0 .3rem"><i style="width:${pct(v.ok, v.tot)}%"></i></div><span class="chip ${v.listo ? 'g' : 'b'}">${v.ok} de ${v.tot} líderes · ${pct(v.ok, v.tot)}%</span>${d != null ? `<span class="chip ${!v.listo && d < 0 ? 'r' : ''}">📅 ${esc(fechaBonita(a.fecha))}</span>` : ''}${v.ptot ? `<span class="chip">Pasos ${v.pok}/${v.ptot}</span>` : ''}</a>`; };
function vActividades() {
  const f = filtros.act || 'abi', all = DB.list('actividades').slice().sort((a, b) => cmpFecha('fecha')(a, b) || b.creado - a.creado), ab = all.filter(a => !avance(a).listo), ok = all.filter(a => avance(a).listo), xs = f === 'abi' ? ab : ok.slice().reverse();
  pinta(`${band('✅', 'Actividades', C.actividades, '#3a1f00')}<p class="muted small">Crea una lista, por ejemplo “Regalos”. Salen todos tus líderes y vas chequeando a quién ya le entregaste.</p>${chipsFil('act', [['abi', `En curso (${ab.length})`], ['ok', `Terminadas (${ok.length})`]])}${xs.map(cardAct).join('') || vacio('📋', f === 'abi' ? 'No hay listas en curso.' : 'Todavía no hay listas terminadas.')}<a class="btn fab" href="#/actividad-f" style="background:${C.actividades};color:#3a1f00">➕ Nueva lista</a>`);
}
function fActividad(id, dup) {
  const base = dup ? DB.get('actividades', dup) : null; if (id === 'nuevo') id = '';
  const x = id ? DB.get('actividades', id) : base ? { titulo: base.titulo + ' (copia)', tipo: base.tipo, quien: base.quien, lugar: base.lugar, notas: base.notas } : { tipo: 'Regalo', quien: 'yo' }; if (!x) return ir('#/actividades');
  const ls = lideres(); if (!ls.length) { toast('Primero agrega un líder.'); return ir('#/lider-f'); }
  const sel = new Set(id ? Object.keys(x.lid || {}) : base ? Object.keys(base.lid || {}) : ls.map(l => l.id)), pasos = Object.entries((id ? x : base || {}).pasos || {}).sort((a, b) => a[1].o - b[1].o);
  formulario({
    ic: '✅', t: id ? 'Editar lista' : 'Nueva lista', c: C.actividades, tc: '#3a1f00', x,
    campos: [{ k: 'titulo', l: 'Nombre de la lista', req: 1, ph: 'Ejemplo: Regalos' }, { k: 'tipo', l: '¿Qué es?', type: 'seg', opts: TIPOS_A.map(([i, t]) => [t, i + ' ' + t]) }, { k: 'quien', l: '¿Qué vas a chequear?', type: 'seg', opts: [['yo', '🎁 A quién ya le entregué'], ['lider', '🙋 Qué líder ya cumplió']] },
    { k: 'fecha', l: 'Fecha límite', type: 'date' }, { k: 'hora', l: 'Hora', type: 'time' }, { k: 'lugar', l: 'Lugar' }, { k: 'notas', l: 'Detalles', type: 'textarea' }],
    extra: `<div style="font-weight:700;margin-bottom:.3rem">Líderes en la lista: <span id="nsel">${sel.size}</span></div><div class="row" style="margin-bottom:.5rem"><button type="button" class="btn sm sec" id="pAll">✔ Todos</button><button type="button" class="btn sm sec" id="pNo">✖ Ninguno</button><select id="pZ" aria-label="Agregar un barrio"><option value="">+ Agregar un barrio</option>${zonas().filter(z => ls.some(l => l.zona === z.id)).map(z => `<option value="${esc(z.id)}">${esc(zNombre(z.id))}</option>`).join('')}</select></div>
      <div class="pick">${ls.map(l => `<label><input type="checkbox" data-l="${esc(l.id)}" data-z="${esc(l.zona)}" ${sel.has(l.id) ? 'checked' : ''}><span>${esc(l.nombre)} <small class="muted">${esc(zNombre(l.zona))}</small></span></label>`).join('')}</div>
      <label class="f"><span>Pasos para prepararla (opcional, uno por renglón)</span><textarea id="pasos" placeholder="Comprar los regalos&#10;Empacarlos">${esc(pasos.map(p => p[1].t).join('\n'))}</textarea></label>`,
    async guardar(v) {
      const ids = $$('[data-l]:checked').map(i => i.dataset.l); if (!ids.length) return toast('Escoge al menos un líder.');
      const ps = $('#pasos').value.split('\n').map(t => t.trim()).filter(Boolean);
      if (!id) { const lid = {}, pasosN = {}; ids.forEach(i => lid[i] = { ok: false }); ps.forEach((t, o) => pasosN[newId() + o] = { t, o, ok: false }); id = DB.add('actividades', Object.assign(v, { lid, pasos: pasosN })).id; }
      else {
        const act = DB.get('actividades', id); if (!act) return ir('#/actividades'); const p = {}, ya = Object.keys(act.lid || {}).filter(L), fuera = ya.filter(i => !ids.includes(i));
        if (fuera.some(i => act.lid[i].ok) && !await ask('Vas a quitar líderes que ya estaban chequeados. Se pierde ese chequeo.', 'Sí, quitarlos')) return;
        ids.filter(i => !(act.lid || {})[i]).forEach(i => p['lid.' + i] = { ok: false }); fuera.forEach(i => { if (act.lid[i].foto) borrarFoto(id, i); p['lid.' + i] = DEL; });
        const quedan = new Set(); ps.forEach((t, o) => { const e = Object.entries(act.pasos || {}).find(([k, q]) => q.t === t && !quedan.has(k)); if (e) { quedan.add(e[0]); if (e[1].o !== o) p[`pasos.${e[0]}.o`] = o; } else p['pasos.' + newId() + o] = { t, o, ok: false }; });
        Object.keys(act.pasos || {}).filter(k => !quedan.has(k)).forEach(k => p['pasos.' + k] = DEL);
        guardarCambios('actividades', act, v); if (Object.keys(p).length) DB.patch('actividades', id, p);
      }
      toast('Guardado ✅'); history.replaceState(null, '', '#/actividad/' + id); route();
    },
    borrar: id && (async () => { if (await ask(`¿Borrar la lista “${x.titulo}” con todos sus chequeos?`)) { Object.entries(x.lid || {}).forEach(([l, e]) => e.foto && borrarFoto(id, l)); DB.del('actividades', id); ir('#/actividades'); } })
  });
  const cnt = () => $('#nsel').textContent = $$('[data-l]:checked').length, todos = v => { $$('[data-l]').forEach(i => i.checked = v); cnt(); };
  $('.pick').onchange = cnt; $('#pAll').onclick = () => todos(true); $('#pNo').onclick = () => todos(false);
  $('#pZ').onchange = e => { $$('[data-l]').forEach(i => { if (i.dataset.z === e.target.value) i.checked = true; }); e.target.value = ''; cnt(); };
  if (!id && !base) $('#frm [name=tipo]').addEventListener('change', e => { const q = ['Reunión', 'Recorrido'].includes(e.target.value) ? 'lider' : 'yo', b = $(`[data-seg=quien] [data-v=${q}]`); if (!b.classList.contains('on')) b.click(); });
}
const verbo = a => a.quien === 'lider' ? 'Cumplió' : 'Entregado';
function vActividad(id) {
  const a = DB.get('actividades', id); if (!a) return ir('#/actividades');
  const v = avance(a), f = filtros.chk || 'todos', es = entradas(a).map(([i, e]) => ({ l: L(i), e })).sort((x, y) => porNombre(x.l, y.l)), ver = es.filter(x => f === 'todos' || (f === 'ok') === !!x.e.ok);
  const nuevos = lideres().filter(l => !(a.lid || {})[l.id] && (l.creado || 0) > (a.creado || 0)), pasos = Object.entries(a.pasos || {}).sort((x, y) => x[1].o - y[1].o);
  const fila = ({ l, e }) => `<div class="ck ${e.ok ? 'on' : ''}"><button class="main" data-a="chk" data-id="${esc(id)}|${esc(l.id)}" aria-pressed="${!!e.ok}"><span class="box">✓</span><span style="min-width:0"><b>${esc(l.nombre)}</b><small>${esc([zNombre(l.zona), e.ok && `${verbo(a)} ${fechaTs(e.at)}${e.por ? ' por ' + primer(e.por) : ''}`, e.cant && 'Cant. ' + e.cant, e.nota].filter(Boolean).join(' · '))}${e.foto ? ' 📷' : ''}</small></span></button><button class="more" data-a="detalle" data-id="${esc(id)}|${esc(l.id)}" aria-label="Más opciones de ${esc(l.nombre)}">⋯</button></div>`;
  pinta(`${band(icoAct(a.tipo), a.titulo, C.actividades, '#3a1f00')}<div class="card"><div class="row"><b class="grow">${v.listo ? '🎉 ¡Lista completa!' : `Faltan ${v.tot - v.ok} de ${v.tot}`}</b><b>${pct(v.ok, v.tot)}%</b></div><div class="bar" style="margin:.5rem 0"><i style="width:${pct(v.ok, v.tot)}%"></i></div>${a.fecha || a.lugar ? `<div class="small muted">${a.fecha ? '📅 ' + esc(fechaBonita(a.fecha)) + (a.hora ? ' ' + esc(a.hora) : '') : ''} ${a.lugar ? '📍 ' + esc(a.lugar) : ''}</div>` : ''}${a.notas ? `<div class="pre">${esc(a.notas)}</div>` : ''}
    <div class="acts row" style="margin-top:.6rem">${v.ok < v.tot ? `<a class="btn sm wa" href="#/enviar/act/${esc(id)}">💬 Escribir a los que faltan</a>` : ''}<button class="btn sm wa" data-a="compAct" data-id="${esc(id)}">📤 Enviar avance</button>${a.fecha ? `<button class="btn sm sec" data-a="calAct" data-id="${esc(id)}">📆 Calendario</button>` : ''}<a class="btn sm sec" href="#/actividad-f/${esc(id)}">✏️ Editar</a><a class="btn sm sec" href="#/actividad-f/nuevo/${esc(id)}">📄 Duplicar</a></div></div>
  ${nuevos.length ? `<div class="alert b small">Hay ${plural(nuevos.length, 'líder nuevo que no está', 'líderes nuevos que no están')} en esta lista. <button class="btn sm" data-a="sumar" data-id="${esc(id)}" style="background:#1565C0">Agregar</button></div>` : ''}
  ${pasos.length ? `<div class="sub"><span>🧰 Preparación</span><span class="chip">${v.pok}/${v.ptot}</span></div>${pasos.map(([k, p]) => `<div class="ck ${p.ok ? 'on' : ''}"><button class="main" data-a="paso" data-id="${esc(id)}|${esc(k)}" aria-pressed="${!!p.ok}"><span class="box">✓</span><b>${esc(p.t)}</b></button></div>`).join('')}` : ''}
  <div class="sub"><span>🧑‍🤝‍🧑 Líderes</span></div>${chipsFil('chk', [['todos', `Todos (${v.tot})`], ['no', `Faltan (${v.tot - v.ok})`], ['ok', `${a.quien === 'lider' ? 'Cumplieron' : 'Entregados'} (${v.ok})`]])}${buscador('Buscar líder…', ver.map(x => ({ t: norm(x.l.nombre + ' ' + zNombre(x.l.zona)), x })), fila)}<div id="lista" style="margin-top:.7rem">${ver.map(fila).join('') || vacio('👏', 'No hay nadie en este grupo.')}</div>`);
}
const yo = () => (Cloud.user && Cloud.user.displayName) || '';
A.chk = (k, b) => {
  const [a, l] = k.split('|'), e = DB.get('actividades', a).lid[l], on = !e.ok;
  DB.patch('actividades', a, on ? { [`lid.${l}.ok`]: true, [`lid.${l}.at`]: Date.now(), [`lid.${l}.por`]: yo() } : { [`lid.${l}.ok`]: false, [`lid.${l}.at`]: DEL, [`lid.${l}.por`]: DEL });
  const q = $('#q'), txt = q ? q.value : '', y = scrollY; if (navigator.vibrate && on) navigator.vibrate(30);
  route(); if (txt) setTimeout(() => { $('#q').value = txt; $('#q').oninput(); }); scrollTo(0, y);
  if (on && avance(DB.get('actividades', a)).listo) toast('🎉 ¡Lista completa!');
};
A.paso = k => { const [a, p] = k.split('|'); DB.patch('actividades', a, { [`pasos.${p}.ok`]: !DB.get('actividades', a).pasos[p].ok }); const y = scrollY; route(); scrollTo(0, y); };
A.sumar = id => { const a = DB.get('actividades', id), p = {}; lideres().filter(l => !(a.lid || {})[l.id]).forEach(l => p['lid.' + l.id] = { ok: false }); DB.patch('actividades', id, p); route(); };
A.calAct = id => abrir(gcal(DB.get('actividades', id)));
A.compAct = id => { const a = DB.get('actividades', id), v = avance(a), es = entradas(a).map(([i, e]) => ({ n: L(i).nombre, ok: e.ok })).sort((x, y) => x.n.localeCompare(y.n, 'es')), lin = (t, xs) => xs.length ? `\n\n*${t}:*\n` + xs.slice(0, 80).map(x => '• ' + x.n).join('\n') + (xs.length > 80 ? `\n… y ${xs.length - 80} más` : '') : ''; waShare(`${icoAct(a.tipo)} *${a.titulo}*\n✅ ${v.ok} de ${v.tot} (${pct(v.ok, v.tot)}%)${lin('Listos', es.filter(x => x.ok))}${lin('Faltan', es.filter(x => !x.ok))}`); };
A.detalle = k => {
  const [aid, lid] = k.split('|'), a = DB.get('actividades', aid), l = L(lid), e = a.lid[lid];
  openModal(`<h2 style="margin-top:0">${esc(l.nombre)}</h2><label class="f"><span>Cantidad</span><input type="number" min="0" inputmode="numeric" id="dc" value="${esc(e.cant || '')}"></label><label class="f"><span>Nota</span><input id="dn" value="${esc(e.nota || '')}" placeholder="Ejemplo: lo recibió la hija"></label><button class="btn big" id="dg" style="background:${C.actividades};color:#3a1f00">💾 Guardar</button>
  <div class="row" style="margin-top:.6rem"><label class="btn sec grow">📷 ${e.foto ? 'Cambiar foto' : 'Foto de la entrega'}<input type="file" accept="image/*" id="df" hidden></label>${e.foto ? `<button class="btn sec" data-a="verFoto" data-id="${esc(k)}">Ver</button><button class="btn sec" id="dx" aria-label="Borrar foto">🗑️</button>` : ''}</div>
  <div class="row" style="margin-top:.6rem"><button class="btn wa grow" id="dw">💬 WhatsApp</button><a class="btn sec grow" href="#/lider/${esc(lid)}">👤 Ver ficha</a></div>`);
  const guarda = () => { const p = {}, c = $('#dc').value, n = $('#dn').value.trim(); if (String(e.cant || '') !== c) p[`lid.${lid}.cant`] = c || DEL; if ((e.nota || '') !== n) p[`lid.${lid}.nota`] = n || DEL; if (Object.keys(p).length) DB.patch('actividades', aid, p); };
  $('#dg').onclick = () => { guarda(); closeModal(); toast('Guardado ✅'); };
  $('#dw').onclick = () => { guarda(); A.wa(lid, null, a); };
  if ($('#dx')) $('#dx').onclick = () => { borrarFoto(aid, lid); DB.patch('actividades', aid, { [`lid.${lid}.foto`]: DEL }); closeModal(); };
  $('#df').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return; guarda();
    try { await IDB.set('fotos', fotoId(aid, lid), await achicar(f, 640, 0.6)); DB.patch('actividades', aid, { [`lid.${lid}.foto`]: Date.now() }); DB.op({ t: 'foto', id: fotoId(aid, lid) }); closeModal(); toast('Foto guardada 📷'); } catch (er) { toast('No se pudo leer esa foto.'); }
  };
};
const fotoId = (a, l) => `f-${a}-${l}`;
function borrarFoto(a, l) { IDB.del('fotos', fotoId(a, l)).catch(() => { }); DB.op({ t: 'del', col: 'fotos', id: fotoId(a, l) }); }
A.verFoto = async k => {
  const [a, l] = k.split('|'), id = fotoId(a, l), v = (DB.get('actividades', a).lid[l] || {}).foto; let f = await IDB.get('fotos', id).catch(() => null);
  // Si el otro administrador la cambió, la de la nube manda
  if (Cloud.active() && (!f || await IDB.get('kv', id).catch(() => null) !== v)) { try { const d = await Cloud.items().doc(id).get(); if (d.exists) { f = d.data().img; IDB.set('fotos', id, f); IDB.set('kv', id, v); } } catch (e) { } }
  if (!f || !/^data:image\//.test(f)) return toast('La foto no está en este celular. Conéctate a internet para verla.', 4000);
  openModal(`<b>${esc((L(l) || {}).nombre || '')}</b><img class="prueba" src="${esc(f)}" alt="Foto de la entrega"><button class="btn big sec" id="cf">Cerrar</button>`); $('#cf').onclick = closeModal;
};
function achicar(file, max, q, cuadrada) {
  return new Promise((ok, no) => {
    const im = new Image(), u = URL.createObjectURL(file); im.onerror = no;
    im.onload = () => { const s = cuadrada ? Math.min(im.width, im.height) : 0, w = s || im.width, h = s || im.height, k = Math.min(1, max / Math.max(w, h)), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.getContext('2d').drawImage(im, (im.width - w) / 2, Math.max(0, (im.height - h) / 2 - (s ? h * 0.08 : 0)), w, h, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', q)); };
    im.src = u;
  });
}

// ---------- ESCRIBIR A TODOS ----------
function vEnviar(modo = 'todos', id) {
  editando = true; const a = modo === 'act' ? DB.get('actividades', id) : null, ls = lideres(), ms = DB.list('mensajes');
  const op = [['todos', 'Todos los líderes']].concat(a ? [['act', `Los que faltan en “${a.titulo}”`]] : [], [['g', '🟢 Los que cumplen'], ['y', '🟡 Los que van regular'], ['r', '🔴 Los quedados'], ['olv', '📵 Sin contacto hace 15 días']], zonas().filter(z => ls.some(l => l.zona === z.id)).map(z => ['z:' + z.id, '🏘️ ' + zNombre(z.id)]));
  const ini = a ? 'act' : modo === 'barrio' ? 'z:' + id : 'todos';
  pinta(`${band('💬', 'Escribir por WhatsApp', C.wa, '#063b1b')}<div class="card"><label class="f"><span>¿A quiénes?</span><select id="ea">${op.map(([v, t]) => `<option value="${esc(v)}" ${v === ini ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label><p class="small" id="en" style="font-weight:700"></p>
  <label class="f"><span>Mensaje listo</span><select id="em"><option value="">Escribir uno nuevo</option>${ms.map(m => `<option value="${esc(m.id)}">${esc(m.titulo)}</option>`).join('')}</select></label><label class="f"><span>Texto</span><textarea id="et" style="min-height:9rem"></textarea></label><p class="small muted">{nombre} y {barrio} se cambian solos por los datos de cada líder.</p></div>
  <div class="card"><b>1️⃣ Uno por uno, con su nombre</b><p class="small muted">La app abre cada chat con el mensaje escrito. Tú solo tocas enviar.</p><button class="btn big wa" id="eg">▶️ Empezar</button></div>
  <div class="card"><b>2️⃣ A tu grupo o lista de difusión</b><p class="small muted">Un solo mensaje para todos. En la lista de difusión solo lo reciben quienes tengan guardado tu número.</p><button class="btn big wa" id="es">📤 Enviar a un grupo o lista</button><button class="btn big sec" id="ec" style="margin-top:.5rem">📋 Copiar el mensaje</button><button class="btn big sec" id="ev" style="margin-top:.5rem">📇 Descargar los contactos de estos líderes</button><p class="small muted" style="margin-bottom:0">Ábrelo en tu celular para guardarlos y armar la lista de difusión más rápido.</p></div>`);
  const quienes = () => { const v = $('#ea').value, ol = v === 'olv' && new Set(olvidados().map(l => l.id)), fa = v === 'act' && new Set(faltan(a)); return ls.filter(l => telOk(l.tel) && (v === 'todos' || (v[1] === ':' ? l.zona === v.slice(2) : ol ? ol.has(l.id) : fa ? fa.has(l.id) : semaforo(l).c === v))); };
  const cuenta = () => { $('#en').textContent = '👉 ' + plural(quienes().length, 'líder', 'líderes'); };
  // Con una actividad, sus datos quedan escritos; {nombre} y {barrio} se dejan para cada líder
  const poner = () => { const m = DB.get('mensajes', $('#em').value); $('#et').value = m ? (a ? m.texto.replaceAll('{actividad}', a.titulo).replaceAll('{fecha}', a.fecha ? `📅 ${fechaBonita(a.fecha)}${a.hora ? ', ' + a.hora : ''}.` : '').replaceAll('{lugar}', a.lugar ? `📍 ${a.lugar}.` : '').replace(/ {2,}/g, ' ') : m.texto.replaceAll('{actividad}', '___').replaceAll('{fecha}', '').replaceAll('{lugar}', '').replace(/ {2,}/g, ' ')) : ''; };
  const texto = () => { const t = $('#et').value.trim(); if (!t) { toast('Escribe el mensaje.'); return null; } if (t.includes('___')) { toast('Completa los espacios “___” antes de enviar.', 3500); return null; } return t; };
  $('#ea').onchange = cuenta; cuenta(); $('#em').onchange = poner; if (a) { $('#em').value = a.quien === 'lider' ? 'm-recuerda' : 'm-entrega'; if ($('#em').value) poner(); else $('#em').value = ''; }
  $('#eg').onclick = async () => { const t = texto(), q = quienes(); if (!t) return; if (!q.length) return toast('No hay líderes en ese grupo.'); if (S.cola && !await ask(`Tienes otro envío sin terminar (${S.cola.i} de ${S.cola.ids.length}).`, 'Empezar uno nuevo')) return; S.cola = { t, ids: q.map(l => l.id), i: 0 }; persist(); ir('#/cola'); };
  $('#es').onclick = () => { const t = texto(); if (t) waShare(fill(t)); };
  $('#ec').onclick = async () => { const t = texto(); if (!t) return; try { await navigator.clipboard.writeText(fill(t)); toast('Copiado 📋'); } catch (e) { toast('No se pudo copiar.'); } };
  $('#ev').onclick = () => { const q = quienes(); if (!q.length) return toast('No hay líderes en ese grupo.'); const v = s => icsEsc(s); descargar('lideres.vcf', 'text/vcard', q.map(l => `BEGIN:VCARD\r\nVERSION:3.0\r\nN:${v(l.nombre)};;;;\r\nFN:${v(l.nombre + ' - Líder ' + zNombre(l.zona))}\r\nTEL;TYPE=CELL:+${telWa(l.tel)}\r\nEND:VCARD`).join('\r\n') + '\r\n'); };
}
function vCola() {
  const q = S.cola; if (!q) return ir('#/enviar'); while (q.i < q.ids.length && !L(q.ids[q.i])) q.i++;
  const l = L(q.ids[q.i]);
  if (!l) { S.cola = null; persist(); return pinta(`${band('💬', 'Envío terminado', C.wa, '#063b1b')}${vacio('🎉', `Listo. Pasaste por ${plural(q.ids.length, 'líder', 'líderes')}.`)}<a class="btn big" href="#/">Volver al inicio</a>`); }
  const t = fill(q.t, l);
  pinta(`${band('💬', `Mensaje ${q.i + 1} de ${q.ids.length}`, C.wa, '#063b1b')}<div class="bar" style="margin-bottom:.8rem"><i style="width:${pct(q.i, q.ids.length)}%"></i></div><div class="card"><h3>${esc(l.nombre)}</h3><div class="small muted">${esc(zNombre(l.zona))}</div><div class="pre">${esc(t)}</div><a class="btn big wa" id="cg" target="_blank" rel="noopener" href="${esc(waUrl(l.tel, t))}">💬 Abrir chat de ${esc(primer(l.nombre))}</a><p class="small muted">Envía el mensaje en WhatsApp y vuelve aquí: ya estará listo el siguiente.</p><div class="row"><button class="btn sec grow" id="cs">⏭️ Saltar</button><button class="btn sec grow" id="cx">⏹️ Terminar</button></div>${q.i ? '<button class="btn big sec" id="cb" style="margin-top:.5rem">↩️ Volver al anterior</button>' : ''}</div>`);
  const mover = n => { q.i += n; persist(); route(); };
  $('#cg').onclick = () => setTimeout(() => { DB.patch('lideres', l.id, { ultWa: Date.now() }); mover(1); }, 300); $('#cs').onclick = () => mover(1); if ($('#cb')) $('#cb').onclick = () => mover(-1);
  $('#cx').onclick = () => { S.cola = null; persist(); ir('#/'); };
}

// ---------- MENSAJES ----------
function vMensajes() { pinta(`${band('📝', 'Mensajes listos', C.mensajes)}${DB.list('mensajes').slice().sort((a, b) => a.titulo.localeCompare(b.titulo, 'es')).map(m => `<a class="plain item" href="#/mensaje-f/${esc(m.id)}" style="--c:${C.mensajes}"><div class="tt">${esc(m.titulo)}</div><div class="small muted">${esc(m.texto)}</div></a>`).join('') || vacio('📝', 'No hay mensajes.')}<a class="btn fab" href="#/mensaje-f" style="background:${C.mensajes}">➕ Mensaje</a>`); }
function fMensaje(id) {
  const x = id ? DB.get('mensajes', id) : {}; if (!x) return ir('#/mensajes');
  formulario({ ic: '📝', t: id ? 'Editar mensaje' : 'Nuevo mensaje', c: C.mensajes, x, campos: [{ k: 'titulo', l: 'Nombre del mensaje', req: 1 }, { k: 'texto', l: 'Texto', type: 'textarea', req: 1 }], extra: '<p class="small muted">Palabras que se cambian solas: {nombre}, {barrio}, {candidato}, {municipio}, {actividad}, {fecha}, {lugar}.</p>', guardar(v) { if (id) guardarCambios('mensajes', x, v); else DB.add('mensajes', v); toast('Guardado ✅'); volver('#/mensajes'); }, borrar: id && (async () => { if (await ask(`¿Borrar “${x.titulo}”?`)) { DB.del('mensajes', id); volver('#/mensajes'); } }) });
}

// ---------- INFORME ----------
const hbar = (l, v, m, c) => `<div class="hb"><div class="lbl"><span>${esc(l)}</span><span>${num(v)}${m ? ' de ' + num(m) : ''}</span></div><div class="bar"><i style="width:${m ? pct(v, m) : 0}%;background:${c}"></i></div></div>`;
function resumen() {
  const ls = lideres(), zs = zonas(), con = zs.filter(z => ls.some(l => l.zona === z.id)), co = DB.list('compromisos'), sem = { g: 0, y: 0, r: 0, '': 0 }; ls.forEach(l => sem[semaforo(l).c]++);
  return { ls, zs, con, sin: zs.filter(z => !con.includes(z)), co, late: co.filter(atrasado), hechos: co.filter(x => x.hecho), votos: ls.reduce((s, l) => s + Number(l.votos || 0), 0), sem, acts: DB.list('actividades').slice().sort((a, b) => b.creado - a.creado), cu: cumples().filter(x => x.dias <= 7) };
}
function vInforme() {
  const r = resumen(), top = r.con.map(z => [zNombre(z.id), deZona(z.id).length]).sort((a, b) => b[1] - a[1]), max = top.length ? top[0][1] : 0;
  pinta(`${band('📊', 'Informe', C.informe, '#00282e')}<div class="stat"><div><b>${num(r.ls.length)}</b><span>líderes</span></div><div><b>${num(r.votos)}</b><span>votos que prometen</span></div><div><b>${r.hechos.length}/${r.co.length}</b><span>compromisos cumplidos</span></div></div><button class="btn big wa" data-a="waInforme" style="margin-bottom:.8rem">📤 Enviar informe por WhatsApp</button>
  <div class="card">${hbar('Barrios con líder', r.con.length, r.zs.length, C.zonas)}${hbar('Compromisos cumplidos', r.hechos.length, r.co.length, '#827717')}<div class="small"><span class="dot g"></span> Cumplen ${r.sem.g} &nbsp; <span class="dot y"></span> Regular ${r.sem.y} &nbsp; <span class="dot r"></span> Quedados ${r.sem.r} &nbsp; <span class="dot"></span> Sin datos ${r.sem['']}</div></div>
  ${r.acts.length ? `<div class="card"><b>✅ Actividades</b><div style="margin-top:.6rem">${r.acts.map(a => { const v = avance(a); return hbar(a.titulo, v.ok, v.tot, C.actividades); }).join('')}</div></div>` : ''}${top.length ? `<div class="card"><b>🏘️ Líderes por barrio</b><div style="margin-top:.6rem">${top.map(([n, k]) => `<div class="hb"><div class="lbl"><span>${esc(n)}</span><span>${k}</span></div><div class="bar"><i style="width:${pct(k, max)}%;background:${C.lideres}"></i></div></div>`).join('')}</div></div>` : ''}
  ${r.sin.length ? `<div class="card"><b>⚠️ Sin líder (${r.sin.length})</b><p class="small" style="margin-bottom:0">${r.sin.map(z => esc(zNombre(z.id))).join(' · ')}</p></div>` : ''}
  <div class="card"><b>📥 Descargar para Excel</b><div class="row" style="margin-top:.6rem"><button class="btn sm sec" data-a="csv" data-id="lideres">Líderes</button><button class="btn sm sec" data-a="csv" data-id="compromisos">Compromisos</button><button class="btn sm sec" data-a="csv" data-id="actividades">Actividades</button></div></div>`);
}
A.waInforme = () => { const r = resumen(), cab = (xs, n) => xs.slice(0, n).join('\n') + (xs.length > n ? `\n… y ${xs.length - n} más` : ''); waShare(`📊 *Informe de líderes · ${S.cfg.municipio}*\n${fechaBonita(hoy())}\n\n🧑‍🤝‍🧑 Líderes: ${num(r.ls.length)}\n🎯 Votos que prometen: ${num(r.votos)}\n🏘️ Barrios con líder: ${r.con.length} de ${r.zs.length}\n🤝 Compromisos: ${r.hechos.length} cumplidos, ${r.co.length - r.hechos.length} pendientes${r.late.length ? ` (${r.late.length} atrasados)` : ''}${r.late.length ? '\n\n⚠️ *Compromisos atrasados:*\n' + cab(r.late.map(x => `• ${x.titulo} (${(L(x.lider) || {}).nombre || ''})`), 10) : ''}${r.acts.length ? '\n\n✅ *Actividades:*\n' + cab(r.acts.map(a => { const v = avance(a); return `• ${a.titulo}: ${v.ok} de ${v.tot}`; }), 8) : ''}${r.cu.length ? '\n\n🎂 *Cumpleaños de la semana:*\n' + r.cu.map(x => `• ${x.l.nombre}: ${cuando(x.dias)}`).join('\n') : ''}${r.sin.length ? `\n\n🏘️ *Barrios sin líder:* ${r.sin.map(z => zNombre(z.id)).join(', ')}` : ''}`); };
A.csv = k => {
  const cel = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const T = {
    lideres: () => [['Nombre', 'Celular', 'Barrio', 'Dirección', 'Nacimiento', 'Tipo', 'Votos que promete', 'Semáforo', 'Último contacto', 'Notas']].concat(lideres().map(l => [l.nombre, l.tel, zNombre(l.zona), l.dir, l.nac, l.tipo, l.votos, semaforo(l).t, contacto(l) ? iso(new Date(contacto(l))) : '', l.notas])),
    compromisos: () => [['Líder', 'Barrio', 'Compromiso', 'Fecha límite', 'Estado', 'Detalles']].concat(DB.list('compromisos').map(x => { const l = L(x.lider) || {}; return [l.nombre, zNombre(l.zona), x.titulo, x.limite, x.hecho ? 'Cumplido' : atrasado(x) ? 'Atrasado' : 'Pendiente', x.notas]; })),
    actividades: () => [['Actividad', 'Fecha', 'Líder', 'Barrio', 'Estado', 'Cuándo', 'Cantidad', 'Nota']].concat(DB.list('actividades').flatMap(a => entradas(a).map(([i, e]) => [a.titulo, a.fecha, L(i).nombre, zNombre(L(i).zona), e.ok ? verbo(a) : 'Pendiente', e.at ? iso(new Date(e.at)) : '', e.cant, e.nota])))
  };
  descargar(`${k}-${hoy()}.csv`, 'text/csv;charset=utf-8', '\ufeff' + T[k]().map(r => r.map(cel).join(';')).join('\r\n')); toast('Descargado. Ábrelo con Excel o Google Sheets.', 3500);
};

// ---------- AJUSTES ----------
function vAjustes() {
  editando = true; const c = S.cfg;
  pinta(`${band('⚙️', 'Ajustes', '#37474F')}<div class="card"><h3>☁️ Copia en la nube</h3><p class="small muted">${esc(Cloud.estado())}</p>${Cloud.user ? `<p class="small">Cuenta: <b>${esc(Cloud.user.email || '')}</b></p>${Cloud.active() ? '<a class="btn big" href="#/equipo" style="background:#546E7A">👥 Administradores e invitar</a>' : ''}<button class="btn big sec" data-a="salir" style="margin-top:.5rem">Cerrar sesión</button>` : '<button class="btn big" data-a="login" style="background:#1a66d6">🔐 Entrar con Google</button>'}
    ${S.cloud.owner !== true ? '<button class="btn big sec" data-a="pegarInv" style="margin-top:.5rem">🔗 Tengo un enlace de invitación</button>' : ''}</div>
  <div class="card"><h3>👀 Cómo se ve</h3><div class="seg" id="sf">${[[0.9, 'Letra normal'], [1, 'Grande'], [1.15, 'Muy grande']].map(([v, t]) => `<button data-v="${v}" class="${S.ui.fs == v ? 'on' : ''}">${t}</button>`).join('')}</div><label class="chk"><input type="checkbox" id="sd" ${S.ui.dark ? 'checked' : ''}><span>Modo oscuro</span></label></div>
  <div class="card"><h3>🖼️ Portada</h3><img class="photoPrev" src="${esc(fotoUrl())}" alt=""><label class="btn sec big" style="margin-bottom:.8rem">Cambiar foto<input type="file" accept="image/*" id="sft" hidden></label>${[['candidato', 'Candidato'], ['cargo', 'Cargo'], ['municipio', 'Municipio'], ['partido', 'Partido'], ['periodo', 'Periodo'], ['lema', 'Lema'], ['fecha', 'Día de elecciones', 'date']].map(([k, l, t]) => `<label class="f"><span>${l}</span><input data-cfg="${k}" type="${t || 'text'}" value="${esc(c[k])}"></label>`).join('')}<button class="btn big" id="sg">💾 Guardar portada</button></div>
  <div class="card"><h3>💾 Copia de seguridad</h3><p class="small muted">Un archivo con todos tus datos. Guárdalo en un lugar privado: tiene los datos de tus líderes. No incluye las fotos de las entregas.</p><button class="btn big sec" data-a="backup">⬇️ Descargar copia</button><label class="btn big sec" style="margin-top:.5rem">⬆️ Recuperar una copia<input type="file" accept=".json,application/json" id="sr" hidden></label></div>
  <a class="btn big sec" href="#/ayuda">📲 Cómo instalar la app</a><p class="small muted" style="text-align:center">Mis Líderes · versión 1.0</p>`);
  $('#sf').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.ui.fs = Number(b.dataset.v); persist(); applyTheme(); $$('#sf button').forEach(z => z.classList.toggle('on', z === b)); };
  $('#sd').onchange = e => { S.ui.dark = e.target.checked; persist(); applyTheme(); };
  const cfg = p => { Object.assign(S.cfg, p); persist(); Cloud.pushCfg(p); header(true); };
  $('#sg').onclick = () => { const p = {}; $$('[data-cfg]').forEach(i => p[i.dataset.cfg] = i.value.trim()); if (!p.candidato) return toast('Falta el nombre del candidato.'); cfg(p); toast('Guardado ✅'); };
  $('#sft').onchange = async e => { try { cfg({ foto: await achicar(e.target.files[0], 400, 0.8, true) }); $('.photoPrev').src = fotoUrl(); toast('Foto cambiada ✅'); } catch (er) { toast('No se pudo leer esa foto.'); } };
  $('#sr').onchange = async e => {
    try {
      const j = JSON.parse(await e.target.files[0].text()); if (j.app !== 'mis-lideres' || !j.data) throw 0;
      const xs = COLS.flatMap(k => (Array.isArray(j.data[k]) ? j.data[k] : []).filter(x => x && /^[\w-]+$/.test(x.id || '')).map(x => [k, x]));
      if (!await ask(`Se van a recuperar ${xs.length} registros. Si alguno ya existe, queda como estaba en la copia.`, 'Recuperar', 'ok')) return route();
      xs.forEach(([k, x]) => { DB.add(k, x); }); toast('Copia recuperada ✅'); route();
    } catch (er) { toast('Ese archivo no es una copia de Mis Líderes.', 4000); }
  };
}
A.backup = () => { const d = JSON.parse(JSON.stringify(S.data)); descargar(`mis-lideres-copia-${hoy()}.json`, 'application/json', JSON.stringify({ app: 'mis-lideres', fecha: hoy(), data: d })); };
function vAyuda() {
  pinta(`${band('📲', 'Instalar en el celular', '#D7141A')}<div class="card"><h3>Android (Chrome)</h3><ol><li>Abre el enlace en <b>Google Chrome</b>.</li><li>Toca los <b>tres puntos ⋮</b>.</li><li>Toca <b>“Instalar aplicación”</b> o <b>“Agregar a pantalla principal”</b>.</li></ol></div><div class="card"><h3>iPhone (Safari)</h3><ol><li>Abre el enlace en <b>Safari</b>.</li><li>Toca <b>Compartir</b> (cuadrito con flecha).</li><li>Toca <b>“Agregar a inicio”</b>.</li><li>Abre la app desde el ícono y entra con Google ahí. Si te invitaron, pega el enlace en <b>Ajustes › Tengo un enlace de invitación</b>.</li></ol></div>`);
}

// ---------- ADMINISTRADORES ----------
const invLink = () => `${location.origin}${location.pathname}?e=${encodeURIComponent(S.cloud.team)}`;
function vEquipo() {
  if (!Cloud.active() || !Cloud.admin) { pinta(`${band('👥', 'Administradores', C.equipo)}<div class="alert y">Primero entra con Google.</div>${Cloud.user ? '' : '<button class="btn big" data-a="login" style="background:#1a66d6">🔐 Entrar con Google</button>'}`); return; }
  const m = Object.values(Cloud.members).sort(porNombre), ad = m.filter(x => x.rol === 'gerente'), es = m.filter(x => x.rol !== 'gerente');
  pinta(`${band('👥', 'Administradores', C.equipo)}${Cloud.solicitudes()}<p class="small muted">Todos los administradores ven y hacen lo mismo que tú.</p>${ad.map(x => `<div class="item" style="--c:${C.equipo}"><div class="tt">${esc(x.nombre || x.email)}</div><div class="small muted">${esc(x.email || '')}</div>${x.uid === Cloud.dueno ? '<span class="chip g">Creó el equipo</span>' : ''}${x.uid === Cloud.uid ? '<span class="chip b">Tú</span>' : ''}${x.uid !== Cloud.uid && x.uid !== Cloud.dueno ? `<div class="acts"><button class="btn sm sec" data-a="quitar" data-id="${esc(x.uid)}">🚫 Quitar acceso</button></div>` : ''}</div>`).join('')}
  <div class="card"><b>➕ Invitar a otro administrador</b><ol class="small"><li>Envíale el enlace por WhatsApp.</li><li>La persona lo abre y toca <b>Entrar con Google</b>.</li><li>A ti te sale un aviso en el inicio: toca <b>Aceptar</b>.</li></ol><button class="btn big wa" data-a="invitar">💬 Enviar invitación</button></div>`);
}
A.invitar = () => waShare(`📲 Te invito a manejar conmigo la app *Mis Líderes* de ${S.cfg.candidato}.\n\n1. Abre este enlace: ${invLink()}\n2. Toca *Entrar con Google*.\n3. Avísame para aceptarte.`);
A.aceptar = async id => { const x = Cloud.members[id]; if (x && await ask(`¿Aceptar a ${x.nombre || x.email} (${x.email}) como administrador? Podrá ver y cambiar todo, igual que tú.`, 'Sí, aceptar', 'ok')) Cloud.miembro(id, { rol: 'gerente' }); };
A.quitar = async id => { const x = Cloud.members[id]; if (x && await ask(`¿Quitarle el acceso a ${x.nombre || x.email}?`, 'Sí, quitar')) Cloud.team().collection('members').doc(id).delete().then(() => toast('Acceso quitado')).catch(e => Cloud.err(e)); };
A.login = () => Cloud.login();
A.salir = async () => { if (await ask('¿Cerrar sesión? Tus datos se quedan en este celular, pero no se copian a la nube hasta que vuelvas a entrar.', 'Cerrar sesión')) { await Cloud.auth.signOut(); route(); } };
A.pegarInv = () => {
  openModal('<h2 style="margin-top:0">🔗 Enlace de invitación</h2><label class="f"><span>Pega aquí el enlace que te enviaron</span><textarea id="pi"></textarea></label><button class="btn big" id="pg">Continuar</button>');
  $('#pg').onclick = () => { const m = /[?&]e=([\w-]+)/.exec($('#pi').value); if (!m) return toast('Ese enlace no es de Mis Líderes.'); closeModal(); invitacion(m[1]); };
};
async function invitacion(code) {
  if (S.cloud.team === code) return toast('Ya estás en ese equipo.');
  const hay = DB.list('lideres').length;
  if (hay && !await ask(`En este celular ya hay ${plural(hay, 'líder', 'líderes')}. Si entras al otro equipo, se quitan de este celular. Descarga antes una copia en Ajustes.`, 'Entrar al otro equipo')) return;
  S.cloud = { pending: code }; S.ops = []; S.cola = null; COLS.forEach(c => S.data[c] = []); S.seeded = true; persist(); Cloud.stop(); ir('#/');
  if (Cloud.user) Cloud.entrar();
}

// ---------- NUBE ----------
// Estos datos no son secretos: la seguridad está en las reglas de Firestore.
const FB = { apiKey: 'AIzaSyBAlxy_dNFcrpcKqlsi_wQa83urdfYTyug', authDomain: 'campanapro-46e07.firebaseapp.com', projectId: 'campanapro-46e07', storageBucket: 'campanapro-46e07.firebasestorage.app', messagingSenderId: '173643210467', appId: '1:173643210467:web:0d1dfa7cfd3d59ba4bafd6' };
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const Cloud = {
  auth: null, db: null, user: null, uid: null, admin: false, espera: false, dueno: null, members: {}, unsubs: [], enviando: new Set(), problema: '', sync: false,
  active() { return !!(this.db && this.user && S.cloud.team); },
  team() { return this.db.collection('teams').doc(S.cloud.team); },
  items() { return this.team().collection('items'); },
  estado() { return this.problema || (!this.user ? 'Tus datos están solo en este celular. Entra con Google para no perderlos si lo cambias o se daña.' : this.espera ? 'Esperando que el administrador te acepte.' : S.ops.length ? `📴 ${plural(S.ops.length, 'cambio pendiente', 'cambios pendientes')} por enviar. Se envían solos cuando haya internet.` : this.sync ? '✅ Todo está guardado en la nube.' : 'Conectando con la nube…'); },
  solicitudes() { return this.admin ? Object.values(this.members).filter(x => x.rol !== 'gerente').map(x => `<div class="card" style="border:3px solid #1a66d6"><b>👋 ${esc(x.nombre || x.email)} quiere entrar</b><p class="small muted" style="margin:.2rem 0 .6rem">${esc(x.email || '')}</p><div class="row"><button class="btn ok grow" data-a="aceptar" data-id="${esc(x.uid)}">✔️ Aceptar</button><button class="btn sec grow" data-a="quitar" data-id="${esc(x.uid)}">Rechazar</button></div></div>`).join('') : ''; },
  tarjeta() {
    const b = '<button class="btn big" data-a="login" style="background:#1a66d6">🔐 Entrar con Google</button>', m = (t, d, x = '') => `<div class="card" style="border:3px solid #1a66d6"><b>${t}</b><p class="small muted" style="margin:.3rem 0 .6rem">${d}</p>${x}</div>`;
    if (this.problema) return `<div class="alert y small">${esc(this.problema)}</div>`;
    if (this.espera) return m('⏳ Falta que te acepten', 'Ya entraste. Avísale a quien te invitó para que toque “Aceptar” en su app. Aquí aparecerá todo solo.');
    if (!this.user) return S.cloud.pending ? m('👋 Te invitaron a Mis Líderes', 'Entra con tu cuenta de Google para unirte.', b) : S.cloud.team ? m('🔐 Vuelve a entrar', 'Tus cambios se guardan en este celular, pero no se copian a la nube hasta que entres.', b) : m('☁️ Protege tus datos', 'Entra con Google y todo queda copiado en la nube. Si cambias de celular, no pierdes nada.', b);
    return this.solicitudes() + (S.ops.length && !navigator.onLine ? `<div class="alert y small">${esc(this.estado())}</div>` : '');
  },
  async init() {
    if (this.auth) return true;
    try {
      if (!window.firebase || !firebase.firestore) for (const f of ['app', 'auth', 'firestore']) await loadScript(`${SDK}firebase-${f}-compat.js`);
      // Nombre propio: la sesión no se mezcla con la de CampañaPro, que vive en el mismo sitio
      const app = firebase.initializeApp(FB, 'mislideres'); this.db = app.firestore(); this.auth = app.auth();
      this.auth.onAuthStateChanged(u => { this.user = u; this.uid = u ? u.uid : null; this.problema = ''; if (u) this.entrar(); else this.stop(); rerender(); });
      return true;
    } catch (e) { console.warn(e); return false; }
  },
  async login() {
    if (!await this.init()) return toast('No hay internet. Intenta de nuevo cuando tengas señal.', 4000);
    try { await this.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
    catch (e) { const c = e.code || ''; if (/popup-closed|cancelled-popup/.test(c)) return; toast(/popup-blocked|not-supported/.test(c) ? 'El navegador bloqueó la ventana de Google. Abre el enlace en Chrome (o Safari en iPhone) e intenta otra vez.' : /network/.test(c) ? 'No hay internet. Intenta de nuevo cuando tengas señal.' : 'No se pudo entrar: ' + (e.message || e), 6000); }
  },
  // El equipo de cada dueño tiene un código fijo (ML + su usuario). Así, en un celular nuevo, recupera todo solo con entrar.
  async entrar() {
    const u = this.user, uid = u.uid, yoM = { uid, nombre: u.displayName || '', email: (u.email || '').toLowerCase(), zona: '' };
    if (this._en) return; this._en = true;
    try {
      const col = this.db.collection('teams');
      if (S.cloud.team) {
        if (S.cloud.uid && S.cloud.uid !== uid) { this.problema = 'Este celular ya está conectado con otra cuenta de Google. Entra con esa misma cuenta.'; const p = this.problema; await this.auth.signOut(); this.problema = p; toast(p, 6000); return; }
      } else if (S.cloud.pending) {
        const code = S.cloud.pending, t = await col.doc(code).get({ source: 'server' });
        if (!t.exists) { S.cloud = {}; S.seeded = false; seed(); persist(); return toast('Esa invitación ya no existe. Pide otra.', 5000); }
        const mr = t.ref.collection('members').doc(uid), me = await mr.get({ source: 'server' });
        if (!me.exists) await mr.set(Object.assign(yoM, { rol: t.data().owner === uid ? 'gerente' : 'voluntario' }));
        S.cloud = { team: code, uid, owner: t.data().owner === uid }; persist();
      } else {
        const code = 'ML' + uid, t = await col.doc(code).get({ source: 'server' }), nuevo = !t.exists;
        if (nuevo) await col.doc(code).set({ owner: uid, app: 'mis-lideres', nombre: S.cfg.candidato, config: S.cfg, creado: Date.now() });
        const mr = col.doc(code).collection('members').doc(uid), me = await mr.get({ source: 'server' });
        if (!me.exists) await mr.set(Object.assign(yoM, { rol: 'gerente' }));
        S.cloud = { team: code, uid, owner: true };
        // Sube lo que había en el celular. Si el equipo ya existía, lo de fábrica sin tocar no se vuelve a subir.
        COLS.forEach(c => S.data[c].forEach(x => { if (nuevo || x.upd) S.ops.push({ t: 'set', col: c, id: x.id, v: JSON.parse(JSON.stringify(x)), n: newId() }); }));
        DB.list('actividades').forEach(a => Object.entries(a.lid || {}).forEach(([l, e]) => { if (e.foto) S.ops.push({ t: 'foto', id: fotoId(a.id, l), n: newId() }); }));
        persist(); toast('☁️ Listo: tus datos quedan copiados en la nube.', 4000);
      }
      this.start();
    } catch (e) { this.err(e); } finally { this._en = false; rerender(); }
  },
  stop() { this.unsubs.forEach(u => u()); this.unsubs = []; this.soltarDatos(); this.admin = this.espera = this.sync = false; this.members = {}; },
  soltarDatos() { (this.datos || []).forEach(u => u()); this.datos = []; },
  start() {
    this.stop(); const t = this.team();
    this.unsubs.push(t.onSnapshot(d => { if (!d.exists) return; this.dueno = d.data().owner; const c = d.data().config || {}; for (const k in DEFAULT_CFG) if (typeof c[k] === 'string') S.cfg[k] = c[k]; persist(); rerender(); }, e => this.err(e)));
    this.unsubs.push(t.collection('members').doc(this.uid).onSnapshot(d => {
      if (!d.exists) {
        if (d.metadata.fromCache) return;
        // Le quitaron el acceso: se borran de este celular los datos del equipo
        this.stop(); S.cloud = {}; S.ops = []; S.cola = null; COLS.forEach(c => S.data[c] = []); S.seeded = false; seed(); IDB.run('fotos', 'readwrite', o => o.clear()).catch(() => { }); avisosCumple();
        this.auth.signOut(); toast('Ya no tienes acceso a ese equipo.', 5000); return rerender();
      }
      const ad = d.data().rol === 'gerente'; this.espera = !ad;
      if (ad && !this.admin) { this.admin = true; this.escuchar(); this.flush(); } else if (!ad) { this.admin = false; this.soltarDatos(); }
      rerender();
    }, e => this.err(e)));
  },
  escuchar() {
    this.soltarDatos();
    this.datos.push(this.items().where('col', 'in', COLS).onSnapshot({ includeMetadataChanges: true }, s => {
      if (s.metadata.fromCache) return; // sin conexión manda lo que hay en el celular
      const g = {}; COLS.forEach(c => g[c] = []); s.forEach(d => { const x = d.data(); if (g[x.col]) g[x.col].push(x); });
      S.data = g;
      // Vuelve a poner encima los cambios que el servidor todavía no confirma
      S.ops.forEach(o => { const xs = S.data[o.col]; if (!xs) return; const i = xs.findIndex(x => x.id === o.id); if (o.t === 'del') { if (i >= 0) xs.splice(i, 1); } else if (o.t === 'set') { const v = JSON.parse(JSON.stringify(o.v)); if (i >= 0) xs[i] = v; else xs.push(v); } else if (o.t === 'upd' && i >= 0) aplicar(xs[i], JSON.parse(JSON.stringify(o.v))); });
      const antes = this.sync; this.sync = true; this.problema = ''; persist(); if (!antes) avisosCumple(); rerender();
    }, e => this.err(e)));
    this.datos.push(this.team().collection('members').onSnapshot(s => { this.members = {}; s.forEach(d => this.members[d.id] = Object.assign({}, d.data(), { uid: d.id })); rerender(); }, e => this.err(e)));
  },
  flush() {
    if (!this.active() || !this.admin) return;
    for (const o of S.ops.slice()) { if (this.enviando.has(o.n)) continue; this.enviando.add(o.n); this.enviar(o).then(() => this.quitarOp(o.n), e => { if (/permission|not-found|invalid/.test(e.code || '')) { console.warn('Cambio descartado', o, e); this.quitarOp(o.n); if (e.code !== 'not-found') toast('⚠️ La nube no aceptó un cambio. Revisa que haya quedado.', 5000); } else this.enviando.delete(o.n); }); }
  },
  quitarOp(n) { this.enviando.delete(n); S.ops = S.ops.filter(x => x.n !== n); persist(); if (!S.ops.length) rerender(); },
  enviar(o) {
    const r = this.items().doc(o.id), base = { owner: this.uid, ver: ['gerente'] };
    if (o.t === 'del') return r.delete();
    if (o.t === 'foto') return IDB.get('fotos', o.id).then(img => img ? r.set(Object.assign({ id: o.id, col: 'fotos', img }, base)) : null);
    if (o.t === 'set') return r.set(Object.assign({}, o.v, base));
    const p = {}; for (const k in o.v) p[k] = o.v[k] === DEL ? firebase.firestore.FieldValue.delete() : o.v[k]; return r.update(p);
  },
  pushCfg(p) { if (!this.active() || !this.admin) return; const u = {}; for (const k in p) u['config.' + k] = p[k]; this.team().update(u).catch(e => this.err(e)); },
  miembro(uid, p) { this.team().collection('members').doc(uid).update(p).then(() => toast('Listo ✅')).catch(e => this.err(e)); },
  err(e) { console.warn(e); if (/unavailable|network|offline/.test((e.code || '') + (e.message || ''))) return; this.problema = '⚠️ La nube respondió con un error' + (e.code === 'permission-denied' ? ' de permisos' : '') + '. Tus datos siguen guardados en este celular.'; rerender(); }
};

// ---------- arranque ----------
const inv = new URLSearchParams(location.search).get('e');
if (inv) {
  history.replaceState(null, '', location.pathname + (location.hash || '#/'));
  if (/^[\w-]{6,60}$/.test(inv) && S.cloud.team !== inv) { if (!S.cloud.team && !DB.list('lideres').length) { S.cloud = { pending: inv }; COLS.forEach(c => S.data[c] = []); S.seeded = true; persist(); } else setTimeout(() => invitacion(inv), 300); }
}
seed(); applyTheme(); route(); avisosCumple(true); Cloud.init();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
window.addEventListener('online', async () => { await Cloud.init(); if (Cloud.user && !S.cloud.team) Cloud.entrar(); Cloud.flush(); rerender(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rerender(); avisosCumple(); } });
