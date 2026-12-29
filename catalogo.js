// Catálogo público de Distribuidora Maya.
// La base de datos devuelve solo la lista 3, o la lista del cliente si el código es válido: la lista 1 nunca llega sin código.
(() => {
const sb = supabase.createClient('https://wnuramoensreqywxpwqm.supabase.co', 'sb_publishable_pRT0J0znU3XcvTlnqW805w_6_8vsggd',
  { auth: { persistSession: false, autoRefreshToken: false } });
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plata = (n, dec) => '$ ' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const GUARDA = 'maya_codigo', CARRITO = 'maya_carrito';
let prods = [], tonos = new Map(), marca = '', cliente = null, codigo = '';
const selTono = new Map();   // color elegido en la lista de cada tintura
let topIds = [], verTodo = false;   // portada: los más vendidos de cada marca
// palabras extra para la búsqueda: buscando cualquiera de estas aparece toda la línea de esa marca
const PALABRAS_MARCA = {
  'The Real Brazilian': 'alisado alisados alisar alisante',
};
// "tintura" y "coloración" son lo mismo: las coloraciones aparecen buscando tintura y al revés
function palabrasProducto(p) {
  const d = norm(p.descripcion);
  let extra = PALABRAS_MARCA[p.marca] || '';
  if (/^coloracion/.test(d)) extra += ' tintura tinturas tinte';
  if (/^tintura/.test(d)) extra += ' coloracion coloraciones tinte';
  return extra;
}
// link compartible: ?buscar=protector&marca=La Puissance abre la página con esa búsqueda
{ const u = new URLSearchParams(location.search);
  if (u.get('buscar')) document.getElementById('q').value = u.get('buscar').slice(0, 80);
  if (u.get('marca')) marca = u.get('marca').slice(0, 60); }
function actualizarLink() {
  if (new URLSearchParams(location.search).get('pago')) return;   // vuelta de Mercado Pago: no tocar
  const u = new URLSearchParams(), q = $('#q').value.trim();
  if (q) u.set('buscar', q);
  if (marca) u.set('marca', marca);
  const nuevo = location.pathname + (u.toString() ? '?' + u.toString() : '');
  if (nuevo !== location.pathname + location.search) history.replaceState(null, '', nuevo);
  $('#bCompartir').hidden = !(q || marca);
}
async function compartirBusqueda() {
  const b = $('#bCompartir'), url = location.href, q = $('#q').value.trim();
  const texto = 'Mirá ' + (q ? '"' + q + '"' : marca) + ' en Distribuidora Maya';
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: 'Distribuidora Maya', text: texto, url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); b.textContent = '¡Link copiado! Pegalo en WhatsApp'; }
  catch (e) { prompt('Copiá este link:', url); }
  setTimeout(() => { b.textContent = 'Compartir esta búsqueda'; }, 2500);
}
// fotos: índice { descripción: ruta } que arma la app de administración
const FOTOS = 'https://wnuramoensreqywxpwqm.supabase.co/storage/v1/object/public/fotos/';
let fotos = {};
const fotosListas = fetch(FOTOS + 'indice.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' })
  .then(r => r.ok ? r.json() : {}).then(x => { fotos = x || {}; }).catch(() => {});
function fotoHtml(p) {
  const r = fotos[p.descripcion];
  if (r) return `<div class="ft"><img src="${esc(FOTOS + r)}" alt="${esc(p.descripcion)}" loading="lazy" decoding="async"></div>`;
  return `<div class="ft vacia" aria-hidden="true"><span>${esc(p.marca || 'Distribuidora Maya')}</span></div>`;
}
// color aproximado de cada tono, para el circulito (nivel = número antes del punto, reflejos = números después)
const NIVEL = ['#141110', '#1b1512', '#2a1d16', '#3b2719', '#4e3220', '#67432a', '#835a37', '#a27646', '#c19a62', '#d8b97f', '#e6cf9d', '#efdfb5', '#f4e8c8'];
const REFLEJO = { 1: '#8d96a6', 2: '#8a5a8f', 3: '#d9a441', 4: '#c4582a', 5: '#8e2f2f', 6: '#b3262c', 7: '#6b4a32', 8: '#a99a8a', 9: '#b98a5c' };
const FANTASIA = [['azul', '#1f5fbf'], ['celeste', '#5fb3e6'], ['verde', '#2e9e5b'], ['violeta', '#7b3fb0'], ['lila', '#a67bd1'], ['rosa', '#e46aa6'], ['fucsia', '#d1207a'],
  ['rojo', '#c62828'], ['naranja', '#ef7d22'], ['amarillo', '#f2c12e'], ['plata', '#c0c4c8'], ['gris', '#8d939a'], ['negro', '#141110'], ['blanco', '#f4f1ea'], ['cobre', '#c4582a']];
function mezcla(a, b, k) {
  const h = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
}
function colorTono(t) {
  const txt = norm(t.num + ' ' + t.nom);
  if (!/^\d/.test(t.num)) { const f = FANTASIA.find(([k]) => txt.includes(k)); return f ? f[1] : null; }
  const m = t.num.match(/^(\d+)(?:[.,\/](\d+))?/); if (!m) return null;
  let c = NIVEL[Math.min(12, Math.max(0, parseInt(m[1])))];
  const r = (m[2] || '').split('').map(Number).filter(n => REFLEJO[n]);
  if (r[0]) c = mezcla(c, REFLEJO[r[0]], r[1] === r[0] ? 0.55 : 0.4);
  if (r[1] && r[1] !== r[0]) c = mezcla(c, REFLEJO[r[1]], 0.18);
  return c;
}
try { codigo = localStorage.getItem(GUARDA) || ''; } catch (e) {}
// carrito: [{ id, tono, unidad, cant }]
let carrito = [];
try { carrito = JSON.parse(localStorage.getItem(CARRITO) || '[]').filter(x => x && x.id && x.cant > 0); } catch (e) { carrito = []; }
const guardarCarrito = () => { try { localStorage.setItem(CARRITO, JSON.stringify(carrito)); } catch (e) {} };
const claveC = (id, tono, unidad) => id + '|' + (tono || '') + '|' + (unidad ? 1 : 0);

async function cargar() {
  $('#info').textContent = 'Cargando productos…';
  const [{ data, error }, rt, rd] = await Promise.all([sb.rpc('catalogo', { p_codigo: codigo || null }), tonos.size ? { data: null } : sb.rpc('catalogo_tonos'),
    topIds.length ? { data: null } : sb.rpc('destacados', { p_n: 28 })]);
  if (rd && rd.data) topIds = rd.data.sort((a, b) => a.orden - b.orden).map(x => Number(x.id));
  if (error) { $('#info').textContent = 'No se pudieron cargar los precios. Revisá tu conexión y recargá la página.'; return; }
  prods = data;
  if (marca && !prods.some(p => p.marca === marca)) marca = '';   // marca de un link viejo que ya no existe
  if (rt.data) {
    tonos = new Map();
    for (const t of rt.data) { const x = partesTono(t.nombre); if (!tonos.has(t.producto_id)) tonos.set(t.producto_id, []); tonos.get(t.producto_id).push(Object.assign(x, { codigo: t.codigo, nombre: t.nombre, sin: !!t.sin_stock })); }
    for (const l of tonos.values()) l.sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : 0);
  }
  await fotosListas;
  dibujarMarcas(); dibujar(); dibujarBarra();
}

// "Tintura 7.11 Rubio ceniza intenso" -> { num: '7.11', nom: 'Rubio ceniza intenso', k: orden }
function partesTono(nombre) {
  let d = String(nombre || '').trim();
  for (const pre of ['Tintura ', 'Coloracion ', 'Coloración ', 'Rbx ', 'Non Ammonia ', 'Fantasía ', 'Fantasia ']) if (d.toLowerCase().startsWith(pre.toLowerCase())) d = d.slice(pre.length).trim();
  const m = d.match(/^(\d+)([.,\/][^\s]*|[A-Za-z+][^\s]*)?\s*(.*)$/);
  if (!m) return { num: '', nom: d, k: '9|' + d.toLowerCase() };
  const base = m[1], suf = (m[2] || ''), resto = m[3] || '';
  const s2 = suf.replace(/^[.,\/]/, '').replace(/\+.*$/, '');
  const tipo = s2 === '' ? '0' : /^\d+$/.test(s2) ? '1' + String(s2.length).padStart(2, '0') + s2 : '2' + s2;
  return { num: base + suf, nom: resto, k: '0|' + base.padStart(4, '0') + '|' + tipo + '|' + suf };
}

function dibujarMarcas() {
  const ms = [...new Set(prods.map(p => p.marca).filter(Boolean))];
  const top = enPortada();
  $('#marcas').innerHTML = (topIds.length ? ['<button data-m="*top" aria-pressed="' + top + '">Más vendidos</button>'] : [])
    .concat(['<button data-m="" aria-pressed="' + (marca === '' && !top) + '">Todas</button>'])
    .concat(ms.map(m => `<button data-m="${esc(m)}" aria-pressed="${m === marca}">${esc(m)}</button>`)).join('');
}

function precioHtml(p) {
  const dec = p.lista !== 3;
  if (p.lista === 3) {
    // más de $10.000: precio en efectivo en el local (-10%, redondeado hacia arriba a $100), igual que los carteles
    const v = Math.round(Number(p.precio)), ef = v > 10000 ? Math.min(v, Math.ceil(v * 9 / 1000) * 100) : 0;
    return `<div class="pr"><span class="p">${plata(p.precio)}</span>${p.unidades > 1 ? '<span class="u">por unidad</span>' : ''}</div>` +
           (ef ? `<div class="efl">En efectivo en el local <b>${plata(ef)}</b></div>` : '');
  }
  if (p.unidades > 1 && p.precio_unidad != null) {
    return `<div class="pr"><span class="u">Caja x${p.unidades}</span><span class="p">${plata(p.precio, dec)}</span></div>` +
           `<div class="cu">c/u ${plata(p.precio_unidad, dec)}</div>`;
  }
  return `<div class="pr"><span class="p">${plata(p.precio, dec)}</span></div>`;
}

function cantDe(id, tono, unidad) {
  const x = carrito.find(c => claveC(c.id, c.tono, c.unidad) === claveC(id, tono, unidad));
  return x ? x.cant : 0;
}

function stepper(p, unidad, etiqueta) {
  const n = cantDe(p.id, '', unidad);
  if (!n) return `<button type="button" class="add" data-add="${p.id}" data-unidad="${unidad ? 1 : 0}">${etiqueta}</button>`;
  return `<div class="step" role="group" aria-label="Cantidad"><button type="button" data-mas="${p.id}" data-unidad="${unidad ? 1 : 0}" data-d="-1" aria-label="Uno menos">−</button>` +
    `<span>${n}${etiqueta.includes('unidad') ? ' u.' : etiqueta.includes('caja') ? ' cj.' : ''}</span>` +
    `<button type="button" data-mas="${p.id}" data-unidad="${unidad ? 1 : 0}" data-d="1" aria-label="Uno más">+</button></div>`;
}

function botonesHtml(p) {
  if (p.sin_stock) return '<div class="sinst">Sin stock</div>';
  if (p.lista !== 3 && p.unidades > 1) return `<div class="btns">${stepper(p, false, 'Agregar caja')}${stepper(p, true, 'Agregar unidad')}</div>`;
  return `<div class="btns">${stepper(p, false, 'Agregar')}</div>`;
}

function enPortada() { return !verTodo && !marca && !$('#q').value.trim() && topIds.length > 0; }

function dibujar() {
  const q = norm($('#q').value).split(/\s+/).filter(Boolean);
  const coinciden = (texto) => q.every(w => norm(texto).includes(w));
  const vis = [], tonosVis = new Map();
  const top = enPortada();
  const marcaPressed = document.querySelector('#marcas [data-m="*top"]');
  if (marcaPressed && (marcaPressed.getAttribute('aria-pressed') === 'true') !== top) dibujarMarcas();
  const porId = new Map(prods.map(p => [p.id, p]));
  for (const p of (top ? topIds.map(id => porId.get(id)).filter(Boolean) : prods)) {
    if (marca && p.marca !== marca) continue;
    const ts = tonos.get(p.id) || [];
    if (!q.length || coinciden(p.descripcion + ' ' + p.marca + ' ' + palabrasProducto(p))) { vis.push(p); tonosVis.set(p.id, ts); continue; }
    const t2 = ts.filter(t => coinciden(p.descripcion + ' ' + p.marca + ' ' + t.num + ' ' + t.nom) || coinciden(t.num + ' ' + t.nom));
    if (t2.length) { vis.push(p); tonosVis.set(p.id, t2); }
  }
  const txt = $('#q').value.trim(), cf = cliente ? '' : ' · precios por unidad para consumidor final';
  const enTodas = `<button type="button" class="entodas" id="bEnTodas">Buscar “${esc(txt)}” en todas las marcas</button>`;
  if (top) $('#info').textContent = 'Los más vendidos de cada marca' + cf;
  else if (txt && marca && !vis.length) $('#info').innerHTML = `No hay “<b>${esc(txt)}</b>” en ${esc(marca)}. ${enTodas}`;
  else if (txt && marca) $('#info').innerHTML = `Buscando “<b>${esc(txt)}</b>” en ${esc(marca)}: ${vis.length} ${vis.length === 1 ? 'producto' : 'productos'}. ${enTodas}`;
  else $('#info').textContent = vis.length ? `${vis.length} ${vis.length === 1 ? 'producto' : 'productos'}` + cf : 'No encontramos productos con esa búsqueda.';
  actualizarLink();
  let html = '', ult = null;
  for (const p of vis) {
    if (top) { if (!ult) { html += `<h2 class="marca-t">Más vendidos</h2>`; ult = '*'; } }
    else if (!marca && p.marca !== ult) { html += `<h2 class="marca-t">${esc(p.marca || 'Otros')}</h2>`; ult = p.marca; }
    const mk = top && p.marca ? `<div class="mk">${esc(p.marca)}</div>` : '';
    const ts = tonosVis.get(p.id) || [];
    if (ts.length) {
      // color elegido: se recuerda; si la búsqueda lo dejó afuera, se elige el primero que coincide
      let sel = selTono.get(p.id) || '';
      if (!ts.some(t => t.codigo === sel)) sel = q.length ? ts[0].codigo : '';
      selTono.set(p.id, sel);
      const tSel = ts.find(t => t.codigo === sel), colSel = tSel ? colorTono(tSel) : '';
      const enCarrito = (tonos.get(p.id) || []).map(t => ({ t, n: cantDe(p.id, t.codigo, false) })).filter(x => x.n);
      html += `<article class="prod tint">${fotos[p.descripcion] ? fotoHtml(p) : ''}${mk}<div class="d">${esc(p.descripcion)} <span class="u">· ${ts.length} ${ts.length === 1 ? 'color' : 'colores'}, mismo precio</span></div>${precioHtml(p)}` +
        `<div class="tsel"><i class="sw" style="background:${colSel || 'transparent'}"></i><select data-tsel="${p.id}" aria-label="Elegí el color">` +
        `<option value="">Elegí el color…</option>` +
        ts.map(t => `<option value="${esc(t.codigo)}"${t.codigo === sel ? ' selected' : ''}${t.sin ? ' disabled' : ''}>${esc(t.num + '  ' + t.nom)}${t.sin ? '  (sin stock)' : ''}${cantDe(p.id, t.codigo, false) ? '  (' + cantDe(p.id, t.codigo, false) + ' en el carrito)' : ''}</option>`).join('') +
        `</select></div><button type="button" class="btn tadd" data-addt="${p.id}">Agregar</button><p class="terr" data-terr="${p.id}"></p>` +
        (enCarrito.length ? `<p class="tcar">En el carrito: ${enCarrito.map(x => `<b>${esc(x.t.num)}</b> ×${x.n}`).join(' · ')}</p>` : '') +
        `</article>`;
    } else {
      html += `<article class="prod" data-id="${p.id}">${fotoHtml(p)}${mk}<div class="d">${esc(p.descripcion)}</div>${precioHtml(p)}${botonesHtml(p)}</article>`;
    }
  }
  if (top) html += `<div class="vertodo"><button type="button" class="btn" id="verTodo">Ver todos los productos (${prods.length})</button></div>`;
  $('#lista').innerHTML = html;
}

function mostrarCliente() {
  const b = $('#bAcceso'), c = $('#cinta');
  if (cliente) {
    b.textContent = 'Mi acceso'; b.classList.add('dentro');
    c.innerHTML = `Hola, <b>${esc(cliente.nombre)}</b> <button type="button" id="bSalir">Salir</button>`;
    c.hidden = false;
    $('#bSalir').onclick = salir;
  } else {
    b.textContent = 'Acceso clientes'; b.classList.remove('dentro'); c.hidden = true;
  }
  // el 10% en efectivo es de la lista 3 (consumidor final): los clientes de lista 1 y 2 tienen otro descuento
  $('#promo').hidden = !!(cliente && Number(cliente.lista) !== 3);
}

async function entrarCon(cod) {
  const { data, error } = await sb.rpc('acceso_cliente', { p_codigo: cod });
  if (error) throw error;
  return data && data[0] ? data[0] : null;
}

function salir() {
  cliente = null; codigo = '';
  try { localStorage.removeItem(GUARDA); } catch (e) {}
  mostrarCliente(); cargar();
}

$('#bAcceso').onclick = () => {
  if (cliente) { if (confirm('¿Salir de tu acceso? Vas a ver los precios de consumidor final.')) salir(); return; }
  $('#errAcceso').textContent = ''; $('#codigo').value = '';
  $('#dAcceso').showModal(); $('#codigo').focus();
};
$('#bCancelar').onclick = () => $('#dAcceso').close();
$('#fAcceso').addEventListener('submit', async e => {
  e.preventDefault();
  const cod = $('#codigo').value.trim().toUpperCase();
  if (cod.length < 6) { $('#errAcceso').textContent = 'El código tiene al menos 6 letras o números.'; return; }
  $('#bEntrar').disabled = true;
  try {
    const c = await entrarCon(cod);
    if (!c) { $('#errAcceso').textContent = 'Ese código no existe. Revisalo o consultanos.'; return; }
    cliente = c; codigo = cod;
    try { localStorage.setItem(GUARDA, cod); } catch (er) {}
    $('#dAcceso').close(); mostrarCliente(); cargar();
  } catch (er) {
    $('#errAcceso').textContent = 'No hay conexión. Probá de nuevo.';
  } finally { $('#bEntrar').disabled = false; }
});
// ---------- carrito ----------
function sumar(id, tono, unidad, d) {
  id = Number(id); const k = claveC(id, tono, unidad);
  let x = carrito.find(c => claveC(c.id, c.tono, c.unidad) === k);
  if (d > 0) {   // sin stock: no se puede sumar
    const p = prods.find(z => z.id === id);
    if ((p && p.sin_stock && !tono) || (tono && (tonos.get(id) || []).some(z => z.codigo === tono && z.sin))) return;
  }
  if (!x) { if (d <= 0) return; x = { id, tono: tono || '', unidad: !!unidad, cant: 0 }; carrito.push(x); }
  x.cant = Math.max(0, Math.min(999, x.cant + d));
  carrito = carrito.filter(c => c.cant > 0);
  guardarCarrito(); dibujar(); dibujarBarra();
  if ($('#dCarrito').open) dibujarCarrito();
}

function lineas() {
  const porId = new Map(prods.map(p => [p.id, p]));
  const r = [];
  for (const c of carrito) {
    const p = porId.get(c.id); if (!p) continue;
    let nombre = p.descripcion, precio, nota = '';
    if (c.tono) { const t = (tonos.get(p.id) || []).find(t => t.codigo === c.tono); if (!t) continue; nombre = t.nombre; }
    if (p.lista === 3) { precio = Number(p.precio); if (p.unidades > 1) nota = 'por unidad'; }
    else if (c.unidad && p.unidades > 1) { precio = Number(p.precio_unidad); nota = 'por unidad'; }
    else { precio = Number(p.precio); if (p.unidades > 1) nota = 'caja x' + p.unidades; }
    const cent = Math.round(precio * 100);
    r.push({ c, p, nombre, nota, cent, sub: cent * c.cant });
  }
  return r;
}

function efectivoDe(totalCent, lista) {
  const pc = lista === 1 ? 3 : lista === 2 ? 5 : (totalCent > 1000000 ? 10 : 0);
  let t = Math.round(totalCent * (100 - pc) / 100);
  const red = (lista === 1 ? 1000 : 100) * 100;
  t = Math.ceil(t / red) * red;
  return Math.min(t, totalCent);
}

function dibujarBarra() {
  const ls = lineas(); const n = ls.reduce((a, l) => a + l.c.cant, 0);
  const b = $('#barra');
  if (!n) { b.hidden = true; return; }
  const tot = ls.reduce((a, l) => a + l.sub, 0);
  b.hidden = false;
  b.querySelector('span').textContent = `Ver pedido (${n}) · ${plata(tot / 100, (prods[0] || {}).lista !== 3)}`;
}

function dibujarCarrito() {
  const ls = lineas(); const lista = (prods[0] || {}).lista || 3; const dec = lista !== 3;
  if (!ls.length) { $('#cLineas').innerHTML = '<p class="nota">Tu pedido está vacío.</p>'; $('#cTotales').innerHTML = ''; $('#fPedido').hidden = true; return; }
  $('#fPedido').hidden = false;
  $('#cLineas').innerHTML = ls.map(l => `<div class="lin"><div class="ld"><div><div>${esc(l.nombre)}</div><div class="u">${plata(l.cent / 100, dec)}${l.nota ? ' · ' + l.nota : ''}</div></div>` +
    `<button type="button" class="quitar" data-quitar="${l.c.id}" data-tono="${esc(l.c.tono)}" data-unidad="${l.c.unidad ? 1 : 0}" aria-label="Quitar ${esc(l.nombre)} del pedido">✕ Quitar</button></div>` +
    `<div class="step"><button type="button" data-mas="${l.c.id}" data-tono="${esc(l.c.tono)}" data-unidad="${l.c.unidad ? 1 : 0}" data-d="-1" aria-label="Uno menos">−</button><span>${l.c.cant}</span>` +
    `<button type="button" data-mas="${l.c.id}" data-tono="${esc(l.c.tono)}" data-unidad="${l.c.unidad ? 1 : 0}" data-d="1" aria-label="Uno más">+</button></div>` +
    `<div class="ls">${plata(l.sub / 100, dec)}</div></div>`).join('');
  const tot = ls.reduce((a, l) => a + l.sub, 0);
  const envio = document.querySelector('input[name=entrega]:checked')?.value === 'correo';
  const elige = eligePago();
  const efe = elige && pagoElegido() === 'Efectivo';
  $('#cTotales').innerHTML = `<div class="tf${efe ? '' : ' ef'}"><span>Total</span><b>${plata(tot / 100, true)}</b></div>` +
    (efe ? `<div class="tf ef"><span>Pagando en efectivo</span><b id="totEf">…</b></div>` : '') +
    (envio ? '<div class="tf"><span>Envío por Correo Argentino</span><span>a cotizar</span></div>' : '');
  const fm = faltaMinimo(tot);
  if (fm) $('#cTotales').innerHTML += `<div class="minimo">El pedido mínimo es de ${plata(fm.min, false)}. Te faltan <b>${plata(fm.falta, true)}</b> para poder enviarlo.</div>`;
  $('#bEnviar').disabled = !!fm;
  $('#cPagoMP').hidden = elige; $('#cPagoCli').hidden = !elige;
  $('#bEnviar').textContent = elige ? 'Enviar pedido' : 'Ir a pagar';
  if (efe && tot > 0) pedirEfectivo(tot / 100);
  $('#cDatos').hidden = !!cliente;
  $('#cHola').hidden = !cliente;
  if (cliente) $('#cHola').textContent = `Pedido a nombre de ${cliente.nombre}.`;
  $('#cDir').hidden = !envio;
}

// pedido mínimo de los clientes con código (la base de datos también lo controla al enviar)
const MINIMO = { 1: 300000, 2: 150000 };
function faltaMinimo(totCent) {
  const min = cliente ? (MINIMO[Number(cliente.lista)] || 0) : 0;
  return min > 0 && totCent < min * 100 ? { min, falta: min - totCent / 100 } : null;
}
// efectivo o transferencia: solo clientes con código de lista 1 o 2; el resto paga con Mercado Pago
function eligePago() { return !!cliente && Number(cliente.lista) !== 3; }
function pagoElegido() { return document.querySelector('input[name=pago]:checked')?.value || 'Efectivo'; }
// total en efectivo: lo calcula la base de datos con la misma regla y configuración que el Facturador
let efPedido = 0;
async function pedirEfectivo(total) {
  const n = ++efPedido;
  try {
    const { data, error } = await sb.rpc('efectivo_web', { p_codigo: codigo, p_total: total });
    if (error) throw error;
    if (n !== efPedido || !$('#totEf')) return;
    $('#totEf').textContent = plata(Number(data), true);
  } catch (e) { if (n === efPedido && $('#totEf')) $('#totEf').textContent = 'se calcula al enviar'; }
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-add]');
  if (a) { sumar(a.dataset.add, a.dataset.tono || '', a.dataset.unidad === '1', 1); return; }
  const qt = e.target.closest('[data-quitar]');
  if (qt) {
    const x = carrito.find(c => claveC(c.id, c.tono, c.unidad) === claveC(Number(qt.dataset.quitar), qt.dataset.tono || '', qt.dataset.unidad === '1'));
    if (x) sumar(x.id, x.tono, x.unidad, -x.cant);
    return;
  }
  const ta = e.target.closest('[data-addt]');
  if (ta) {
    const id = Number(ta.dataset.addt), t = selTono.get(id) || '';
    if (!t) { const er = document.querySelector(`[data-terr="${id}"]`); if (er) er.textContent = 'Elegí un color de la lista.'; return; }
    if ((tonos.get(id) || []).some(x => x.codigo === t && x.sin)) { const er = document.querySelector(`[data-terr="${id}"]`); if (er) er.textContent = 'Ese color está sin stock.'; return; }
    sumar(id, t, false, 1); return;
  }
  const m = e.target.closest('[data-mas]');
  if (m) sumar(m.dataset.mas, m.dataset.tono || '', m.dataset.unidad === '1', Number(m.dataset.d));
});
$('#barra').onclick = () => { $('#cOk').hidden = true; $('#cForm').hidden = false; $('#errPedido').textContent = ''; dibujarCarrito(); $('#dCarrito').showModal(); };
$('#bCerrarC').onclick = () => $('#dCarrito').close();
document.querySelectorAll('input[name=entrega], input[name=pago]').forEach(r => r.addEventListener('change', dibujarCarrito));
$('#fPedido').addEventListener('submit', async e => {
  e.preventDefault();
  const v = id => $(id).value.trim();
  const entrega = document.querySelector('input[name=entrega]:checked')?.value || 'retiro';
  const pedido = {
    codigo: codigo || null, nombre: v('#pNombre'), apellido: v('#pApellido'), telefono: v('#pTel'), entrega,
    email: v('#pEmail'), dni: v('#pDni').replace(/\D/g, ''), domicilio: v('#pDomicilio'),
    direccion: v('#pDireccion'), localidad: v('#pLocalidad'), provincia: v('#pProvincia'), cp: v('#pCP'),
    pago: eligePago() ? pagoElegido() : 'MercadoPago', notas: v('#pNotas'),
    items: carrito.map(c => ({ id: c.id, tono: c.tono || null, unidad: !!c.unidad, cantidad: c.cant }))
  };
  const fm = faltaMinimo(lineas().reduce((a, l) => a + l.sub, 0));
  if (fm) { $('#errPedido').textContent = `El pedido mínimo es de ${plata(fm.min, false)}. Te faltan ${plata(fm.falta, true)}.`; return; }
  if (!cliente && pedido.nombre.length < 2) { $('#errPedido').textContent = 'Escribí tu nombre.'; return; }
  if (!cliente && pedido.apellido.length < 2) { $('#errPedido').textContent = 'Escribí tu apellido.'; return; }
  if (!cliente && pedido.telefono.replace(/\D/g, '').length < 8) { $('#errPedido').textContent = 'Escribí tu WhatsApp con código de área.'; return; }
  if (!cliente && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(pedido.email)) { $('#errPedido').textContent = 'Escribí un e-mail válido.'; return; }
  if (!cliente && !/^\d{7,8}$/.test(pedido.dni)) { $('#errPedido').textContent = 'Escribí tu DNI (7 u 8 números, sin puntos).'; return; }
  if (!cliente && pedido.domicilio.length < 5) { $('#errPedido').textContent = 'Escribí tu domicilio (el que figura en tu DNI).'; return; }
  if (entrega === 'correo' && (pedido.direccion.length < 4 || pedido.cp.replace(/\D/g, '').length < 4)) { $('#errPedido').textContent = 'Para el envío escribí la dirección y el código postal.'; return; }
  $('#bEnviar').disabled = true; $('#errPedido').textContent = '';
  try {
    const { data, error } = await sb.rpc('crear_pedido', { p: pedido });
    if (error) throw error;
    carrito = []; guardarCarrito(); dibujar(); dibujarBarra();
    $('#cForm').hidden = true; $('#cOk').hidden = false;
    $('#bPagar').hidden = true;
    const env = entrega === 'correo' ? ' + envío a cotizar.' : '.';
    if (data.pago === 'mercadopago') {
      // el pedido recién se confirma (y tiene número) cuando Mercado Pago aprueba el pago
      $('#okNumL').hidden = true;
      $('#okTit').textContent = 'Te llevamos a Mercado Pago…';
      $('#okTot').textContent = `Total ${plata(data.total, true)}` + env;
      $('#okNota').textContent = '';
      await irAPagar(data.pendiente);
    } else {
      $('#okNumL').hidden = false; $('#okNum').textContent = data.numero;
      $('#okTit').textContent = '¡Recibimos tu pedido!';
      $('#okTot').textContent = data.pago === 'efectivo'
        ? `Total en efectivo ${plata(data.efectivo, true)}` + env
        : `Total por transferencia ${plata(data.total, true)}` + env;
      $('#okNota').textContent = data.pago === 'efectivo'
        ? 'Te escribimos por WhatsApp para coordinar la entrega.'
        : 'Te escribimos por WhatsApp con los datos para la transferencia.';
    }
  } catch (er) {
    $('#errPedido').textContent = (er && er.message && !/fetch|network/i.test(er.message)) ? er.message : 'No se pudo enviar el pedido. Revisá tu conexión y probá de nuevo.';
  } finally { $('#bEnviar').disabled = !!faltaMinimo(lineas().reduce((a, l) => a + l.sub, 0)); }
});

// ---------- pago con Mercado Pago ----------
const FN = 'https://wnuramoensreqywxpwqm.supabase.co/functions/v1/mp', KEY = 'sb_publishable_pRT0J0znU3XcvTlnqW805w_6_8vsggd';
async function mpLlamar(cuerpo) {
  const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY }, body: JSON.stringify(cuerpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || 'error');
  return d;
}
const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ref = id => ES_UUID.test(id) ? { pendiente: id } : { numero: id };
async function irAPagar(id) {
  $('#bPagar').hidden = true;
  try {
    const d = await mpLlamar({ accion: 'pagar', ...ref(id) });
    if (d.estado === 'pagado') { mostrarPago(id, 'pagado', d.numero); return; }
    location.href = d.checkout_url;
  } catch (e) {
    $('#okTit').textContent = 'No pudimos abrir Mercado Pago';
    $('#okNota').textContent = 'Tu pedido se confirma cuando lo pagás. Probá de nuevo con el botón, o escribinos por WhatsApp.';
    $('#bPagar').hidden = false; $('#bPagar').onclick = () => irAPagar(id);
  }
}
function mostrarPago(id, estado, numero) {
  $('#cForm').hidden = true; $('#cOk').hidden = false; $('#bPagar').hidden = true;
  const n = numero || (ES_UUID.test(id) ? '' : id);
  $('#okNumL').hidden = !n; $('#okNum').textContent = n; $('#okTot').textContent = '';
  if (estado === 'pagado') {
    $('#okTit').textContent = '¡Pago aprobado! Gracias por tu compra';
    $('#okNota').textContent = 'Te escribimos por WhatsApp para coordinar la entrega.';
  } else if (estado === 'pendiente') {
    $('#okTit').textContent = 'Tu pago está en proceso';
    $('#okNota').textContent = 'Tu pedido se confirma cuando Mercado Pago apruebe el pago. Te avisamos por WhatsApp.';
  } else {
    $('#okTit').textContent = 'El pago no se completó';
    $('#okNota').textContent = 'Tu pedido no se confirmó porque no se pagó. Podés intentar pagar de nuevo.';
    $('#bPagar').hidden = false; $('#bPagar').onclick = () => { $('#okTit').textContent = 'Te llevamos a Mercado Pago…'; irAPagar(id); };
  }
  if (!$('#dCarrito').open) $('#dCarrito').showModal();
}
// vuelta desde Mercado Pago: ?pago=ok|error|pendiente&pedido=0050-...
(async () => {
  const q = new URLSearchParams(location.search), pago = q.get('pago'), id = q.get('pedido');
  if (!pago || !id) return;
  history.replaceState(null, '', location.pathname);
  let estado = pago === 'ok' ? 'pendiente' : pago === 'pendiente' ? 'pendiente' : 'error', numero = '';
  try {
    for (let i = 0; i < 4; i++) {
      const d = await mpLlamar({ accion: 'verificar', ...ref(id) });
      if (d.estado === 'pagado') { estado = 'pagado'; numero = d.numero || ''; break; }
      if (pago !== 'ok') break;
      await new Promise(r => setTimeout(r, 2500));
    }
  } catch (e) {}
  mostrarPago(id, estado, numero);
})();

// lista de colores de las tinturas
document.addEventListener('change', e => {
  const s = e.target.closest('[data-tsel]');
  if (!s) return;
  const id = Number(s.dataset.tsel);
  selTono.set(id, s.value);
  const t = (tonos.get(id) || []).find(x => x.codigo === s.value);
  const sw = s.parentElement.querySelector('.sw'); if (sw) sw.style.background = (t && colorTono(t)) || 'transparent';
  const er = document.querySelector(`[data-terr="${id}"]`); if (er) er.textContent = '';
});

$('#marcas').addEventListener('click', e => {
  const b = e.target.closest('button[data-m]'); if (!b) return;
  if (b.dataset.m === '*top') { marca = ''; verTodo = false; $('#q').value = ''; }
  else { marca = b.dataset.m; verTodo = b.dataset.m === ''; $('#q').value = ''; }   // al elegir una marca se limpia el buscador
  dibujarMarcas(); dibujar();
});
document.addEventListener('click', e => {
  if (!e.target.closest('#bEnTodas')) return;
  marca = ''; verTodo = true; dibujarMarcas(); dibujar();
});
document.addEventListener('click', e => {
  if (!e.target.closest('#verTodo')) return;
  verTodo = true; dibujarMarcas(); dibujar(); scrollTo({ top: 0, behavior: 'smooth' });
});
$('#q').addEventListener('input', dibujar);
$('#bCompartir').addEventListener('click', compartirBusqueda);

(async () => {
  if (codigo) {
    try { cliente = await entrarCon(codigo); } catch (e) {}
    if (!cliente) { codigo = ''; try { localStorage.removeItem(GUARDA); } catch (e) {} }
  }
  mostrarCliente(); cargar();
})();
})();
