"""The window of the program, which shows the interface of `web/` (G1)."""

import logging
from collections.abc import Callable
from pathlib import Path
from threading import Event, Thread, Timer

import webview

from .bridge import Bridge
from .errors import RendererError
from .install import bundled
from .local_server import LocalServer
from .preview_job import PreviewJobs
from .storage import Storage
from .video_job import VideoJobs

_log = logging.getLogger(__name__)
TITLE = "Marcador"
_CLOSE_EVENT = "volleyscore-close"
_ANSWER_SECONDS = 5
_CLOSE_DELAY_SECONDS = 0.2
# What can be saved: project copies, and the statistics as a PDF or a picture.
_SAVE_TYPES = {
    ".zip": "Proyecto de Marcador (*.zip)",
    ".pdf": "Documento PDF (*.pdf)",
    ".png": "Imagen PNG (*.png)",
}
_VIDEO_TYPES = (
    "Vídeos (*.mp4;*.mov;*.mkv;*.mts;*.m2ts;*.m4v;*.avi;*.webm)",
    "Todos los archivos (*.*)",
)


def interface_folder() -> Path:
    """The compiled `web/`: inside the executable or, from the source code, where Vite leaves it."""
    folder = bundled("interface") or Path(__file__).resolve().parents[3] / "web" / "dist"
    if not (folder / "index.html").is_file():
        raise RendererError("Falta la interfaz del programa. Vuelve a descargar Marcador.")
    return folder


class DesktopWindow:
    def __init__(self, data_folder: Path, hidden: bool = False):
        self.server = LocalServer(interface_folder())
        self.jobs = VideoJobs(data_folder / "cola")
        # After the queue, which deletes the temporary folders left by the last time.
        self.previews = PreviewJobs(self.server.play_preview)
        bridge = Bridge(Storage(data_folder), self.jobs, self.previews, self)
        self._page_ready = False
        self._can_close = False
        self.window = webview.create_window(
            TITLE,
            f"{self.server.url}?desktop",
            js_api=bridge,
            width=1280,
            height=860,
            min_size=(400, 500),
            text_select=True,
            zoomable=True,
            hidden=hidden,
        )
        self.window.events.closing += self._closing
        self.window.events.before_show += self._limit_navigation

    def run(self, started: Callable[[], None] | None = None) -> None:
        """Until it is closed. `started` runs in another thread."""
        try:
            webview.start(started, gui="edgechromium")
        finally:
            try:
                self.previews.close()
            finally:
                self.jobs.close()
                self.server.close()

    @property
    def handle(self) -> int | None:
        native = self.window.native
        return native.Handle.ToInt64() if native else None

    def play(self, video: Path) -> str:
        return self.server.play(video)

    # --- Dialogs of Windows ---

    def ask_where_to_save(self, name: str) -> str | None:
        kind = _SAVE_TYPES.get(Path(name).suffix.lower())
        return self._ask(webview.FileDialog.SAVE, save_filename=name, file_types=(kind,) if kind else ())

    def ask_video(self, folder: Path | None) -> str | None:
        return self._ask(webview.FileDialog.OPEN, directory=_existing(folder), file_types=_VIDEO_TYPES)

    def ask_folder(self, folder: Path | None) -> str | None:
        return self._ask(webview.FileDialog.FOLDER, directory=_existing(folder))

    def _ask(self, kind, **options) -> str | None:
        chosen = self.window.create_file_dialog(kind, **options)
        if not chosen:
            return None
        return chosen if isinstance(chosen, str) else chosen[0]

    # --- Navigation ---

    def _limit_navigation(self) -> None:
        """pywebview gives the bridge to any page that loads: only those of the program may load (D1).

        It runs once the form exists and before the first page, which waits for WebView2 to start.
        """
        control = self.window.native.webview
        control.NavigationStarting += self._navigation_starting
        control.CoreWebView2InitializationCompleted += self._webview_started

    def _webview_started(self, sender, args) -> None:
        if args.IsSuccess:
            sender.CoreWebView2.FrameNavigationStarting += self._navigation_starting

    def _navigation_starting(self, sender, args) -> None:
        try:
            allowed = self.server.is_own(str(args.Uri))
        except Exception:
            _log.exception("Could not read the address of a navigation")
            allowed = False
        if not allowed:
            # Not the address: it may hold something private.
            _log.warning("Navigation outside the program cancelled")
            args.Cancel = True

    # --- Closing ---

    def page_is_ready(self) -> None:
        self._page_ready = True

    def _closing(self) -> bool:
        """The page may have something to save or to ask. It cannot be waited for here: it would be frozen."""
        if self._can_close or not self._page_ready:
            return True
        Thread(target=self._ask_the_page, daemon=True).start()
        return False

    def _ask_the_page(self) -> None:
        answered = Event()

        def ask() -> None:
            if self.window.evaluate_js(f"window.dispatchEvent(new Event('{_CLOSE_EVENT}'))") is not None:
                answered.set()

        Thread(target=ask, daemon=True).start()
        if not answered.wait(_ANSWER_SECONDS):
            _log.error("The page does not answer; closing")
            self.close()

    def close(self) -> None:
        self._can_close = True
        # A little later, once the call of the page that asks for it has been answered.
        timer = Timer(_CLOSE_DELAY_SECONDS, self.window.destroy)
        timer.daemon = True
        timer.start()


def _existing(folder: Path | None) -> str:
    return str(folder) if folder and folder.is_dir() else ""
