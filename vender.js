// ===== Vender: la pantalla de venta del Facturador =====
window.V = (() => {
const { $, esc, norm, D, guardar, leer, CF, cant, leerNumero, abrir, preguntar, toast, buscar, cantidadTono, tonoExacto, codClave, numTexto } = M;
const { subCent, totalCent, nombreItem, presentacion, nombrePago } = IMP;
const cent = n => BigInt(Math.round(Number(n) * 100));
const num = c => Number(c) / 100;

// venta en pantalla (queda guardada en el equipo por si se cierra la app)
let v = leer('venta', null) || nueva();
function nueva() { return { cliente: CF, lista: 3, items: [], editando: null, presu: null }; }
const grabar = () => guardar('venta', v);

const cliente = n => D.clientes.find(c => norm(c.nombre) === norm(String(n || '').trim()));
const precioVenta = (p, l, porU) => num(l !== 3 && porU && p.u > 1 ? precioUnidad(p, l) : precioProd(p, l));

// ---------- pantalla ----------
function pintar() {
  const tipoTxt = v.presu ? `Presupuesto <b>${numTexto(v.presu.punto, v.presu.numero)}</b> → al cobrar pasa a venta` : v.editando ? `Editando venta <b>${numTexto(v.editando.punto, v.editando.numero)}</b>` : '';
  $('#vNum').innerHTML = tipoTxt || (M.punto ? 'Comprobante N° ' + numTexto(M.punto, M.proximo('venta')) : 'Elegí el punto de venta en Más');
  if (document.activeElement !== $('#vCliente')) $('#vCliente').value = v.cliente === CF ? '' : v.cliente;
  $('#vListas').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === v.lista));
  $('#vItems').innerHTML = v.items.length ? v.items.map((it, i) => {
    const neg = Number(it.precio) < 0;
    return `<div class="it${neg ? ' neg' : ''}" data-i="${i}"><div class="n">${esc(nombreItem(it) + presentacion(it))}${it.manual && !neg ? '<small>precio a mano</small>' : ''}</div><div class="st">${plata(subCent(it))}</div>
      <div class="ctl">${neg ? '' : `<button data-a="menos" aria-label="Uno menos">−</button><button class="q" data-a="cant">${cant(it.cantidad)}</button><button data-a="mas" aria-label="Uno más">+</button>`}
      <button class="pu" data-a="precio">${plata(cent(it.precio))}${neg ? '' : ' c/u'}</button><button class="x" data-a="quitar" aria-label="Quitar">✕</button></div></div>`;
  }).join('') : '<p class="vacio">Buscá o escaneá un producto para empezar.</p>';
  const tot = totalCent(v.items), ef = totalEfectivo(tot, v.lista);
  let pc = v.lista === 1 ? CFG.desc1 : v.lista === 2 ? CFG.desc2 : tot > BigInt(CFG.minimo3 * 100) ? CFG.desc3 : 0;
  if (ef >= tot) pc = 0;
  $('#vTot').innerHTML = `<div><small>${v.lista === 3 ? 'QR / débito / crédito' : 'Transferencia'}</small><span class="num">${plata(tot)}</span></div>
    <div class="ef" style="text-align:right"><small>Efectivo${pc ? ' (−' + pc + '%)' : v.lista === 3 && tot > 0n ? ' (desc. desde ' + plata(BigInt(CFG.minimo3 * 100)) + ')' : ''}</small><span class="num">${plata(ef)}</span></div>`;
  $('#vCobrar').textContent = v.editando ? 'GUARDAR CAMBIOS' : 'COBRAR';
  $('#vCancelar').textContent = v.editando ? 'Salir sin guardar' : v.presu ? 'Salir del presupuesto' : 'Cancelar venta';
}

// ---------- agregar productos ----------
async function cajaOUnidad(p) {
  if (v.lista === 3 || p.u <= 1) return false;
  const r = await abrir(`<h2>${esc(p.nom)}</h2><p class="meta">¿Caja o unidad?</p><div class="pagos">
    <button class="tr" data-r="caja">CAJA de ${p.u}<span>${plata(precioProd(p, v.lista))}</span></button>
    <button class="ef" data-r="unidad">UNIDAD<span>${plata(precioUnidad(p, v.lista))}</span></button></div><button class="btn2" data-r="">Cancelar</button>`);
  return r === 'caja' ? false : r === 'unidad' ? true : null;
}
async function agregar(p, n = 1) {
  const porU = await cajaOUnidad(p); if (porU === null) return;
  const pu = p.u > 1 && (v.lista === 3 || porU);
  const precio = precioVenta(p, v.lista, porU);
  const ex = v.items.find(x => x.descripcion === p.desc && Number(x.precio) === precio && !!x.por_unidad === pu);
  if (ex) ex.cantidad = Number(ex.cantidad) + n;
  else v.items.push({ descripcion: p.desc, codigo: p.cod || '', cantidad: n, precio, manual: false, por_unidad: pu, tono: p.esTono ? p.cod : '' });
  limpiarBusqueda(); grabar(); pintar();
  const el = $('#vItems').lastElementChild; if (el && !ex) el.scrollIntoView({ block: 'nearest' });
}
function manual(nombre, precio, n) {
  nombre = String(nombre || '').trim() || 'Producto';
  const ex = v.items.find(x => x.manual && x.descripcion === nombre && Number(x.precio) === precio);
  if (ex) ex.cantidad = Number(ex.cantidad) + n; else v.items.push({ descripcion: nombre, codigo: '', cantidad: n, precio, manual: true, por_unidad: false, tono: '' });
  grabar(); pintar();
}

// ---------- buscador ----------
let res = [], sel = 0;
function mostrarRes() {
  const t = $('#vBuscar').value.trim();
  if (t.length < 2) { $('#vRes').classList.remove('on'); res = []; return; }
  res = buscar(t).slice(0, 80); sel = 0;
  $('#vRes').innerHTML = res.map((p, i) => {
    const caja = v.lista !== 3 && p.u > 1;
    return `<button data-i="${i}" class="${i === sel ? 'sel' : ''}"><span class="d"><b>${esc(p.nom)}</b><small>${p.esTono ? 'Tono ' + esc(p.cod) : esc(p.cod || '')}${p.u > 1 ? (caja ? ' · caja x' + p.u + ' (unidad ' + plata(precioUnidad(p, v.lista)) + ')' : ' · c/u (caja x' + p.u + ')') : ''}</small></span><span class="p">${plata(precioProd(p, v.lista))}</span></button>`;
  }).join('') || '<p class="vacio">No encontré ese producto. Podés cargarlo con “+ Producto a mano”.</p>';
  $('#vRes').classList.add('on');
}
function limpiarBusqueda() { $('#vBuscar').value = ''; $('#vRes').classList.remove('on'); res = []; }
async function enter() {
  const t = $('#vBuscar').value.trim(); if (!t) return;
  const ct = cantidadTono(t);
  if (ct && ct.n > 0) { const tx = tonoExacto(ct.cod); if (tx) return agregar(tx, ct.n); if (res[sel]) return agregar(res[sel], ct.n); }
  const porCod = D.porCod.get(codClave(t));
  if (porCod && porCod.length === 1) return agregar(porCod[0], 1);   // lector de código de barras o tono exacto
  if (res[sel]) return agregar(res[sel], ct && ct.n ? ct.n : 1);
  toast('No encontré ese producto.');
}
$('#vBuscar').addEventListener('input', mostrarRes);
$('#vBuscar').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!res.length) return; sel = Math.max(0, Math.min(res.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); [...$('#vRes').children].forEach((b, i) => b.classList.toggle('sel', i === sel)); $('#vRes').children[sel]?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); enter(); }
  else if (e.key === 'Escape') limpiarBusqueda();
});
$('#vRes').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) { const ct = cantidadTono($('#vBuscar').value); agregar(res[+b.dataset.i], ct && ct.n ? ct.n : 1); } });
document.addEventListener('click', e => { if (!e.target.closest('.vcab')) $('#vRes').classList.remove('on'); });
$('#vScan').addEventListener('click', () => M.escanear(cod => { const r = D.porCod.get(codClave(cod)); if (r && r.length === 1) agregar(r[0], 1); else { $('#vBuscar').value = cod; mostrarRes(); if (!r) toast('No hay ningún producto con el código ' + cod); } }));

// ---------- renglones ----------
async function pedirNumero(titulo, inicial, ayuda = '') {
  const r = await abrir(`<h2>${esc(titulo)}</h2>${ayuda ? `<p class="meta">${esc(ayuda)}</p>` : ''}<input class="inp" id="nIn" inputmode="decimal" value="${esc(inicial)}" style="font-size:22px;height:56px">
    <div class="dos"><button class="btn2" data-r="">Cancelar</button><button class="btn" data-r="ok">Aceptar</button></div>`,
    d => { const i = d.querySelector('#nIn'); i.focus(); i.select(); i.onkeydown = e => { if (e.key === 'Enter') d.querySelector('[data-r=ok]').click(); }; });
  return r === 'ok' ? leerNumero($('#nIn').value) : null;
}
$('#vItems').addEventListener('click', async e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const i = +b.closest('.it').dataset.i, it = v.items[i];
  if (b.dataset.a === 'mas') it.cantidad = Number(it.cantidad) + 1;
  else if (b.dataset.a === 'menos') { if (Number(it.cantidad) > 1) it.cantidad = Number(it.cantidad) - 1; else v.items.splice(i, 1); }
  else if (b.dataset.a === 'quitar') v.items.splice(i, 1);
  else if (b.dataset.a === 'cant') { const n = await pedirNumero('Cantidad', cant(it.cantidad), nombreItem(it)); if (n === null) return; if (n <= 0) v.items.splice(i, 1); else it.cantidad = n; }
  else if (b.dataset.a === 'precio') {
    const n = await pedirNumero('Precio unitario', cant(it.precio), nombreItem(it) + ' — si lo cambiás queda como "precio a mano" y no se recalcula al cambiar la lista.'); if (n === null) return;
    it.precio = Math.round(n * 100) / 100;
    const p = D.porNombre.get(it.descripcion);
    it.manual = !p || it.precio !== precioVenta(p, v.lista, it.por_unidad);
  }
  grabar(); pintar();
});

// ---------- cliente y lista ----------
async function cambiarLista(l) {
  if (l === v.lista) return;
  if (v.lista === 3 && l !== 3) {
    const sueltos = v.items.filter(x => x.por_unidad);
    if (sueltos.length && !await preguntar('Caja o unidad', `Pasás a lista ${l} y estos productos estaban por unidad:\n${sueltos.slice(0, 8).map(x => '- ' + cant(x.cantidad) + ' x ' + nombreItem(x)).join('\n')}${sueltos.length > 8 ? '\n… y ' + (sueltos.length - 8) + ' más' : ''}\n\n¿Los dejo POR UNIDAD?`, 'Sí, por unidad', 'No, caja completa'))
      sueltos.forEach(x => x.por_unidad = false);
  }
  v.lista = l;
  for (const it of v.items) {           // recalcula los precios que no se pusieron a mano
    const p = D.porNombre.get(it.descripcion); if (!p) continue;
    it.por_unidad = p.u > 1 && (l === 3 || it.por_unidad);
    if (!it.manual) it.precio = precioVenta(p, l, it.por_unidad);
  }
  grabar(); pintar();
}
$('#vListas').addEventListener('click', e => { const b = e.target.closest('button'); if (b) cambiarLista(+b.dataset.l); });
$('#vCliente').addEventListener('change', () => {
  const n = $('#vCliente').value.trim(), cl = cliente(n);
  v.cliente = cl ? cl.nombre : n || CF;
  if (cl) cambiarLista(cl.lista); else if (!n || norm(n) === norm(CF)) cambiarLista(3);
  grabar(); pintar();
});

// ---------- producto a mano y bonificación ----------
$('#vManual').addEventListener('click', async () => {
  const r = await abrir(`<h2>Producto a mano</h2><p class="meta">Para algo que no está en la lista.</p>
    <label>Descripción<input class="inp" id="mNom"></label><div class="dos"><label>Precio unitario<input class="inp" id="mPre" inputmode="decimal"></label><label>Cantidad<input class="inp" id="mCan" inputmode="decimal" value="1"></label></div>
    <div class="dos"><button class="btn2" data-r="">Cancelar</button><button class="btn" data-r="ok">Agregar</button></div>`, d => d.querySelector('#mNom').focus());
  if (r !== 'ok') return;
  const pr = leerNumero($('#mPre').value), n = leerNumero($('#mCan').value) || 1;
  if (pr === null) return toast('Falta el precio.');
  manual($('#mNom').value, Math.round(pr * 100) / 100, n);
});
$('#vBonif').addEventListener('click', async () => {
  const r = await abrir(`<h2>Bonificación</h2><p class="meta">Resta del total (por ejemplo, tintura sin el oxidante).</p>
    <label>Motivo<input class="inp" id="bMot"></label><label>Monto a descontar<input class="inp" id="bMon" inputmode="decimal"></label>
    <div class="dos"><button class="btn2" data-r="">Cancelar</button><button class="btn" data-r="ok">Agregar</button></div>`, d => d.querySelector('#bMon').focus());
  if (r !== 'ok') return;
  const m = leerNumero($('#bMon').value); if (!(m > 0)) return toast('Poné el monto.');
  if (cent(m) > totalCent(v.items)) return toast('La bonificación no puede ser mayor que el total de la venta.');
  const mot = $('#bMot').value.trim();
  manual('Bonificación' + (mot ? ' - ' + mot : ''), -Math.round(m * 100) / 100, 1);
});

// ---------- cancelar ----------
$('#vCancelar').addEventListener('click', async () => {
  if (v.editando) { if (await preguntar('Salir sin guardar', `La venta ${numTexto(v.editando.punto, v.editando.numero)} queda como estaba.`, 'Salir')) { v = nueva(); grabar(); pintar(); } return; }
  if (v.presu) { if (await preguntar('Salir del presupuesto', 'El presupuesto no se borra: queda guardado como estaba en Ventas → Presupuestos.', 'Salir')) { v = nueva(); grabar(); pintar(); } return; }
  if (!v.items.length || await preguntar('Cancelar venta', '¿Borrar la venta en curso?', 'Borrar')) { v = nueva(); grabar(); pintar(); }
});

// ---------- cliente nuevo ----------
async function revisarCliente() {
  const n = v.cliente.trim();
  if (!n || norm(n) === norm(CF) || cliente(n)) return true;
  const r = await abrir(`<h2>Cliente nuevo</h2><p class="meta">“${esc(n)}” no está en Clientes. ¿Lo agrego con lista ${v.lista}?</p>
    <label>Teléfono (opcional)<input class="inp" id="cTel" inputmode="tel"></label><label>Dirección (opcional)<input class="inp" id="cDir"></label>
    <div class="dos"><button class="btn2" data-r="no">No, solo esta vez</button><button class="btn" data-r="ok">Agregar cliente</button></div><button class="btn2" data-r="">Cancelar</button>`);
  if (!r) return false;
  if (r === 'ok') {
    const cli = { id: crypto.randomUUID(), nombre: n, telefono: $('#cTel').value.trim(), lista: v.lista, direccion: $('#cDir').value.trim(), notas: '' };
    D.clientes.push({ id: cli.id, nombre: n, tel: cli.telefono, lista: cli.lista, dir: cli.direccion, notas: '' });
    $('#dlClientes').insertAdjacentHTML('beforeend', `<option value="${esc(n)}">`);
    M.encolar({ op: 'cliente', cli });
  }
  return true;
}

// ---------- cobrar ----------
async function preguntarPago(tot, ef, lista, permitirACobrar, conImpresion, nombre) {
  const mayor = lista !== 3;
  let pc = lista === 1 ? CFG.desc1 : lista === 2 ? CFG.desc2 : tot > BigInt(CFG.minimo3 * 100) ? CFG.desc3 : 0;
  const tope = pc > 0 && ef >= tot; if (tope) pc = 0;
  const imp = leer('imprimir', 'ticket');
  const r = await abrir(`<h2>¿Cómo paga?</h2><p class="meta">${esc(nombre || CF)} · lista ${lista}</p>
    <div class="pagos"><button class="ef" data-r="Efectivo">EFECTIVO<span>${plata(ef)}</span></button>
    ${mayor ? `<button class="tr" data-r="Transferencia">TRANSFERENCIA<span>${plata(tot)}</span></button>${permitirACobrar ? '<button class="ac" data-r="A cobrar">A COBRAR — todavía no sé cómo paga</button>' : ''}`
      : `<button class="tr" data-r="QR">QR<span>${plata(tot)}</span></button><button data-r="Debito">DÉBITO<span>${plata(tot)}</span></button><button data-r="Credito">CRÉDITO<span>${plata(tot)}</span></button>`}</div>
    <p class="nota">${pc ? `Efectivo con ${pc}% de descuento (lista ${lista}).` : tope ? 'Efectivo igual a transferencia: con el redondeo el descuento no llega a aplicarse.' : 'Sin descuento por efectivo' + (lista === 3 ? ` (lista 3: desde ${plata(BigInt(CFG.minimo3 * 100))}).` : '.')}</p>
    ${conImpresion ? `<div><p class="nota" style="margin:0 0 6px">Imprimir</p><div class="seg" id="pImp"><button type="button" data-i="ticket">Ticket</button><button type="button" data-i="a4">A4 / PDF</button><button type="button" data-i="nada">No imprimir</button></div></div>` : ''}
    <button class="btn2" data-r="">Cancelar</button>`, d => {
      const seg = d.querySelector('#pImp'); if (!seg) return;
      const marcar = x => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.i === x));
      marcar(imp); seg.onclick = e => { const b = e.target.closest('button'); if (b) { guardar('imprimir', b.dataset.i); marcar(b.dataset.i); } };
    });
  return r;
}
function armarComp(tipo, base) {
  const tot = totalCent(v.items), cl = cliente(v.cliente);
  return {
    id: base ? base.id : crypto.randomUUID(), tipo, punto: base ? base.punto : M.punto, numero: base ? base.numero : M.proximo(tipo),
    fecha: base ? base.fecha : new Date().toISOString(), cliente: v.cliente || CF, cliente_id: cl ? cl.id : null, lista: v.lista,
    pago: '', cobrado_el: base ? base.cobrado_el : null, total: num(tot), efectivo: num(totalEfectivo(tot, v.lista)), anulado: false,
    imprimir_en: null, impreso: false, datos: { ...(base ? base.datos : {}), origen: (base && base.datos && base.datos.origen) || 'app', tipo_venta: v.lista === 3 ? 'Menor' : 'Mayor' },
    actualizado: new Date().toISOString(),
    items: v.items.map(it => ({ descripcion: it.descripcion, codigo: it.codigo || '', cantidad: Number(it.cantidad), precio: Number(it.precio), manual: !!it.manual, por_unidad: !!it.por_unidad, tono: it.tono || '' }))
  };
}
function guardarLocal(c) {      // copia en el equipo para verla en Ventas aunque no haya internet
  const l = leer('locales', []).filter(x => x.id !== c.id); l.unshift(c); guardar('locales', l.slice(0, 300));
}
async function cobrar() {
  if (!M.punto) return toast('Primero elegí el punto de venta de este equipo en Más.');
  if (!v.items.length) return toast('La venta no tiene productos.');
  const tot = totalCent(v.items); if (tot <= 0n) return toast('El total tiene que ser mayor a $ 0. Revisá la bonificación.');
  const ef = totalEfectivo(tot, v.lista);
  const pago = await preguntarPago(tot, ef, v.lista, true, true, v.cliente); if (!pago) return;
  if (!await revisarCliente()) return;
  const ed = v.editando;
  const c = armarComp('venta', ed);
  c.pago = pago;
  if (ed) c.cobrado_el = pago === 'A cobrar' ? null : ed.pago === 'A cobrar' ? new Date().toISOString() : ed.cobrado_el;
  if (!ed) M.usarNumero('venta', c.numero);
  M.encolar({ op: 'guardar', comp: c }); guardarLocal(c);
  if (v.presu) { M.encolar({ op: 'cambiar', id: v.presu.id, campos: { anulado: true, datos: { ...(v.presu.datos || {}), cerrado_por: c.id } } }); }
  const imp = leer('imprimir', 'ticket'), cl = cliente(c.cliente);
  if (imp === 'ticket') IMP.imprimir(IMP.ticket(c, cl), IMP.nombreArchivo(c));
  else if (imp === 'a4') IMP.imprimir(IMP.a4(c, cl, 'comprobante'), IMP.nombreArchivo(c));
  if (ed) {
    const antes = ed.pago === 'Efectivo' && Number(ed.efectivo) > 0 ? cent(ed.efectivo) : cent(ed.total);
    const ahora = pago === 'Efectivo' ? ef : tot, dif = ahora - antes;
    toast(`Venta ${numTexto(c.punto, c.numero)} corregida.${ed.pago !== 'A cobrar' && pago !== 'A cobrar' && dif ? (dif > 0n ? ' Falta cobrarle ' : ' Hay que devolverle ') + plata(dif < 0n ? -dif : dif) + '.' : ''} Rompé el ticket anterior.`, 6000);
  } else toast(`Venta ${numTexto(c.punto, c.numero)} guardada: ${plata(pago === 'Efectivo' ? ef : tot)} (${nombrePago(pago)}).`, 3500);
  v = nueva(); grabar(); pintar();
}
$('#vCobrar').addEventListener('click', cobrar);

// ---------- presupuesto ----------
$('#vPresu').addEventListener('click', async () => {
  if (!M.punto) return toast('Primero elegí el punto de venta de este equipo en Más.');
  if (v.editando) return toast('Estás editando una venta: guardala o salí sin guardar.');
  if (!v.items.length) return toast('El pedido no tiene productos.');
  if (!await revisarCliente()) return;
  const base = v.presu && v.presu.punto === M.punto ? v.presu : null;
  if (v.presu && !base) M.encolar({ op: 'cambiar', id: v.presu.id, campos: { anulado: true } });   // era de otro equipo: se guarda nuevo acá
  const c = armarComp('presupuesto', base);
  if (!base) M.usarNumero('presupuesto', c.numero);
  M.encolar({ op: 'guardar', comp: c }); guardarLocal(c);
  v.presu = c; grabar(); pintar();
  await opcionesPresupuesto(c);
});
async function opcionesPresupuesto(c) {
  const cl = cliente(c.cliente), tel = IMP.telWhatsApp(cl && cl.tel);
  const r = await abrir(`<h2>Presupuesto ${numTexto(c.punto, c.numero)} guardado</h2><p class="meta">${c.items.length} productos · ${plata(cent(c.total))}. Queda abierto en Vender para que lo corrijas; cuando el cliente confirme, tocá COBRAR y pasa a venta.</p>
    <div class="pagos"><button data-r="a4">PDF / A4 para el cliente</button><button data-r="ticket">Ticket para armar el pedido</button>
    ${tel ? '<button class="ac" data-r="wa">Mandar mensaje por WhatsApp</button>' : ''}</div>
    <div class="dos"><button class="btn2" data-r="nuevo">Nueva venta</button><button class="btn" data-r="">Seguir con el presupuesto</button></div>`);
  if (r === 'a4') IMP.imprimir(IMP.a4(c, cl, 'presupuesto'), IMP.nombreArchivo(c, 'presupuesto'));
  if (r === 'ticket') IMP.imprimir(IMP.ticket(c, cl), IMP.nombreArchivo(c, 'presupuesto'));
  if (r === 'wa') open('https://wa.me/' + tel + '?text=' + encodeURIComponent(IMP.mensajeWhatsApp(c, 'presupuesto')), '_blank');
  if (r === 'nuevo') { v = nueva(); grabar(); pintar(); }
}

// ---------- abrir una venta o presupuesto guardado (desde Ventas) ----------
function cargar(c, modo) {
  const items = (modo === 'presupuesto' ? IMP.itemsParaImprimir({ ...c, tipo: 'presupuesto' }) : c.items).map(it => {
    const p = D.porNombre.get(it.descripcion);
    let manual = !!it.manual;
    if (manual && p && Number(it.precio) === precioVenta(p, c.lista, it.por_unidad)) manual = false;
    return { descripcion: it.descripcion, codigo: it.codigo || '', cantidad: Number(it.cantidad), precio: Number(it.precio), manual, por_unidad: !!it.por_unidad, tono: it.tono || '' };
  });
  v = { cliente: c.cliente || CF, lista: c.lista, items, editando: modo === 'editar' ? c : null, presu: modo === 'presupuesto' ? c : null };
  grabar(); M.ir('vender'); pintar();
}

document.addEventListener('datos', pintar);
document.addEventListener('numeros', pintar);
document.addEventListener('pantalla', e => { if (e.detail === 'vender') pintar(); });
pintar();
return { cargar, preguntarPago, cliente, guardarLocal, get venta() { return v; } };
})();
