// ===== Ventas: lo vendido por día, presupuestos abiertos, reimprimir, cobrar, editar, anular =====
(() => {
const { $, esc, norm, sb, leer, guardar, CF, cant, abrir, preguntar, toast, numTexto } = M;
const cent = n => BigInt(Math.round(Number(n) * 100));
let tipo = 'venta', dia = hoy(), filtro = '', lista = [];

function diaLocal(f) { const d = new Date(f); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function hoy() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const cobrado = c => c.pago === 'Efectivo' && Number(c.efectivo) > 0 ? cent(c.efectivo) : cent(c.total);
const hora = f => new Date(f).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const fechaCorta = f => new Date(f).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });

async function cargar() {
  $('#vtLista').innerHTML = '<p class="vacio">Cargando…</p>';
  let srv = [], error = false;
  try {
    let q = sb.from('comprobantes').select('*').eq('tipo', tipo).order('fecha', { ascending: false }).limit(500);
    if (tipo === 'venta') { const [y, m, d] = dia.split('-').map(Number); q = q.gte('fecha', new Date(y, m - 1, d).toISOString()).lt('fecha', new Date(y, m - 1, d + 1).toISOString()); }
    else q = q.eq('anulado', false);
    const r = await q; if (r.error) throw r.error; srv = r.data;
    // ventas "a cobrar" que se cobraron este día (cuentan en la caja del día de cobro)
    if (tipo === 'venta') {
      const [y, m, d] = dia.split('-').map(Number);
      const r2 = await sb.from('comprobantes').select('*').eq('tipo', 'venta').gte('cobrado_el', new Date(y, m - 1, d).toISOString()).lt('cobrado_el', new Date(y, m - 1, d + 1).toISOString());
      if (!r2.error) r2.data.forEach(x => { if (!srv.some(s => s.id === x.id)) { x._cobradaHoy = true; srv.push(x); } });
    }
  } catch (e) { error = true; }
  // lo de este equipo que todavía no subió
  const pend = new Set(leer('cola', []).filter(o => o.op === 'guardar').map(o => o.comp.id));
  const locales = leer('locales', []).filter(c => c.tipo === tipo && (pend.has(c.id) || error) && (tipo === 'presupuesto' ? !c.anulado : diaLocal(c.fecha) === dia));
  const porId = new Map(srv.map(c => [c.id, c]));
  locales.forEach(c => porId.set(c.id, { ...c, _pend: pend.has(c.id) }));
  // cambios pendientes (cobrar / anular) aplicados encima
  leer('cola', []).filter(o => o.op === 'cambiar').forEach(o => { const c = porId.get(o.id); if (c) Object.assign(c, o.campos, { _pend: true }); });
  lista = [...porId.values()].filter(c => tipo === 'venta' || !c.anulado).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  pintar(error);
}

function pintar(error) {
  const f = norm(filtro);
  const ver = lista.filter(c => !f || norm(c.cliente).includes(f) || numTexto(c.punto, c.numero).includes(filtro) || String(c.numero) === filtro);
  if (tipo === 'venta') {
    const vig = lista.filter(c => !c.anulado);
    const delDia = vig.filter(c => !c._cobradaHoy);
    const caja = {}; let total = 0n;
    // como el Facturador: cada venta cuenta en la caja del día en que se cobró
    vig.forEach(c => { if (c.pago === 'A cobrar' || diaLocal(c.cobrado_el || c.fecha) !== dia) return; caja[c.pago] = (caja[c.pago] || 0n) + cobrado(c); total += cobrado(c); });
    const aCobrar = vig.filter(c => c.pago === 'A cobrar');
    $('#vtRes').innerHTML = `<div><small>Cobrado ${dia === hoy() ? 'hoy' : 'ese día'}</small><b>${plata(total)}</b></div>`
      + Object.entries(caja).map(([k, val]) => `<div><small>${esc(IMP.nombrePago(k))}</small><b>${plata(val)}</b></div>`).join('')
      + `<div><small>Ventas</small><b>${delDia.length}</b></div>` + (aCobrar.length ? `<div><small>A cobrar</small><b>${plata(aCobrar.reduce((a, c) => a + cent(c.total), 0n))}</b></div>` : '');
  } else $('#vtRes').innerHTML = `<div><small>Presupuestos abiertos</small><b>${lista.length}</b></div>`;
  $('#vtLista').innerHTML = (error ? '<p class="nota">Sin internet: se muestra solo lo guardado en este equipo.</p>' : '') + (ver.length ? ver.map(c => {
    const tags = (c.anulado ? '<span class="tag g">Anulada</span>' : '') + (c.pago === 'A cobrar' ? '<span class="tag">A cobrar</span>' : '') + (c._cobradaHoy ? '<span class="tag v">Cobrada este día</span>' : '') + (c._pend ? '<span class="tag e">Sin subir</span>' : '');
    return `<button class="vt${c.anulado ? ' anul' : ''}" data-id="${esc(c.id)}"><span class="d"><b>${esc(c.cliente || CF)}</b><small>${tags}${numTexto(c.punto, c.numero)} · ${tipo === 'venta' ? hora(c.fecha) : fechaCorta(c.fecha)} · L${c.lista}${c.pago && c.pago !== 'A cobrar' ? ' · ' + esc(IMP.nombrePago(c.pago)) : ''}</small></span><span class="p">${plata(tipo === 'venta' ? cobrado(c) : cent(c.total))}</span></button>`;
  }).join('') : '<p class="vacio">No hay nada para mostrar.</p>');
}

async function conItems(c) {
  if (c.items) return c;
  const { data, error } = await sb.from('comprobante_items').select('*').eq('comprobante_id', c.id).order('orden');
  if (error) throw error;
  return { ...c, items: data };
}

async function detalle(id) {
  let c = lista.find(x => x.id === id); if (!c) return;
  try { c = await conItems(c); } catch (e) { return toast('Sin internet no puedo traer el detalle de esa venta.'); }
  const cl = V.cliente(c.cliente), esVenta = c.tipo === 'venta', mio = c.punto === M.punto;
  const tel = IMP.telWhatsApp(cl && cl.tel);
  const its = IMP.itemsParaImprimir(c).map(it => `<div><span>${cant(it.cantidad)} × ${esc(IMP.nombreItem(it) + IMP.presentacion(it))}</span><b>${plata(IMP.subCent(it))}</b></div>`).join('');
  const r = await abrir(`<h2>${esVenta ? 'Venta' : 'Presupuesto'} ${numTexto(c.punto, c.numero)}</h2>
    <p class="meta">${esc(c.cliente || CF)} · lista ${c.lista} · ${new Date(c.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}${c.pago ? ' · ' + esc(IMP.nombrePago(c.pago)) : ''}${c.anulado ? ' · ANULADA' : ''}</p>
    <div class="det">${its}</div>
    <div class="fila"><span>Total</span><span class="v"><span class="num">${plata(cent(c.total))}</span><small>Efectivo ${plata(IMP.efectivoCent(c))}</small></span></div>
    <div class="pagos">
      <button data-r="ticket">Ticket</button><button data-r="a4">A4 / PDF</button>
      ${tel ? `<button data-r="wa">WhatsApp</button>` : ''}
      ${esVenta && !c.anulado && c.pago === 'A cobrar' ? '<button class="ef" data-r="cobrar">COBRAR</button>' : ''}
      ${!esVenta ? '<button class="ef" data-r="abrir">Abrir en Vender</button>' : ''}
      ${esVenta && !c.anulado ? '<button data-r="editar">Editar venta</button>' : ''}
      ${!c.anulado ? `<button data-r="anular" style="color:var(--err)">${esVenta ? 'Anular venta' : 'Eliminar presupuesto'}</button>` : ''}
    </div><button class="cerrar" data-r="">Cerrar</button>`);
  if (r === 'ticket') IMP.imprimir(IMP.ticket(c, cl), IMP.nombreArchivo(c));
  if (r === 'a4') IMP.imprimir(IMP.a4(c, cl, esVenta ? 'comprobante' : 'presupuesto'), IMP.nombreArchivo(c));
  if (r === 'wa') open('https://wa.me/' + tel + '?text=' + encodeURIComponent(IMP.mensajeWhatsApp(c, esVenta ? 'comprobante' : 'presupuesto')), '_blank');
  if (r === 'abrir') { if (V.venta.items.length && !await preguntar('Hay una venta en curso', 'Se reemplaza por el presupuesto. ¿Seguimos?')) return; V.cargar(c, 'presupuesto'); }
  if (r === 'editar') {
    if (!mio) return toast(`Esa venta se hizo en otro equipo (punto ${c.punto}). Editala desde ahí, así no se pisan los datos.`, 4500);
    if (V.venta.items.length) return toast('Hay una venta cargada sin terminar. Terminala o cancelala primero.', 4000);
    if (new Date(c.fecha).toDateString() !== new Date().toDateString() && !await preguntar('Editar venta', `La venta no es de hoy (${new Date(c.fecha).toLocaleDateString('es-AR')}). Si la editás puede cambiar la caja de un día anterior. ¿Editarla igual?`)) return;
    V.cargar(c, 'editar');
  }
  if (r === 'cobrar') {
    const tot = cent(c.total), ef = IMP.efectivoCent(c);
    const pg = await V.preguntarPago(tot, ef, c.lista, false, false, c.cliente); if (!pg) return;
    const campos = { pago: pg, cobrado_el: new Date().toISOString(), efectivo: Number(ef) / 100 };
    M.encolar({ op: 'cambiar', id: c.id, campos }); actualizarLocal(c.id, campos);
    toast(`Cobrado: ${plata(pg === 'Efectivo' ? ef : tot)} (${IMP.nombrePago(pg)}).`); cargar();
  }
  if (r === 'anular') {
    if (!await preguntar(esVenta ? 'Anular venta' : 'Eliminar presupuesto', `${numTexto(c.punto, c.numero)} por ${plata(cent(c.total))}. ${esVenta ? 'Se saca del registro y de la caja.' : ''}`, esVenta ? 'Anular' : 'Eliminar')) return;
    M.encolar({ op: 'cambiar', id: c.id, campos: { anulado: true } }); actualizarLocal(c.id, { anulado: true }); cargar();
  }
}
function actualizarLocal(id, campos) { const l = leer('locales', []); const c = l.find(x => x.id === id); if (c) { Object.assign(c, campos); guardar('locales', l); } }

$('#vtTipo').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tipo = b.dataset.t; $('#vtTipo').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#vtDia').style.display = tipo === 'venta' ? '' : 'none'; cargar(); });
$('#vtDia').value = dia;
$('#vtDia').addEventListener('change', e => { dia = e.target.value || hoy(); cargar(); });
$('#vtBus').addEventListener('input', e => { filtro = e.target.value.trim(); pintar(); });
$('#vtLista').addEventListener('click', e => { const b = e.target.closest('.vt'); if (b) detalle(b.dataset.id); });
document.addEventListener('pantalla', e => { if (e.detail === 'ventas') cargar(); });
document.addEventListener('subido', () => { if ($('#pVentas').classList.contains('on')) cargar(); });
})();
