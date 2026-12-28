"""The rules of the video that do not depend on the tool: they are calculated without FFmpeg or `resvg`
(`video-composition`, "Reglas del vídeo comprobables sin FFmpeg")."""

import subprocess
import sys
from pathlib import Path

import pytest

SOURCE = Path(__file__).parent.parent / "src"
# What draws the images or talks to FFmpeg.
TOOLS = (
    "resvg_py",
    "volleyscore_renderer.rasterizer",
    "volleyscore_renderer.ffmpeg_tools",
    "volleyscore_renderer.video_info",
)


@pytest.mark.parametrize("module", ["auto_adjust", "image_adjustments", "size_limit", "sponsor_timing"])
def test_they_do_not_load_the_tools(module):
    """In a new process: in this one the other tests have already loaded everything."""
    code = (
        f"import sys; sys.path.insert(0, {str(SOURCE)!r}); "
        f"import volleyscore_renderer.{module}; "
        f"print(*[name for name in {TOOLS!r} if name in sys.modules])"
    )
    loaded = subprocess.run(
        [sys.executable, "-c", code], check=True, capture_output=True, encoding="utf-8"
    ).stdout
    assert loaded.split() == []
