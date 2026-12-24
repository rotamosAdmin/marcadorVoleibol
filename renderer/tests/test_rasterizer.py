import io
import sys

import pytest
from PIL import Image

from conftest import FIXTURES
from overlay_samples import svg
from volleyscore_renderer import rasterizer
from volleyscore_renderer.errors import RendererError
from volleyscore_renderer.project_package import read_package
from volleyscore_renderer.rasterizer import rasterize, transparent


def draw(text, width, height):
    image = Image.open(io.BytesIO(rasterize(text, width, height)))
    assert image.mode == "RGBA"
    return image


@pytest.fixture
def no_fonts(monkeypatch, tmp_path):
    rasterizer._font_files.cache_clear()
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    yield
    rasterizer._font_files.cache_clear()


@pytest.mark.parametrize("size", [(315, 166), (394, 208), (105, 55), (1181, 623), (1, 1)])
def test_exact_size(size):
    for text in read_package(FIXTURES / "match.zip").frames.values():
        assert draw(text, *size).size == size


def test_opacity_and_color():
    content = '<g opacity="0.5"><rect x="0" y="0" width="10" height="10" fill="#e02040"/></g>'
    image = draw(svg(content, 20, 10), 40, 20)
    assert image.getpixel((30, 10)) == (0, 0, 0, 0)
    red, green, blue, alpha = image.getpixel((10, 10))
    assert (red, green, blue) == pytest.approx((0xE0, 0x20, 0x40), abs=2)
    assert alpha == pytest.approx(128, abs=1)


def test_no_view_box():
    text = svg('<rect x="0" y="0" width="20" height="10" fill="#ffffff"/>', 20, 10)
    image = draw(text.replace('viewBox="0 0 20 10"', ""), 40, 20)
    assert image.getpixel((39, 19)) == (255, 255, 255, 255)


@pytest.mark.parametrize("weight", [400, 700])
def test_every_font_is_included(weight):
    drawings = set()
    for family in ("Inter", "Oswald", "Barlow Condensed", "Rajdhani"):
        font = f'font-family="{family}" font-weight="{weight}" font-size="30"'
        content = f'<text x="5" y="40" {font}>Ñandú 25</text>'
        image = draw(svg(content, 200, 60), 200, 60)
        assert image.getbbox(), family
        drawings.add(image.tobytes())
    assert len(drawings) == 4


def test_system_fonts_are_not_used():
    content = '<text x="5" y="40" font-family="Arial" font-size="30">A</text>'
    assert draw(svg(content, 200, 60), 200, 60).getbbox() is None


def test_missing_fonts(no_fonts):
    with pytest.raises(RendererError, match="tipografías"):
        rasterize(svg(""), 10, 10)


def test_transparent():
    image = Image.open(io.BytesIO(transparent(30, 20)))
    assert (image.mode, image.size, image.getbbox()) == ("RGBA", (30, 20), None)
