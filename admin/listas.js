// ===== Listas de precios: ver/bajar las listas guardadas y cargar una lista nueva que prepara Claude =====
(() => {
const { $, sb, esc, preguntar } = M;
const msg = t => $('#lnMsg').textContent = t;
const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const clave = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const fecha = f => new Date(f).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const TIPO = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

async function mostrar() {
  const ul = $('#lnArch');
  try {
    const { data, error } = await sb.from('listas').select('nombre,bytes,actualizado').order('nombre');
    if (error) throw error;
    if (!data.length) { ul.innerHTML = '<p class="nota">Todavía no hay listas guardadas.</p>'; return; }
    ul.innerHTML = data.map(x => `<button class="btn2" data-n="${esc(x.nombre)}" style="margin:4px 0;text-align:left">${esc(x.nombre)}<br><span class="nota">${fecha(x.actualizado)}</span></button>`).join('');
  } catch (e) { ul.innerHTML = '<p class="nota">Sin internet.</p>'; }
}
$('#lnArch').addEventListener('click', async e => {
  const b = e.target.closest('button[data-n]'); if (!b) return;
  const n = b.dataset.n;
  try {
    msg('Bajando ' + n + '…');
    const { data, error } = await sb.from('listas').select('contenido').eq('nombre', n);
    if (error) throw error; if (!data.length) return msg('No está.');
    const ext = n.split('.').pop().toLowerCase();
    const blob = new Blob([deB64(data[0].contenido)], { type: TIPO[ext] || 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = n; document.body.appendChild(a); a.click(); a.remove();
    msg('');
  } catch (e2) { msg('No se pudo bajar: ' + (e2.message || e2)); }
});

// Archivo de Claude (.json): { tipo:'maya-lista', fecha, nuevos:[producto], cambios:[{descripcion, campos}], archivos:[{nombre, contenido(base64)}] }
async function revisar(p) {
  const { data, error } = await sb.from('productos').select('id,descripcion,lista1,marca,codigo,unidades,lista3_fija');
  if (error) throw error;
  const por = new Map(data.map(x => [clave(x.descripcion), x]));
  const r = { nuevos: [], yaEstan: [], cambios: [], yaHechos: [], noEncontrados: [] };
  for (const x of p.nuevos || []) (por.has(clave(x.descripcion)) ? r.yaEstan : r.nuevos).push(x);
  for (const c of p.cambios || []) {
    const act = por.get(clave(c.descripcion)) || (c.campos.descripcion && por.get(clave(c.campos.descripcion)));
    if (!act) { r.noEncontrados.push(c); continue; }
    const falta = Object.entries(c.campos).some(([k, v]) => String(act[k] ?? '') !== String(v ?? ''));
    (falta ? r.cambios : r.yaHechos).push({ id: act.id, c });
  }
  return r;
}
$('#lnSubir').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let p;
  try { p = JSON.parse(await f.text()); } catch (er) { return msg('Ese archivo no es el que preparó Claude.'); }
  if (p.tipo !== 'maya-lista') return msg('Ese archivo no es el que preparó Claude.');
  try {
    msg('Revisando…');
    const r = await revisar(p);
    const lineas = [
      `Lista del ${p.fecha}`,
      `• Productos nuevos: ${r.nuevos.length}` + (r.yaEstan.length ? ` (${r.yaEstan.length} ya estaban)` : ''),
      `• Cambios en productos: ${r.cambios.length}` + (r.yaHechos.length ? ` (${r.yaHechos.length} ya hechos)` : ''),
      `• Archivos de listas: ${(p.archivos || []).length}`];
    if (r.noEncontrados.length) lineas.push(`• No encontré ${r.noEncontrados.length}: ${r.noEncontrados.map(c => c.descripcion).join(', ')} (no se cambian)`);
    if (!await preguntar('Cargar lista nueva', lineas.join('\n'))) return msg('');
    let k = 0;
    for (const { id, c } of r.cambios) {
      const { error } = await sb.from('productos').update({ ...c.campos, actualizado: new Date().toISOString() }).eq('id', id);
      if (error) throw error; msg(`Productos: ${++k} de ${r.cambios.length + r.nuevos.length}…`);
    }
    if (r.nuevos.length) {
      const { error } = await sb.from('productos').insert(r.nuevos.map(x => ({ descripcion: x.descripcion, lista1: x.lista1, marca: x.marca || '', codigo: x.codigo || '', unidades: x.unidades || 1, lista3_fija: x.lista3_fija ?? null })));
      if (error) throw error;
    }
    let i = 0;
    for (const a of p.archivos || []) {
      msg(`Subiendo listas: ${++i} de ${p.archivos.length}…`);
      const { error } = await sb.from('listas').upsert({ nombre: a.nombre, contenido: a.contenido, bytes: a.bytes, actualizado: new Date().toISOString() });
      if (error) throw error;
    }
    msg(`Listo: ${r.nuevos.length} productos nuevos, ${r.cambios.length} cambios y ${i} listas subidas. Las compus lo toman solas en un minuto.`);
    mostrar(); if (M.cargar) M.cargar();
  } catch (er) { msg('No se pudo terminar: ' + (er.message || er) + '. Podés volver a elegir el mismo archivo: lo que ya se cargó no se repite.'); }
});
document.addEventListener('pantalla', ev => { if (ev.detail === 'mas') mostrar(); });
})();

// ===== Subir la lista del proveedor (Maya_1.xlsx) directo: compara con los productos y aplica los cambios =====
(() => {
const { $, sb, esc, preguntar } = M;
const msg = t => $('#lpMsg').textContent = t;
const clave = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
// en la Excel algunas tinturas tienen otro nombre que en el Facturador
const ALIAS = { 'tintura en crema - 1 + 1 1/2 - pomo': 'tintura en crema', 'tintura en crema -': 'tintura en crema',
  'tintura en crema - non ammonia vegana- pomo': 'tintura non ammonia vegana', 'tintura en crema - fantasia': 'tintura fantasia' };
const plata = v => '$\u00a0' + Number(v).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mismo = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;
let R = null, ARCH = null;

async function jszip() {
  if (window.JSZip) return;
  await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/jszip.min.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
}
const xml = t => new DOMParser().parseFromString(t, 'application/xml');
const textoDe = el => [...el.getElementsByTagName('t')].filter(t => t.parentNode.nodeName !== 'rPh').map(t => t.textContent).join('');

// lee todas las hojas (menos la primera) y devuelve [{hoja, titulo, codigo, descripcion, lista1}]
async function leerExcel(buf) {
  await jszip();
  const z = await JSZip.loadAsync(buf);
  const leer = async n => { const f = z.file(n); return f ? xml(await f.async('string')) : null; };
  const wb = await leer('xl/workbook.xml'), rels = await leer('xl/_rels/workbook.xml.rels');
  if (!wb || !rels) throw new Error('no es una planilla de Excel');
  const destino = {};
  for (const r of rels.getElementsByTagName('Relationship')) destino[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, '');
  const ss = await leer('xl/sharedStrings.xml');
  const SI = ss ? [...ss.getElementsByTagName('si')].map(textoDe) : [];
  const hojas = [...wb.getElementsByTagName('sheet')];
  const filas = [];
  for (const h of hojas.slice(1)) {
    const nombre = h.getAttribute('name');
    const rid = h.getAttribute('r:id') || h.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const doc = await leer('xl/' + destino[rid]); if (!doc) continue;
    let titulo = '';
    for (const row of doc.getElementsByTagName('row')) {
      const c = {};
      for (const cel of row.getElementsByTagName('c')) {
        const col = (cel.getAttribute('r') || '').replace(/[0-9]/g, ''), t = cel.getAttribute('t');
        const v = cel.getElementsByTagName('v')[0];
        if (t === 's') c[col] = v ? SI[+v.textContent] : '';
        else if (t === 'inlineStr') c[col] = textoDe(cel);
        else if (t === 'str' || t === 'b' || t === 'e') c[col] = v ? v.textContent : '';
        else if (v) c[col] = Number(v.textContent);
      }
      const d = typeof c.B === 'string' ? c.B.trim() : '';
      if (d && typeof c.C === 'number' && isFinite(c.C) && c.C > 0) {
        let cod = c.A == null ? '' : typeof c.A === 'number' ? (Number.isInteger(c.A) ? c.A.toFixed(0) : String(c.A)) : String(c.A).trim();
        filas.push({ hoja: nombre, titulo, codigo: cod, descripcion: d, lista1: c.C });
      } else if (d && !titulo) titulo = d;
    }
  }
  return filas;
}

async function comparar(filas) {
  const { data, error } = await sb.from('productos').select('id,descripcion,lista1,marca,codigo,unidades');
  if (error) throw error;
  const por = new Map(data.map(x => [clave(x.descripcion), x]));
  const vistos = new Set(), r = { cambios: [], nuevos: [], sacados: [], iguales: 0, repetidos: [], total: filas.length };
  const marcas = {};   // hoja -> {marca: cantidad}, para proponer la marca de los nuevos
  for (const f of filas) {
    const k = clave(f.descripcion), act = por.get(k) || por.get(ALIAS[k]);
    if (act) {
      if (vistos.has(act.id)) { r.repetidos.push(f.descripcion); continue; }
      vistos.add(act.id);
      (marcas[f.hoja] ??= {})[act.marca] = (marcas[f.hoja][act.marca] || 0) + 1;
      if (mismo(act.lista1, f.lista1)) r.iguales++; else r.cambios.push({ id: act.id, descripcion: act.descripcion, antes: Number(act.lista1), ahora: f.lista1 });
    } else r.nuevos.push(f);
  }
  const masUsada = h => Object.entries(marcas[h] || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  const titulo = t => t.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase());
  for (const f of r.nuevos) f.marca = masUsada(f.hoja) || titulo(f.titulo || f.hoja);
  r.sacados = data.filter(x => !vistos.has(x.id)).sort((a, b) => a.marca.localeCompare(b.marca) || a.descripcion.localeCompare(b.descripcion));
  return r;
}

function mostrar(r) {
  const tabla = (cab, filas) => `<div class="lptab"><table><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr>${filas.join('')}</table></div>`;
  let h = `<p><b>${r.total}</b> productos en la lista: <b>${r.cambios.length}</b> cambiaron de precio, <b>${r.nuevos.length}</b> nuevos, <b>${r.sacados.length}</b> ya no están y ${r.iguales} siguen igual.</p>`;
  if (r.cambios.length) h += `<h3>Cambiaron de precio (lista 1)</h3>` + tabla(['Producto', 'Antes', 'Ahora', ''],
    r.cambios.map(c => { const p = (c.ahora / c.antes - 1) * 100; return `<tr><td>${esc(c.descripcion)}</td><td>${plata(c.antes)}</td><td><b>${plata(c.ahora)}</b></td><td class="${p >= 0 ? 'sube' : 'baja'}">${p >= 0 ? '+' : ''}${p.toFixed(1).replace('.', ',')}%</td></tr>`; }));
  if (r.nuevos.length) h += `<h3>Productos nuevos</h3><p class="nota">Revisá la marca y cuántas unidades trae (1 si se vende suelto).</p>` + tabla(['Producto', 'Lista 1', 'Marca', 'Unid.'],
    r.nuevos.map((f, i) => `<tr><td>${esc(f.descripcion)}</td><td>${plata(f.lista1)}</td><td><input class="inp lpm" data-i="${i}" value="${esc(f.marca)}"></td><td><input class="inp lpu" data-i="${i}" type="number" min="1" value="1"></td></tr>`));
  if (r.sacados.length) h += `<h3>Ya no están en la lista</h3><p class="nota">Marcá los que querés <b>borrar</b> del Facturador y de la web. Los que no marques quedan como están.</p>` + tabla(['', 'Producto', 'Lista 1'],
    r.sacados.map((x, i) => `<tr><td><input type="checkbox" class="lps" data-i="${i}"></td><td>${esc(x.descripcion)}<br><span class="nota">${esc(x.marca)}</span></td><td>${plata(x.lista1)}</td></tr>`))
    + `<button class="btn2" type="button" id="lpTodos" style="margin-top:6px">Marcar todos</button>`;
  if (r.repetidos.length) h += `<p class="nota">Aparecen dos veces en la Excel (tomé el primero): ${r.repetidos.map(esc).join(', ')}</p>`;
  h += `<div class="dos" style="margin-top:12px"><button class="btn2" type="button" id="lpCancelar">Cancelar</button><button class="btn" type="button" id="lpAplicar">Aplicar cambios</button></div>`;
  $('#lpRev').innerHTML = h; $('#lpRev').hidden = false;
}

$('#lpSubir').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  $('#lpRev').hidden = true; R = null;
  try {
    msg('Leyendo ' + f.name + '…');
    const buf = await f.arrayBuffer();
    const filas = await leerExcel(buf);
    if (filas.length < 50) return msg('No encontré productos en ese archivo. Tiene que ser la Maya_1.xlsx (descripción en la columna B y precio en la C).');
    msg('Comparando con los productos cargados…');
    R = await comparar(filas);
    ARCH = { buf, nombre: 'Maya_1.xlsx' };
    mostrar(R); msg('');
  } catch (er) { msg('No pude leer el archivo: ' + (er.message || er)); }
});

$('#lpRev').addEventListener('click', async e => {
  if (e.target.id === 'lpTodos') { document.querySelectorAll('.lps').forEach(c => c.checked = true); return; }
  if (e.target.id === 'lpCancelar') { $('#lpRev').hidden = true; R = null; return msg(''); }
  if (e.target.id !== 'lpAplicar' || !R) return;
  const nuevos = R.nuevos.map((f, i) => ({ descripcion: f.descripcion, lista1: f.lista1, codigo: f.codigo,
    marca: (document.querySelector(`.lpm[data-i="${i}"]`).value || '').trim(), unidades: Math.max(1, parseInt(document.querySelector(`.lpu[data-i="${i}"]`).value) || 1) }));
  if (nuevos.some(x => !x.marca)) return msg('Falta la marca de algún producto nuevo.');
  const borrar = [...document.querySelectorAll('.lps:checked')].map(c => R.sacados[+c.dataset.i]);
  const lineas = [`• Cambiar precio a ${R.cambios.length} productos`, `• Agregar ${nuevos.length} productos nuevos`];
  if (borrar.length) lineas.push(`• BORRAR ${borrar.length} productos (no se puede deshacer)`);
  lineas.push('• Guardar esta Maya_1.xlsx en Listas');
  if (!await preguntar('Aplicar la lista nueva', lineas.join('\n'), 'Aplicar')) return;
  const ahora = () => new Date().toISOString();
  try {
    let k = 0; const tot = R.cambios.length + nuevos.length + borrar.length;
    for (const c of R.cambios) {
      const { error } = await sb.from('productos').update({ lista1: c.ahora, actualizado: ahora() }).eq('id', c.id);
      if (error) throw error; msg(`Productos: ${++k} de ${tot}…`);
    }
    if (nuevos.length) {
      const { error } = await sb.from('productos').insert(nuevos.map(x => ({ ...x, actualizado: ahora() })));
      if (error) throw error; k += nuevos.length;
    }
    if (borrar.length) {
      const { error } = await sb.from('productos').delete().in('id', borrar.map(x => x.id));
      if (error) throw error; k += borrar.length;
    }
    msg('Guardando la Excel…');
    const b = new Uint8Array(ARCH.buf); let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    const { error } = await sb.from('listas').upsert({ nombre: ARCH.nombre, contenido: btoa(s), bytes: b.length, actualizado: ahora() });
    if (error) throw error;
    $('#lpRev').hidden = true;
    msg(`Listo: ${R.cambios.length} precios cambiados, ${nuevos.length} nuevos${borrar.length ? ', ' + borrar.length + ' borrados' : ''}. El Facturador y la web lo toman solos en un minuto.`);
    R = null;
    if (M.cargar) M.cargar();
    document.dispatchEvent(new CustomEvent('pantalla', { detail: 'mas' }));
  } catch (er) { msg('No se pudo terminar: ' + (er.message || er) + '. Volvé a subir la misma Excel: lo que ya se cargó aparece como igual.'); }
});
})();
