// ===== Facturador de PC: el programa guardado en la base (solo con tu usuario) =====
(() => {
const { $, sb, toast, preguntar } = M;
const msg = t => $('#fpMsg').textContent = t;
const b64 = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

async function version() {
  const { data, error } = await sb.from('programa').select('contenido,actualizado').eq('nombre', 'version.txt');
  if (error || !data.length) return null;
  const l = new TextDecoder().decode(deB64(data[0].contenido)).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  return { version: l[0], archivos: l.slice(1), fecha: data[0].actualizado };
}
async function mostrar() {
  try { const v = await version(); $('#fpVer').textContent = v ? `Versión guardada: ${v.version} (${new Date(v.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })})` : 'Todavía no hay ninguna versión guardada.'; }
  catch (e) { $('#fpVer').textContent = 'Sin internet.'; }
}
async function zipLib() {
  if (window.JSZip) return;
  await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/jszip.min.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
}
$('#fpBajar').addEventListener('click', async () => {
  try {
    msg('Preparando…');
    const v = await version(); if (!v) return msg('Todavía no hay ninguna versión guardada.');
    await zipLib();
    const z = new JSZip(), carpeta = z.folder('Facturador online');
    for (const n of v.archivos.concat(['instalar.bat'])) {
      const { data, error } = await sb.from('programa').select('contenido').eq('nombre', n);
      if (error) throw error; if (!data.length) continue;
      carpeta.file(n, deB64(data[0].contenido));
    }
    const blob = await z.generateAsync({ type: 'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Facturador online.zip'; document.body.appendChild(a); a.click(); a.remove();
    msg('Listo: se descargó "Facturador online.zip".');
  } catch (e) { msg('No se pudo descargar: ' + (e.message || e)); }
});
$('#fpSubir').addEventListener('change', async e => {
  let files = [...e.target.files]; e.target.value = '';
  // también se puede elegir directamente el .zip que manda Claude
  const zips = files.filter(f => /\.zip$/i.test(f.name));
  if (zips.length) {
    try {
      await zipLib(); const sueltos = files.filter(f => !/\.zip$/i.test(f.name));
      for (const zf of zips) {
        const z = await JSZip.loadAsync(await zf.arrayBuffer());
        for (const ent of Object.values(z.files)) {
          if (ent.dir) continue;
          const nombre = ent.name.split('/').pop(); if (!nombre || nombre.startsWith('.')) continue;
          sueltos.push(new File([await ent.async('uint8array')], nombre));
        }
      }
      files = sueltos;
    } catch (er) { return msg('No pude abrir el .zip: ' + (er.message || er)); }
  }
  const fv = files.find(f => f.name === 'Facturador.vb');
  if (!fv) return msg('Falta Facturador.vb entre los archivos elegidos.');
  const m = (await fv.text()).match(/Public Const VERSION As String = "([^"]*)"/);
  if (!m) return msg('No encontré la versión adentro de Facturador.vb.');
  if (!await preguntar('Subir versión nueva', `Versión "${m[1]}" con ${files.length} archivos. Las compus la van a ofrecer en CARGAR CAMBIOS.`)) return;
  try {
    msg('Subiendo…');
    for (const f of files) {
      const { error } = await sb.from('programa').upsert({ nombre: f.name, contenido: b64(await f.arrayBuffer()), actualizado: new Date().toISOString() });
      if (error) throw error;
    }
    const lista = [m[1]].concat(files.map(f => f.name).filter(n => n !== 'instalar.bat')).join('\r\n') + '\r\n';
    const { error } = await sb.from('programa').upsert({ nombre: 'version.txt', contenido: b64(new TextEncoder().encode(lista)), actualizado: new Date().toISOString() });
    if (error) throw error;
    msg('Versión subida.'); mostrar();
  } catch (e) { msg('No se pudo subir: ' + (e.message || e)); }
});
document.addEventListener('pantalla', e => { if (e.detail === 'mas') mostrar(); });
})();
