// ===== Fotos de productos para la página =====
// La foto se saca con el celular, se le quita el fondo en el mismo equipo y queda centrada sobre blanco.
// Se guardan en Supabase Storage (carpeta "fotos") con un índice: { "descripción del producto": "p/archivo.jpg" }.
// Se usa la descripción (no el id) porque los productos se vuelven a cargar enteros cada vez que cambia la lista.
(() => {
const { $, sb, esc, norm, toast, preguntar, D } = M;
const BUCKET = 'fotos', INDICE = 'indice.json', LADO = 900;
const urlPublica = p => sb.storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
let indice = {}, filtro = 'sin', q = '', marcaF = '';

async function leerIndice() {
  try {
    const r = await fetch(urlPublica(INDICE) + '?t=' + Date.now(), { cache: 'no-store' });
    indice = r.ok ? await r.json() : {};
  } catch (e) { indice = {}; }
  return indice;
}
async function guardarIndice() {
  const blob = new Blob([JSON.stringify(indice)], { type: 'application/json' });
  const { error } = await sb.storage.from(BUCKET).upload(INDICE, blob, { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (error) throw error;
}
async function clave(desc) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(desc));
  return [...new Uint8Array(h)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
}

// ---------- quitar el fondo (se carga solo la primera vez que hace falta) ----------
let quitar = null;
async function quitador() {
  if (quitar) return quitar;
  const m = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
  quitar = m.removeBackground;
  return quitar;
}
const cargarImg = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
// foto del celular -> lienzo de hasta 1600 px, derecha (según la orientación del celular)
async function achicar(file, max = 1600) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await cargarImg(URL.createObjectURL(file)); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
const aBlob = (c, tipo = 'image/png', q) => new Promise(ok => c.toBlob(ok, tipo, q));

// recorte del producto (sin fondo) -> cuadrado blanco, centrado, mismo tamaño para todos, sombrita abajo
function componer(src, conSombra) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;                                       // no encontró ningún producto
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const out = document.createElement('canvas'); out.width = out.height = LADO;
  const g = out.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, LADO, LADO);
  const caja = LADO * 0.78, k = Math.min(caja / bw, caja / bh);
  const dw = bw * k, dh = bh * k, dx = (LADO - dw) / 2, dy = (LADO - dh) / 2 - LADO * 0.02;
  if (conSombra) {
    const cx = LADO / 2, cy = dy + dh, rx = dw * 0.48, ry = Math.max(8, LADO * 0.022);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
    gr.addColorStop(0, 'rgba(0,0,0,.20)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy);
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rx, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, x0, y0, bw, bh, dx, dy, dw, dh);
  return out;
}
// sin quitar el fondo: recorte cuadrado del centro
function cuadrado(src) {
  const out = document.createElement('canvas'); out.width = out.height = LADO;
  const l = Math.min(src.width, src.height);
  out.getContext('2d').drawImage(src, (src.width - l) / 2, (src.height - l) / 2, l, l, 0, 0, LADO, LADO);
  return out;
}

// ---------- pantalla ----------
const dlg = document.createElement('dialog'); dlg.id = 'dFotos'; dlg.className = 'fotos';
dlg.innerHTML = `<div class="fcab"><h2>Fotos de productos</h2><button class="x" type="button" id="foX" aria-label="Cerrar">✕</button></div>
  <div class="fbar"><input class="inp" id="foQ" type="search" placeholder="Buscar producto" autocomplete="off" aria-label="Buscar">
  <div class="chips" id="foFil"></div><div class="chips" id="foMarcas"></div><p class="nota" id="foInfo"></p></div>
  <div id="foLista"></div>
  <input type="file" id="foCam" accept="image/*" capture="environment" hidden>
  <input type="file" id="foGal" accept="image/*" hidden>`;
document.body.appendChild(dlg);

function base() { return D.prods.filter(p => !p.esTono); }
function dibujar() {
  const todos = base(), con = todos.filter(p => indice[p.desc]).length;
  $('#foFil').innerHTML = [['sin', `Sin foto (${todos.length - con})`], ['con', `Con foto (${con})`], ['todas', 'Todas']]
    .map(([k, t]) => `<button data-f="${k}" aria-pressed="${filtro === k}">${t}</button>`).join('');
  $('#foMarcas').innerHTML = ['<button data-m="" aria-pressed="' + !marcaF + '">Todas las marcas</button>']
    .concat(D.marcas.map(m => `<button data-m="${esc(m)}" aria-pressed="${marcaF === m}">${esc(m)}</button>`)).join('');
  const w = norm(q).split(/\s+/).filter(Boolean);
  const vis = todos.filter(p => (filtro === 'todas' || (filtro === 'con') === !!indice[p.desc]) && (!marcaF || p.marca === marcaF) && w.every(x => p.k.includes(x)));
  $('#foInfo').textContent = vis.length ? `${vis.length} producto${vis.length > 1 ? 's' : ''}. Tocá uno para sacarle la foto.` : 'No hay productos acá.';
  $('#foLista').innerHTML = vis.slice(0, 150).map(p => `<button class="fit" type="button" data-n="${esc(p.desc)}">
      ${indice[p.desc] ? `<img src="${esc(urlPublica(indice[p.desc]))}" alt="" loading="lazy">` : '<span class="nof">sin foto</span>'}
      <span class="d"><b>${esc(p.nom)}</b><small>${esc(p.marca)}${p.cod ? ' · ' + esc(p.cod) : ''}</small></span></button>`).join('')
    + (vis.length > 150 ? '<p class="nota">Hay más: buscá por nombre o elegí una marca.</p>' : '');
}
$('#foQ').addEventListener('input', e => { q = e.target.value; dibujar(); });
$('#foFil').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { filtro = b.dataset.f; dibujar(); } });
$('#foMarcas').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { marcaF = b.dataset.m; dibujar(); } });
$('#foX').addEventListener('click', () => dlg.close());

let actual = null;
$('#foLista').addEventListener('click', async e => {
  const b = e.target.closest('.fit'); if (!b) return;
  actual = D.porNombre.get(b.dataset.n); if (!actual) return;
  const tiene = !!indice[actual.desc];
  const r = await M.abrir(`<h2>${esc(actual.nom)}</h2>
    ${tiene ? `<img class="fprev" src="${esc(urlPublica(indice[actual.desc]))}" alt="">` : '<p class="meta">Todavía no tiene foto.</p>'}
    <p class="nota">Apoyalo sobre algo liso, con buena luz y sin flash. Si el envase es blanco o transparente, poné atrás una cartulina de color.</p>
    <button class="btn" data-r="cam">Sacar foto</button>
    <button class="btn2" data-r="gal">Elegir de la galería</button>
    ${tiene ? '<button class="btn2" data-r="borrar">Borrar la foto</button>' : ''}
    <button class="cerrar" data-r="">Cerrar</button>`);
  if (r === 'cam') $('#foCam').click();
  else if (r === 'gal') $('#foGal').click();
  else if (r === 'borrar') borrar(actual);
});
for (const id of ['#foCam', '#foGal']) $(id).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f && actual) procesar(actual, f); });

async function procesar(p, file) {
  const espera = t => { $('#dlgC').innerHTML = `<h2>${esc(p.nom)}</h2><div class="fesp"><span class="rueda"></span><p class="meta">${esc(t)}</p></div>`; if (!$('#dlg').open) $('#dlg').showModal(); };
  let orig, sinFondo = null;
  try {
    espera('Preparando la foto…');
    orig = await achicar(file);
    espera(quitar ? 'Sacando el fondo…' : 'Sacando el fondo… La primera vez tarda un poco más (baja el programa que recorta).');
    const fn = await quitador();
    const png = await fn(await aBlob(orig, 'image/jpeg', 0.92), { model: 'isnet_fp16', output: { format: 'image/png' } });
    const im = await cargarImg(URL.createObjectURL(png));
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0);
    sinFondo = componer(c, true);
  } catch (e) { console.error(e); }
  if ($('#dlg').open) $('#dlg').close();
  if (!orig) { toast('No pude abrir la foto. Probá de nuevo.'); return; }
  let usar = sinFondo || cuadrado(orig);
  const vista = await aBlob(usar, 'image/jpeg', 0.86);
  const r = await M.abrir(`<h2>${esc(p.nom)}</h2>
    <img class="fprev" src="${URL.createObjectURL(vista)}" alt="Vista previa">
    ${sinFondo ? '' : '<p class="err">No pude sacarle el fondo (revisá la conexión). Podés guardarla así o sacar otra.</p>'}
    <div class="dos"><button class="btn2" data-r="otra">Sacar otra</button><button class="btn" data-r="ok">Guardar</button></div>
    ${sinFondo ? '<button class="btn2 chico" data-r="orig">Guardar sin sacar el fondo</button>' : ''}
    <button class="cerrar" data-r="">Cancelar</button>`);
  if (r === 'otra') { actual = p; $('#foCam').click(); return; }
  if (r === 'orig') usar = cuadrado(orig);
  else if (r !== 'ok') return;
  await subir(p, await aBlob(usar, 'image/jpeg', 0.86));
}

async function subir(p, blob) {
  try {
    toast('Guardando la foto…', 8000);
    await leerIndice();                                         // por si se cargó otra desde otro equipo
    const viejo = indice[p.desc];
    const ruta = `p/${await clave(p.desc)}-${Date.now().toString(36)}.jpg`;   // nombre nuevo: la página nunca muestra una vieja guardada
    let { error } = await sb.storage.from(BUCKET).upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    indice[p.desc] = ruta;
    await guardarIndice();
    if (viejo) await sb.storage.from(BUCKET).remove([viejo]);
    toast('Foto guardada. Ya se ve en la página.');
    dibujar(); mostrarCuenta();
  } catch (e) { toast('No se pudo guardar la foto: ' + (e.message || e), 6000); }
}
async function borrar(p) {
  if (!await preguntar('Borrar foto', `¿Borrar la foto de ${p.nom}?`, 'Borrar')) return;
  try {
    await leerIndice();
    const viejo = indice[p.desc]; delete indice[p.desc];
    await guardarIndice();
    if (viejo) await sb.storage.from(BUCKET).remove([viejo]);
    toast('Foto borrada.'); dibujar(); mostrarCuenta();
  } catch (e) { toast('No se pudo borrar: ' + (e.message || e), 6000); }
}

// ---------- recuadro en "Más" ----------
function mostrarCuenta() {
  const t = base(), con = t.filter(p => indice[p.desc]).length;
  $('#foCuenta').textContent = t.length ? `${con} de ${t.length} productos tienen foto.` : '—';
}
$('#foAbrir').addEventListener('click', async () => {
  if (!D.prods.length) { toast('Esperá a que carguen los productos.'); return; }
  await leerIndice(); q = ''; $('#foQ').value = ''; dibujar(); dlg.showModal();
  quitador().catch(() => {});                                    // se adelanta la descarga del recortador
});
document.addEventListener('datos', () => leerIndice().then(mostrarCuenta));
document.addEventListener('pantalla', e => { if (e.detail === 'mas') leerIndice().then(mostrarCuenta); });
})();
