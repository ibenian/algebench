"""The run's charts: what a scene's playground draws, bound to the trace, with every user of the run on them at once.

Each frame is given the history of every user as the log has it so far (when their requests came and how each was
decided, plus whatever the mechanism keeps per request). Two charts draw it beside the diagram: a timeline with a lane
per user, and the mechanism's quantity over time with a curve per user. A curve is solid up to the run's clock and
faint after it (what would happen if no more requests came); a dot rides the curve of the user whose request is
being decided.
"""
from fractions import Fraction

T1 = 20                 # seconds of time the charts show
HISTORY = 10            # at most this many requests of one user are drawn
FAR = 999.0             # where an unused place in a list of times stands: after everything
#: Each user's own colour, in the order the run meets them.
USER_COLORS = ["#6fa8dc", "#c9a0e8", "#e0b060", "#77bfae"]
PALE, RED, AMBER, WHITE = "#8fa8be", "#e8776f", "#e0b060", "#ffffff"
#: In a traced step the charts stand to the right of the usual layout, and the view widens to take them in.
VIEW = {"range": [[-9, 21], [-12, 6], [-2, 2]], "camera": {"position": [5.8, -1.8, 23.5], "target": [5.8, -1.8, 0]}}
TIMELINE_AT, CURVE_AT = ([10.6, 2.0, 0], [5.4, 2.0]), ([10.6, -6.4, 0], [5.4, 6.2])


def users_of(frames: list[dict]) -> list[str]:
    """Everyone a run's frames know of, in the order they first appear: each gets a lane and a curve."""
    return list(dict.fromkeys(f["user"] for f in frames))


def charted(frames: list[dict]) -> list[str]:
    """The users `fields` gave a history to, in its order: a step draws them all, whoever acts in it."""
    return [key[len("rcTimes_"):] for key in frames[0] if key.startswith("rcTimes_")]


def when(tag: str) -> Fraction:
    """The time a logged decision was made at, from its tag ("5 s", or "5→9 s" for one that waits)."""
    return Fraction(tag.split()[0].split("→")[0])


def fill(xs) -> list[float]:
    return [round(float(x), 4) for x in xs] + [FAR] * (HISTORY - len(xs))


def fields(frames: list[dict], state=None, who=lambda frame, logged: logged) -> None:
    """Adds to each frame every user's history so far: `rcTimes_<user>` (all their requests), `rcOkAt_`, `rcNoAt_` and
    their counts, and `rcWho` (whose request is being decided). `state(decided)` may add more lists, one value per
    request, from the decided list [(time, ok)]: {"After": [...]} becomes `rcAfter_<user>`."""
    users = users_of(frames)
    for f in frames:
        f["rcWho"] = users.index(f["user"])
        for user in users:
            decided = [(when(tag), bool(ok)) for logged, tag, ok in zip(f["log"], f["logTag"], f["logOk"]) if who(f, logged) == user]
            assert len(decided) <= HISTORY, (user, len(decided))
            f.update({f"rcTimes_{user}": fill([t for t, _ in decided]), f"rcOkAt_{user}": fill([t for t, ok in decided if ok]),
                      f"rcNoAt_{user}": fill([t for t, ok in decided if not ok]),
                      f"rcOkCount_{user}": sum(ok for _, ok in decided), f"rcNoCount_{user}": sum(not ok for _, ok in decided)})
            for name, values in (state(decided, user) if state else {}).items():
                f[f"rc{name}_{user}"] = fill(values)


def total(term) -> str:
    """The sum of `term(i)` over a user's history: a comparison counts as 1 or 0."""
    return "(" + " + ".join(term(i) for i in range(HISTORY)) + ")"


def pieces(times, t: str, value) -> str:
    """A quantity that changes at each request and runs on between them: `value(j)` holds from request j until the next."""
    return "(" + " + ".join(f"({times(j)} <= {t}) * " + (f"({t} < {times(j + 1)}) * " if j + 1 < HISTORY else "") + value(j) for j in range(HISTORY)) + ")"


def charts(col, frames: list[dict], *, value, title: str, top, unit: str = "", digits: int = 0, lines=(), bands=(), more=(), ok: str = "accepted",
           thin=None, thin_label: str = "", mark: str = "", mark_label: str = "", mark_tag: str = "") -> list[dict]:
    """The two charts of a traced step. `value(at, t)` is the expression for one user's quantity at time `t`, where
    `at(name, i)` is item i of that user's list `rc<name>_<user>`; `more` are extra series drawn first (window edges).
    `mark` names a per-frame time of each user's (`rc<mark>_<user>`, FAR when there is none), drawn on both charts as a
    vertical line in the user's colour."""
    users = charted(frames)
    color = dict(zip(users, USER_COLORS))
    now = col("now")
    of = lambda user: (lambda name, i: f"arrayAt({col(f'rc{name}_{user}')}, {i})")
    marks = lambda label, hue, count, where, lane: {**({"label": label} if label else {}), "color": hue, "countExpr": count, "startExpr": f"{where} - 0.1",
                                                    "endExpr": f"{where} + 0.1", "lane": lane}
    lane = {user: len(users) - 1 - k for k, user in enumerate(users)}     # the first user on top
    timeline = {
        "id": "timeline", "type": "chart", "origin": TIMELINE_AT[0], "size": TIMELINE_AT[1], "xDomain": [0, T1], "yDomain": [-0.5, len(users) - 0.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": len(users) + 1, "labels": list(reversed(users))}],
        "intervals": [
            *[marks(f"{user}: {ok}", color[user], col(f"rcOkCount_{user}"), of(user)("OkAt", "i"), lane[user]) for user in users],
            *[marks("refused" if k == 0 else "", RED, col(f"rcNoCount_{user}"), of(user)("NoAt", "i"), lane[user]) for k, user in enumerate(users)],
            {"color": PALE, "opacity": 0.35, "thickness": len(users) - 0.1, "countExpr": "1", "startExpr": f"{now} - 0.04", "endExpr": f"{now} + 0.04", "lane": (len(users) - 1) / 2},
            *([{**({"label": mark_label} if k == 0 else {}), "color": color[user], "opacity": 0.9, "thickness": 0.9, "countExpr": f"{col(f'rc{mark}_{user}')} < {FAR} ? 1 : 0",
                "startExpr": f"{col(f'rc{mark}_{user}')} - 0.06", "endExpr": f"{col(f'rc{mark}_{user}')} + 0.06", "lane": lane[user]} for k, user in enumerate(users)] if mark else []),
        ],
    }
    here = "(" + " + ".join(f"({col('rcWho')} == {k}) * {value(of(user), f'({now})')}" for k, user in enumerate(users)) + ")"
    solid_x, ahead_x = f"min(i * {T1} / 160, {now})", f"{now} + i * ({T1} - {now}) / 80"
    curve = {
        "id": "value-curve", "type": "chart", "origin": CURVE_AT[0], "size": CURVE_AT[1], "xDomain": [0, T1], "yDomain": [0, top],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 5, "title": title}],
        "series": [
            *more,
            # A second, thinner line per user, where the scene compares two quantities (an estimate and the truth).
            *([{"id": f"thin-{user}", **({"label": thin_label} if k == 0 else {}), "color": color[user], "opacity": 0.75, "width": 1.2, "n": 161,
                "xExpr": solid_x, "yExpr": thin(of(user), "x")} for k, user in enumerate(users)] if thin else []),
            # Up to the run's clock, what happened; after it, what would happen if no more requests came, drawn faint.
            # (A solid line's samples stop at the clock: the ones past it all stand on its last point.)
            *[{"id": f"value-{user}", "label": user, "color": color[user], "n": 161, "xExpr": solid_x, "yExpr": value(of(user), "x")} for user in users],
            *[{"id": f"ahead-{user}", **({"label": "ahead, if no more come"} if k == 0 else {}), "color": color[user], "opacity": 0.35, "width": 1.5, "n": 81,
               "xExpr": ahead_x, "yExpr": value(of(user), "x")} for k, user in enumerate(users)],
            # The marked time of each user, a vertical line from the floor to the top (off the chart when there is none).
            *([{"id": f"mark-{user}", **({"label": mark_label} if k == 0 else {}), "color": color[user], "opacity": 0.85, "width": 1.5, "n": 2,
                "xExpr": col(f"rc{mark}_{user}"), "yExpr": f"i * {top}"} for k, user in enumerate(users)] if mark else []),
            # Each line's label near its top, staggered per user so two lines close together stay readable.
            *([{"id": f"mark-label-{user}", "color": color[user], "kind": "points", "size": 7, "n": 2, "xExpr": col(f"rc{mark}_{user}"),
                "yExpr": f"{top} * {0.93 - 0.09 * k}", "pointLabelWidth": 5,
                "pointLabelExpr": f"i == 0 ? concat({user!r}, ' {mark_tag} ', format({col(f'rc{mark}_{user}')}, {{notation: 'fixed', precision: {digits}}}), '{unit}') : ''"}
               for k, user in enumerate(users)] if mark else []),
            {"id": "now", "label": "now: the request being decided", "color": WHITE, "kind": "points", "size": 12, "n": 2, "xExpr": now, "yExpr": here, "pointLabelWidth": 5,
             "pointLabelExpr": f"i == 0 ? concat({col('user')}, ' ', format({here}, {{notation: 'fixed', precision: {digits}}}){', ' + repr(unit) if unit else ''}) : ''"},
        ],
        "hlines": list(lines),
        "bands": list(bands),
    }
    return [timeline, curve]
