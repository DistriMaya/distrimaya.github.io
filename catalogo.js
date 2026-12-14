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
let prods = [], marca = '', cliente = null, codigo = '';
try { codigo = localStorage.getItem(GUARDA) || ''; } catch (e) {}

async function cargar() {
  $('#info').textContent = 'Cargando productos…';
  const { data, error } = await sb.rpc('catalogo', { p_codigo: codigo || null });
  if (error) { $('#info').textContent = 'No se pudieron cargar los precios. Revisá tu conexión y recargá la página.'; return; }
  prods = data;
  dibujarMarcas(); dibujar();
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
  const vis = prods.filter(p => (!marca || p.marca === marca) && q.every(w => norm(p.descripcion + ' ' + p.marca).includes(w)));
  $('#info').textContent = vis.length ? `${vis.length} productos` + (cliente ? ` · tus precios de lista ${cliente.lista}` : ' · precios por unidad para consumidor final') : 'No encontramos productos con esa búsqueda.';
  let html = '', ult = null;
  for (const p of vis) {
    if (!marca && p.marca !== ult) { html += `<h2 class="marca-t">${esc(p.marca || 'Otros')}</h2>`; ult = p.marca; }
    html += `<article class="prod"><div class="d">${esc(p.descripcion)}</div>${precioHtml(p)}</article>`;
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
