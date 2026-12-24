"""When each image of a still sponsor piece is seen (S4 of `patrocinadores-en-el-video`), without drawing
anything or FFmpeg."""

from volleyscore_renderer.project_package import OverlayState
from volleyscore_renderer.sponsor_timing import frames_changes


def test_fades_in_and_out():
    changes = frames_changes((OverlayState(1000, "a"), OverlayState(5000, None)), 500)
    assert changes == [
        (0, None),
        (1000, (None, "a", 1)), (1125, (None, "a", 2)), (1250, (None, "a", 3)), (1375, (None, "a", 4)),
        (1500, (None, "a", 5)),
        # The same images, the other way round.
        (4500, (None, "a", 4)), (4625, (None, "a", 3)), (4750, (None, "a", 2)), (4875, (None, "a", 1)),
        (5000, None),
    ]  # fmt: skip


def test_fades_from_one_to_another_and_back():
    changes = frames_changes((OverlayState(0, "a"), OverlayState(5000, "b"), OverlayState(9000, "a")), 400)
    assert changes[4:] == [
        (400, (None, "a", 5)),
        (5000, ("a", "b", 1)), (5100, ("a", "b", 2)), (5200, ("a", "b", 3)), (5300, ("a", "b", 4)),
        (5400, (None, "b", 5)),
        (9000, ("a", "b", 4)), (9100, ("a", "b", 3)), (9200, ("a", "b", 2)), (9300, ("a", "b", 1)),
        (9400, (None, "a", 5)),
    ]  # fmt: skip


def test_without_fade_or_with_no_time_for_it():
    states = (OverlayState(1000, "a"), OverlayState(5000, None))
    assert frames_changes(states, 0) == [(0, None), (1000, (None, "a", 5)), (5000, None)]
    # Cut short by the cover: faster, and always in order.
    states = (
        OverlayState(1000, "a"),
        OverlayState(1200, None),
        OverlayState(1300, "a"),
        OverlayState(1303, None),
    )
    changes = frames_changes(states, 500)
    assert [at for at, _ in changes] == [0, 1000, 1025, 1050, 1075, 1100, 1125, 1150, 1175, 1200, 1300, 1303]
    assert changes[-2:] == [(1300, (None, "a", 5)), (1303, None)]
