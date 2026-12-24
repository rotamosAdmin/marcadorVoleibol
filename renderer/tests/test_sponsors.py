"""The sponsor pieces and the closing screen, frame by frame (S4 of `patrocinadores-en-el-video`)."""

import io
import math
from fractions import Fraction

import pytest
from PIL import Image

from overlay_samples import HIDDEN, WIDTH, make_intro, make_project, read_state, screen, svg
from test_end_to_end import AUDIO_RATE, samples
from test_overlay import (  # noqa: F401
    GRAY,
    LAYER,
    LAYER_FROM,
    LAYER_TO,
    SCALE,
    SIDE,
    SIZE,
    VFR,
    folder,
    instants,
    project_for,
    run,
    state_at,
)
from test_render_job import make_job, streams, tone  # noqa: F401
from volleyscore_renderer.composition import mp4_args
from volleyscore_renderer.intro import prepare_closing, prepare_intro
from volleyscore_renderer.overlay import KEEP_TIMESTAMPS, composition_filter, prepare_overlay
from volleyscore_renderer.project_package import Closing, OverlayState, SponsorFrames, SponsorTicker
from volleyscore_renderer.rasterizer import mixed, rasterize
from volleyscore_renderer.render_job import render
from volleyscore_renderer.size_limit import (
    BALANCED,
    SizeLimit,
    audio_bps_of,
    available_video_bps,
    estimate_limit,
    estimate_mp4_bytes,
)
from volleyscore_renderer.sponsors import TickerRun, prepare_sponsors, ticker_runs
from volleyscore_renderer.video_info import original_bytes, probe_video

SECONDS = 12
FADE = 500
# 8 pixels in a video whose short side is SIDE.
SQUARE = 135
WHITE, BLACK, CLOSING_GRAY = "#ffffff", "#000000", "#404040"
A, B, C = (f"overlay/sponsors/000{number}.svg" for number in (1, 2, 3))
# Of the ticker, in pixels of that video: a white square and a gap over a black band.
STRIP, MARK = 40, 8
MEDIUM = 1 / 12


def square(color, width=SQUARE, height=SQUARE):
    return svg(f'<rect x="0" y="0" width="{width}" height="{height}" fill="{color}"/>', width, height)


def frames_piece(states, anchor="middle-left", fade_ms=FADE, **changes):
    frames = {A: square(WHITE), B: square(BLACK), C: square("#202020")}
    values = {
        "width": SQUARE, "height": SQUARE, "anchor": anchor, "offset_x": 0, "offset_y": 0, "fade_ms": fade_ms,
        "states": tuple(OverlayState(*state) for state in states),
        "frames": {name: frames[name] for _, name in states if name},
    }  # fmt: skip
    return SponsorFrames(**values | changes)


def ticker(intervals=((0, None),), **changes):
    width, mark = round(STRIP * SCALE), round(MARK * SCALE)
    content = f'<rect x="0" y="0" width="{mark}" height="{SQUARE}" fill="{WHITE}"/>'
    values = {
        "strip": svg(content, width, SQUARE), "width": width, "height": SQUARE, "edge": "bottom",
        "speed": MEDIUM, "color": BLACK, "opacity": 1, "intervals": intervals,
    }  # fmt: skip
    return SponsorTicker(**values | changes)


@pytest.fixture
def compose(tools, run, tmp_path):  # noqa: F811
    """Lossless, so that the pixels can be read."""

    def compose(package, path, folder):  # noqa: F811
        video = probe_video(path, tools)
        overlay = prepare_overlay(package, video, folder)
        intro = prepare_intro(package.intro, video, folder)
        closing = prepare_closing(package.closing, package.intro.background, video, folder)
        output = tmp_path / "composed.mp4"
        # The inputs as `mp4_args` puts them.
        args = mp4_args(video, overlay, BALANCED, output, intro, closing)
        inputs = args[: args.index("-filter_complex")]
        run(*inputs, "-filter_complex", composition_filter(video, overlay, intro, closing), "-map", "[out]",
            *KEEP_TIMESTAMPS, "-c:v", "libx264", "-qp", "0", output, cwd=folder)  # fmt: skip
        return output

    return compose


def pictures(path, run, size=SIZE):  # noqa: F811
    """Luminance of each frame, in full range."""
    width, height = map(int, size.split("x"))
    pixels = run("-i", path, "-vf", "scale=out_range=pc,format=gray", "-fps_mode", "passthrough",
                 "-f", "rawvideo", "-")  # fmt: skip
    return [pixels[at : at + width * height] for at in range(0, len(pixels), width * height)]


def is_recording(value):
    return 100 < value < 156


def left(picture):
    """In the middle of the piece at the left."""
    return picture[SIDE // 2 * WIDTH + MARK // 2]


def right(picture):
    return picture[SIDE // 2 * WIDTH + WIDTH - MARK // 2]


def middle(picture):
    """Where the screens are: at the sides, as the video is wider, there is only their background."""
    return picture[SIDE // 2 * WIDTH + WIDTH // 2]


def band(picture):
    """The row in the middle of the ticker."""
    at = (SIDE - MARK // 2) * WIDTH
    return picture[at : at + WIDTH]


def check_band(row, elapsed_ms, speed=MEDIUM):
    """The marks are where the formula says, up to one pixel: the video is only composed at even ones."""
    assert all(value < 40 or value > 215 for value in row), list(row)
    moved = float(elapsed_ms) / 1000 * speed * WIDTH
    seen = [value > 215 for value in row]
    options = [
        [(x + 0.5 + moved + error) % STRIP < MARK for x in range(WIDTH)] for error in (-1, -0.5, 0, 0.5, 1)
    ]
    assert seen in options, elapsed_ms


def test_regular_intervals_take_one_run():
    minute = 60_000
    every = [(n * minute, n * minute + 10_000) for n in range(1, 400)]
    assert ticker_runs(every) == (TickerRun(minute, 10_000, minute, 399),)
    # The cover cuts the third one, and the last one lasts until the end.
    cut = [*every[:2], (180_000, 182_000), (188_000, 190_000), *every[3:9], (600_000, None)]
    assert ticker_runs(cut) == (
        TickerRun(60_000, 10_000, 60_000, 2),
        TickerRun(180_000, 2000, 8000, 2),
        TickerRun(240_000, 10_000, 60_000, 6),
        TickerRun(600_000, None),
    )


# --- Images ---


def test_the_number_of_images_does_not_depend_on_the_duration(make_video, tools, tmp_path):
    video = probe_video(make_video("a.mp4"), tools)

    def images(hours):
        place = tmp_path / str(hours)
        place.mkdir()
        turns = [(n * 10_000, (A, B, C)[n % 3]) for n in range(360 * hours)]
        bumpers = [
            (n * 60_000 + extra, name) for n in range(1, 60 * hours) for extra, name in ((0, A), (9000, None))
        ]
        pieces = (frames_piece(turns), frames_piece(bumpers), ticker([(0, 5000), (60_000, None)]))
        prepare_sponsors(pieces, video, place)
        return sorted(path.name for path in place.glob("*.png"))

    short = images(1)
    assert images(3) == short
    # Three, the first one appearing and three changes; nothing, one and its fade; and the ticker.
    assert len(short) == (3 + 4 + 3 * 4) + (1 + 1 + 4) + 1


def test_what_is_opaque_in_both_stays_opaque():
    def drawn(x, color):
        return rasterize(svg(f'<rect x="{x}" y="0" width="30" height="20" fill="{color}"/>', 40, 20), 40, 20)

    png = mixed(drawn(0, "#ff0000"), drawn(10, "#0000ff"), 0.4, 40, 20)
    image = Image.open(io.BytesIO(png))
    assert image.mode == "RGBA"
    assert [image.getpixel((x, 10)) for x in (5, 20, 35)] == [
        pytest.approx(color, abs=1) for color in ((255, 0, 0, 153), (153, 0, 102, 255), (0, 0, 255, 102))
    ]


# --- Over the video ---

# Not at the instant of a frame at any of the rates.
SHOWN, CHANGED, GONE = 2001, 5003, 8001


def check_frames_piece(times, seen):
    """White from SHOWN, black from CHANGED and nothing from GONE. `seen`, at each of `times`."""
    assert len(seen) == len(times)
    appearing, changing = [], []
    for instant, value in zip(times, seen, strict=True):
        ms = instant * 1000
        if ms < SHOWN or ms >= GONE:
            assert is_recording(value), instant
        elif ms < SHOWN + FADE:
            appearing.append(value)
        elif ms < CHANGED:
            assert value > 245, instant
        elif ms < CHANGED + FADE:
            changing.append(value)
        elif ms < GONE - FADE:
            assert value < 10, instant
    assert appearing == sorted(appearing) and 130 < appearing[0] < 170 and appearing[-1] < 245
    assert changing == sorted(changing, reverse=True) and 180 < changing[0] < 225 and changing[-1] > 30


PIECE = frames_piece([(SHOWN, A), (CHANGED, B), (GONE, None)])
RATES = [("25", GRAY), ("30000/1001", GRAY), ("50", GRAY), ("30", VFR), ("60000/1001", VFR)]


@pytest.mark.parametrize("rate, options", RATES)
def test_every_frame(make_video, compose, folder, tools, run, rate, options):  # noqa: F811
    original = make_video("a.mkv", *options, rate=rate, seconds=SECONDS, size=SIZE)
    intervals = [(1000, 2000), (3000, 4000), (5000, 6000), (9001, None)]
    composed = compose(make_project([0], scale=SCALE, sponsors=(ticker(intervals), PIECE)), original, folder)
    times = instants(original, tools)
    assert max(abs(a - b) for a, b in zip(instants(composed, tools), times, strict=True)) <= Fraction(
        1, 90000
    )
    images = pictures(composed, run)
    check_frames_piece(times, list(map(left, images)))
    for instant, image in zip(times, images, strict=True):
        ms = instant * 1000
        start = next((start for start, end in intervals if start <= ms and (end is None or ms < end)), None)
        if start is None:
            assert all(map(is_recording, band(image))), instant
        else:
            check_band(band(image), ms - start)


def test_the_ticker_does_not_drift(make_video, compose, folder, tools, run):  # noqa: F811
    # Two hours at a frame a minute, with a strip that is not a whole number of pixels: 340.67.
    original = make_video("a.mp4", *GRAY, rate="1/60", seconds=7200, size="1280x720")
    mark = svg(f'<rect x="0" y="0" width="60" height="80" fill="{WHITE}"/>', 511, 80)
    piece = ticker(strip=mark, width=511, height=80)
    composed = compose(make_project([0], sponsors=(piece,)), original, folder)
    times = instants(original, tools)
    assert len(times) == 120
    for instant, image in zip(times, pictures(composed, run, "1280x720"), strict=True):
        row = image[700 * 1280 : 701 * 1280]
        period = 511 * 720 / 1080
        starts = [x for x in range(1, 1280) if row[x] > 128 >= row[x - 1]]
        assert len(starts) in (3, 4)
        for start in starts:
            error = (start + float(instant) * MEDIUM * 1280) % period
            assert min(error, period - error) < 2, instant


@pytest.mark.parametrize("edge", ["top", "bottom"])
def test_the_ticker_is_the_same_at_any_resolution(make_video, compose, folder, tools, run, edge):  # noqa: F811
    """As high and as fast for its size, in proportion to the video."""
    strip = svg(f'<rect x="0" y="0" width="200" height="75" fill="{WHITE}"/>', 1500, 75)
    piece = ticker(strip=strip, width=1500, height=75, edge=edge)
    seen = []
    for size in ("1280x720", "3840x2160"):
        width, height = map(int, size.split("x"))
        original = make_video("a.mp4", *GRAY, "-preset", "ultrafast", rate="5", seconds=2, size=size)
        composed = compose(make_project([5000], sponsors=(piece,)), original, folder)
        image = pictures(composed, run, size)[-1]
        column = [image[y * width + width // 2] for y in range(height)]
        covered = [y for y, value in enumerate(column) if not is_recording(value)]
        row = image[covered[len(covered) // 2] * width :][:width]
        starts = [x for x in range(1, width) if row[x] > 128 >= row[x - 1]]
        seen.append((covered[0] / height, (covered[-1] + 1) / height, starts[0] / width))
    small, large = seen
    assert small == pytest.approx(large, abs=2 / 1280)
    # 1.8 seconds at a twelfth of the width per second.
    assert large[2] == pytest.approx(1500 / 1920 - 1.8 / 12, abs=2 / 1280)
    expected = (0, 75 / 1080) if edge == "top" else (1 - 75 / 1080, 1)
    assert large[:2] == pytest.approx(expected, abs=1 / 2160)


@pytest.mark.parametrize("height", [67, 68])
def test_the_band_at_an_odd_position(make_video, compose, folder, run, height):  # noqa: F811
    # Not in the first row above it, nor missing in its own.
    piece = ticker(strip=svg("", 500, height), width=500, height=height)
    original = make_video("a.mp4", *GRAY, seconds=1, size="1920x1080")
    image = pictures(compose(make_project([5000], sponsors=(piece,)), original, folder), run, "1920x1080")[0]
    column = [image[y * 1920 + 960] for y in range(1080)]
    assert [y for y, value in enumerate(column) if value < 40] == list(range(1080 - height, 1080))


@pytest.mark.parametrize("size", ["1080x1920", "1920x1080"])
def test_fits_in_any_orientation(make_video, compose, folder, run, size):  # noqa: F811
    """A carousel at the bottom left, whole and without changing its proportions."""
    width, height = map(int, size.split("x"))
    piece = frames_piece([(0, A)], "bottom-left", 0, width=361, height=121, offset_x=2, offset_y=4,
                         frames={A: square(WHITE, 361, 121)})  # fmt: skip
    original = make_video("a.mp4", *GRAY, seconds=0.2, size=size)
    (image, *_) = pictures(compose(make_project([5000], sponsors=(piece,)), original, folder), run, size)
    box = Image.frombytes("L", (width, height), image).point(lambda value: 255 * (value > 215)).getbbox()
    x, bottom = math.floor(width * 0.02 + 0.5), height - math.floor(height * 0.04 + 0.5)
    assert box == (x, bottom - 121, x + 361, bottom)


def test_layers_in_order(make_video, compose, folder, tools, run):  # noqa: F811
    """From the bottom: the ticker, the other pieces, the scoreboard and the cover."""
    original = make_video("a.mp4", *GRAY, seconds=SECONDS, size=SIZE)
    wide = {"width": 2160, "height": 1080, "frames": {C: square("#202020", 2160, 1080)}}
    # Over the ticker from 4 s, over the whole video; the last one, over it.
    covering = frames_piece([(4000, C)], "middle-center", 0, **wide)
    last = frames_piece([(0, A)], "middle-left", 0)
    package = project_for(instants(original, tools), layers=(LAYER,), sponsors=(ticker(), covering, last))
    images = pictures(compose(package, original, folder), run)
    for instant, image in zip(instants(original, tools), images, strict=True):
        ms = instant * 1000
        state = state_at(package, instant)
        # Where the scoreboard is hidden, the covering piece would be read.
        if state is not HIDDEN:
            assert read_state(image[: WIDTH * 16], WIDTH) == state
        assert left(image) > 245
        if LAYER_FROM + FADE <= ms < LAYER_TO - FADE:
            # It is 16:9 and the video is wider.
            assert min(band(image)[8:-8]) > 245
        elif ms < LAYER_FROM:
            check_band(band(image), ms)
        elif ms >= LAYER_TO:
            assert all(20 < value < 45 for value in band(image))


# --- Closing screen ---

CLOSING = Closing(screen(CLOSING_GRAY), 2500)


@pytest.mark.parametrize("intro_ms", [0, 3001])
@pytest.mark.parametrize("rate, options", RATES)
def test_closing_screen(make_video, compose, folder, tools, run, rate, options, intro_ms):  # noqa: F811
    """With every piece: the recording keeps its frames, and the screen goes just after the last one."""
    original = make_video("a.mkv", *options, rate=rate, seconds=SECONDS, size=SIZE)
    changes = {"intro": make_intro(intro_ms, color=WHITE)} if intro_ms else {}
    # Until the end: they cannot be seen over the closing screen.
    last = frames_piece([(0, B)], "middle-right", 0)
    package = project_for(
        instants(original, tools), sponsors=(ticker(), PIECE, last), closing=CLOSING, **changes
    )
    composed = compose(package, original, folder)
    before, after = instants(original, tools), instants(composed, tools)
    average = probe_video(original, tools).frame_rate
    intro_count, count = round(intro_ms * average / 1000), round(2500 * average / 1000)
    assert len(after) == intro_count + len(before) + count
    images = pictures(composed, run)
    assert all(middle(image) > 245 for image in images[:intro_count])

    recording = after[intro_count : intro_count + len(before)]
    delay = Fraction(intro_ms, 1000)
    assert max(abs(a - b - delay) for a, b in zip(recording, before, strict=True)) <= Fraction(1, 90000)
    shown = images[intro_count : intro_count + len(before)]
    assert [read_state(image[: WIDTH * 16], WIDTH) for image in shown] == [
        state_at(package, t) for t in before
    ]
    check_frames_piece(before, list(map(left, shown)))
    assert max(map(right, shown)) < 10
    for instant, image in zip(before, shown, strict=True):
        check_band(band(image), instant * 1000)

    closing = after[-count:]
    # It starts when the last frame ends, and they are evenly spaced.
    frame = 1 / average
    late = abs(closing[0] - recording[-1] - frame)
    # With a variable rate, the last frame lasts as the average one, that depends on where it is counted.
    assert late < (frame if options is VFR else Fraction(1, 1000))
    assert abs(closing[-1] + frame - closing[0] - Fraction(5, 2)) < Fraction(1, 1000)
    assert all(58 < middle(image) < 70 for image in images[-count:])


def test_closing_background_around_it(make_video, compose, folder, run):  # noqa: F811
    original = make_video("a.mp4", *GRAY, seconds=1, size="36x64")
    package = make_project([0], closing=Closing(screen(WHITE), 1000))
    image = pictures(compose(package, original, folder), run, "36x64")[-1]
    assert image[32 * 36 + 18] > 245 and image[2 * 36 + 18] < 10


def test_nothing_changes_without_pieces(make_video, tools, folder, tmp_path):  # noqa: F811
    video = probe_video(make_video("a.mp4"), tools)
    overlay = prepare_overlay(make_project([0]), video, folder)
    assert prepare_closing(None, BLACK, video, folder) is None
    args = mp4_args(video, overlay, BALANCED, tmp_path / "out.mp4")
    assert args.count("-i") == 2 and not any("sponsor" in arg for arg in args)
    assert not list(folder.glob("sponsor*")) and not list(folder.glob("closing*"))


# --- Audio and size ---


@pytest.mark.parametrize("codec, intro_ms", [("pcm_s16le", 0), ("aac", 1000), ("pcm_s16le", 1000)])
def test_converted_audio_gets_silence(make_video, make_job, tools, codec, intro_ms):  # noqa: F811
    """If it has to be converted anyway, it lasts as the picture (S4)."""
    original = make_video("a.mkv", "-c:a", codec, seconds=4, size="320x180", inputs=tone(4))
    changes = {"intro": make_intro(intro_ms)} if intro_ms else {}
    result = render(make_job(original, package=make_project([0], closing=CLOSING, **changes))).file
    (video,), (audio,) = streams(result, tools, "video"), streams(result, tools, "audio")
    total = 4 + 2.5 + intro_ms / 1000
    assert float(video["duration"]) == pytest.approx(total, abs=0.05)
    assert float(audio["duration"]) == pytest.approx(total, abs=0.05)
    heard = samples(result, tools)
    end = round((total - 2.5) * AUDIO_RATE)
    assert max(heard[end - AUDIO_RATE : end]) > 1000
    assert max(map(abs, heard[end + AUDIO_RATE // 20 :])) < 30


@pytest.mark.parametrize("slow", [False, True])
def test_size_limit_with_closing(make_video, make_job, tools, slow):  # noqa: F811
    original = make_video("a.mp4", seconds=4, size="640x360")
    package = make_project([0], closing=CLOSING, sponsors=(ticker(), PIECE))
    limit = SizeLimit(700_000, slow=slow)
    result = render(make_job(original, package=package, size_limit=limit)).file
    assert float(streams(result, tools, "video")[0]["duration"]) == pytest.approx(6.5, abs=0.05)
    assert result.stat().st_size < limit.max_bytes * 1.1


def test_the_closing_screen_is_counted(make_video, tools):
    video = probe_video(make_video("a.mp4", "-c:a", "aac", inputs=tone()), tools)
    alone, closing = available_video_bps(video, 10**6), available_video_bps(video, 10**6, closing_ms=2000)
    audio, _ = audio_bps_of(video)
    # Twice as long; and the audio is still copied.
    assert (closing + audio) * 2 == pytest.approx(alone + audio, abs=2)
    size = original_bytes(video)
    estimate = estimate_limit(video, 10**6, closing_ms=2000, original_bytes=size)
    assert estimate.minimum_bytes > estimate_limit(video, 10**6, original_bytes=size).minimum_bytes
    with_closing = estimate_mp4_bytes(video, BALANCED, 0, 2000, original_bytes=size)
    assert with_closing > estimate_mp4_bytes(video, BALANCED, original_bytes=size)
