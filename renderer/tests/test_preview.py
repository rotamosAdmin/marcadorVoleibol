"""The preview is the same as that part of the final video (`image-adjustments`, "Previsualización de 30
segundos")."""

import subprocess
from array import array
from dataclasses import replace
from fractions import Fraction

import pytest
from PIL import Image, ImageChops, ImageStat

from conftest import FIXTURES
from overlay_samples import make_project, screen_part
from test_render_job import instants, streams
from volleyscore_renderer import preview
from volleyscore_renderer.image_adjustments import ImageAdjustments
from volleyscore_renderer.preflight import check_inputs
from volleyscore_renderer.preview import preview_start_ms, render_preview
from volleyscore_renderer.project_package import Layer
from volleyscore_renderer.render_job import RenderJob, render
from volleyscore_renderer.size_limit import FAST, SizeLimit
from volleyscore_renderer.video_info import probe_video

WIDTH, HEIGHT = 320, 180
SECONDS = 130
# A beep that starts at each multiple of 7 seconds.
BEEP_SECONDS = 7
RATE = 8000
VARIABLE = "select='not(mod(n,3))+not(mod(n,7))+lt(mod(n,50),20)',"


@pytest.fixture(scope="module", params=["constant", "variable"])
def final(request, tools, tmp_path_factory):
    """The final video, of a match with every sponsor piece, a layer from 0:40 to 1:15 and adjustments."""
    folder = tmp_path_factory.mktemp("final")
    variable = request.param == "variable"
    # The second one does not start at 0 either.
    original = folder / ("original.mts" if variable else "original.mp4")
    subprocess.run(
        [tools.ffmpeg, "-v", "error",
         "-f", "lavfi", "-i", f"testsrc2=size={WIDTH}x{HEIGHT}:rate=25:duration={SECONDS}",
         "-f", "lavfi", "-i",
         f"aevalsrc='0.5*sin(2*PI*1000*t)*lt(mod(t,{BEEP_SECONDS}),0.2)':s=48000:d={SECONDS}",
         "-vf", f"{VARIABLE if variable else ''}format=yuv420p", "-fps_mode", "passthrough",
         "-c:v", "libx264", "-preset", "ultrafast", "-crf", "15", "-g", "25", "-c:a", "aac", original],
        check=True, stdin=subprocess.DEVNULL, timeout=60,
    )  # fmt: skip
    checks = check_inputs(FIXTURES / "sponsors.zip", original, lambda: tools)
    layer = Layer(screen_part("#ff0000", 800), 40_000, 75_000, 500)
    package = replace(checks.package, layers=(layer,))
    image = ImageAdjustments(brightness=30, saturation=-40)
    job = RenderJob(package, checks.video, tools, folder, "Final", quality=FAST, image=image)
    return job, render(job).file


def pictures(path, tools, start, seconds):
    """Those of that part, by their instant in ticks of 1/90000 from its start."""
    # From a bit earlier: the first one must not be lost by rounding.
    data = subprocess.run(
        [tools.ffmpeg, "-v", "error", "-i", path, "-vf",
         f"select='gte(t,{start - 0.002})*lt(t,{start + seconds - 0.002})',format=rgb24",
         "-fps_mode", "passthrough", "-f", "rawvideo", "-"],
        check=True, capture_output=True, stdin=subprocess.DEVNULL, timeout=60,
    ).stdout  # fmt: skip
    size = WIDTH * HEIGHT * 3
    return [Image.frombytes("RGB", (WIDTH, HEIGHT), data[at : at + size]) for at in range(0, len(data), size)]


def beeps(path, tools):
    data = subprocess.run(
        [tools.ffmpeg, "-v", "error", "-i", path, "-map", "0:a:0", "-af", "aresample=async=1:first_pts=0",
         "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-"],
        check=True, capture_output=True, stdin=subprocess.DEVNULL, timeout=60,
    ).stdout  # fmt: skip
    samples, found = array("h", data), []
    for index, sample in enumerate(samples):
        if abs(sample) > 4000 and (not found or index / RATE - found[-1] > 1):
            found.append(index / RATE)
    return found


# The start, the middle of the ticker and of the layer, just when the layer ends, and near the end.
@pytest.mark.parametrize("asked, start", [(0, 0), (62_310, 62_310), (74_800, 74_800), (120_000, 100_000)])
def test_like_the_final_video(final, tools, tmp_path, asked, start):
    job, file = final
    duration = job.video.duration_ms
    first = preview_start_ms(asked, duration)
    assert first == pytest.approx(start, abs=150)
    shown = render_preview(job, first, tmp_path)
    assert shown.parent == tmp_path

    begin = Fraction(first, 1000)
    expected = [time - begin for time in instants(file, tools) if begin <= time < begin + 30]
    if first + 30_000 >= duration:
        # The closing screen is not in it.
        expected = [time for time in expected if time < Fraction(duration, 1000) - begin]
    seen = instants(shown, tools)
    assert abs(len(seen) - len(expected)) <= 1
    assert max(abs(a - b) for a, b in zip(seen, expected, strict=False)) < 0.002

    old, new = pictures(file, tools, float(begin), 30), pictures(shown, tools, 0, 31)
    for number in range(0, len(new), 7):
        difference = max(ImageStat.Stat(ImageChops.difference(old[number], new[number])).mean)
        assert difference < 4, number

    wanted = [
        at - first / 1000
        for at in range(0, SECONDS, BEEP_SECONDS)
        if 0.05 < at - first / 1000 < 29.9
    ]  # fmt: skip
    heard = [at for at in beeps(shown, tools) if at > 0.05]
    assert heard == pytest.approx(wanted, abs=0.06)


def test_only_the_visible_layers_are_drawn(final, tools, tmp_path, monkeypatch):
    """What repeats an image must not do it from the start of the recording (D6)."""
    job, _ = final
    used = []
    monkeypatch.setattr(preview, "run_ffmpeg", lambda tools, args, **options: used.append(args))
    monkeypatch.setattr(preview, "check_result", lambda *args, **options: None)
    for start in (0, 60_000, 80_000):
        folder = tmp_path / str(start)
        folder.mkdir()
        render_preview(job, start, folder)
    loops = [args[args.index("-loop") :][:6] if "-loop" in args else None for args in used]
    assert loops[0] is None and loops[2] is None
    # A recording without an index is read from a bit earlier.
    assert loops[1][4:] == ["-t", "17.000" if job.video.path.suffix == ".mts" else "15.000"]


@pytest.mark.parametrize("asked, duration, start", [
    (0, 100_000, 0), (50_000, 100_000, 50_000), (90_000, 100_000, 70_000), (5_000, 20_000, 0),
    (200_000, 100_000, 70_000),
])  # fmt: skip
def test_where_it_starts(asked, duration, start):
    assert preview_start_ms(asked, duration) == start


@pytest.fixture
def make_job(make_video, tools, tmp_path):
    def make(name="a.mp4", *options, package=None, **changes):
        inputs = changes.pop("inputs", ())
        values = {"seconds": 5, "size": "320x180"} | changes.pop("video", {})
        path = make_video(name, "-preset", "ultrafast", *options, inputs=inputs, **values)
        package = package or make_project([0, 1000])
        return RenderJob(package, probe_video(path, tools), tools, tmp_path, "x", quality=FAST, **changes)

    return make


@pytest.fixture
def folder(tmp_path):
    folder = tmp_path / "previsualización"
    folder.mkdir()
    return folder


def test_short_video_whole_and_without_sound(make_job, tools, folder):
    shown = render_preview(make_job(), 0, folder)
    (video,) = streams(shown, tools, "video")
    assert video["nb_read_frames"] == "125" and streams(shown, tools, "audio") == []


def test_sound_that_ends_before(make_job, tools, folder):
    """The recording goes on in silence."""
    tone = ("-f", "lavfi", "-i", "sine=duration=3")
    job = make_job("a.mp4", "-c:a", "aac", inputs=tone, video={"seconds": 40, "rate": "10"})
    shown = render_preview(job, 10_000, folder)
    assert streams(shown, tools, "video")[0]["nb_read_frames"] == "300"


def test_smaller_and_with_a_size_limit(make_job, tools, folder, monkeypatch):
    """At the size of the result and, also with "Lento", in one pass with the ceiling of the whole video."""
    used = []
    run = preview.run_ffmpeg
    monkeypatch.setattr(
        preview, "run_ffmpeg", lambda tools, args, **options: [used.append(args), run(tools, args, **options)]
    )
    job = make_job(
        video={"size": "1920x1080"}, short_side=720, size_limit=SizeLimit(2_000_000, slow=True)
    )
    shown = render_preview(job, 0, folder)
    (video,) = streams(shown, tools, "video")
    assert (video["width"], video["height"]) == (1280, 720)
    (args,) = used
    assert "-crf" in args and "-pass" not in args
    # 95 % of 2 MB in 5 seconds.
    assert args[args.index("-maxrate") + 1] == "3040000"


def test_turned(make_job, tools, folder, tmp_path):
    job = make_job(video={"size": "1280x720"})
    turned = tmp_path / "turned.mp4"
    subprocess.run(
        [tools.ffmpeg, "-v", "error", "-display_rotation", "90", "-i", job.video.path, "-c", "copy", turned],
        check=True, stdin=subprocess.DEVNULL, timeout=60,
    )  # fmt: skip
    shown = render_preview(replace(job, video=probe_video(turned, tools)), 0, folder)
    (video,) = streams(shown, tools, "video")
    assert (video["width"], video["height"]) == (720, 1280)
