// Cálculo de precios igual al Facturador (aritmética exacta en BigInt, redondeo "lejos del cero").
const CFG = { datos: {}, recargo2: 15, recargo3: 32, redondeo3: 100, desc1: 3, desc2: 5, desc3: 10, minimo3: 10000, redondeoEf: 100, redondeoEf1: 1000 };

// texto decimal ("19322.399999999998") -> [numerador BigInt, escala BigInt] exactos
function dec(s) {
  s = String(s).trim().replace(',', '.');
  let m = s.match(/^(-?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/);
  if (!m) return [0n, 1n];
  let ent = m[2] || '0', fr = m[3] || '', ex = parseInt(m[4] || '0', 10);
  let num = BigInt(ent + fr), esc = 10n ** BigInt(fr.length);
  if (ex > 0) num *= 10n ** BigInt(ex); else if (ex < 0) esc *= 10n ** BigInt(-ex);
  if (m[1] === '-') num = -num;
  return [num, esc];
}
// división redondeada a entero, mitad lejos del cero
function divR(n, d) {
  if (d < 0n) { n = -n; d = -d; }
  const neg = n < 0n; if (neg) n = -n;
  let q = n / d, r = n % d;
  if (r * 2n >= d) q += 1n;
  return neg ? -q : q;
}
function divCeil(n, d) { let q = n / d; if (n % d !== 0n && n > 0n) q += 1n; return q; }

// precio en centavos (BigInt) de "lista1 / unidades" en la lista indicada
function precioCent(lista1Txt, lista, unidades = 1n) {
  const [n, e] = dec(lista1Txt);
  const u = BigInt(unidades);
  if (lista === 2) return divR(n * BigInt(100 + CFG.recargo2), e * u);            // *100 cent, *(1+r/100)
  if (lista === 3) {
    const c = divR(n * BigInt(100 + CFG.recargo3), e * u);
    const red = BigInt(CFG.redondeo3 * 100);
    return red > 0n ? divCeil(c, red) * red : c;
  }
  return divR(n * 100n, e * u);
}

// precio de un producto en una lista (como PrecioProd del Facturador)
function precioProd(p, lista) {
  if (lista === 3 && p.fija) return divR(dec(p.fija)[0] * 100n, dec(p.fija)[1]);
  if (lista === 3 && p.u > 1) return precioCent(p.l1, 3, p.u);
  return precioCent(p.l1, lista);
}
// precio por unidad suelta en listas 1 y 2 (caja dividido lo que trae, sin recargo)
function precioUnidad(p, lista) {
  const c = precioProd(p, lista);
  if (lista !== 3 && p.u > 1) return divR(c, BigInt(p.u));
  return c;
}

// total en efectivo (centavos) para un total por transferencia
function totalEfectivo(totalCent, lista) {
  let pc = lista === 1 ? CFG.desc1 : lista === 2 ? CFG.desc2 : (totalCent > BigInt(CFG.minimo3 * 100) ? CFG.desc3 : 0);
  let t = divR(totalCent * BigInt(100 - pc), 100n);
  const red = BigInt((lista === 1 ? CFG.redondeoEf1 : CFG.redondeoEf) * 100);
  if (red > 0n) t = divCeil(t, red) * red;
  if (t > totalCent) t = totalCent;
  return t;
}

function plata(cent) {
  const neg = cent < 0n; if (neg) cent = -cent;
  const ent = (cent / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const d = (cent % 100n).toString().padStart(2, '0');
  return (neg ? '-' : '') + '$ ' + ent + ',' + d;
}

if (typeof module !== 'undefined') module.exports = { dec, divR, precioCent, precioProd, precioUnidad, totalEfectivo, plata, CFG };
