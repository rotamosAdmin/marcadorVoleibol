"""Draws the SVG of the scoreboard. The only module that knows resvg (D2)."""

import base64
import re
import xml.etree.ElementTree as ET
from functools import cache
from math import ceil
from pathlib import Path

import resvg_py

from .errors import RendererError
from .install import bundled

_NAMESPACE = "http://www.w3.org/2000/svg"
_COLOR = re.compile(r"#[0-9a-fA-F]{6}")


def rasterize(svg: str, width: int, height: int) -> bytes:
    """RGBA PNG of exactly that size. The SVG must have passed `check_svg`."""
    try:
        return bytes(
            resvg_py.svg_to_bytes(
                svg_string=_resized(svg, width, height), skip_system_fonts=True, font_files=_font_files()
            )
        )
    except ValueError as error:
        raise RendererError("No se ha podido dibujar el marcador.") from error


def rasterize_screen(svg: str, width: int, height: int, background: str | None) -> bytes:
    """PNG of that size, with the drawing as large as fits, centered, over `background` (F1). Without it,
    transparent around the drawing and where it does not paint (P3, P4)."""
    if background is not None and not _COLOR.fullmatch(background):
        raise RendererError("No se ha podido dibujar la presentación.")
    screen = ET.fromstring(svg)
    design_width, design_height = float(screen.get("width")), float(screen.get("height"))
    if "viewBox" not in screen.attrib:
        screen.set("viewBox", f"0 0 {screen.get('width')} {screen.get('height')}")
    factor = min(width / design_width, height / design_height)
    fitted_width, fitted_height = design_width * factor, design_height * factor
    screen.set("x", f"{(width - fitted_width) / 2:g}")
    screen.set("y", f"{(height - fitted_height) / 2:g}")
    screen.set("width", f"{fitted_width:g}")
    screen.set("height", f"{fitted_height:g}")
    page = ET.Element(f"{{{_NAMESPACE}}}svg", width=str(width), height=str(height))
    if background is not None:
        ET.SubElement(page, f"{{{_NAMESPACE}}}rect", width=str(width), height=str(height), fill=background)
    page.append(screen)
    ET.register_namespace("", _NAMESPACE)
    return rasterize(ET.tostring(page, encoding="unicode"), width, height)


def rasterize_strip(
    svg: str, period: float, width: int, height: int, top: int, color: str, opacity: float
) -> bytes:
    """PNG with the strip repeated every `period` pixels until it fills `width`, over a band of that color,
    and with `top` transparent rows above."""
    if not _COLOR.fullmatch(color):
        raise RendererError("No se ha podido dibujar la barra de patrocinadores.")
    strip = ET.fromstring(svg)
    if "viewBox" not in strip.attrib:
        strip.set("viewBox", f"0 0 {strip.get('width')} {strip.get('height')}")
    # The height is rounded to whole pixels and the width is not.
    strip.set("preserveAspectRatio", "none")
    strip.set("y", str(top))
    strip.set("width", f"{period:.12g}")
    strip.set("height", str(height))
    page = ET.Element(f"{{{_NAMESPACE}}}svg", width=str(width), height=str(height + top))
    band = {"y": str(top), "width": str(width), "height": str(height), "fill": color}
    ET.SubElement(page, f"{{{_NAMESPACE}}}rect", band, opacity=f"{opacity:g}")
    group = ET.SubElement(page, f"{{{_NAMESPACE}}}g", id="volleyscore-strip")
    group.append(strip)
    for number in range(1, ceil(width / period)):
        position = f"{number * period:.12g}"
        ET.SubElement(page, f"{{{_NAMESPACE}}}use", href="#volleyscore-strip", x=position)
    ET.register_namespace("", _NAMESPACE)
    return rasterize(ET.tostring(page, encoding="unicode"), width, height + top)


def mixed(first: bytes, second: bytes, share: float, width: int, height: int) -> bytes:
    """Between two PNG of that size, with that share of the second one. What is opaque in both stays opaque,
    unlike with one fading over the other."""
    area = f'x="0" y="0" width="{width}" height="{height}"'
    return rasterize(
        f'<svg xmlns="{_NAMESPACE}" width="{width}" height="{height}"><defs>'
        f'<filter id="mix" filterUnits="userSpaceOnUse" {area} color-interpolation-filters="sRGB">'
        f'<feImage {area} href="{_png_url(second)}" result="second"/>'
        f'<feComposite in="SourceGraphic" in2="second" operator="arithmetic" k1="0" k2="{1 - share:g}" '
        f'k3="{share:g}" k4="0"/></filter></defs>'
        f'<g filter="url(#mix)"><image {area} href="{_png_url(first)}"/></g></svg>',
        width,
        height,
    )


def _png_url(png: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")


def transparent(width: int, height: int) -> bytes:
    return rasterize(f'<svg xmlns="{_NAMESPACE}" width="1" height="1"/>', width, height)


def _resized(svg: str, width: int, height: int) -> str:
    """In the attributes: the parameters of resvg_py may be one pixel off (D2)."""
    root = ET.fromstring(svg)
    if "viewBox" not in root.attrib:
        root.set("viewBox", f"0 0 {root.get('width')} {root.get('height')}")
    root.set("width", str(width))
    root.set("height", str(height))
    ET.register_namespace("", _NAMESPACE)
    return ET.tostring(root, encoding="unicode")


@cache
def _font_files() -> list[str]:
    root = bundled(".") or Path(__file__).resolve().parents[3]
    files = [str(path) for path in sorted((root / "fonts").rglob("*.ttf"))]
    if not files:
        # resvg would leave out the texts without saying so.
        raise RendererError("Faltan las tipografías del marcador. Vuelve a descargar Marcador.")
    return files
