import os
import subprocess
import sys
from pathlib import Path

import pytest

import volleyscore_renderer
from volleyscore_renderer.errors import RendererError
from volleyscore_renderer.ffmpeg_tools import find_ffmpeg, run_tool

SUFFIX = ".exe" if os.name == "nt" else ""


def add_tools(folder, *names):
    folder.mkdir(exist_ok=True)
    for name in names or ("ffmpeg", "ffprobe"):
        (folder / f"{name}{SUFFIX}").touch()
    return folder


def test_prefers_the_ones_next_to_the_program(tmp_path):
    program, other = add_tools(tmp_path / "program"), add_tools(tmp_path / "other")
    tools = find_ffmpeg(program, str(other))
    assert tools.ffmpeg.parent == tools.ffprobe.parent == program


def test_next_to_the_packaged_executable(tmp_path, monkeypatch):
    program = add_tools(tmp_path / "program")
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(program / "VolleyScore.exe"))
    assert find_ffmpeg(search_path="").ffmpeg.parent == program


def test_path(tmp_path):
    incomplete = add_tools(tmp_path / "incomplete", "ffmpeg")
    complete = add_tools(tmp_path / "complete")
    path = os.pathsep.join(["", str(tmp_path / "missing"), str(incomplete), f'"{complete}"'])
    assert find_ffmpeg(incomplete, path).ffmpeg.parent == complete


def test_never_in_the_current_folder(tmp_path, monkeypatch):
    monkeypatch.chdir(add_tools(tmp_path / "downloads"))
    with pytest.raises(RendererError, match="No se encuentra FFmpeg.*Copia ffmpeg.exe y ffprobe.exe"):
        find_ffmpeg(tmp_path, os.pathsep.join(["", "."]))


def test_not_executable(tmp_path):
    tools = find_ffmpeg(add_tools(tmp_path / "program"), "")
    with pytest.raises(RendererError, match="No se ha podido ejecutar ffmpeg"):
        run_tool(tools.ffmpeg, timeout=5)


_PARENT = """
import sys, time
from volleyscore_renderer.ffmpeg_tools import start
child = start([sys.executable, "-c", "import time; time.sleep(60)"])
print(child.pid, flush=True)
time.sleep(60)
"""


@pytest.mark.skipif(os.name != "nt", reason="Only Windows")
def test_the_child_ends_with_the_program():
    """Like FFmpeg if Marcador is killed from the Task Manager (D1 of `renderer-cierres-y-errores`)."""
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.OpenProcess.restype = wintypes.HANDLE
    kernel32.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
    kernel32.WaitForSingleObject.argtypes = (wintypes.HANDLE, wintypes.DWORD)
    kernel32.TerminateProcess.argtypes = (wintypes.HANDLE, wintypes.UINT)
    kernel32.CloseHandle.argtypes = (wintypes.HANDLE,)
    synchronize, terminate, timeout = 0x00100000, 0x0001, 0x102
    source = str(Path(volleyscore_renderer.__file__).parents[1])
    environment = os.environ | {"PYTHONPATH": source}
    parent = subprocess.Popen(
        [sys.executable, "-c", _PARENT], stdout=subprocess.PIPE, encoding="utf-8", env=environment
    )
    try:
        child = kernel32.OpenProcess(synchronize | terminate, False, int(parent.stdout.readline()))
        assert child
        try:
            # Alive while the program is.
            assert kernel32.WaitForSingleObject(child, 500) == timeout
            parent.kill()
            parent.wait()
            ended = kernel32.WaitForSingleObject(child, 5000) != timeout
            if not ended:
                kernel32.TerminateProcess(child, 1)
            assert ended
        finally:
            kernel32.CloseHandle(child)
    finally:
        parent.kill()
        parent.wait()
        parent.stdout.close()


def test_run_tool_gives_the_output(tools):
    result = run_tool(tools.ffprobe, "-version", timeout=30)
    assert result.returncode == 0 and result.stdout.startswith("ffprobe version")


def test_run_tool_that_does_not_finish(tools):
    with pytest.raises(RendererError, match="tarda demasiado"):
        run_tool(tools.ffmpeg, "-v", "error", "-f", "lavfi", "-i", "testsrc", "-f", "null", "-", timeout=1)


def test_run_tool_that_does_not_finish_says_what_the_caller_says(tools):
    with pytest.raises(RendererError, match="^Mensaje de quien llama$"):
        run_tool(
            tools.ffmpeg, "-v", "error", "-f", "lavfi", "-i", "testsrc", "-f", "null", "-",
            timeout=1, timeout_message="Mensaje de quien llama",
        )  # fmt: skip
