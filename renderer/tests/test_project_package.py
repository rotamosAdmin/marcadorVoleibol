import json
import shutil
import struct
import warnings
import zipfile

import pytest

from conftest import FIXTURES
from volleyscore_renderer.errors import RendererError
from volleyscore_renderer.project_package import (
    Closing,
    Intro,
    IntroScreen,
    Layer,
    OverlayState,
    SponsorTicker,
    read_package,
)

FRAME = "overlay/frames/0001.svg"
PNG = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
)
WIDTH, HEIGHT = 315, 234


def svg(content="", attributes=""):
    size = f'width="{WIDTH}" height="{HEIGHT}"'
    return f'<svg xmlns="http://www.w3.org/2000/svg" {size} {attributes}>{content}</svg>'


def error_of(path, **options):
    with pytest.raises(RendererError) as caught:
        read_package(path, **options)
    return str(caught.value)


# --- Contract with the interface ---


def test_reads_the_package_exported_by_the_web():
    package = read_package(FIXTURES / "match.zip")

    with zipfile.ZipFile(FIXTURES / "match.zip") as source:
        assert package.name == json.loads(source.read("project.json"))["match"]["name"]
        frames = {name: source.read(name).decode() for name in source.namelist() if name.endswith(".svg")}
    assert package.frames == frames
    assert (package.width, package.height, package.scale) == (WIDTH, HEIGHT, 1.25)
    assert (package.anchor, package.offset_x, package.offset_y) == ("bottom-right", 2.5, 5)
    assert package.end_ms == 55000
    assert [(state.from_ms, state.frame[-8:-4]) for state in package.states] == [
        (2000, "0001"), (10000, "0002"), (18500, "0003"), (25033, "0004"), (27000, "0005"),
        (30000, "0006"), (35000, "0007"), (40000, "0008"), (45000, "0009"), (48000, "0010"),
        (50000, "0009"),
    ]  # fmt: skip


def test_reads_a_friendly_match_with_version_4():
    # Only friendly matches use version 4; the renderer just reads the timeline.
    with zipfile.ZipFile(FIXTURES / "friendly.zip") as source:
        assert json.loads(source.read("metadata/version.json"))["schema_version"] == 4
    package = read_package(FIXTURES / "friendly.zip")
    assert [state.from_ms for state in package.states] == [2000, 6000, 10000]
    assert "FIN DEL PARTIDO" in package.frames[package.states[-1].frame]


def test_reads_a_match_that_plays_every_set_with_version_7():
    # Nothing new to read: the end of the match is already in the timeline.
    with zipfile.ZipFile(FIXTURES / "all-sets.zip") as source:
        assert json.loads(source.read("metadata/version.json"))["schema_version"] == 7
    package = read_package(FIXTURES / "all-sets.zip")
    assert [state.from_ms for state in package.states] == [2000, 6000, 10000, 14000]
    ended = ["FIN DEL PARTIDO" in package.frames[state.frame] for state in package.states]
    assert ended == [False, False, False, True]


def test_a_match_with_rotation_uses_version_8_and_shows_the_same_scoreboard():
    # `rotation.zip` is `match.zip` with shirt numbers, substitutions and a service error.
    with zipfile.ZipFile(FIXTURES / "rotation.zip") as source:
        assert json.loads(source.read("metadata/version.json"))["schema_version"] == 8
    package, plain = read_package(FIXTURES / "rotation.zip"), read_package(FIXTURES / "match.zip")
    assert package.states == plain.states
    assert package.frames == plain.frames
    assert package.end_ms == plain.end_ms


def test_without_presentation():
    assert read_package(FIXTURES / "match.zip").intro == Intro("#0f172a", ())


def test_reads_the_presentation():
    package = read_package(FIXTURES / "presentation.zip")

    with zipfile.ZipFile(FIXTURES / "presentation.zip") as source:
        screens = [source.read(f"overlay/intro/000{number}.svg").decode() for number in (1, 2)]
    assert package.intro == Intro("#0f172a", (IntroScreen(screens[0], 3000), IntroScreen(screens[1], 4000)))
    assert package.intro.duration_ms == 7000
    assert "Con presentación" in screens[0]
    assert "Lucía &lt;Pérez&gt; &amp; Co." in screens[1]


def test_reads_the_cover_over_the_video_with_version_5():
    with zipfile.ZipFile(FIXTURES / "cover-over.zip") as source:
        assert json.loads(source.read("metadata/version.json"))["schema_version"] == 5
        layer = source.read("overlay/layers/0001.svg").decode()
        # Its pictures are embedded in the SVG; those of `assets/cover/` are only for the web.
        assert "PORTADA" in layer
    package = read_package(FIXTURES / "cover-over.zip")
    assert package.intro == Intro("#0f172a", ())
    assert package.layers == (Layer(layer, 40_000, 48_000, 500),)
    # The scoreboard is hidden while the cover is over the video.
    hidden = [(state.from_ms, state.frame) for state in package.states][-4:]
    assert hidden == [(35000, "overlay/frames/0007.svg"), (40000, None), (48000, "overlay/frames/0008.svg"),
                      (50000, "overlay/frames/0009.svg")]  # fmt: skip
    assert None not in package.frames


def test_reads_the_sponsor_pieces_with_version_6():
    with zipfile.ZipFile(FIXTURES / "sponsors.zip") as source:
        assert json.loads(source.read("metadata/version.json"))["schema_version"] == 6
        svgs = {n: source.read(f"overlay/sponsors/{n:04}.svg").decode() for n in range(1, 9)}
    package = read_package(FIXTURES / "sponsors.zip")
    ticker, fixed, carousel, bumper, breaks = package.sponsors
    assert ticker == SponsorTicker(
        strip=svgs[1], width=510, height=80, edge="bottom", speed=1 / 12, color="#0f172a", opacity=0.8,
        intervals=((60_000, 70_000), (120_000, None)),
    )  # fmt: skip
    assert (fixed.width, fixed.height, fixed.scale, fixed.fade_ms) == (200, 100, 1, 0)
    assert (fixed.anchor, fixed.offset_x, fixed.offset_y) == ("top-right", 2, 4)
    assert fixed.states == (OverlayState(0, "overlay/sponsors/0002.svg"),)
    assert list(carousel.frames.values()) == [svgs[3], svgs[4]] and carousel.fade_ms == 500
    assert [state.from_ms for state in carousel.states] == [5000, 15000, 25000, 35000, 40000]
    assert carousel.states[-1].frame is None
    assert list(bumper.frames.values()) == [svgs[5], svgs[6]]
    assert list(breaks.frames.values()) == [svgs[7]]
    assert package.closing == Closing(svgs[8], 3000)
    assert package.closing_ms == 3000


def test_without_sponsors():
    package = read_package(FIXTURES / "match.zip")
    assert (package.sponsors, package.closing, package.closing_ms) == ((), None, 0)


def test_without_layers():
    assert read_package(FIXTURES / "presentation.zip").layers == ()


def test_transparent_screen(make_package):
    intro = INTRO | {"screens": [{"frame": SCREEN, "durationMs": 3000, "transparent": True}]}
    package = read_package(make_package(timeline={"intro": intro}, base="presentation.zip"))
    assert package.intro.screens[0].transparent
    assert not read_package(FIXTURES / "presentation.zip").intro.screens[0].transparent


def test_package_of_version_1():
    message = error_of(FIXTURES / "match-v1.zip")

    assert "versión antigua" in message
    assert "Vuelve a intentarlo" in message


def test_explains_what_is_missing_in_an_incomplete_project():
    message = error_of(FIXTURES / "incomplete.zip")

    assert "Complétalo" in message
    assert "- 1 evento no tiene tiempo: n.º 3 (Punto)." in message
    assert "- 1 evento tiene un tiempo negativo: n.º 1 (Inicio de set, -00:00.500)." in message


def test_path_with_special_characters(tmp_path):
    folder = tmp_path / "Temporada 26" / "Peñón"
    folder.mkdir(parents=True)
    read_package(shutil.copy(FIXTURES / "match.zip", folder / "Año ó.zip"))


# --- Invalid packages ---


@pytest.mark.parametrize("content", [b"", b"not a zip", b"PK\x03\x04"])
def test_not_a_zip(tmp_path, content):
    path = tmp_path / "bad.zip"
    path.write_bytes(content)
    assert "no es un ZIP" in error_of(path)


def test_missing_file_or_folder(tmp_path):
    assert "No se encuentra" in error_of(tmp_path / "missing.zip")
    assert "No se ha podido abrir" in error_of(tmp_path)


def test_truncated_or_altered_at_any_point_never_crashes(tmp_path):
    original = (FIXTURES / "match.zip").read_bytes()
    path = tmp_path / "bad.zip"
    rejected = 0
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for at in range(0, len(original), 23):
            path.write_bytes(original[:at])
            error_of(path)
            path.write_bytes(original[:at] + bytes([original[at] ^ 0xFF]) + original[at + 1 :])
            try:
                read_package(path)
            except RendererError:
                rejected += 1
    # Some bytes, such as dates, do not matter.
    assert rejected > len(original) / 23 / 2


@pytest.mark.parametrize(
    "name",
    ["metadata/version.json", "project.json", "design/scoreboard.json", "overlay/timeline.json", FRAME],
)
def test_missing_entry(make_package, name):
    assert f"falta el archivo {name}" in error_of(make_package({name: None}))


@pytest.mark.parametrize("content", [b"{", b"\xff", b"[]", b"null", b"[" * 100_000, b"9" * 10_000])
def test_invalid_json(make_package, content):
    assert "no es válido" in error_of(make_package({"overlay/timeline.json": content}))


@pytest.mark.parametrize("version, expected", [
    (9, "Actualiza el programa"),
    (2, "Vuelve a intentarlo"),
    (0, "Vuelve a intentarlo"),
    (None, "Vuelve a intentarlo"),
    (True, "Vuelve a intentarlo"),
    ("1", "Vuelve a intentarlo"),
])  # fmt: skip
def test_unsupported_version(make_package, version, expected):
    # A newer package may have nothing else that we know.
    path = make_package({
        "metadata/version.json": json.dumps({"schema_version": version}), "project.json": None,
    })  # fmt: skip
    assert expected in error_of(path)


@pytest.mark.parametrize("name", ["project.json", "design/scoreboard.json"])
def test_edited_by_hand(make_package, name):
    with zipfile.ZipFile(FIXTURES / "match.zip") as source:
        content = source.read(name)
    assert "no corresponde al proyecto" in error_of(make_package({name: content + b" "}))


STATE = {"fromMs": 0, "frame": FRAME}


@pytest.mark.parametrize("timeline", [
    {"renderable": "yes"},
    {"renderable": False, "problems": [1]},
    {"size": {"width": 0, "height": HEIGHT}},
    {"size": {"width": True, "height": HEIGHT}},
    {"position": {"anchor": "bottom", "offsetX": 0, "offsetY": 0}},
    {"position": {"anchor": "top-left", "offsetX": -1, "offsetY": 0}},
    {"position": {"anchor": "top-left", "offsetX": 0, "offsetY": 100.5}},
    {"position": {"anchor": "top-left", "marginX": 0, "marginY": 0}},
    {"scale": 0},
    {"scale": float("nan")},
    {"scale": float("inf")},
    {"states": []},
    {"states": {}},
    {"states": [STATE, STATE]},
    {"states": [STATE | {"fromMs": -1}]},
    {"states": [STATE | {"fromMs": 1.5}]},
    {"states": [STATE | {"fromMs": None}]},
    {"states": [STATE | {"frame": "project.json"}]},
    {"states": [STATE | {"frame": "overlay/frames/../../0001.svg"}]},
    {"endMs": 50000},
    {"endMs": "55000"},
    {"sources": None},
])  # fmt: skip
def test_invalid_timeline(make_package, timeline):
    assert "overlay/timeline.json del proyecto no es válido" in error_of(make_package(timeline=timeline))


SCREEN = "overlay/intro/0001.svg"
INTRO = {"background": "#000000", "screens": [{"frame": SCREEN, "durationMs": 3000}]}


@pytest.mark.parametrize("intro", [
    None,
    {},
    INTRO | {"background": "black"},
    INTRO | {"background": None},
    INTRO | {"screens": None},
    INTRO | {"screens": [{"frame": SCREEN}]},
    INTRO | {"screens": [{"frame": SCREEN, "durationMs": 0}]},
    INTRO | {"screens": [{"frame": SCREEN, "durationMs": 30001}]},
    INTRO | {"screens": [{"frame": SCREEN, "durationMs": 3000.5}]},
    INTRO | {"screens": [{"frame": "overlay/frames/0001.svg", "durationMs": 3000}]},
    INTRO | {"screens": [{"frame": "overlay/intro/../../project.json", "durationMs": 3000}]},
    INTRO | {"screens": [{"frame": SCREEN, "durationMs": 3000}] * 2},
])  # fmt: skip
def test_invalid_intro(make_package, intro):
    path = make_package(timeline={"intro": intro}, base="presentation.zip")
    assert "overlay/timeline.json del proyecto no es válido" in error_of(path)


LAYER_NAME = "overlay/layers/0001.svg"
LAYER = {"frame": LAYER_NAME, "fromMs": 40000, "toMs": 48000, "fadeMs": 500}


@pytest.mark.parametrize("layers", [
    None,
    {},
    [LAYER | {"frame": "overlay/intro/0001.svg"}],
    [LAYER | {"frame": "overlay/layers/../../project.json"}],
    [LAYER] * 2,
    [LAYER | {"fromMs": -1}],
    [LAYER | {"toMs": 40000}],
    [LAYER | {"toMs": 70001}],
    [LAYER | {"fadeMs": 4001}],
    [LAYER | {"fadeMs": None}],
])  # fmt: skip
def test_invalid_layers(make_package, layers):
    path = make_package(timeline={"layers": layers}, base="cover-over.zip")
    assert "overlay/timeline.json del proyecto no es válido" in error_of(path)


@pytest.mark.parametrize("transparent", [None, "true", 1])
def test_invalid_transparent_screen(make_package, transparent):
    intro = INTRO | {"screens": [{"frame": SCREEN, "durationMs": 3000, "transparent": transparent}]}
    path = make_package(timeline={"intro": intro}, base="presentation.zip")
    assert "overlay/timeline.json del proyecto no es válido" in error_of(path)


SPONSOR = "overlay/sponsors/0002.svg"
FRAMES_PIECE = {
    "kind": "frames", "size": {"width": 200, "height": 100}, "fadeMs": 500,
    "position": {"anchor": "top-right", "offsetX": 2, "offsetY": 4},
    "states": [{"fromMs": 0, "frame": SPONSOR}],
}  # fmt: skip
TICKER = {
    "kind": "ticker", "strip": "overlay/sponsors/0001.svg", "size": {"width": 510, "height": 80},
    "edge": "top", "speed": 0.1, "background": {"color": "#000000", "opacity": 0},
    "intervals": [{"fromMs": 0, "toMs": 1000}, {"fromMs": 1000, "toMs": None}],
}  # fmt: skip


def test_accepts_the_limits_of_the_pieces(make_package):
    pieces = [FRAMES_PIECE, TICKER] * 4
    package = read_package(make_package(timeline={"sponsors": {"pieces": pieces}}, base="sponsors.zip"))
    assert len(package.sponsors) == 8
    assert package.sponsors[1].intervals == ((0, 1000), (1000, None))


@pytest.mark.parametrize("pieces", [
    None,
    {},
    [],
    [FRAMES_PIECE] * 9,
    [FRAMES_PIECE | {"kind": "video"}],
    [FRAMES_PIECE | {"size": {"width": 0, "height": 100}}],
    [FRAMES_PIECE | {"size": {"width": 100_001, "height": 100}}],
    [FRAMES_PIECE | {"position": {"anchor": "bottom", "offsetX": 0, "offsetY": 0}}],
    [FRAMES_PIECE | {"position": {"anchor": "top-left", "offsetX": 101, "offsetY": 0}}],
    [FRAMES_PIECE | {"fadeMs": -1}],
    [FRAMES_PIECE | {"fadeMs": 5001}],
    [FRAMES_PIECE | {"states": []}],
    [FRAMES_PIECE | {"states": [{"fromMs": 0, "frame": SPONSOR}] * 2}],
    [FRAMES_PIECE | {"states": [{"fromMs": 0, "frame": "overlay/frames/0001.svg"}]}],
    [FRAMES_PIECE | {"states": [{"fromMs": 0, "frame": "overlay/sponsors/../../project.json"}]}],
    [TICKER | {"strip": "overlay/frames/0001.svg"}],
    [TICKER | {"size": {"width": 510, "height": 1081}}],
    [TICKER | {"edge": "left"}],
    [TICKER | {"speed": 0}],
    [TICKER | {"speed": float("nan")}],
    [TICKER | {"background": {"color": "red", "opacity": 1}}],
    [TICKER | {"background": {"color": "#000000", "opacity": 1.1}}],
    [TICKER | {"intervals": []}],
    [TICKER | {"intervals": [{"fromMs": 1000, "toMs": 1000}]}],
    [TICKER | {"intervals": [{"fromMs": 0, "toMs": 2000}, {"fromMs": 1999, "toMs": 3000}]}],
    [TICKER | {"intervals": [{"fromMs": 0, "toMs": None}, {"fromMs": 5000, "toMs": 6000}]}],
])  # fmt: skip
def test_invalid_sponsors(make_package, pieces):
    path = make_package(timeline={"sponsors": {"pieces": pieces}}, base="sponsors.zip")
    assert "overlay/timeline.json del proyecto no es válido" in error_of(path)


CLOSING = {"frame": "overlay/sponsors/0008.svg", "durationMs": 3000}


@pytest.mark.parametrize("closing", [
    None,
    {},
    CLOSING | {"durationMs": 0},
    CLOSING | {"durationMs": 30_001},
    CLOSING | {"frame": "overlay/intro/0001.svg"},
])  # fmt: skip
def test_invalid_closing(make_package, closing):
    path = make_package(timeline={"closing": closing}, base="sponsors.zip")
    assert "overlay/timeline.json del proyecto no es válido" in error_of(path)


# The strip, an image of a piece and the closing screen.
@pytest.mark.parametrize("number", [1, 3, 8])
def test_missing_or_unsafe_sponsor_image(make_package, number):
    name = f"overlay/sponsors/{number:04}.svg"
    assert f"falta el archivo {name}" in error_of(make_package({name: None}, base="sponsors.zip"))
    # Of another size.
    assert f"La imagen {name}" in error_of(make_package({name: svg()}, base="sponsors.zip"))


def test_missing_or_unsafe_layer(make_package):
    missing = make_package({LAYER_NAME: None}, base="cover-over.zip")
    assert f"falta el archivo {LAYER_NAME}" in error_of(missing)
    unsafe = make_package({LAYER_NAME: svg()}, base="cover-over.zip")
    assert f"La imagen {LAYER_NAME}" in error_of(unsafe)


def test_missing_screen(make_package):
    path = make_package({SCREEN: None}, base="presentation.zip")
    assert f"falta el archivo {SCREEN}" in error_of(path)


@pytest.mark.parametrize("content", [
    svg(),
    svg().replace(f'width="{WIDTH}" height="{HEIGHT}"', 'width="1920" height="1080"')
    .replace("</svg>", "<script>1</script></svg>"),
])  # fmt: skip
def test_rejects_unsafe_or_wrong_sized_screens(make_package, content):
    path = make_package({SCREEN: content}, base="presentation.zip")
    assert f"La imagen {SCREEN}" in error_of(path)


def test_no_end(make_package):
    assert read_package(make_package(timeline={"endMs": None})).end_ms is None


# --- Safety ---


def test_malicious_paths_write_nothing(make_package, tmp_path):
    path = make_package({"../../evil.txt": "x", "/evil.txt": "x", "C:\\evil.txt": "x"})
    before = sorted(tmp_path.parent.parent.rglob("*"))

    read_package(path)

    assert sorted(tmp_path.parent.parent.rglob("*")) == before


def test_too_big(make_package):
    path = make_package()
    assert "ocupa demasiado" in error_of(path, max_bytes=10_000)


def test_bomb_that_declares_a_small_size(make_package):
    path = make_package({FRAME: b" " * 50_000_000})
    content = path.read_bytes()
    size = struct.pack("<I", 50_000_000)
    assert content.count(size) == 2
    path.write_bytes(content.replace(size, struct.pack("<I", 100)))
    assert "dañado" in error_of(path)


def test_repeated_names(make_package):
    path = make_package()
    with pytest.warns(UserWarning), zipfile.ZipFile(path, "a") as archive:
        archive.writestr(FRAME, svg())
    assert "nombres repetidos" in error_of(path)


def test_encrypted(make_package):
    path = make_package()
    content = bytearray(path.read_bytes())
    at = content.find(b"PK\x01\x02")
    content[at + 8] |= 1
    path.write_bytes(content)
    assert "contraseña" in error_of(path)


@pytest.mark.parametrize("content", [
    svg("<g opacity='0.5'><rect x='0' y='0' width='9' height='9' rx='1' fill='none' stroke='#000000'/></g>"),
    svg("<text x='1' y='2' font-family='Inter'>A &amp; B url(x) &lt;!DOCTYPE</text>"),
    svg(f'<image x="0" y="0" width="9" height="9" href="{PNG}"/>'),
    svg(f'<image x="0" y="0" width="9" height="9" href="{PNG}" preserveAspectRatio="xMidYMid slice"/>'),
    # A picture that fills the cover: 1920 x 1080 pixels.
    svg("<image href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAB4AAAAQ4CAYAAAA='/>"),
    svg('<defs><linearGradient id="cover-background" x1="0" y1="0.5" x2="1" y2="0.5">'
        '<stop offset="0" stop-color="#000000"/><stop offset="1" stop-color="#ffffff"/></linearGradient>'
        '</defs><rect x="0" y="0" width="9" height="9" fill="url(#cover-background)"/>'),
])  # fmt: skip
def test_accepts_the_svg_that_the_web_draws(make_package, content):
    assert read_package(make_package({FRAME: content})).frames[FRAME] == content


def nested(levels: int) -> str:
    """A drawing of that many levels, counting the root."""
    groups = levels - 2
    return svg("<g>" * groups + "<rect x='0' y='0' width='9' height='9'/>" + "</g>" * groups)


def test_accepts_16_levels(make_package):
    content = nested(16)
    assert read_package(make_package({FRAME: content})).frames[FRAME] == content


def test_rejects_a_drawing_with_too_many_levels(make_package):
    message = error_of(make_package({FRAME: nested(60)}))
    assert "La imagen overlay/frames/0001.svg del proyecto tiene demasiados niveles" in message
    assert "demasiados niveles" in error_of(make_package({FRAME: nested(17)}))


@pytest.mark.parametrize("href", [
    "file:///C:/Users/secret.png", "C:\\secret.png", "secret.png", "../secret.png", "//host/share/a.png",
    "https://example.com/a.png", "", "data:image/svg+xml;base64,PHN2Zy8+", PNG + "\n",
])  # fmt: skip
def test_rejects_external_images(make_package, href):
    path = make_package({FRAME: svg(f'<image href="{href}"/>')})
    assert "La imagen overlay/frames/0001.svg" in error_of(path)


@pytest.mark.parametrize("content", [
    "",
    "<svg",
    "<svg/>",
    svg().replace("svg", "rect"),
    svg().replace(str(WIDTH), "9999"),
    '<!DOCTYPE svg [<!ENTITY a SYSTEM "file:///C:/secret">]>' + svg("<text>&a;</text>"),
    '<?xml-stylesheet href="https://example.com/a.css"?>' + svg(),
    svg("<style>@import 'https://example.com/a.css';</style>"),
    svg("<script>1</script>"),
    svg("<use href='#a'/>"),
    svg("<foreignObject/>"),
    svg("<feImage href='a.png'/>"),
    svg("<x:image xmlns:x='http://example.com'/>"),
    svg(f"<image xmlns:xlink='http://www.w3.org/1999/xlink' xlink:href='{PNG}'/>"),
    svg(f"<rect href='{PNG}'/>"),
    svg("<rect fill='URL(https://example.com)'/>"),
    # References to anything but a gradient of the same drawing.
    svg("<rect fill='url(#g)'/>"),
    svg("<defs><linearGradient id='g'/></defs><rect stroke='url(#g)'/>"),
    svg("<defs><linearGradient id='g'/></defs><text fill='url(#g)'>A</text>"),
    svg("<defs><linearGradient id='g'/></defs><rect fill='url(#g) url(https://example.com)'/>"),
    svg("<defs><linearGradient id='g' href='https://example.com/a.svg#h'/></defs>"),
    svg("<defs><g id='g'/></defs><rect fill='url(#g)'/>"),
    svg("<rect style='fill:red'/>"),
    svg("<rect filter='x'/>"),
    svg("<rect onclick='x'/>"),
    # An SVG that says it is a PNG.
    svg("<image href='data:image/png;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4='/>"),
    # A PNG of 1921 x 1 pixels, larger than any picture of the cover.
    svg("<image href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAB4EAAAABCAYAAAA='/>"),
    # A PNG of 65536 x 65536 pixels.
    svg("<image href='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgABAAAAAQAACAYAAAA='/>"),
    svg().encode("utf-16"),
])  # fmt: skip
def test_rejects_any_other_svg(make_package, content):
    assert "overlay/frames/0001.svg" in error_of(make_package({FRAME: content}))
