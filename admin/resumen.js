// Resumen del día con ganancia aproximada (solo con tu usuario). Usa el día elegido en Ventas.
(() => {
const { $, sb } = M;
const hoy = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);   // fecha de Argentina
async function mostrar() {
  const t = $('#rsTxt'), dia = $('#vtDia').value || hoy();
  t.hidden = false; t.textContent = 'Calculando...';
  const { data, error } = await sb.rpc('resumen_diario_texto', { p_dia: dia });
  t.textContent = error ? 'No se pudo calcular: ' + error.message : data;
  $('#rsVer').textContent = 'Actualizar resumen';
}
$('#rsVer').addEventListener('click', mostrar);
// al cambiar de día se esconde, para que no quede a la vista el de otro día
$('#vtDia').addEventListener('change', () => { $('#rsTxt').hidden = true; $('#rsVer').textContent = 'Resumen y ganancia del día'; });
document.addEventListener('pantalla', ev => { if (ev.detail !== 'ventas') { $('#rsTxt').hidden = true; $('#rsVer').textContent = 'Resumen y ganancia del día'; } });
})();
