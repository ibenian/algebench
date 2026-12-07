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

In the 3D view (see [In the scene](#in-the-scene)):

- the **playback bar** colours its track, frame by frame, by the thread that steps, marks context switches, and shows
  the thread that owns the frame shown (a pill that pulses on a switch) beside the other live threads;
- objects a lock **protects** offer a **Threading** toggle: a column in Vars/Labels boxes, a badge on any other object,
  saying which thread has **acquired** what guards it and which **wait** for it;
- `threadColor(id)` gives bindings the same colour for a thread as every view, for a **Resource Allocation Graph**
  drawn with an ordinary graph, and for **access** marks (a read, a write) on the data the threads touch.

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
| `sync` | Recommended | The synchronization objects at this frame: `{id: {kind, label?, owner?, holders?, waiters?, count?, size?, value?, protects?}}`. Shown as chips under the timeline, used to say who holds what a thread waits on, and (with `protects`) to show threading on the objects a lock guards. |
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
`join` ⤵ · `exit` ✓ · `atomic` ⚛ · `barrier` ⫴ · `sleep` ☾ · `yield` ↷ · `switch` (forces a ⇄) · `deadlock` ☠ ·
`read` ◦ · `write` ✎ · `update` ⟳ (an atomic read-modify-write).

`read`, `write` and `update` are **accesses**: `object` names what was touched (a column or an element id), `thread` who
touched it. Record reads only where the lesson is about them; an access is not ownership.

An event with no `thread` (a deadlock) is drawn on the timeline's axis. `text` is what the learner reads; give it.

## Sync objects

`kind`: `mutex`, `semaphore`, `rwlock`, `condition`, `barrier`, `atomic`, `variable` (or any other).

| Field | Use |
|---|---|
| `owner` | A lock's holder (`null` when free); a read-write lock's writer |
| `holders` | Permit holders of a semaphore; readers of a read-write lock |
| `waiters` | Threads queued on it |
| `queue` | A fair lock's (mutex or read-write lock) waiting threads in the order they arrived; the first goes in next, even past a thread that asks while the lock is free |
| `count`, `size` | Permits left / permits in all; arrivals / parties of a barrier |
| `value` | A shared variable's value in memory (`atomic`, `variable`): for visibility and atomicity scenes |
| `protects` | What the lock guards, by name: trace columns (`counter`) or scene element ids (`map`, `list`). A protocol the code follows, not something the lock enforces: it says which objects show this lock's threading |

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

## In the scene

Everything below is derived from the trace: nothing about threads is declared twice, in the lesson's elements or
anywhere else. Any frame, reached by playing, stepping back or seeking, shows exactly what its row says.

### What the app provides, and what is convention

| Provided by the app (no authoring) | Recommended conventions (authored with ordinary bindings) |
|---|---|
| Thread colours and names, the same in every view | A Resource Allocation Graph drawn with a `graph` element |
| The playback bar's thread strip, owner pill and switch pulse | Access marks: a read or write drawn in the accessing thread's colour |
| The threading indicators: Vars/Labels Threading column, badges on other objects | Which objects a lock `protects` (the author names them; the app shows them) |
| The Threading toggle per object, and its availability | |
| `threadColor(id[, strength])` in expressions | |

### One identity per thread

A thread's colour comes from the trace (its `threads[id].color`, else a palette colour by order of appearance) and is
the same in the execution trees, the timeline, the code chips, the playback bar, the indicators, and every binding that
calls `threadColor(id)`. Never pick thread colours in a lesson: call `threadColor`. `threadColor(id, 0.5)` is the same
colour mixed halfway to the dark ground (a quieter mark, for a read). An unknown or empty id (a free lock) is neutral gray.

### The playback bar

Under the track, a thin strip coloured by the thread stepping at each frame (bands of several colours where threads
step at once on several cores); a gap in the colour marks a context switch. Beside the counter, the **owner** of the
frame shown (the row's `thread`: its circle, name and colour) and, as small circles, the other live threads: filled
while running on another core, hollow while ready, ringed red while blocked, amber while waiting. Moving onto a frame
that is a context switch pulses the pill once. The current row's thread and the threads running concurrently are
different things, and the bar keeps them apart.

### Threading indicators

A **relation** of a thread to a sync object, not an execution state:

| Indicator | Means |
|---|---|
| ● T1 `🔒 acquired` (filled circle, filled pill) | T1 has acquired it: a lock's owner, a reader of a read-write lock, a semaphore permit holder |
| ○ T2 `⛔ waiting` (hollow circle, dashed pill) | T2 waits for it: queued on a lock, a semaphore, a read-write lock |
| ○ main `⏸ waiting` | waits for a condition, or (on a thread) for that thread to finish (a join) |
| ○ `🔓 released lock` (hollow gray circle) | no thread has acquired it or waits for it: the guard is released |

A thread that was waiting and acquires the lock changes in place: its circle fills and flashes once. A context switch
changes nothing here: a thread switched out holds its lock still.

The relations come from `sync` (`owner`, `holders`, `waiters`) and from blocked or waiting threads' `on`. An object
shows those of the sync objects that **protect** it: its element id is in a `protects` list, or one of its expressions
reads a protected column of the trace playing (`dataTable('trace', frame, 'counter')`).

### The Threading toggle

Shown only on objects some sync object of the scene's runs protects (fixed for the scene, so it never flickers while
the run plays). Off by default; an element's `threading: true` starts it on. The learner's choice overrides it and lasts
for the session. It changes only what is drawn.

- **Vars / Labels boxes:** a **Threads** button beside **3D/Overlay**. On, a Threading column opens left of the values,
  one aligned cell per row (several relations stacked; empty for a row nothing guards). Off, the column is gone.
- **Other objects** (array, dict, stack, heap, graph, grid, text…): a small 🧵 toggle left of the object, level with
  its top row; on, it lists the indicators (each names its lock: `R2 🔒 acquired pool`) and draws a wire to each guarding
  lock wherever a graph in the scene has a node with that sync id (a Resource Allocation Graph's node ids are the sync
  ids), so the object and its lock read as one. One lock may protect several objects; each has its own toggle.

### Resource Allocation Graph (convention)

Draw it with an ordinary `graph` bound to columns the builder derives from the snapshots
(`ragColumns(rows, layout)` in `scripts/lesson_builders/threads.ts`): every thread, every lock, every condition and every
protected name is a node in every frame, in three fixed columns (a condition with the locks). Edges:

| Edge | Column | Draw |
|---|---|---|
| Thread → lock: waits for | `rag_wait` | dashed, in the waiting thread's colour |
| Thread → condition: waits for (a notify; it holds nothing meanwhile) | `rag_wait` | dashed, in the waiting thread's colour |
| Thread → thread: waits to finish (join) | `rag_wait` | dashed, labelled "waits to finish" |
| Thread → lock: acquired (its `lock.acquire()` returned; the textbook's assignment edge, drawn the way the code reads) | `rag_holds` | solid, in the holder's colour (one edge per permit holder or reader) |
| Lock → resource: protects | `rag_protects` | gray |

Colour nodes with `threadColor(arrayAt(rag_of, idx))`: threads in their colours, a mutex in its owner's colour (neutral
while free), a semaphore neutral with the permits held in its text (`pool 2/2 held`, matching its `acquired` arrows), resources quiet. Light the stepping thread
with `highlightExpr: equalText(arrayAt(rag_ids, idx), dataTable('trace', frame, 'thread'))`. Edge lists are rows of a
rectangular table: `indexExpr: dataTable('trace', frame, 'rag_wait')[idx + 1, :]`. A full element is `rag()` in
`scripts/lesson_builders/test-threads/build.ts`. Draw one where the waits are the lesson (deadlock, a semaphore, a
join); not by default.

### Access marks (convention)

Show who touches shared data, in the accessing thread's colour, with the object's own bindings (`colorExpr`,
`highlightExpr`), from `read` / `write` / `update` events:

- a **read**: subtle, `threadColor(id, 0.5)`;
- a **write**: full, `threadColor(id)`;
- an **atomic update**: one change (old to new in one frame), never shown as a read then a write.

The builder turns the frame's access events into per-cell columns (`map_by`: the thread or '', `map_how`: read/write);
the binding is then
`equalText(arrayAt(map_by, idx), '') ? base : threadColor(arrayAt(map_by, idx), equalText(arrayAt(map_how, idx), 'read') ? 0.5 : 1)`.
Compare strings with `equalText`: math.js's `==` reads both sides as numbers.

### Keep these apart

| Concept | Where it comes from | Shown as |
|---|---|---|
| The executing thread | the row's `thread` | gold tree node, owner pill, lit code line |
| A lock's owner (holders) | `sync[id].owner` / `holders` | ● acquired; `acquired` edges |
| Its waiters | `sync[id].waiters`, threads' `on` | ○ waiting; `waits for` edges |
| What it protects | `sync[id].protects` | which objects show the indicators |
| The accessing thread | `read` / `write` / `update` events | access marks |

A context switch is not an ownership change; protection is a protocol, not an intrinsic lock on the data; accessing
data is not owning it. Shared data has one state for all threads: no per-thread copies of it in the scene.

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
- `s.protect('lock', 'counter', 'map')` records what a lock guards (`protects`). A step's `reads` / `writes` (names)
  record access events; an `atomic` step records an `update` on its object.
- `ragColumns(rows, {x, top, gap})` adds the Resource Allocation Graph columns (above) to recorded rows.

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
7. Do not add 3D objects for threads themselves: the Code panel and the playback bar show them. Show the **shared
   data** as ordinary objects (labels, arrays, maps, lists, graphs) bound with `dataTable`, and say what guards it with
   `protect`: the app adds the threading indicators. Name a label after the variable it shows (`id: 'counter'`), or
   have it read the variable's column, so the lock that protects the variable guards the label.
8. Set `threading: true` on the objects whose locks are the point of the step; leave the rest off.
9. Add a Resource Allocation Graph only where the waits are what the learner must see; mark accesses only where the
   order of reads and writes is the lesson (a race, an atomic update, a protected structure).
10. Use `threadColor` for any colour that means a thread. Never hard-code one.
