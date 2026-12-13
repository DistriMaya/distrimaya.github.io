// ===== Ticket 80 mm y comprobante A4 (mismo diseño que el Facturador) =====
window.IMP = (() => {
const { $, esc, norm, D, conMarca, cant, numTexto, CF } = M;

// subtotal de un renglón: cantidad x precio, redondeado a 2 decimales (lejos del cero)
function subCent(it) {
  const [n1, e1] = dec(it.cantidad), [n2, e2] = dec(it.precio);
  return divR(n1 * n2 * 100n, e1 * e2);
}
const totalCent = items => items.reduce((a, it) => a + subCent(it), 0n);
const fmt = c => plata(c).replace('$ ', '');

function marcaDe(desc) { const p = D.porNombre.get(desc); return p ? p.marca : (/^Tintura en Crema/i.test(desc) ? 'Fidelite' : ''); }
function nombreItem(it) { const m = marcaDe(it.descripcion); return m ? conMarca(it.descripcion, m) : it.descripcion; }
function presentacion(it) {
  if (it.por_unidad) return '  (x unidad)';
  const p = D.porNombre.get(it.descripcion);
  return p && p.u > 1 ? '  (x caja)' : '';
}

// orden de las tinturas en la estantería (igual que el Facturador)
function claveBase(n) { n = norm(n); return n.includes('fantasia') ? '1' : n.includes('ammonia') ? '2' : '0'; }
function claveTono(nombre) {
  const n = norm(nombre);
  const m = n.match(/(?<!\d)(\d+)(?:[./](\d+)([a-z])?)?/);
  if (!m) { const g = n.includes('extra claro') ? '1' : n.includes('claro') ? '2' : n.includes('oscuro') ? '3' : '4'; return '5' + g + n; }
  if (n.includes('fantasia')) return n.slice(m.index + m[0].length).trim();
  const entero = parseInt(m[1]), grupo = entero === 0 ? '2' : '1', dc = m[2] || '';
  let tipo = String(dc.length); if (m[3] === 'f') tipo = '8'; else if (m[3]) tipo = '9';
  return grupo + String(entero).padStart(5, '0') + '.' + tipo + dc + ' ' + n;
}
// presupuesto: tinturas por tipo y número, después el resto por marca, y al final lo escrito a mano
function ordenarParaJuntar(items) {
  const bases = new Set(D.baseDeTono.values());
  return items.map((it, i) => {
    let k; const m = marcaDe(it.descripcion);
    if (Number(it.precio) < 0) k = '9';
    else if (D.baseDeTono.has(it.descripcion)) k = '0' + claveBase(D.baseDeTono.get(it.descripcion)) + '|' + claveTono(it.descripcion);
    else if (bases.has(it.descripcion)) k = '0' + claveBase(it.descripcion) + '|~';
    else if (D.porNombre.has(it.descripcion)) k = (!m || /^accesorios$/i.test(m)) ? '3' + norm(it.descripcion) : '2' + norm(m) + '|' + norm(conMarca(it.descripcion, m));
    else k = '4' + norm(it.descripcion);
    return [k + '|' + String(i).padStart(5, '0'), it];
  }).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1]);
}
// venta: las tinturas del mismo tipo y precio van juntas (al entregar solo cuenta el total)
function itemsParaImprimir(c) {
  if (c.tipo === 'presupuesto') return ordenarParaJuntar(c.items);
  const r = [];
  for (const it of c.items) {
    const nombre = D.baseDeTono.get(it.descripcion) || it.descripcion;
    const junto = D.baseDeTono.has(it.descripcion) || [...D.baseDeTono.values()].includes(nombre)
      ? r.find(x => x.descripcion === nombre && Number(x.precio) === Number(it.precio) && !!x.por_unidad === !!it.por_unidad) : null;
    if (junto) junto.cantidad = Number(junto.cantidad) + Number(it.cantidad);
    else r.push({ ...it, descripcion: nombre });
  }
  return r;
}
function efectivoCent(c) {
  if (c.efectivo != null && Number(c.efectivo) > 0) return cent(c.efectivo);
  return totalEfectivo(totalCent(c.items), c.lista);
}
const cent = n => BigInt(Math.round(Number(n) * 100));
const fecha = f => new Date(f).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
function datosNegocio() {
  const d = CFG.datos, l = [];
  if (d.direccion) l.push(esc(d.direccion));
  const c = []; if (d.telefono) c.push('Tel: ' + esc(d.telefono)); if (d.cuit) c.push('CUIT: ' + esc(d.cuit));
  if (c.length) l.push(c.join('&nbsp;&nbsp; ')); if (d.email) l.push(esc(d.email));
  return l.join('<br>');
}
const nombrePago = p => ({ Debito: 'Débito', Credito: 'Crédito' }[p] || p);

function ticket(c, cli) {
  const pres = c.tipo === 'presupuesto';
  const filas = [['Cliente:', c.cliente || CF]];
  if (cli && cli.dir) filas.push(['Dirección:', cli.dir]);
  if (cli && cli.tel) filas.push(['Teléfono:', cli.tel]);
  filas.push(['Fecha:', fecha(c.fecha)]);
  const items = itemsParaImprimir(c).map(it => `<div class="ti"><div class="c">${pres ? '<i class="box"></i>' : ''}<b>${cant(it.cantidad)}</b></div><div class="d">${esc(nombreItem(it) + presentacion(it))}</div>
    <div class="pu">${fmt(cent(it.precio))}</div><div class="pt">${fmt(subCent(it))}</div></div>`).join('');
  return `<style>@page{size:80mm auto;margin:0}#impresion{width:72mm;padding:1.5mm 3mm 6mm 1.5mm;font:9pt/1.25 Arial,sans-serif;color:#000}
  #impresion .lg{display:block;width:64mm;margin:0 auto 2mm;image-rendering:pixelated}.ce{text-align:center}.de{text-align:right}.ch{font-size:7.5pt}
  .cf{display:grid;grid-template-columns:17mm 1fr}.ln{border-top:.3mm solid #000;margin:1mm 0 1.2mm}
  .ti{display:grid;grid-template-columns:9mm 1fr auto;margin-bottom:1.2mm}.ti .c{grid-row:1/3;display:flex;gap:1mm;align-items:flex-start}.ti .pu{grid-column:2}.ti .pt{grid-column:3;grid-row:2;text-align:right}
  .box{display:inline-block;width:2.6mm;height:2.6mm;border:.3mm solid #000;margin-top:.5mm}
  .tt{font-weight:700;font-size:11pt;text-align:center}.tg{font-weight:700;font-size:15pt;text-align:center;margin-bottom:1.5mm}
  .qr{display:block;width:36mm;height:36mm;margin:3mm auto;image-rendering:pixelated}</style>
  <img class="lg" src="img/logo_ticket.png" alt="">
  <div class="ce ch">${datosNegocio()}</div>
  <div class="de ${pres ? '' : 'ch'}" style="margin-top:1mm">${pres ? '<b>PRESUPUESTO N° ' : 'Comprobante N° '}${numTexto(c.punto, c.numero)}${pres ? '</b>' : ''}</div>
  ${filas.map(f => `<div class="cf"><span>${f[0]}</span><span>${esc(f[1])}</span></div>`).join('')}
  <div class="ln"></div>
  <div class="ti ch"><div class="c">Cant.</div><div class="d">Descripción</div><div class="pu">P. Unitario</div><div class="pt">P. Total</div></div>
  <div class="ln"></div>${items}<div class="ln"></div>
  <div class="tt" style="margin-top:1mm">TOTAL</div><div class="tg">$ ${fmt(totalCent(c.items))}</div>
  <div class="tt">TOTAL EFECTIVO</div><div class="tg">$ ${fmt(efectivoCent(c))}</div>
  ${!pres && c.pago ? `<div class="ce">Forma de pago: ${esc(nombrePago(c.pago))}</div>` : ''}
  <div style="height:2mm"></div>${CFG.datos.pie ? `<div class="ce"><b>${esc(CFG.datos.pie)}</b></div>` : ''}
  <div class="ce ch">Comprobante interno - no válido como factura</div>
  ${pres ? '' : `<div class="ln"></div><div class="tt">¿Nos dejás tu opinión?</div><div class="ce">Escaneá el código con tu celular y dejanos una reseña en Google.</div>
  <img class="qr" src="img/qr_resena.png" alt=""><div class="ce"><b>¡Gracias! Nos ayuda mucho.</b></div>`}`;
}

function a4(c, cli, modo) {
  const pres = modo === 'presupuesto' || c.tipo === 'presupuesto';
  const items = itemsParaImprimir(c).map(it => `<tr><td class="c">${cant(it.cantidad)}</td><td>${esc(nombreItem(it) + presentacion(it))}</td><td class="c">${fmt(cent(it.precio))}</td><td class="c">${fmt(subCent(it))}</td></tr>`).join('');
  return `<style>@page{size:A4;margin:22mm 28mm 20mm}#impresion{font:10pt/1.3 Calibri,Carlito,Arial,sans-serif;color:#000}
  .lg{display:block;width:93mm;margin:0 auto 6mm}.de{text-align:right}.cf{display:grid;grid-template-columns:21mm 1fr;line-height:4.4mm}
  table{width:100%;border-collapse:collapse;margin-top:1mm;border-top:.35mm solid #000}th{font-weight:400;padding:1mm 0}td{padding:.6mm 1mm;vertical-align:top}
  .c{text-align:center;white-space:nowrap}tr{break-inside:avoid}
  .tot{margin:18mm 0 0 auto;width:80mm;text-align:center;break-inside:avoid}.tot b{display:block;font-size:13pt}.tot span{display:block;font-size:17pt;font-weight:700;margin-bottom:5mm}
  .pie{margin-top:8mm;text-align:center;font-size:8pt;font-style:italic}</style>
  <img class="lg" src="img/logo.jpg" alt="">
  <div class="de">${pres ? '<b>PRESUPUESTO N° ' + numTexto(c.punto, c.numero) + '</b>' : 'Comprobante N° ' + numTexto(c.punto, c.numero)}</div>
  <div class="cf"><span>Cliente:</span><span>${esc(c.cliente || CF)}</span><span>Direccion:</span><span>${esc(cli?.dir || '')}</span><span>Telefono:</span><span>${esc(cli?.tel || '')}</span><span>Fecha:</span><span>${fecha(c.fecha)}</span></div>
  <table><thead><tr><th style="width:20mm">cantidad</th><th>Descripcion</th><th style="width:30mm">P. Unitario</th><th style="width:26mm">P. Total</th></tr></thead><tbody>${items}</tbody></table>
  <div class="tot"><b>TOTAL</b><span>$ ${fmt(totalCent(c.items))}</span><b>TOTAL EFECTIVO</b><span>$ ${fmt(efectivoCent(c))}</span></div>
  <div class="pie">${esc(CFG.datos.direccion || '')}${CFG.datos.telefono ? ' · Tel: ' + esc(CFG.datos.telefono) : ''} · Comprobante interno - no válido como factura</div>`;
}

// imprime con la impresora elegida en el navegador (en la Hasar, la comandera)
function imprimir(html, titulo) {
  const z = $('#impresion'); z.innerHTML = html;
  const viejo = document.title; if (titulo) document.title = titulo;
  const imgs = [...z.querySelectorAll('img')].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })).filter(Boolean);
  Promise.all(imgs).then(() => { setTimeout(() => { print(); document.title = viejo; }, 50); });
}
const nombreArchivo = (c, modo) => `${modo === 'presupuesto' || c.tipo === 'presupuesto' ? 'Presupuesto' : 'Comprobante'} ${numTexto(c.punto, c.numero)} - ${(c.cliente || CF).replace(/[^\p{L}\p{N} .-]/gu, '')}`;

function telWhatsApp(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length >= 12 && d.startsWith('549')) d = d.slice(3); else if (d.length >= 12 && d.startsWith('54')) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 12 && d.startsWith('1115')) d = '11' + d.slice(4);
  if (d.length === 10 && d.startsWith('15')) d = '11' + d.slice(2);
  if (d.length === 8) d = '11' + d;
  return d.length === 10 ? '549' + d : '';
}
function mensajeWhatsApp(c, tipo) {
  let n = (c.cliente || '').trim(); if (n.includes(' ')) n = n.slice(0, n.indexOf(' ')); if (!n || norm(c.cliente) === norm(CF)) n = '';
  let t = 'Hola' + (n ? ' ' + n : '') + ', ' + (tipo === 'presupuesto' ? 'te paso el presupuesto de tu pedido.' : tipo === 'comprobante' ? 'te paso el comprobante de tu compra.' : 'tu pedido está listo.');
  if (c.tipo === 'presupuesto' || c.pago === 'A cobrar') {
    const tot = totalCent(c.items), ef = efectivoCent(c);
    t += '\n\n' + (c.lista === 3 ? 'Total: ' : 'Transferencia: ') + plata(tot);
    if (ef < tot) t += '\nEfectivo: ' + plata(ef);
  }
  if (tipo === 'presupuesto') t += '\n\nRevisalo y avisame si querés agregar o sacar algo.';
  return t + '\n\n¡Gracias!\nDistribuidora Maya';
}

return { ticket, a4, imprimir, nombreArchivo, subCent, totalCent, efectivoCent, nombreItem, presentacion, nombrePago, telWhatsApp, mensajeWhatsApp, itemsParaImprimir };
})();
