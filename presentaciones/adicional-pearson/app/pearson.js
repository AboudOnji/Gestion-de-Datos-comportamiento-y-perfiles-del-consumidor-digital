/* pearson.js — lectura de la tabla y cálculo del coeficiente de Pearson (sin interfaz; se prueba con Node). */
(function (raiz) {
  'use strict';
  const P = {};
  const vacio = v => v === null || v === undefined || (typeof v === 'string' && ['', '-', 'na', 'n/a', 'nd'].includes(v.trim().toLowerCase()));

  // Convierte una celda en número: acepta "$1,200", "45%", "3,5"
  P.aNumero = function (v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v !== 'string') return null;
    let s = v.replace(/[\s$%]/g, '').replace(/^(MXN|USD)|(MXN|USD)$/gi, '');
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^[-+]?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    return /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(s) ? Number(s) : null;
  };

  function letraColumna(j) { let s = ''; for (j += 1; j > 0; j = Math.floor((j - 1) / 26)) s = String.fromCharCode(65 + (j - 1) % 26) + s; return s; }

  // filas: arreglo de arreglos. La fila de nombres es la primera con al menos 2 celdas llenas.
  P.procesar = function (filas) {
    const avisos = [];
    const llenas = f => (f || []).filter(v => !vacio(v)).length;
    const iCab = filas.findIndex(f => llenas(f) >= 2);
    if (iCab < 0) return { variables: [], ignoradas: [], etiquetas: [], n: 0, avisos: ['La hoja no tiene al menos dos columnas con datos.'] };
    if (filas.slice(0, iCab).some(f => llenas(f) > 0)) avisos.push('Se saltaron los renglones de título que están arriba de los nombres de columna.');

    let datos = filas.slice(iCab + 1).map((f, k) => ({ f: f || [], filaExcel: iCab + k + 2 })).filter(d => llenas(d.f) > 0);
    const antes = datos.length;
    datos = datos.filter(d => !d.f.some(v => typeof v === 'string' && /^\s*(gran )?(totale?s?|promedios?|sumas?|media)\s*:?\s*$/i.test(v)));
    if (datos.length < antes) avisos.push('Se omitieron ' + (antes - datos.length) + ' fila(s) de totales o promedios.');

    const nCols = Math.max(...filas.slice(iCab).map(f => (f || []).length));
    const variables = [], ignoradas = [], usados = {};
    let colEtiqueta = null;
    for (let j = 0; j < nCols; j++) {
      const cab = filas[iCab][j];
      let nombre = vacio(cab) ? 'Columna ' + letraColumna(j) : String(cab).replace(/\s+/g, ' ').trim();
      const celdas = datos.map(d => d.f[j]);
      const conDato = celdas.filter(v => !vacio(v));
      if (conDato.length === 0) continue;
      if (usados[nombre]) nombre += ' (' + (++usados[nombre]) + ')'; else usados[nombre] = 1;
      const valores = celdas.map(v => vacio(v) ? null : P.aNumero(v));
      const numericos = valores.filter(v => v !== null);
      if (numericos.length < 0.8 * conDato.length || numericos.length < 3) {
        ignoradas.push({ nombre, motivo: numericos.length < 3 && numericos.length === conDato.length ? 'tiene menos de 3 números' : 'es de texto o fecha' });
        if (colEtiqueta === null) colEtiqueta = j;
        continue;
      }
      if (numericos.every(v => v === numericos[0])) { ignoradas.push({ nombre, motivo: 'todos sus valores son iguales (no se puede correlacionar)' }); continue; }
      const malas = datos.filter((d, k) => !vacio(celdas[k]) && valores[k] === null).map(d => letraColumna(j) + d.filaExcel);
      if (malas.length) avisos.push('«' + nombre + '»: hay texto en ' + malas.slice(0, 5).join(', ') + (malas.length > 5 ? '…' : '') + '; esas celdas se toman como vacías.');
      const faltan = celdas.filter(vacio).length;
      if (faltan) avisos.push('«' + nombre + '»: ' + faltan + ' celda(s) vacía(s).');
      const esId = /^(id|no\.?|n[°º]|n[uú]m(ero)?\.?|folio|#|clave|semana|mes|d[ií]a|año|periodo|fila)( de [a-z]+)?$/i.test(nombre) || /^id[ _-]/i.test(nombre);
      variables.push({ nombre, valores, esId });
    }
    const etiquetas = datos.map(d => colEtiqueta !== null && !vacio(d.f[colEtiqueta]) ? textoEtiqueta(d.f[colEtiqueta]) : 'Fila ' + d.filaExcel);
    return { variables, ignoradas, etiquetas, n: datos.length, avisos };
  };
  function textoEtiqueta(v) { return v instanceof Date ? v.toISOString().slice(0, 10) : String(v); }

  // Cálculo con los pares completos. excluir: Set de índices de fila.
  P.calcular = function (x, y, excluir) {
    const idx = [];
    for (let i = 0; i < x.length; i++) if (x[i] !== null && y[i] !== null && !(excluir && excluir.has(i))) idx.push(i);
    const n = idx.length;
    if (n < 3) return { n, r: null, idx };
    const mx = idx.reduce((s, i) => s + x[i], 0) / n, my = idx.reduce((s, i) => s + y[i], 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (const i of idx) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
    const r = sxx > 0 && syy > 0 ? Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy))) : null;
    return { n, r, idx, mx, my, sxy, sxx, syy, pendiente: sxx > 0 ? sxy / sxx : null };
  };

  // Guía didáctica (convención de este curso, no una ley)
  P.fuerza = function (r) {
    const a = Math.abs(Math.round(r * 100) / 100);
    return a >= 0.70 ? 'fuerte' : a >= 0.30 ? 'moderada' : a >= 0.10 ? 'débil' : 'casi nula';
  };
  P.signo = r => P.fuerza(r) === 'casi nula' ? '' : (r > 0 ? 'positiva' : 'negativa');
  P.lectura = r => P.fuerza(r) === 'casi nula' ? 'casi nula' : P.signo(r) + ' ' + P.fuerza(r);

  // ¿Un solo dato cambia mucho el resultado?
  P.datoInfluyente = function (x, y, excluir) {
    const base = P.calcular(x, y, excluir);
    if (base.r === null || base.n < 5) return null;
    let peor = null;
    for (const i of base.idx) {
      const s = new Set(excluir || []); s.add(i);
      const r = P.calcular(x, y, s).r;
      if (r !== null && (!peor || Math.abs(r - base.r) > Math.abs(peor.r - base.r))) peor = { i, r };
    }
    return peor && Math.abs(peor.r - base.r) >= 0.15 ? peor : null;
  };

  P.parejas = function (vars) {
    const out = [];
    for (let a = 0; a < vars.length; a++) for (let b = a + 1; b < vars.length; b++) {
      const c = P.calcular(vars[a].valores, vars[b].valores);
      if (c.r !== null) out.push({ a, b, r: c.r, n: c.n });
    }
    return out.sort((p, q) => Math.abs(q.r) - Math.abs(p.r));
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = P; else raiz.Pearson = P;
})(this);
