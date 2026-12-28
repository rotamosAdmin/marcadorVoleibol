"""Light and color of the recording (`image-adjustments`): the formula, the same one in FFmpeg, and that only
the recording changes."""

import json
import subprocess
from pathlib import Path

import pytest
from PIL import Image

from conftest import FIXTURES
from overlay_samples import make_project, screen, svg
from test_render_job import audio_packets, instants, streams, tone
from volleyscore_renderer.composition import mp4_args
from volleyscore_renderer.image_adjustments import (
    NO_ADJUSTMENTS,
    ImageAdjustments,
    adjust,
    lut_filter,
    parse_adjustments,
)
from volleyscore_renderer.overlay import composition_filter, prepare_overlay
from volleyscore_renderer.project_package import (
    Closing,
    Intro,
    IntroScreen,
    Layer,
    OverlayState,
    SponsorFrames,
)
from volleyscore_renderer.render_job import RenderJob, render
from volleyscore_renderer.size_limit import BALANCED, HIGH, SizeLimit
from volleyscore_renderer.video_info import probe_video

CASES = json.loads((FIXTURES / "image-adjustments.json").read_text(encoding="utf-8"))
NAMES = ("brightness", "contrast", "shadows", "saturation", "temperature")
STRONG = ImageAdjustments(brightness=40, contrast=20, shadows=30, saturation=50, temperature=30)


# --- The values ---


def test_nothing_to_adjust():
    assert not NO_ADJUSTMENTS and parse_adjustments(None) == parse_adjustments({}) == NO_ADJUSTMENTS
    assert all(ImageAdjustments(**{name: 1}) for name in NAMES)


def test_what_is_missing_is_0():
    assert parse_adjustments({"shadows": -100}) == ImageAdjustments(shadows=-100)
    assert parse_adjustments(STRONG.details()) == STRONG


@pytest.mark.parametrize("value", [
    {"brightness": 101}, {"contrast": -101}, {"shadows": 1.5}, {"saturation": "3"}, {"temperature": True},
    {"brightness": None}, {"sharpness": 3}, {3: 3}, [], "30", 30, False,
])  # fmt: skip
def test_values_that_are_not_valid(value):
    with pytest.raises(ValueError):
        parse_adjustments(value)


# --- The formula ---


def table(adjustments):
    """What becomes of the 256 values of each channel."""
    return [adjust(adjustments, value, value, value) for value in range(256)]


def test_0_changes_nothing():
    assert table(NO_ADJUSTMENTS) == [(value,) * 3 for value in range(256)]


def test_each_one_only_changes_its_channels():
    for name in NAMES:
        for (y, u, v), value in zip(table(ImageAdjustments(**{name: 60})), range(256), strict=True):
            if name in ("saturation", "temperature"):
                assert y == value
            else:
                assert u == v == value


def test_the_light_never_goes_down():
    limits = (-100, -50, 0, 50, 100)
    for brightness in limits:
        for contrast in limits:
            for shadows in range(-100, 101, 10):
                light = [y for y, _, _ in table(ImageAdjustments(brightness, contrast, shadows))]
                if any((brightness, contrast, shadows)):
                    assert light == sorted(light) and light[0] >= 16 and light[-1] <= 235


@pytest.mark.parametrize("name", ["brightness", "shadows"])
@pytest.mark.parametrize("value", [-100, 100])
def test_black_and_white_stay(name, value):
    adjustments = ImageAdjustments(**{name: value})
    assert [adjust(adjustments, y, 128, 128)[0] for y in (16, 235)] == [16, 235]
    # The middle moves to its side.
    assert (adjust(adjustments, 70, 128, 128)[0] > 70) == (value > 0)


def test_by_hand():
    # Half the light, with 0.5 ^ (2 ^ -0.8) = 0.6716.
    assert adjust(ImageAdjustments(brightness=100), 126, 128, 128)[0] == 163
    assert adjust(ImageAdjustments(contrast=100), 180, 128, 128)[0] == 207
    assert adjust(ImageAdjustments(saturation=-100), 90, 30, 200) == (90, 128, 128)
    assert adjust(ImageAdjustments(temperature=100), 90, 128, 128) == (90, 116, 136)


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["name"])
def test_shared_cases(case):
    adjustments = parse_adjustments(case["adjustments"])
    assert [list(adjust(adjustments, *value)) for value in case["input"]] == case["expected"]


@pytest.mark.parametrize("adjustments", [
    *(parse_adjustments(case["adjustments"]) for case in CASES), STRONG, ImageAdjustments(contrast=-37),
])  # fmt: skip
def test_ffmpeg_calculates_the_same(tools, adjustments):
    """The 256 values of the three channels."""
    planes = b"".join(bytes(value for value in range(256) for _ in range(4)) for _ in range(3))
    # 4:4:4, so that each channel has them all.
    done = subprocess.run(
        [tools.ffmpeg, "-v", "error", "-f", "rawvideo", "-pix_fmt", "yuv444p", "-s", "32x32", "-i", "-",
         "-vf", lut_filter(adjustments), "-f", "rawvideo", "-"],
        input=planes, check=True, capture_output=True, timeout=60,
    )  # fmt: skip
    seen = [tuple(done.stdout[plane * 1024 + value * 4] for plane in range(3)) for value in range(256)]
    assert seen == table(adjustments)


# --- In the video ---


@pytest.fixture
def folder(tmp_path):
    folder = tmp_path / "overlay"
    folder.mkdir()
    return folder


def test_without_adjustments_the_command_does_not_change(make_video, tools, folder, tmp_path):
    video = probe_video(make_video("a.mp4"), tools)
    overlay = prepare_overlay(make_project([0]), video, folder)
    args = mp4_args(video, overlay, BALANCED, tmp_path / "out.mp4")
    assert args == mp4_args(video, overlay, BALANCED, tmp_path / "out.mp4", image=ImageAdjustments())
    assert args[args.index("-filter_complex") + 1] == (
        "[0:0]settb=1/90000[base];[1:v]format=rgba[scoreboard];"
        "[base][scoreboard]overlay=0:0:format=yuv420:shortest=1:eof_action=repeat[out]"
    )


def test_only_in_the_chain_of_the_recording(make_video, tools, folder):
    video = probe_video(make_video("a.mp4", size="640x360"), tools)
    overlay = prepare_overlay(make_project([0]), video, folder)
    size = (320, 180)
    before = composition_filter(video, overlay, size=size)
    after = composition_filter(video, overlay, size=size, image=STRONG)
    added = f",scale=out_range=tv,format=yuv420p,{lut_filter(STRONG)}"
    assert after == before.replace("setsar=1", "setsar=1" + added)


# 4 bands of the recording, away from what goes over it.
BANDS = [(0x30, 0x60, 0xA0), (0xC0, 0x80, 0x40), (0x30, 0x30, 0x30), (0xB0, 0xB0, 0xB0)]
WIDTH, HEIGHT = 1280, 720
RED, GREEN, WHITE, PURPLE = "#e02040", "#20a040", "#f0f0f0", "#8040c0"


def picture_of_bands(path: Path) -> Path:
    image = Image.new("RGB", (WIDTH, HEIGHT))
    for number, color in enumerate(BANDS):
        image.paste(color, (number * 320, 0, (number + 1) * 320, HEIGHT))
    image.save(path)
    return path


FORMATS = {
    "8 bits": ("yuv420p", "bt709", "tv"),
    "full range": ("yuvj420p", "bt709", "pc"),
    "10 bits": ("yuv420p10le", "bt709", "tv"),
    "10 bits, full range": ("yuv420p10le", "bt709", "pc"),
    "4:2:2": ("yuv422p10le", "bt709", "tv"),
    "SD colors": ("yuv420p", "smpte170m", "tv"),
}


@pytest.fixture
def make_bands(tools, tmp_path):
    def make(name="8 bits", *, inputs=()):
        pixels, matrix, color_range = FORMATS[name]
        path = tmp_path / "bands.mkv"
        still = picture_of_bands(tmp_path / "bands.png")
        subprocess.run(
            [tools.ffmpeg, "-v", "error", "-loop", "1", "-framerate", "25", "-t", "2", "-i", still, *inputs,
             "-vf", f"scale=out_color_matrix={matrix}:out_range={color_range},format={pixels},"
             f"setparams=colorspace={matrix}:range={color_range}",
             "-colorspace", matrix, "-color_range", color_range, "-c:v", "libx264", "-qp", "0", path],
            check=True, stdin=subprocess.DEVNULL, timeout=60,
        )  # fmt: skip
        return path

    return make


def picture_at(tools, path, seconds, tmp_path):
    """As a player shows it: with the matrix and the range that the file says."""
    file = tmp_path / "seen.png"
    subprocess.run(
        [tools.ffmpeg, "-v", "error", "-y", "-ss", str(seconds), "-i", path, "-frames:v", "1",
         "-pix_fmt", "rgb24", file],
        check=True, stdin=subprocess.DEVNULL, timeout=60,
    )  # fmt: skip
    return Image.open(file).convert("RGB")


def rgb(color):
    return tuple(int(color[at : at + 2], 16) for at in (1, 3, 5))


WEIGHTS = {"bt709": (0.2126, 0.0722), "smpte170m": (0.299, 0.114)}


def adjusted(color, adjustments, matrix="bt709"):
    """An RGB color through the table, calculated here on its own."""
    kr, kb = WEIGHTS[matrix]
    kg = 1 - kr - kb
    r, g, b = (value / 255 for value in color)
    luma = kr * r + kg * g + kb * b
    y, u, v = (
        round(16 + 219 * luma),
        round(128 + 224 * (b - luma) / (2 - 2 * kb)),
        round(128 + 224 * (r - luma) / (2 - 2 * kr)),
    )
    y, u, v = adjust(adjustments, y, u, v)
    luma, blue, red = (y - 16) / 219, (u - 128) / 224 * (2 - 2 * kb), (v - 128) / 224 * (2 - 2 * kr)
    r, b = luma + red, luma + blue
    g = (luma - kr * r - kb * b) / kg
    return tuple(min(255, max(0, value * 255)) for value in (r, g, b))


def solid(color, width=160, height=60):
    return svg(f'<rect x="0" y="0" width="{width}" height="{height}" fill="{color}"/>', width, height)


def full_project():
    """A scoreboard, a sponsor and a cover over the recording, with a screen before it and another after."""
    name = "overlay/sponsors/0001.svg"
    sponsor = SponsorFrames(
        width=135, height=135, anchor="middle-left", offset_x=0, offset_y=0, fade_ms=0,
        states=(OverlayState(0, name),), frames={name: solid(GREEN, 135, 135)},
    )  # fmt: skip
    return make_project(
        width=160, height=60, frames={"overlay/frames/0001.svg": solid(RED)}, scale=1.5,
        intro=Intro("#000000", (IntroScreen(screen(PURPLE), 1000),)),
        closing=Closing(screen(GREEN), 1000),
        layers=(Layer(corner(WHITE), 0, 2000, 0),),
        sponsors=(sponsor,),
    )  # fmt: skip


def corner(color):
    """The bottom right corner of a full screen."""
    size = 'width="1920" height="1080"'
    rect = f'<rect x="1620" y="930" width="300" height="150" fill="{color}"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" {size}>{rect}</svg>'


# In the middle of each band, and of what goes over the recording.
RECORDING = [(160 + 320 * number, 500) for number in range(4)]
OVER = {(80, 30): RED, (45, 360): GREEN, (1200, 670): WHITE}


@pytest.fixture
def generate(tools, tmp_path):
    def generate(path, package, **changes):
        output = tmp_path / "Vídeos"
        output.mkdir(exist_ok=True)
        return render(RenderJob(package, probe_video(path, tools), tools, output, "Final", **changes)).file

    return generate


@pytest.mark.parametrize("name", FORMATS)
def test_only_the_recording_changes(tools, make_bands, generate, tmp_path, name):
    file = generate(make_bands(name), full_project(), quality=HIGH, image=STRONG)
    # In the middle of the screen before, the recording and the screen after.
    before, during, after = (picture_at(tools, file, seconds, tmp_path) for seconds in (0.5, 2, 3.5))
    for point in (*RECORDING, *OVER):
        assert before.getpixel(point) == pytest.approx(rgb(PURPLE), abs=5)
        assert after.getpixel(point) == pytest.approx(rgb(GREEN), abs=5)
    for point, color in OVER.items():
        assert during.getpixel(point) == pytest.approx(rgb(color), abs=5)
    for point, color in zip(RECORDING, BANDS, strict=True):
        expected = adjusted(color, STRONG, FORMATS[name][1])
        assert during.getpixel(point) == pytest.approx(expected, abs=6)
        # Clearly not the original one.
        assert max(abs(a - b) for a, b in zip(expected, color, strict=True)) > 12


def test_transparent_screen_over_the_adjusted_recording(tools, make_bands, generate, tmp_path):
    intro = Intro("#000000", (IntroScreen(corner(WHITE), 1000, transparent=True),))
    image = picture_at(
        tools, generate(make_bands(), make_project([0], intro=intro), image=STRONG), 0.5, tmp_path
    )
    assert image.getpixel((1200, 670)) == pytest.approx(rgb(WHITE), abs=5)
    for point, color in zip(RECORDING, BANDS, strict=True):
        assert image.getpixel(point) == pytest.approx(adjusted(color, STRONG), abs=6)


def test_smaller_and_in_two_passes(tools, make_bands, generate, tmp_path):
    limit = SizeLimit(2 * 1024**2, slow=True)
    file = generate(make_bands(), full_project(), size_limit=limit, short_side=360, image=STRONG)
    image = picture_at(tools, file, 2, tmp_path)
    assert image.size == (640, 360)
    for (x, y), color in zip(RECORDING, BANDS, strict=True):
        assert image.getpixel((x // 2, y // 2)) == pytest.approx(adjusted(color, STRONG), abs=6)


def test_everything_else_is_kept(tools, make_bands, generate):
    """Size, frames, instants and sound, as without adjustments."""
    original = make_bands(inputs=(*tone(), "-c:a", "aac"))
    plain = generate(original, make_project([0]))
    adjusted_one = generate(original, make_project([0]), image=STRONG)
    (old,), (new,) = streams(plain, tools, "video"), streams(adjusted_one, tools, "video")
    for key in ("width", "height", "avg_frame_rate", "nb_read_frames", "duration", "pix_fmt", "color_space"):
        assert new.get(key) == old.get(key), key
    assert instants(adjusted_one, tools) == instants(plain, tools)
    assert audio_packets(adjusted_one, tools) == audio_packets(plain, tools) != []
