// Resumen con ganancia aproximada de un día o un período (solo con tu usuario).
(() => {
const { $, sb } = M;
const iso = d => d.toISOString().slice(0, 10);
const hoyAR = () => { const d = new Date(Date.now() - 3 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); };
const mas = (d, n) => new Date(d.getTime() + n * 864e5);
function rango(r) {
  const h = hoyAR(), dow = (h.getUTCDay() + 6) % 7;   // lunes = 0
  if (r === 'hoy') return [h, h];
  if (r === 'ayer') return [mas(h, -1), mas(h, -1)];
  if (r === 'semana') return [mas(h, -dow), h];
  if (r === 'semanaant') return [mas(h, -dow - 7), mas(h, -dow - 1)];
  if (r === 'mes') return [new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), 1)), h];
  if (r === 'mesant') { const ini = new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() - 1, 1)); return [ini, new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), 0))]; }
}
function poner(r) {
  const [a, b] = rango(r); $('#rsDesde').value = iso(a); $('#rsHasta').value = iso(b);
  document.querySelectorAll('#rsRap button').forEach(x => x.setAttribute('aria-pressed', x.dataset.r === r));
}
function esconder() { $('#rsTxt').hidden = true; }
async function mostrar() {
  const t = $('#rsTxt'); let d = $('#rsDesde').value, h = $('#rsHasta').value;
  if (!d && !h) { poner('hoy'); d = $('#rsDesde').value; h = $('#rsHasta').value; }
  if (!d) d = h; if (!h) h = d;
  if (h < d) [d, h] = [h, d];
  $('#rsDesde').value = d; $('#rsHasta').value = h;
  t.hidden = false; t.textContent = 'Calculando...';
  const { data, error } = await sb.rpc('resumen_texto', { p_desde: d, p_hasta: h });
  t.textContent = error ? 'No se pudo calcular: ' + error.message : data;
}
$('#rsRap').addEventListener('click', e => { const b = e.target.closest('button[data-r]'); if (!b) return; poner(b.dataset.r); mostrar(); });
$('#rsVer').addEventListener('click', mostrar);
['#rsDesde', '#rsHasta'].forEach(s => $(s).addEventListener('change', () => {
  esconder(); document.querySelectorAll('#rsRap button').forEach(x => x.setAttribute('aria-pressed', 'false'));
}));
// al salir de la pantalla se esconde, para que no quede a la vista
document.addEventListener('pantalla', ev => { if (ev.detail !== 'ventas') esconder(); });
poner('hoy');
})();
