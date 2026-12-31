# Structured pseudocode

AlgeBench shows system-design mechanisms as **structured English pseudocode**: the notation of an algorithms
textbook (CLRS), loosened for systems. It is treated like source code for learning (a Code panel file, traced line
by line, typed along, compared) but it is never run. What runs is a Python simulation at build time; its recorded
trace names pseudocode lines (see [Traced pseudocode](#traced-pseudocode)).

This is a convention, not a language. There is no grammar, no compiler and no reserved vocabulary. A line is right
when a reader who does not know Python understands exactly what the system does.

## Principles

- **Plain English first.** A statement is a sentence about what the system does: `Find the user's rate limit policy`.
- **Familiar control flow.** Blocks are indented under a line that ends in a colon, as in Python and CLRS.
- **One observable thing per line.** A line reads state, changes state, decides, or sends something. Bookkeeping the
  reader would not see from outside the system is left out.
- **Consistent, not strict.** Lessons use the same words for the same things; a learner may use their own.
- **Typeable.** Nothing needs a special key. Mathematical notation is welcome where it is clearer, and each symbol
  has a plain form.

## Structure

| To say | Write | Also fine |
|---|---|---|
| A named function | `Function Allow-Request(user, now):` | `Procedure …:`, `ALLOW-REQUEST(user, now)` |
| A decision | `If the count has reached the limit:` | `If count ≥ limit:` |
| The other case | `Otherwise:` | `Else:`, `Else if …:` |
| A loop over things | `For each incoming request:` | `For every …:`, `For all …:` |
| A loop on a condition | `While the queue is not empty:` | `Repeat:` … `Until …` |
| The result | `Return allowed` | `Return` alone, to stop |
| A name for a value | `window ← the minute that now falls in` | `window := …`, `Set window to …` |
| A comment | `// 0 when the key is new` | `# …` |

`Function` is the default word for a named piece of logic, whether or not it returns a value. `Procedure` (the CLRS
word) and `Algorithm` mean the same and are coloured the same.

Control-flow words open a statement and its line ends with a colon (or holds `then` for a one-line `If … then …`).
The same words inside a sentence are just English: `Count the requests for each user`.

## Operations

`READ`, `WRITE`, `SEND`, `RETRY`, `LOCK`, `ATOMIC INCREMENT` and the like are **not keywords**. They are the names of
what a system does, written in capitals at the start of a statement when the lesson wants the operation itself to
stand out (because its cost, its atomicity or its failure is the point):

```pseudocode
READ the counter for key          // one round trip to the store
ATOMIC INCREMENT the counter      // read and add in one step: no other server can come between
```

Any operation can be named this way, and none has to be. `Read the current request count` says the same thing.

When the operation belongs to a particular system, say so with a [technology annotation](#technology-annotations)
instead: `[REDIS] INCR the counter` names the system and its command, and both explain themselves on hover.

Within one lesson, pick one style and keep it. The default is plain sentence case throughout (`Read the counter`,
`Increment the counter`), as in the Rate Limiter lesson; capitals are for a lesson where the operation itself is the
subject, such as an atomic increment against a read followed by a write.

## Technology annotations

A line can say which system carries it out by naming it in brackets, and then use that system's own commands:

```pseudocode
count ← [REDIS] ZCARD userRateLimitKey
[SQL] SELECT balance FROM accounts WHERE id = account FOR UPDATE   // locks the row
[KAFKA] PRODUCE the order event to `orders`, keyed by user
Reply with [HTTP] 429 and a Retry-After header
[FLINK] keyBy user, then window by 10 seconds
[SPARK] groupBy user and agg the counts
```

- **The tag** is bracketed capitals. `[REDIS]`, `[SQL]`, `[KAFKA]`, `[HTTP]`, `[FLINK]` and `[SPARK]` are known; any other
  (`[S3]`, `[GRPC]`) works the same way and simply has no built-in explanation. `[0]`, `[i]` and `[note]` are not tags.
- **It can stand anywhere** a statement names the system: at the start of a line, after an assignment, or in the
  middle of a sentence. What follows it on the line, up to the next tag or a comment, is that system's.
- **Commands are optional.** `[REDIS] Increment the counter for key` is as good as `[REDIS] INCR the counter for key`.
  Use the real command when knowing it is part of the lesson (its atomicity, its cost, its name in an interview), and
  plain words when it is not. A line with a tag still reads as a sentence.
- **A real command is written as the system takes it, with a comment that says what it does.** When a line names a
  command, give its real arguments in their real order, and put the plain-words meaning in a comment on the line above:

  ```pseudocode
  cutoff ← now - 10
  // Remove every member scored from -inf up to the cutoff: the times that are too old.
  [REDIS] ZREMRANGEBYSCORE key -inf cutoff
  ```

  Half-real lines (`ZREMRANGEBYSCORE key up to now - 10`) look like syntax and are not. A value the command needs is
  given a name first (`cutoff`), so the command line holds only what the system would be sent. A comment-only line is
  not a step: no trace frame lands on it.
- **Names still work.** `count ← [REDIS] ZCARD key` gives `count` a value like any assignment, and a name used inside a
  command (`WHERE id = account`) is still a reference. A comparison inside a command names nothing new.

**Colours.** The tag is coloured as a `decorator`, apart from everything else; capitals after it are the system's
commands (`builtin`); single-quoted strings are strings there, as in SQL.

**Hover.** These are ordinary code annotations: there is no second mechanism. For a pseudocode file the Code panel adds,
to the file's own `annotations`, one column-range entry over each tag (what the technology is and what matters about
it in a design) and one over each of its commands on the line (what the command does), from a shared catalogue:
[`src/pseudocode-tech.ts`](../src/pseudocode-tech.ts). Every pseudocode file in every lesson gets them with no
authoring. Known commands include Redis commands (`INCR`, `EXPIRE`, `ZADD`, `ZCARD`, `EVAL`, …), SQL clauses (`SELECT`,
`FOR UPDATE`, `ON CONFLICT`, …), Kafka operations (`PRODUCE`, `CONSUME`, `COMMIT OFFSET`, …), HTTP methods, status codes
and headers (`POST`, `429`, `Retry-After`, …), and Flink and Spark operators as they are written (`keyBy`, `window`,
`groupBy`, `agg`, …). A command in capitals that the catalogue does not know still says whose command it is.

**Functions.** Pointing at a function's name, where it is defined or called, shows its signature, what it does, each
argument and what it returns, in Python as in pseudocode: a named annotation with `args` and `returns` (`functionNote` in
`src/code-annotations.ts`). An argument the note doesn't mention shows the note under its own name, and pseudocode takes what it lacks from
the same function of the code it is paired with. The signature shows even when nothing is written.

**A lesson's own words.** To say why a command matters *here*, give the file a named annotation, exactly as for a
variable: `[REDIS]` for the tag, `REDIS INCR` (or just `INCR`) for a command, file-wide or scoped to lines with
`line`/`endLine`. It replaces the catalogue's text.

```json
{"name": "REDIS INCR", "text": "`INCR` (Redis): adds one and returns the new value as a single step. Two servers that send it at the same moment are given two different numbers."}
```

To add a technology or a command for every lesson, add it to `TECHNOLOGIES` in `src/pseudocode-tech.ts`; nothing else
changes.

## Notation

| Symbol | Plain form | Meaning |
|---|---|---|
| `←` | `:=`, `Set x to …` | give a name to a value |
| `≥` `≤` `≠` | `>=` `<=` `!=`, or words | comparisons |
| `"429 Too Many Requests"` | | a literal message or value |

Learners are never asked to type `←` or `≥`.

## Canonical examples

These document the convention; they are not lessons.

**Rate limiting**

```pseudocode
For each incoming request:
    Find the user's rate limit policy
    Read the current request count

    If the count has reached the limit:
        Reject the request
    Otherwise:
        Increment the counter
        Allow the request
```

**Caching** (read-through)

```pseudocode
Function Get-Profile(user):
    READ the profile from the cache
    If it is there:                     // a hit
        Return it
    READ the profile from the database  // a miss: the slow path
    WRITE it to the cache, to expire in 5 minutes
    Return it
```

**Concurrency** (a lock around read-modify-write)

```pseudocode
Function Withdraw(account, amount):
    LOCK the account row
    If the balance is less than amount:
        UNLOCK the row
        Return "insufficient funds"
    Set the balance to balance - amount
    UNLOCK the row
    Return "ok"
```

**Retry** (bounded, with backoff)

```pseudocode
Function Send-With-Retry(message):
    wait ← 1 second
    For each attempt, up to 5:
        SEND the message
        If it was acknowledged:
            Return delivered
        Wait for `wait`, plus a little random time
        wait ← 2 × wait
    Move the message to the dead-letter queue
    Return failed
```

## Highlighting

The Code panel colours pseudocode through the same endpoint as Python and SQL (`POST /api/code/highlight`, language
`pseudocode`), with a small Pygments `RegexLexer`: [`backend/pseudocode_lexer.py`](../backend/pseudocode_lexer.py).
It uses the existing token kinds, so every theme already has its colours.

| Coloured as | What |
|---|---|
| keyword | control flow where a statement starts (`If …:`, `For each …:`, `Otherwise:`, `Return`), a heading's first word (`Function`, `Procedure`, `Algorithm`), and capitals anywhere a statement starts (`IF`, `RETURN`); `AND` `OR` `NOT` `THEN` in capitals |
| function | the procedure's name in a heading |
| builtin | an operation in capitals at the start of a statement (`READ`, `ATOMIC INCREMENT`) |
| comment | `// …`, `# …` |
| decorator | a technology annotation: `[REDIS]`, `[SQL]`, any bracketed capitals |
| builtin (after a tag) | that system's commands in capitals: `ZCARD`, `SELECT`, `FOR UPDATE` |
| string | `"…"` and `` `…` `` |
| number | `5`, `99.9%` |
| operator | `←` `:=` `≥` `≤` `≠` `==` `!=` `<=` `>=`, and a lone `= < > + - * /` between spaces |
| constant | `TRUE` `FALSE` `NIL` `NULL` `NONE` |

Everything else is plain text. In particular: control-flow words inside a sentence, acronyms inside a sentence
(`API`, `TTL`), apostrophes (`the user's limit`), hyphenated words and URLs. The lexer imposes no grammar and never
fails: text it does not recognize is text.

## Traced pseudocode

A lesson builder produces four things together:

1. the pseudocode (a `codeFiles` entry with `"language": "pseudocode"`);
2. a Python simulation of the same mechanism;
3. the trace the simulation records when the builder runs it;
4. on every trace frame, the pseudocode line it shows (`line`).

The scene's `codeRef` is the ordinary one (`{"file": …, "lineExpr": "dataTable('trace', frame, 'line')"}`), so the
Code panel follows the trace exactly as it follows Python: the executing line is lit, each line links back to its
frames, and Type along, walkthroughs, Compare and derivations see a code file like any other. No new reference
mechanism, IDs or intermediate form.

Rules for the mapping:

- **By line.** A frame names one pseudocode line, found by its text when the builder runs (`line_of(source, text)`),
  never by a hard-coded number.
- **Not one to one.** The simulation and the pseudocode need not share structure. One pseudocode line may get many
  frames (every pass of a loop, every request), and one Python statement may be several pseudocode lines or none.
- **Faithful.** Every frame's state is what the simulation really held when the behaviour that line describes
  happened. A line the run never reaches is either shown by another run or does not belong in the pseudocode.
- **Context travels in the frame.** Which request, which actor, which pass: columns of the trace table, shown by the
  scene's own elements.

The first lesson built this way is the Rate Limiter ([scripts/lesson_builders/rate-limiter](../scripts/lesson_builders/rate-limiter/)):
eight mechanisms, one per scene, each with its own pseudocode and simulation.

The builder's tests check that every frame names a real line, that every executable line is reached, and that
repeated passes land on the same lines in the same order.

## Names and values

The Code panel shows a value beside a name, and on hover, only for names it can find. With no grammar, a name is a
word the text itself treats as one ([`backend/code_intel/pseudocode_symbols.py`](../backend/code_intel/pseudocode_symbols.py)):

- a parameter in a heading: `Function Allow-Request(user, now):`;
- the target of an assignment: `window ← …`, `window := …`, `Set window to …`, `… into count`;
- a bare word compared with an operator: `count ≥ limit`;
- a bare word in the arithmetic of an assignment, or bounding it: `wait ← level / rate`, `…, but at most capacity`.

Names are written bare, with no marking: `cutoff ← now - 10`, `[REDIS] ZADD logKey now now`. Backticks are not part
of any system's syntax and the convention does not use them; a sentence that needs to point at a name is worded so
the name stands where the rules above find it (`window ← the 10-second window that now falls in`: `now` is a
parameter, so every later mention of it is a reference). Text that does carry a backticked word still has it read as a
name. What a function
returns is not a name: in `Return allowed` the word is an outcome, as `True` is. The function's own name is found
from its heading, and its description shows on hover like any other.

A lesson gives each name a value row in the scene (`name = value`, or `name: —` while unset) with a `codeRef` whose
`lineExpr` is the line that last set it; the panel shows the value beside that line.

## Type along

A learner reproduces the reference pseudocode in their own words. Wording is free: `Go through all requests and see
whether each user is over the limit` is the same as

```pseudocode
For each incoming request:
    Check whether the user exceeded the limit
```

For a pseudocode file the coach judges meaning (the same steps, in an order that gives the same behaviour, with the
same decisions) and Type along shows no per-line text match. The learner's text is never run and no trace is made
from it.

### Allow alternatives

On code that belongs to a lesson's alternatives group (`codeFiles[].alternatives`), and on its pseudocode, Type along offers
**Allow alternatives**. Off (the default), the learner is judged against this block's own solution, as always. On, they may
write any solution of the group, and never say which.

- **The group is the lesson's own.** `pseudocodeAlternatives` (`src/code-alternatives.ts`) goes from the pseudocode to its
  code and to the group, from whichever member it is. It reads the panel's files, so authored and generated
  pseudocode are found the same way. No algorithm is ever added to the group.
- **On code** (`codeAlternatives`) it is offered when what is typed is one whole solution: the member's function with at
  most the helpers it uses. A single method, or an entire file with other functions too, has no other solution that could
  stand in for all of it. Each alternative is sent with its own helpers (a `Node` class). While it is on, the code is
  reviewed whole, and no text match against this block is sent to the coach.
- **The score** (the ring) is a text match, line by line, so it needs to know which solution to match. Until the coach or
  Compare names one (`reference`) it shows "–". From then on the code is scored against that solution
  (`rescorePractice`), and the title bar names it: ✓, its function, its file and its approach. Another answer later scores
  it afresh; the coach says so as it happens ("You changed approach, from … to …"), at the start of its review or of Compare; "could be several" keeps the last one. It is kept with the attempt (`solution`), and goes when the editor is
  emptied, on Reset, and when the option is switched. Lines Compare showed of that solution count as seen. The coach's
  own % is separate: it judges the logic, by the same solution.
- **Missing pseudocode** is written by the `pseudocode_generation` expert, as *Generate Pseudocode* does, for all the members
  without one in a single request (`programs`). It is asked for once, the first time it is needed, and kept (below).
- **Nothing waits for it, and nothing is refused for want of it.** While a member's pseudocode is being written, or when it
  couldn't be, the experts get its program in its place (`form: "program"`), and accept pseudocode that does the same. A line
  under Type along's tools says what is being written, or what failed and why, with *Try again*. Only the side-by-side views
  (Compare, ⇋ Alternatives) wait, since they show it. When theirs is recognised as a solution with no pseudocode yet, the
  ring stays "–" until there is one: it is never scored against another solution meanwhile, after a reload either.
- **Judging.** The review (`code_practice`) and Compare (`code_compare`) get the others as `alternatives` and answer with
  `reference`: the solution they judged by, or empty while the text could still become several. Compare shows that one
  beside the learner's. The rules are shared in `backend/experts/alternatives.py`: one solution at a time, never parts of two.
  They are told which one was recognised before (`solution`), and keep to it while the text still fits it.
- **Helping.** Help me, pairing, the bug hunt (`code_assist`) and the quiz (`code_quiz`) get the same two. Once theirs is recognised that solution
  takes the place of `expected` (`follow`), so hints, code and questions are about it; until then they must not choose for
  the learner. Finish this line works on it too, and lines the assistant types in it score as AI-typed (`solutionMarks`).
- Without `alternatives` (the option off) every expert is asked exactly what it was before.

Pseudocode that holds two of the solutions (a file with both, typed whole) doesn't offer the option: no single other one could
stand in for all of it.

**⇋ Alternatives**, the side-by-side view, opens on pseudocode too, on the same group: each member's pseudocode, what is
missing written first.

Allow alternatives is off while a derivation is being worked through, which has one target.

### Generated pseudocode: kept, and written again

Generated pseudocode belongs to the lesson: it is saved as soon as it is written, by lesson and code file, and is there on
every later visit (`src/generated-pseudocode.ts`, `src/pseudocode-store.ts`). It lives in the browser (IndexedDB), not in the
lesson's JSON, so it is per browser, and is not in a lesson file shared with someone else. It is only used for the source it
was written for: when the code changes, it is asked for again. If the browser won't store it, the file's title says so.

**↻ Regenerate**, on any generated pseudocode in the Code panel, writes it again, with a request of the learner's own if they like
("shorter", "plainer names"). The expert gets the program, the current pseudocode and the request, and is told that
the request may change how it reads, never the algorithm; the program's sections are checked as always. The old one stays in
use until a new one has passed, and when none does, it is kept and the reason shown. What was typed against the old text goes on
against the new one, with what was seen or AI-typed carried over line by line (`carryMarks`). **×** removes it, from the store too.

## Proof texts

A **proof text** is a proof told the same way: plain lines, no LaTeX, simple symbols (`≤`, `∑`, `√`), to read in the Code panel
and to type along. It belongs to one proof, not to code: a step with several proofs has a text for each, and lessons without code
have them too. `src/proof-text.ts` holds what is particular to it; the rest is pseudocode's.

```
Claim: keeping the interval that ends first keeps as many as possible
Where:
    f is the interval that ends first of all
    f1 is the time at which f ends
    o1 is the time at which the first interval of a best answer ends
Proof by exchange:
    Let f be the interval that ends first of all, with end time f1
    f1 ≤ o1 because f ends first among all intervals
    …
    So the rule keeps as many intervals as any best answer ∎
```

- **`Where:`** lists every variable and what it stands for. It is there to read: typing along, it is not asked for.
- **In a lesson** it is a `codeFiles` entry with `proof` (the proof's id), `language: "proof"` and a `….proof` path. Its `sections` have the
  ids of the proof's steps, and `proof-goal` for the goal; `annotations` work as in any code file. The Code panel uses it as it is.
- **Without one**, *Proof text* on the proof's goal (or the small button on a step) offers *Generate Proof Text*: the `pseudocode_generation`
  expert gets the proof object itself as the source (`language: "proof"`), one section for the goal and one for each step, and its answer is checked, retried, kept,
  regenerated and removed exactly as generated pseudocode is.
- **Linked both ways.** Pointing at a line shows what the proof says there, in its own notation, and *Go to step n of the proof*; *↗* in
  the title bar does the same for the line picked. A step pressed in the Proof panel selects its lines (its button opens the text there), and the lines of
  the step the panel is at stay lit. This needs only the section ids, so it holds for an authored text as well.
- **From the Code panel**, *Proof* beside *Pseudocode* switches to it and back: the proof the Proof panel is at, else the nearest one here.
- **✦ on the proof** is answered on its text: the panel opens it at the step, walk-throughs point at its lines, and the tutor is told it is the
  proof and not the lesson's code. With the presenter on, a missing text is written first.
- **Typing it along** is judged by the argument (`PROOF_NOTE`): any wording and any valid reason will do; a step left unjustified won't.
