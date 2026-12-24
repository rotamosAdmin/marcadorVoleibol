"""Compone los iconos de la aplicación instalada (192 y 512 px, y el «maskable») desde IconoRotamos.png.

Necesita:  py -3.12 -m pip install pillow
Uso:  python scripts/generar-iconos.py

El logotipo no tiene más resolución que 296x327: se centra sin ampliarlo sobre el fondo del manifiesto
(D2 de `instalar-como-app`). Solo se reduce, y siempre queda dentro del 80 % central, la zona que
respeta la máscara de Android; por eso el icono de 512 px sirve también de «maskable».
"""

from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
LOGOTIPO = RAIZ / "openspec/changes/archive/2026-12-10-portada-rotamos-marcador/assets/IconoRotamos.png"
DESTINO = RAIZ / "web/public"
# El fondo claro de `--bg-canvas` en `web/src/styles/tokens.css` y el `background_color` del manifiesto.
FONDO = (0xF2, 0xF2, 0xF7, 255)
ZONA_SEGURA = 0.8


def componer(logotipo: Image.Image, lado: int) -> Image.Image:
    escala = min(1.0, lado * ZONA_SEGURA / max(logotipo.size))
    tamano = (round(logotipo.width * escala), round(logotipo.height * escala))
    reducido = logotipo.resize(tamano, Image.Resampling.LANCZOS) if escala < 1 else logotipo
    icono = Image.new("RGBA", (lado, lado), FONDO)
    icono.alpha_composite(reducido, ((lado - tamano[0]) // 2, (lado - tamano[1]) // 2))
    return icono


def main() -> None:
    logotipo = Image.open(LOGOTIPO).convert("RGBA")
    for nombre, lado in (("icon-192.png", 192), ("icon-512.png", 512), ("icon-maskable-512.png", 512)):
        componer(logotipo, lado).convert("RGB").save(DESTINO / nombre, optimize=True)
        print(DESTINO / nombre)


if __name__ == "__main__":
    main()
