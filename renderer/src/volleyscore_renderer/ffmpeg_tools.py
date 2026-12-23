"""Finds and runs FFmpeg."""

import logging
import os
import subprocess
import sys
import tempfile
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from pathlib import Path
from threading import Event, Lock, Thread
from typing import IO, Any

from .errors import JobCancelled, RendererError, ToolTimeout

_log = logging.getLogger(__name__)
_CANCEL_POLL_SECONDS = 0.1
_MAX_LOGGED_BYTES = 20_000
_SUFFIX = ".exe" if os.name == "nt" else ""
READ_TIMEOUT_MESSAGE = "FFmpeg tarda demasiado en leer el vídeo."


@dataclass(frozen=True)
class FFmpegTools:
    ffmpeg: Path
    ffprobe: Path


def find_ffmpeg(program_dir: Path | None = None, search_path: str | None = None) -> FFmpegTools:
    """Looks next to the program and then in the PATH (D11), for both tools in the same folder."""
    if program_dir is None and getattr(sys, "frozen", False):
        program_dir = Path(sys.executable).parent
    if search_path is None:
        search_path = os.environ.get("PATH", "")
    for folder in _folders(program_dir, search_path):
        tools = FFmpegTools(folder / f"ffmpeg{_SUFFIX}", folder / f"ffprobe{_SUFFIX}")
        if tools.ffmpeg.is_file() and tools.ffprobe.is_file():
            return tools
    raise RendererError(
        "No se encuentra FFmpeg, necesario para procesar el vídeo. Copia ffmpeg.exe y ffprobe.exe en la "
        "carpeta de Marcador. Se descargan de https://www.gyan.dev/ffmpeg/builds/"
    )


def _folders(program_dir: Path | None, search_path: str) -> Iterable[Path]:
    """Not `shutil.which`: on Windows it looks first in the current folder, where anything could be."""
    if program_dir is not None:
        yield program_dir
    for entry in search_path.split(os.pathsep):
        folder = Path(entry.strip('"'))
        if folder.is_absolute():
            yield folder


def run_tool(
    program: Path,
    *args: str,
    timeout: float | None,
    cwd: Path | None = None,
    timeout_message: str = READ_TIMEOUT_MESSAGE,
) -> subprocess.CompletedProcess[str]:
    """Without a console window. Raises `RendererError` if it cannot be run, and `ToolTimeout` with
    `timeout_message` when it is the time that runs out: it is the caller who knows what it was doing."""
    command = [str(program), *args]
    try:
        process = start(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            encoding="utf-8",
            errors="replace",
            cwd=cwd,
        )
    except OSError as error:
        raise RendererError(f"No se ha podido ejecutar {program.name}.") from error
    with process:
        try:
            stdout, stderr = process.communicate(timeout=timeout)
        except subprocess.TimeoutExpired as error:
            process.kill()
            process.communicate()
            raise ToolTimeout(timeout_message) from error
        except BaseException:
            process.kill()
            raise
    return subprocess.CompletedProcess(command, process.returncode, stdout, stderr)


def start(command: list[str], **options: Any) -> subprocess.Popen:
    """`subprocess.Popen` without a console window, and that Windows stops when this program ends, even if
    it is killed or fails (D1 of `renderer-cierres-y-errores`): otherwise, FFmpeg would go on alone."""
    process = subprocess.Popen(command, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0), **options)
    if os.name == "nt":
        _join_job(process)
    return process


_job_lock = Lock()
_job: int | None = None


def _join_job(process: subprocess.Popen) -> None:
    """If it cannot, it goes on as before: the process works, only it could outlive this program."""
    global _job
    try:
        from . import windows_job

        with _job_lock:
            if _job is None:
                _job = windows_job.create_killing_job()
            windows_job.assign(_job, process.pid)
    except OSError:
        # One that has already ended cannot join, nor does it need to.
        if process.poll() is None:
            _log.exception("%s will not stop if the program is killed", Path(process.args[0]).name)


def run_ffmpeg(
    tools: FFmpegTools, args: list[str], *, cwd: Path, cancel: Event, on_time: Callable[[int], None]
) -> None:
    """A long process, that overwrites its output. When this returns or raises, it is no longer running.

    `on_time` gets, in another thread, the milliseconds already written.
    """
    command = [str(tools.ffmpeg), "-v", "error", "-nostats", "-progress", "pipe:1", "-y", *args]
    _log.info("%s", subprocess.list2cmdline(command))
    # A file and not a pipe, which FFmpeg would fill if nobody read it.
    with tempfile.TemporaryFile() as messages:
        try:
            process = start(
                command,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=messages,
                encoding="utf-8",
                errors="replace",
                cwd=cwd,
            )
        except OSError as error:
            raise RendererError(f"No se ha podido ejecutar {tools.ffmpeg.name}.") from error
        reader = Thread(target=_read_progress, args=(process.stdout, on_time), daemon=True)
        reader.start()
        try:
            while process.poll() is None:
                if cancel.wait(_CANCEL_POLL_SECONDS):
                    raise JobCancelled
        finally:
            process.kill()
            process.wait()
            reader.join()
            process.stdout.close()
        _check_exit(process.returncode, messages)


def _read_progress(stdout: IO[str], on_time: Callable[[int], None]) -> None:
    for line in stdout:
        key, _, value = line.strip().partition("=")
        # "N/A" until it writes something.
        if key == "out_time_us" and value.isdigit():
            try:
                on_time(int(value) // 1000)
            except Exception:
                # If nobody read, FFmpeg would stop.
                _log.exception("Progress could not be reported")


def _check_exit(code: int, messages: IO[bytes]) -> None:
    size = messages.seek(0, os.SEEK_END)
    messages.seek(max(0, size - _MAX_LOGGED_BYTES))
    text = messages.read().decode("utf-8", errors="replace").strip()
    if text:
        _log.warning("%s", text)
    if code == 0:
        return
    _log.error("FFmpeg exit code: %s", code)
    if "No space left on device" in text:
        raise RendererError("No queda espacio en el disco de destino.")
    raise RendererError("FFmpeg ha fallado al generar el archivo.")
