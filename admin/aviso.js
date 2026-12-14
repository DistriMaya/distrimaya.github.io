// Aviso de pedidos web a tu WhatsApp (CallMeBot): teléfono y clave se guardan en la configuración (solo con tu usuario)
(() => {
const { $, sb } = M;
const msg = t => $('#avMsg').textContent = t;
async function cargar() {
  const { data } = await sb.from('config').select('clave,valor').in('clave', ['aviso_whatsapp_telefono', 'aviso_whatsapp_clave']);
  const d = Object.fromEntries((data || []).map(x => [x.clave, x.valor]));
  $('#avTel').value = d.aviso_whatsapp_telefono || '';
  $('#avEstado').textContent = d.aviso_whatsapp_clave ? 'Activado: te llega un WhatsApp con cada pedido web.' : 'Todavía no está activado.';
}
$('#avGuardar').addEventListener('click', async () => {
  let tel = $('#avTel').value.replace(/[^\d+]/g, '');
  const clave = $('#avClave').value.trim();
  if (!tel) return msg('Escribí tu número de WhatsApp.');
  if (!tel.startsWith('+')) {
    let d = tel.replace(/\D/g, '');
    if (d.startsWith('549')) d = d.slice(3); else if (d.startsWith('54')) d = d.slice(2);
    d = d.replace(/^0/, '');
    if (d.length !== 10) return msg('Escribí el número con código de área, sin 0 ni 15. Ej: 11 2345-6789');
    tel = '+549' + d;
  }
  const filas = [{ clave: 'aviso_whatsapp_telefono', valor: tel }];
  if (clave) filas.push({ clave: 'aviso_whatsapp_clave', valor: clave });
  const { error } = await sb.from('config').upsert(filas);
  if (error) return msg('No se pudo guardar: ' + error.message);
  $('#avClave').value = ''; msg('Guardado.'); cargar();
});
document.addEventListener('pantalla', ev => { if (ev.detail === 'mas') cargar(); });
})();
