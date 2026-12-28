"""What surrounds the interface: bridge, closing, only one window and WebView2.

The interface itself is opened in the self-test of the packaged program.
"""

import base64
import inspect
import logging
import re
import sys
import threading
import time
import uuid
import winreg
from pathlib import Path
from types import SimpleNamespace

import pytest
from webview.util import parse_file_type

from volleyscore_renderer import app, desktop, webview2
from volleyscore_renderer.bridge import Bridge
from volleyscore_renderer.desktop import DesktopWindow
from volleyscore_renderer.errors import RendererError
from volleyscore_renderer.single_instance import SingleInstance
from volleyscore_renderer.storage import Storage

DESKTOP_TS = Path(__file__).resolve().parents[2] / "web/src/services/desktop.ts"


def wait(condition):
    deadline = time.monotonic() + 10
    while not condition():
        assert time.monotonic() < deadline, "Too slow"
        time.sleep(0.01)


# --- Bridge ---


def make_bridge(folder, chosen=None, asked=None):
    def ask(name):
        if asked is not None:
            asked.append(name)
        return chosen

    return Bridge(Storage(folder), None, None, SimpleNamespace(ask_where_to_save=ask))


def test_the_interface_knows_the_same_functions():
    declared = re.search(r"interface PythonApi \{(.*?)\n\}", DESKTOP_TS.read_text(encoding="utf-8"), re.S)[1]
    in_typescript = {
        name: len(re.findall(r"\w+:", params)) for name, params in re.findall(r"(\w+)\(([^)]*)\)", declared)
    }
    in_python = {
        name: len(inspect.signature(method).parameters) - 1
        for name, method in inspect.getmembers(Bridge, inspect.isfunction)
        if not name.startswith("_")
    }
    assert in_typescript == in_python


def test_bridge_stores_projects(tmp_path):
    api = make_bridge(tmp_path)
    api.save_project("a", "{}")
    assert api.list_projects() == [{"id": "a", "content": "{}"}] and api.read_project("a") == "{}"
    api.delete_project("a")
    assert api.read_project("a") is None
    with pytest.raises(ValueError):
        api.save_project("../a", "{}")


def test_save_file(tmp_path):
    target, asked = tmp_path / "Peñón.zip", []
    data = bytes(range(256))
    api = make_bridge(tmp_path, str(target), asked)
    assert api.save_file("..\\..\\Peñón.zip", base64.b64encode(data).decode()) == str(target)
    assert asked == ["Peñón.zip"] and target.read_bytes() == data


def test_save_file_cancelled_or_failed(tmp_path):
    assert make_bridge(tmp_path).save_file("a.zip", "AAAA") is None
    with pytest.raises(ValueError):
        make_bridge(tmp_path, str(tmp_path / "a.zip")).save_file("a.zip", "no!")
    blocked = tmp_path / "file"
    blocked.write_bytes(b"")
    with pytest.raises(OSError):
        make_bridge(tmp_path, str(blocked / "a.zip")).save_file("a.zip", "AAAA")
    assert list(tmp_path.iterdir()) == [blocked]


# --- Window ---


class FakeEvent:
    """An event of pywebview or of .NET: `+=` adds a handler."""

    def __init__(self):
        self.handlers = []

    def __iadd__(self, handler):
        self.handlers.append(handler)
        return self

    def fire(self, *args):
        for handler in self.handlers:
            handler(*args)


class FakeWebView2:
    """The WinForms control of WebView2, with only what the window uses."""

    def __init__(self):
        self.NavigationStarting = FakeEvent()
        self.CoreWebView2InitializationCompleted = FakeEvent()
        self.CoreWebView2 = SimpleNamespace(FrameNavigationStarting=FakeEvent())

    def navigate(self, url, frame=False):
        """Whether the navigation goes ahead."""
        args = SimpleNamespace(Uri=url, Cancel=False)
        event = self.CoreWebView2.FrameNavigationStarting if frame else self.NavigationStarting
        event.fire(self, args)
        return not args.Cancel

    def start(self, success=True):
        self.CoreWebView2InitializationCompleted.fire(self, SimpleNamespace(IsSuccess=success))


class FakeWindow:
    def __init__(self):
        self.dialogs = []
        self.chosen = None
        self.handlers = []
        self.native = SimpleNamespace(webview=FakeWebView2())
        self.events = SimpleNamespace(closing=self, before_show=FakeEvent())
        self.scripts = []
        self.answer = True
        self.closed = False
        self.frozen = threading.Event()
        self.evaluated = threading.Event()

    def __iadd__(self, handler):
        self.handlers.append(handler)
        return self

    def evaluate_js(self, script):
        self.scripts.append(script)
        if self.answer is None:
            self.frozen.wait(10)
        # The page has answered (or the wait ended): what the program decides next is not in the test's hands.
        self.evaluated.set()
        return self.answer

    def create_file_dialog(self, kind, **options):
        self.dialogs.append((kind, options))
        return self.chosen

    def destroy(self):
        # Closing asks, as in pywebview.
        if all(handler() for handler in self.handlers):
            self.closed = True


@pytest.fixture
def opened(tmp_path, monkeypatch):
    interface = tmp_path / "interface"
    interface.mkdir()
    (interface / "index.html").write_text("")
    fake = FakeWindow()
    monkeypatch.setattr(desktop, "interface_folder", lambda: interface)
    monkeypatch.setattr(desktop.webview, "create_window", lambda *args, **options: fake)
    monkeypatch.setattr(desktop, "_ANSWER_SECONDS", 0.3)
    window = DesktopWindow(tmp_path / "data")
    yield SimpleNamespace(desktop=window, window=fake)
    fake.frozen.set()
    window.server.close()


def show(opened):
    opened.window.events.before_show.fire()
    return opened.window.native.webview


def test_the_window_only_goes_to_the_program(opened):
    control = show(opened)
    server = opened.desktop.server
    assert control.navigate(server.url) and control.navigate(f"http://{server.host}/{server.code}/app/a.html")
    for url in ("https://example.com", f"http://{server.host}/otro/app/index.html", "file:///C:/a.html"):
        assert not control.navigate(url), url


def test_frames_only_go_to_the_program_too(opened):
    control = show(opened)
    assert control.CoreWebView2.FrameNavigationStarting.handlers == []
    control.start()
    assert control.navigate(opened.desktop.server.url, frame=True)
    assert not control.navigate("https://example.com", frame=True)


def test_webview2_that_does_not_start_is_left_alone(opened):
    control = show(opened)
    control.start(success=False)
    assert control.CoreWebView2.FrameNavigationStarting.handlers == []


def test_an_address_that_cannot_be_read_is_cancelled(opened, caplog):
    control = show(opened)

    class Unreadable:
        def __str__(self):
            raise RuntimeError("COM")

    args = SimpleNamespace(Uri=Unreadable(), Cancel=False)
    with caplog.at_level(logging.ERROR):
        control.NavigationStarting.fire(control, args)
    assert args.Cancel and "Could not read the address" in caplog.text


def test_closing_before_the_page_is_ready(opened):
    opened.window.destroy()
    assert opened.window.closed


def test_closing_asks_the_page(opened):
    opened.desktop.page_is_ready()
    opened.window.destroy()
    # The page has been asked and has answered: the window stays open until the program is told to close.
    assert opened.window.evaluated.wait(10)
    assert "volleyscore-close" in opened.window.scripts[0]
    assert not opened.window.closed
    opened.desktop.close()
    wait(lambda: opened.window.closed)


def test_closing_when_the_page_does_not_answer(opened):
    opened.desktop.page_is_ready()
    opened.window.answer = None
    opened.window.destroy()
    assert not opened.window.closed
    wait(lambda: opened.window.closed)


def test_dialogs(opened, tmp_path):
    host, window = opened.desktop, opened.window
    assert host.ask_video(tmp_path) is None and host.ask_folder(tmp_path / "missing") is None
    (video, video_options), (folder, folder_options) = window.dialogs
    assert video == desktop.webview.FileDialog.OPEN and video_options["directory"] == str(tmp_path)
    assert folder == desktop.webview.FileDialog.FOLDER and folder_options["directory"] == ""
    # pywebview rejects the ones it does not understand.
    names = [parse_file_type(kind)[0] for kind in video_options["file_types"]]
    assert names == ["Vídeos", "Todos los archivos"]
    window.chosen = ("C:\\Peñón.mp4",)
    assert host.ask_video(None) == "C:\\Peñón.mp4"


def test_the_video_stops_with_the_window(opened, monkeypatch):
    done = []
    monkeypatch.setattr(desktop.webview, "start", lambda *args, **options: done.append("window"))
    monkeypatch.setattr(opened.desktop.previews, "close", lambda: done.append("previews"))
    monkeypatch.setattr(opened.desktop.jobs, "close", lambda: done.append("jobs"))
    opened.desktop.run()
    assert done == ["window", "previews", "jobs"]


def test_log(tmp_path):
    logger = logging.getLogger()
    handlers, level = list(logger.handlers), logger.level
    try:
        path = app.start_log(tmp_path / "Peñón")
        logging.getLogger("volleyscore_renderer").info("Vídeo")
        assert "Vídeo" in path.read_text(encoding="utf-8")
    finally:
        for handler in [item for item in logger.handlers if item not in handlers]:
            logger.removeHandler(handler)
            handler.close()
        logger.setLevel(level)


def test_without_log(tmp_path):
    blocked = tmp_path / "file"
    blocked.write_bytes(b"")
    assert app.start_log(blocked / "folder") is None


def test_without_the_interface(monkeypatch, tmp_path):
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    with pytest.raises(RendererError, match="Falta la interfaz"):
        desktop.interface_folder()


# --- Only one window ---


def test_second_instance_calls_the_first():
    name = f"Local\\VolleyScore-test-{uuid.uuid4()}"
    first, second = SingleInstance(name), SingleInstance(name)
    called = threading.Event()
    assert first.is_first and not second.is_first
    first.on_call(called.set)
    second.call_first()
    assert called.wait(5)
    second.close()


@pytest.fixture
def start(monkeypatch, tmp_path):
    """The program, without showing anything."""
    done = []
    instance = SimpleNamespace(
        is_first=True,
        on_call=lambda action: None,
        close=lambda: None,
        call_first=lambda: done.append("called"),
    )
    window = SimpleNamespace(run=lambda: done.append("opened"), handle=None)
    monkeypatch.setattr(app, "SingleInstance", lambda: instance)
    monkeypatch.setattr(app, "DesktopWindow", lambda folder: window)
    monkeypatch.setattr(app, "data_folder", lambda: tmp_path)
    monkeypatch.setattr(app, "start_log", lambda *args: None)
    monkeypatch.setattr(webview2, "explain_missing", lambda: done.append("explained"))
    monkeypatch.setattr(app, "_show_error", lambda message: done.append(message))
    monkeypatch.setattr(sys, "argv", ["VolleyScore.exe"])
    return SimpleNamespace(done=done, instance=instance, window=window)


def test_start(start):
    app.main()
    assert start.done == ["opened"]


def test_start_twice(start):
    start.instance.is_first = False
    app.main()
    assert start.done == ["called"]


def test_start_without_webview2(start, monkeypatch):
    monkeypatch.setattr(webview2, "is_installed", lambda: False)
    app.main()
    assert start.done == ["explained"]


def test_start_fails(start):
    def fail():
        raise ValueError

    start.window.run = fail
    with pytest.raises(SystemExit):
        app.main()
    assert start.done == ["No se ha podido abrir el programa."]


def test_start_fails_with_a_log(start, monkeypatch, tmp_path):
    def fail():
        raise ValueError

    log = tmp_path / "registro.txt"
    monkeypatch.setattr(app, "start_log", lambda *args: log)
    start.window.run = fail
    with pytest.raises(SystemExit):
        app.main()
    assert start.done == [f"No se ha podido abrir el programa. Los detalles están en:\n{log}"]


# --- WebView2 ---


@pytest.mark.parametrize("version, expected", [
    ("143.0.3650.80", True), ("0.0.0.0", False), ("", False), (None, False),
])  # fmt: skip
def test_webview2(monkeypatch, version, expected):
    path = rf"Software\VolleyScoreTest-{uuid.uuid4()}"
    monkeypatch.setattr(webview2, "_KEYS", ((winreg.HKEY_CURRENT_USER, path),))
    if version is None:
        assert not webview2.is_installed()
        return
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, path) as key:
        winreg.SetValueEx(key, "pv", 0, winreg.REG_SZ, version)
    try:
        assert webview2.is_installed() is expected
    finally:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, path)


def test_webview2_is_in_this_computer():
    assert webview2.is_installed()


def test_the_explanation_says_where_to_download_it():
    assert webview2.DOWNLOAD in webview2.MISSING
