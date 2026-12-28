"""Writes `fixtures/image-adjustments.json`, that the web also reads: what each adjustment does to each value.

Only when the formula changes on purpose, from `renderer/`, with its environment:
`python tests/image_adjustment_cases.py`.
"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "fixtures" / "image-adjustments.json"

ADJUSTMENTS = {
    "none": {},
    "brighter": {"brightness": 30},
    "darker": {"brightness": -45},
    "more contrast": {"contrast": 40},
    "less contrast": {"contrast": -100},
    "lifted shadows": {"shadows": 100},
    "deeper shadows": {"shadows": -100},
    "more color": {"saturation": 25},
    "without color": {"saturation": -100},
    "warmer": {"temperature": 35},
    "colder": {"temperature": -100},
    "all of them": {
        "brightness": 20, "contrast": 15, "shadows": 35, "saturation": 10, "temperature": -12,
    },
    "all at the limit": {
        "brightness": 100, "contrast": 100, "shadows": 100, "saturation": 100, "temperature": 100,
    },
}  # fmt: skip
# Black, dark, middle, light and white, with colors; the first and the last, out of the limited range.
INPUT = [
    (0, 0, 255), (16, 128, 128), (40, 118, 140), (81, 90, 240), (100, 150, 110), (126, 128, 128),
    (145, 54, 34), (180, 100, 160), (210, 16, 146), (235, 128, 128), (255, 255, 0),
]  # fmt: skip


def main() -> None:
    sys.path.insert(0, str(ROOT / "renderer" / "src"))
    import json

    from volleyscore_renderer.image_adjustments import adjust, parse_adjustments

    lines = []
    for name, changes in ADJUSTMENTS.items():
        adjustments = parse_adjustments(changes)
        case = {
            "name": name,
            "adjustments": adjustments.details(),
            "input": INPUT,
            "expected": [adjust(adjustments, *value) for value in INPUT],
        }
        lines.append("  " + json.dumps(case))
    CASES.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
