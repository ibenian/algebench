"""What the chart playgrounds share: a stream of requests, the pieces of a chart, and the step around them.

A playground is a scene's first step: sliders in place of a run, and charts that show the mechanism's arithmetic.
Whether a request gets in depends on the ones before it, so a mechanism simulates every setting of its sliders when the
lesson is built (its `PLAY` rows) and the step reads the row for the sliders' values from a data table.
"""
from fractions import Fraction

T1 = 20                                   # seconds of time the charts show
GAPS = [0.5, 1, 1.5, 2, 2.5, 3]           # seconds between arriving requests
BLUE, PALE, GREEN, RED, AMBER, WHITE = "#6fa8dc", "#8fa8be", "#77bfae", "#e8776f", "#e0b060", "#ffffff"
GAP_SLIDER = {"id": "gap", "label": "Seconds between arriving requests", "min": GAPS[0], "max": GAPS[-1], "step": 0.5, "default": 1}
GAP_INDEX = "round(gap / 0.5 - 1)"        # where the gap slider's value stands in GAPS


def stream(n: int, gap, start=1) -> list[Fraction]:
    """`n` request times, `gap` seconds apart, from `start`."""
    return [Fraction(start) + k * Fraction(gap).limit_denominator(2) for k in range(n)]


def pad(xs, n: int) -> list[float]:
    """`xs` as numbers, filled to `n` with a time before the charts begin: every bar always has a place to stand, and
    a filler is never inside a window or after a cutoff."""
    return [round(float(x), 4) for x in xs] + [-99.0] * (n - len(xs))


def table(name: str, row: str):
    """(col, at): expressions for a column of the row the sliders select, and for item `i` of a list in it."""
    col = lambda column: f"dataTable('{name}', {row}, '{column}')"
    return col, (lambda column, i: f"arrayAt({col(column)}, {i})")


def marks(label: str, color: str, count: str, at: str, lane, **more) -> dict:
    """A set of thin bars: one mark per request, at its time."""
    return {**({"label": label} if label else {}), "color": color, "countExpr": count, "startExpr": f"{at} - 0.1", "endExpr": f"{at} + 0.1", "lane": lane, **more}


def now_line(lane, thickness) -> dict:
    """A faint line across the lanes at the time slider's value."""
    return {"color": PALE, "opacity": 0.35, "thickness": thickness, "countExpr": "1", "startExpr": "tnow - 0.04", "endExpr": "tnow + 0.04", "lane": lane}


def window_edges(window: int, lane, thickness) -> dict:
    """A bright line across a timeline's lanes where one clock window ends and the next begins."""
    edges = list(range(window, T1, window))
    return {"color": WHITE, "opacity": 0.8, "thickness": thickness, "start": [e - 0.05 for e in edges], "end": [e + 0.05 for e in edges], "lane": lane}


def window_edge_labels(window: int, y, start: int = 0) -> list[dict]:
    """What the line at each edge is, written beside it at height `y`: a point too small to see, for its label."""
    return [{"id": f"edge-{e}-label", "color": WHITE, "kind": "points", "size": 1, "x": [e, e], "y": [y, y], "pointLabelWidth": 4,
             "pointLabelExpr": "i == 0 ? 'window edge' : ''"} for e in range(start + window, T1, window)]


def window_edge_lines(window: int, top) -> list[dict]:
    """The same edges on a chart of values: an upright line at each, from the axis to the chart's top, and its label."""
    return [*[{"id": f"edge-{e}", "color": WHITE, "width": 1.5, "opacity": 0.6, "x": [e, e], "y": [0, top]} for e in range(window, T1, window)],
            *window_edge_labels(window, top * 0.94)]


def fixed(y: str, digits: int) -> str:
    return f"format({y}, {{notation: 'fixed', precision: {digits}}})"


def line(id: str, label: str, color: str, y) -> dict:
    """A curve over the charts' time: `y(t)` is the expression for its value at time `t`."""
    return {"id": id, "label": label, "color": color, "n": 321, "xExpr": f"i * {T1} / 320", "yExpr": y("x")}


def dot(id: str, label: str, color: str, y: str, says: str | None) -> dict:
    """A point at the time slider's value, with one label (an expression giving text) when `says` is given."""
    return {"id": id, "label": label, "color": color, "kind": "points", "size": 12, "n": 2, "xExpr": "tnow", "yExpr": y,
            **({"pointLabelWidth": 5, "pointLabelExpr": f"i == 0 ? {says} : ''"} if says else {})}


def live(expr: str) -> str:
    """A number an info panel keeps up to date."""
    return "{{" + expr + "}}"


TIME_SLIDER = {"id": "tnow", "label": "Time t, in seconds", "min": 0, "max": T1, "step": 0.5, "default": 4}
TIMELINE_AT, CURVE_AT = ([-6.4, 2.6, 0], 11.4), ([-6.4, -5.2, 0], [11.4, 4.6])


def step(file_id: str, line_no: int, title: str, description: str, sliders: list[dict], prompt: str, panel: tuple[str, str], charts: list[dict]) -> dict:
    """The playground step: `panel` is the info panel's (title, markdown)."""
    return {
        "id": "play", "title": title, "description": description,
        "remove": [{"id": "*"}, {"type": "slider"}],
        "sliders": sliders,
        "camera": {"position": [0, 2.0, 17], "target": [0, 2.0, 0]},
        "codeRef": {"file": file_id, "line": line_no},
        "prompt": prompt,
        "info": [{"id": f"{file_id}-play-numbers", "title": panel[0], "position": "top-left", "content": panel[1]}],
        "add": charts,
    }
