'use strict';
/* CampañaPro web — app de gestión de campaña política (PWA)
   Funciona sin internet (guarda en el celular) y, si se conecta Firebase,
   comparte los datos con todo el equipo según el rol de cada persona. */

// ---------- utilidades ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const hoy = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const money = n => '$ ' + Math.round(Number(n || 0)).toLocaleString('es-CO');
const num = n => Number(n || 0).toLocaleString('es-CO');
const fechaBonita = f => { if (!f) return ''; const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }); };
const diasHasta = f => { const [y, m, d] = (f || '').split('-').map(Number); if (!y) return null; const t = new Date(y, m - 1, d); const n = new Date(); n.setHours(0, 0, 0, 0); return Math.round((t - n) / 864e5); };
const telWa = t => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 10 && d[0] === '3') d = '57' + d; return d; };
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms); }
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
function openModal(html) { $('#modalBox').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

// ---------- configuración por defecto (plantilla) ----------
const DEFAULT_CFG = {
  candidato: 'Javier Ocampo López', cargo: 'Alcaldía', municipio: 'La Virginia', depto: 'Risaralda',
  partido: 'Partido Liberal Colombiano', lema: 'Unidos por La Virginia', periodo: '2028 – 2031',
  color: '#D7141A', fecha: '2027-10-31', meta: 0, tope: 0, foto: '', fs: 1, dark: false,
  appNombre: 'CampañaPro'
};
const ROLES = { gerente: 'Administrador (candidato o gerente)', coordinador: 'Coordinador de zona', lider: 'Líder', voluntario: 'Voluntario / Testigo' };
const ACCESS = {
  gerente: '*',
  coordinador: ['votantes', 'lideres', 'zonas', 'agenda', 'tareas', 'mensajes', 'propuestas', 'peticiones', 'redes', 'diad', 'tablero', 'encuestas', 'capacitacion', 'mesas', 'transporte'],
  lider: ['votantes', 'agenda', 'tareas', 'mensajes', 'propuestas', 'peticiones', 'diad', 'capacitacion', 'mesas', 'transporte'],
  voluntario: ['agenda', 'tareas', 'mensajes', 'propuestas', 'diad', 'capacitacion', 'mesas']
};
const can = key => { const a = ACCESS[S.me.rol] || ACCESS.voluntario; return a === '*' || a.includes(key); };
const isBoss = () => ['gerente', 'coordinador'].includes(S.me.rol);
const isAdmin = () => S.me.rol === 'gerente';
const ALL_ROLES = Object.keys(ROLES);
const PRIVATE_COLS = ['votantes', 'finanzas'];

// ---------- almacenamiento local ----------
const LS = 'campanapro_web_v1';
let S;
try { S = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { S = {}; }
S.cfg = Object.assign({}, DEFAULT_CFG, S.cfg || {});
S.data = S.data || {};
S.cloud = S.cloud || {};
// Nube de la campaña (Firebase). Estos datos no son secretos: la seguridad está en firestore.rules.
const DEFAULT_FB = { apiKey: 'AIzaSyBAlxy_dNFcrpcKqlsi_wQa83urdfYTyug', authDomain: 'campanapro-46e07.firebaseapp.com', projectId: 'campanapro-46e07', storageBucket: 'campanapro-46e07.firebasestorage.app', messagingSenderId: '173643210467', appId: '1:173643210467:web:0d1dfa7cfd3d59ba4bafd6' };
if (!S.cloud.config) S.cloud.config = DEFAULT_FB;
S.me = Object.assign({ rol: 'gerente', nombre: '', zona: '' }, S.me || {});
// Enlace de invitación: ?e=CODIGO&l=ID_LIDER&fb=CONFIG
(() => {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('e')) {
      if (q.get('fb')) S.cloud.config = JSON.parse(decodeURIComponent(escape(atob(q.get('fb')))));
      if (!S.cloud.team) S.cloud.pending = { code: q.get('e').toUpperCase(), lider: q.get('l') || '' };
      localStorage.setItem(LS, JSON.stringify(S));
      history.replaceState(null, '', location.pathname + (location.hash || '#/'));
    }
  } catch (e) { console.warn('Invitación inválida', e); }
})();
function inviteLink(liderId) {
  const fb = S.cloud.config ? btoa(unescape(encodeURIComponent(JSON.stringify(S.cloud.config)))) : '';
  return `${location.origin}${location.pathname}?e=${S.cloud.team}${liderId ? '&l=' + liderId : ''}${fb ? '&fb=' + encodeURIComponent(fb) : ''}`;
}
function persist() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { toast('⚠️ El celular no tiene espacio para guardar más.'); } }

const DB = {
  list(col) { return S.data[col] || []; },
  get(col, id) { return this.list(col).find(x => x.id === id); },
  save(col, item) {
    item.id = item.id || newId(); item.upd = Date.now();
    if (!item.creado) item.creado = Date.now();
    if (!item.owner) item.owner = Cloud.uid || 'local';
    if (!PRIVATE_COLS.includes(col) && !Array.isArray(item.ver)) item.ver = ALL_ROLES.slice();
    S.data[col] = this.list(col).filter(x => x.id !== item.id).concat([item]);
    persist(); Cloud.push(col, item); return item;
  },
  del(col, id) { S.data[col] = this.list(col).filter(x => x.id !== id); persist(); Cloud.remove(col, id); }
};

// ---------- datos de ejemplo la primera vez ----------
function seed() {
  if (S.seeded) return;
  const m = [
    ['Invitación a reunión', 'Invitación', 'Hola {nombre} 👋. Te invitamos a una reunión con {candidato}, candidato a la {cargo} de {municipio}. 📅 Día: ___ ⏰ Hora: ___ 📍 Lugar: ___. ¡Te esperamos!'],
    ['Agradecimiento', 'Agradecimiento', 'Gracias {nombre} por tu apoyo a {candidato} 🙌. Juntos vamos a construir una mejor {municipio}.'],
    ['Feliz cumpleaños', 'Cumpleaños', '¡Feliz cumpleaños {nombre}! 🎉 Que Dios te bendiga hoy y siempre. Un abrazo de {candidato} y todo su equipo.'],
    ['Recordatorio para votar', 'Día de elecciones', '{nombre}, este domingo votamos por {candidato} para la {cargo} de {municipio} ✅. Recuerda llevar tu cédula. Tu puesto: ___ Mesa: ___. Si necesitas transporte, avísame. ¡Cuento contigo!'],
    ['Respuesta a una petición', 'Seguimiento', 'Hola {nombre}. Ya registramos tu solicitud y {candidato} la tiene en cuenta en su programa de gobierno. Te mantendremos informado. 🤝'],
    ['Convocatoria a líderes', 'Equipo', 'Líderes 📣: reunión de coordinación el ___ a las ___ en ___. Traigan sus listas actualizadas de votantes. ¡Vamos con toda!']
  ];
  m.forEach(([titulo, tipo, texto]) => DB.save('mensajes', { titulo, tipo, texto }));
  const ejes = ['Seguridad y convivencia', 'Empleo y emprendimiento', 'Educación', 'Salud', 'Vías e infraestructura', 'Agua, saneamiento y ríos', 'Campo y desarrollo rural', 'Deporte y cultura', 'Jóvenes y mujeres', 'Adulto mayor y familia'];
  ejes.forEach((eje, i) => DB.save('propuestas', { eje, frase: '', texto: '', estado: 'Borrador', orden: i + 1 }));
  S.seeded = true; persist();
}

// ---------- módulos (pantallas de lista + formulario) ----------
const INTENCION = ['Seguro', 'Probable', 'Indeciso', 'Contrario'];
const chipInt = v => `<span class="chip ${{ Seguro: 'g', Probable: 'b', Indeciso: 'y', Contrario: 'r' }[v] || ''}">${esc(v || 'Sin dato')}</span>`;
const M = {
  votantes: {
    t: 'Votantes', ic: '🗳️', c: '#1E88E5', d: 'Registro con autorización',
    fields: [
      { k: 'nombre', l: 'Nombre completo', req: 1 }, { k: 'cedula', l: 'Cédula', type: 'number' },
      { k: 'tel', l: 'Celular', type: 'tel' }, { k: 'zona', l: 'Barrio o vereda', type: 'zona' },
      { k: 'dir', l: 'Dirección' }, { k: 'puesto', l: 'Puesto de votación' }, { k: 'mesa', l: 'Mesa', type: 'number' },
      { k: 'lider', l: 'Líder que lo trajo', type: 'lider' },
      { k: 'intencion', l: '¿Qué tan seguro es su voto?', type: 'seg', opts: INTENCION },
      { k: 'nac', l: 'Fecha de nacimiento (para saludar en su cumpleaños)', type: 'date' },
      { k: 'transporte', l: 'Necesita transporte el día de elecciones', type: 'check' },
      { k: 'notas', l: 'Notas (qué le interesa, qué necesita)', type: 'textarea' },
      { k: 'autoriza', l: 'La persona AUTORIZÓ el uso de sus datos para fines de la campaña (Ley 1581 de 2012). Sin esta autorización no se puede guardar.', type: 'check', req: 1 }
    ],
    title: x => x.nombre, sub: x => [x.zona, x.puesto && ('Puesto: ' + x.puesto + (x.mesa ? ' · Mesa ' + x.mesa : ''))].filter(Boolean).join(' · '),
    chips: x => chipInt(x.intencion) + (x.transporte ? '<span class="chip y">🚐 Transporte</span>' : '') + (x.lider ? `<span class="chip">👤 ${esc(liderNombre(x.lider))}</span>` : ''),
    filters: ['intencion'], phone: 'tel'
  },
  lideres: {
    t: 'Líderes', ic: '🧑‍🤝‍🧑', c: '#8E24AA', d: 'Quién responde por cada zona',
    fields: [{ k: 'nombre', l: 'Nombre', req: 1 }, { k: 'tel', l: 'Celular', type: 'tel' }, { k: 'zona', l: 'Barrio o vereda', type: 'zona' },
    { k: 'email', l: 'Correo Gmail del líder (para darle acceso a la app)', type: 'email' },
    { k: 'prometidos', l: 'Votos que promete', type: 'number' }, { k: 'tipo', l: 'Tipo de líder', type: 'select', opts: ['Comunal (JAC)', 'Religioso', 'Deportivo', 'Juvenil', 'Mujeres', 'Comerciante', 'Rural', 'Otro'] },
    { k: 'notas', l: 'Notas', type: 'textarea' }],
    title: x => x.nombre, sub: x => x.zona || '', chips: x => `<span class="chip g">🎯 ${num(x.prometidos)} votos prometidos</span><span class="chip b">🗳️ ${num(DB.list('votantes').filter(v => v.lider === x.id).length)} registrados</span>` + (x.tipo ? `<span class="chip">${esc(x.tipo)}</span>` : '') + (Object.values(Cloud.members || {}).some(p => p.liderId === x.id) ? '<span class="chip g">📲 Ya usa la app</span>' : ''),
    phone: 'tel'
  },
  zonas: {
    t: 'Barrios y veredas', ic: '🏘️', c: '#00897B', d: 'Metas por zona',
    fields: [{ k: 'nombre', l: 'Nombre del barrio o vereda', req: 1 }, { k: 'tipo', l: 'Tipo', type: 'seg', opts: ['Barrio', 'Vereda', 'Comuna', 'Corregimiento'] },
    { k: 'meta', l: 'Meta de votos en esta zona', type: 'number' }, { k: 'coord', l: 'Coordinador o responsable' }, { k: 'necesidades', l: 'Principales necesidades de la zona', type: 'textarea' }],
    title: x => x.nombre, sub: x => [x.tipo, x.coord && ('Responsable: ' + x.coord)].filter(Boolean).join(' · '),
    chips: x => { const v = DB.list('votantes').filter(y => y.zona === x.nombre && ['Seguro', 'Probable'].includes(y.intencion)).length; return `<span class="chip g">✅ ${num(v)} de ${num(x.meta)} votos</span>`; }
  },
  agenda: {
    t: 'Agenda y eventos', ic: '📅', c: '#FB8C00', d: 'Reuniones y visitas',
    fields: [{ k: 'titulo', l: '¿Qué actividad es?', req: 1 }, { k: 'tipo', l: 'Tipo', type: 'select', opts: ['Reunión', 'Visita casa a casa', 'Caravana', 'Evento público', 'Entrevista / medios', 'Debate', 'Reunión de equipo', 'Otro'] },
    { k: 'fecha', l: 'Fecha', type: 'date', req: 1 }, { k: 'hora', l: 'Hora', type: 'time' }, { k: 'lugar', l: 'Lugar' }, { k: 'zona', l: 'Barrio o vereda', type: 'zona' },
    { k: 'resp', l: 'Responsable' }, { k: 'asist', l: 'Personas esperadas', type: 'number' }, { k: 'notas', l: 'Notas', type: 'textarea' }],
    title: x => x.titulo, sub: x => [fechaBonita(x.fecha) + (x.hora ? ' ' + x.hora : ''), x.lugar].filter(Boolean).join(' · '),
    chips: x => { const d = diasHasta(x.fecha); return (d === 0 ? '<span class="chip g">HOY</span>' : d === 1 ? '<span class="chip b">Mañana</span>' : d < 0 ? '<span class="chip">Pasó</span>' : '') + (x.tipo ? `<span class="chip">${esc(x.tipo)}</span>` : ''); },
    sort: (a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')), cal: 1
  },
  tareas: {
    t: 'Tareas y compromisos', ic: '✅', c: '#C0CA33', tc: '#2b2f00', d: 'Lo que hay que hacer',
    fields: [{ k: 'titulo', l: 'Tarea o compromiso', req: 1 }, { k: 'resp', l: 'Responsable' }, { k: 'limite', l: 'Fecha límite', type: 'date' },
    { k: 'prioridad', l: 'Prioridad', type: 'seg', opts: ['Alta', 'Media', 'Baja'] }, { k: 'zona', l: 'Barrio o vereda', type: 'zona' }, { k: 'notas', l: 'Detalles', type: 'textarea' }],
    title: x => (x.hecho ? '✔️ ' : '') + x.titulo, sub: x => [x.resp, x.limite && ('Para: ' + fechaBonita(x.limite))].filter(Boolean).join(' · '),
    chips: x => { const late = !x.hecho && x.limite && diasHasta(x.limite) < 0; return (late ? '<span class="chip r">⚠️ Atrasada</span>' : '') + (x.prioridad ? `<span class="chip ${{ Alta: 'r', Media: 'y', Baja: 'g' }[x.prioridad]}">${esc(x.prioridad)}</span>` : ''); },
    sort: (a, b) => (a.hecho - b.hecho) || (a.limite || '9').localeCompare(b.limite || '9'), toggle: 1
  },
  mensajes: {
    t: 'Mensajes WhatsApp', ic: '💬', c: '#25D366', tc: '#063b1b', d: 'Plantillas listas', edit: 'boss',
    fields: [{ k: 'titulo', l: 'Nombre de la plantilla', req: 1 }, { k: 'tipo', l: 'Tipo', type: 'select', opts: ['Invitación', 'Agradecimiento', 'Cumpleaños', 'Día de elecciones', 'Seguimiento', 'Equipo', 'Propuesta', 'Otro'] },
    { k: 'texto', l: 'Mensaje (usa {nombre}, {candidato}, {cargo}, {municipio})', type: 'textarea', req: 1 }],
    title: x => x.titulo, sub: x => fillTpl(x.texto, '').slice(0, 110) + '…', chips: x => x.tipo ? `<span class="chip">${esc(x.tipo)}</span>` : '', share: x => fillTpl(x.texto, '')
  },
  propuestas: {
    t: 'Propuestas', ic: '📜', c: '#D7141A', d: 'Programa de gobierno', edit: 'boss',
    fields: [{ k: 'eje', l: 'Tema (eje)', req: 1 }, { k: 'frase', l: 'Frase corta para decir en la calle' }, { k: 'texto', l: 'La propuesta: qué se hará, cómo y cuándo', type: 'textarea' },
    { k: 'estado', l: 'Estado', type: 'seg', opts: ['Borrador', 'Aprobada'] }, { k: 'orden', l: 'Orden', type: 'number' }],
    title: x => x.eje, sub: x => x.frase || (x.texto ? x.texto.slice(0, 120) : 'Falta escribir esta propuesta'),
    chips: x => `<span class="chip ${x.estado === 'Aprobada' ? 'g' : 'y'}">${esc(x.estado || 'Borrador')}</span>`,
    sort: (a, b) => (a.orden || 99) - (b.orden || 99), share: x => `📜 *${x.eje}* — ${S.cfg.candidato}\n${x.frase ? x.frase + '\n' : ''}${x.texto || ''}`
  },
  peticiones: {
    t: 'Peticiones de la comunidad', ic: '📣', c: '#EC407A', d: 'Lo que la gente pide',
    fields: [{ k: 'tema', l: 'Tema', type: 'select', opts: ['Vías', 'Agua y alcantarillado', 'Salud', 'Educación', 'Empleo', 'Seguridad', 'Vivienda', 'Deporte', 'Medio ambiente', 'Otro'], req: 1 },
    { k: 'desc', l: '¿Qué piden?', type: 'textarea', req: 1 }, { k: 'zona', l: 'Barrio o vereda', type: 'zona' }, { k: 'persona', l: 'Quién lo pide' }, { k: 'tel', l: 'Celular', type: 'tel' },
    { k: 'estado', l: 'Estado', type: 'seg', opts: ['Recibida', 'En estudio', 'Incluida en propuestas', 'Atendida'] }, { k: 'prioridad', l: 'Prioridad', type: 'seg', opts: ['Alta', 'Media', 'Baja'] }],
    title: x => `${x.tema}: ${(x.desc || '').slice(0, 60)}`, sub: x => [x.zona, x.persona].filter(Boolean).join(' · '),
    chips: x => `<span class="chip ${x.estado === 'Atendida' ? 'g' : x.estado === 'Recibida' ? 'y' : 'b'}">${esc(x.estado || 'Recibida')}</span>` + (x.prioridad ? `<span class="chip ${{ Alta: 'r', Media: 'y', Baja: 'g' }[x.prioridad]}">${esc(x.prioridad)}</span>` : ''),
    phone: 'tel', filters: ['tema', 'estado']
  },
  finanzas: {
    t: 'Finanzas', ic: '💰', c: '#FDD835', tc: '#3b2f00', d: 'Ingresos y gastos',
    fields: [{ k: 'tipo', l: 'Tipo', type: 'seg', opts: ['Gasto', 'Ingreso'], req: 1 }, { k: 'concepto', l: 'Concepto', req: 1 },
    { k: 'cat', l: 'Categoría', type: 'select', opts: ['Publicidad', 'Transporte', 'Eventos', 'Alimentación', 'Sede', 'Personal', 'Redes sociales', 'Donación', 'Recursos propios', 'Crédito', 'Otro'] },
    { k: 'valor', l: 'Valor (pesos)', type: 'number', req: 1 }, { k: 'fecha', l: 'Fecha', type: 'date' }, { k: 'soporte', l: 'N.º de factura o soporte' }, { k: 'tercero', l: 'Proveedor o donante (nombre y cédula/NIT)' }],
    title: x => `${x.tipo === 'Ingreso' ? '➕' : '➖'} ${x.concepto}`, sub: x => [money(x.valor), fechaBonita(x.fecha), x.tercero].filter(Boolean).join(' · '),
    chips: x => (x.cat ? `<span class="chip">${esc(x.cat)}</span>` : '') + (!x.soporte ? '<span class="chip r">Sin soporte</span>' : ''),
    sort: (a, b) => (b.fecha || '').localeCompare(a.fecha || ''), filters: ['tipo', 'cat']
  },
  redes: {
    t: 'Redes y publicidad', ic: '📱', c: '#212121', d: 'Qué publicar y cuándo',
    fields: [{ k: 'titulo', l: 'Idea o publicación', req: 1 }, { k: 'red', l: 'Red social', type: 'select', opts: ['Facebook', 'Instagram', 'TikTok', 'WhatsApp (estados)', 'YouTube', 'X', 'Radio', 'Volante / pendón', 'Perifoneo'] },
    { k: 'fecha', l: 'Fecha para publicar', type: 'date' }, { k: 'formato', l: 'Formato', type: 'select', opts: ['Video corto', 'Foto', 'Carrusel', 'En vivo', 'Texto', 'Cuña', 'Impreso'] },
    { k: 'texto', l: 'Texto / guion', type: 'textarea' }, { k: 'estado', l: 'Estado', type: 'seg', opts: ['Idea', 'En producción', 'Lista', 'Publicada'] }, { k: 'resultado', l: 'Resultado (vistas, me gusta, comentarios)' }],
    title: x => x.titulo, sub: x => [x.red, x.formato, fechaBonita(x.fecha)].filter(Boolean).join(' · '),
    chips: x => `<span class="chip ${x.estado === 'Publicada' ? 'g' : x.estado === 'Lista' ? 'b' : 'y'}">${esc(x.estado || 'Idea')}</span>`,
    sort: (a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'), share: x => x.texto || x.titulo, filters: ['red', 'estado']
  },
  encuestas: {
    t: 'Encuestas y sondeos', ic: '📊', c: '#6D4C41', d: 'Cómo vamos',
    fields: [{ k: 'fecha', l: 'Fecha', type: 'date', req: 1 }, { k: 'fuente', l: 'Quién la hizo (equipo, firma encuestadora…)' }, { k: 'zona', l: 'Zona (vacío = todo el municipio)', type: 'zona' },
    { k: 'n', l: 'Personas encuestadas', type: 'number' }, { k: 'nuestro', l: '% para nuestro candidato', type: 'number' }, { k: 'rival', l: '% del principal rival', type: 'number' },
    { k: 'indecisos', l: '% de indecisos', type: 'number' }, { k: 'notas', l: 'Lo que más preocupa a la gente', type: 'textarea' }],
    title: x => `${fechaBonita(x.fecha)} · ${x.fuente || 'Sondeo propio'}`, sub: x => `${x.zona || 'Todo el municipio'} · ${num(x.n)} personas`,
    chips: x => `<span class="chip g">Nosotros ${num(x.nuestro)}%</span><span class="chip r">Rival ${num(x.rival)}%</span><span class="chip y">Indecisos ${num(x.indecisos)}%</span>`,
    sort: (a, b) => (b.fecha || '').localeCompare(a.fecha || '')
  },
  mesas: {
    t: 'Mesas y testigos', ic: '🧾', c: '#1A237E', d: 'Día de elecciones',
    fields: [{ k: 'puesto', l: 'Puesto de votación', req: 1 }, { k: 'mesa', l: 'Mesa N.º', type: 'number', req: 1 }, { k: 'zona', l: 'Zona', type: 'zona' },
    { k: 'testigo', l: 'Testigo electoral' }, { k: 'tel', l: 'Celular del testigo', type: 'tel' }, { k: 'habilitados', l: 'Votantes habilitados en la mesa', type: 'number' },
    { k: 'votos', l: 'Votos para nuestro candidato (según formulario E-14)', type: 'number' }, { k: 'total', l: 'Total de votos de la mesa', type: 'number' },
    { k: 'reportado', l: 'Resultado ya reportado y foto del E-14 tomada', type: 'check' }, { k: 'novedad', l: 'Novedades o reclamaciones', type: 'textarea' }],
    title: x => `${x.puesto} · Mesa ${x.mesa}`, sub: x => x.testigo ? 'Testigo: ' + x.testigo : '⚠️ Sin testigo asignado',
    chips: x => (x.reportado ? `<span class="chip g">✅ ${num(x.votos)} votos</span>` : '<span class="chip y">Pendiente</span>') + (x.novedad ? '<span class="chip r">Novedad</span>' : ''),
    sort: (a, b) => (a.puesto || '').localeCompare(b.puesto || '') || (a.mesa - b.mesa), phone: 'tel'
  },
  transporte: {
    t: 'Transporte', ic: '🚐', c: '#5D4037', d: 'Vehículos día D',
    fields: [{ k: 'vehiculo', l: 'Vehículo (tipo y placa)', req: 1 }, { k: 'conductor', l: 'Conductor' }, { k: 'tel', l: 'Celular', type: 'tel' },
    { k: 'zona', l: 'Zona o ruta', type: 'zona' }, { k: 'cupos', l: 'Cupos', type: 'number' }, { k: 'horario', l: 'Horario' }, { k: 'notas', l: 'Notas', type: 'textarea' }],
    title: x => x.vehiculo, sub: x => [x.conductor, x.zona, x.horario].filter(Boolean).join(' · '), chips: x => `<span class="chip">🪑 ${num(x.cupos)} cupos</span>`, phone: 'tel'
  }
};
function waShare(txt) { window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); }
function itemText(k, x) {
  const m = M[k];
  const lines = m.fields.filter(f => !['autoriza'].includes(f.k)).map(f => {
    let v = x[f.k]; if (v === '' || v == null || v === false) return null;
    if (v === true) v = 'Sí'; if (f.type === 'date') v = fechaBonita(v); if (f.type === 'lider') v = liderNombre(v); if (k === 'finanzas' && f.k === 'valor') v = money(v);
    return `• ${f.l.replace(/ \(.*\)$/, '')}: ${v}`;
  }).filter(Boolean);
  return `${m.ic} *${m.t}* — ${S.cfg.candidato}\n*${m.title(x)}*\n${lines.join('\n')}`;
}
function listText(k, arr) {
  const m = M[k];
  return `${m.ic} *${m.t}* — ${S.cfg.candidato} (${fechaBonita(hoy())})\n` + arr.slice(0, 60).map((x, i) => `${i + 1}. ${m.title(x)}${m.sub(x) ? ' — ' + m.sub(x) : ''}`).join('\n') + (arr.length > 60 ? `\n… y ${arr.length - 60} más` : '');
}
const liderNombre = id => (DB.get('lideres', id) || {}).nombre || id;
function fillTpl(t, nombre) {
  const c = S.cfg;
  return String(t || '').replaceAll('{nombre}', nombre || '').replaceAll('{candidato}', c.candidato).replaceAll('{cargo}', c.cargo).replaceAll('{municipio}', c.municipio).replace(/ +([,.!])/g, '$1').replace(/Hola +\./, 'Hola.');
}

// Tarjetas del inicio (orden y color)
const TILES = [
  ['votantes'], ['lideres'], ['zonas'], ['agenda'], ['tareas'], ['mensajes'], ['propuestas'], ['peticiones'],
  ['diad', 'Día de elecciones', '🏁', '#1A237E', 'Testigos, mesas y transporte'],
  ['tablero', 'Tablero', '📈', '#00ACC1', 'Gráficas y avance'],
  ['encuestas'], ['redes'], ['finanzas'],
  ['capacitacion', 'Capacitación', '🎓', '#B39DDB', 'Guías para el equipo', '#1f1640'],
  ['equipo', 'Equipo', '👥', '#78909C', 'Personas y roles']
];

// ---------- tema / encabezado ----------
function shade(hex, p) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255; r = Math.round(r * (1 + p)); g = Math.round(g * (1 + p)); b = Math.round(b * (1 + p)); const f = v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'); return '#' + f(r) + f(g) + f(b); }
function applyTheme() {
  const c = S.cfg, r = document.documentElement.style;
  r.setProperty('--main', c.color); r.setProperty('--main-dark', shade(c.color, -0.3)); r.setProperty('--fs', c.fs || 1);
  document.body.classList.toggle('dark', !!c.dark);
  document.querySelector('meta[name=theme-color]').content = c.color;
  M.propuestas.c = c.color;
  document.title = `${c.appNombre} · ${c.candidato}`;
}
const DEFAULT_FOTO = 'icons/candidato.jpg'; // foto oficial que viene de fábrica
const fotoUrl = () => S.cfg.foto || DEFAULT_FOTO;
const iniciales = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const fotoHtml = (cls) => `<img class="${cls}" src="${esc(fotoUrl())}" alt="Foto de ${esc(S.cfg.candidato)}">`;
function header(back) {
  const c = S.cfg;
  $('#brand').innerHTML = `${fotoHtml('')}<div style="min-width:0"><div class="t1">${esc(c.candidato)}</div><div class="t2">${esc(c.cargo)} de ${esc(c.municipio)} · ${esc(c.appNombre)}</div></div>`;
  $('#btnBack').hidden = !back;
}
$('#btnBack').addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/'; });

// ---------- enrutador ----------
function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').map(decodeURIComponent);
  const [p, a, b] = parts;
  window.scrollTo(0, 0); $('#app').onclick = null;
  try {
    if (!p) return home();
    if (p === 'm' && M[a]) { if (!can(a)) return denied(); return b === 'nuevo' ? form(a) : b ? form(a, b) : list(a); }
    if (p === 'diad' && can('diad')) return diaD();
    if (p === 'tablero' && can('tablero')) return tablero();
    if (p === 'capacitacion') return capacitacion();
    if (p === 'ajustes') return ajustes();
    if (p === 'equipo') return equipo();
    if (p === 'ayuda') return ayudaInstalar();
    return home();
  } catch (e) { console.error(e); $('#app').innerHTML = `<div class="alert r">Ocurrió un error: ${esc(e.message)}</div>`; }
}
window.addEventListener('hashchange', route);
function denied() { header(true); $('#app').innerHTML = '<div class="empty"><div class="ic">🔒</div><p>Tu rol no tiene acceso a esta sección.<br>Pídele al gerente de la campaña que te la habilite.</p></div>'; }

// ---------- INICIO ----------
function stats() {
  const v = DB.list('votantes');
  const comp = v.filter(x => ['Seguro', 'Probable'].includes(x.intencion)).length;
  const prom = DB.list('lideres').reduce((s, l) => s + Number(l.prometidos || 0), 0);
  return { total: v.length, comp, prom };
}
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!location.hash || location.hash === '#/') route(); });
function home() {
  header(false);
  const c = S.cfg, d = diasHasta(c.fecha), st = stats();
  const meta = Number(c.meta || 0), pct = meta ? Math.min(100, Math.round(st.comp * 100 / meta)) : 0;
  const hoyEv = DB.list('agenda').filter(x => x.fecha === hoy()).sort(M.agenda.sort);
  const late = DB.list('tareas').filter(x => !x.hecho && x.limite && diasHasta(x.limite) < 0);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let h = `
  <div class="hero">${fotoHtml('foto')}<div><div class="nom">${esc(c.candidato)}</div>
    <div class="car">${esc(c.cargo)} de ${esc(c.municipio)} ${c.periodo ? '· ' + esc(c.periodo) : ''}</div>
    <div class="car small">${esc(c.partido)}</div>${c.lema ? `<div class="lema">“${esc(c.lema)}”</div>` : ''}</div></div>
  <div class="count">
    <div><b>${d == null ? '—' : d < 0 ? '✔' : num(d)}</b><span>${d == null ? 'Pon la fecha' : d < 0 ? 'Elecciones pasaron' : 'días para votar'}</span></div>
    <div><b>${num(st.comp)}</b><span>votos seguros y probables</span></div>
    <div><b>${num(st.total)}</b><span>votantes registrados</span></div>
  </div>
`;
  h += cloudCard();
  if (S.me.rol === 'lider') {
    const mine = visibleList('votantes').filter(v => !S.me.liderId || v.lider === S.me.liderId || v.owner === Cloud.uid);
    const ld = S.me.liderId && DB.get('lideres', S.me.liderId), prom = Number((ld || {}).prometidos || 0);
    h += `<div class="card" style="border:3px solid #1E88E5"><b>🙌 Hola${ld ? ' ' + esc(String(ld.nombre).split(' ')[0]) : ''}, estos son tus votantes</b>
      <div class="bar" style="margin:.5rem 0"><i style="width:${prom ? Math.min(100, Math.round(mine.length * 100 / prom)) : 0}%"></i></div>
      <div class="small muted" style="margin-bottom:.6rem">Has registrado ${num(mine.length)}${prom ? ' de ' + num(prom) + ' que prometiste' : ''}.</div>
      <a class="btn big" href="#/m/votantes/nuevo" style="background:#1E88E5">➕ Registrar votante</a></div>`;
  }
  if (S.me.rol !== 'lider') h += `  <div class="card"><div class="row"><b class="grow">🎯 Meta de votos</b><b>${meta ? num(meta) : '<a href="#/ajustes">Ponla aquí</a>'}</b></div>
    <div class="bar" style="margin:.5rem 0"><i style="width:${pct}%"></i></div>
    <div class="small muted">${meta ? `Llevamos el ${pct}% de la meta. Los líderes prometen ${num(st.prom)} votos.` : 'Escribe la meta en Ajustes para ver el avance.'}</div></div>`;
  if (!standalone) h += `<div class="card" style="border:3px dashed var(--main)"><b>📲 Instala la app en tu celular</b><p class="small muted" style="margin:.3rem 0 .6rem">Así queda como un ícono más y se abre aunque no haya internet.</p>
    ${installEvt ? '<button class="btn big" id="btnInstall">Instalar ahora</button>' : '<a class="btn big" href="#/ayuda">Ver cómo instalarla</a>'}</div>`;
  if (late.length) h += `<a href="#/m/tareas" style="text-decoration:none"><div class="alert r">⚠️ Hay ${late.length} tarea(s) atrasada(s). Toca para verlas.</div></a>`;
  if (hoyEv.length) h += `<div class="card"><b>📅 Hoy</b>${hoyEv.map(x => `<div style="margin-top:.4rem">• <b>${esc(x.hora || '')}</b> ${esc(x.titulo)} <span class="muted">${esc(x.lugar || '')}</span></div>`).join('')}</div>`;
  if (Cloud.status && Cloud.user) h += `<div class="alert ${Cloud.active() ? 'g' : 'y'} small">${esc(Cloud.status)}</div>`;
  h += `<button class="btn wa big" id="waHome" style="margin-bottom:.9rem">📤 Enviar resumen de la campaña por WhatsApp</button>`;
  h += `<div class="grid">${TILES.filter(t => can(t[0]) && (t[0] !== 'equipo' || isBoss())).map(tile).join('')}</div>
  <p class="small muted" style="text-align:center;margin-top:1.4rem">Tu rol: <b>${esc(ROLES[S.me.rol])}</b>${S.me.zona ? ' · Zona: ' + esc(S.me.zona) : ''}</p>`;
  $('#app').innerHTML = h;
  $('#waHome').onclick = () => waShare(`🗳️ *${c.candidato}* — ${c.cargo} de ${c.municipio}\n📅 Faltan ${num(d)} días para las elecciones (${fechaBonita(c.fecha)})\n✅ Votos seguros y probables: ${num(st.comp)}${meta ? ' de ' + num(meta) + ' (' + pct + '%)' : ''}\n👥 Votantes registrados: ${num(st.total)}\n🧑‍🤝‍🧑 Votos prometidos por líderes: ${num(st.prom)}${hoyEv.length ? '\n\n📅 *Hoy:*\n' + hoyEv.map(x => `• ${x.hora || ''} ${x.titulo} ${x.lugar ? '(' + x.lugar + ')' : ''}`).join('\n') : ''}`);
  const bi = $('#btnInstall'); if (bi) bi.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; route(); };
}
// Tarjeta grande para conectarse al equipo (evita que alguien vea la app vacía sin saber por qué)
function cloudCard() {
  if (Cloud.active()) return Cloud.user && S.me.rol === 'voluntario' ? `<div class="alert b small">👋 Entraste al equipo como <b>voluntario</b>. El administrador te asignará tu rol (líder, coordinador…) para que veas y registres más información.</div>` : '';
  const btn = '<button class="btn big" data-login="1" style="background:#4285F4">🔐 Entrar con Google</button>';
  if (S.cloud.pending) return `<div class="card" style="border:3px solid #4285F4"><b>👋 Te invitaron al equipo de campaña de ${esc(S.cfg.candidato)}</b><p class="small muted" style="margin:.3rem 0 .7rem">Toca el botón y entra con tu cuenta de Google. En segundos verás la información del equipo.</p>${btn}</div>`;
  if (S.cloud.team && !Cloud.user) return `<div class="card" style="border:3px solid #4285F4"><b>🔐 Entra para ver la información del equipo</b><p class="small muted" style="margin:.3rem 0 .7rem">Sin entrar, solo ves lo que hay guardado en este celular.</p>${btn}</div>`;
  if (!S.cloud.team && S.me.rol === 'gerente') return `<div class="card" style="border:3px dashed #F9A825"><b>⚠️ Tus datos están solo en este celular</b><p class="small muted" style="margin:.3rem 0 .7rem">Para que el equipo vea lo que registras, entra con Google y crea el equipo. Después invita a los demás desde Ajustes.</p><a class="btn big" href="#/ajustes" style="background:#F9A825;color:#3b2f00">☁️ Conectar el equipo</a></div>`;
  return '';
}
document.addEventListener('click', e => {
  if (!e.target.closest('[data-login]')) return;
  if (!window.firebase || !Cloud.db) { toast('Conectando con la nube… intenta de nuevo en unos segundos.'); Cloud.init(); return; }
  Cloud.login();
});
function tile(t) {
  const [k, tt, ic, c, d, tc0] = t; const m = M[k];
  const href = m ? `#/m/${k}` : `#/${k}`;
  const n = m ? visibleList(k).length : null;
  return `<a class="tile" href="${href}" style="background:${m ? m.c : c};color:${(m ? m.tc : tc0) || '#fff'}">${n != null ? `<span class="num">${num(n)}</span>` : ''}<span class="ic">${m ? m.ic : ic}</span><span>${esc(m ? m.t : tt)}<br><small>${esc(m ? m.d : d)}</small></span></a>`;
}

// ---------- LISTAS ----------
function visibleList(k) {
  let arr = DB.list(k);
  const hasZona = M[k] && M[k].fields.some(f => f.k === 'zona');
  if (S.me.rol === 'coordinador' && S.me.zona && hasZona && k !== 'zonas') arr = arr.filter(x => !x.zona || x.zona === S.me.zona || x.owner === Cloud.uid);
  if (S.me.rol === 'lider' && k === 'votantes' && Cloud.active()) arr = arr.filter(x => x.owner === Cloud.uid);
  if (!isAdmin() && !PRIVATE_COLS.includes(k)) arr = arr.filter(x => !Array.isArray(x.ver) || x.ver.includes(S.me.rol));
  return arr;
}
const listState = {};
function list(k) {
  header(true);
  const m = M[k], st = listState[k] = listState[k] || { q: '', zona: '', f: {} };
  const canEdit = m.edit !== 'boss' || isBoss();
  const zonas = [...new Set(DB.list('zonas').map(z => z.nombre).concat(DB.list(k).map(x => x.zona)).filter(Boolean))].sort();
  const hasZona = m.fields.some(f => f.k === 'zona');
  let h = `<div class="band" style="background:${m.c};color:${m.tc || '#fff'}"><span class="ic">${m.ic}</span><div class="grow"><h1>${esc(m.t)}</h1><div class="small">${esc(m.d)}</div></div></div>`;
  if (k === 'finanzas') h += finanzasResumen();
  if (k === 'votantes') h += `<div class="alert b small">🔒 Solo registra personas que autoricen el uso de sus datos. Esos datos son solo para la campaña y no se comparten.</div>`;
  h += `<input id="q" type="search" placeholder="🔎 Buscar…" value="${esc(st.q)}" style="margin-bottom:.6rem">`;
  if (hasZona && zonas.length) h += `<select id="fz" style="margin-bottom:.6rem"><option value="">📍 Todas las zonas</option>${zonas.map(z => `<option ${z === st.zona ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>`;
  (m.filters || []).forEach(fk => { const f = m.fields.find(x => x.k === fk); h += `<select data-f="${fk}" style="margin-bottom:.6rem"><option value="">${esc(f.l)}: todos</option>${f.opts.map(o => `<option ${st.f[fk] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; });
  h += `<div id="res"></div><div class="row" style="margin-top:1rem">${k !== 'votantes' ? '<button class="btn wa sm" id="waList">📤 Enviar esta lista por WhatsApp</button>' : ''}<button class="btn sec sm" id="csv">⬇️ Descargar Excel (CSV)</button></div>`;
  if (canEdit) h += `<a class="btn fab" href="#/m/${k}/nuevo" style="background:${m.c};color:${m.tc || '#fff'}">＋ Nuevo</a>`;
  $('#app').innerHTML = h;
  const draw = () => {
    let arr = visibleList(k).slice();
    const q = st.q.trim().toLowerCase();
    if (q) arr = arr.filter(x => JSON.stringify(x).toLowerCase().includes(q));
    if (st.zona) arr = arr.filter(x => x.zona === st.zona);
    Object.entries(st.f).forEach(([fk, v]) => { if (v) arr = arr.filter(x => x[fk] === v); });
    arr.sort(m.sort || ((a, b) => String(m.title(a)).localeCompare(String(m.title(b)))));
    draw.cur = arr;
    $('#res').innerHTML = `<p class="small muted">${num(arr.length)} en total</p>` + (arr.length ? arr.map(x => card(k, x, canEdit)).join('') :
      `<div class="empty"><div class="ic">${m.ic}</div><p>Todavía no hay nada aquí.${canEdit ? '<br>Toca <b>＋ Nuevo</b> para empezar.' : ''}</p></div>`);
  };
  draw();
  const wl = $('#waList'); if (wl) wl.onclick = () => { const arr = draw.cur || []; if (!arr.length) return toast('La lista está vacía.'); waShare(listText(k, arr)); };
  $('#q').oninput = e => { st.q = e.target.value; draw(); };
  const fz = $('#fz'); if (fz) fz.onchange = e => { st.zona = e.target.value; draw(); };
  document.querySelectorAll('[data-f]').forEach(s => s.onchange = e => { st.f[s.dataset.f] = e.target.value; draw(); });
  $('#csv').onclick = () => exportCsv(k);
  $('#res').onclick = e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const it = DB.get(k, b.dataset.id); if (!it) return;
    const act = b.dataset.act;
    if (act === 'toggle') { it.hecho = !it.hecho; DB.save(k, it); draw(); }
    if (act === 'wa') pickTemplate(it);
    if (act === 'share') waShare(m.share ? m.share(it) : itemText(k, it));
    if (act === 'copy') navigator.clipboard.writeText(m.share(it)).then(() => toast('Copiado ✅'));
    if (act === 'cal') window.open(gcal(it), '_blank');
    if (act === 'access') giveAccess(it);
  };
}
function card(k, x, canEdit) {
  const m = M[k];
  const ph = m.phone && x[m.phone];
  let acts = '';
  if (m.toggle) acts += `<button class="btn sm ${x.hecho ? 'sec' : 'ok'}" data-act="toggle" data-id="${x.id}">${x.hecho ? '↩️ Reabrir' : '✔️ Hecho'}</button>`;
  if (ph) acts += `<a class="btn sm sec" href="tel:${esc(String(ph).replace(/\s/g, ''))}">📞 Llamar</a><button class="btn sm wa" data-act="wa" data-id="${x.id}">💬 WhatsApp</button>`;
  if (k !== 'votantes') acts += `<button class="btn sm wa" data-act="share" data-id="${x.id}">📤 Compartir</button>`;
  if (m.share) acts += `<button class="btn sm sec" data-act="copy" data-id="${x.id}">📋 Copiar</button>`;
  if (k === 'lideres' && isBoss()) acts += `<button class="btn sm" data-act="access" data-id="${x.id}" style="background:#8E24AA">📲 Dar acceso a la app</button>`;
  if (m.cal && x.fecha) acts += `<button class="btn sm sec" data-act="cal" data-id="${x.id}">📆 A mi calendario</button>`;
  acts += `<a class="btn sm sec" href="#/m/${k}/${x.id}">${canEdit ? '✏️ Editar' : '👁️ Ver'}</a>`;
  return `<div class="item ${x.hecho ? 'done' : ''}" style="--c:${m.c}"><div class="tt">${esc(m.title(x))}</div><div class="small muted">${esc(m.sub(x))}</div><div>${m.chips ? m.chips(x) : ''}${isAdmin() && Array.isArray(x.ver) && x.ver.length < ALL_ROLES.length ? `<span class="chip r">👁️ Solo: ${esc(x.ver.map(r => r === 'gerente' ? 'Admin' : ROLES[r].split(' ')[0]).join(', '))}</span>` : ''}</div><div class="acts">${acts}</div></div>`;
}
function giveAccess(l) {
  if (!Cloud.active()) return openModal(`<h2 style="margin-top:0">📲 Primero conecta la nube</h2><p>Para que ${esc(l.nombre)} registre sus votantes desde su celular, la app debe estar conectada al equipo en la nube (Ajustes › Equipo en la nube, paso 4 de la guía).</p><a class="btn big" href="#/ajustes" onclick="closeModal()">Ir a Ajustes</a>`);
  if (!l.email || !/@/.test(l.email)) { toast('Primero escribe el correo Gmail del líder (toca Editar).', 4500); return; }
  const txt = `Hola ${String(l.nombre).split(' ')[0]} 👋. Te doy acceso a la app de la campaña de ${S.cfg.candidato} para que registres a las personas que nos acompañan.\n\n1️⃣ Abre este enlace en Chrome:\n${inviteLink(l.id)}\n2️⃣ Toca *Entrar con Google* con tu correo ${l.email}\n3️⃣ Toca ⋮ › *Instalar aplicación* para dejarla en tu celular.\n\nAllí verás el botón *➕ Registrar votante*. ¡Gracias por tu compromiso! 🙌`;
  window.open(l.tel ? `https://wa.me/${telWa(l.tel)}?text=${encodeURIComponent(txt)}` : 'https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
}
function pickTemplate(p) {
  const tpls = DB.list('mensajes');
  const first = String(p.nombre || p.persona || p.testigo || p.conductor || '').split(' ')[0];
  openModal(`<h2 style="margin-top:0">💬 ¿Qué le quieres enviar a ${esc(first || 'esta persona')}?</h2>
    <button class="btn big wa" data-i="-1" style="margin-bottom:.5rem">Abrir chat sin mensaje</button>
    ${tpls.map((t, i) => `<button class="btn big sec" data-i="${i}" style="margin-bottom:.5rem;justify-content:flex-start;text-align:left">${esc(t.titulo)}</button>`).join('')}
    <button class="btn big bad" data-i="x">Cancelar</button>`);
  $('#modalBox').onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    if (b.dataset.i === 'x') return closeModal();
    const i = Number(b.dataset.i), txt = i >= 0 ? fillTpl(tpls[i].texto, first) : '';
    window.open(`https://wa.me/${telWa(p.tel)}${txt ? '?text=' + encodeURIComponent(txt) : ''}`, '_blank'); closeModal();
  };
}
function gcal(x) {
  const d = (x.fecha || '').replace(/-/g, ''); let dates;
  if (x.hora) { const [h, mi] = x.hora.split(':').map(Number); const e = new Date(2000, 0, 1, h + 1, mi); const p = n => String(n).padStart(2, '0'); dates = `${d}T${p(h)}${p(mi)}00/${d}T${p(e.getHours())}${p(e.getMinutes())}00`; }
  else { const [y, mo, da] = x.fecha.split('-').map(Number); const n = new Date(y, mo - 1, da + 1); dates = `${d}/${n.getFullYear()}${String(n.getMonth() + 1).padStart(2, '0')}${String(n.getDate()).padStart(2, '0')}`; }
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(x.titulo)}&dates=${dates}&ctz=America/Bogota&location=${encodeURIComponent(x.lugar || '')}&details=${encodeURIComponent(x.notas || '')}`;
}
function exportCsv(k) {
  const m = M[k], rows = visibleList(k);
  const cols = m.fields.map(f => f.k);
  const cell = v => { v = v === true ? 'Sí' : v === false || v == null ? '' : String(v); return '"' + v.replace(/"/g, '""') + '"'; };
  const val = (x, c) => c === 'lider' ? liderNombre(x[c] || '') : x[c];
  const csv = '\ufeff' + [m.fields.map(f => cell(f.l)).join(';')].concat(rows.map(x => cols.map(c => cell(val(x, c))).join(';'))).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${k}-${hoy()}.csv`; a.click(); toast('Archivo descargado. Ábrelo con Excel o Google Sheets.');
}

// ---------- FORMULARIO ----------
function form(k, id) {
  header(true);
  const m = M[k], x = id ? DB.get(k, id) : {};
  if (id && !x) { location.hash = `#/m/${k}`; return; }
  const ro = m.edit === 'boss' && !isBoss();
  const zonas = [...new Set(DB.list('zonas').map(z => z.nombre).filter(Boolean))].sort();
  const lideres = DB.list('lideres').slice().sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
  if (!id && S.me.rol === 'coordinador' && S.me.zona) x.zona = S.me.zona;
  const myLider = S.me.rol === 'lider' && S.me.liderId;
  if (k === 'votantes' && myLider && !id) { x.lider = S.me.liderId; const ld = DB.get('lideres', S.me.liderId); if (ld && ld.zona) x.zona = x.zona || ld.zona; }
  if (!id && ['finanzas', 'encuestas'].includes(k)) x.fecha = hoy();
  const field = f => {
    const v = x[f.k] ?? '', dis = ro ? 'disabled' : '', rq = f.req ? ' *' : '';
    switch (f.type) {
      case 'textarea': return `<label class="f"><span>${esc(f.l)}${rq}</span><textarea name="${f.k}" ${dis}>${esc(v)}</textarea></label>`;
      case 'check': return `<label class="chk"><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''} ${dis}><span>${esc(f.l)}</span></label>`;
      case 'select': return `<label class="f"><span>${esc(f.l)}${rq}</span><select name="${f.k}" ${dis}><option value="">— Escoge —</option>${f.opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
      case 'seg': return `<div class="f" style="font-weight:700;margin-bottom:.3rem">${esc(f.l)}${rq}</div><div class="seg" data-seg="${f.k}">${f.opts.map(o => `<button type="button" class="${o === v ? 'on' : ''}" ${dis}>${esc(o)}</button>`).join('')}</div><input type="hidden" name="${f.k}" value="${esc(v)}">`;
      case 'zona': return `<label class="f"><span>${esc(f.l)}${rq}</span><input name="${f.k}" list="dl-zonas" value="${esc(v)}" placeholder="Escribe o escoge" ${dis}></label>`;
      case 'lider': if (myLider) return `<input type="hidden" name="${f.k}" value="${esc(S.me.liderId)}"><div class="alert b small">👤 Este votante queda registrado a tu nombre.</div>`;
        return `<label class="f"><span>${esc(f.l)}${rq}</span><select name="${f.k}" ${dis}><option value="">— Ninguno —</option>${lideres.map(l => `<option value="${l.id}" ${l.id === v ? 'selected' : ''}>${esc(l.nombre)}${l.zona ? ' (' + esc(l.zona) + ')' : ''}</option>`).join('')}</select></label>`;
      default: return `<label class="f"><span>${esc(f.l)}${rq}</span><input name="${f.k}" type="${f.type === 'number' ? 'number' : f.type || 'text'}" ${f.type === 'number' ? 'inputmode="numeric"' : ''} value="${esc(v)}" ${dis}></label>`;
    }
  };
  let h = `<div class="band" style="background:${m.c};color:${m.tc || '#fff'}"><span class="ic">${m.ic}</span><h1>${id ? (ro ? 'Ver' : 'Editar') : 'Nuevo'} · ${esc(m.t)}</h1></div>
  <form id="frm" class="card" autocomplete="off">${m.fields.map(field).join('')}
  ${isAdmin() && !PRIVATE_COLS.includes(k) ? `<div class="card" style="background:var(--bg);margin:.4rem 0 1rem"><b>👁️ ¿Quién puede ver esto?</b><p class="small muted" style="margin:.2rem 0 .5rem">Los administradores siempre lo ven.</p>${ALL_ROLES.filter(r => r !== 'gerente').map(r => `<label class="chk" style="margin-bottom:.4rem;background:var(--card)"><input type="checkbox" data-ver="${r}" ${!Array.isArray(x.ver) || x.ver.includes(r) ? 'checked' : ''}><span>${esc(ROLES[r])}</span></label>`).join('')}</div>` : ''}
  <datalist id="dl-zonas">${zonas.map(z => `<option value="${esc(z)}">`).join('')}</datalist>
  ${ro ? '' : `<button class="btn big" type="submit" style="background:${m.c};color:${m.tc || '#fff'}">💾 Guardar</button>`}
  ${id && !ro && (isBoss() || x.owner === Cloud.uid || !Cloud.active()) ? '<button class="btn big bad" type="button" id="del" style="margin-top:.6rem">🗑️ Borrar</button>' : ''}
  </form>`;
  if (k === 'propuestas' && x.texto) h += `<button class="btn big wa" id="shr">💬 Compartir esta propuesta</button>`;
  $('#app').innerHTML = h;
  document.querySelectorAll('[data-seg]').forEach(g => g.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const inp = $(`#frm [name="${g.dataset.seg}"]`); const on = b.classList.contains('on');
    g.querySelectorAll('button').forEach(z => z.classList.remove('on'));
    if (!on) { b.classList.add('on'); inp.value = b.textContent; } else inp.value = '';
  });
  const shr = $('#shr'); if (shr) shr.onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(m.share(x)), '_blank');
  if (ro) return;
  $('#frm').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target), it = Object.assign({}, x);
    for (const f of m.fields) {
      let v = f.type === 'check' ? !!e.target.elements[f.k].checked : String(fd.get(f.k) ?? '').trim();
      if (f.type === 'number' && v !== '') v = Number(v);
      if (f.req && (v === '' || v === false)) {
        if (f.k === 'autoriza') return toast('⚠️ Sin la autorización de la persona no se pueden guardar sus datos.', 4000);
        return toast(`⚠️ Falta: ${f.l}`);
      }
      it[f.k] = v;
    }
    if (k === 'votantes' && it.cedula && DB.list('votantes').some(v => v.cedula == it.cedula && v.id !== it.id)) return toast('⚠️ Ya hay un votante con esa cédula.', 3500);
    if (isAdmin() && !PRIVATE_COLS.includes(k)) it.ver = ['gerente'].concat([...document.querySelectorAll('[data-ver]')].filter(c => c.checked).map(c => c.dataset.ver));
    if (k === 'lideres' && it.email) it.email = it.email.toLowerCase();
    if (k === 'zonas' && it.nombre) it.nombre = it.nombre.replace(/\s+/g, ' ');
    DB.save(k, it); toast('Guardado ✅'); history.back();
  };
  const del = $('#del'); if (del) del.onclick = () => {
    openModal(`<h2 style="margin-top:0">¿Borrar este registro?</h2><p>Esta acción no se puede deshacer.</p><div class="row"><button class="btn bad grow" id="yes">Sí, borrar</button><button class="btn sec grow" id="no">No</button></div>`);
    $('#no').onclick = closeModal; $('#yes').onclick = () => { DB.del(k, id); closeModal(); toast('Borrado'); history.back(); };
  };
}

// ---------- FINANZAS: resumen ----------
function finanzasResumen() {
  const f = DB.list('finanzas');
  const ing = f.filter(x => x.tipo === 'Ingreso').reduce((s, x) => s + Number(x.valor || 0), 0);
  const gas = f.filter(x => x.tipo === 'Gasto').reduce((s, x) => s + Number(x.valor || 0), 0);
  const tope = Number(S.cfg.tope || 0), pct = tope ? Math.round(gas * 100 / tope) : 0;
  let h = `<div class="stat"><div><b style="color:var(--ok)">${money(ing)}</b><span>Ingresos</span></div><div><b style="color:var(--bad)">${money(gas)}</b><span>Gastos</span></div><div><b>${money(ing - gas)}</b><span>Saldo</span></div></div>`;
  if (tope) h += `<div class="card"><div class="row"><b class="grow">Tope legal de gastos</b><b>${money(tope)}</b></div><div class="bar" style="margin:.5rem 0"><i style="width:${Math.min(100, pct)}%;background:${pct >= 90 ? 'var(--bad)' : pct >= 70 ? 'var(--warn)' : ''}"></i></div><div class="small ${pct >= 90 ? '' : 'muted'}">${pct >= 100 ? '🚨 ¡Se superó el tope! Revisen con el contador.' : pct >= 90 ? '⚠️ Están muy cerca del tope.' : `Van en el ${pct}% del tope.`}</div></div>`;
  else h += `<div class="alert y small">Escribe en Ajustes el tope de gastos que fije el CNE para ${esc(S.cfg.municipio)}. Todo se reporta en el aplicativo Cuentas Claras, con soporte.</div>`;
  return h;
}

// ---------- DÍA D ----------
function diaD() {
  header(true);
  const mesas = DB.list('mesas'), tr = DB.list('transporte');
  const conT = mesas.filter(x => x.testigo).length, rep = mesas.filter(x => x.reportado);
  const votos = rep.reduce((s, x) => s + Number(x.votos || 0), 0), tot = rep.reduce((s, x) => s + Number(x.total || 0), 0);
  const needT = DB.list('votantes').filter(x => x.transporte);
  const cupos = tr.reduce((s, x) => s + Number(x.cupos || 0), 0);
  const d = diasHasta(S.cfg.fecha);
  let h = `<div class="band" style="background:#1A237E"><span class="ic">🏁</span><div><h1>Día de elecciones</h1><div class="small">${fechaBonita(S.cfg.fecha)} · ${d > 0 ? 'faltan ' + num(d) + ' días' : d === 0 ? '¡ES HOY!' : 'ya pasó'}</div></div></div>
  <h2>📊 Conteo rápido</h2>
  <div class="stat"><div><b>${num(votos)}</b><span>votos nuestros reportados</span></div><div><b>${num(rep.length)}/${num(mesas.length)}</b><span>mesas reportadas</span></div><div><b>${tot ? Math.round(votos * 100 / tot) + '%' : '—'}</b><span>de los votos contados</span></div></div>
  <div class="grid" style="margin-bottom:1rem">
    <a class="tile" href="#/m/mesas" style="background:#1A237E"><span class="num">${num(mesas.length)}</span><span class="ic">🧾</span><span>Mesas y testigos<br><small>${num(conT)} con testigo</small></span></a>
    <a class="tile" href="#/m/transporte" style="background:#5D4037"><span class="num">${num(tr.length)}</span><span class="ic">🚐</span><span>Transporte<br><small>${num(cupos)} cupos</small></span></a>
  </div>`;
  if (mesas.length && conT < mesas.length) h += `<div class="alert r">⚠️ Hay ${mesas.length - conT} mesa(s) sin testigo electoral.</div>`;
  h += `<h2>🚐 Votantes que necesitan transporte (${num(needT.length)})</h2>`;
  h += needT.length ? needT.slice(0, 200).map(v => `<div class="item" style="--c:#5D4037"><div class="tt">${esc(v.nombre)}</div><div class="small muted">${esc([v.zona, v.dir, v.puesto].filter(Boolean).join(' · '))}</div>${v.tel ? `<div class="acts"><a class="btn sm sec" href="tel:${esc(v.tel)}">📞 Llamar</a><a class="btn sm wa" target="_blank" href="https://wa.me/${telWa(v.tel)}?text=${encodeURIComponent(fillTpl(DB.list('mensajes').find(t => t.tipo === 'Día de elecciones')?.texto || 'Hola {nombre}', v.nombre.split(' ')[0]))}">💬 Recordarle</a></div>` : ''}</div>`).join('') : '<p class="muted">Ningún votante ha pedido transporte todavía. Se marca en el registro del votante.</p>';
  h += `<button class="btn wa big" id="waD" style="margin-top:1rem">📤 Enviar conteo por WhatsApp</button>`;
  h += `<h2>✅ Lista del día D</h2><div class="card">${DIA_D_CHECK.map((t, i) => `<label class="chk"><input type="checkbox" data-ck="${i}" ${S.ck && S.ck[i] ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`;
  $('#app').innerHTML = h;
  document.querySelectorAll('[data-ck]').forEach(c => c.onchange = () => { S.ck = S.ck || {}; S.ck[c.dataset.ck] = c.checked; persist(); });
  $('#waD').onclick = () => waShare(`🏁 *Conteo rápido* — ${S.cfg.candidato}\n✅ Votos nuestros: ${num(votos)}\n🧾 Mesas reportadas: ${num(rep.length)} de ${num(mesas.length)}${tot ? '\n📊 ' + Math.round(votos * 100 / tot) + '% de los votos contados' : ''}\n\n` + rep.map(x => `• ${x.puesto} mesa ${x.mesa}: ${num(x.votos)}`).join('\n'));
}
const DIA_D_CHECK = [
  'Todas las mesas tienen testigo electoral con su credencial.',
  'Los testigos saben a qué hora llegar y qué revisar (ver Capacitación).',
  'Vehículos asignados por zona, con conductor y horario.',
  'Lista de votantes que necesitan transporte repartida a los conductores.',
  'Mensaje de recordatorio enviado a todos los votantes el día anterior.',
  'Sede de campaña abierta con alimentación para testigos.',
  'Abogado o persona de apoyo lista para reclamaciones.',
  'Cada testigo reporta en la app y toma foto del formulario E-14 al cierre.'
];

// ---------- TABLERO ----------
function hbar(lbl, val, max, color) { const p = max ? Math.min(100, Math.round(val * 100 / max)) : 0; return `<div class="hb"><div class="lbl"><span>${esc(lbl)}</span><span>${num(val)}${max ? ' / ' + num(max) : ''}</span></div><div class="bar"><i style="width:${p}%;background:${color || ''}"></i></div></div>`; }
function tablero() {
  header(true);
  const v = DB.list('votantes'), st = stats();
  const zonas = [...new Set(DB.list('zonas').map(z => z.nombre).concat(v.map(x => x.zona)).filter(Boolean))];
  const porZona = zonas.map(z => ({ z, n: v.filter(x => x.zona === z && ['Seguro', 'Probable'].includes(x.intencion)).length, meta: Number((DB.list('zonas').find(y => y.nombre === z) || {}).meta || 0) })).sort((a, b) => b.n - a.n);
  const maxZ = Math.max(1, ...porZona.map(x => Math.max(x.n, x.meta)));
  const int = INTENCION.map(i => [i, v.filter(x => x.intencion === i).length]);
  const lid = DB.list('lideres').map(l => ({ n: l.nombre, reg: v.filter(x => x.lider === l.id).length, prom: Number(l.prometidos || 0) })).sort((a, b) => b.reg - a.reg).slice(0, 15);
  const enc = DB.list('encuestas').slice().sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
  const pet = {}; DB.list('peticiones').forEach(p => pet[p.tema] = (pet[p.tema] || 0) + 1);
  const meta = Number(S.cfg.meta || 0);
  let h = `<div class="band" style="background:#00ACC1"><span class="ic">📈</span><h1>Tablero de la campaña</h1></div>
  <div class="card"><h3>🎯 Avance hacia la meta</h3>${hbar('Votos seguros y probables', st.comp, meta, '#43A047')}${hbar('Votos prometidos por líderes', st.prom, meta, '#8E24AA')}${meta ? '' : '<p class="small muted">Pon la meta en Ajustes.</p>'}</div>
  <div class="card"><h3>🗳️ Qué tan seguros están los votantes</h3>${int.map(([i, n], j) => hbar(i, n, v.length, ['#2E7D32', '#1E88E5', '#F9A825', '#C62828'][j])).join('')}</div>
  <div class="card"><h3>🏘️ Votos por barrio / vereda</h3>${porZona.length ? porZona.map(x => hbar(x.z, x.n, x.meta || maxZ, '#00897B')).join('') : '<p class="muted small">Registra votantes con su barrio para ver esta gráfica.</p>'}</div>
  <div class="card"><h3>🧑‍🤝‍🧑 Líderes: registrados vs. prometidos</h3>${lid.length ? lid.map(l => hbar(l.n, l.reg, l.prom || Math.max(1, l.reg), '#8E24AA')).join('') : '<p class="muted small">Aún no hay líderes.</p>'}
  <p class="small muted">Un líder que promete mucho pero registra poco necesita acompañamiento.</p></div>
  <div class="card"><h3>📊 Encuestas en el tiempo</h3>${enc.length ? enc.map(e => hbar(`${fechaBonita(e.fecha)} ${e.zona ? '· ' + e.zona : ''}`, Number(e.nuestro || 0), 100, '#6D4C41')).join('') : '<p class="muted small">Registra encuestas o sondeos para ver la tendencia.</p>'}</div>
  <div class="card"><h3>📣 Lo que más pide la gente</h3>${Object.keys(pet).length ? Object.entries(pet).sort((a, b) => b[1] - a[1]).map(([t, n]) => hbar(t, n, DB.list('peticiones').length, '#EC407A')).join('') : '<p class="muted small">Aún no hay peticiones.</p>'}
  <p class="small muted">Usa esto para escoger los temas de los discursos y de las propuestas.</p></div>`;
  if (can('finanzas')) h += `<div class="card"><h3>💰 Finanzas</h3>${finanzasResumen()}</div>`;
  h += `<button class="btn wa big" id="waT">📤 Enviar este tablero por WhatsApp</button>`;
  $('#app').innerHTML = h;
  $('#waT').onclick = () => waShare(`📈 *Tablero* — ${S.cfg.candidato} (${fechaBonita(hoy())})\n✅ Votos seguros y probables: ${num(st.comp)}${meta ? ' de ' + num(meta) : ''}\n🧑‍🤝‍🧑 Prometidos por líderes: ${num(st.prom)}\n\n*Por barrio:*\n` + porZona.map(x => `• ${x.z}: ${num(x.n)}${x.meta ? ' / ' + num(x.meta) : ''}`).join('\n') + (Object.keys(pet).length ? '\n\n*Lo que más pide la gente:*\n' + Object.entries(pet).sort((a, b) => b[1] - a[1]).map(([t, n]) => `• ${t}: ${n}`).join('\n') : ''));
}

// ---------- CAPACITACIÓN ----------
const GUIAS = [
  ['🗳️ Cómo registrar un votante', `<ol><li>Saluda, preséntate y di que vienes de parte de la campaña.</li><li>Explica para qué se guardan sus datos: invitarlo a eventos, informarle propuestas y apoyarlo el día de elecciones.</li><li><b>Pide su autorización</b> y marca la casilla. Si dice que no, no lo registres.</li><li>Anota nombre, celular, barrio y, si lo sabe, puesto y mesa de votación.</li><li>Marca qué tan seguro es su voto: <i>Seguro, Probable, Indeciso o Contrario</i>. Sé honesto, eso ayuda a planear.</li><li>Pregunta si necesitará transporte el día de elecciones.</li></ol>`],
  ['🔒 Cuidado de los datos (Ley 1581 de 2012)', `<ul><li>Solo se guardan datos de personas que dieron su autorización.</li><li>Los datos son solo para la campaña: no se venden, no se regalan, no se publican.</li><li>Si alguien pide que borren sus datos, se borran.</li><li>No hagas capturas de pantalla de las listas ni las reenvíes por WhatsApp.</li><li>Pon clave o huella a tu celular.</li></ul>`],
  ['🚪 Visita casa a casa en 5 pasos', `<ol><li><b>Saluda</b> con una sonrisa y di tu nombre y el del candidato.</li><li><b>Escucha</b> primero: “¿Qué es lo que más le preocupa del barrio?”.</li><li><b>Conecta</b> esa preocupación con una propuesta (míralas en Propuestas).</li><li><b>Pide el compromiso</b>: “¿Podemos contar con su voto?”.</li><li><b>Registra</b> en la app: votante, petición y qué tan seguro es su voto.</li></ol><p>Visitas cortas (5 minutos), respetuosas y sin discutir.</p>`],
  ['🧾 Qué hace un testigo electoral', `<ul><li>Llega temprano a su mesa con la cédula y la credencial de testigo.</li><li>Observa la apertura y la votación sin interferir.</li><li>Al cierre, vigila el conteo voto por voto.</li><li>Revisa que el formulario E-14 quede bien escrito, sin tachones ni enmendaduras.</li><li><b>Toma foto del E-14</b> y reporta los votos en la app (Día de elecciones › Mesas).</li><li>Si ve algo irregular, lo anota en “Novedades” y avisa al coordinador para hacer la reclamación por escrito.</li></ul>`],
  ['📱 Reglas de oro en redes sociales', `<ul><li>Habla de propuestas, no ataques personales.</li><li>No compartas noticias que no hayas verificado.</li><li>Videos cortos (menos de 60 segundos), con subtítulos y la cara del candidato.</li><li>Responde los comentarios con respeto, aun los negativos.</li><li>Respeta las fechas permitidas para publicidad según el calendario electoral.</li></ul>`],
  ['🎤 Cómo hablar del candidato en 30 segundos', `<ol><li>Quién es: “${esc(S.cfg.candidato)}, candidato a la ${esc(S.cfg.cargo)} de ${esc(S.cfg.municipio)}”.</li><li>Por qué él: su experiencia y lo que ya ha hecho.</li><li>Una propuesta concreta que le sirva a esa persona.</li><li>El pedido: “Cuento con tu voto el ${fechaBonita(S.cfg.fecha)}”.</li></ol>`],
  ['🏁 Día de elecciones', `<ul>${DIA_D_CHECK.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`]
];
function capacitacion() {
  header(true);
  $('#app').innerHTML = `<div class="band" style="background:#B39DDB;color:#1f1640"><span class="ic">🎓</span><h1>Capacitación</h1></div><p class="muted">Guías cortas para que todo el equipo trabaje igual. Toca cada una para abrirla.</p>` +
    GUIAS.map(([t, c], i) => `<details class="guide" ${i === 0 ? 'open' : ''}><summary>${t}</summary><div class="in">${c}<button class="btn wa sm" data-g="${i}">📤 Enviar esta guía por WhatsApp</button></div></details>`).join('');
  $('#app').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; const [t, c] = GUIAS[b.dataset.g]; const d = document.createElement('div'); d.innerHTML = c.replace(/<li>/g, '\n• ').replace(/<\/p>/g, '\n'); waShare(`*${t}*\n${d.textContent.trim()}`); };
}

// ---------- AYUDA PARA INSTALAR ----------
function ayudaInstalar() {
  header(true);
  $('#app').innerHTML = `<div class="band" style="background:var(--main)"><span class="ic">📲</span><h1>Instalar en el celular</h1></div>
  <div class="card"><h3>Android (Chrome)</h3><ol><li>Abre este enlace en <b>Google Chrome</b>.</li><li>Toca los <b>tres puntos ⋮</b> arriba a la derecha.</li><li>Toca <b>“Instalar aplicación”</b> o <b>“Agregar a pantalla principal”</b>.</li><li>Listo: aparece el ícono rojo de ${esc(S.cfg.appNombre)}.</li></ol></div>
  <div class="card"><h3>iPhone (Safari)</h3><ol><li>Abre este enlace en <b>Safari</b>.</li><li>Toca el botón <b>Compartir</b> (cuadrito con flecha hacia arriba).</li><li>Baja y toca <b>“Agregar a inicio”</b>.</li><li>Toca <b>Agregar</b>.</li></ol></div>
  <button class="btn big wa" id="shareApp">💬 Enviar el enlace al equipo por WhatsApp</button>`;
  $('#shareApp').onclick = shareApp;
}
function shareApp() {
  if (!S.cloud.team) return openModal(`<h2 style="margin-top:0">⚠️ Primero crea el equipo</h2><p>Si envías el enlace ahora, la otra persona verá la app <b>vacía</b>, porque tus datos están solo en este celular.</p><p>Ve a <b>Ajustes › Equipo en la nube</b>, entra con Google y toca <b>Crear el equipo</b>. Después usa <b>Invitar por WhatsApp</b>.</p><a class="btn big" href="#/ajustes" onclick="closeModal()">Ir a Ajustes</a>`);
  const txt = `📲 Instala la app de la campaña de ${S.cfg.candidato}: ${S.cloud.team ? inviteLink('') : location.origin + location.pathname}\nÁbrela en Chrome${S.cloud.team ? ', toca *Entrar con Google*' : ''} y luego ⋮ › Instalar aplicación.`;
  window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
}

// ---------- AJUSTES ----------
function ajustes() {
  header(true);
  const c = S.cfg, boss = S.me.rol === 'gerente';
  const cfgField = (k, l, type = 'text', extra = '') => `<label class="f"><span>${l}</span><input name="${k}" type="${type}" value="${esc(c[k])}" ${extra} ${boss ? '' : 'disabled'}></label>`;
  let h = `<div class="band" style="background:#616161"><span class="ic">⚙️</span><h1>Ajustes</h1></div>
  <div class="card"><h3>🔤 Tamaño de letra</h3><div class="seg" id="fsSeg">${[[1, 'Normal'], [1.15, 'Grande'], [1.3, 'Muy grande']].map(([v, l]) => `<button data-v="${v}" class="${Number(c.fs) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
  <label class="chk"><input type="checkbox" id="dark" ${c.dark ? 'checked' : ''}><span>🌙 Modo nocturno</span></label></div>
  <form id="cfgF" class="card"><h3>🧑‍💼 Candidato y campaña</h3>${boss ? '' : '<p class="small muted">Solo los administradores pueden cambiar estos datos.</p>'}
  <div><img class="photoPrev" src="${esc(fotoUrl())}" alt=""></div>
  ${boss ? `<label class="btn sec" style="margin-bottom:.9rem">📷 Cambiar foto del candidato<input type="file" id="foto" accept="image/*" hidden></label>${c.foto ? ' <button type="button" class="btn sec" id="quitarFoto" style="margin-bottom:.9rem">Volver a la foto oficial</button>' : ''}` : ''}
  ${cfgField('candidato', 'Nombre del candidato')}${cfgField('cargo', 'Cargo (Alcaldía, Concejo, Gobernación…)')}${cfgField('municipio', 'Municipio')}${cfgField('depto', 'Departamento')}
  ${cfgField('partido', 'Partido o movimiento')}${cfgField('lema', 'Lema de la campaña')}${cfgField('periodo', 'Periodo')}
  ${cfgField('fecha', 'Fecha de elecciones', 'date')}${cfgField('meta', 'Meta de votos', 'number', 'inputmode="numeric"')}${cfgField('tope', 'Tope legal de gastos (pesos)', 'number', 'inputmode="numeric"')}
  <label class="f"><span>Color principal</span><input name="color" type="color" value="${esc(c.color)}" style="height:3.2rem;padding:.2rem" ${boss ? '' : 'disabled'}></label>
  ${cfgField('appNombre', 'Nombre de la app')}
  ${boss ? '<button class="btn big" type="submit">💾 Guardar datos de la campaña</button>' : ''}</form>`;
  // Nube / equipo
  h += `<div class="card"><h3>☁️ Equipo en la nube</h3>`;
  if (!S.cloud.config) {
    h += `<p class="small">Ahora la app guarda todo <b>solo en este celular</b>. Para que todo el equipo comparta la información, conecta Firebase (gratis). La guía paso a paso viene con la app.</p>
    <label class="f"><span>Pega aquí la configuración de Firebase (firebaseConfig)</span><textarea id="fbCfg" placeholder='{ apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }'></textarea></label>
    <button class="btn big" id="fbSave">Conectar</button>`;
  } else if (!Cloud.user) {
    h += `<p class="small">La nube del equipo está lista. Entra con tu cuenta de Google para trabajar con el equipo.</p><button class="btn big" id="login">Entrar con Google</button>${S.cloud.config.projectId !== DEFAULT_FB.projectId ? '<button class="btn sec sm" id="fbReset" style="margin-top:.6rem">Quitar configuración de Firebase</button>' : ''}`;
  } else if (!S.cloud.team) {
    h += `<p class="small">Hola <b>${esc(Cloud.user.displayName || Cloud.user.email)}</b>.</p>
    <button class="btn big ok" id="newTeam">Crear el equipo de la campaña (soy el gerente)</button>
    <p class="small muted" style="text-align:center">— o —</p>
    <label class="f"><span>Código del equipo que te enviaron</span><input id="code" maxlength="6" style="text-transform:uppercase;font-size:1.4rem;letter-spacing:.2rem;text-align:center"></label>
    <button class="btn big" id="join">Unirme al equipo</button><button class="btn sec sm" id="logout" style="margin-top:.6rem">Salir de la cuenta</button>`;
  } else {
    h += `<p class="small">Conectado como <b>${esc(Cloud.user.displayName || Cloud.user.email)}</b> · Rol: <b>${esc(ROLES[S.me.rol])}</b>${S.me.zona ? ' · Zona: ' + esc(S.me.zona) : ''}</p>
    <div class="small muted">Código del equipo:</div><div class="code">${esc(S.cloud.team)}</div>
    <div class="row" style="margin-top:.6rem"><button class="btn wa grow" id="inv">💬 Invitar por WhatsApp</button>${isBoss() ? '<a class="btn sec grow" href="#/equipo">👥 Ver equipo y roles</a>' : ''}</div>
    <button class="btn sec sm" id="leave" style="margin-top:.6rem">Salir del equipo en este celular</button>`;
  }
  h += `</div>`;
  if (!Cloud.active()) h += `<div class="card"><h3>👁️ Probar la app como otro rol</h3><p class="small muted">Sirve para mostrarle a cada persona lo que verá. Cuando el equipo esté en la nube, el rol lo asigna el gerente.</p>
    <select id="rolSel">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${k === S.me.rol ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="f" style="margin-top:.6rem"><span>Zona (para coordinadores)</span><input id="zonaSel" list="dl-z" value="${esc(S.me.zona)}"></label><datalist id="dl-z">${DB.list('zonas').map(z => `<option value="${esc(z.nombre)}">`).join('')}</datalist></div>`;
  h += `<div class="card"><h3>💾 Copia de seguridad</h3><p class="small muted">Guarda una copia de todos los datos de este celular en un archivo.</p>
    <div class="row"><button class="btn sec grow" id="bk">⬇️ Descargar copia</button><label class="btn sec grow">⬆️ Restaurar copia<input type="file" id="rs" accept=".json,application/json" hidden></label></div></div>
    <div class="card"><a class="btn big sec" href="#/ayuda">📲 Cómo instalar la app</a></div>
    <p class="small muted" style="text-align:center">${esc(c.appNombre)} · versión web 1.5</p>`;
  $('#app').innerHTML = h;

  $('#fsSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.cfg.fs = Number(b.dataset.v); persist(); applyTheme(); ajustes(); };
  $('#dark').onchange = e => { S.cfg.dark = e.target.checked; persist(); applyTheme(); };
  if (boss) {
    $('#cfgF').onsubmit = e => {
      e.preventDefault(); const fd = new FormData(e.target);
      ['candidato', 'cargo', 'municipio', 'depto', 'partido', 'lema', 'periodo', 'fecha', 'color', 'appNombre'].forEach(k => S.cfg[k] = String(fd.get(k) || '').trim());
      ['meta', 'tope'].forEach(k => S.cfg[k] = Number(fd.get(k) || 0));
      persist(); applyTheme(); Cloud.pushCfg(); toast('Guardado ✅'); ajustes();
    };
    $('#foto').onchange = async e => { const f = e.target.files[0]; if (!f) return; S.cfg.foto = await resizeImg(f, 420); persist(); Cloud.pushCfg(); toast('Foto guardada ✅'); ajustes(); };
    const qf = $('#quitarFoto'); if (qf) qf.onclick = () => { S.cfg.foto = ''; persist(); Cloud.pushCfg(); ajustes(); };
  }
  const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
  on('fbSave', async () => {
    const raw = $('#fbCfg').value; let cfg;
    try { const body = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1); cfg = Function('"use strict";return (' + body + ')')(); } catch (e) { return toast('No entendí la configuración. Copia todo el bloque firebaseConfig.', 4000); }
    if (!cfg || !cfg.apiKey || !cfg.projectId) return toast('A la configuración le falta apiKey o projectId.', 4000);
    S.cloud.config = { apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId, storageBucket: cfg.storageBucket, messagingSenderId: cfg.messagingSenderId };
    persist(); toast('Conectando…'); await Cloud.init(); ajustes();
  });
  on('fbReset', () => { delete S.cloud.config; persist(); location.reload(); });
  on('login', () => Cloud.login());
  on('logout', () => firebase.auth().signOut().then(() => ajustes()));
  on('newTeam', () => Cloud.createTeam());
  on('join', () => Cloud.joinTeam($('#code').value.trim().toUpperCase()));
  on('inv', shareApp);
  on('leave', () => { Cloud.stop(); delete S.cloud.team; S.me = { rol: 'gerente', nombre: '', zona: '' }; persist(); toast('Saliste del equipo en este celular.'); ajustes(); });
  const rs = $('#rolSel'); if (rs) rs.onchange = e => { S.me.rol = e.target.value; persist(); toast('Ahora ves la app como ' + ROLES[S.me.rol]); };
  const zs = $('#zonaSel'); if (zs) zs.onchange = e => { S.me.zona = e.target.value.trim(); persist(); };
  on('bk', () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'campanapro', v: 1, fecha: new Date().toISOString(), cfg: S.cfg, data: S.data })], { type: 'application/json' }));
    a.download = `copia-campana-${hoy()}.json`; a.click();
  });
  const rsf = $('#rs'); if (rsf) rsf.onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (j.app !== 'campanapro') throw 0; S.cfg = Object.assign({}, DEFAULT_CFG, j.cfg); S.data = j.data || {}; persist(); applyTheme(); if (Cloud.active()) Cloud.uploadAll(); toast('Copia restaurada ✅'); ajustes(); }
    catch (er) { toast('Ese archivo no es una copia válida de la app.'); }
  };
}
function resizeImg(file, max) {
  return new Promise((ok, no) => {
    const img = new Image(); img.onload = () => {
      const s = Math.min(img.width, img.height), cv = document.createElement('canvas'); cv.width = cv.height = Math.min(max, s);
      cv.getContext('2d').drawImage(img, (img.width - s) / 2, Math.max(0, (img.height - s) / 2 - s * 0.08), s, s, 0, 0, cv.width, cv.height);
      ok(cv.toDataURL('image/jpeg', 0.85)); URL.revokeObjectURL(img.src);
    }; img.onerror = no; img.src = URL.createObjectURL(file);
  });
}

// ---------- EQUIPO (roles) ----------
function equipo() {
  header(true);
  if (!isBoss()) return denied();
  let h = `<div class="band" style="background:#37474F"><span class="ic">👥</span><h1>Equipo y roles</h1></div>
  <div class="card small"><b>Qué ve cada rol:</b><ul style="margin:.4rem 0 0;padding-left:1.2rem">
  <li><b>Administrador</b> (el candidato y una persona más, máximo 2): ve todo, incluidas finanzas, asigna roles y decide quién ve cada publicación.</li><li><b>Coordinador de zona:</b> todo lo de su zona, menos finanzas.</li>
  <li><b>Líder:</b> registra y ve solo sus propios votantes (dale acceso desde Líderes › 📲 Dar acceso), agenda, tareas, mensajes y propuestas.</li><li><b>Voluntario / Testigo:</b> agenda, tareas, mensajes, propuestas y día de elecciones.</li></ul></div>`;
  if (!Cloud.active()) { h += `<div class="alert y">Para manejar el equipo primero conecta la nube en <a href="#/ajustes">Ajustes</a>.</div>`; $('#app').innerHTML = h; return; }
  const mem = Object.values(Cloud.members || {}).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
  const gerente = S.me.rol === 'gerente';
  h += `<p class="small muted">${mem.length} persona(s). Código para invitar: <b>${esc(S.cloud.team)}</b></p>`;
  h += mem.map(p => `<div class="item" style="--c:#37474F"><div class="tt">${esc(p.nombre || p.email)}</div><div class="small muted">${esc(p.email || '')}</div>
    ${gerente && p.uid !== Cloud.uid ? `<div class="row" style="margin-top:.5rem"><select data-rol="${p.uid}" class="grow">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${k === p.rol ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <input data-zona="${p.uid}" class="grow" placeholder="Zona" value="${esc(p.zona || '')}" list="dl-z2"></div>${p.rol === 'lider' ? `<select data-lid="${p.uid}" style="margin-top:.4rem"><option value="">— ¿Qué líder es? —</option>${DB.list('lideres').map(l => `<option value="${l.id}" ${l.id === p.liderId ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}</select>` : ''}` : `<span class="chip b">${esc(ROLES[p.rol] || p.rol)}</span>${p.zona ? `<span class="chip">${esc(p.zona)}</span>` : ''}`}</div>`).join('');
  h += `<datalist id="dl-z2">${DB.list('zonas').map(z => `<option value="${esc(z.nombre)}">`).join('')}</datalist>`;
  $('#app').innerHTML = h;
  document.querySelectorAll('[data-rol]').forEach(s => s.onchange = () => {
    if (s.value === 'gerente' && Object.values(Cloud.members || {}).filter(p => p.rol === 'gerente').length >= 2) { toast('Ya hay 2 administradores. Quítale el rol a uno antes de dar otro.', 4500); return equipo(); }
    Cloud.setMember(s.dataset.rol, { rol: s.value });
  });
  document.querySelectorAll('[data-lid]').forEach(s => s.onchange = () => Cloud.setMember(s.dataset.lid, { liderId: s.value }));
  document.querySelectorAll('[data-zona]').forEach(s => s.onchange = () => Cloud.setMember(s.dataset.zona, { zona: s.value.trim() }));
}

// ---------- NUBE (Firebase, opcional) ----------
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const Cloud = {
  user: null, uid: null, db: null, unsubs: [], members: {}, status: '', _vq: {},
  active() { return !!(this.db && this.user && S.cloud.team); },
  team() { return this.db.collection('teams').doc(S.cloud.team); },
  ref(col) { const t = this.team(); return col === 'votantes' ? t.collection('votantes') : col === 'finanzas' ? t.collection('finanzas') : t.collection('items'); },
  async init() {
    if (!S.cloud.config || this.db) return;
    try {
      for (const f of ['app', 'auth', 'firestore']) await loadScript(`${SDK}firebase-${f}-compat.js`);
      firebase.initializeApp(S.cloud.config);
      this.db = firebase.firestore();
      try { await this.db.enablePersistence({ synchronizeTabs: true }); } catch (e) { }
      firebase.auth().getRedirectResult().catch(e => toast('No se pudo entrar: ' + e.message, 4000));
      firebase.auth().onAuthStateChanged(u => {
        this.user = u; this.uid = u ? u.uid : null;
        if (u && !S.cloud.team && S.cloud.pending) { const p = S.cloud.pending; delete S.cloud.pending; persist(); this.joinTeam(p.code, p.lider); }
        if (u && S.cloud.team) this.start(); else { this.stop(); this.status = u ? '' : '☁️ Entra con Google en Ajustes para sincronizar.'; }
        route();
      });
    } catch (e) { this.status = '⚠️ Sin conexión a la nube. Trabajando en este celular.'; console.warn(e); }
  },
  async login() {
    const p = new firebase.auth.GoogleAuthProvider();
    try { await firebase.auth().signInWithPopup(p); }
    catch (e) { if (/popup|operation-not-supported/.test(e.code || '')) await firebase.auth().signInWithRedirect(p); else toast('No se pudo entrar: ' + (e.message || e), 4500); }
  },
  async createTeam() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = '';
    for (let i = 0; i < 6; i++) code += abc[Math.floor(Math.random() * abc.length)];
    try {
      await this.db.collection('teams').doc(code).set({ owner: this.uid, nombre: S.cfg.candidato, config: S.cfg, creado: Date.now() });
      await this.db.collection('teams').doc(code).collection('members').doc(this.uid).set({ uid: this.uid, nombre: this.user.displayName || '', email: this.user.email || '', rol: 'gerente', zona: '' });
      S.cloud.team = code; S.me.rol = 'gerente'; persist();
      await this.uploadAll(); this.start(); toast('Equipo creado. Código: ' + code, 5000); ajustes();
    } catch (e) { toast('No se pudo crear el equipo: ' + e.message, 5000); }
  },
  async joinTeam(code, liderId) {
    if (code.length !== 6) return toast('El código tiene 6 letras.');
    try {
      const t = await this.db.collection('teams').doc(code).get();
      if (!t.exists) return toast('Ese código no existe. Revísalo.');
      const mref = t.ref.collection('members').doc(this.uid), me = await mref.get().catch(() => null);
      if (!me || !me.exists) {
        const base = { uid: this.uid, nombre: this.user.displayName || '', email: (this.user.email || '').toLowerCase(), zona: '' };
        let ok = false;
        if (liderId) { try { await mref.set(Object.assign({}, base, { rol: 'lider', liderId })); ok = true; } catch (e) { toast('Tu correo no coincide con el que registró la campaña. Entraste como voluntario; pide al administrador que lo revise.', 6000); } }
        if (!ok) await mref.set(Object.assign({}, base, { rol: 'voluntario' }));
      }
      S.cloud.team = code; S.data = {}; S.seeded = true; persist();
      this.start(); toast('¡Bienvenido al equipo! El gerente te asignará tu rol.', 5000); ajustes();
    } catch (e) { toast('No se pudo unir: ' + e.message, 5000); }
  },
  async uploadAll() {
    const ops = [];
    for (const [col, arr] of Object.entries(S.data)) for (const it of arr) {
      if (col === 'votantes' && !it.autoriza) continue;
      if (!it.owner || it.owner === 'local') it.owner = this.uid;
      if (!PRIVATE_COLS.includes(col) && !Array.isArray(it.ver)) it.ver = ALL_ROLES.slice();
      ops.push([this.ref(col).doc(it.id), Object.assign({}, it, { col })]);
    }
    persist();
    for (let i = 0; i < ops.length; i += 400) { const b = this.db.batch(); ops.slice(i, i + 400).forEach(([r, d]) => b.set(r, d)); await b.commit(); }
  },
  stop() { this.unsubs.forEach(u => u()); this.unsubs = []; this.dataUnsubs && this.dataUnsubs.forEach(u => u()); this.dataUnsubs = []; },
  start() {
    this.stop(); this.status = '☁️ Sincronizando con el equipo…';
    const t = this.team();
    this.unsubs.push(t.onSnapshot(d => {
      if (!d.exists) return;
      const c = d.data().config || {}; const keep = { fs: S.cfg.fs, dark: S.cfg.dark };
      S.cfg = Object.assign({}, DEFAULT_CFG, c, keep); persist(); applyTheme(); rerender();
    }, e => this.err(e)));
    this.unsubs.push(t.collection('members').doc(this.uid).onSnapshot(d => {
      if (!d.exists) { this.status = '⚠️ Ya no perteneces a este equipo.'; return; }
      const m = d.data(), changed = m.rol !== S.me.rol || m.zona !== S.me.zona || (m.liderId || '') !== (S.me.liderId || '') || !this.dataUnsubs || !this.dataUnsubs.length;
      S.me = { rol: m.rol, zona: m.zona || '', nombre: m.nombre, liderId: m.liderId || '' }; persist();
      if (changed) this.listenData();
      rerender();
    }, e => this.err(e)));
  },
  listenData() {
    (this.dataUnsubs || []).forEach(u => u()); this.dataUnsubs = []; this.members = {};
    const t = this.team(), rol = S.me.rol;
    const shared = ['lideres', 'zonas', 'agenda', 'tareas', 'mensajes', 'propuestas', 'peticiones', 'redes', 'encuestas', 'mesas', 'transporte'];
    const itemsQ = rol === 'gerente' ? t.collection('items') : t.collection('items').where('ver', 'array-contains', rol);
    this.dataUnsubs.push(itemsQ.onSnapshot(s => {
      const g = {}; shared.forEach(c => g[c] = []);
      s.forEach(d => { const x = d.data(); if (g[x.col]) g[x.col].push(x); });
      Object.assign(S.data, g); persist();
      this.status = s.metadata.fromCache ? '📴 Sin internet: guardando en el celular, se enviará al volver la señal.' : '☁️ Conectado con el equipo ' + S.cloud.team;
      rerender();
    }, e => this.err(e)));
    if (rol === 'gerente') this.dataUnsubs.push(t.collection('finanzas').onSnapshot(s => { S.data.finanzas = s.docs.map(d => d.data()); persist(); rerender(); }, e => this.err(e)));
    else S.data.finanzas = [];
    // votantes según rol (las reglas de seguridad exigen estas mismas consultas)
    const V = t.collection('votantes'); this._vq = {};
    const qs = rol === 'gerente' ? { all: V } : rol === 'coordinador' && S.me.zona ? { z: V.where('zona', '==', S.me.zona), o: V.where('owner', '==', this.uid) } : { o: V.where('owner', '==', this.uid) };
    Object.entries(qs).forEach(([k, q]) => this.dataUnsubs.push(q.onSnapshot(s => {
      this._vq[k] = s.docs.map(d => d.data());
      const map = {}; Object.values(this._vq).flat().forEach(x => map[x.id] = x);
      S.data.votantes = Object.values(map); persist(); rerender();
    }, e => this.err(e))));
    if (isBoss()) this.dataUnsubs.push(t.collection('members').onSnapshot(s => { this.members = {}; s.forEach(d => this.members[d.id] = Object.assign({ uid: d.id }, d.data())); if (location.hash === '#/equipo') equipo(); }, e => this.err(e)));
  },
  err(e) { console.warn(e); this.status = '⚠️ Error de la nube: ' + (e.code === 'permission-denied' ? 'sin permiso (revisa las reglas de Firebase o tu rol).' : e.message); rerender(); },
  push(col, item) { if (!this.active()) return; this.ref(col).doc(item.id).set(Object.assign({}, item, { col })).catch(e => this.err(e)); },
  remove(col, id) { if (!this.active()) return; this.ref(col).doc(id).delete().catch(e => this.err(e)); },
  pushCfg() { if (!this.active() || S.me.rol !== 'gerente') return; const c = Object.assign({}, S.cfg); delete c.fs; delete c.dark; this.team().update({ config: c }).catch(e => this.err(e)); },
  setMember(uid, patch) { this.team().collection('members').doc(uid).update(patch).then(() => toast('Actualizado ✅')).catch(e => this.err(e)); }
};
// Volver a dibujar sin perder lo que el usuario está escribiendo
let _rr; function rerender() { clearTimeout(_rr); _rr = setTimeout(() => { const h = location.hash; if (/\/(nuevo|[a-z0-9]{10,})$/.test(h) || h === '#/ajustes') { header(true); return; } const y = scrollY; route(); scrollTo(0, y); }, 250); }

// ---------- arranque ----------
seed();
applyTheme();
route();
Cloud.init();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
