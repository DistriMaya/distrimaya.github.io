// Aviso de pedidos web (celular del negocio) y resumen diario (celular personal) por WhatsApp con CallMeBot.
// Teléfono y clave se guardan en la configuración (solo con tu usuario).
(() => {
const { $, sb } = M;
function normalizar(t) {
  let tel = t.replace(/[^\d+]/g, '');
  if (!tel) return { error: 'Escribí el número de WhatsApp.' };
  if (!tel.startsWith('+')) {
    let d = tel.replace(/\D/g, '');
    if (d.startsWith('549')) d = d.slice(3); else if (d.startsWith('54')) d = d.slice(2);
    d = d.replace(/^0/, '');
    if (d.length !== 10) return { error: 'Escribí el número con código de área, sin 0 ni 15. Ej: 11 2345-6789' };
    tel = '+549' + d;
  }
  return { tel };
}
function armar(p, base, activado) {
  const msg = t => $('#' + p + 'Msg').textContent = t;
  async function cargar() {
    const { data } = await sb.from('config').select('clave,valor').in('clave', [base + '_telefono', base + '_clave']);
    const d = Object.fromEntries((data || []).map(x => [x.clave, x.valor]));
    $('#' + p + 'Tel').value = d[base + '_telefono'] || '';
    $('#' + p + 'Estado').textContent = d[base + '_clave'] ? activado : 'Todavía no está activado.';
  }
  $('#' + p + 'Guardar').addEventListener('click', async () => {
    const n = normalizar($('#' + p + 'Tel').value);
    if (n.error) return msg(n.error);
    const clave = $('#' + p + 'Clave').value.trim();
    const filas = [{ clave: base + '_telefono', valor: n.tel }];
    if (clave) filas.push({ clave: base + '_clave', valor: clave });
    const { error } = await sb.from('config').upsert(filas);
    if (error) return msg('No se pudo guardar: ' + error.message);
    $('#' + p + 'Clave').value = ''; msg('Guardado.'); cargar();
  });
  document.addEventListener('pantalla', ev => { if (ev.detail === 'mas') cargar(); });
}
armar('av', 'aviso_whatsapp', 'Activado: te llega un WhatsApp con cada pedido web.');
armar('rs', 'resumen_whatsapp', 'Activado: te llega el resumen al cierre de cada día.');
$('#rsProbar').addEventListener('click', async () => {
  $('#rsMsg').textContent = 'Mandando...';
  const { error } = await sb.rpc('enviar_resumen_diario');
  $('#rsMsg').textContent = error ? 'No se pudo: ' + error.message : 'Listo: en un minuto te tiene que llegar el WhatsApp (si cargaste número y clave).';
});
})();
