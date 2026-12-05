# Thread-aware traces

A recorded run of several threads uses the **same trace table** as any other run: one row per frame, played by the
step's frame slider, its `line` column read by the scene's `codeRef` ([algorithm-annotations.md](algorithm-annotations.md#scene-code-reference)).
A few reserved columns say which thread stepped and what state every thread is in. Nothing else changes: a table
without them is the single-threaded run it always was, and every existing binding (`dataTable`, inline values,
conditions, watches, labels) keeps reading the same columns.

When the table names **two or more threads**, the Code panel's **Execution tab**:

- draws one **execution tree per thread**, side by side, each under its colour, name, state and why. A context switch
  never replaces a tree: each grows from its own thread's frames only;
- docks the **Thread Timeline** under the trees: one lane per thread across the run, states over time, context
  switches (⇄), events (🔒 🔓 ⛔ ⏸ 🔔 …), the frame shown as a cursor, what changed into this frame above the lanes and
  the sync objects as they are now under them. Clicking or dragging on the lanes moves the run;
- marks **each thread's place in the code** with a chip in its colour (▶ running, ⛔ blocked, ⏸ waiting); a running
  thread's line is lit in its colour.

Trees, timeline, code marks, description and playback all follow the frame slider; every view is recomputed from the
frame alone, so stepping back reconstructs each thread's context exactly.

Pure model: [`src/thread-trace.ts`](../src/thread-trace.ts) (tests in `thread-trace.test.ts`). Views:
[`src/thread-timeline.ts`](../src/thread-timeline.ts) and `renderThreads` / `markThreads` in `src/code-panel.ts`.
Scheduler for builders: [`scripts/lesson_builders/threads.ts`](../scripts/lesson_builders/threads.ts). Example
lesson: `scenes/draft/test-threads.json`, built by [`scripts/lesson_builders/test-threads/`](../scripts/lesson_builders/test-threads/).

## Required vs recommended

| Column | Required? | What the visualizer does with it |
|---|---|---|
| `thread` | **Required** for thread mode | The thread stepping at this frame. Thread mode starts when the table names ≥ 2 threads (in `thread`, `parallel` or `threads`). The row's `line` (and `calls`, if the codeRef has a `callsExpr`) are this thread's. |
| `parallel` | Optional | Other threads stepping **at the same frame** on other cores: `[{thread, line, calls?, file?}]`. Their lines and calls go to their own trees. |
| `threads` | Recommended | Every thread's state at this frame: `{id: {state, reason?, on?, name?, color?, cpu?, vars?}}`. Without it, states are derived (below). A thread left out of a snapshot keeps its previous state. |
| `event` / `events` | Recommended | What happened at this frame: one object or a list of `{kind, thread?, object?, text?}`. Drawn as glyphs on the timeline and said in "what changed". |
| `sync` | Recommended | The synchronization objects at this frame: `{id: {kind, label?, owner?, holders?, waiters?, count?, size?, value?}}`. Shown as chips under the timeline and used to say who holds what a thread waits on. |
| `message` | Recommended | The step's words (the step's `descriptionExpr`), as in any trace. |

Everything else is scenario-specific and free: shared variables, counters for a label, `*_text` display columns.

### Derived when not recorded

- **States:** running while the thread steps; `new` before its first step; `runnable` between its steps; `done` after
  its last. Blocking and waiting cannot be derived: record a `threads` snapshot to show them.
- **Context switches:** a frame where a thread steps that did not step the last time any thread did (frames where none
  steps are skipped; a core going idle is not a switch), or any frame with an event of kind `switch`.
- **Names and colours:** the id, and a palette colour by order of appearance (no gold: gold is the node executing now;
  no red: red is blocked). `name` / `color` in the first snapshot that gives them override.

## States

| State | Meaning | Timeline | Tree |
|---|---|---|---|
| `new` | Made, not started | dotted thin line | "has not run yet" |
| `runnable` | Ready, waiting for a core | thin bar in its colour | current node outlined gray, dashed |
| `running` | On a core now | filled bar in its colour | current node gold; panel lit in its colour |
| `blocked` | Cannot go on until a sync object frees (a lock held, no permit left) | red hatching | current node outlined red, dashed |
| `waiting` | Waiting by choice for a notify, a join, a barrier, a timer | amber dots | current node outlined amber, dashed |
| `done` | Finished | gray line | quiet |

`reason` says why a thread is in its state ("time slice over", "lock is held by T1", "notified on ready"); `on` names
the sync object (or thread, for a join) it is blocked or waiting on. The view writes "blocked on lock (held by T1)"
from `on` and the `sync` column, so prefer recording `on` over spelling the holder in `reason`.

A frame where a thread executes a line and blocks on it (`lock.acquire()` with the lock held) is that thread's step,
with its state `blocked`: the tree shows where it stopped, and the next frame's thread is the switch.

## Events

`kind` is free text; these kinds have glyphs and are understood by "what changed":

`spawn` ✚ · `acquire` 🔒 · `release` 🔓 · `fail` ✗ (a try-lock refused) · `block` ⛔ · `wait` ⏸ · `wake` ⏵ · `notify` 🔔 ·
`join` ⤵ · `exit` ✓ · `atomic` ⚛ · `barrier` ⫴ · `sleep` ☾ · `yield` ↷ · `switch` (forces a ⇄) · `deadlock` ☠.

An event with no `thread` (a deadlock) is drawn on the timeline's axis. `text` is what the learner reads; give it.

## Sync objects

`kind`: `mutex`, `semaphore`, `rwlock`, `condition`, `barrier`, `atomic`, `variable` (or any other).

| Field | Use |
|---|---|
| `owner` | A lock's holder (`null` when free); a read-write lock's writer |
| `holders` | Permit holders of a semaphore; readers of a read-write lock |
| `waiters` | Threads queued on it |
| `count`, `size` | Permits left / permits in all; arrivals / parties of a barrier |
| `value` | A shared variable's value in memory (`atomic`, `variable`): for visibility and atomicity scenes |

## Per-thread contexts

Each thread has its own execution context: its own frames (and so its own tree, loops and call stack), and its own
variables. Record a thread's locals in `threads[id].vars`; a tree's call labels read argument values from there first.

The **loose columns of a row are what the stepping thread sees**: shared memory, and the stepping thread's own
variables over it (a local hides a global of the same name, as in Python). That keeps the Code panel's inline values,
✅/❌ conditions and watches working unchanged on the stepping thread's line. A variable a condition reads must be
present from the first row (the panel learns the table's names from it): initialize it.

Data bindings reach all of it with `dataTable`, as for any table:

```
dataTable('trace', frame, 'thread')                 → 'T2'
dataTable('trace', frame, 'counter')                → 3            (shared, or the stepping thread's local)
dataTable('trace', frame, 'threads').T1.state       → 'blocked'
dataTable('trace', frame, 'sync').lock.owner        → 'T1'
```

A builder may add display columns of its own (a `running` column listing the running threads, `*_text` columns
formatted for labels): that is scenario data, not convention.

## Example rows

T1 is switched out inside the critical section; T2 blocks on the lock:

```json
{"thread": "T1", "line": 8, "message": "T1 reads counter = 0.", "counter": 0, "tmp": 0,
 "threads": {"T1": {"state": "running", "vars": {"tmp": 0}}, "T2": {"state": "runnable"}},
 "sync": {"lock": {"kind": "mutex", "owner": "T1", "waiters": []}}}
{"thread": "T2", "line": 7, "message": "T2 blocks: lock is held by T1.", "counter": 0,
 "threads": {"T1": {"state": "runnable", "reason": "time slice over", "vars": {"tmp": 0}},
             "T2": {"state": "blocked", "on": "lock", "reason": "lock is held by T1"}},
 "event": [{"kind": "block", "thread": "T2", "object": "lock", "text": "T2 blocks: lock is held by T1"}],
 "sync": {"lock": {"kind": "mutex", "owner": "T1", "waiters": ["T2"]}}}
```

Two cores, two threads in one frame:

```json
{"thread": "A", "line": 3, "parallel": [{"thread": "B", "line": 3}],
 "threads": {"A": {"state": "running", "cpu": 0}, "B": {"state": "running", "cpu": 1}}}
```

## Generating controlled scenarios

Interleavings must be **deterministic**: the lesson shows one chosen schedule, the same on every build, so the
narration can point at frame 7. Use the scheduler in `scripts/lesson_builders/threads.ts`:

```ts
import { Scheduler, at } from '../threads.js';

const mem = { counter: 0 };                  // shared memory: the rows' loose columns
const s = new Scheduler(mem, 1);             // one core (2 for parallel scenes)
s.mutex('lock');
const inc = function* (self) {               // a thread: a generator of steps, one per frame
    yield { line: 7, op: 'lock', on: 'lock' };
    const tmp = yield at(8, 'Reads counter.', () => (self.vars.tmp = mem.counter));
    yield at(10, 'Writes counter.', () => { mem.counter = tmp + 1; });
    yield { line: 11, op: 'unlock', on: 'lock' };
};
s.thread('T1', inc); s.thread('T2', inc);
const rows = s.run(['T1', 'T1', 'T2'], 4);   // the schedule, then round-robin, 4 frames a turn
```

- A step is `{line, text?, do?, op?, on?, frames?, calls?}`. `do` runs when the step executes (not when it blocks);
  its return is the `yield`'s value. Keep shared reads and writes inside `do`: code between two yields runs at the
  frame of the first.
- `op` on `on`: `lock`, `unlock`, `tryLock` (yields true/false), `acquire` / `release` (semaphore), `readLock`,
  `readUnlock`, `writeLock`, `writeUnlock`, `wait`, `notify`, `notifyAll` (condition; `wait` releases the lock and
  re-takes it after the notify), `arrive` (barrier), `join` / `start` (a thread id), `atomic` (an indivisible update),
  `sleep` (`frames`), `yield`.
- `run(schedule, quantum)` plays the schedule (an entry is a thread id, or a list of ids, one per core), then lets the
  runnable threads take turns until all finish, or none can run: a **deadlock**, recorded as a last frame where no
  thread steps. `play(schedule)` records the schedule only (a livelock that would never end).
- Scheduling a thread that cannot run (blocked, waiting, done) throws: the schedule is part of the scenario, and a
  wrong one is a bug to fix, not to paper over.
- The scheduler records the snapshot, events, sync objects, `message` (the steps' texts, else the events') and the
  loose columns for every frame.

Write a problem and, where there is one, its fix as two scenes with the **same schedule**: the learner sees the
same switch land, once harmfully and once harmlessly (`lost-update` → `mutex`, `deadlock` → `deadlock-fix`).
Python builders may write the same columns directly.

## For AI lesson authors

1. Write the code file first; find step lines by their text (`lineOf(source, 'lock.acquire()')`), never by number.
2. Pick the interleaving that shows the concept in the fewest frames, and say in the step's description what to watch.
3. Record `threads` snapshots with `reason` and `on` for every blocked or waiting thread: "why" is the lesson.
4. Give every event a `text`; give every frame a `message`.
5. Keep thread ids short (`T1`, `R1`, `W`, `main`); put longer names in `threads[id].name`.
6. Check the run in a test: the problem happens (counter 3 of 4, every lane blocked) and the fix prevents it.
7. Do not add 3D objects for threads: the Code panel shows them; labels bound with `dataTable` may show shared values.
