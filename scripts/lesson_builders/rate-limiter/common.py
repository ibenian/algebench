"""What the rate-limiter simulations share: the recorder that turns a real run into a trace of pseudocode lines.

Each mechanism is a module with its PSEUDOCODE and a Python simulation of it. The simulation runs for real when the
lesson is built; as it goes it tells a `Sim` what just happened (`emit`), naming the pseudocode line by its text, and
the `Sim` snapshots what the scene draws: the diagram's texts and active pipes, the store, the log of decisions, and
the value of every name in the function with the line that last set it.
"""
import re
from fractions import Fraction

LIMIT = 3      # the limit every mechanism is given, so they can be compared
WINDOW = 10    # seconds
REJECT = 'Reject the request with "429 Too Many Requests"'
#: A message that opens by quoting a command as the system received it, values filled in.
_SENT = re.compile(r"^(?:Server [AB]: )?(?:Sent to Redis: |The script runs: |sends )((?:[A-Z]+) [^\n]*?)(?:\. |: )")


def fmt(value) -> str:
    """A value as the scene shows it: whole numbers plain, others to two places, lists and pairs as Python prints them."""
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, (int, float, Fraction)):
        number = float(value)
        return str(int(number)) if number == int(number) else f"{number:.2f}".rstrip("0")
    if isinstance(value, (list, tuple)):
        inner = ", ".join(fmt(v) for v in value)
        return f"[{inner}]" if isinstance(value, list) else f"({inner})"
    return str(value)


class Sim:
    """The trace of one run. `names` are the function's names in the order the scene lists them; `store_view` gives
    what the store holds now as (keys, values, notes): parallel lists, one entry per thing stored."""

    def __init__(self, source: str, names: list[str], store_view, constants: dict | None = None):
        self.lines = source.split("\n")
        self.names, self.store_view = names, store_view
        self.constants = constants or {}     # name -> (value, text of the line it is used on)
        self.frames: list[dict] = []
        self.log: list[str] = []
        self.log_tag: list[str] = []
        self.log_ok: list[int] = []
        self.allowed = self.rejected = 0
        self.request = dict(n=0, user="", now=0)
        self.values: dict[str, str | None] = {}
        self.set_on: dict[str, int] = {}
        self.sent: tuple[str, int] | None = None   # the last command a system was sent in this call, and its line

    def line_of(self, text: str) -> int:
        """The 1-based pseudocode line holding `text`: exactly one line must."""
        found = [i + 1 for i, line in enumerate(self.lines) if text in line]
        if len(found) != 1:
            raise ValueError(f"{text!r} names {len(found)} pseudocode lines")
        return found[0]

    def begin(self, user: str, now, heading: str, params: dict | None = None) -> None:
        """A new call: the function's own names are unset again, its parameters and the constants are given."""
        self.request = dict(n=self.request["n"] + 1, user=user, now=now)
        self.values = {name: None for name in self.names}
        self.sent = None
        self.set_on = {name: self.line_of(heading) for name in self.names}
        for name, value in (params if params is not None else {"user": user, "now": now}).items():
            self.values[name] = fmt(value)
        for name, (value, text) in self.constants.items():
            self.values[name], self.set_on[name] = fmt(value), self.line_of(text)

    def decide(self, ok: bool, who: str | None = None, tag: str | None = None) -> None:
        """This request's outcome, for the log and the totals: who it was, and a tag saying when."""
        r = self.request
        self.log.append(who or r["user"])
        self.log_tag.append(tag or f"{fmt(r['now'])} s")
        self.log_ok.append(1 if ok else 0)
        if ok:
            self.allowed += 1
        else:
            self.rejected += 1

    def emit(self, text: str, message: str, *, sets: dict | None = None, say: str = "…", verdict: str = "", active=None,
             flow_in=0, flow_store=0, flow_api=0, flow_reject=0, extra: dict | None = None) -> None:
        """One frame: the line `text` names is showing; `sets` are the names it just gave a value."""
        line = self.line_of(text)
        for name, value in (sets or {}).items():
            self.values[name], self.set_on[name] = fmt(value), line
        said = _SENT.match(message)
        if said:
            self.sent = (said.group(1), line)
        keys, vals, notes = self.store_view()
        r = self.request
        frame = {
            "line": line, "message": message, "request": r["n"], "user": r["user"], "now": float(r["now"]) if r["now"] != int(r["now"]) else int(r["now"]),
            "verdict": verdict,
            # What each block of the diagram says now, and which pipes carry something.
            "clientText": f"{r['user']} · t = {fmt(r['now'])} s", "limiterText": verdict or say, "apiText": f"served {self.allowed}",
            "storeText": f"{len(keys)} entr{'y' if len(keys) == 1 else 'ies'}",
            "flow_in": flow_in, "flow_store": flow_store, "flow_api": flow_api, "flow_reject": flow_reject,
            # The store, entry by entry, and the one in hand.
            "keys": list(keys), "vals": list(vals), "notes": list(notes),
            "active": keys.index(active) if active in keys else -1,
            "log": list(self.log), "logTag": list(self.log_tag), "logOk": list(self.log_ok), "allowed": self.allowed, "rejected": self.rejected,
            # How the requests so far came out. Not a variable of the function: a summary the scene shows.
            "tallyText": f"{self.allowed} allowed · {self.rejected} rejected",
            # The last command as the system received it, values substituted for names, shown beside its line.
            "sentText": f"sent: {self.sent[0]}" if self.sent else "sent: —", "ln_sent": self.sent[1] if self.sent else line,
        }
        # The function's names: each value ("—" while unset) and the line that last set it, where the panel shows it.
        for name in self.names:
            value = self.values.get(name)
            frame[f"{name}Text"] = f"{name}: —" if value is None else f"{name} = {value}"
            frame[f"ln_{name}"] = self.set_on[name]
        frame.update(extra or {})
        self.frames.append(frame)


def run_parts(sim: Sim, parts, handle) -> dict:
    """Runs the example part by part on one simulation: {'frames': {part: […]}, 'decisions': […]}."""
    frames, decisions = {}, []
    for part, events in parts:
        start = len(sim.frames)
        for event in events:
            decisions.append((*event, handle(event)))
        frames[part] = sim.frames[start:]
    return {"frames": frames, "decisions": decisions}


def code_derivation(start: str, rewrites: list) -> tuple[list[dict], str]:
    """A code derivation (docs/code-derivations.md) from `start`: each rewrite is (id, title, description, leap or None,
    [(old text, new text)]), every old text found exactly once. Returns the steps, each with the code as it stands after
    it, and the code they end on."""
    code, steps = start, []
    for sid, title, description, leap, edits in rewrites:
        for old, new in edits:
            assert code.count(old) == 1, old
            code = code.replace(old, new)
        steps.append({"id": sid, "title": title, "description": description, "code": code, **({"leap": leap} if leap else {})})
    return steps, code
