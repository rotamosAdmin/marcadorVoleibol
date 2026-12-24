"""From the package with every sponsor piece that the web exports to the finished MP4, as the program does it.

`fixtures/sponsors.zip` is for a recording of 2:10; where and when each piece is seen is written here by hand.
"""

import io
import subprocess
from fractions import Fraction
from types import SimpleNamespace

import pytest
from PIL import Image

from conftest import FIXTURES
from test_end_to_end import BACKGROUND, HEIGHT, TOLERANCE, WIDTH, difference, luminance
from test_render_job import audio_packets, digest, instants, streams
from volleyscore_renderer.preflight import check_inputs
from volleyscore_renderer.project_package import SponsorTicker
from volleyscore_renderer.rasterizer import rasterize, rasterize_screen
from volleyscore_renderer.render_job import RenderJob, render
from volleyscore_renderer.size_limit import FAST

SECONDS = 130
CLOSING_SECONDS = 3
FADE = Fraction(1, 2)
VARIABLE = "select='not(mod(n,3))+not(mod(n,7))+lt(mod(n,50),20)',"
# Of the still pieces, in their order: left, top, width and height; whether they fade; and from each second,
# the number of their image. `None`: nothing.
PIECES = [
    ((560, 14, 67, 33), False, [(0, 2)]),
    ((13, 306, 40, 40), True, [(0, None), (5, 3), (15, 4), (25, 3), (35, 4), (40, None)]),
    ((177, 271, 287, 60), True, [(0, None), (60, 5), (65, None), (120, 6), (125, None)]),
    ((160, 90, 320, 180), True, [(0, None), (27, 7), (37, None), (40, 7), (45, None)]),
]
# Of the ticker: left, top, width and height of a part that the scoreboard never covers.
BAND = (0, 333, 480, 27)
TICKER_SHOWN = [(60, 70), (120, SECONDS)]


@pytest.fixture(scope="module", params=[("25", ""), ("30000/1001", ""), ("30", VARIABLE)],
                ids=["25", "29.97", "variable"])  # fmt: skip
def result(request, tools, tmp_path_factory):
    rate, select = request.param
    folder = tmp_path_factory.mktemp("patrocinadores")
    original = folder / "original.mp4"
    color = "0x{:02x}{:02x}{:02x}".format(*BACKGROUND)
    subprocess.run(
        [tools.ffmpeg, "-v", "error",
         "-f", "lavfi", "-i",
         f"color={color}:size={WIDTH}x{HEIGHT}:rate={rate}:duration={SECONDS},format=gbrp",
         "-f", "lavfi", "-i", f"anoisesrc=color=pink:amplitude=0.3:seed=7:r=48000:d={SECONDS}",
         "-vf",
         f"{select}scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=colorspace=bt709",
         "-fps_mode", "passthrough", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "15", "-c:a", "aac",
         original],
        check=True, stdin=subprocess.DEVNULL, timeout=120,
    )  # fmt: skip
    before = digest(original)
    checks = check_inputs(FIXTURES / "sponsors.zip", original, lambda: tools)
    assert checks.errors == ()
    assert checks.video.variable_frame_rate == bool(select)
    done = render(RenderJob(checks.package, checks.video, checks.tools, folder, "Final", quality=FAST))
    assert digest(original) == before
    return SimpleNamespace(
        package=checks.package, video=checks.video, original=original, mp4=done.file, notices=done.notices
    )


def frames(path, tools):
    """Luminance of each frame, as it is stored, one by one."""
    command = [tools.ffmpeg, "-v", "error", "-i", path, "-vf", "extractplanes=y", "-fps_mode", "passthrough",
               "-f", "rawvideo", "-"]  # fmt: skip
    with subprocess.Popen(command, stdout=subprocess.PIPE) as process:
        while raw := process.stdout.read(WIDTH * HEIGHT):
            yield Image.frombytes("L", (WIDTH, HEIGHT), raw)


def picture(png):
    return Image.open(io.BytesIO(png)).convert("RGBA")


def box(area):
    left, top, width, height = area
    return left, top, left + width, top + height


def shown_at(timeline, time):
    return next(number for start, number in reversed(timeline) if start <= time)


def is_fading(timeline, time):
    """Just after it appears or changes, or just before it disappears."""
    return any(0 <= time - start < FADE if number else 0 < start - time <= FADE for start, number in timeline)


def band_at(ticker, elapsed):
    """What has to be seen of the ticker, up to one pixel of its position."""
    strip = picture(rasterize(ticker.strip, 170, 27))
    moved = float(elapsed) * WIDTH / 12 % 170
    options = []
    for error in (-1, 0, 1, 2):
        row = Image.new("RGBA", (BAND[2] + 400, 27))
        row.paste((0x0F, 0x17, 0x2A, round(0.8 * 255)), (0, 0, *row.size))
        for number in range(6):
            row.alpha_composite(strip, (number * 170, 0))
        start = max(0, round(moved) + error)
        options.append(luminance(row.crop((start, 0, start + BAND[2], 27))))
    return options


def test_every_piece_at_its_time(result, tools):
    package = result.package
    ticker, *still = package.sponsors
    assert isinstance(ticker, SponsorTicker) and len(still) == len(PIECES)
    expected = []
    for (area, _, timeline), piece in zip(PIECES, still, strict=True):
        names = {number: f"overlay/sponsors/{number:04}.svg" for _, number in timeline if number}
        assert set(names.values()) == set(piece.frames)
        drawn = {number: picture(rasterize(piece.frames[name], *area[2:])) for number, name in names.items()}
        images = {None: Image.new("RGBA", area[2:])} | drawn
        expected.append({number: luminance(image) for number, image in images.items()})
    empty = luminance(Image.new("RGBA", BAND[2:]))
    closing = luminance(
        picture(rasterize_screen(package.closing.frame, WIDTH, HEIGHT, package.intro.background))
    )

    times = instants(result.original, tools)
    count = 0
    for number, frame in enumerate(frames(result.mp4, tools)):
        count += 1
        if number >= len(times):
            assert difference(frame, closing) < TOLERANCE, number
            continue
        time = times[number]
        near = any(abs(time - start) < Fraction(1, 10) for _, _, timeline in PIECES for start, _ in timeline)
        # The others are like those before them.
        if not near and number % 5:
            continue
        for (area, fades, timeline), images in zip(PIECES, expected, strict=True):
            if not (fades and is_fading(timeline, time)):
                seen = difference(frame.crop(box(area)), images[shown_at(timeline, time)])
                # The ticker goes under the last row of the carousel, that is not there anymore.
                if not (area == PIECES[1][0] and time >= 60):
                    assert seen < TOLERANCE, (float(time), area)
        band = frame.crop(box(BAND))
        start = next((start for start, end in TICKER_SHOWN if start <= time < end), None)
        if start is not None:
            assert min(difference(band, option) for option in band_at(ticker, time - start)) < 4, float(time)
            away = [difference(band, option) for option in band_at(ticker, time - start + 1)]
            assert min(away) > 8, float(time)
        elif time >= 45:
            assert difference(band, empty) < TOLERANCE, float(time)
    assert count == len(times) + round(CLOSING_SECONDS * result.video.frame_rate)


def test_duration_and_audio(result, tools):
    """The recording is whole, then the screen; and its audio is the same, without converting it."""
    before, after = instants(result.original, tools), instants(result.mp4, tools)
    late = [abs(a - b) for a, b in zip(before, after, strict=False)]
    assert max(late) < Fraction(1, 1000)
    (video,), (audio,) = streams(result.mp4, tools, "video"), streams(result.mp4, tools, "audio")
    assert float(video["duration"]) == pytest.approx(SECONDS + CLOSING_SECONDS, abs=0.05)
    assert float(audio["duration"]) == pytest.approx(SECONDS, abs=0.05)
    packets = audio_packets(result.original, tools)
    assert len(packets) > 5000 and audio_packets(result.mp4, tools) == packets
    assert result.notices == ()
