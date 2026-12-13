{
const SB_URL = 'https://wnuramoensreqywxpwqm.supabase.co';
const SB_KEY = 'sb_publishable_pRT0J0znU3XcvTlnqW805w_6_8vsggd';
const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const guardar = (k, v) => { try { localStorage.setItem('maya.' + k, JSON.stringify(v)); } catch (e) {} };
const leer = (k, d) => { try { const v = localStorage.getItem('maya.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// misma regla que el Facturador: la marca primero en la descripción
function conMarca(desc, marca) {
  if (!marca || marca.toLowerCase() === 'accesorios') return desc;
  if (/Tan Natural\s*$/i.test(desc)) marca = 'Tan Natural';
  let t = desc.replace(/^(NOV|FRI|FRILAYP|LAPUI|ROU)\s*-\s*/i, '');
  let pat = marca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (norm(marca).replace(/ /g, '') === 'system3') pat = 'Sys?tem(\\s?\\d)?';
  t = t.replace(new RegExp('(?<![\\p{L}\\p{N}_])' + pat + '(?![\\p{L}\\p{N}_])', 'giu'), ' ').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '');
  return t ? marca + ' ' + t : desc;
}

// ---------- datos ----------
let prods = [], porCod = new Map(), tonos = [], marcas = [], nErr = 0;
function armar(P, T, C) {
  if (C) for (const [k, v] of Object.entries(C)) if (k in CFG && v !== '') CFG[k] = Number(v);
  prods = P.map(x => ({ desc: x.descripcion, l1: String(x.lista1), marca: x.marca || '', cod: x.codigo || '', u: x.unidades || 1, fija: x.lista3_fija ? String(x.lista3_fija) : '' }))
    .map(p => ({ ...p, nom: conMarca(p.desc, p.marca) }));
  prods.sort((a, b) => a.nom.localeCompare(b.nom, 'es'));
  prods.forEach((p, i) => { p.i = i; p.k = norm(p.nom + ' ' + p.desc + ' ' + p.cod); p.err = !p.cod ? 'Sin código de barras' : Number(p.l1) <= 0 ? 'Sin precio' : ''; });
  porCod = new Map(prods.filter(p => p.cod).map(p => [norm(p.cod), p]));
  tonos = T.map(t => ({ cod: t.codigo, nom: t.nombre, alias: t.alias || '', base: porCod.get(norm(t.codigo_base)) })).filter(t => t.base);
  tonos.forEach(t => t.k = norm(t.nom + ' ' + t.cod + ' ' + t.alias));
  marcas = [...new Set(prods.map(p => p.marca).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  nErr = prods.filter(p => p.err).length;
  $('#mInfo').textContent = `${prods.length} productos y ${tonos.length} tonos cargados.`;
  chips(); render();
}
async function todo(tabla, orden) {
  let r = [], d = 0;
  for (;;) { const { data, error } = await sb.from(tabla).select('*').order(orden).range(d, d + 999); if (error) throw error; r = r.concat(data); if (data.length < 1000) return r; d += 1000; }
}
async function cargar() {
  const c = leer('cache', null);
  if (c) armar(c.p, c.t, c.c);
  try {
    const [p, t, cf] = await Promise.all([todo('productos', 'id'), todo('tonos', 'codigo'), todo('config', 'clave')]);
    const C = Object.fromEntries(cf.map(x => [x.clave, x.valor]));
    guardar('cache', { p, t, c: C });
    armar(p, t, C);
    online(true);
  } catch (e) { online(false); if (!c) $('#lista').innerHTML = '<p class="vacio">No pude cargar los productos. Revisá la conexión.</p>'; }
}
function online(ok) { $('#estado').classList.toggle('off', !ok); $('#estado').title = ok ? 'Conectado' : 'Sin conexión: mostrando lo último guardado'; }
addEventListener('online', () => cargar()); addEventListener('offline', () => online(false));

// ---------- productos ----------
let lista = leer('lista', 3), marca = '', soloErr = false, q = '', lim = 60;
function chips() {
  $('#chips').innerHTML = [`<button data-m="" aria-pressed="${!marca && !soloErr}">Todas</button>`]
    .concat(marcas.map(m => `<button data-m="${esc(m)}" aria-pressed="${marca === m}">${esc(m)}</button>`))
    .concat(`<button class="err" data-e="1" aria-pressed="${soloErr}">Con errores (${nErr})</button>`).join('');
}
const precioTxt = (p, l) => plata(precioProd(p, l));
function fila(p, tono) {
  const caja = lista !== 3 && p.u > 1;
  const pre = lista === 3 && p.u > 1 ? '(x unidad)' : caja ? '(x caja)' : '';
  const sub = caja ? `<small>${esc(plata(precioUnidad(p, lista)))} c/u</small>` : pre ? `<small>${pre}</small>` : '';
  const meta = tono ? `<span class="tag">Tono ${esc(tono.cod)}</span>${esc(p.nom)}` : `${p.err ? `<span class="tag e">${esc(p.err)}</span>` : ''}${esc(p.cod)}${p.u > 1 ? ' · trae ' + p.u : ''}`;
  return `<button class="prod" data-i="${p.i}" data-t="${tono ? esc(tono.cod) : ''}"><span class="d"><b>${esc(tono ? tono.nom : p.nom)}</b><small>${meta}</small></span><span class="p"><span class="num">${esc(precioTxt(p, lista))}</span>${sub}</span></button>`;
}
function render() {
  const w = norm(q).split(/\s+/).filter(Boolean), ok = k => w.every(x => k.includes(x)), ex1 = w.length === 1 ? w[0] : '';
  let r = prods.filter(p => (!marca || p.marca === marca) && (!soloErr || p.err) && ok(p.k));
  let rt = w.length && !soloErr ? tonos.filter(t => (!marca || t.base.marca === marca) && (ok(t.k) || norm(t.cod) === ex1 || norm(t.alias) === ex1)) : [];
  const ex = r.filter(p => norm(p.cod) === ex1), exT = rt.filter(t => norm(t.cod) === ex1 || norm(t.alias) === ex1);
  r = ex.concat(r.filter(p => !ex.includes(p)));
  const items = exT.map(t => fila(t.base, t)).concat(r.map(p => fila(p)), rt.filter(t => !exT.includes(t)).map(t => fila(t.base, t)));
  $('#info').textContent = items.length ? `${items.length} producto${items.length > 1 ? 's' : ''} · precios de lista ${lista}` : '';
  $('#lista').innerHTML = items.length ? items.slice(0, lim).join('') + (items.length > lim ? `<button class="mas" id="mas">Ver más</button>` : '') : (prods.length ? `<p class="vacio">No encontré productos con “${esc(q)}”.</p>` : '<p class="vacio">Cargando productos…</p>');
}
function detalle(p, tonoCod) {
  const t = tonoCod ? tonos.find(x => x.cod === tonoCod) : null;
  const rows = [1, 2, 3].map(l => {
    let sub = '';
    if (p.u > 1 && l !== 3) sub = `<small>caja de ${p.u} · ${esc(plata(precioUnidad(p, l)))} c/u</small>`;
    if (p.u > 1 && l === 3) sub = '<small>por unidad</small>';
    if (l === 3 && p.fija) sub = '<small>precio fijo</small>';
    return `<div class="fila${l === lista ? ' on' : ''}"><span class="l">Lista ${l}</span><span class="v"><span class="num">${esc(precioTxt(p, l))}</span>${sub}</span></div>`;
  }).join('');
  $('#detc').innerHTML = `<h2>${esc(t ? t.nom : p.nom)}</h2><p class="meta">${t ? 'Tono ' + esc(t.cod) + ' · ' + esc(p.nom) + ' · ' : ''}${esc(p.marca || 'Sin marca')}${p.cod ? ' · código ' + esc(p.cod) : ''}</p>
  <div class="precios">${rows}</div>${p.err ? `<p class="nota">⚠ ${esc(p.err)}</p>` : ''}<button class="cerrar" id="detX">Cerrar</button>`;
  $('#det').showModal();
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2800); }
function marcarLista() { document.querySelectorAll('.listas button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === lista)); }
function preguntar(t, m) { return new Promise(res => { $('#cT').textContent = t; $('#cM').textContent = m; const d = $('#conf'); d.showModal(); $('#cSi').onclick = () => { d.close(); res(true); }; $('#cNo').onclick = () => { d.close(); res(false); }; }); }

// ---------- escáner: el de Chrome (Android) o el lector incluido (iPhone) ----------
let stream = null, loop = 0, Lector = null;
async function lector() {
  if (Lector) return Lector;
  if ('BarcodeDetector' in window) return (Lector = window.BarcodeDetector);
  await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/barcode.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  BarcodeDetectionAPI.setZXingModuleOverrides({ locateFile: (f, pre) => f.endsWith('.wasm') ? new URL('lib/zxing_reader.wasm', location.href).href : pre + f });
  return (Lector = BarcodeDetectionAPI.BarcodeDetector);
}
async function escanear() {
  if (!navigator.mediaDevices?.getUserMedia) { toast('Este navegador no permite usar la cámara.'); return; }
  $('#cam').showModal(); $('#camMsg').textContent = 'Apuntá la cámara al código de barras.';
  try {
    const BD = await lector();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('#vid'); v.srcObject = stream; await v.play();
    const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'] });
    const tick = async () => {
      if (!stream) return;
      try { const c = await det.detect(v); if (c.length) { const cod = c[0].rawValue; cerrarCam(); if (navigator.vibrate) navigator.vibrate(80); $('#q').value = q = cod; lim = 60; render(); const p = porCod.get(norm(cod)); if (p) detalle(p); else toast('No hay ningún producto con el código ' + cod); return; } } catch (e) {}
      loop = setTimeout(tick, 200);
    };
    tick();
  } catch (e) { $('#camMsg').textContent = 'No pude abrir la cámara. Revisá el permiso de cámara.'; }
}
function cerrarCam() { clearTimeout(loop); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; if ($('#cam').open) $('#cam').close(); }

// ---------- importar desde el Facturador ----------
function csv(txt) {
  const L = txt.replace(/^﻿/, '').split(/\r?\n/).filter(x => x.trim());
  const h = L.shift().split(';');
  return L.map(l => { const c = l.split(';'); return Object.fromEntries(h.map((k, i) => [k.trim(), (c[i] ?? '').trim()])); });
}
async function importar(files) {
  const msg = t => $('#impMsg').textContent = t;
  let P = null, T = null;
  for (const f of files) {
    const filas = csv(await f.text());
    if (filas.length && 'Lista1' in filas[0]) P = filas;
    else if (filas.length && 'CodigoBase' in filas[0]) T = filas;
  }
  if (!P && !T) { msg('No reconocí el archivo. Tiene que ser productos.csv o tonos.csv del Facturador.'); return; }
  const malos = P ? P.filter(x => !x.Descripcion || isNaN(Number(x.Lista1))) : [];
  if (malos.length) { msg(`Hay ${malos.length} filas sin descripción o con precio inválido. No importé nada.`); return; }
  if (!await preguntar('Actualizar productos', `${P ? P.length + ' productos' : ''}${P && T ? ' y ' : ''}${T ? T.length + ' tonos' : ''} van a reemplazar a los que tiene la app. ¿Seguimos?`)) return;
  try {
    msg('Subiendo…');
    if (P) {
      const filas = P.map(x => ({ descripcion: x.Descripcion, lista1: Number(x.Lista1), marca: x.Marca || '', codigo: x.Codigo || '', unidades: Math.max(1, parseInt(x.Unidades) || 1), lista3_fija: x.Lista3Fija ? Number(x.Lista3Fija) : null }));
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

// ---------- pantallas ----------
function ir(s) {
  $('#pProd').classList.toggle('on', s === 'productos'); $('#pMas').classList.toggle('on', s === 'mas');
  document.querySelector('.buscar').style.display = s === 'productos' ? '' : 'none';
  document.querySelectorAll('nav button').forEach(b => b.dataset.s === s ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s === 'productos' || b.dataset.s === 'mas') ir(b.dataset.s); else toast('Esta parte llega en la próxima etapa.'); });

// ---------- sesión ----------
async function entrar() {
  const { data } = await sb.auth.getSession();
  if (!data.session) { $('#login').classList.add('on'); return; }
  $('#login').classList.remove('on'); $('#mUser').textContent = 'Entraste como ' + data.session.user.email;
  cargar();
}
$('#fLogin').addEventListener('submit', async e => {
  e.preventDefault(); $('#lErr').textContent = '';
  const { error } = await sb.auth.signInWithPassword({ email: $('#lEmail').value.trim(), password: $('#lPass').value });
  if (error) { $('#lErr').textContent = navigator.onLine ? 'Email o contraseña incorrectos.' : 'Para entrar la primera vez hace falta internet.'; return; }
  $('#lPass').value = ''; entrar();
});
$('#salir').addEventListener('click', async () => { if (!await preguntar('Cerrar sesión', 'Vas a tener que volver a poner email y contraseña en este equipo.')) return; await sb.auth.signOut(); localStorage.removeItem('maya.cache'); location.reload(); });

// ---------- eventos ----------
let deb;
$('#logo').src = 'img/logo.jpg';
$('#q').addEventListener('input', e => { clearTimeout(deb); deb = setTimeout(() => { q = e.target.value; lim = 60; render(); }, 120); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { const p = porCod.get(norm(e.target.value)); if (p) detalle(p); } });
document.querySelector('.listas').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; lista = +b.dataset.l; guardar('lista', lista); marcarLista(); render(); });
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.e) soloErr = !soloErr; else { marca = b.dataset.m; soloErr = false; } lim = 60; chips(); render(); });
$('#lista').addEventListener('click', e => { if (e.target.id === 'mas') { lim += 60; render(); return; } const b = e.target.closest('.prod'); if (b) detalle(prods[+b.dataset.i], b.dataset.t); });
$('#det').addEventListener('click', e => { if (e.target.id === 'detX' || e.target === $('#det')) $('#det').close(); });
$('#scan').addEventListener('click', escanear);
$('#camX').addEventListener('click', cerrarCam);
$('#cam').addEventListener('cancel', cerrarCam);
$('#fImp').addEventListener('change', e => { if (e.target.files.length) importar([...e.target.files]); e.target.value = ''; });

marcarLista(); render(); entrar();
}
