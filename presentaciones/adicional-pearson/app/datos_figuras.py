"""Genera ../Figures/datos_figuras.tex (coordenadas de las gráficas) e imprime el r de cada una."""
from pathlib import Path
import numpy as np
import openpyxl

clase = Path(__file__).resolve().parent.parent
rng = np.random.default_rng(3)
macros = []

def con_r(r, n=30):
    """Nube de puntos cuyo r de Pearson es exactamente el pedido."""
    x = rng.normal(size=n); x = (x - x.mean()) / x.std()
    e = rng.normal(size=n); e -= e.mean(); e -= x * (x @ e) / (x @ x); e /= e.std()
    return 5 + 1.6 * x, 5 + 1.6 * (r * x + np.sqrt(1 - r * r) * e)

def guarda(nombre, x, y):
    macros.append(f"\\def\\{nombre}{{" + " ".join(f"({a:.3g},{b:.3g})" for a, b in zip(x, y)) + "}")
    print(f"{nombre:12s} r = {np.corrcoef(x, y)[0, 1]:+.3f}")

for nombre, r in [("nubePos", .85), ("nubeNeg", -.85), ("nubeNula", 0), ("rUno", .999999), ("rAlta", .90), ("rMedia", .50), ("rMenos", -.70)]:
    guarda(nombre, *con_r(r))
guarda("mano", [1, 2, 3, 4, 5], [3, 5, 4, 8, 10])
x = np.arange(1, 12); guarda("curva", x, 10 - 0.33 * (x - 6) ** 2)
x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 25]; y = [5, 3, 6, 4, 5, 3, 5, 4, 6, 30]
guarda("atipico", x, y); guarda("sinAtipico", x[:-1], y[:-1])
x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5]                       # Anscombe (1973)
guarda("ansUno", x, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68])
guarda("ansDos", x, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74])
guarda("ansTres", x, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73])
guarda("ansCuatro", [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89])
filas = list(openpyxl.load_workbook(clase / "pearson_datos_ejemplo.xlsx")["Datos"].iter_rows(values_only=True))[1:]
ads, ven = [f[1] / 1000 for f in filas], [f[6] / 1000 for f in filas]
guarda("tienda", ads, ven)
print("anuncios-ventas r2 =", round(np.corrcoef(ads, ven)[0, 1] ** 2, 4))
(clase / "Figures" / "datos_figuras.tex").write_text("\n".join(macros) + "\n")
