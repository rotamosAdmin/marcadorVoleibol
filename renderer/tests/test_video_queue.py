"""The queue of videos (`cola-de-videos`), with a `render` that only does what each test says."""

import base64
import json
import os
import shutil
import threading
import time
from dataclasses import replace
from threading import Event, Lock
from types import SimpleNamespace

import pytest

from volleyscore_renderer import keep_awake, render_job
from volleyscore_renderer.bridge import Bridge
from volleyscore_renderer.errors import JobCancelled, RendererError
from volleyscore_renderer.image_adjustments import NO_ADJUSTMENTS, ImageAdjustments
from volleyscore_renderer.preview_job import PreviewJobs
from volleyscore_renderer.render_job import GENERATING, Progress, RenderResult, space_shortage
from volleyscore_renderer.size_limit import SizeLimit
from volleyscore_renderer.storage import Storage
from volleyscore_renderer.video_job import MAX_FINISHED, SAME_PROJECT, VideoJobs

MB = 1024**2


def wait(condition, seconds=30):
    end = time.monotonic() + seconds
    while not condition():
        assert time.monotonic() < end, "timed out"
        time.sleep(0.005)


class FakeRender:
    """Each video waits until the test lets it end (`end`), or it is cancelled; it fails if it is in
    `failing`. It writes nothing."""

    def __init__(self):
        self.started: list[str] = []
        self.packages: list[int] = []
        self.images: list[ImageAdjustments] = []
        self._gates: dict[str, Event] = {}
        self._lock = Lock()
        self.failing: set[str] = set()
        self.instant = False
        # Until `end`, though it is cancelled.
        self.slow_to_stop = False
        # Leaves an unfinished file, as `render`, and does not delete it: as after a power cut.
        self.partial = False

    def __call__(self, job, on_progress, cancel, on_partial=lambda path: None):
        gate = Event()
        with self._lock:
            self.started.append(job.name)
            self.packages.append(len(job.package.states))
            self.images.append(job.image)
            self._gates[job.name] = gate
        if self.partial:
            file = job.folder / f"{job.name}.partial.mp4"
            file.touch()
            on_partial(file)
        on_progress(Progress(GENERATING, 0.5, 10.0))
        while not self.instant and not gate.wait(0.005):
            if cancel.is_set() and not self.slow_to_stop:
                raise JobCancelled
        if cancel.is_set():
            raise JobCancelled
        if job.name in self.failing:
            raise RendererError("FFmpeg ha fallado al generar el archivo.")
        return RenderResult(job.folder / f"{job.name}.mp4", ("Aviso",))

    def end(self, name: str) -> None:
        wait(lambda: name in self._gates)
        self._gates[name].set()


@pytest.fixture
def fake():
    return FakeRender()


@pytest.fixture
def cola(tmp_path):
    return tmp_path / "data" / "cola"


@pytest.fixture
def jobs(cola, fake):
    jobs = VideoJobs(cola, fake)
    yield jobs
    jobs.close()


@pytest.fixture
def folder(tmp_path):
    folder = tmp_path / "Vídeos"
    folder.mkdir()
    return folder


@pytest.fixture
def video(make_video):
    return make_video("Peñón.mp4", "-preset", "ultrafast", seconds=2, size="320x180")


# Within the 2 seconds of the video.
TIMELINE = {
    "states": [
        {"fromMs": ms, "frame": f"overlay/frames/{number:04}.svg"} for number, ms in ((1, 0), (2, 500))
    ],
    "endMs": None,
}


@pytest.fixture
def package(make_package):
    return make_package(timeline=TIMELINE).read_bytes()


@pytest.fixture
def prepare(jobs, package, video, folder):
    """Prepares a video named `name` and queues it. Returns its `id`."""

    def make(name, project="id-1", content=None, **options):
        options = {"video": video, "folder": folder, "quality": "fast"} | options
        prepared = jobs.prepare(project, content or package, name=name, **options)
        assert prepared["errors"] == [], prepared
        jobs.enqueue(prepared["id"])
        return prepared["id"]

    return make


def states(jobs):
    return [(job["name"], job["state"], job["position"]) for job in jobs.queue()["jobs"]]


def by_id(jobs, job_id):
    return next(job for job in jobs.queue()["jobs"] if job["id"] == job_id)


def idle(jobs):
    wait(lambda: not any(job["state"] in ("waiting", "running") for job in jobs.queue()["jobs"]))


def assert_not_started(jobs, render):
    """Nothing started: `_wake` sets `_working` under the lock before starting the thread, so while it is
    false no thread was started (no clock involved)."""
    with jobs._lock:
        assert not jobs._working and jobs._thread is None
    assert render.started == []


def pause(jobs):
    """As it will be after closing with videos in the queue (group 4)."""
    with jobs._lock:
        jobs._paused = True


def zips(cola):
    return sorted(path.name for path in cola.glob("*.zip"))


# --- One after another (1.1) ---


def test_in_order(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3)]
    wait(lambda: fake.started == ["Set 1"])
    assert states(jobs) == [
        ("Set 1.mp4", "running", 1), ("Set 2.mp4", "waiting", 2), ("Set 3.mp4", "waiting", 3),
    ]  # fmt: skip
    running = by_id(jobs, ids[0])
    assert running["phase"] == GENERATING and running["fraction"] == 0.5 and running["remainingSeconds"] == 10
    for name in ("Set 1", "Set 2", "Set 3"):
        fake.end(name)
    idle(jobs)
    assert fake.started == ["Set 1", "Set 2", "Set 3"]
    # The last one first.
    assert states(jobs) == [
        ("Set 3.mp4", "done", None),
        ("Set 2.mp4", "done", None),
        ("Set 1.mp4", "done", None),
    ]
    done = by_id(jobs, ids[0])
    assert done["path"].endswith("Set 1.mp4") and done["notices"] == ["Aviso"] and done["phase"] is None


def test_details(jobs, prepare, video, folder):
    job_id = prepare("Set 1", max_bytes=2 * MB, mode="slow")
    job = by_id(jobs, job_id)
    assert job | {"state": None, "phase": None, "fraction": None, "remainingSeconds": None} == {
        "id": job_id, "state": None, "position": 1, "projectId": "id-1", "projectName": "Final",
        "name": "Set 1.mp4", "limit": {"maxBytes": 2 * MB, "mode": "slow"}, "cancelling": False,
        "phase": None, "fraction": None, "remainingSeconds": None, "path": None, "notices": [], "error": None,
    }  # fmt: skip
    assert jobs.queue()["paused"] is False


def test_the_first_starts_at_once(jobs, prepare, fake, package, video, folder):
    prepared = jobs.prepare("id-1", package, video, folder, "fast", "Set 1")
    assert jobs.enqueue(prepared["id"]) == 1
    prepared = jobs.prepare("id-2", package, video, folder, "fast", "Set 2")
    assert jobs.enqueue(prepared["id"]) == 2


def test_a_failure_in_the_middle(jobs, prepare, fake):
    fake.failing.add("Set 2")
    ids = [prepare(f"Set {number}") for number in (1, 2, 3)]
    for name in ("Set 1", "Set 2", "Set 3"):
        fake.end(name)
    idle(jobs)
    assert [by_id(jobs, job_id)["state"] for job_id in ids] == ["done", "failed", "done"]
    assert "FFmpeg ha fallado" in by_id(jobs, ids[1])["error"]


def test_cancel_the_one_running(jobs, prepare, fake):
    first, second = prepare("Set 1"), prepare("Set 2")
    wait(lambda: fake.started == ["Set 1"])
    # Only the one running.
    assert not jobs.cancel(second) and not jobs.cancel("other")
    assert jobs.cancel(first)
    wait(lambda: fake.started == ["Set 1", "Set 2"])
    assert by_id(jobs, first)["state"] == "cancelled"
    assert by_id(jobs, second)["state"] == "running"


def test_cancelling_is_shown(jobs, prepare, fake):
    fake.slow_to_stop = True
    first = prepare("Set 1")
    wait(lambda: fake.started)
    assert jobs.cancel(first)
    assert by_id(jobs, first)["cancelling"] is True
    fake.end("Set 1")
    wait(lambda: by_id(jobs, first)["state"] == "cancelled")
    assert by_id(jobs, first)["cancelling"] is False


def test_remove_one_waiting(jobs, prepare, fake, cola):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3, 4)]
    wait(lambda: fake.started)
    assert zips(cola) == sorted(f"{job_id}.zip" for job_id in ids)
    assert not jobs.remove(ids[0])
    assert jobs.remove(ids[2])
    assert not jobs.remove(ids[2])
    assert f"{ids[2]}.zip" not in zips(cola)
    assert states(jobs) == [
        ("Set 1.mp4", "running", 1), ("Set 2.mp4", "waiting", 2), ("Set 4.mp4", "waiting", 3),
    ]  # fmt: skip
    for name in ("Set 1", "Set 2", "Set 4"):
        fake.end(name)
    idle(jobs)
    assert fake.started == ["Set 1", "Set 2", "Set 4"]
    # Also the finished ones.
    assert jobs.remove(ids[0]) and len(jobs.queue()["jobs"]) == 2


def test_move_up_and_down(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3, 4)]
    wait(lambda: fake.started == ["Set 1"])
    assert jobs.move(ids[3], -1)
    assert [name for name, _, _ in states(jobs)] == ["Set 1.mp4", "Set 2.mp4", "Set 4.mp4", "Set 3.mp4"]
    assert jobs.move(ids[1], 1)
    assert [position for _, _, position in states(jobs)] == [1, 2, 3, 4]
    assert [name for name, _, _ in states(jobs)] == ["Set 1.mp4", "Set 4.mp4", "Set 2.mp4", "Set 3.mp4"]
    for name in ("Set 1", "Set 4", "Set 2", "Set 3"):
        fake.end(name)
    idle(jobs)
    assert fake.started == ["Set 1", "Set 4", "Set 2", "Set 3"]


def test_move_at_the_ends(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3)]
    wait(lambda: fake.started == ["Set 1"])
    # The one running does not move, nor goes behind those waiting.
    assert not jobs.move(ids[0], 1) and not jobs.move(ids[0], -1)
    assert not jobs.move(ids[1], -1) and not jobs.move(ids[2], 1)
    assert not jobs.move("other", 1)
    with pytest.raises(ValueError):
        jobs.move(ids[1], 2)
    assert [name for name, _, _ in states(jobs)] == ["Set 1.mp4", "Set 2.mp4", "Set 3.mp4"]


def test_move_one_that_has_just_started(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3)]
    fake.end("Set 1")
    wait(lambda: fake.started == ["Set 1", "Set 2"])
    # Too late: it has started; only the ones waiting can change.
    assert not jobs.move(ids[1], 1) and not jobs.move(ids[2], -1)
    assert by_id(jobs, ids[1])["state"] == "running"


def names(jobs):
    return [name for name, _, _ in states(jobs)]


def test_move_to_from_the_last_to_the_first(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3, 4, 5)]
    wait(lambda: fake.started == ["Set 1"])
    assert jobs.move_to(ids[4], 0)
    assert names(jobs) == ["Set 1.mp4", "Set 5.mp4", "Set 2.mp4", "Set 3.mp4", "Set 4.mp4"]
    assert [position for _, _, position in states(jobs)] == [1, 2, 3, 4, 5]
    for name in ("Set 1", "Set 5", "Set 2", "Set 3", "Set 4"):
        fake.end(name)
    idle(jobs)
    assert fake.started == ["Set 1", "Set 5", "Set 2", "Set 3", "Set 4"]


def test_move_to_in_the_middle_and_down(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3, 4, 5)]
    wait(lambda: fake.started == ["Set 1"])
    assert jobs.move_to(ids[1], 2)
    assert names(jobs) == ["Set 1.mp4", "Set 3.mp4", "Set 4.mp4", "Set 2.mp4", "Set 5.mp4"]


def test_move_to_out_of_range_is_the_last(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3, 4)]
    wait(lambda: fake.started == ["Set 1"])
    assert jobs.move_to(ids[1], 99)
    assert names(jobs) == ["Set 1.mp4", "Set 3.mp4", "Set 4.mp4", "Set 2.mp4"]
    # Where it already is: nothing changes, and it is not an error.
    assert jobs.move_to(ids[1], 99) and jobs.move_to(ids[2], 0)
    assert names(jobs) == ["Set 1.mp4", "Set 3.mp4", "Set 4.mp4", "Set 2.mp4"]


@pytest.mark.parametrize("place", [-1, True, 1.5, "1", None])
def test_move_to_invalid_place(jobs, prepare, place):
    job_id = prepare("Set 1")
    with pytest.raises(ValueError):
        jobs.move_to(job_id, place)


def test_move_to_leaves_the_running_and_the_finished_alone(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3, 4)]
    fake.end("Set 1")
    wait(lambda: fake.started == ["Set 1", "Set 2"])
    # 1 is finished, 2 is running: neither moves, nor does anything go above them.
    assert not jobs.move_to(ids[0], 0) and not jobs.move_to(ids[1], 1) and not jobs.move_to("other", 0)
    assert jobs.move_to(ids[3], 0)
    # The queue lists the one running, those waiting, and then the finished.
    assert names(jobs) == ["Set 2.mp4", "Set 4.mp4", "Set 3.mp4", "Set 1.mp4"]
    assert [state for _, state, _ in states(jobs)] == ["running", "waiting", "waiting", "done"]


def test_move_to_one_that_has_just_started(jobs, prepare, fake):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3)]
    fake.end("Set 1")
    wait(lambda: fake.started == ["Set 1", "Set 2"])
    assert not jobs.move_to(ids[1], 1)
    assert names(jobs) == ["Set 2.mp4", "Set 3.mp4", "Set 1.mp4"]


def test_moving_to_while_they_start(jobs, prepare, fake):
    """Whatever the moment: none is generated twice and none is lost."""
    fake.instant = True
    pause(jobs)
    ids = [prepare(f"Set {number}") for number in range(1, 9)]
    stop = Event()

    def shuffle():
        while not stop.is_set():
            for job_id in ids:
                jobs.move_to(job_id, 0)

    mover = threading.Thread(target=shuffle)
    mover.start()
    jobs.resume()
    idle(jobs)
    stop.set()
    mover.join()
    assert sorted(fake.started) == sorted(f"Set {number}" for number in range(1, 9))


def test_moving_while_they_start(jobs, prepare, fake):
    """Whatever the moment: none is generated twice and none is lost."""
    fake.instant = True
    pause(jobs)
    ids = [prepare(f"Set {number}") for number in range(1, 9)]
    stop = Event()

    def shuffle():
        while not stop.is_set():
            for job_id in ids:
                jobs.move(job_id, -1)

    mover = threading.Thread(target=shuffle)
    mover.start()
    jobs.resume()
    idle(jobs)
    stop.set()
    mover.join()
    assert sorted(fake.started) == sorted(f"Set {number}" for number in range(1, 9))


def test_the_finished_ones_are_limited(jobs, prepare, fake, cola):
    fake.instant = True
    ids = [prepare(f"Set {number}") for number in range(MAX_FINISHED + 2)]
    idle(jobs)
    kept = [job["id"] for job in jobs.queue()["jobs"]]
    assert len(kept) == MAX_FINISHED and ids[0] not in kept and ids[1] not in kept
    assert zips(cola) == sorted(f"{job_id}.zip" for job_id in kept)


def test_open_the_folder(jobs, prepare, fake, folder):
    first, second = prepare("Set 1"), prepare("Set 2")
    assert jobs.folder_of(first) is None
    fake.end("Set 1")
    wait(lambda: by_id(jobs, first)["state"] == "done")
    assert jobs.folder_of(first) == folder and jobs.folder_of(second) is None


# --- The copy of the project (1.2) ---


def test_the_copy_is_in_the_data_folder(jobs, package, video, folder, cola):
    prepared = jobs.prepare("id-1", package, video, folder, "fast")
    assert zips(cola) == [f"{prepared['id']}.zip"]
    assert (cola / f"{prepared['id']}.zip").read_bytes() == package
    # Only the last one prepared can be queued: the other one goes.
    other = jobs.prepare("id-2", package, video, folder, "fast")
    assert zips(cola) == [f"{other['id']}.zip"]
    with pytest.raises(ValueError):
        jobs.enqueue(prepared["id"])
    jobs.enqueue(other["id"])
    with pytest.raises(ValueError):
        jobs.enqueue(other["id"])


def test_no_copy_if_it_cannot_be_queued(jobs, video, folder, cola):
    prepared = jobs.prepare("id-1", b"nothing", video, folder, "fast")
    assert prepared["id"] is None and zips(cola) == []


def test_no_copy_if_the_arguments_are_wrong(jobs, package, video, folder, cola):
    with pytest.raises(ValueError):
        jobs.prepare("id-1", package, video, folder, "fast", max_bytes=MB, short_side=1080)
    assert zips(cola) == []


def test_the_copy_cannot_be_saved(jobs, package, video, folder, cola):
    cola.parent.mkdir(parents=True)
    # A file where the folder should be.
    cola.write_bytes(b"")
    prepared = jobs.prepare("id-1", package, video, folder, "fast")
    assert prepared["id"] is None and "copia del proyecto" in prepared["errors"][0]


def test_changing_the_project_later(jobs, prepare, fake, make_package, package, cola):
    """What is generated is the project as it was when it was queued, though it changes later."""
    first = prepare("Set 1")
    # A point less.
    changed = make_package(timeline={**TIMELINE, "states": TIMELINE["states"][:1]}).read_bytes()
    prepare("Set 2", content=changed)
    fake.end("Set 1")
    fake.end("Set 2")
    idle(jobs)
    assert fake.packages == [2, 1]
    assert (cola / f"{first}.zip").read_bytes() == package


def test_no_copy_is_left(jobs, prepare, fake, package, video, folder, cola):
    prepare("Set 1")
    second = prepare("Set 2")
    jobs.prepare("id-3", package, video, folder, "fast")
    fake.end("Set 1")
    wait(lambda: fake.started == ["Set 1", "Set 2"])
    jobs.close()
    # Only that of the one stopped to close, which will be resumed (C6).
    assert zips(cola) == [f"{second}.zip"]
    with pytest.raises(RuntimeError):
        jobs.enqueue("anything")
    # What was done is still known: the self-test of the program checks the result after closing.
    assert [job["state"] for job in jobs.queue()["jobs"]] == ["waiting", "done"]


# --- Before each video (1.3) ---


def test_video_moved(jobs, prepare, fake, video):
    _, second, third = (prepare(f"Set {number}") for number in (1, 2, 3))
    wait(lambda: fake.started)
    video.rename(video.with_name("otro.mp4"))
    fake.end("Set 1")
    idle(jobs)
    assert fake.started == ["Set 1"]
    for job_id in (second, third):
        job = by_id(jobs, job_id)
        assert job["state"] == "failed" and job["error"] == "No se encuentra el vídeo del partido."


def test_video_replaced(jobs, prepare, fake, video):
    prepare("Set 1")
    second = prepare("Set 2")
    wait(lambda: fake.started)
    other = video.with_name("otro.mp4")
    shutil.copy(video, other)
    third = prepare("Set 3", video=other)
    # Same name and size, another moment.
    stat = video.stat()
    os.utime(video, ns=(stat.st_atime_ns, stat.st_mtime_ns + 10**9))
    fake.end("Set 1")
    fake.end("Set 3")
    idle(jobs)
    assert by_id(jobs, second)["error"] == "El vídeo ha cambiado desde que se puso en cola."
    assert by_id(jobs, third)["state"] == "done"


def test_folder_removed(jobs, prepare, fake, folder, tmp_path):
    other = tmp_path / "Otra"
    other.mkdir()
    prepare("Set 1")
    second = prepare("Set 2", folder=other)
    other.rmdir()
    fake.end("Set 1")
    idle(jobs)
    assert by_id(jobs, second)["error"] == "No se encuentra la carpeta de destino."


def test_disk_full(jobs, prepare, fake, monkeypatch):
    prepare("Set 1")
    second = prepare("Set 2", max_bytes=2 * MB)
    prepare("Set 3")
    wait(lambda: fake.started)
    real = shutil.disk_usage
    monkeypatch.setattr(
        shutil,
        "disk_usage",
        lambda path: SimpleNamespace(free=MB if "Vídeos" in str(path) else real(path).free),
    )
    fake.end("Set 1")
    monkeypatch.setattr(fake, "instant", True)
    wait(lambda: "Set 3" in fake.started)
    assert by_id(jobs, second)["state"] == "failed"
    assert by_id(jobs, second)["error"] == (
        "No hay espacio suficiente en el disco: el vídeo puede ocupar 2,0 MB y quedan 1,0 MB libres."
    )
    # It did not start; the next one did.
    assert "Set 2" not in fake.started and "Set 3" in fake.started


# --- Space of the queue (1.4) ---


@pytest.fixture
def free(monkeypatch):
    """The free space of every disk, as the test says."""
    space = SimpleNamespace(free=10**12)
    monkeypatch.setattr(shutil, "disk_usage", lambda path: space)
    return space


def test_space_with_size_limits(jobs, prepare, fake, free, package, video, folder):
    prepare("Set 1", max_bytes=2 * MB)
    prepare("Set 2", max_bytes=2 * MB, project="id-2")
    wait(lambda: fake.started)
    # Half of the first one is written: 1 + 2 + 2 MB.
    free.free = 5 * MB
    assert jobs.prepare("id-3", package, video, folder, "fast", max_bytes=2 * MB)["warnings"] == []
    free.free = int(4.5 * MB)
    warnings = jobs.prepare("id-3", package, video, folder, "fast", max_bytes=2 * MB)["warnings"]
    assert warnings == [
        "Puede faltar espacio en el disco: con los vídeos en cola, pueden ocupar 5,0 MB y quedan 4,5 MB "
        "libres."
    ]


def test_space_with_quality(jobs, prepare, fake, free, package, video, folder):
    pause(jobs)
    prepare("Set 1", project="id-2")
    prepare("Set 2", project="id-3")
    output = render_job.output_bytes(jobs._jobs[0].job)
    free.free = 3 * output - 1
    assert jobs.prepare("id-1", package, video, folder, "fast")["warnings"][0].startswith(
        "Puede faltar espacio en el disco: con los vídeos en cola"
    )
    free.free = 3 * output
    assert jobs.prepare("id-1", package, video, folder, "fast")["warnings"] == []


def test_space_on_another_disk(jobs, prepare, fake, free, package, video, folder, tmp_path, monkeypatch):
    monkeypatch.setattr(
        render_job, "_same_disk", lambda first, second: ("Otro" in str(first)) == ("Otro" in str(second))
    )
    other = tmp_path / "Otro"
    other.mkdir()
    prepare("Set 1", max_bytes=2 * MB, folder=other)
    prepare("Set 2", max_bytes=2 * MB, folder=other, project="id-2")
    free.free = 3 * MB
    assert jobs.prepare("id-3", package, video, folder, "fast", max_bytes=2 * MB)["warnings"] == []
    assert (
        "con los vídeos en cola"
        in jobs.prepare("id-3", package, video, other, "fast", max_bytes=2 * MB)["warnings"][0]
    )


def test_the_biggest_analysis_counts_once(jobs, prepare, free, monkeypatch):
    monkeypatch.setattr(render_job, "_same_disk", lambda first, second: True)
    pause(jobs)
    prepare("Set 1", max_bytes=2 * MB, mode="slow")
    job = jobs._jobs[0].job
    small = replace(job, size_limit=SizeLimit(2 * MB, slow=True), short_side=None)
    big = replace(job, video=replace(job.video, duration_ms=job.video.duration_ms * 3))
    analysis = render_job._analysis_bytes(big)
    assert analysis > render_job._analysis_bytes(small) > 0
    free.free = 0
    shortage = space_shortage(small, [big, small])
    assert shortage.needed == 6 * MB + analysis and shortage.queued
    # Without the analysis of "Lento".
    fast = replace(small, size_limit=SizeLimit(2 * MB))
    assert space_shortage(fast, [fast]).needed == 4 * MB


def test_same_project_twice(jobs, prepare, fake, package, video, folder):
    prepare("Set 1")
    assert SAME_PROJECT in jobs.prepare("id-1", package, video, folder, "fast")["warnings"]
    assert SAME_PROJECT not in jobs.prepare("id-2", package, video, folder, "fast")["warnings"]
    fake.end("Set 1")
    idle(jobs)
    # Once it is finished, it is not in the queue.
    assert SAME_PROJECT not in jobs.prepare("id-1", package, video, folder, "fast")["warnings"]


# --- The computer does not sleep (1.5) ---


@pytest.fixture
def awake(monkeypatch):
    calls = []

    def record(what):
        return lambda: calls.append((what, threading.current_thread().name))

    monkeypatch.setattr(keep_awake, "keep_awake", record("keep"))
    monkeypatch.setattr(keep_awake, "allow_sleep", record("allow"))
    return calls


def test_awake_while_there_is_work(jobs, prepare, fake, awake):
    prepare("Set 1")
    prepare("Set 2")
    wait(lambda: fake.started)
    assert awake == [("keep", "videos")]
    fake.end("Set 1")
    fake.end("Set 2")
    idle(jobs)
    wait(lambda: len(awake) == 2)
    # From the thread that generates, which is the one the request belongs to.
    assert awake == [("keep", "videos"), ("allow", "videos")]
    prepare("Set 3")
    fake.end("Set 3")
    idle(jobs)
    wait(lambda: len(awake) == 4)
    assert [what for what, _ in awake] == ["keep", "allow", "keep", "allow"]


def test_asleep_when_closed(jobs, prepare, fake, awake):
    prepare("Set 1")
    prepare("Set 2")
    wait(lambda: fake.started)
    jobs.close()
    assert awake == [("keep", "videos"), ("allow", "videos")]
    # The queue stays paused, without generating anything else.
    assert fake.started == ["Set 1"]


def test_asleep_when_paused(jobs, prepare, fake, awake):
    prepare("Set 1")
    prepare("Set 2")
    wait(lambda: fake.started)
    pause(jobs)
    fake.end("Set 1")
    wait(lambda: len(awake) == 2)
    assert awake[-1] == ("allow", "videos") and fake.started == ["Set 1"]
    jobs.resume()
    fake.end("Set 2")
    idle(jobs)
    assert fake.started == ["Set 1", "Set 2"]


@pytest.mark.skipif(os.name != "nt", reason="Only Windows")
def test_windows_accepts_the_request():
    results = []

    def generate():
        results.append(keep_awake._set(keep_awake._ES_CONTINUOUS | keep_awake._ES_SYSTEM_REQUIRED))
        results.append(keep_awake._set(keep_awake._ES_CONTINUOUS))

    thread = threading.Thread(target=generate)
    thread.start()
    thread.join()
    assert results == [True, True]


def test_nothing_outside_windows(monkeypatch):
    monkeypatch.setattr(keep_awake.sys, "platform", "linux")
    assert keep_awake._set(keep_awake._ES_CONTINUOUS) is False
    keep_awake.keep_awake()
    keep_awake.allow_sleep()


# --- Closing and resuming (4.1, 4.2, 4.3) ---


def saved(cola):
    for _ in range(50):
        try:
            return json.loads((cola / "cola.json").read_text(encoding="utf-8"))
        except PermissionError:
            # Windows denies it for a moment while the program replaces the file.
            time.sleep(0.02)
    return json.loads((cola / "cola.json").read_text(encoding="utf-8"))


def saved_names(cola):
    return [(job["name"], job["state"]) for job in saved(cola)["jobs"]]


def reopen(cola, render=None):
    """The program opened again on the same data folder, with a `render` that generates at once."""
    if render is None:
        render = FakeRender()
        render.instant = True
    return VideoJobs(cola, render), render


def test_saved_on_each_change(jobs, prepare, fake, cola):
    first = prepare("Set 1")
    second, third = prepare("Set 2"), prepare("Set 3")
    wait(lambda: saved_names(cola) == [("Set 1", "running"), ("Set 2", "waiting"), ("Set 3", "waiting")])
    assert not saved(cola)["paused"]
    jobs.move(third, -1)
    assert saved_names(cola) == [("Set 1", "running"), ("Set 3", "waiting"), ("Set 2", "waiting")]
    jobs.remove(second)
    assert saved_names(cola) == [("Set 1", "running"), ("Set 3", "waiting")]
    fake.end("Set 1")
    fake.end("Set 3")
    idle(jobs)
    # The finished ones are not resumed.
    wait(lambda: saved(cola)["jobs"] == [])
    entry = by_id(jobs, first)
    assert entry["state"] == "done"


def test_order_by_move_to_is_kept_when_reopening(jobs, prepare, fake, cola):
    ids = [prepare(f"Set {number}") for number in (1, 2, 3, 4)]
    wait(lambda: fake.started == ["Set 1"])
    assert jobs.move_to(ids[3], 0)
    assert saved_names(cola) == [
        ("Set 1", "running"), ("Set 4", "waiting"), ("Set 2", "waiting"), ("Set 3", "waiting"),
    ]  # fmt: skip
    jobs.close()
    again, render = reopen(cola)
    try:
        assert again.queue()["paused"]
        assert names(again) == ["Set 1.mp4", "Set 4.mp4", "Set 2.mp4", "Set 3.mp4"]
        again.resume()
        idle(again)
        assert render.started == ["Set 1", "Set 4", "Set 2", "Set 3"]
    finally:
        again.close()


def test_close_and_resume(jobs, prepare, fake, cola, make_package, folder):
    prepare(
        "Set 1", content=make_package(timeline=TIMELINE | {"states": TIMELINE["states"][:1]}).read_bytes()
    )
    prepare("Set 2", project="id-2", quality="high")
    prepare("Set 3", max_bytes=50 * MB, mode="slow")
    wait(lambda: fake.started == ["Set 1"])
    jobs.close()
    # The one running goes back first, and everything waits, paused.
    assert saved(cola)["paused"]
    assert saved_names(cola) == [("Set 1", "waiting"), ("Set 2", "waiting"), ("Set 3", "waiting")]

    again, render = reopen(cola)
    try:
        queue = again.queue()
        assert queue["paused"]
        assert states(again) == [
            ("Set 1.mp4", "waiting", 1), ("Set 2.mp4", "waiting", 2), ("Set 3.mp4", "waiting", 3),
        ]  # fmt: skip
        third = queue["jobs"][2]
        assert third["limit"] == {"maxBytes": 50 * MB, "mode": "slow"} and third["projectName"]
        assert queue["jobs"][1]["projectId"] == "id-2"
        # It does not start on its own.
        assert_not_started(again, render)
        again.resume()
        idle(again)
        assert render.started == ["Set 1", "Set 2", "Set 3"]
        # Each one with its own copy of the project.
        assert render.packages == [1, 2, 2]
        assert [job["state"] for job in again.queue()["jobs"]] == ["done"] * 3
    finally:
        again.close()


def test_image_adjustments_are_kept(jobs, prepare, fake, cola):
    """Those it had when it was queued, also after opening again."""
    bright = ImageAdjustments(brightness=30)
    prepare("Set 1", image=bright)
    prepare("Set 2")
    prepare("Set 3", image=bright)
    wait(lambda: fake.started == ["Set 1"])
    assert fake.images == [bright]
    jobs.close()
    again, render = reopen(cola)
    try:
        again.resume()
        idle(again)
        assert render.started == ["Set 1", "Set 2", "Set 3"]
        assert render.images == [bright, NO_ADJUSTMENTS, bright]
    finally:
        again.close()


def test_queue_from_before_the_image_adjustments(jobs, prepare, fake, cola):
    prepare("Set 1", image=ImageAdjustments(brightness=30))
    wait(lambda: fake.started)
    jobs.close()
    content = saved(cola)
    assert content["version"] == 1
    del content["jobs"][0]["image"]
    (cola / "cola.json").write_text(json.dumps(content), encoding="utf-8")
    again, render = reopen(cola)
    try:
        again.resume()
        idle(again)
        assert render.started == ["Set 1"] and render.images == [NO_ADJUSTMENTS]
    finally:
        again.close()


def test_the_changed_order_is_kept(jobs, prepare, fake, cola):
    prepare("Set 1")
    prepare("Set 2")
    third = prepare("Set 3")
    wait(lambda: fake.started)
    jobs.move(third, -1)
    jobs.close()
    again, render = reopen(cola)
    try:
        assert [name for name, *_ in states(again)] == ["Set 1.mp4", "Set 3.mp4", "Set 2.mp4"]
        again.resume()
        idle(again)
        assert render.started == ["Set 1", "Set 3", "Set 2"]
    finally:
        again.close()


def test_power_cut(jobs, prepare, fake, cola, folder, tmp_path):
    fake.partial = True
    prepare("Set 1")
    prepare("Set 2")
    wait(lambda: saved(cola)["jobs"][0]["partial"])
    # The disk as it was when the power went.
    after_cut = tmp_path / "cola-tras-el-corte"
    shutil.copytree(cola, after_cut)
    (after_cut / "abandonado.zip").write_bytes(b"PK")
    (after_cut / "otro.zip.partial").write_bytes(b"PK")
    partial = folder / "Set 1.partial.mp4"
    assert partial.exists()

    again, render = reopen(after_cut)
    try:
        # The unfinished file goes, and the one that was running is first again, paused.
        assert not partial.exists()
        assert again.queue()["paused"]
        assert states(again) == [("Set 1.mp4", "waiting", 1), ("Set 2.mp4", "waiting", 2)]
        assert len(zips(after_cut)) == 2 and not list(after_cut.glob("*.partial"))
        assert saved_names(after_cut) == [("Set 1", "waiting"), ("Set 2", "waiting")]
        assert all(job["partial"] is None for job in saved(after_cut)["jobs"])
    finally:
        again.close()


def test_temporary_folders_of_an_interrupted_video(cola, fake, system_temporary):
    """After a power cut or a forced close (D2 of `renderer-cierres-y-errores`)."""
    left = system_temporary / "volleyscore-abc_1234"
    (left / "analysis").mkdir(parents=True)
    (left / "analysis" / "pass.log").write_bytes(b"x" * 1000)
    kept = [
        system_temporary / name
        for name in ("volleyscore-selftest-abc12345", "volleyscore-prueba-9500", "volleyscore-ABC12345",
                     "volleyscore-abc1234", "otro-programa")
    ]  # fmt: skip
    for folder in kept:
        folder.mkdir()
    file = system_temporary / "volleyscore-fichero1"
    file.write_bytes(b"x")
    jobs = VideoJobs(cola, fake)
    try:
        assert not left.exists()
        assert all(folder.is_dir() for folder in kept) and file.is_file()
    finally:
        jobs.close()


def test_a_temporary_folder_that_cannot_be_deleted(cola, fake, system_temporary, monkeypatch, caplog):
    left = system_temporary / "volleyscore-abc_1234"
    left.mkdir()
    monkeypatch.setattr(shutil, "rmtree", lambda path, ignore_errors=False: None)
    jobs = VideoJobs(cola, fake)
    try:
        assert left.is_dir()
        assert f"Could not delete the temporary folder {left}" in caplog.text
    finally:
        jobs.close()


def test_only_unfinished_files_are_deleted(cola, video, folder):
    """The path comes from a file anyone could edit: never one that does not look like an unfinished one."""
    cola.mkdir(parents=True)
    mine = folder / "Mi vídeo.mp4"
    mine.write_bytes(b"importante")
    entry = {
        "id": "0" * 32, "state": "running", "projectId": "id-1", "projectName": "Partido",
        "video": str(video), "videoSize": 1, "videoModified": 1, "folder": str(folder), "name": "Set 1",
        "quality": "fast", "maxBytes": None, "mode": "fast", "shortSide": None, "partial": str(mine),
    }  # fmt: skip
    (cola / "cola.json").write_text(json.dumps({"version": 1, "paused": False, "jobs": [entry]}), "utf-8")
    again, _ = reopen(cola)
    try:
        assert mine.read_bytes() == b"importante"
        # Its copy of the project is not there: it cannot be generated, and says so.
        (job,) = again.queue()["jobs"]
        assert job["state"] == "failed" and "copia del proyecto" in job["error"]
        assert not again.queue()["paused"]
        assert again.remove(job["id"])
    finally:
        again.close()


@pytest.mark.parametrize("content", [
    "{no es JSON",
    json.dumps({"version": 99, "paused": True, "jobs": []}),
    json.dumps({"version": 1, "paused": True, "jobs": [{"id": "../../fuera"}, "otro"]}),
    json.dumps(["lista"]),
])  # fmt: skip
def test_damaged_file(cola, content):
    cola.mkdir(parents=True)
    (cola / "cola.json").write_text(content, encoding="utf-8")
    (cola / "huerfano.zip").write_bytes(b"PK")
    again, _ = reopen(cola)
    try:
        assert again.queue() == {"paused": False, "jobs": []}
        assert zips(cola) == []
    finally:
        again.close()


def test_video_checked_when_its_turn_comes(jobs, prepare, fake, cola, video):
    """A video on a disk that is not connected when the program opens is not a problem until its turn."""
    prepare("Set 1")
    prepare("Set 2")
    wait(lambda: fake.started)
    jobs.close()
    hidden = video.with_name("escondido.mp4")
    video.rename(hidden)
    again, render = reopen(cola)
    try:
        assert [state for _, state, _ in states(again)] == ["waiting", "waiting"]
        hidden.rename(video)
        again.resume()
        idle(again)
        assert render.started == ["Set 1", "Set 2"]
    finally:
        again.close()


def test_video_missing_when_its_turn_comes(jobs, prepare, fake, cola, video):
    prepare("Set 1")
    wait(lambda: fake.started)
    jobs.close()
    video.unlink()
    again, render = reopen(cola)
    try:
        again.resume()
        idle(again)
        (job,) = again.queue()["jobs"]
        assert job["state"] == "failed" and job["error"] == "No se encuentra el vídeo del partido."
        assert render.started == []
    finally:
        again.close()


def test_queueing_while_paused(jobs, prepare, fake, cola, package, video, folder):
    prepare("Set 1")
    wait(lambda: fake.started)
    jobs.close()
    again, render = reopen(cola)
    try:
        prepared = again.prepare("id-2", package, video, folder, "fast", name="Set 2")
        # At the end, and still paused: the interface asks whether to resume.
        assert again.enqueue(prepared["id"]) == 2
        assert again.queue()["paused"]
        assert_not_started(again, render)
        again.resume()
        idle(again)
        assert render.started == ["Set 1", "Set 2"]
    finally:
        again.close()


def test_nothing_paused_once_removed(jobs, prepare, fake, cola, package, video, folder):
    prepare("Set 1")
    wait(lambda: fake.started)
    jobs.close()
    again, render = reopen(cola)
    try:
        (job,) = again.queue()["jobs"]
        again.remove(job["id"])
        assert not again.queue()["paused"]
        assert not (cola / "cola.json").exists() or saved(cola) == {"version": 1, "paused": False, "jobs": []}
        prepared = again.prepare("id-2", package, video, folder, "fast", name="Set 2")
        assert again.enqueue(prepared["id"]) == 1
        idle(again)
        assert render.started == ["Set 2"]
    finally:
        again.close()


def test_resume_cleans_after_a_real_render(cola, package, video, folder, monkeypatch):
    """With the real `render`: the unfinished file is saved as soon as it exists."""
    seen = []

    def slow(job, on_progress, cancel, on_partial):
        def noted(path):
            seen.append((path, saved(cola)["jobs"][0]["partial"]))
            on_partial(path)
            seen.append((path, saved(cola)["jobs"][0]["partial"]))
            raise JobCancelled

        return render_job.render(job, on_progress, cancel, on_partial=noted)

    jobs = VideoJobs(cola, slow)
    try:
        prepared = jobs.prepare("id-1", package, video, folder, "fast", name="Set 1")
        jobs.enqueue(prepared["id"])
        idle(jobs)
        (path, before), (_, after) = seen
        assert path.name == "Set 1.partial.mp4" and before is None and after == str(path)
        # `render` deletes it if it stops.
        assert not path.exists()
        # Saved just after the state changes.
        wait(lambda: saved(cola)["jobs"] == [])
    finally:
        jobs.close()


# --- The bridge (1.6) ---


@pytest.fixture
def api(tmp_path, jobs):
    opened = []
    bridge = Bridge(Storage(tmp_path / "data"), jobs, PreviewJobs(str), SimpleNamespace(), opened.append)
    bridge.opened = opened
    return bridge


def test_bridge(api, jobs, fake, package, video, folder):
    def prepare(name):
        content = base64.b64encode(package).decode()
        return api.prepare_video("id-1", content, str(video), str(folder), "fast", name)["id"]

    first = prepare("Set 1")
    assert api.enqueue_video(first) == 1
    second = prepare("Set 2")
    assert api.enqueue_video(second) == 2
    third = prepare("Set 3")
    assert api.enqueue_video(third) == 3
    wait(lambda: fake.started)
    assert api.move_video(third, -1) and not api.move_video(third, -1)
    assert api.move_video_to(third, 5) and api.move_video_to(third, 0)
    assert not api.move_video_to(first, 0)
    assert api.remove_video(second)
    assert [job["name"] for job in api.video_queue()["jobs"]] == ["Set 1.mp4", "Set 3.mp4"]
    with pytest.raises(ValueError):
        api.open_video_folder(first)
    assert not api.cancel_video(third)
    fake.end("Set 1")
    wait(lambda: by_id(jobs, first)["state"] == "done")
    api.open_video_folder(first)
    assert api.opened == [folder]
    # The next one starts in the queue's thread: it can only be cancelled once it is running.
    wait(lambda: by_id(jobs, third)["state"] == "running")
    assert api.cancel_video(third)
    idle(jobs)
    api.resume_videos()
    assert [job["state"] for job in api.video_queue()["jobs"]] == ["cancelled", "done"]


def test_bridge_with_image_adjustments(api, jobs, fake, package, video, folder):
    args = ("id-1", base64.b64encode(package).decode(), str(video), str(folder), "fast", "Set 1")
    prepared = api.prepare_video(*args, None, "fast", None, {"brightness": 30, "temperature": -7})
    api.enqueue_video(prepared["id"])
    wait(lambda: fake.images == [ImageAdjustments(brightness=30, temperature=-7)])
    for image in ({"brightness": 101}, {"other": 1}, "30"):
        with pytest.raises(ValueError):
            api.prepare_video(*args, None, "fast", None, image)


@pytest.mark.parametrize("call, args", [
    ("enqueue_video", (3,)), ("cancel_video", (3,)), ("move_video", ("a", 2)), ("move_video", ("a", True)),
    ("move_video", ("a", "1")), ("move_video", (None, 1)), ("remove_video", (None,)),
    ("move_video_to", ("a", -1)), ("move_video_to", ("a", True)), ("move_video_to", ("a", "1")),
    ("move_video_to", ("a", 1.5)), ("move_video_to", (None, 1)),
    ("open_video_folder", (1,)), ("open_video_folder", ("a",)),
])  # fmt: skip
def test_bridge_invalid_arguments(api, call, args):
    with pytest.raises(ValueError):
        getattr(api, call)(*args)
