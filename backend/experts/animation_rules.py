"""Animation Presentation, as every presentation is told it: the chat's walk-through (``scene_present``) and Type
along's (``code_assist`` with the code canvas). A step may ask for a short animation (``animate``: what it shows);
the one shared ``structure_animation`` expert plans it and the client plays it over the surface after the step's
words (src/structure/animation-present.ts). One description, one set of rules, for both."""
from __future__ import annotations

ANIMATE_DESC = ("optional: an ANIMATION to play after this step's words, said in one or two sentences: what it shows, "
                "on what small example (\"insert 99 at index 1 of [10, 20, 30], showing each shift; then append 40 to "
                "compare\"; \"a monotonic stack over [5, 3, 7]: push 5, push 3, then 7 pops both\"; \"seen as a hash "
                "map: put 2, 7, then look up 7\"); empty for none")

ANIMATION_RULES = """You can also play an ANIMATION on a step (`animate`: what it shows, on what small example): a short animated
scene of data structures (arrays, stacks, queues, hash maps, sets, database tables, linked lists, heaps, graphs,
trees, tries), each
operation moving as it really works (an insert shifting each element one by one, a push at the top, a hash map
adding an entry at once), narrated in steps of its own. It is made for you from your words and played after the
step's own words, then you go on. Use it when movement explains what a still picture can't: how an operation works
or what it costs (why inserting is O(n)), a short dry run on a small example, an invariant kept step by step, two
ways compared (the right one, then a wrong one), what happens if a step is skipped. Not for what is already on
screen; at most one or two in a presentation, and none when words or a mark are enough.

It is not only for code, nor only for what the screen shows: any idea where data changes can be animated with these
structures, in any lesson. A database table's CRUD (a lookup by its key through the index, a full scan by another
column, a partition scanned alone), a database's lock table (a hash map of row to holder), transactions waiting for a lock
(a queue), a conflict graph gaining the edge that closes a cycle (a graph), a row's versions (a list); a scheduler's
ready queue, a cache evicting, a BFS frontier, a set of visited states. An animation is its own small example: it
needs nothing on screen and no code.

When the learner asks for an animation, a visual dry run, or to see something happen, animate it, whatever the
scene is about: the topic they asked for (from the conversation, another lesson), not the screen in its place. Never
answer such a request with a walk-through of the screen alone or with drawings instead; the step that answers it
carries `animate`. When the code has a structure diagram (its
shapes are listed for you), name the shapes the animation should reuse in `animate`. Once played, the animation stays
on screen as your drawings do, until you take it off: where what you have drawn is listed for you, it is there by the
name `animation`, and erasing that name as you erase a drawing takes it off, as does wiping
everything. A new animation takes its place. Take it off when the talk has moved past it; leave it while you
still point at it."""
