"""Starts the program: the technical log and the window (or, with an option, something else)."""

import ctypes
import logging
import os
import sys
import tempfile
from logging.handlers import RotatingFileHandler
from pathlib import Path

from . import __version__, webview2
from .build_info import build_date
from .desktop import TITLE, DesktopWindow
from .errors import RendererError
from .install import program_folder
from .self_test import OPTION, self_test
from .single_instance import SingleInstance, bring_to_front
from .unblock import unblock

_log = logging.getLogger(__name__)
_MAX_LOG_BYTES = 1_000_000
_ERROR_ICON = 0x10


def data_folder() -> Path:
    base = os.environ.get("LOCALAPPDATA") or tempfile.gettempdir()
    return Path(base) / "VolleyScore"


def start_log(folder: Path) -> Path | None:
    """`None` if it cannot be written; the program works without it."""
    path = folder / "registro.txt"
    try:
        folder.mkdir(parents=True, exist_ok=True)
        handler = RotatingFileHandler(path, maxBytes=_MAX_LOG_BYTES, backupCount=2, encoding="utf-8")
    except OSError:
        return None
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root = logging.getLogger()
    root.addHandler(handler)
    root.setLevel(logging.INFO)
    return path


def _desktop() -> None:
    if not webview2.is_installed():
        _log.error("WebView2 is not installed")
        webview2.explain_missing()
        return
    instance = SingleInstance()
    try:
        if not instance.is_first:
            instance.call_first()
            return
        desktop = DesktopWindow(data_folder())

        def show() -> None:
            if handle := desktop.handle:
                bring_to_front(handle)

        instance.on_call(show)
        desktop.run()
    finally:
        instance.close()


def main() -> None:
    option = sys.argv[1] if len(sys.argv) > 1 else None
    log_file = start_log(data_folder())
    _log.info("Marcador %s (%s)", __version__, build_date() or "development")
    unblock(program_folder())
    if option == OPTION:
        sys.exit(self_test(sys.argv[2:]))
    try:
        _desktop()
    except RendererError as error:
        _fail(str(error))
    except Exception:
        _fail(_unexpected_message(log_file))


def _unexpected_message(log_file: Path | None) -> str:
    """Without a log there is no file to point to."""
    if log_file is None:
        return "No se ha podido abrir el programa."
    return f"No se ha podido abrir el programa. Los detalles están en:\n{log_file}"


def _fail(message: str) -> None:
    _log.exception("The program could not start")
    _show_error(message)
    sys.exit(1)


def _show_error(message: str) -> None:
    ctypes.windll.user32.MessageBoxW(None, message, TITLE, _ERROR_ICON)
