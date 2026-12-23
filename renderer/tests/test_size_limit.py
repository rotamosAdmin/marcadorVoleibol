"""The scenarios of `limite-de-tamano-del-video` in the `video-composition` spec: size limit, its two modes,
how much it will show and the smaller size proposed."""

import json
import shutil
import subprocess
import tempfile
from dataclasses import replace
from fractions import Fraction
from pathlib import Path
from threading import Event
from types import SimpleNamespace

import pytest

from overlay_samples import make_intro, make_project
from volleyscore_renderer import composition, render_job
from volleyscore_renderer.composition import (
    BALANCED,
    GOOD,
    POOR,
    SOME,
    SizeLimit,
    encoding_for,
    estimate_limit,
    estimate_mp4_bytes,
    format_size,
    mp4_args,
    resized,
    smaller_short_sides,
)
from volleyscore_renderer.errors import JobCancelled
from volleyscore_renderer.placement import place_scoreboard
from volleyscore_renderer.render_job import (
    ANALYZING,
    GENERATING,
    RenderJob,
    render,
    size_notice,
    space_warning,
)
from volleyscore_renderer.video_info import VideoInfo, probe_video

GB = 1024**3
MB = 1024**2
HALF_HOUR = 30 * 60 * 1000


def info(width=1920, height=1080, rate=50, duration_ms=HALF_HOUR, **changes) -> VideoInfo:
    values = {
        "path": Path("C:/partido.mp4"), "stream_index": 0, "duration_ms": duration_ms, "exact_duration": True,
        "width": width, "height": height, "rotation": 0, "frame_rate": Fraction(rate),
        "variable_frame_rate": False, "color_matrix": "bt709", "hdr": False, "deep_color": False,
        "square_pixels": True, "interlaced": False, "audio_codecs": ("aac",), "audio_bitrates": (256_000,),
    }  # fmt: skip
    return VideoInfo(**values | changes)


@pytest.fixture(autouse=True)
def camera_file(monkeypatch):
    """Like a set of a camera: 8 GB, whatever the video."""
    monkeypatch.setattr(composition, "original_bytes", lambda video: 8 * GB)


# --- How much it will show ---


def test_without_loss():
    estimate = estimate_limit(info(), 6 * GB)
    assert estimate.current.level == GOOD
    assert estimate.current.bits_per_pixel == pytest.approx(0.26, abs=0.01)
    assert estimate.fits and not estimate.unneeded and estimate.proposal is None
    assert 5.5 * GB < estimate.current.estimated_bytes <= 6 * GB


def test_it_shows_a_little():
    estimate = estimate_limit(info(), int(1.5 * GB))
    assert estimate.current.level == SOME
    assert estimate.current.bits_per_pixel == pytest.approx(0.063, abs=0.005)
    assert estimate.proposal is None and estimate.needed_bytes is None


def test_two_gb_in_full_hd_looks_good():
    # Like a phone that was compressed with good results: 0.081.
    assert estimate_limit(info(), 2 * GB).current.level == GOOD


def test_much_worse_proposes_full_hd():
    estimate = estimate_limit(info(3840, 2160), 2 * GB)
    assert estimate.current.level == POOR
    assert estimate.current.bits_per_pixel == pytest.approx(0.021, abs=0.002)
    proposal = estimate.proposal
    # In 1440 it would only show a little; in Full HD, nothing.
    assert (proposal.width, proposal.height, proposal.short_side) == (1920, 1080, 1080)
    assert proposal.level == GOOD and proposal.estimated_bytes <= 2 * GB
    assert estimate.needed_bytes is None


def test_the_largest_size_without_loss_is_proposed():
    estimate = estimate_limit(info(3840, 2160), int(3.6 * GB))
    assert estimate.current.level == POOR
    assert (estimate.proposal.short_side, estimate.proposal.level) == (1440, GOOD)


def test_if_none_is_without_loss_the_largest_that_shows_a_little():
    estimate = estimate_limit(info(3840, 2160), 700 * MB)
    # Full HD would still be much worse.
    assert (estimate.proposal.short_side, estimate.proposal.level) == (720, SOME)


def test_accepted_size_is_the_current_one():
    estimate = estimate_limit(info(3840, 2160), 2 * GB, short_side=1080)
    assert (estimate.current.width, estimate.current.height) == (1920, 1080)
    assert estimate.current.level == GOOD and estimate.proposal is None


@pytest.mark.parametrize("width, height", [(1280, 720), (720, 1280), (960, 540)])
def test_no_smaller_size(width, height):
    video = info(width, height)
    estimate = estimate_limit(video, 200 * MB)
    assert estimate.current.level == POOR and estimate.proposal is None
    # What it would take, at that size, to show only a little.
    assert estimate_limit(video, estimate.needed_bytes).current.level == SOME
    assert estimate_limit(video, estimate.needed_bytes - 10 * MB).current.level == POOR


def test_nothing_smaller_is_enough():
    estimate = estimate_limit(info(3840, 2160), 300 * MB)
    assert estimate.current.level == POOR and estimate.proposal is None
    assert estimate_limit(info(3840, 2160), estimate.needed_bytes).current.level == SOME


def test_more_than_the_original():
    video = info()
    high = estimate_mp4_bytes(video, composition.HIGH)
    estimate = estimate_limit(video, 3 * high)
    assert estimate.unneeded and estimate.current.level == GOOD
    # It is not inflated.
    assert estimate.current.estimated_bytes == pytest.approx(high, rel=0.01)


def test_too_small():
    estimate = estimate_limit(info(), 50 * MB)
    assert not estimate.fits
    # 30 minutes of audio alone take 55 MB.
    assert 56 * MB < estimate.minimum_bytes < 100 * MB
    assert estimate_limit(info(), estimate.minimum_bytes).fits


def test_the_intro_is_counted():
    alone, with_intro = estimate_limit(info(), 2 * GB), estimate_limit(info(), 2 * GB, intro_ms=60_000)
    assert with_intro.current.bits_per_pixel < alone.current.bits_per_pixel
    assert with_intro.minimum_bytes > alone.minimum_bytes


# --- The audio ---


def test_copied_audio_weighs_what_it_weighs():
    small = estimate_limit(info(audio_bitrates=(64_000,)), 2 * GB)
    large = estimate_limit(info(audio_bitrates=(320_000,)), 2 * GB)
    assert small.current.bits_per_pixel > large.current.bits_per_pixel
    assert not small.approximate


def test_converted_audio_is_256_kbps():
    converted = estimate_limit(info(audio_codecs=("pcm_s16le",), audio_bitrates=(1_536_000,)), 2 * GB)
    assert converted.current.bits_per_pixel == pytest.approx(
        estimate_limit(info(), 2 * GB).current.bits_per_pixel
    )
    # With an intro, it is always converted.
    with_intro = estimate_limit(info(audio_bitrates=(64_000,)), 2 * GB, intro_ms=1)
    assert with_intro.current.bits_per_pixel == pytest.approx(
        estimate_limit(info(), 2 * GB, intro_ms=1).current.bits_per_pixel
    )


def test_unknown_audio_rate():
    estimate = estimate_limit(info(audio_bitrates=(None,)), 2 * GB)
    assert estimate.approximate
    assert estimate.current.bits_per_pixel == pytest.approx(
        estimate_limit(info(), 2 * GB).current.bits_per_pixel
    )
    assert not estimate_limit(info(audio_codecs=(), audio_bitrates=()), 2 * GB).approximate


def test_audio_rate_is_read(make_video, tools):
    tone = ("-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=2")
    path = make_video("a.mp4", "-c:a", "aac", "-b:a", "128k", inputs=tone)
    (rate,) = probe_video(path, tools).audio_bitrates
    assert 100_000 < rate < 160_000
    assert probe_video(make_video("b.mp4"), tools).audio_bitrates == ()


# --- Smaller size ---


@pytest.mark.parametrize("width, height, short_side, expected", [
    (3840, 2160, 1080, (1920, 1080)), (2160, 3840, 1080, (1080, 1920)), (3840, 2160, 1440, (2560, 1440)),
    (1920, 1080, 720, (1280, 720)), (3840, 1644, 1080, (2522, 1080)), (1920, 1080, None, (1920, 1080)),
])  # fmt: skip
def test_resized(width, height, short_side, expected):
    output = resized(info(width, height), short_side)
    assert (output.width, output.height) == expected
    assert output.width % 2 == output.height % 2 == 0
    assert output.frame_rate == 50 and output.duration_ms == HALF_HOUR


@pytest.mark.parametrize("width, height, expected", [
    (3840, 2160, (1440, 1080, 720)), (2160, 3840, (1440, 1080, 720)), (4096, 2304, (2160, 1440, 1080, 720)),
    (1920, 1080, (720,)), (1280, 720, ()), (640, 360, ()),
])  # fmt: skip
def test_smaller_short_sides(width, height, expected):
    assert smaller_short_sides(info(width, height)) == expected


def test_scoreboard_keeps_its_place_and_proportion():
    package = make_project([0])
    large, small = place_scoreboard(package, 3840, 2160), place_scoreboard(package, 1920, 1080)
    for name in ("x", "y", "width", "height"):
        assert abs(getattr(large, name) / 2 - getattr(small, name)) <= 1


# --- The command ---


def test_without_limit_nothing_changes(tmp_path):
    video = info()
    overlay = SimpleNamespace(
        input_args=("-i", "overlay"),
        placement=place_scoreboard(make_project([0]), 1920, 1080),
        layers=(),
        layer_args=(),
        sponsors=(),
        sponsor_args=(),
    )
    encoding = encoding_for(BALANCED, None, video)
    before = mp4_args(video, overlay, BALANCED, tmp_path / "a.mp4")
    assert mp4_args(video, overlay, encoding, tmp_path / "a.mp4") == before
    assert "-maxrate" not in before and "scale=" not in " ".join(before)


def test_fast_mode_command():
    encoding = encoding_for(BALANCED, SizeLimit(2 * GB), info())
    available = composition.available_video_bps(info(), 2 * GB)
    assert encoding.args() == [
        "-preset", "faster", "-crf", "18", "-maxrate", str(available), "-bufsize", str(2 * available),
    ]  # fmt: skip


def test_slow_mode_is_not_inflated():
    video = info()
    high = composition._high_video_bps(video, 0)
    assert encoding_for(BALANCED, SizeLimit(100 * GB, slow=True), video).rate == high
    assert encoding_for(BALANCED, SizeLimit(2 * GB, slow=True), video).rate < high


# --- Generating ---

NOISY = ("-vf", "noise=alls=12:allf=t", "-preset", "veryfast", "-crf", "16")


@pytest.fixture
def folder(tmp_path):
    folder = tmp_path / "Vídeos"
    folder.mkdir()
    return folder


@pytest.fixture
def temporary(tmp_path, monkeypatch):
    path = tmp_path / "temp"
    path.mkdir()
    monkeypatch.setattr(tempfile, "tempdir", str(path))
    return path


@pytest.fixture
def real_size(monkeypatch):
    monkeypatch.setattr(composition, "original_bytes", lambda video: video.path.stat().st_size)


@pytest.fixture
def make_job(tools, folder, real_size):
    def make(path, **changes):
        values = {
            "package": make_project([0, 500, 1000]), "video": probe_video(path, tools), "tools": tools,
            "folder": folder, "name": "Final",
        }  # fmt: skip
        return RenderJob(**values | changes)

    return make


@pytest.fixture
def noisy(make_video):
    """Hard to compress, as if recorded by a camera: the limit is what decides."""
    tone = ("-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=6")
    return make_video(
        "noisy.mp4", *NOISY, "-c:a", "aac", "-b:a", "128k", seconds=6, size="1280x720", inputs=tone
    )


def video_size(path, tools):
    command = [tools.ffprobe, "-v", "error", "-of", "json", "-count_frames", "-show_streams", path]
    data = json.loads(subprocess.run(command, check=True, capture_output=True, encoding="utf-8").stdout)
    (stream,) = [stream for stream in data["streams"] if stream["codec_type"] == "video"]
    return stream["width"], stream["height"], stream["nb_read_frames"], stream["avg_frame_rate"]


@pytest.mark.parametrize("slow", [False, True])
def test_size_limit(noisy, make_job, tools, folder, temporary, slow):
    limit = 2 * MB
    job = make_job(noisy, size_limit=SizeLimit(limit, slow=slow))
    seen = []
    result = render(job, seen.append)
    size = result.file.stat().st_size
    if slow:
        # Close to the limit, without going over.
        assert 0.8 * limit < size <= limit
    else:
        # With a picture this hard, the ceiling is not exact; it is said.
        assert size <= 1.1 * limit
        assert (size > limit) == any("algo más que el máximo" in notice for notice in result.notices)
    assert video_size(result.file, tools) == video_size(noisy, tools)
    assert list(folder.iterdir()) == [result.file] and list(temporary.iterdir()) == []
    phases = [progress.phase for progress in seen if progress.fraction is not None]
    assert (ANALYZING in phases) == slow
    assert phases[-1] == GENERATING
    if slow:
        assert phases.index(GENERATING) > max(i for i, phase in enumerate(phases) if phase == ANALYZING)


@pytest.mark.parametrize("another_pass, expected", [(False, 10), (True, 30)])
def test_time_left_counts_both_phases(monkeypatch, another_pass, expected):
    clock = [100.0]
    monkeypatch.setattr(render_job.time, "monotonic", lambda: clock[0])
    seen = []
    on_time = render_job._phase_progress(60_000, seen.append, ANALYZING, another_pass=another_pass)
    clock[0] += 10
    on_time(30_000)
    # 10 s more for this half, and 20 s for the second pass, as long as this one.
    assert seen[-1] == render_job.Progress(ANALYZING, 0.5, expected)


def test_limit_larger_than_needed(make_video, make_job):
    simple = make_video("simple.mp4", seconds=4, size="640x360")
    job = make_job(simple, size_limit=SizeLimit(500 * MB, slow=True))
    result = render(job)
    assert result.file.stat().st_size < 50 * MB
    assert any("no ha hecho falta llegar al máximo" in notice for notice in result.notices)


def test_smaller_size_accepted(make_video, make_job, tools):
    original = make_video("4k.mp4", "-preset", "ultrafast", seconds=1, size="3840x2160")
    job = make_job(original, size_limit=SizeLimit(5 * MB), short_side=1080)
    result = render(job)
    width, height, frames, rate = video_size(result.file, tools)
    assert (width, height) == (1920, 1080)
    assert (frames, rate) == video_size(original, tools)[2:]


def test_smaller_size_with_intro(make_video, make_job, tools):
    original = make_video("a.mp4", "-preset", "ultrafast", seconds=1, size="1280x720")
    package = make_project([0], intro=make_intro(1000))
    job = make_job(original, package=package, size_limit=SizeLimit(5 * MB), short_side=360)
    width, height, frames, _ = video_size(render(job).file, tools)
    assert (width, height, frames) == (640, 360, "50")


@pytest.mark.parametrize("phase", [ANALYZING, GENERATING])
def test_cancel_slow(noisy, make_job, folder, temporary, phase):
    cancel = Event()
    job = make_job(noisy, size_limit=SizeLimit(2 * MB, slow=True))

    def on_progress(progress):
        if progress.phase == phase and progress.fraction:
            cancel.set()

    with pytest.raises(JobCancelled):
        render(job, on_progress, cancel)
    assert list(folder.iterdir()) == [] and list(temporary.iterdir()) == []


# --- Notices ---


def test_over_the_limit_is_said(tmp_path):
    file = tmp_path / "a.mp4"
    file.write_bytes(b"x" * 1100)
    job = SimpleNamespace(size_limit=SizeLimit(1000))
    assert "algo más que el máximo" in size_notice(job, file)
    assert size_notice(SimpleNamespace(size_limit=SizeLimit(1150)), file) is None
    assert size_notice(SimpleNamespace(size_limit=None), file) is None


def test_size_that_cannot_be_read_gives_no_notice(tmp_path):
    """The video is already saved: it is not a reason to fail."""
    job = SimpleNamespace(size_limit=SizeLimit(1000))
    assert size_notice(job, tmp_path / "missing.mp4") is None


def test_space_with_limit(make_video, make_job, monkeypatch):
    job = make_job(make_video("a.mp4"), size_limit=SizeLimit(2 * GB))
    monkeypatch.setattr(shutil, "disk_usage", lambda path: SimpleNamespace(free=int(1.5 * GB)))
    assert space_warning(job) == (
        "Puede faltar espacio en el disco: el resultado puede ocupar 2,0 GB y quedan 1,5 GB libres."
    )
    assert space_warning(replace(job, size_limit=SizeLimit(GB))) is None


def test_space_for_the_analysis(make_video, make_job, monkeypatch, tmp_path):
    job = make_job(make_video("a.mp4"), size_limit=SizeLimit(GB, slow=True))
    long = replace(
        job, video=replace(job.video, width=3840, height=2160, frame_rate=Fraction(50), duration_ms=HALF_HOUR)
    )
    analysis = composition.analysis_bytes(long.output_video)
    # A few bytes per block of 16x16 pixels and frame: some GB for a set in 4K.
    assert 10 * GB < analysis < 13 * GB
    monkeypatch.setattr(shutil, "disk_usage", lambda path: SimpleNamespace(free=int(GB + analysis / 2)))
    monkeypatch.setattr(render_job, "_same_disk", lambda first, second: True)
    assert "Puede faltar espacio" in space_warning(long)
    assert space_warning(replace(long, size_limit=SizeLimit(GB))) is None
    monkeypatch.setattr(render_job, "_same_disk", lambda first, second: False)
    assert "archivos temporales" in space_warning(long)


def test_format_size():
    assert format_size(int(1.51 * GB)) == "1,5 GB"
    assert format_size(int(1.51 * GB), up=True) == "1,6 GB"
    assert format_size(57 * MB + 1, up=True) == "57,1 MB"
