// ===== Stock: bajar la planilla, subirla con lo contado / lo que entró, y ver los faltantes =====
(() => {
const { $, sb, esc, preguntar } = M;
const msg = t => $('#stMsg').textContent = t;
const num = v => v == null || v === '' ? null : Number(v);
const n0 = v => Number(v).toLocaleString('es-AR', { maximumFractionDigits: 2 });
let PREV = null;

async function jszip() {
  if (window.JSZip) return;
  await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/jszip.min.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
}
async function estado() {
  const { data, error } = await sb.rpc('stock_estado');
  if (error) throw error;
  // productos: el código de la planilla es p:<id>; los colores: t:<código>
  return data.map(r => ({ ...r, key: r.tipo === 'p' ? 'p:' + r.prod_id : 't:' + r.clave, base: num(r.base), actual: num(r.actual), minimo: num(r.minimo) }));
}
const ordenar = l => l.slice().sort((a, b) => a.marca.localeCompare(b.marca, 'es') || 0);

// ---------- planilla (xlsx armado a mano) ----------
const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const COL = 'ABCDEFGH';
function celda(c, r, v, st) {
  const ref = COL[c] + r;
  if (v == null || v === '') return `<c r="${ref}" s="${st}"/>`;
  if (typeof v === 'number') return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
  return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
}
async function bajarPlanilla() {
  msg('Armando la planilla…');
  const l = ordenar(await estado());
  const cab = ['Código (no tocar)', 'Marca', 'Producto', 'Unid. x caja', 'Stock actual (unidades)', 'CONTADO HOY (reemplaza)', 'ENTRÓ (se suma)', 'Mínimo (aviso)'];
  let filas = `<row r="1" ht="32" customHeight="1">${cab.map((t, i) => celda(i, 1, t, 1)).join('')}</row>`;
  l.forEach((x, i) => {
    const r = i + 2;
    filas += `<row r="${r}">` + [celda(0, r, x.key, 3), celda(1, r, x.marca, 0), celda(2, r, x.descripcion, 0), celda(3, r, x.unidades > 1 ? x.unidades : '', 4),
      celda(4, r, x.actual == null ? '' : x.actual, 4), celda(5, r, '', 2), celda(6, r, '', 2), celda(7, r, x.minimo == null ? '' : x.minimo, 2)].join('') + '</row>';
  });
  const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols><col min="1" max="1" width="11" customWidth="1"/><col min="2" max="2" width="16" customWidth="1"/><col min="3" max="3" width="58" customWidth="1"/><col min="4" max="4" width="9" customWidth="1"/><col min="5" max="5" width="13" customWidth="1"/><col min="6" max="7" width="14" customWidth="1"/><col min="8" max="8" width="11" customWidth="1"/></cols>` +
    `<sheetData>${filas}</sheetData><autoFilter ref="A1:H${l.length + 1}"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><sz val="9"/><color rgb="FF999999"/><name val="Calibri"/></font></fonts>` +
    `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE9DFD3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF4C2"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3F3F3"/></patternFill></fill></fills>` +
    `<borders count="2"><border/><border><left style="thin"><color rgb="FFCCCCCC"/></left><right style="thin"><color rgb="FFCCCCCC"/></right><top style="thin"><color rgb="FFCCCCCC"/></top><bottom style="thin"><color rgb="FFCCCCCC"/></bottom></border></borders>` +
    `<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf borderId="1" applyBorder="1"/>` +
    `<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center" horizontal="center"/></xf>` +
    `<xf fillId="3" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>` +
    `<xf fontId="2" borderId="1" applyFont="1" applyBorder="1"/>` +
    `<xf fillId="4" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf></cellXfs></styleSheet>`;
  await jszip();
  const z = new JSZip();
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Stock" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Stock!$A$1:$H$${l.length + 1}</definedName></definedNames></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file('xl/worksheets/sheet1.xml', hoja);
  z.file('xl/styles.xml', estilos);
  const blob = await z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const d = new Date(), f = String(d.getDate()).padStart(2, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Stock Maya ${f}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
  msg('Planilla bajada. Completá las columnas amarillas y subila con el botón de abajo.');
}

// ---------- leer la planilla completada ----------
const xml = t => new DOMParser().parseFromString(t, 'application/xml');
const textoDe = el => [...el.getElementsByTagName('t')].filter(t => t.parentNode.nodeName !== 'rPh').map(t => t.textContent).join('');
async function leerPlanilla(buf) {
  await jszip();
  const z = await JSZip.loadAsync(buf);
  const leer = async n => { const f = z.file(n); return f ? xml(await f.async('string')) : null; };
  const wb = await leer('xl/workbook.xml'), rels = await leer('xl/_rels/workbook.xml.rels');
  if (!wb || !rels) throw new Error('no es una planilla de Excel');
  const destino = {};
  for (const r of rels.getElementsByTagName('Relationship')) destino[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, '');
  const ss = await leer('xl/sharedStrings.xml');
  const SI = ss ? [...ss.getElementsByTagName('si')].map(textoDe) : [];
  const h = wb.getElementsByTagName('sheet')[0];
  const rid = h.getAttribute('r:id') || h.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  const doc = await leer('xl/' + destino[rid]);
  const filas = [];
  for (const row of doc.getElementsByTagName('row')) {
    const c = {};
    for (const cel of row.getElementsByTagName('c')) {
      const col = (cel.getAttribute('r') || '').replace(/[0-9]/g, ''), t = cel.getAttribute('t');
      const v = cel.getElementsByTagName('v')[0];
      if (t === 's') c[col] = v ? SI[+v.textContent] : '';
      else if (t === 'inlineStr') c[col] = textoDe(cel);
      else if (t === 'str') c[col] = v ? v.textContent : '';
      else if (v) c[col] = Number(v.textContent);
    }
    if (typeof c.A === 'string' && /^[pt]:/.test(c.A.trim())) filas.push(c);
  }
  return filas;
}
const numCelda = v => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(/\./g, '').replace(',', '.'));
  return isFinite(n) ? n : NaN;
};

async function revisar(buf) {
  const filas = await leerPlanilla(buf);
  if (!filas.length) throw new Error('no encontré productos. Usá la planilla que baja este botón (la columna A tiene el código).');
  const lista = await estado();
  const est = new Map(lista.map(x => [x.key, x]));
  const porDesc = new Map(lista.filter(x => x.tipo === 'p').map(x => [String(x.descripcion).trim().toLowerCase(), x]));
  const cambios = [], malos = [], noEsta = [];
  for (const c of filas) {
    const k = c.A.trim();   // si el Facturador volvió a cargar los productos cambian los números: se busca por la descripción
    const x = est.get(k) || (k.startsWith('p:') ? porDesc.get(String(c.C || '').trim().toLowerCase()) : null);
    if (!x) { noEsta.push(c.C || c.A); continue; }
    const cont = numCelda(c.F), entra = numCelda(c.G), mn = numCelda(c.H);
    if ([cont, entra, mn].some(v => Number.isNaN(v) || (v != null && v < 0))) { malos.push(x.descripcion); continue; }
    const r = { tipo: x.tipo, clave: x.clave }, d = { x };
    if (cont != null) { r.contado = cont; d.nuevo = cont; d.como = 'contado'; }
    else if (entra != null && entra !== 0) { r.entra = entra; d.nuevo = (x.actual || 0) + entra; d.como = '+' + n0(entra); }
    if ((mn ?? null) !== (x.minimo ?? null)) { r.minimo = mn == null ? '' : mn; d.minimo = mn; }
    if (r.contado != null || r.entra != null || 'minimo' in r) cambios.push({ r, d });
  }
  return { cambios, malos, noEsta };
}
function mostrarRevision(R) {
  const filas = R.cambios.map(({ d }) => `<tr><td>${esc(d.x.descripcion)}<br><span class="nota">${esc(d.x.marca)}</span></td><td>${d.x.actual == null ? '—' : n0(d.x.actual)}</td>` +
    `<td>${d.nuevo == null ? '=' : `<b>${n0(d.nuevo)}</b>${d.como === 'contado' ? '' : ` <span class="nota">(${d.como})</span>`}`}</td><td>${'minimo' in d ? (d.minimo == null ? 'sin' : n0(d.minimo)) : (d.x.minimo == null ? '' : n0(d.x.minimo))}</td></tr>`);
  let h = `<p><b>${R.cambios.length}</b> productos con cambios.</p>`;
  if (R.cambios.length) h += `<div class="lptab"><table><tr><th>Producto</th><th>Antes</th><th>Queda</th><th>Mín.</th></tr>${filas.join('')}</table></div>`;
  if (R.malos.length) h += `<p class="nota" style="color:#b3261e">No entendí el número de: ${R.malos.map(esc).join(', ')} (no se cambian)</p>`;
  if (R.noEsta.length) h += `<p class="nota">Ya no están en el sistema: ${R.noEsta.map(esc).join(', ')}</p>`;
  h += `<div class="dos" style="margin-top:12px"><button class="btn2" type="button" id="stCancelar">Cancelar</button>${R.cambios.length ? '<button class="btn" type="button" id="stAplicar">Guardar stock</button>' : ''}</div>`;
  $('#stRev').innerHTML = h; $('#stRev').hidden = false;
}

// ---------- faltantes ----------
async function faltantes() {
  msg('Buscando…');
  const l = await estado();
  const con = l.filter(x => x.base != null);
  const f = ordenar(con.filter(x => x.actual <= (x.minimo ?? 0)));
  let h = `<p>${con.length ? `Tenés stock cargado en <b>${con.length}</b> productos/colores.` : 'Todavía no cargaste stock: bajá la planilla, completá lo que contaste y subila.'}</p>`;
  if (con.length && !f.length) h += '<p>No falta nada. 👍</p>';
  if (f.length) {
    let marca = null, filas = '';
    for (const x of f) {
      if (x.marca !== marca) { marca = x.marca; filas += `<tr><th colspan="3" style="background:#fff">${esc(marca || 'Sin marca')}</th></tr>`; }
      const cajas = x.unidades > 1 ? ` <span class="nota">(${n0(Math.max(0, x.actual) / x.unidades)} cajas)</span>` : '';
      filas += `<tr><td>${esc(x.descripcion)}</td><td class="${x.actual <= 0 ? 'sube' : 'poco'}"><b>${x.actual <= 0 ? 'Sin stock' : n0(x.actual)}</b>${x.actual > 0 ? cajas : ''}</td><td>${x.minimo == null ? '' : n0(x.minimo)}</td></tr>`;
    }
    h += `<p><b>${f.length}</b> para reponer:</p><div class="lptab"><table><tr><th>Producto</th><th>Quedan</th><th>Mín.</th></tr>${filas}</table></div>`;
  }
  $('#stFalt').innerHTML = h; $('#stFalt').hidden = false; msg('');
}

$('#stBajar').addEventListener('click', () => bajarPlanilla().catch(e => msg('No pude armar la planilla: ' + (e.message || e))));
$('#stFaltantes').addEventListener('click', () => faltantes().catch(e => msg('No pude buscar: ' + (e.message || e))));
$('#stSubir').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  $('#stRev').hidden = true; PREV = null;
  try {
    msg('Leyendo ' + f.name + '…');
    const buf = await f.arrayBuffer();
    PREV = await revisar(buf);
    PREV.huella = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
    mostrarRevision(PREV); msg('');
  }
  catch (er) { msg('No pude leer el archivo: ' + (er.message || er)); }
});
$('#stRev').addEventListener('click', async e => {
  if (e.target.id === 'stCancelar') { $('#stRev').hidden = true; PREV = null; return msg(''); }
  if (e.target.id !== 'stAplicar' || !PREV) return;
  let repetida = false; try { repetida = localStorage.getItem('stUltima') === PREV.huella; } catch (e2) {}
  if (repetida && PREV.cambios.some(c => c.r.entra != null) &&
      !await preguntar('Ojo: planilla repetida', 'Esta misma planilla ya la subiste. Si la volvés a guardar, lo de la columna ENTRÓ se suma otra vez. ¿Seguro?', 'Sí, sumar otra vez')) return;
  if (!await preguntar('Guardar stock', `Se actualiza el stock de ${PREV.cambios.length} productos. Desde ahora las ventas lo van descontando solas.`, 'Guardar')) return;
  try {
    msg('Guardando…');
    const { data, error } = await sb.rpc('stock_aplicar', { p: PREV.cambios.map(c => c.r) });
    if (error) throw error;
    try { localStorage.setItem('stUltima', PREV.huella); } catch (e2) {}
    $('#stRev').hidden = true; PREV = null;
    msg(`Listo: stock guardado en ${data} productos. La web marca "Sin stock" lo que llegue a 0.`);
    if (!$('#stFalt').hidden) faltantes();
  } catch (er) { msg('No se pudo guardar: ' + (er.message || er) + '. No se guardó nada: podés volver a subir la misma planilla.'); }
});
})();
