// Catálogo público de Distribuidora Maya.
// La base de datos devuelve solo la lista 3, o la lista del cliente si el código es válido: la lista 1 nunca llega sin código.
(() => {
const sb = supabase.createClient('https://wnuramoensreqywxpwqm.supabase.co', 'sb_publishable_pRT0J0znU3XcvTlnqW805w_6_8vsggd',
  { auth: { persistSession: false, autoRefreshToken: false } });
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plata = (n, dec) => '$ ' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const GUARDA = 'maya_codigo';
let prods = [], tonos = new Map(), marca = '', cliente = null, codigo = '';
try { codigo = localStorage.getItem(GUARDA) || ''; } catch (e) {}

async function cargar() {
  $('#info').textContent = 'Cargando productos…';
  const [{ data, error }, rt] = await Promise.all([sb.rpc('catalogo', { p_codigo: codigo || null }), tonos.size ? { data: null } : sb.rpc('catalogo_tonos')]);
  if (error) { $('#info').textContent = 'No se pudieron cargar los precios. Revisá tu conexión y recargá la página.'; return; }
  prods = data;
  if (rt.data) {
    tonos = new Map();
    for (const t of rt.data) { const x = partesTono(t.nombre); if (!tonos.has(t.producto_id)) tonos.set(t.producto_id, []); tonos.get(t.producto_id).push(x); }
    for (const l of tonos.values()) l.sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : 0);
  }
  dibujarMarcas(); dibujar();
}

// "Tintura 7.11 Rubio ceniza intenso" -> { num: '7.11', nom: 'Rubio ceniza intenso', k: orden }
function partesTono(nombre) {
  let d = String(nombre || '').trim();
  for (const pre of ['Tintura ', 'Non Ammonia ', 'Fantasía ', 'Fantasia ']) if (d.toLowerCase().startsWith(pre.toLowerCase())) d = d.slice(pre.length).trim();
  const m = d.match(/^(\d+)([.,\/][^\s]*|[A-Za-z+][^\s]*)?\s*(.*)$/);
  if (!m) return { num: '', nom: d, k: '9|' + d.toLowerCase() };
  const base = m[1], suf = (m[2] || ''), resto = m[3] || '';
  const s2 = suf.replace(/^[.,\/]/, '').replace(/\+.*$/, '');
  const tipo = s2 === '' ? '0' : /^\d+$/.test(s2) ? '1' + String(s2.length).padStart(2, '0') + s2 : '2' + s2;
  return { num: base + suf, nom: resto, k: '0|' + base.padStart(4, '0') + '|' + tipo + '|' + suf };
}

function dibujarMarcas() {
  const ms = [...new Set(prods.map(p => p.marca).filter(Boolean))];
  $('#marcas').innerHTML = ['<button data-m="" aria-pressed="' + (marca === '') + '">Todas</button>']
    .concat(ms.map(m => `<button data-m="${esc(m)}" aria-pressed="${m === marca}">${esc(m)}</button>`)).join('');
}

function precioHtml(p) {
  const dec = p.lista !== 3;
  if (p.lista === 3) {
    return `<div class="pr"><span class="p">${plata(p.precio)}</span>${p.unidades > 1 ? '<span class="u">por unidad</span>' : ''}</div>`;
  }
  if (p.unidades > 1 && p.precio_unidad != null) {
    return `<div class="pr"><span class="u">Caja x${p.unidades}</span><span class="p">${plata(p.precio, dec)}</span></div>` +
           `<div class="cu">c/u ${plata(p.precio_unidad, dec)}</div>`;
  }
  return `<div class="pr"><span class="p">${plata(p.precio, dec)}</span></div>`;
}

function dibujar() {
  const q = norm($('#q').value).split(/\s+/).filter(Boolean);
  const coinciden = (texto) => q.every(w => norm(texto).includes(w));
  const vis = [], tonosVis = new Map();
  for (const p of prods) {
    if (marca && p.marca !== marca) continue;
    const ts = tonos.get(p.id) || [];
    if (!q.length || coinciden(p.descripcion + ' ' + p.marca)) { vis.push(p); tonosVis.set(p.id, ts); continue; }
    const t2 = ts.filter(t => coinciden(p.descripcion + ' ' + p.marca + ' ' + t.num + ' ' + t.nom) || coinciden(t.num + ' ' + t.nom));
    if (t2.length) { vis.push(p); tonosVis.set(p.id, t2); }
  }
  $('#info').textContent = vis.length ? `${vis.length} productos` + (cliente ? ` · tus precios de lista ${cliente.lista}` : ' · precios por unidad para consumidor final') : 'No encontramos productos con esa búsqueda.';
  let html = '', ult = null;
  for (const p of vis) {
    if (!marca && p.marca !== ult) { html += `<h2 class="marca-t">${esc(p.marca || 'Otros')}</h2>`; ult = p.marca; }
    const ts = tonosVis.get(p.id) || [];
    if (ts.length) {
      html += `<article class="prod tint"><div class="d">${esc(p.descripcion)} <span class="u">· ${ts.length} ${ts.length === 1 ? 'color' : 'colores'}, mismo precio</span></div>${precioHtml(p)}` +
        `<ul class="tonos">${ts.map(t => `<li><b>${esc(t.num)}</b> ${esc(t.nom)}</li>`).join('')}</ul></article>`;
    } else {
      html += `<article class="prod"><div class="d">${esc(p.descripcion)}</div>${precioHtml(p)}</article>`;
    }
  }
  $('#lista').innerHTML = html;
}

function mostrarCliente() {
  const b = $('#bAcceso'), c = $('#cinta');
  if (cliente) {
    b.textContent = 'Mi acceso'; b.classList.add('dentro');
    c.innerHTML = `Hola, <b>${esc(cliente.nombre)}</b>: estás viendo tus precios de <b>lista ${cliente.lista}</b>. <button type="button" id="bSalir">Salir</button>`;
    c.hidden = false;
    $('#bSalir').onclick = salir;
  } else {
    b.textContent = 'Acceso clientes'; b.classList.remove('dentro'); c.hidden = true;
  }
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
$('#marcas').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (!b) return; marca = b.dataset.m; dibujarMarcas(); dibujar(); });
$('#q').addEventListener('input', dibujar);

(async () => {
  if (codigo) {
    try { cliente = await entrarCon(codigo); } catch (e) {}
    if (!cliente) { codigo = ''; try { localStorage.removeItem(GUARDA); } catch (e) {} }
  }
  mostrarCliente(); cargar();
})();
})();
