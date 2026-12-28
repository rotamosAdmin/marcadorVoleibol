"""Each scenario of the `windows-desktop-app` spec about generating, through the bridge, with real files."""

import base64
import logging
import tempfile
import time
from types import SimpleNamespace

import pytest

from volleyscore_renderer import render_job
from volleyscore_renderer.bridge import Bridge
from volleyscore_renderer.errors import RendererError
from volleyscore_renderer.preview_job import PreviewJobs
from volleyscore_renderer.storage import Storage
from volleyscore_renderer.video_job import VideoJobs
from volleyscore_renderer.windows_files import output_name

SIZE = "320x180"
# Long enough to be cancelled while FFmpeg is working.
LONG = {"seconds": 30, "rate": "30", "size": "1280x720"}


def wait(condition, seconds=60):
    end = time.monotonic() + seconds
    while not condition():
        assert time.monotonic() < end, "timed out"
        time.sleep(0.01)


@pytest.fixture
def temporary(tmp_path, monkeypatch):
    """Where the temporary files of the job go."""
    path = tmp_path / "temp"
    path.mkdir()
    monkeypatch.setattr(tempfile, "tempdir", str(path))
    return path


@pytest.fixture
def folder(tmp_path):
    folder = tmp_path / "Vídeos" / "Temporada 26"
    folder.mkdir(parents=True)
    return folder


@pytest.fixture
def host():
    asked = []

    def ask(start):
        asked.append(start)
        return "C:\\elegido"

    return SimpleNamespace(asked=asked, ask_video=ask, ask_folder=ask)


@pytest.fixture
def opened():
    return []


@pytest.fixture
def jobs(tmp_path):
    jobs = VideoJobs(tmp_path / "data" / "cola")
    yield jobs
    jobs.close()


@pytest.fixture
def api(tmp_path, jobs, host, opened):
    return Bridge(Storage(tmp_path / "data"), jobs, PreviewJobs(str), host, opened.append)


@pytest.fixture
def ready(make_package, make_video, folder):
    """Arguments for `prepare_video`, with a short video. `changes` are the instants of the scoreboard."""

    def make(changes=(0, 500, 1000), **video):
        values = {"seconds": 2, "size": SIZE} | video
        path = make_video("Peñón.mp4", "-preset", "ultrafast", **values)
        states = [
            {"fromMs": ms, "frame": f"overlay/frames/{number:04}.svg"}
            for number, ms in enumerate(changes, start=1)
        ]
        package = make_package(timeline={"states": states, "endMs": None})
        content = base64.b64encode(package.read_bytes()).decode()
        # It is a copy: from now on, it does not matter what happens to the project.
        package.unlink()
        return ["id-1", content, str(path), str(folder), "fast", None]

    return make


def status(api):
    """The video being generated, or else the last one finished, as the interface sees it in the queue."""
    jobs = api.video_queue()["jobs"]
    job = next((job for job in jobs if job["state"] in ("running", "waiting")), jobs[0] if jobs else None)
    if job is None:
        return {"state": "idle"}
    keys = {
        "running": ["cancelling", "phase", "fraction", "remainingSeconds"],
        "waiting": ["cancelling", "phase", "fraction", "remainingSeconds"],
        "done": ["path", "notices"],
        "failed": ["error"],
        "cancelled": [],
    }[job["state"]]
    return {"state": "running" if job["state"] == "waiting" else job["state"]} | {
        key: job[key] for key in ["projectId", "name", *keys]
    }


def cancel(api):
    """The one running, whichever it is."""
    running = next((job for job in api.video_queue()["jobs"] if job["state"] == "running"), None)
    return running is not None and api.cancel_video(running["id"])


def open_result_folder(api):
    done = next((job for job in api.video_queue()["jobs"] if job["state"] == "done"), None)
    if done is None:
        raise ValueError("There is no result")
    api.open_video_folder(done["id"])


def start(api, args):
    prepared = api.prepare_video(*args)
    assert prepared["errors"] == []
    api.enqueue_video(prepared["id"])
    return prepared


def finish(api):
    wait(lambda: status(api)["state"] != "running")
    return status(api)


# --- Choosing ---


def test_dialogs_start_where_the_previous_one_was(api, host, tmp_path):
    assert api.choose_video(None) == api.choose_folder(None) == "C:\\elegido"
    api.choose_video(str(tmp_path / "a.mp4"))
    api.choose_folder(str(tmp_path))
    assert host.asked == [None, None, tmp_path, tmp_path]


@pytest.mark.parametrize("path", ["a.mp4", "..\\a.mp4", "", None, 3, "C:\\a\0.mp4"])
def test_invalid_path(api, path):
    with pytest.raises(ValueError):
        api.check_video(path)


def test_check_video(api, make_video):
    path = make_video("Peñón.mp4", size=SIZE)
    assert api.check_video(str(path)) == {
        "found": True, "name": "Peñón.mp4", "folder": str(path.parent),
        "width": 320, "height": 180, "durationMs": 2000, "errors": [], "warnings": [],
    }  # fmt: skip


def test_video_that_was_moved(api, tmp_path):
    check = api.check_video(str(tmp_path / "Peñón.mp4"))
    assert not check["found"] and check["errors"] == []


def test_file_that_is_not_a_video(api, tmp_path):
    path = tmp_path / "a.mp4"
    path.write_bytes(b"nothing")
    check = api.check_video(str(path))
    assert check["found"] and check["width"] is None and len(check["errors"]) == 1


# --- Preparing ---


def test_nothing_is_wrong(api, ready, folder, temporary):
    prepared = api.prepare_video(*ready())
    assert prepared["id"] and prepared["warnings"] == []
    assert status(api) == {"state": "idle"}
    assert list(folder.iterdir()) == list(temporary.iterdir()) == []


def test_package_that_is_not_valid(api, ready):
    args = ready()
    args[1] = base64.b64encode(b"nothing").decode()
    prepared = api.prepare_video(*args)
    assert prepared["id"] is None and "no es un ZIP" in prepared["errors"][0]


@pytest.mark.parametrize("index, value", [(0, 3), (1, "no!"), (2, "a.mp4"), (3, None), (4, "best"), (5, 3)])
def test_invalid_arguments(api, ready, index, value):
    args = ready()
    args[index] = value
    with pytest.raises((ValueError, TypeError)):
        api.prepare_video(*args)


def test_missing_folder(api, ready, folder):
    args = ready()
    folder.rmdir()
    prepared = api.prepare_video(*args)
    assert prepared["id"] is None and "carpeta de destino" in prepared["errors"][0]


def test_warnings(api, ready):
    prepared = api.prepare_video(*ready(changes=(0, 500, 5000)))
    assert prepared["id"] and "no se ver" in prepared["warnings"][0]


# --- Generating ---


def test_generate(api, ready, folder, temporary, opened):
    start(api, ready())
    status = finish(api)
    (file,) = folder.iterdir()
    assert status == {
        "state": "done", "projectId": "id-1", "name": file.name, "path": str(file), "notices": [],
    }  # fmt: skip
    assert file.name == "Final.mp4"
    assert list(temporary.iterdir()) == []
    open_result_folder(api)
    assert opened == [folder]


def test_progress(api, ready):
    start(api, ready(**LONG))
    wait(lambda: status(api).get("fraction"))
    current = status(api)
    assert current["phase"] == render_job.GENERATING and current["remainingSeconds"] > 0
    cancel(api)
    finish(api)


def test_one_at_a_time(api, ready):
    args = ready(**LONG)
    start(api, args)
    other = api.prepare_video("id-2", *args[1:])
    # It waits for its turn.
    assert api.enqueue_video(other["id"]) == 2
    assert status(api)["projectId"] == "id-1"
    assert cancel(api)
    # Really running: `status` shows one waiting as running.
    wait(
        lambda: any(
            job["projectId"] == "id-2" and job["state"] == "running" for job in api.video_queue()["jobs"]
        )
    )
    assert cancel(api)
    assert finish(api)["state"] == "cancelled"


def test_each_preparation_is_used_once(api, ready):
    args = ready()
    old = api.prepare_video(*args)
    last = start(api, args)
    finish(api)
    for prepared in (old, last):
        with pytest.raises(ValueError):
            api.enqueue_video(prepared["id"])


@pytest.mark.parametrize("name, expected", [
    ("Set 1", "Set 1.mp4"), ("Set 1.mp4", "Set 1.mp4"), ("CON", "_CON.mp4"),
])  # fmt: skip
def test_chosen_name(api, ready, folder, name, expected):
    start(api, [*ready()[:-1], name])
    assert finish(api)["name"] == expected
    assert [file.name for file in folder.iterdir()] == [expected]


def test_repeat(api, ready, folder):
    args = ready()
    start(api, args)
    first = folder / finish(api)["name"]
    content = first.read_bytes()
    start(api, args)
    status = finish(api)
    assert status["name"] == f"{first.stem} (1).mp4" and status["path"] == str(folder / status["name"])
    assert first.read_bytes() == content and len(list(folder.iterdir())) == 2


def test_cancel(api, ready, folder, temporary):
    other = folder / "otro.txt"
    other.write_text("mío", encoding="utf-8")
    start(api, ready(**LONG))
    wait(lambda: status(api).get("fraction"))
    cancel(api)
    assert finish(api)["state"] == "cancelled"
    assert list(folder.iterdir()) == [other]
    assert list(temporary.iterdir()) == []
    with pytest.raises(ValueError):
        open_result_folder(api)


def test_cancel_without_job(api, ready):
    assert not cancel(api)
    start(api, ready())
    assert finish(api)["state"] == "done"


def test_closing_cancels(api, jobs, ready, folder, temporary, tmp_path):
    args = ready(**LONG)
    start(api, args)
    wait(lambda: any(folder.iterdir()))
    jobs.close()
    assert list(folder.iterdir()) == list(temporary.iterdir()) == []
    with pytest.raises(RuntimeError):
        api.prepare_video(*args)
    # It is kept to be resumed: its copy of the project and the queue, paused (C6).
    cola = tmp_path / "data" / "cola"
    assert sorted(path.suffix for path in cola.iterdir()) == [".json", ".zip"]
    assert jobs.queue()["paused"]


@pytest.mark.parametrize("error, message", [
    (RendererError("FFmpeg ha fallado al generar el archivo."), "FFmpeg ha fallado"),
    (ValueError("boom"), "error inesperado"),
])  # fmt: skip
def test_failure(api, ready, folder, monkeypatch, caplog, error, message):
    def fail(*args, **kwargs):
        raise error

    monkeypatch.setattr(render_job, "run_ffmpeg", fail)
    with caplog.at_level(logging.ERROR):
        start(api, ready())
        status = finish(api)
    assert status["state"] == "failed" and message in status["error"]
    assert "Traceback" in caplog.text
    assert list(folder.iterdir()) == []


@pytest.mark.parametrize("chosen, match, expected", [
    (None, "Peñón vs Rivas", "Peñón vs Rivas"),
    ("", "Peñón vs Rivas", "Peñón vs Rivas"),
    ("Set 1", "Peñón vs Rivas", "Set 1"),
    ("Set 1.mp4", "P", "Set 1"),
    ("Set 1.MP4 ", "P", "Set 1"),
    (".mp4", "P", "P"),
    ("a.mp4.mp4", "P", "a.mp4"),
    ("Set 1.mov", "P", "Set 1.mov"),
    ('Final: A/B "2" <?>*|\\', "P", "Final A B 2"),
    (None, "Final: A/B", "Final A B"),
    ("..\\..\\a", "P", "a"),
    (" .. ", "P", "P"),
    ("???", "  ..  ", "partido"),
    ("CON", "P", "_CON"),
    ("nul.mp4", "P", "_nul"),
    ("Com1.set", "P", "_Com1.set"),
    ("LPT9 .x", "P", "_LPT9 .x"),
    (None, "aux", "_aux"),
    ("Contra", "P", "Contra"),
    ("COM10", "P", "COM10"),
    ("a" * 300, "P", "a" * 100),
    ("a" * 99 + " b", "P", "a" * 99),
])  # fmt: skip
def test_output_name(chosen, match, expected):
    assert output_name(chosen, match) == expected


def test_playing_a_video(api, host, tmp_path):
    host.play = lambda video: f"address of {video.name}"
    video = tmp_path / "Peñón.mp4"
    video.write_bytes(b"x")
    assert api.play_video(str(video)) == "address of Peñón.mp4"
    assert api.play_video(str(tmp_path / "moved.mp4")) is None
    assert api.play_video(str(tmp_path)) is None
    with pytest.raises(ValueError):
        api.play_video("Peñón.mp4")


# --- Size limit (limite-de-tamano-del-video) ---

MB = 1024**2


def test_estimate_limit(api, make_video):
    video = str(make_video("a.mp4", "-preset", "ultrafast", seconds=2, size="1280x720"))
    estimate = api.estimate_limit(video, 10 * MB, "fast")
    assert estimate["errors"] == []
    limit = estimate["limit"]
    assert (limit["width"], limit["height"], limit["shortSide"]) == (1280, 720, None)
    assert limit["level"] in ("good", "some", "poor") and limit["fits"]
    assert limit["proposal"] is None and limit["estimatedBytes"] <= 10 * MB
    # The same, whatever the mode; the intro counts.
    assert api.estimate_limit(video, 10 * MB, "slow") == estimate
    with_intro = api.estimate_limit(video, 10 * MB, "fast", 60_000)["limit"]
    assert with_intro["minimumBytes"] > limit["minimumBytes"]
    # And the closing screen.
    with_closing = api.estimate_limit(video, 10 * MB, "fast", 60_000, 30_000)["limit"]
    assert with_closing["minimumBytes"] > with_intro["minimumBytes"]
    small = api.estimate_limit(video, 1000, "fast")
    assert not small["limit"]["fits"] and "como mínimo" in small["errors"][0]


def test_estimate_limit_proposes_a_smaller_size(api, make_video):
    video = str(make_video("a.mp4", "-preset", "ultrafast", seconds=2, size="1920x1080"))
    limit = api.estimate_limit(video, 400 * 1024, "fast")["limit"]
    assert limit["level"] == "poor"
    assert limit["proposal"] == limit["proposal"] | {"width": 1280, "height": 720, "shortSide": 720}


def test_estimate_limit_of_a_missing_video(api, tmp_path):
    estimate = api.estimate_limit(str(tmp_path / "no.mp4"), 10 * MB, "fast")
    assert estimate["limit"] is None and estimate["errors"]


@pytest.mark.parametrize("args", [
    ("a.mp4", MB, "fast"), (None, MB, "fast"), ("PATH", 0, "fast"), ("PATH", -1, "fast"),
    ("PATH", 1.5, "fast"), ("PATH", True, "fast"), ("PATH", "1", "fast"),
    ("PATH", MB, "quick"), ("PATH", MB, "fast", -1),
])  # fmt: skip
def test_estimate_limit_invalid_arguments(api, tmp_path, args):
    args = [str(tmp_path / "a.mp4") if value == "PATH" else value for value in args]
    with pytest.raises(ValueError):
        api.estimate_limit(*args)


def test_prepare_without_limit_is_as_before(api, ready):
    assert "limit" not in api.prepare_video(*ready())


def test_prepare_with_limit(api, ready):
    prepared = api.prepare_video(*ready(), 10 * MB, "slow")
    assert prepared["id"] and prepared["limit"]["fits"]


def test_prepare_with_a_limit_too_small(api, ready):
    prepared = api.prepare_video(*ready(), 1000, "fast")
    assert prepared["id"] is None and "como mínimo" in prepared["errors"][0]


@pytest.mark.parametrize(
    "extra", [(MB, "quick"), (0, "fast"), (None, "fast", 720), (MB, "fast", 1080), (MB, "fast", "720")]
)
def test_prepare_with_invalid_limit(api, ready, extra):
    with pytest.raises(ValueError):
        api.prepare_video(*ready(**LONG), *extra)


def test_generate_slow_and_smaller(api, ready, folder, temporary):
    args = ready(seconds=2, size="1920x1080")
    prepared = api.prepare_video(*args, 2 * MB, "slow", 720)
    assert prepared["limit"]["shortSide"] == 720 and prepared["limit"]["width"] == 1280
    api.enqueue_video(prepared["id"])
    phases = set()
    wait(lambda: phases.add(status(api).get("phase")) or status(api)["state"] != "running")
    last = status(api)
    assert last["state"] == "done", last
    assert render_job.ANALYZING in phases
    assert (folder / last["name"]).stat().st_size <= 2 * MB
    assert list(temporary.iterdir()) == []
