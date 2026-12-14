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
