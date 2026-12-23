import json
import subprocess
import tempfile
import zipfile
from collections.abc import Callable
from pathlib import Path

import pytest

from volleyscore_renderer.ffmpeg_tools import FFmpegTools, find_ffmpeg

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"


@pytest.fixture(autouse=True)
def system_temporary(tmp_path_factory, monkeypatch) -> Path:
    """The temporary folder of the system, for each test its own: the queue deletes what it finds there."""
    folder = tmp_path_factory.mktemp("temp")
    monkeypatch.setattr(tempfile, "tempdir", str(folder))
    return folder


@pytest.fixture(scope="session")
def tools() -> FFmpegTools:
    return find_ffmpeg()


@pytest.fixture
def make_video(tools, tmp_path) -> Callable[..., Path]:
    """Synthetic video: `make_video("name.mp4", *output_options, seconds=2, rate=25, inputs=(...))`."""

    def make(name: str, *options: str, seconds: float = 2, rate: str = "25", size: str = "64x36", inputs=()):
        path = tmp_path / name
        source = f"testsrc2=size={size}:rate={rate}:duration={seconds}"
        subprocess.run(
            [tools.ffmpeg, "-v", "error", "-y", "-f", "lavfi", "-i", source, *inputs,
             "-c:v", "libx264", "-pix_fmt", "yuv420p", *options, path],
            check=True, stdin=subprocess.DEVNULL, timeout=60,
        )  # fmt: skip
        return path

    return make


@pytest.fixture
def make_package(tmp_path) -> Callable[..., Path]:
    """Copy of a package of `fixtures/`, `match.zip` by default, with some files replaced (bytes or text),
    or removed (`None`)."""

    def make(
        changes: dict[str, bytes | str | None] | None = None,
        timeline: dict | None = None,
        base: str = "match.zip",
    ) -> Path:
        with zipfile.ZipFile(FIXTURES / base) as source:
            files = {name: source.read(name) for name in source.namelist()}
        if timeline:
            content = json.loads(files["overlay/timeline.json"]) | timeline
            files["overlay/timeline.json"] = json.dumps(content).encode()
        files |= changes or {}
        path = tmp_path / "package.zip"
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as target:
            for name, content in files.items():
                if content is not None:
                    target.writestr(name, content)
        return path

    return make
