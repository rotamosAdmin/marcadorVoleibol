"""Asking for a preview, following it and cancelling it, through the bridge (`image-adjustments`,
"Previsualización de 30 segundos")."""

import base64
import http.client
import tempfile
import threading
from types import SimpleNamespace

import pytest

from test_video_job import LONG, folder, opened, ready, status, wait  # noqa: F401
from volleyscore_renderer import preview_job
from volleyscore_renderer.bridge import Bridge
from volleyscore_renderer.errors import JobCancelled
from volleyscore_renderer.local_server import LocalServer
from volleyscore_renderer.preview_job import PreviewJobs
from volleyscore_renderer.storage import Storage
from volleyscore_renderer.video_job import VideoJobs


@pytest.fixture
def server(tmp_path):
    (tmp_path / "interface").mkdir()
    server = LocalServer(tmp_path / "interface")
    yield server
    server.close()


@pytest.fixture
def previews(server):
    previews = PreviewJobs(server.play_preview)
    yield previews
    previews.close()


@pytest.fixture
def jobs(tmp_path):
    jobs = VideoJobs(tmp_path / "data" / "cola")
    yield jobs
    jobs.close()


@pytest.fixture
def api(tmp_path, jobs, previews, server):
    return Bridge(Storage(tmp_path / "data"), jobs, previews, server)


@pytest.fixture
def fake(monkeypatch):
    """Instead of generating it: waits to be let go or cancelled."""
    fake = SimpleNamespace(go=threading.Event(), running=0, most=0, jobs=[])

    def render(job, start_ms, place, on_progress, cancel):
        fake.running += 1
        fake.most = max(fake.most, fake.running)
        fake.jobs.append((job, start_ms))
        try:
            while not fake.go.wait(0.01):
                if cancel.is_set():
                    raise JobCancelled
            file = place / "preview.mp4"
            file.write_bytes(b"preview %d" % len(fake.jobs))
            return file
        finally:
            fake.running -= 1

    monkeypatch.setattr(preview_job, "render_preview", render)
    return fake


def start(api, arguments, ms=0, *options):
    _, content, video, _, quality, _ = arguments
    return api.start_preview(content, video, ms, quality, *options)


def ended(api, preview):
    wait(lambda: api.preview_status(preview)["state"] != "running")
    return api.preview_status(preview)


def get(server, url):
    connection = http.client.HTTPConnection(server.host, timeout=10)
    try:
        connection.request("GET", url.removeprefix(f"http://{server.host}"), headers={"Host": server.host})
        response = connection.getresponse()
        return response.status, response.read()
    finally:
        connection.close()


def test_whole(api, ready, server, folder, system_temporary):  # noqa: F811
    arguments = ready()
    playing = api.play_video(arguments[2])
    preview = start(api, arguments, 1000, None, "fast", None, {"brightness": 20})
    result = ended(api, preview)
    assert result["state"] == "done" and result["startMs"] == 0 and result["error"] is None
    assert server.is_own(result["url"])
    code, content = get(server, result["url"])
    assert code == 200 and b"moov" in content
    # The player keeps its video; nothing goes to the folder of the result nor to the queue.
    assert get(server, playing)[1] != content
    assert list(folder.iterdir()) == [] and api.video_queue()["jobs"] == []
    assert api.cancel_preview(preview) and api.preview_status(preview) is None
    assert get(server, result["url"])[0] == 404
    assert list(system_temporary.iterdir()) == []


def test_cancel_while_ffmpeg_works(api, ready, system_temporary):  # noqa: F811
    preview = start(api, ready(**LONG))
    wait(lambda: api.preview_status(preview)["fraction"])
    details = api.preview_status(preview)
    assert details["state"] == "running" and details["phase"] == "Generando el vídeo"
    assert api.cancel_preview(preview)
    assert list(system_temporary.iterdir()) == []
    assert api.preview_status(preview) is None and not api.cancel_preview(preview)


def test_what_was_chosen(api, ready, fake):  # noqa: F811
    fake.go.set()
    arguments = ready(seconds=40, rate="5")
    preview = start(api, arguments, 35_000, 50_000_000, "slow", None, {"contrast": 7})
    assert ended(api, preview)["startMs"] == 10_000
    ((job, start_ms),) = fake.jobs
    assert start_ms == 10_000 and job.image.contrast == 7 and job.quality.name == "fast"
    assert job.size_limit.slow and job.size_limit.max_bytes == 50_000_000


def test_another_one_replaces_it(api, ready, fake, server, system_temporary):  # noqa: F811
    arguments = ready()
    first = start(api, arguments)
    wait(lambda: fake.running)
    second = start(api, arguments)
    third = start(api, arguments)
    wait(lambda: len(fake.jobs) >= 2 and fake.running)
    fake.go.set()
    done = ended(api, third)
    assert done["state"] == "done" and fake.most == 1
    assert api.preview_status(first) is None and api.preview_status(second) is None
    assert not api.cancel_preview(first)
    assert len(list(system_temporary.iterdir())) == 1
    # Also one that is ready.
    fourth = start(api, arguments)
    assert ended(api, fourth)["state"] == "done"
    assert get(server, done["url"])[1] == get(server, ended(api, fourth)["url"])[1]
    assert len(list(system_temporary.iterdir())) == 1


def test_at_the_same_time_as_the_queue(api, ready, jobs, fake):  # noqa: F811
    """It does not wait for the video being generated, and the queue does not change."""
    arguments = ready(**LONG)
    prepared = api.prepare_video(*arguments)
    api.enqueue_video(prepared["id"])
    wait(lambda: status(api)["state"] == "running" and status(api)["fraction"])
    preview = start(api, arguments)
    wait(lambda: fake.running)
    fake.go.set()
    assert ended(api, preview)["state"] == "done"
    (job,) = api.video_queue()["jobs"]
    assert job["state"] == "running" and not job["cancelling"]
    api.cancel_video(prepared["id"])


def test_generating_stops_it(api, ready, fake, system_temporary):  # noqa: F811
    arguments = ready()
    preview = start(api, arguments)
    wait(lambda: fake.running)
    assert api.prepare_video(*arguments)["errors"] == []
    assert ended(api, preview)["state"] == "cancelled"
    assert list(system_temporary.iterdir()) == []
    # One that is ready can still be watched.
    fake.go.set()
    preview = start(api, arguments)
    assert ended(api, preview)["state"] == "done"
    api.prepare_video(*arguments)
    assert api.preview_status(preview)["state"] == "done"


def test_errors(api, ready, tmp_path, system_temporary):  # noqa: F811
    arguments = ready()
    missing = [*arguments[:2], str(tmp_path / "missing.mp4"), *arguments[3:]]
    result = ended(api, start(api, missing))
    assert result["state"] == "failed" and "No se encuentra" in result["error"] and result["url"] is None
    broken = [arguments[0], base64.b64encode(b"nothing").decode(), *arguments[2:]]
    assert "ZIP" in ended(api, start(api, broken))["error"]
    assert "demasiado pequeño" in ended(api, start(api, arguments, 0, 1000))["error"]
    assert list(system_temporary.iterdir()) == []


def test_unexpected_error(api, ready, monkeypatch, system_temporary):  # noqa: F811
    monkeypatch.setattr(preview_job, "render_preview", lambda *args: 1 / 0)
    result = ended(api, start(api, ready()))
    assert (result["state"], result["error"]) == ("failed", "Se ha producido un error inesperado.")
    assert list(system_temporary.iterdir()) == []


def test_invalid(api, tmp_path):
    video = str(tmp_path / "a.mp4")
    for arguments in (
        ("AAAA", "a.mp4", 0, "fast"),
        ("AAAA", video, -1, "fast"),
        ("AAAA", video, True, "fast"),
        ("AAAA", video, 0, "best"),
        ("AAAA", video, 0, "fast", None, "fast", 720),
        ("AAAA", video, 0, "fast", 1000, "fast", "720"),
        ("AAAA", video, 0, "fast", None, "fast", None, {"brightness": 200}),
        ("no!", video, 0, "fast"),
    ):
        with pytest.raises(ValueError):
            api.start_preview(*arguments)
    with pytest.raises(ValueError):
        api.preview_status(None)


@pytest.mark.parametrize("ready_to_watch", [False, True])
def test_closing(api, ready, previews, fake, system_temporary, ready_to_watch):  # noqa: F811
    arguments = ready()
    preview = start(api, arguments)
    wait(lambda: fake.running)
    if ready_to_watch:
        fake.go.set()
        ended(api, preview)
    previews.close()
    assert list(system_temporary.iterdir()) == [] and fake.running == 0
    with pytest.raises(RuntimeError):
        start(api, arguments)


def test_file_still_open(api, ready, previews, fake, monkeypatch, system_temporary):  # noqa: F811
    """If the window has not let go of it, it is deleted later; or else, when the program opens again."""
    monkeypatch.setattr(preview_job, "_DELETE_WAIT_SECONDS", 0)
    fake.go.set()
    preview = start(api, ready())
    ended(api, preview)
    (kept,) = system_temporary.iterdir()
    with (kept / "preview.mp4").open("rb"):
        assert api.cancel_preview(preview)
        assert kept.exists()
    previews.close()
    assert not kept.exists()


def test_left_by_the_last_time(api, ready, fake, tmp_path, system_temporary):  # noqa: F811
    fake.go.set()
    ended(api, start(api, ready()))
    assert len(list(system_temporary.iterdir())) == 1 and tempfile.gettempdir() == str(system_temporary)
    VideoJobs(tmp_path / "other").close()
    assert list(system_temporary.iterdir()) == []
