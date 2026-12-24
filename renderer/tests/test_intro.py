"""The screens before the recording, frame by frame (F2)."""

from fractions import Fraction

import pytest

from overlay_samples import HEIGHT, WIDTH, make_project, read_state, screen, screen_part
from test_overlay import (  # noqa: F401
    GRAY,
    LAYER,
    SCALE,
    SIZE,
    VFR,
    check_layer_seen,
    folder,
    instants,
    layer_seen,
    project_for,
    run,
    state_at,
)
from volleyscore_renderer.composition import mp4_args
from volleyscore_renderer.intro import prepare_intro
from volleyscore_renderer.overlay import KEEP_TIMESTAMPS, composition_filter, prepare_overlay
from volleyscore_renderer.project_package import Intro, IntroScreen
from volleyscore_renderer.size_limit import BALANCED
from volleyscore_renderer.video_info import probe_video

SECONDS = 12
# Not a whole number of frames at any rate.
FIRST_MS, SECOND_MS = 3001, 4250
# Read in full range.
WHITE, BLACK, BACKGROUND = 255, 0, "#808080"


INTRO = Intro(
    BACKGROUND, (IntroScreen(screen("#ffffff"), FIRST_MS), IntroScreen(screen("#000000"), SECOND_MS))
)


@pytest.fixture
def compose(tools, run, tmp_path):  # noqa: F811
    """Lossless, so that the pixels can be read."""

    def compose(package, path, folder):  # noqa: F811
        video = probe_video(path, tools)
        overlay = prepare_overlay(package, video, folder)
        intro = prepare_intro(package.intro, video, folder)
        output = tmp_path / "composed.mp4"
        run("-i", video.path, *overlay.input_args, *(intro.input_args if intro else ()), *overlay.layer_args,
            "-filter_complex", composition_filter(video, overlay, intro), "-map", "[out]",
            *KEEP_TIMESTAMPS, "-c:v", "libx264", "-qp", "0", output, cwd=folder)  # fmt: skip
        return output, intro

    return compose


def frames(path, run, width, height):  # noqa: F811
    pixels = run("-i", path, "-vf", "scale=out_range=pc,format=gray", "-fps_mode", "passthrough",
                 "-f", "rawvideo", "-")  # fmt: skip
    size = width * height
    return [pixels[at : at + size] for at in range(0, len(pixels), size)]


def check_intro_and_recording(original, composed, intro, package, tools, run):  # noqa: F811
    duration = Fraction(FIRST_MS + SECOND_MS, 1000)
    before, after = instants(original, tools), instants(composed, tools)
    count = intro.frame_count
    assert count == round(duration * probe_video(original, tools).frame_rate)
    assert len(after) == count + len(before)
    # The intro: evenly spaced from the start, the first screen and then the second.
    assert after[:count] == [Fraction(round(n * duration * 90000 / count), 90000) for n in range(count)]
    pictures = frames(composed, run, WIDTH, int(SIZE.split("x")[1]))
    centers = [picture[len(picture) // 2 + WIDTH // 2] for picture in pictures[:count]]
    first = Fraction(FIRST_MS, 1000)
    assert centers == [WHITE if instant < first else BLACK for instant in after[:count]]
    # The recording: each frame moved exactly by the duration of the intro, with the scoreboard at its time.
    moved = [instant - duration for instant in after[count:]]
    assert max(abs(a - b) for a, b in zip(moved, before, strict=True)) <= Fraction(1, 90000)
    seen = [read_state(picture[: WIDTH * HEIGHT], WIDTH) for picture in pictures[count:]]
    assert seen == [state_at(package, instant) for instant in before]
    assert len(set(seen)) > 40


@pytest.mark.parametrize("rate", ["25", "30000/1001", "30", "50", "60"])
def test_every_frame_at_constant_rate(make_video, compose, folder, tools, run, rate):  # noqa: F811
    original = make_video("a.mp4", *GRAY, rate=rate, seconds=SECONDS, size=SIZE)
    package = project_for(instants(original, tools), intro=INTRO)
    composed, intro = compose(package, original, folder)
    check_intro_and_recording(original, composed, intro, package, tools, run)


@pytest.mark.parametrize("rate", ["30", "60000/1001"])
def test_every_frame_at_variable_rate(make_video, compose, folder, tools, run, rate):  # noqa: F811
    original = make_video("a.mkv", *VFR, rate=rate, seconds=SECONDS, size=SIZE)
    assert probe_video(original, tools).variable_frame_rate
    package = project_for(instants(original, tools), intro=INTRO)
    composed, intro = compose(package, original, folder)
    check_intro_and_recording(original, composed, intro, package, tools, run)


@pytest.mark.parametrize("size, inside, outside", [
    # Wider than 16:9: bands at the sides.
    ("128x64", (64, 2), (1, 32)),
    # Narrower: above and below.
    ("64x64", (2, 32), (32, 1)),
    ("36x64", (2, 32), (18, 1)),
])  # fmt: skip
def test_other_proportions(make_video, compose, folder, run, size, inside, outside):  # noqa: F811
    width, height = map(int, size.split("x"))
    original = make_video("a.mp4", *GRAY, seconds=1, size=size)
    composed, _ = compose(make_project([0], intro=INTRO), original, folder)
    first = frames(composed, run, width, height)[0]
    assert first[inside[1] * width + inside[0]] == WHITE
    assert 120 < first[outside[1] * width + outside[0]] < 136


def test_rotated(make_video, compose, folder, tools, run, tmp_path):  # noqa: F811
    original = tmp_path / "rotated.mp4"
    run("-display_rotation", "90", "-i", make_video("a.mp4", *GRAY, seconds=1, size="128x64"), "-c", "copy",
        original)  # fmt: skip
    video = probe_video(original, tools)
    assert (video.width, video.height) == (64, 128)
    composed, intro = compose(make_project([0], intro=INTRO), original, folder)
    first = frames(composed, run, 64, 128)[0]
    assert first[64 * 64 + 32] == WHITE
    assert 120 < first[2 * 64 + 32] < 136


def test_one_screen(make_video, compose, folder, tools, run):  # noqa: F811
    original = make_video("a.mp4", *GRAY, seconds=1, size=SIZE)
    package = make_project([0], intro=Intro(BACKGROUND, (IntroScreen(screen("#000000"), 3000),)))
    composed, intro = compose(package, original, folder)
    assert intro.frame_count == 75
    assert instants(composed, tools)[75] == 3


@pytest.mark.parametrize("rate", ["25", "30000/1001"])
def test_layer_moves_with_the_recording(make_video, compose, folder, tools, run, rate):  # noqa: F811
    # As the cover over the video after the line-up.
    original = make_video("a.mp4", *GRAY, rate=rate, seconds=SECONDS, size=SIZE)
    package = project_for(instants(original, tools), intro=INTRO, layers=(LAYER,))
    composed, intro = compose(package, original, folder)
    check_intro_and_recording(original, composed, intro, package, tools, run)
    seen = layer_seen(composed, run)
    # Not over the screens, which are white and then black.
    assert set(seen[: intro.frame_count]) <= {WHITE, BLACK}
    check_layer_seen(instants(original, tools), seen[intro.frame_count :])


def test_transparent_screen_shows_the_first_frame(make_video, compose, folder, run):  # noqa: F811
    original = make_video("a.mp4", *GRAY, seconds=1, size=SIZE)
    # White only in the bottom half, over a black background that is not used.
    intro = Intro("#000000", (IntroScreen(screen_part("#ffffff", top=540), 1000, transparent=True),))
    composed, _ = compose(make_project([0], intro=intro), original, folder)
    first = frames(composed, run, WIDTH, 64)[0]
    assert first[48 * WIDTH + WIDTH // 2] == WHITE
    # Above it and at the sides, the first frame of the recording.
    assert 120 < first[20 * WIDTH + WIDTH // 2] < 136
    assert 120 < first[48 * WIDTH + 1] < 136


def test_nothing_without_screens(make_video, tools, folder):  # noqa: F811
    video = probe_video(make_video("a.mp4"), tools)
    assert prepare_intro(Intro(), video, folder) is None
    assert list(folder.iterdir()) == []


def test_without_intro_the_command_does_not_change(make_video, tools, folder, tmp_path):  # noqa: F811
    tone = ("-f", "lavfi", "-i", "sine=duration=2")
    video = probe_video(make_video("a.mp4", "-c:a", "aac", inputs=tone), tools)
    overlay = prepare_overlay(make_project([0]), video, folder)
    output = tmp_path / "out.mp4"
    args = mp4_args(video, overlay, BALANCED, output)
    assert args == mp4_args(video, overlay, BALANCED, output, None)
    # As it was before the intro existed.
    assert args[args.index("-filter_complex") + 1] == (
        "[0:0]settb=1/90000[base];[1:v]format=rgba[scoreboard];"
        "[base][scoreboard]overlay=0:0:format=yuv420:shortest=1:eof_action=repeat[out]"
    )
    assert args[args.index("-map", args.index("[out]")) + 1 :][:4] == ["0:a:0", "-c:a:0", "copy", "-movflags"]
    assert "intro.ffconcat" not in args
