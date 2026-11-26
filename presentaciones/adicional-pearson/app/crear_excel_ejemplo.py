"""Genera pearson_datos_ejemplo.xlsx: datos SIMULADOS de una tienda en línea (20 semanas)."""
from pathlib import Path
import numpy as np
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

rng = np.random.default_rng(8236)
n = 20
anuncios = rng.integers(20, 101, n) * 100                       # MXN por semana
visitas = np.round(900 + 0.42 * anuncios + rng.normal(0, 380, n)).astype(int)
publicaciones = rng.integers(2, 11, n)
carga = np.round(rng.uniform(1.4, 5.6, n), 1)
seguidores = np.round(40 + 22 * publicaciones + rng.normal(0, 38, n)).astype(int)
ventas = np.round(14000 + 11.5 * visitas - 3600 * carga + rng.normal(0, 5200, n), -2).astype(int)

nombres = ["Semana", "Inversión en anuncios (MXN)", "Visitas al sitio", "Publicaciones",
           "Seguidores nuevos", "Tiempo de carga (s)", "Ventas (MXN)"]
columnas = [[f"S{i:02d}" for i in range(1, n + 1)], anuncios, visitas, publicaciones, seguidores, carga, ventas]

wb = Workbook()
ws = wb.active
ws.title = "Datos"
ws.append(nombres)
for fila in zip(*columnas):
    ws.append([v.item() if hasattr(v, "item") else v for v in fila])
for celda in ws[1]:
    celda.font = Font(bold=True, color="FFFFFF")
    celda.fill = PatternFill("solid", fgColor="6F1D46")
    celda.alignment = Alignment(wrap_text=True, vertical="center")
for letra, ancho in zip("ABCDEFG", [10, 18, 14, 15, 14, 14, 14]):
    ws.column_dimensions[letra].width = ancho
ws.row_dimensions[1].height = 32
ws.freeze_panes = "A2"

ayuda = wb.create_sheet("Instrucciones")
for linea in [
    "CÓMO REEMPLAZAR ESTOS DATOS POR LOS TUYOS (hoja «Datos»)",
    "1. Fila 1: los nombres de tus variables (la app usa exactamente esos nombres).",
    "2. A partir de la fila 2: una fila por observación (semana, cliente, publicación, campaña…).",
    "3. Una columna por variable. Puedes tener 2 o más: agrega o borra columnas libremente.",
    "4. Solo se analizan las columnas con números. Las de texto o fecha se ignoran.",
    "5. Sin títulos arriba de los nombres, sin celdas combinadas y sin filas de totales o promedios.",
    "6. Si falta un dato, deja la celda vacía (no escribas 0).",
    "",
    "Nota: los datos de ejemplo son SIMULADOS con fines didácticos; no son de una empresa real.",
]:
    ayuda.append([linea])
ayuda.column_dimensions["A"].width = 100
ayuda["A1"].font = Font(bold=True)

destino = Path(__file__).resolve().parent.parent / "pearson_datos_ejemplo.xlsx"
wb.save(destino)
M = np.array(columnas[1:], dtype=float)
R = np.corrcoef(M)
for i in range(len(M)):
    for j in range(i + 1, len(M)):
        print(f"{R[i, j]:+.3f}  {nombres[i + 1]}  ~  {nombres[j + 1]}")
