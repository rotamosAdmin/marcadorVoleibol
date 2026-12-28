"""The adjustments proposed for a recording (`image-adjustments`, "Ajuste automático")."""

import random
import subprocess
from dataclasses import replace

import pytest
from PIL import Image, ImageDraw

from volleyscore_renderer.auto_adjust import MAX_PROPOSED, Measures, measure, suggest
from volleyscore_renderer.bridge import Bridge
from volleyscore_renderer.image_adjustments import LIMIT, ImageAdjustments, adjust
from volleyscore_renderer.video_measure import MOMENTS, moments

UNREADABLE = "No se puede analizar la grabación."
NOTHING = dict.fromkeys(("brightness", "contrast", "shadows", "saturation", "temperature"), 0)
CORRECT = Measures(darkest=0.05, dark=0.3, middle=0.45, lightest=0.9, color=30, cast=(0, 0))


# --- The rule ---


def test_correct():
    assert suggest([CORRECT] * 3) == ImageAdjustments()


def proposed(**changes):
    return suggest([replace(CORRECT, **changes)])


def test_dark():
    adjustments = proposed(darkest=0.01, dark=0.08, middle=0.2, lightest=0.75)
    assert adjustments.brightness > 20 and adjustments.shadows > 0
    assert adjustments.saturation == adjustments.temperature == 0


def test_light():
    adjustments = proposed(dark=0.6, middle=0.75, lightest=1)
    assert adjustments.brightness < -10 and adjustments.shadows == 0


def test_flat():
    adjustments = proposed(darkest=0.25, dark=0.35, middle=0.45, lightest=0.7)
    assert adjustments.contrast > 10 and adjustments.brightness == 0


def test_contrast_does_not_burn_what_is_light():
    assert proposed(darkest=0.4, dark=0.45, middle=0.5, lightest=1).contrast == 0


def test_washed_out():
    assert proposed(color=11).saturation > 20
    assert proposed(color=60).saturation == 0


def test_black_and_white_stays():
    assert proposed(color=1).saturation == 0


def test_warm_and_cold():
    warm, cold = proposed(cast=(-9, 6)), proposed(cast=(9, -6))
    assert warm.temperature < -20 and cold.temperature == -warm.temperature
    # A slight one is left.
    assert proposed(cast=(-1, 1)).temperature == 0


def test_little_gray():
    """With gray in too few moments, there is nothing to trust."""
    assert proposed(cast=None).temperature == 0
    warm = replace(CORRECT, cast=(-9, 6))
    without = replace(CORRECT, cast=None)
    assert suggest([warm, without, without]).temperature == 0


def test_never_further_than_the_limit():
    seed = random.Random(7)
    for _ in range(2000):
        lights = sorted(seed.random() for _ in range(4))
        cast = (seed.uniform(-16, 16), seed.uniform(-16, 16))
        adjustments = suggest([Measures(*lights, seed.uniform(0, 112), cast)])
        assert adjustments is None or max(map(abs, adjustments.details().values())) <= MAX_PROPOSED
    for light in (0, 0.5, 1):
        suggest([Measures(light, light, light, max(light, 0.2), 0, None)])


def test_a_strange_moment_does_not_count():
    strange = Measures(0.8, 0.9, 0.95, 1, 100, (-16, 16))
    assert suggest([CORRECT] * 5 + [strange] * 4) == ImageAdjustments()


def test_almost_black_moments_do_not_count():
    black = Measures(0, 0, 0.01, 0.03, 0, None)
    assert suggest([CORRECT] + [black] * 9) == ImageAdjustments()
    assert suggest([black]) is None and suggest([]) is None


# --- From pixels ---


def channels(*areas):
    """Of a picture with `(pixels, y, u, v)` in each area."""
    return [bytes(value for area in areas for value in [area[channel]] * area[0]) for channel in (1, 2, 3)]


def test_measures():
    measures = measure(*channels((500, 16, 128, 128), (300, 126, 128, 128), (200, 235, 128, 128)))
    assert (measures.darkest, measures.dark, measures.lightest) == (0, 0, 1)
    assert measures.middle == pytest.approx(0.5, abs=0.01)
    assert measures.color == 0 and measures.cast == (0, 0)


@pytest.mark.parametrize("floor", [(150, 80, 170), (110, 170, 90), (120, 100, 95)],
                         ids=["orange", "blue", "green"])  # fmt: skip
def test_floor_of_a_strong_color(floor):
    """Neutral light: only the walls, much smaller, say so."""
    moment = measure(*channels((800, *floor), (120, 200, 128, 128), (80, 30, 128, 128)))
    assert moment.cast == (0, 0) and suggest([moment]).temperature == 0
    only_floor = measure(*channels((980, *floor), (20, 200, 128, 128)))
    assert only_floor.cast is None and suggest([only_floor]).temperature == 0


def test_warm_light_over_a_floor_of_a_strong_color():
    moment = measure(*channels((700, 150, 72, 176), (200, 180, 118, 135), (100, 30, 122, 132)))
    adjustments = suggest([moment])
    assert adjustments.temperature < -20
    _, u, v = adjust(adjustments, 180, 118, 135)
    assert abs(u - 128) + abs(v - 128) < 10 + 7


def test_moments():
    times = moments(1_000_000)
    assert len(times) == MOMENTS == 24 and times == sorted(set(times))
    assert times[0] == 50_000 and times[-1] == pytest.approx(950_000, abs=1)


# --- From a video ---


@pytest.fixture
def api():
    return Bridge(None, None, None, None)


@pytest.fixture
def court(tools, tmp_path):
    """A sports hall, with `change` over each value of its picture; in the middle second, something else."""

    def make(change=lambda red, green, blue: (red, green, blue), *, seconds=5):
        image = Image.new("RGB", (640, 360), (150, 150, 150))
        draw = ImageDraw.Draw(image)
        draw.rectangle((0, 0, 640, 40), fill=(235, 235, 235))
        draw.rectangle((0, 40, 640, 80), fill=(30, 30, 30))
        draw.rectangle((0, 170, 640, 360), fill=(200, 120, 60))
        for x in range(20, 640, 80):
            draw.rectangle((x, 130, x + 20, 230), fill=(30, 60, 160))
            draw.rectangle((x + 40, 130, x + 60, 230), fill=(20, 20, 20))
        image.putdata([tuple(min(255, max(0, round(value))) for value in change(*pixel))
                       for pixel in image.get_flattened_data()])  # fmt: skip
        still, path = tmp_path / "court.png", tmp_path / "Peñón.mp4"
        image.save(still)
        middle = seconds // 2
        subprocess.run(
            [tools.ffmpeg, "-v", "error", "-y", "-loop", "1", "-framerate", "25", "-t", str(seconds),
             "-i", still, "-vf",
             f"drawbox=t=fill:color=white:enable='gte(t,{middle})*lt(t,{middle + 1})',"
             "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=colorspace=bt709",
             "-c:v", "libx264", "-preset", "ultrafast", path],
            check=True, stdin=subprocess.DEVNULL, timeout=60,
        )  # fmt: skip
        return str(path)

    return make


def test_correct_recording(api, court):
    assert api.suggest_adjustments(court()) == {"errors": [], "adjustments": NOTHING}


def test_dark_recording(api, court, system_temporary):
    path = court(lambda *pixel: [255 * (value / 255) ** 1.9 * 0.7 for value in pixel])
    answer = api.suggest_adjustments(path)
    adjustments = answer["adjustments"]
    assert answer["errors"] == [] and adjustments["brightness"] > 10
    assert max(map(abs, adjustments.values())) <= MAX_PROPOSED < LIMIT
    # Always the same, and nothing is left.
    assert api.suggest_adjustments(path) == answer
    assert list(system_temporary.iterdir()) == []


def test_warm_recording(api, court):
    path = court(lambda red, green, blue: (red * 1.06, green, blue * 0.88))
    assert api.suggest_adjustments(path)["adjustments"]["temperature"] < 0


def test_washed_out_recording(api, court):
    def fade(*pixel):
        gray = sum(pixel) / 3
        return [gray + (value - gray) * 0.2 for value in pixel]

    adjustments = api.suggest_adjustments(court(fade))["adjustments"]
    assert adjustments["saturation"] > 0 and adjustments["temperature"] == 0


def test_black_recording(api, make_video):
    path = make_video("black.mp4", "-vf", "drawbox=t=fill:color=black")
    assert api.suggest_adjustments(str(path)) == {"errors": [UNREADABLE], "adjustments": None}


def test_unreadable(api, tmp_path):
    path = tmp_path / "a.mp4"
    path.write_bytes(b"nothing")
    for file in (path, tmp_path / "missing.mp4"):
        answer = api.suggest_adjustments(str(file))
        assert answer["adjustments"] is None and len(answer["errors"]) == 1
    with pytest.raises(ValueError):
        api.suggest_adjustments("a.mp4")
