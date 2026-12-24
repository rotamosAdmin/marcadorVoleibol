"""Where the program is: the only module that knows about PyInstaller (`sys.frozen` and `sys._MEIPASS`)."""

import sys
from pathlib import Path


def is_packaged() -> bool:
    return bool(getattr(sys, "frozen", False))


def program_folder() -> Path | None:
    """The folder of the executable; `None` when running from the source code."""
    return Path(sys.executable).parent if is_packaged() else None


def bundled(name: str) -> Path | None:
    """A file or folder of the data that PyInstaller unpacks next to the code; `None` from the source code."""
    if not is_packaged():
        return None
    return Path(sys._MEIPASS) / name
