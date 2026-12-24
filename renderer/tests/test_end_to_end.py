"""From the package exported by the web and a video to the finished MP4, as the program does it.

The projects are those of web/src/format/sample-project.testing.ts; the tests of the web check that the
packages are what it exports.
"""

import io
import re
import subprocess
from array import array
from fractions import Fraction
from types import SimpleNamespace
from typing import NamedTuple

import pytest
from PIL import Image, ImageChops, ImageStat

from conftest import FIXTURES
from test_render_job import audio_packets, digest, instants, streams
from volleyscore_renderer.preflight import check_inputs
from volleyscore_renderer.rasterizer import rasterize, rasterize_screen
from volleyscore_renderer.render_job import RenderJob, render
from volleyscore_renderer.size_limit import FAST

WIDTH, HEIGHT = 640, 360
RATE = "30000/1001"
SECONDS = 60
# Size of the picture that moves, at the top left.
MOVING = (320, 180)
BACKGROUND = (0x30, 0x60, 0xA0)


class Case(NamedTuple):
    file: str
    # The picture in the video: left, top, width and height.
    area: tuple[int, int, int, int]
    # The scoreboard alone, without the notice, at 3 seconds.
    board: tuple[int, int, int, int]
    # From each millisecond: sets, results and points of each team, whether A serves, their time-outs and
    # the notice. `None`: no scoreboard.
    timeline: list
    # Duration of each screen before the recording, in milliseconds, in order.
    intro: tuple[int, ...] = ()

    @property
    def intro_seconds(self):
        return Fraction(sum(self.intro), 1000)

    @property
    def intro_frames(self):
        return round(self.intro_seconds * Fraction(RATE))


MATCH = Case(
    "match.zip",
    # 315x234, scale 1.25, bottom right, at 2.5 % and 5 %; short side of 1080.
    (493, 245, 131, 97),
    (493, 265, 131, 77),
    [
        (0, None),
        (2_000, ((0, 0), (1, 0), True, (0, 0), None)),
        (10_000, ((0, 1), (1, 0), True, (0, 0), None)),
        (18_500, ((0, 1), (1, 1), False, (0, 0), None)),
        # Two points at once, the last one of A.
        (25_033, ((0, 2), (1, 2), True, (0, 0), None)),
        # A asks for a time-out; the notice lasts until the next point.
        (27_000, ((0, 2), (1, 2), True, (1, 0), "TIEMPO MUERTO · ÑUÑ")),
        (30_000, ((0, 2), (1, 2), False, (1, 0), "TIEMPO MUERTO · ÑUÑ")),
        (35_000, ((0, 24), (1, 22), False, (1, 0), "TIEMPO MUERTO · ÑUÑ")),
        (40_000, ((1, 25), (1, 22), True, (1, 0), None)),
        (45_000, ((1, 0), (1, 0), False, (0, 0), None)),
        (48_000, ((1, 0), (1, 0), True, (0, 0), None)),
        (50_000, ((1, 0), (1, 0), False, (0, 0), None)),
        (55_000, None),
    ],
)
LAST_SET = Case(
    "last-set.zip",
    # 473x230, dropped with its corner at (380, 61), with the notice below.
    (380, 61, 158, 77),
    (380, 61, 158, 60),
    [
        (0, None),
        (2_000, ((2, 25, 22, 25, 23), (1, 21, 25, 19, 18), False, (1, 0), None)),
        # Nothing happens afterwards: the notice lasts 30 seconds.
        (5_000, ((2, 25, 22, 25, 23), (1, 21, 25, 19, 18), False, (1, 1), "TIEMPO MUERTO · TIG")),
        (35_000, ((2, 25, 22, 25, 23), (1, 21, 25, 19, 18), False, (1, 1), None)),
        (38_000, ((2, 25, 22, 25, 23), (1, 21, 25, 19, 19), False, (1, 1), None)),
        (40_000, ((2, 25, 22, 25, 23), (1, 21, 25, 19, 19), False, (2, 1), "TIEMPO MUERTO · ÑUÑ")),
        (44_000, ((2, 25, 22, 25, 24), (1, 21, 25, 19, 19), True, (2, 1), None)),
        (46_000, ((2, 25, 22, 25, 24), (1, 21, 25, 19, 19), True, (2, 2), "TIEMPO MUERTO · TIG")),
        # The end of the match: the last set is shown as the others, and there is no serve nor time-outs.
        (50_000, ((3, 25, 22, 25, 25), (1, 21, 25, 19, 19), None, (0, 0), "FIN DEL PARTIDO")),
    ],
)
# The same match with a cover of 3 seconds and the line-up, of 4: the recording starts at 7 seconds.
PRESENTATION = MATCH._replace(file="presentation.zip", intro=(3000, 4000))
# The same match with the cover over the recording from 00:40 to 00:48: meanwhile there is no scoreboard,
# and then it shows what it would have shown at 00:48.
COVER_OVER = MATCH._replace(
    file="cover-over.zip", timeline=[*MATCH.timeline[:8], (40_000, None), *MATCH.timeline[10:]]
)
# Where the cover over the recording draws, away from the scoreboard and the picture that moves.
COVER_AREA = (352, 18, 256, 72)
# Of the luminance, out of 255.
TOLERANCE = 3


def meaning(svg):
    """What a scoreboard says, in the terms of `Case.timeline`."""
    texts = re.findall(r">([^<>]+)</text>", svg)
    at = texts.index("TIG")
    assert texts[0] == "ÑUÑ"
    notice = None if texts[-1].isdigit() else texts.pop()
    numbers = [tuple(map(int, texts[1:at])), tuple(map(int, texts[at + 1 :]))]
    start_b = svg.index(">TIG<")
    # The ball is drawn after the name of who serves; once the match has finished, there is none (`None`).
    balls = re.findall(r'<rect [^>]*rx="7.2"', svg)
    assert len(balls) == (0 if notice == "FIN DEL PARTIDO" else 1)
    # The marks are the only squares; those that have not been used are faded. Those of A go first.
    marks = re.findall(r"<rect (?![^>]*rx=)[^>]*>", svg)
    lit = ["opacity" not in mark for mark in marks]
    timeouts = sum(lit[: len(lit) // 2]), sum(lit[len(lit) // 2 :])
    return *numbers, svg.index(balls[0]) < start_b if balls else None, timeouts, notice


@pytest.fixture(
    scope="module", params=[MATCH, LAST_SET, PRESENTATION, COVER_OVER], ids=lambda case: case.file
)
def result(request, tools, tmp_path_factory):
    case = request.param
    folder = tmp_path_factory.mktemp("partido")
    original = folder / "original.mp4"
    color = "0x{:02x}{:02x}{:02x}".format(*BACKGROUND)
    subprocess.run(
        [tools.ffmpeg, "-v", "error",
         "-f", "lavfi",
         "-i", f"color={color}:size={WIDTH}x{HEIGHT}:rate={RATE}:duration={SECONDS},format=gbrp",
         "-f", "lavfi",
         "-i", f"testsrc2=size={MOVING[0]}x{MOVING[1]}:rate={RATE}:duration={SECONDS},format=gbrp",
         # Unlike a tone, noise matches itself only once.
         "-f", "lavfi", "-i", f"anoisesrc=color=pink:amplitude=0.3:seed=7:r=48000:d={SECONDS}",
         # A picture that moves, away from the scoreboard.
         "-filter_complex", "[0][1]overlay=format=gbrp,scale=out_color_matrix=bt709:out_range=tv,"
         "format=yuv420p,setparams=colorspace=bt709[v]", "-map", "[v]", "-map", "2",
         "-c:v", "libx264", "-preset", "ultrafast", "-crf", "15", "-c:a", "aac", original],
        check=True, stdin=subprocess.DEVNULL, timeout=120,
    )  # fmt: skip
    before = digest(original)

    checks = check_inputs(FIXTURES / case.file, original, lambda: tools)
    assert checks.errors == checks.warnings == ()
    package, video, tools = checks.ready()
    assert tuple(screen.duration_ms for screen in package.intro.screens) == case.intro
    job = RenderJob(package, video, tools, folder, "Final", quality=FAST)
    done = render(job)
    return SimpleNamespace(
        case=case,
        package=package,
        original=original,
        before=before,
        mp4=done.file,
        notices=done.notices,
    )


@pytest.fixture(scope="module")
def pictures(result):
    """RGBA of what has to be seen at each moment of the timeline."""
    _, _, width, height = result.case.area
    drawn = {meaning(svg): rasterize(svg, width, height) for svg in result.package.frames.values()}
    assert set(drawn) == {said for _, said in result.case.timeline if said}
    images = {said: Image.open(io.BytesIO(png)).convert("RGBA") for said, png in drawn.items()}
    return {None: Image.new("RGBA", (width, height))} | images


def luminance(picture):
    """Over the background, as it is stored in the video."""
    image = Image.new("RGBA", picture.size, BACKGROUND)
    image.alpha_composite(picture)
    factor = 219 / 255
    return image.convert("RGB").convert("L", (0.2126 * factor, 0.7152 * factor, 0.0722 * factor, 16))


def difference(a, b):
    return ImageStat.Stat(ImageChops.difference(a, b)).mean[0]


def seen(tools, pictures, area, inputs, video):
    """What the scoreboard of each frame says: the picture that it resembles most."""
    x, y, width, height = area
    expected = {said: luminance(picture) for said, picture in pictures.items()}
    raw = subprocess.run(
        [tools.ffmpeg, "-v", "error", *inputs, "-filter_complex",
         f"{video}extractplanes=y,crop={width}:{height}:{x}:{y}[out]", "-map", "[out]",
         "-fps_mode", "passthrough", "-f", "rawvideo", "-"],
        check=True, capture_output=True, timeout=300,
    ).stdout  # fmt: skip
    found = []
    for at in range(0, len(raw), width * height):
        image = Image.frombytes("L", (width, height), raw[at : at + width * height])
        distances = {said: difference(image, picture) for said, picture in expected.items()}
        best = min(distances, key=distances.get)
        assert distances[best] < TOLERANCE, f"frame {len(found)}: {distances}"
        found.append(best)
    return found


def said_at(case, instant):
    return [said for from_ms, said in case.timeline if from_ms <= instant * 1000][-1]


def screen_at(case, instant):
    """Number of the screen of the intro that is shown at that instant of the MP4, from 1."""
    ends = [sum(case.intro[: number + 1]) for number in range(len(case.intro))]
    return next(number for number, end in enumerate(ends, 1) if instant * 1000 < end)


def test_times_of_the_mp4(result, pictures, tools):
    """The screens in their order, and then each scoreboard in its instant of the recording."""
    case, skipped = result.case, result.case.intro_frames
    times = instants(result.original, tools)
    assert len(times) == 1799
    video = f"[0:v]trim=start_frame={skipped}," if skipped else "[0:v]"
    found = seen(tools, pictures, case.area, ("-i", result.mp4), video)
    assert found == [said_at(case, time) for time in times]
    if not skipped:
        return
    intro = result.package.intro
    screens = {
        number: Image.open(
            io.BytesIO(rasterize_screen(screen.frame, WIDTH, HEIGHT, intro.background))
        ).convert("RGBA")
        for number, screen in enumerate(intro.screens, 1)
    }
    video = f"[0:v]trim=end_frame={skipped},"
    found = seen(tools, screens, (0, 0, WIDTH, HEIGHT), ("-i", result.mp4), video)
    assert found == [screen_at(case, time) for time in instants(result.mp4, tools)[:skipped]]
    assert found[0] == 1 and found[-1] == len(case.intro)


def test_cover_over_the_recording(result, tools):
    """Seen from 00:40 to 00:48 of the recording, fading in and out, without moving anything."""
    if not result.package.layers:
        pytest.skip("Without a cover over the recording.")
    (layer,) = result.package.layers
    assert (layer.from_ms, layer.to_ms, layer.fade_ms) == (40_000, 48_000, 500)
    x, y, width, height = COVER_AREA
    cover = Image.open(io.BytesIO(rasterize_screen(layer.frame, WIDTH, HEIGHT, None))).convert("RGBA")
    cover = luminance(cover.crop((x, y, x + width, y + height)))
    background = luminance(Image.new("RGBA", (width, height)))
    # The text is there.
    assert difference(cover, background) > 20
    crop = f"extractplanes=y,crop={width}:{height}:{x}:{y}"
    raw = subprocess.run(
        [tools.ffmpeg, "-v", "error", "-i", result.mp4, "-vf", crop,
         "-fps_mode", "passthrough", "-f", "rawvideo", "-"],
        check=True, capture_output=True, timeout=300,
    ).stdout  # fmt: skip
    size = width * height
    frames = [Image.frombytes("L", (width, height), raw[at : at + size]) for at in range(0, len(raw), size)]
    times = instants(result.mp4, tools)
    assert len(frames) == len(times) == 1799
    fading = []
    for time, frame in zip(times, frames, strict=True):
        if time < 40 or time >= 48:
            assert difference(frame, background) < TOLERANCE, time
        elif Fraction(81, 2) <= time < Fraction(95, 2):
            assert difference(frame, cover) < TOLERANCE, time
        elif time < Fraction(81, 2):
            fading.append(difference(frame, background))
    # It appears little by little.
    assert len(fading) == 15
    assert (
        fading == sorted(fading) and fading[0] < TOLERANCE and fading[-1] > difference(cover, background) / 2
    )


def test_position(result, tools):
    """Where the picture has changed."""

    def frame(path, seconds):
        raw = subprocess.run(
            [tools.ffmpeg, "-v", "error", "-ss", f"{float(seconds)}", "-i", path, "-frames:v", "1",
             "-vf", "format=gray", "-f", "rawvideo", "-"],
            check=True, capture_output=True, timeout=60,
        ).stdout  # fmt: skip
        return Image.frombytes("L", (WIDTH, HEIGHT), raw)

    later = frame(result.mp4, 3 + result.case.intro_seconds)
    changed = ImageChops.difference(frame(result.original, 3), later).point(lambda v: v > 30 and 255)
    # The picture that moves changes a little when it is compressed again.
    changed.paste(0, (0, 0, *MOVING))
    left, top, width, height = result.case.board
    expected = (left, top, left + width, top + height)
    assert changed.getbbox() == pytest.approx(expected, abs=1)


def test_instants(result, tools):
    """Those of the recording, later by exactly what the intro lasts; before them, evenly spaced."""
    old, new = instants(result.original, tools), instants(result.mp4, tools)
    case = result.case
    intro, recording = new[: case.intro_frames], new[case.intro_frames :]
    assert len(recording) == len(old)
    late = [b - a - case.intro_seconds for a, b in zip(old, recording, strict=True)]
    assert max(map(abs, late)) < Fraction(1, 1000)
    step = case.intro_seconds / case.intro_frames if intro else 0
    assert all(abs(time - n * step) < Fraction(1, 1000) for n, time in enumerate(intro))


AUDIO_RATE = 8000


def samples(path, tools):
    """The first audio track, mono, from the start of the file."""
    raw = subprocess.run(
        [tools.ffmpeg, "-v", "error", "-i", path, "-map", "0:a:0", "-af",
         f"aresample={AUDIO_RATE}:async=1:first_pts=0", "-f", "s16le", "-ac", "1", "-",
         # Not used, but otherwise the start of the file could be that of the audio.
         "-map", "0:v", "-c", "copy", "-f", "null", "-"],
        check=True, capture_output=True, timeout=120,
    ).stdout  # fmt: skip
    return array("h", raw)


def lag(reference, signal, at, search):
    """Samples by which `signal` is late on the second of `reference` that starts at `at`."""
    window = reference[at : at + AUDIO_RATE]

    def correlation(shift):
        return sum(a * b for a, b in zip(window, signal[at + shift : at + shift + AUDIO_RATE], strict=True))

    return max(range(-search, search + 1), key=correlation)


def test_audio(result, tools):
    (old,), (new,) = streams(result.original, tools, "audio"), streams(result.mp4, tools, "audio")
    assert old["codec_name"] == new["codec_name"] == "aac"
    case = result.case
    delay = float(case.intro_seconds)
    assert float(new["duration"]) == pytest.approx(float(old["duration"]) + delay, abs=0.05)
    if not case.intro:
        assert float(new["start_time"]) == pytest.approx(float(old["start_time"]), abs=0.001)
        packets = audio_packets(result.original, tools)
        assert len(packets) > 2000 and audio_packets(result.mp4, tools) == packets
        assert result.notices == ()
        return
    (notice,) = result.notices
    assert "presentación" in notice
    before, after = samples(result.original, tools), samples(result.mp4, tools)
    # Silence while the screens last; the end of the last one may get some noise when it is encoded.
    start = round(delay * AUDIO_RATE)
    assert max(map(abs, after[: start - AUDIO_RATE // 100])) < 30
    # The noise, as loud and in the same instant, near the start, in the middle and near the end.
    shifted = after[start:]
    for second in (1, 30, SECONDS - 2):
        assert lag(before, shifted, second * AUDIO_RATE, AUDIO_RATE // 100) == 0
    level = [sum(map(abs, part)) for part in (before, after[start:])]
    assert level[1] == pytest.approx(level[0], rel=0.02)


def test_resolution(result, tools):
    frames = 1799 + result.case.intro_frames
    for path, count in ((result.original, 1799), (result.mp4, frames)):
        (stream,) = streams(path, tools, "video")
        assert (stream["width"], stream["height"], stream["nb_read_frames"]) == (WIDTH, HEIGHT, str(count))
        # The intro is evenly spaced in its exact duration, which is not a whole number of frames: its rate
        # is not exactly that of the recording, whose instants `test_instants` checks.
        assert float(Fraction(stream["avg_frame_rate"])) == pytest.approx(float(Fraction(RATE)), rel=0.001)
        if path == result.original or not result.case.intro:
            assert stream["avg_frame_rate"] == stream["r_frame_rate"] == RATE
    (video,) = streams(result.mp4, tools, "video")
    expected = SECONDS + result.case.intro_seconds
    assert float(video["duration"]) == pytest.approx(float(expected), abs=1 / 30)


def test_original_untouched(result):
    assert digest(result.original) == result.before
    assert sorted(result.original.parent.iterdir()) == sorted([result.original, result.mp4])
