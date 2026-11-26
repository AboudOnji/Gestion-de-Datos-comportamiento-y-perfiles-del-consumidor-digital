"""Arma ../pearson_interactivo.html (un solo archivo, sin conexión). No editar el HTML generado a mano."""
import base64
from pathlib import Path

aqui = Path(__file__).resolve().parent
clase = aqui.parent
vendor = clase.parent.parent / "libro-consumidor-digital/matlab/utils/apps/vendor"
html = (aqui / "plantilla.html").read_text(encoding="utf-8")
partes = {
    "/*__XLSX__*/": (vendor / "xlsx.full.min.js").read_text(encoding="utf-8").replace("</script", "<\\/script"),
    "/*__EJEMPLO__*/": base64.b64encode((clase / "pearson_datos_ejemplo.xlsx").read_bytes()).decode(),
    "/*__PEARSON__*/": (aqui / "pearson.js").read_text(encoding="utf-8"),
    "/*__APP__*/": (aqui / "app.js").read_text(encoding="utf-8"),
}
for marca, texto in partes.items():
    assert html.count(marca) == 1, marca
    html = html.replace(marca, texto)
salida = clase / "pearson_interactivo.html"
salida.write_text(html, encoding="utf-8")
print(salida.name, round(salida.stat().st_size / 1024), "KB")
