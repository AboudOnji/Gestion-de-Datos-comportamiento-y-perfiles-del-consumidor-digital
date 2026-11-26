/* app.js — interfaz de la app de correlación de Pearson */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, d) => v.toLocaleString('es-MX', { maximumFractionDigits: d === undefined ? 2 : d });
  const dos = v => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(Math.abs(v) >= 0.995 && Math.abs(v) < 0.9999999 ? 3 : 2).replace('-', '−'));
  const signoTxt = v => num(Math.abs(v) < 0.005 ? 0 : v).replace('-', '−');

  let libro = null, origen = '', datos = null, activas = new Set(), par = [0, 1], excluidos = new Set();

  /* ---------- lectura ---------- */
  function leerBytes(bytes, nombre) {
    try {
      let wb;
      if (/\.(csv|txt)$/i.test(nombre)) {
        let t;
        try { t = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (_) { t = new TextDecoder('windows-1252').decode(bytes); }
        wb = XLSX.read(t.replace(/^﻿/, ''), { type: 'string', raw: true });
      } else wb = XLSX.read(bytes, { type: 'array', cellDates: true });
      const hojas = wb.SheetNames.map(h => ({ nombre: h, tabla: Pearson.procesar(XLSX.utils.sheet_to_json(wb.Sheets[h], { header: 1, raw: true, defval: null, blankrows: true })) }));
      const utiles = hojas.filter(h => h.tabla.variables.length >= 2);
      if (!utiles.length) {
        const t = hojas[0].tabla;
        throw new Error('No encontré al menos 2 columnas con números (y 3 filas de datos). ' +
          t.ignoradas.map(i => '«' + i.nombre + '» ' + i.motivo + '.').join(' '));
      }
      libro = utiles; origen = nombre;
      const sel = $('#hoja');
      sel.innerHTML = utiles.map((h, i) => '<option value="' + i + '">' + esc(h.nombre) + '</option>').join('');
      const pref = utiles.findIndex(h => h.nombre.trim().toLowerCase() === 'datos');
      sel.value = Math.max(0, pref);
      $('#campoHoja').hidden = utiles.length < 2;
      $('#error').hidden = true;
      usarHoja(Number(sel.value));
    } catch (err) {
      $('#error').hidden = false;
      $('#error').textContent = '⚠ No pude usar «' + nombre + '». ' + err.message;
      $('#resultados').hidden = true; $('#estado').innerHTML = '';
      $('#zonaVariables').hidden = true;
    }
  }
  function leerArchivo(archivo) {
    const lector = new FileReader();
    lector.onload = e => leerBytes(new Uint8Array(e.target.result), archivo.name);
    lector.readAsArrayBuffer(archivo);
  }
  const bytesEjemplo = () => Uint8Array.from(atob(window.EXCEL_EJEMPLO), c => c.charCodeAt(0));

  function usarHoja(i) {
    datos = libro[i].tabla;
    activas = new Set(datos.variables.map((v, k) => k).filter(k => !datos.variables[k].esId));
    if (activas.size < 2) activas = new Set(datos.variables.map((v, k) => k));
    $('#estado').innerHTML = '✔ <b>' + esc(origen) + '</b>: ' + datos.n + ' filas de datos y <b>' + datos.variables.length + ' variables numéricas</b>.';
    $('#avisos').innerHTML = datos.avisos.concat(datos.ignoradas.map(g => 'Columna «' + g.nombre + '» no se analiza: ' + g.motivo + '.'))
      .map(a => '<li>' + esc(a) + '</li>').join('');
    $('#variables').innerHTML = datos.variables.map((v, k) =>
      '<label class="chip"><input type="checkbox" data-k="' + k + '"' + (activas.has(k) ? ' checked' : '') + '> ' + esc(v.nombre) + '</label>').join('');
    $('#zonaVariables').hidden = false;
    vistaPrevia();
    recalcular(true);
    $('#resultados').hidden = false;
  }

  function vistaPrevia() {
    const m = Math.min(8, datos.n);
    let h = '<table><thead><tr><th>Dato</th>' + datos.variables.map(v => '<th>' + esc(v.nombre) + '</th>').join('') + '</tr></thead><tbody>';
    for (let i = 0; i < m; i++) h += '<tr><td>' + esc(datos.etiquetas[i]) + '</td>' + datos.variables.map(v => '<td>' + (v.valores[i] === null ? '<i>vacía</i>' : num(v.valores[i], 4)) + '</td>').join('') + '</tr>';
    $('#previa').innerHTML = h + '</tbody></table><p class="nota">Primeras ' + m + ' de ' + datos.n + ' filas.</p>';
  }

  /* ---------- paso 2: mapa ---------- */
  function color(r) {
    const base = r >= 0 ? [31, 95, 160] : [178, 74, 44];
    const t = Math.abs(r);
    const c = base.map(b => Math.round(255 + (b - 255) * t));
    return 'background:rgb(' + c.join(',') + ');color:' + (t > 0.55 ? '#fff' : '#1F1B1D');
  }
  const lista = () => [...activas].sort((a, b) => a - b);

  function recalcular(nuevoPar) {
    const ks = lista();
    if (ks.length < 2) {
      $('#faltan').hidden = false; $('#paso2cuerpo').hidden = true; $('#paso3').hidden = true;
      return;
    }
    $('#faltan').hidden = true; $('#paso2cuerpo').hidden = false; $('#paso3').hidden = false;
    const vars = ks.map(k => datos.variables[k]);
    const parejas = Pearson.parejas(vars).map(p => ({ a: ks[p.a], b: ks[p.b], r: p.r, n: p.n }));
    if (nuevoPar || !activas.has(par[0]) || !activas.has(par[1])) {
      par = parejas.length ? [parejas[0].a, parejas[0].b] : [ks[0], ks[1]];
      excluidos = new Set();
    }

    let h = '<table class="matriz"><thead><tr><th></th>' + ks.map((k, j) => '<th title="' + esc(datos.variables[k].nombre) + '">' + (j + 1) + '</th>').join('') + '</tr></thead><tbody>';
    ks.forEach((a, i) => {
      h += '<tr><th>' + (i + 1) + '. ' + esc(datos.variables[a].nombre) + '</th>';
      ks.forEach(b => {
        if (a === b) { h += '<td class="diag" title="Cada variable consigo misma">1</td>'; return; }
        const r = Pearson.calcular(datos.variables[a].valores, datos.variables[b].valores).r;
        h += r === null ? '<td title="No se puede calcular">—</td>' :
          '<td><button style="' + color(r) + '" data-a="' + b + '" data-b="' + a + '" title="' + esc(datos.variables[a].nombre) + ' y ' + esc(datos.variables[b].nombre) + '">' + dos(r) + '</button></td>';
      });
      h += '</tr>';
    });
    $('#matriz').innerHTML = h + '</tbody></table>';

    $('#ranking').innerHTML = parejas.slice(0, 5).map(p =>
      '<li><button class="enlace" data-a="' + p.a + '" data-b="' + p.b + '">' + esc(datos.variables[p.a].nombre) + ' ↔ ' + esc(datos.variables[p.b].nombre) +
      '</button> <b>r = ' + dos(p.r) + '</b> <span class="nota">' + Pearson.lectura(p.r) + '</span></li>').join('');

    const opciones = ks.map(k => '<option value="' + k + '">' + esc(datos.variables[k].nombre) + '</option>').join('');
    $('#selX').innerHTML = opciones; $('#selY').innerHTML = opciones;
    explorar();
  }

  /* ---------- paso 3: una pareja ---------- */
  function explorar() {
    const [ka, kb] = par;
    $('#selX').value = ka; $('#selY').value = kb;
    document.querySelectorAll('#matriz button').forEach(b => b.classList.toggle('sel',
      (+b.dataset.a === ka && +b.dataset.b === kb)));
    const X = datos.variables[ka], Y = datos.variables[kb];
    const c = Pearson.calcular(X.valores, Y.valores, excluidos);
    const nx = '«' + esc(X.nombre) + '»', ny = '«' + esc(Y.nombre) + '»';
    $('#restaurar').hidden = excluidos.size === 0;
    $('#restaurar').textContent = 'Regresar los datos quitados (' + excluidos.size + ')';
    dibujar(X, Y, c);

    if (ka === kb || c.r === null) {
      $('#valorR').textContent = '—'; $('#veredicto').textContent = ka === kb ? 'Elige dos variables distintas.' : 'No se puede calcular: faltan datos o una variable no cambia.';
      $('#marcador').hidden = true; $('#frase').innerHTML = ''; $('#r2').innerHTML = ''; $('#alertas').innerHTML = ''; $('#pasos').innerHTML = '';
      return;
    }
    const f = Pearson.fuerza(c.r);
    $('#valorR').textContent = dos(c.r);
    $('#veredicto').textContent = 'Correlación ' + Pearson.lectura(c.r);
    $('#marcador').hidden = false;
    $('#marcador').style.left = ((c.r + 1) / 2 * 100) + '%';

    $('#frase').innerHTML = f === 'casi nula'
      ? 'En estos datos, saber cuánto vale ' + nx + ' <b>casi no ayuda</b> a saber cuánto vale ' + ny + ' con una línea recta. Revisa la gráfica: podría haber un patrón curvo.'
      : 'En estos datos, cuando ' + nx + ' es más alta, ' + ny + ' <b>tiende a ser ' + (c.r > 0 ? 'más alta' : 'más baja') + '</b>. La relación en línea recta es <b>' + f + '</b>.';
    const pc = Math.round(c.r * c.r * 100);
    $('#r2').innerHTML = '<b>r² = ' + dos(c.r * c.r) + '</b> → cerca del <b>' + pc + ' %</b> de los cambios en ' + ny + ' van de la mano (en línea recta) con los de ' + nx + '. El otro ' + (100 - pc) + ' % no se explica con esa recta.';

    const alertas = ['<b>Correlación no es causa.</b> Este número no demuestra que ' + nx + ' provoque ' + ny + '.'];
    if (c.n < 10) alertas.push('<b>Hay muy pocos datos (' + c.n + ').</b> Un r alto puede salir por pura casualidad.');
    const inf = Pearson.datoInfluyente(X.valores, Y.valores, excluidos);
    if (inf) alertas.push('<b>Un solo dato pesa mucho:</b> sin «' + esc(datos.etiquetas[inf.i]) + '», r pasa de ' + dos(c.r) + ' a ' + dos(inf.r) + '. Haz clic en ese punto y compruébalo.');
    $('#alertas').innerHTML = alertas.map(a => '<li>' + a + '</li>').join('');
    $('#usados').textContent = 'Datos usados: ' + c.n + ' de ' + datos.n + '.';
    tablaPasos(X, Y, c);
  }

  function tablaPasos(X, Y, c) {
    const nx = esc(X.nombre), ny = esc(Y.nombre);
    let h = '<p><b>Paso 1.</b> Promedios: x̄ = ' + signoTxt(c.mx) + ' &nbsp; ȳ = ' + signoTxt(c.my) + '</p>' +
      '<p><b>Paso 2.</b> A cada dato se le resta su promedio. <b>Paso 3.</b> Se multiplican las dos distancias y también se elevan al cuadrado.</p>' +
      '<div class="scroll"><table><thead><tr><th>Dato</th><th>x: ' + nx + '</th><th>y: ' + ny + '</th><th>x − x̄</th><th>y − ȳ</th><th>(x − x̄)(y − ȳ)</th><th>(x − x̄)²</th><th>(y − ȳ)²</th></tr></thead><tbody>';
    for (const i of c.idx) {
      const dx = X.valores[i] - c.mx, dy = Y.valores[i] - c.my;
      h += '<tr><td>' + esc(datos.etiquetas[i]) + '</td><td>' + signoTxt(X.valores[i]) + '</td><td>' + signoTxt(Y.valores[i]) + '</td><td>' + signoTxt(dx) + '</td><td>' + signoTxt(dy) +
        '</td><td class="' + (dx * dy >= 0 ? 'pos' : 'neg') + '">' + signoTxt(dx * dy) + '</td><td>' + signoTxt(dx * dx) + '</td><td>' + signoTxt(dy * dy) + '</td></tr>';
    }
    h += '</tbody><tfoot><tr><td colspan="5">Sumas</td><td>' + signoTxt(c.sxy) + '</td><td>' + signoTxt(c.sxx) + '</td><td>' + signoTxt(c.syy) + '</td></tr></tfoot></table></div>' +
      '<p><b>Paso 4.</b></p><p class="formula">r = suma de productos ÷ √(suma de cuadrados de x × suma de cuadrados de y)<br>r = ' +
      signoTxt(c.sxy) + ' ÷ √(' + signoTxt(c.sxx) + ' × ' + signoTxt(c.syy) + ') = <b>' + dos(c.r) + '</b></p>' +
      '<p class="nota">La tabla muestra números redondeados a 2 decimales; el cálculo usa todos. En Excel obtienes lo mismo con =PEARSON(rango_x, rango_y).</p>';
    $('#pasos').innerHTML = h;
  }

  /* ---------- gráfica de dispersión (SVG) ---------- */
  function ejes(min, max) {
    if (min === max) { min -= 1; max += 1; }
    const bruto = (max - min) / 5, p = Math.pow(10, Math.floor(Math.log10(bruto)));
    const paso = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= bruto);
    const a = Math.floor(min / paso) * paso, b = Math.ceil(max / paso) * paso, marcas = [];
    for (let v = a; v <= b + paso / 2; v += paso) marcas.push(+v.toPrecision(12));
    return { a, b: marcas[marcas.length - 1], marcas };
  }
  function dibujar(X, Y, c) {
    const todos = [];
    for (let i = 0; i < datos.n; i++) if (X.valores[i] !== null && Y.valores[i] !== null) todos.push(i);
    if (!todos.length) { $('#grafica').innerHTML = ''; return; }
    const W = 640, H = 450, m = { i: 78, d: 28, s: 14, b: 52 };
    const ex = ejes(Math.min(...todos.map(i => X.valores[i])), Math.max(...todos.map(i => X.valores[i])));
    const ey = ejes(Math.min(...todos.map(i => Y.valores[i])), Math.max(...todos.map(i => Y.valores[i])));
    const px = v => m.i + (v - ex.a) / (ex.b - ex.a) * (W - m.i - m.d);
    const py = v => H - m.b - (v - ey.a) / (ey.b - ey.a) * (H - m.b - m.s);
    const corto = t => esc(t.length > 52 ? t.slice(0, 50) + '…' : t);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Diagrama de dispersión de ' + esc(X.nombre) + ' y ' + esc(Y.nombre) + '">';
    ex.marcas.forEach(v => { s += '<line class="rej" x1="' + px(v) + '" x2="' + px(v) + '" y1="' + m.s + '" y2="' + (H - m.b) + '"/><text class="marca" x="' + px(v) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + signoTxt(v) + '</text>'; });
    ey.marcas.forEach(v => { s += '<line class="rej" x1="' + m.i + '" x2="' + (W - m.d) + '" y1="' + py(v) + '" y2="' + py(v) + '"/><text class="marca" x="' + (m.i - 7) + '" y="' + (py(v) + 4) + '" text-anchor="end">' + signoTxt(v) + '</text>'; });
    s += '<text class="titulo-eje" x="' + (m.i + W - m.d) / 2 + '" y="' + (H - 10) + '" text-anchor="middle">x: ' + corto(X.nombre) + '</text>';
    s += '<text class="titulo-eje" transform="translate(15,' + (H - m.b + m.s) / 2 + ') rotate(-90)" text-anchor="middle">y: ' + corto(Y.nombre) + '</text>';
    const cuad = $('#verCuadrantes').checked && c.r !== null;
    if (cuad) {
      s += '<line class="media" x1="' + px(c.mx) + '" x2="' + px(c.mx) + '" y1="' + m.s + '" y2="' + (H - m.b) + '"/><line class="media" x1="' + m.i + '" x2="' + (W - m.d) + '" y1="' + py(c.my) + '" y2="' + py(c.my) + '"/>';
      s += '<text class="signo pos" x="' + (W - m.d - 12) + '" y="' + (m.s + 20) + '" text-anchor="end">suma (+)</text><text class="signo pos" x="' + (m.i + 10) + '" y="' + (H - m.b - 10) + '">suma (+)</text>';
      s += '<text class="signo neg" x="' + (m.i + 10) + '" y="' + (m.s + 20) + '">resta (−)</text><text class="signo neg" x="' + (W - m.d - 12) + '" y="' + (H - m.b - 10) + '" text-anchor="end">resta (−)</text>';
    }
    if ($('#verRecta').checked && c.r !== null) {
      const f = v => c.my + c.pendiente * (v - c.mx);
      const xs = c.idx.map(i => X.valores[i]), x1 = Math.min(...xs), x2 = Math.max(...xs);
      s += '<line class="recta" x1="' + px(x1) + '" y1="' + py(f(x1)) + '" x2="' + px(x2) + '" y2="' + py(f(x2)) + '"/>';
    }
    for (const i of todos) {
      let clase = 'punto';
      if (excluidos.has(i)) clase += ' fuera';
      else if (cuad) clase += (X.valores[i] - c.mx) * (Y.valores[i] - c.my) >= 0 ? ' ppos' : ' pneg';
      const t = datos.etiquetas[i] + ' · x = ' + signoTxt(X.valores[i]) + ' · y = ' + signoTxt(Y.valores[i]);
      s += '<circle class="' + clase + '" data-i="' + i + '" data-t="' + esc(t) + '" tabindex="0" cx="' + px(X.valores[i]) + '" cy="' + py(Y.valores[i]) + '" r="6"><title>' + esc(t) + '</title></circle>';
    }
    $('#grafica').innerHTML = s + '</svg>';
  }

  function alternar(i) {
    if (excluidos.has(i)) excluidos.delete(i); else excluidos.add(i);
    explorar();
  }

  /* ---------- descargas ---------- */
  function descargarResultados() {
    const ks = lista();
    const matriz = [[''].concat(ks.map(k => datos.variables[k].nombre))].concat(ks.map(a =>
      [datos.variables[a].nombre].concat(ks.map(b => a === b ? 1 : Pearson.calcular(datos.variables[a].valores, datos.variables[b].valores).r))));
    const filas = [['Variable A', 'Variable B', 'r', 'r²', 'Datos usados', 'Lectura']].concat(
      Pearson.parejas(ks.map(k => datos.variables[k])).map(p => [datos.variables[ks[p.a]].nombre, datos.variables[ks[p.b]].nombre, p.r, p.r * p.r, p.n, Pearson.lectura(p.r)]));
    const wb = XLSX.utils.book_new();
    [['Matriz', matriz], ['Parejas', filas]].forEach(([n, a]) => {
      const ws = XLSX.utils.aoa_to_sheet(a);
      ws['!cols'] = a[0].map((_, j) => ({ wch: j < 2 || n === 'Matriz' ? 28 : 16 }));
      XLSX.utils.book_append_sheet(wb, ws, n);
    });
    XLSX.writeFile(wb, 'resultados_correlacion.xlsx');
  }
  function descargarEjemplo() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytesEjemplo()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = 'pearson_datos_ejemplo.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- eventos ---------- */
  const input = $('#archivo'), caja = $('#soltar');
  input.addEventListener('change', () => { if (input.files[0]) leerArchivo(input.files[0]); input.value = ''; });
  ['dragover', 'dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => {
    e.preventDefault(); caja.classList.toggle('encima', ev === 'dragover');
    if (ev === 'drop' && e.dataTransfer.files[0]) leerArchivo(e.dataTransfer.files[0]);
  }));
  $('#usarEjemplo').addEventListener('click', () => leerBytes(bytesEjemplo(), 'pearson_datos_ejemplo.xlsx'));
  $('#bajarEjemplo').addEventListener('click', descargarEjemplo);
  $('#bajarResultados').addEventListener('click', descargarResultados);
  $('#hoja').addEventListener('change', e => usarHoja(+e.target.value));
  $('#variables').addEventListener('change', e => {
    const k = +e.target.dataset.k;
    if (e.target.checked) activas.add(k); else activas.delete(k);
    recalcular(false);
  });
  ['#matriz', '#ranking'].forEach(sel => $(sel).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    par = [+b.dataset.a, +b.dataset.b]; excluidos = new Set(); explorar();
    $('#paso3').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  $('#selX').addEventListener('change', e => { par = [+e.target.value, par[1]]; excluidos = new Set(); explorar(); });
  $('#selY').addEventListener('change', e => { par = [par[0], +e.target.value]; excluidos = new Set(); explorar(); });
  $('#invertir').addEventListener('click', () => { par = [par[1], par[0]]; explorar(); });
  ['#verRecta', '#verCuadrantes'].forEach(s => $(s).addEventListener('change', explorar));
  $('#restaurar').addEventListener('click', () => { excluidos = new Set(); explorar(); });
  $('#grafica').addEventListener('click', e => { if (e.target.dataset.i !== undefined) alternar(+e.target.dataset.i); });
  $('#grafica').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.i !== undefined) { e.preventDefault(); alternar(+e.target.dataset.i); } });
  $('#grafica').addEventListener('mouseover', e => { if (e.target.dataset.t) $('#punto').textContent = e.target.dataset.t; });
})();
