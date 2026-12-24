"""Accepts only the SVG that the interface draws (D2), so that resvg never loads anything else (D9)."""

import base64
import re
import struct
import xml.etree.ElementTree as ET

from .errors import RendererError

_NAMESPACE = "{http://www.w3.org/2000/svg}"
_ELEMENTS = {"svg", "g", "rect", "text", "image", "defs", "linearGradient", "stop"}
_ATTRIBUTES = {
    "x", "y", "width", "height", "rx", "ry", "viewBox", "transform", "opacity", "fill", "stroke",
    "stroke-width", "font-family", "font-weight", "font-size", "text-anchor", "text-rendering",
    "preserveAspectRatio", "id", "x1", "y1", "x2", "y2", "offset", "stop-color",
}  # fmt: skip
_PNG_URL = re.compile(r"data:image/png;base64,([A-Za-z0-9+/]+={0,2})")
# The pictures of the cover may fill it.
_PNG_MAX_SIDE = 1920
# The only reference allowed: the fill of a rectangle with a gradient of the same drawing.
_GRADIENT_URL = re.compile(r"url\(#([\w-]+)\)")
# The interface nests 3 at most; deeper trees would only make resvg recurse.
_MAX_DEPTH = 16


def check_svg(text: str, width: int, height: int) -> None:
    """Raises `RendererError` unless the drawing is safe and has the given size."""
    # Neither appears in our drawings; they are how XML declares entities and external resources.
    if "<!" in text or "<?" in text:
        raise RendererError("contiene declaraciones no admitidas")
    try:
        root = ET.fromstring(text)
    except (ET.ParseError, ValueError) as error:
        raise RendererError("no es un SVG válido") from error
    if _depth(root) > _MAX_DEPTH:
        raise RendererError("tiene demasiados niveles")

    gradients = {element.get("id") for element in root.iter(_NAMESPACE + "linearGradient")}
    for element in root.iter():
        if element.tag not in {_NAMESPACE + name for name in _ELEMENTS}:
            raise RendererError("contiene elementos no admitidos")
        is_image = element.tag == _NAMESPACE + "image"
        for name, value in element.attrib.items():
            if is_image and name == "href":
                _check_image(value)
            elif name not in _ATTRIBUTES:
                raise RendererError("contiene atributos no admitidos")
            elif "url(" in value.lower() and not _is_gradient(element.tag, name, value, gradients):
                raise RendererError("hace referencia a un recurso externo")

    if root.tag != _NAMESPACE + "svg":
        raise RendererError("no es un SVG válido")
    if (root.get("width"), root.get("height")) != (str(width), str(height)):
        raise RendererError("no tiene el tamaño indicado")


def _depth(root: ET.Element) -> int:
    """Levels of the tree, counting the root, without recursion."""
    deepest, pending = 0, [(root, 1)]
    while pending:
        element, level = pending.pop()
        deepest = max(deepest, level)
        pending.extend((child, level + 1) for child in element)
    return deepest


def _is_gradient(tag: str, name: str, value: str, gradients: set[str | None]) -> bool:
    match = _GRADIENT_URL.fullmatch(value)
    return tag == _NAMESPACE + "rect" and name == "fill" and match is not None and match[1] in gradients


def _check_image(url: str) -> None:
    match = _PNG_URL.fullmatch(url)
    if not match:
        raise RendererError("hace referencia a un recurso externo")
    # 32 characters hold the signature and the size. The declared type may be false: resvg could take
    # the content for another SVG.
    try:
        header = base64.b64decode(match[1][:32])
    except ValueError:
        header = b""
    if len(header) < 24 or not header.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RendererError("contiene una imagen no válida")
    if max(struct.unpack(">II", header[16:24])) > _PNG_MAX_SIDE:
        raise RendererError("contiene una imagen demasiado grande")
