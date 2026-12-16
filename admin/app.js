// ===== Distribuidora Maya: núcleo (datos, productos, sesión, sincronización) =====
window.M = (() => {
const SB_URL = 'https://wnuramoensreqywxpwqm.supabase.co';
const SB_KEY = 'sb_publishable_pRT0J0znU3XcvTlnqW805w_6_8vsggd';
// la sesión dura mientras la app esté abierta: al cerrarla y volver a abrirla pide email y contraseña
try { for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k); } catch (e) {}
const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storage: window.sessionStorage } });
const VERSION = 2;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const guardar = (k, v) => { try { localStorage.setItem('maya.' + k, JSON.stringify(v)); } catch (e) {} };
const leer = (k, d) => { try { const v = localStorage.getItem('maya.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const CF = 'Consumidor final';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// ---------- texto y dinero (mismo criterio que el Facturador) ----------
function conMarca(desc, marca) {
  if (!marca || marca.toLowerCase() === 'accesorios') return desc;
  if (/Tan Natural\s*$/i.test(desc)) marca = 'Tan Natural';
  let t = desc.replace(/^(NOV|FRI|FRILAYP|LAPUI|ROU)\s*-\s*/i, '');
  let pat = marca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (norm(marca).replace(/ /g, '') === 'system3') pat = 'Sys?tem(\\s?\\d)?';
  t = t.replace(new RegExp('(?<![\\p{L}\\p{N}_])' + pat + '(?![\\p{L}\\p{N}_])', 'giu'), ' ').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '');
  return t ? marca + ' ' + t : desc;
}
const cent = n => BigInt(Math.round(Number(n) * 100));          // número con 2 decimales -> centavos
const aNum = c => Number(c) / 100;                                 // centavos -> número
function leerNumero(t) {                                           // "2.500,50", "$ 2500", "2500.5"
  let s = String(t ?? '').replace(/[$\s ]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes('.')) { const p = s.split('.'); if (p.length > 2 || p[p.length - 1].length === 3) s = s.replace(/\./g, ''); }
  const n = Number(s); return isFinite(n) ? n : null;
}
const cant = n => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

// ---------- datos ----------
const D = { prods: [], porNombre: new Map(), porCod: new Map(), tonos: [], baseDeTono: new Map(), clientes: [], marcas: [], nErr: 0 };
function codClave(c) { let t = String(c ?? '').trim(); if (/^\d+$/.test(t)) t = t.replace(/^0+/, '') || '0'; return norm(t); }
function armar(P, T, C, CL) {
  if (C) for (const [k, v] of Object.entries(C)) { if (k in CFG && v !== '' && !isNaN(Number(v))) CFG[k] = Number(v); CFG.datos[k] = v; }
  D.prods = P.map(x => ({ desc: x.descripcion, l1: String(x.lista1), marca: x.marca || '', cod: x.codigo || '', u: x.unidades || 1, fija: x.lista3_fija ? String(x.lista3_fija) : '' }))
    .map(p => ({ ...p, nom: conMarca(p.desc, p.marca) }));
  D.prods.sort((a, b) => a.nom.localeCompare(b.nom, 'es'));
  D.prods.forEach((p, i) => { p.i = i; p.k = norm(p.nom + ' ' + p.desc + ' ' + p.cod); p.err = !p.cod ? 'Sin código de barras' : Number(p.l1) <= 0 ? 'Sin precio' : ''; });
  D.porNombre = new Map(D.prods.map(p => [p.desc, p]));
  D.porCod = new Map();
  const addCod = (c, p) => { const k = codClave(c); if (!k) return; if (!D.porCod.has(k)) D.porCod.set(k, []); D.porCod.get(k).push(p); };
  D.prods.forEach(p => addCod(p.cod, p));
  D.tonos = []; D.baseDeTono = new Map();
  for (const t of T) {
    const b = D.prods.find(p => norm(p.cod) === norm(t.codigo_base));
    if (!b || D.porNombre.has(t.nombre)) continue;
    const x = { desc: t.nombre, nom: conMarca(t.nombre, b.marca), l1: b.l1, fija: b.fija, u: b.u, marca: b.marca, cod: t.codigo.toUpperCase(), alias: t.alias || '', esTono: true, base: b };
    x.k = norm(x.nom + ' ' + x.cod + ' ' + x.alias);
    D.tonos.push(x); D.porNombre.set(x.desc, x); D.baseDeTono.set(x.desc, b.desc);
    addCod(x.cod, x); (x.alias ? x.alias.split(',') : []).forEach(a => addCod(a, x));
  }
  D.marcas = [...new Set(D.prods.map(p => p.marca).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  D.nErr = D.prods.filter(p => p.err).length;
  if (CL) { D.clientes = CL.map(c => ({ id: c.id, nombre: c.nombre, tel: c.telefono || '', lista: c.lista || 3, dir: c.direccion || '', notas: c.notas || '' })); D.clientes.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')); }
  $('#dlClientes').innerHTML = [CF].concat(D.clientes.map(c => c.nombre)).map(n => `<option value="${esc(n)}">`).join('');
  $('#mInfo').textContent = `${D.prods.length} productos, ${D.tonos.length} tonos y ${D.clientes.length} clientes.`;
  document.dispatchEvent(new Event('datos'));
}
async function todo(tabla, orden) {
  let r = [], d = 0;
  for (;;) { const { data, error } = await sb.from(tabla).select('*').order(orden).range(d, d + 999); if (error) throw error; r = r.concat(data); if (data.length < 1000) return r; d += 1000; }
}
async function cargar() {
  const c = leer('cache', null);
  if (c && !D.prods.length) armar(c.p, c.t, c.c, c.cl);
  try {
    const [p, t, cf, cl] = await Promise.all([todo('productos', 'id'), todo('tonos', 'codigo'), todo('config', 'clave'), todo('clientes', 'nombre')]);
    const C = Object.fromEntries(cf.map(x => [x.clave, x.valor]));
    guardar('cache', { p, t, c: C, cl });
    armar(p, t, C, cl);
    await numerosDelServidor();
    estado();
  } catch (e) { estado(); if (!c) toast('No pude cargar los productos. Revisá la conexión.'); }
}

// ---------- punto de venta de este equipo y numeración ----------
let punto = leer('punto', 0);
const numKey = tipo => 'ult.' + tipo + '.' + punto;
async function numerosDelServidor() {
  if (!punto) return;
  for (const tipo of ['venta', 'presupuesto']) {
    const { data } = await sb.from('comprobantes').select('numero').eq('tipo', tipo).eq('punto', punto).order('numero', { ascending: false }).limit(1);
    const m = data && data[0] ? data[0].numero : 0;
    if (m > leer(numKey(tipo), 0)) guardar(numKey(tipo), m);
  }
  document.dispatchEvent(new Event('numeros'));
}
const proximo = tipo => leer(numKey(tipo), 0) + 1;
const usarNumero = (tipo, n) => { if (n > leer(numKey(tipo), 0)) guardar(numKey(tipo), n); };
const numTexto = (pv, n) => String(pv).padStart(4, '0') + '-' + String(n).padStart(8, '0');
async function elegirPunto(obligatorio) {
  const usados = new Set();
  try { const { data } = await sb.from('comprobantes').select('punto').limit(5000); (data || []).forEach(x => usados.add(x.punto)); } catch (e) {}
  const html = `<h2>Punto de venta de este equipo</h2>
    <p class="meta">Cada equipo tiene su número, así los comprobantes nunca se repiten aunque se venda sin internet. Mientras sigas usando el Facturador, usá números que el Facturador no usa (1, 2 y 3 ya son suyos): por ejemplo 11 en el celular, 12 en la compu 2 y 13 en la Hasar.</p>
    <input class="inp" id="pNum" type="number" min="1" max="9999" inputmode="numeric" value="${punto || ''}" placeholder="Número">
    <p class="nota">${usados.size ? 'Ya usados en la base: ' + [...usados].sort((a, b) => a - b).join(', ') : ''}</p>
    <div class="dos">${obligatorio ? '' : '<button class="btn2" data-r="">Cancelar</button>'}<button class="btn" data-r="ok" ${obligatorio ? 'style="grid-column:1/-1"' : ''}>Guardar</button></div>`;
  const r = await abrir(html, d => d.querySelector('#pNum').focus());
  if (r !== 'ok') return;
  const n = parseInt($('#pNum').value);
  if (!(n > 0)) { toast('Poné un número de punto de venta.'); return elegirPunto(obligatorio); }
  punto = n; guardar('punto', n); mostrarPunto(); await numerosDelServidor().catch(() => {});
}
function mostrarPunto() { $('#mPunto').textContent = punto ? `Punto de venta ${String(punto).padStart(4, '0')}` : 'Sin punto de venta'; }

// ---------- diálogo genérico: abrir(html) -> devuelve el data-r del botón tocado ----------
function abrir(html, alAbrir) {
  return new Promise(res => {
    const d = $('#dlg'); $('#dlgC').innerHTML = html;
    const fin = v => { d.onclick = null; d.oncancel = null; if (d.open) d.close(); res(v); };
    d.onclick = e => { const b = e.target.closest('[data-r]'); if (b) fin(b.dataset.r); else if (e.target === d) fin(''); };
    d.oncancel = e => { e.preventDefault(); fin(''); };
    d.showModal(); if (alAbrir) alAbrir(d);
  });
}
const preguntar = (t, m, si = 'Confirmar', no = 'Cancelar') => abrir(`<h2>${esc(t)}</h2><p class="meta">${esc(m).replace(/\n/g, '<br>')}</p><div class="dos"><button class="btn2" data-r="">${esc(no)}</button><button class="btn" data-r="ok">${esc(si)}</button></div>`).then(r => r === 'ok');
function toast(m, ms = 2800) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms); }

// ---------- cola: lo que se guarda sin internet y se sube después ----------
let cola = leer('cola', []);
let subiendo = false, ultimoError = '';
function encolar(op) { cola.push(op); guardar('cola', cola); estado(); subir(); }
async function subir() {
  if (subiendo || !cola.length || !navigator.onLine) { estado(); return; }
  subiendo = true;
  try {
    while (cola.length) {
      const op = cola[0];
      if (op.op === 'guardar') {
        const { items, ...c } = op.comp;
        let e = (await sb.from('comprobantes').upsert(c)).error; if (e) throw e;
        e = (await sb.from('comprobante_items').delete().eq('comprobante_id', c.id)).error; if (e) throw e;
        if (items.length) { e = (await sb.from('comprobante_items').insert(items.map((it, k) => ({ ...it, comprobante_id: c.id, orden: k })))).error; if (e) throw e; }
      } else if (op.op === 'cambiar') {
        const e = (await sb.from('comprobantes').update({ ...op.campos, actualizado: new Date().toISOString() }).eq('id', op.id)).error; if (e) throw e;
      } else if (op.op === 'cliente') {
        const e = (await sb.from('clientes').insert(op.cli)).error; if (e && e.code !== '23505') throw e;
      }
      cola.shift(); guardar('cola', cola); ultimoError = '';
    }
  } catch (e) { ultimoError = e.message || String(e); }
  subiendo = false; estado();
  document.dispatchEvent(new Event('subido'));
}
function estado() {
  const b = $('#estado'), n = cola.length, on = navigator.onLine;
  b.classList.toggle('off', !!n || !on); b.classList.toggle('mal', !!ultimoError && on);
  $('#estadoTxt').textContent = n ? `${n} sin subir` : on ? 'Todo subido' : 'Sin internet';
}
$('#estado').addEventListener('click', () => {
  const n = cola.length;
  abrir(`<h2>${n ? 'Hay ' + n + ' cambio' + (n > 1 ? 's' : '') + ' sin subir' : 'Todo subido'}</h2>
    <p class="meta">${n ? 'Quedaron guardados en este equipo y se suben solos cuando hay internet. No cierres sesión ni borres los datos del navegador hasta que diga "Todo subido".' : 'Todas las ventas de este equipo están en la base de datos. Podés apagar tranquilo.'}</p>
    ${ultimoError ? `<p class="err">Último error: ${esc(ultimoError)}</p>` : ''}
    <div class="dos"><button class="btn2" data-r="">Cerrar</button><button class="btn" data-r="ok">${n ? 'Subir ahora' : 'Actualizar datos'}</button></div>`)
    .then(r => { if (r === 'ok') { subir(); cargar(); } });
});
addEventListener('online', () => { subir(); cargar(); }); addEventListener('offline', estado);
setInterval(() => { if (cola.length) subir(); }, 30000);

// ---------- productos ----------
let plista = leer('lista', 3), marca = '', soloErr = false, q = '', lim = 60;
function chips() {
  $('#chips').innerHTML = [`<button data-m="" aria-pressed="${!marca && !soloErr}">Todas</button>`]
    .concat(D.marcas.map(m => `<button data-m="${esc(m)}" aria-pressed="${marca === m}">${esc(m)}</button>`))
    .concat(`<button class="err" data-e="1" aria-pressed="${soloErr}">Con errores (${D.nErr})</button>`).join('');
}
// búsqueda compartida (Productos y Vender): devuelve [{p, tono}]
function buscar(texto, { conErr = false, m = '' } = {}) {
  const w = norm(texto).split(/\s+/).filter(Boolean), ok = k => w.every(x => k.includes(x));
  const k1 = w.length === 1 ? codClave(w[0]) : '';
  let r = D.prods.filter(p => (!m || p.marca === m) && (!conErr || p.err) && ok(p.k));
  let rt = w.length && !conErr ? D.tonos.filter(t => (!m || t.marca === m) && ok(t.k)) : [];
  const tonoCod = tonosQueEmpiezan(texto);
  if (tonoCod.length) rt = tonoCod.concat(rt.filter(t => !tonoCod.includes(t)));
  const exacto = k1 && D.porCod.get(k1) || [];
  const out = exacto.map(x => x).concat(rt.filter(t => !exacto.includes(t)), r.filter(p => !exacto.includes(p)));
  if (!out.length && w.length && !conErr) return difuso(w, m);
  return out;
}
// tolera errores de tipeo ("fidete" -> "fidelite"), como el Facturador
function dist(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
function difuso(w, m) {
  return D.prods.filter(p => (!m || p.marca === m) && w.every(x => {
    if (p.k.includes(x)) return true;
    const tol = /^\d+$/.test(x) ? 0 : x.length >= 6 ? 2 : x.length >= 4 ? 1 : 0;
    return tol > 0 && p.k.split(/[\s\-()/,.]+/).some(t => dist(x, t.slice(0, x.length)) <= tol);
  }));
}
// "f933", "F 9.33", "fna6": tonos cuyo código empieza así (el exacto primero)
function tonosQueEmpiezan(t) {
  const k = String(t).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (k.length < 2 || k[0] !== 'F') return [];
  let r = D.tonos.filter(x => x.cod.startsWith(k));
  if (!r.length) { const e = (D.porCod.get(norm(k)) || []).filter(x => x.esTono); r = e; }
  return r.sort((a, b) => a.cod.length - b.cod.length || (a.cod < b.cod ? -1 : 1));
}
// "f1 x6" -> {cod:'f1', n:6}
function cantidadTono(t) {
  const m = String(t).trim().match(/^(f\S.*?|f\s.*?)\s*x\s*(\d{0,4})$/i);
  if (!m || !tonosQueEmpiezan(m[1]).length) return null;
  return { cod: m[1].trim(), n: parseInt(m[2]) || 0 };
}
function tonoExacto(t) { const k = norm(String(t).replace(/[^\p{L}\p{N}]/gu, '')); const r = D.porCod.get(k) || []; return r.length === 1 && r[0].esTono ? r[0] : null; }

function fila(x) {
  const p = x.esTono ? x : x, l = plista;
  const caja = l !== 3 && p.u > 1;
  const sub = caja ? `<small>caja · ${esc(plata(precioUnidad(p, l)))} c/u</small>` : l === 3 && p.u > 1 ? '<small>(x unidad)</small>' : '';
  const meta = x.esTono ? `<span class="tag">Tono ${esc(x.cod)}</span>${esc(x.base.nom)}` : `${p.err ? `<span class="tag e">${esc(p.err)}</span>` : ''}${esc(p.cod)}${p.u > 1 ? ' · trae ' + p.u : ''}`;
  return `<button class="prod" data-n="${esc(x.desc)}"><span class="d"><b>${esc(x.nom)}</b><small>${meta}</small></span><span class="p"><span class="num">${esc(plata(precioProd(p, l)))}</span>${sub}</span></button>`;
}
function render() {
  const items = q.trim() ? buscar(q, { conErr: soloErr, m: marca }) : D.prods.filter(p => (!marca || p.marca === marca) && (!soloErr || p.err));
  $('#info').textContent = items.length ? `${items.length} producto${items.length > 1 ? 's' : ''} · precios de lista ${plista}` : '';
  $('#lista').innerHTML = items.length ? items.slice(0, lim).map(fila).join('') + (items.length > lim ? `<button class="mas" id="mas">Ver más</button>` : '')
    : `<p class="vacio">${D.prods.length ? 'No encontré productos con “' + esc(q) + '”.' : 'Cargando productos…'}</p>`;
}
function detalle(p) {
  const rows = [1, 2, 3].map(l => {
    let sub = '';
    if (p.u > 1 && l !== 3) sub = `<small>caja de ${p.u} · ${esc(plata(precioUnidad(p, l)))} c/u</small>`;
    if (p.u > 1 && l === 3) sub = '<small>por unidad</small>';
    if (l === 3 && p.fija) sub = '<small>precio fijo</small>';
    return `<div class="fila${l === plista ? ' on' : ''}"><span class="l">Lista ${l}</span><span class="v"><span class="num">${esc(plata(precioProd(p, l)))}</span>${sub}</span></div>`;
  }).join('');
  abrir(`<h2>${esc(p.nom)}</h2><p class="meta">${p.esTono ? 'Tono ' + esc(p.cod) + ' · ' + esc(p.base.nom) + ' · ' : ''}${esc(p.marca || 'Sin marca')}${!p.esTono && p.cod ? ' · código ' + esc(p.cod) : ''}</p>
    <div class="precios" style="display:grid;gap:10px">${rows}</div>${p.err ? `<p class="nota">⚠ ${esc(p.err)}</p>` : ''}<button class="cerrar" data-r="">Cerrar</button>`);
}
function marcarLista() { document.querySelectorAll('#pListas button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === plista)); }
let deb;
$('#q').addEventListener('input', e => { clearTimeout(deb); deb = setTimeout(() => { q = e.target.value; lim = 60; render(); }, 120); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { const r = buscar(e.target.value); if (r.length === 1) detalle(r[0]); } });
$('#pListas').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; plista = +b.dataset.l; guardar('lista', plista); marcarLista(); render(); });
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.e) soloErr = !soloErr; else { marca = b.dataset.m; soloErr = false; } lim = 60; chips(); render(); });
$('#lista').addEventListener('click', e => { if (e.target.id === 'mas') { lim += 60; render(); return; } const b = e.target.closest('.prod'); if (b) detalle(D.porNombre.get(b.dataset.n)); });
$('#scan').addEventListener('click', () => escanear(cod => { $('#q').value = q = cod; render(); const r = D.porCod.get(codClave(cod)); if (r && r.length === 1) detalle(r[0]); else if (!r) toast('No hay ningún producto con el código ' + cod); }));
document.addEventListener('datos', () => { chips(); render(); });

// ---------- escáner: el de Chrome (Android) o el lector incluido (iPhone) ----------
let stream = null, loop = 0, Lector = null;
async function lector() {
  if (Lector) return Lector;
  if ('BarcodeDetector' in window) return (Lector = window.BarcodeDetector);
  await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/barcode.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  BarcodeDetectionAPI.setZXingModuleOverrides({ locateFile: (f, pre) => f.endsWith('.wasm') ? new URL('lib/zxing_reader.wasm', location.href).href : pre + f });
  return (Lector = BarcodeDetectionAPI.BarcodeDetector);
}
async function escanear(alLeer) {
  if (!navigator.mediaDevices?.getUserMedia) { toast('Este navegador no permite usar la cámara.'); return; }
  $('#cam').showModal(); $('#camMsg').textContent = 'Apuntá la cámara al código de barras.';
  try {
    const BD = await lector();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('#vid'); v.srcObject = stream; await v.play();
    const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'] });
    const tick = async () => {
      if (!stream) return;
      try { const c = await det.detect(v); if (c.length) { cerrarCam(); if (navigator.vibrate) navigator.vibrate(80); alLeer(c[0].rawValue); return; } } catch (e) {}
      loop = setTimeout(tick, 200);
    };
    tick();
  } catch (e) { $('#camMsg').textContent = 'No pude abrir la cámara. Revisá el permiso de cámara.'; }
}
function cerrarCam() { clearTimeout(loop); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; if ($('#cam').open) $('#cam').close(); }
$('#camX').addEventListener('click', cerrarCam); $('#cam').addEventListener('cancel', cerrarCam);

// ---------- importar desde el Facturador ----------
function csv(txt) {
  const L = txt.replace(/^﻿/, '').split(/\r?\n/).filter(x => x.trim());
  const h = L.shift().split(';');
  return L.map(l => { const c = l.split(';'); return Object.fromEntries(h.map((k, i) => [k.trim(), (c[i] ?? '').trim()])); });
}
async function importar(files) {
  const msg = t => $('#impMsg').textContent = t;
  let P = null, T = null;
  for (const f of files) { const filas = csv(await f.text()); if (filas.length && 'Lista1' in filas[0]) P = filas; else if (filas.length && 'CodigoBase' in filas[0]) T = filas; }
  if (!P && !T) { msg('No reconocí el archivo. Tiene que ser productos.csv o tonos.csv del Facturador.'); return; }
  if (P && P.some(x => !x.Descripcion || isNaN(Number(x.Lista1)))) { msg('Hay filas sin descripción o con precio inválido. No importé nada.'); return; }
  if (!await preguntar('Actualizar productos', `${P ? P.length + ' productos' : ''}${P && T ? ' y ' : ''}${T ? T.length + ' tonos' : ''} van a reemplazar a los que tiene la app. ¿Seguimos?`)) return;
  try {
    msg('Subiendo…');
    if (P) {
      const filas = P.map(x => ({ descripcion: x.Descripcion, lista1: x.Lista1, marca: x.Marca || '', codigo: x.Codigo || '', unidades: Math.max(1, parseInt(x.Unidades) || 1), lista3_fija: x.Lista3Fija || null }));
      let e = (await sb.from('productos').delete().gte('id', 0)).error; if (e) throw e;
      for (let i = 0; i < filas.length; i += 500) { e = (await sb.from('productos').insert(filas.slice(i, i + 500))).error; if (e) throw e; }
    }
    if (T) {
      const filas = T.map(x => ({ codigo: x.Codigo, nombre: x.Nombre, codigo_base: x.CodigoBase, alias: x.Alias || '' }));
      let e = (await sb.from('tonos').delete().neq('codigo', '')).error; if (e) throw e;
      e = (await sb.from('tonos').insert(filas)).error; if (e) throw e;
    }
    msg('Listo, productos actualizados.'); await cargar();
  } catch (e) { msg('No se pudo subir: ' + (e.message || e) + '. Probá de nuevo con internet.'); }
}
$('#fImp').addEventListener('change', e => { if (e.target.files.length) importar([...e.target.files]); e.target.value = ''; });

// ---------- pantallas ----------
const PANT = { vender: '#pVender', ventas: '#pVentas', productos: '#pProd', mas: '#pMas' };
function ir(s) {
  for (const [k, sel] of Object.entries(PANT)) $(sel).classList.toggle('on', k === s);
  document.querySelectorAll('nav button').forEach(b => b.dataset.s === s ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  guardar('pant', s); scrollTo(0, 0);
  document.dispatchEvent(new CustomEvent('pantalla', { detail: s }));
}
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) ir(b.dataset.s); });
$('#mCambiarPunto').addEventListener('click', () => elegirPunto(false));

// ---------- sesión ----------
async function entrar() {
  const { data } = await sb.auth.getSession();
  if (!data.session) { $('#login').classList.add('on'); document.body.classList.remove('cargando'); return; }
  $('#login').classList.remove('on'); document.body.classList.remove('cargando'); $('#mUser').textContent = 'Entraste como ' + data.session.user.email;
  mostrarPunto();
  await cargar();
  if (!punto) await elegirPunto(true);
  subir();
}
$('#fLogin').addEventListener('submit', async e => {
  e.preventDefault(); $('#lErr').textContent = '';
  const { error } = await sb.auth.signInWithPassword({ email: $('#lEmail').value.trim(), password: $('#lPass').value });
  if (error) { $('#lErr').textContent = navigator.onLine ? 'Email o contraseña incorrectos.' : 'Para entrar la primera vez hace falta internet.'; return; }
  $('#lPass').value = ''; entrar();
});
$('#salir').addEventListener('click', async () => {
  if (cola.length) { toast('Hay ventas sin subir. Esperá a que diga "Todo subido" antes de cerrar sesión.', 4000); return; }
  if (!await preguntar('Cerrar sesión', 'Vas a tener que volver a poner email y contraseña en este equipo.')) return;
  await sb.auth.signOut({ scope: 'local' }); localStorage.removeItem('maya.cache'); location.reload();
});

marcarLista(); render(); estado();
setTimeout(() => { ir(leer('pant', 'vender')); entrar(); });

return { sb, $, esc, norm, guardar, leer, CF, D, conMarca, cent, aNum, leerNumero, cant, buscar, tonosQueEmpiezan, cantidadTono, tonoExacto, codClave,
  abrir, preguntar, toast, escanear, encolar, subir, proximo, usarNumero, numTexto, get punto() { return punto; }, ir, cargar, VERSION };
})();
