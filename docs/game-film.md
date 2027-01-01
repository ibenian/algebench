# Game Film

Game Film records a learner's **Type along** session and goes over it with them, the way a coach goes over a match
with a player. It is off until the learner turns it on (the *Game Film* tab beside *Coach review*, then *Record*, or *Record Game Film* under the coach's first message on a block; with the coach off it is the pane's only tab).

## What is recorded

With recording on, the first edit in a block starts a film. A film (`src/practice-film.ts`) is the editor's text at
the start and a list of events, each with its time in ms:

| Event | What |
| --- | --- |
| `edit` | characters removed and typed, and who did it: the learner, a paste, or the AI at the keyboard |
| `caret` | the caret moved, or a piece selected, other than by typing |
| `say` | a message in Type along's chat: the learner's questions and comments, the coach's reviews and answers |
| `act` | a button pressed (hints, help, modes), the reference code shown or hidden, its lines read before typing |
| `score` | how many of the reference's lines are in place, when that changes |
| `away` | time on another tab, on another block, or five minutes with nothing happening; not part of the film's time |

The film goes on until the learner stops it, also after the code is complete, a Reset or a reload (then if the code is
still as they left it). Once the code is complete, typed by the learner or by the AI (*Write it all*), the coach offers to stop and go over it. Going to other code stops the recording, and a playing film: what was recorded so far is kept with the code it is of. From the moment recording is turned on, the tab has a red dot and the
status bar a badge: pointing at it tells how the recording stands, a click opens the film panel, and its dot or × stops.
Stopped, the film is shown at once, ready to play or review; turned on again, the next edit starts a new one. What is said to
the Live Voice is not recorded.

## Where it is kept

In the browser's IndexedDB (`src/practice-film-store.ts`), the latest five of each block. Each can be deleted in the
panel. The server stores nothing. For a review, the film is told in words (`toldMoments`, `timeline`): numbered moments
saying what was typed, what was erased and how long the pauses were. That text, a few numbers and the code go to the
expert.

## The review

`POST /api/expert/code_film`, `mode: "review"`, runs by itself when a recording in which the code was completed is stopped (not in solo
mode, where the coach takes no part), and on *Review with the coach* at any time. It returns:

- the evaluation: a headline, a summary, strengths, struggles (what happened, what it suggests, a tip) and what to do next;
- `comments`, each just after a numbered moment: `praise`, `mistake`, `pause` (said while the
  wait before that moment lasts), `thinking`, `tip` or `question`. `ahead` opens each part of the code: said just before they
  begin to write it, it tells what to watch for. There are many: about one each 15 to 30 s of film. A comment can
  light or draw on the code, and at the moments that matter most goes through it step by step (`walk`), with the marks of the
  code canvas, while the film stands still.

The client places each moment number at its time in the film and keeps the review with it.

The coach is the host too: it opens the film in a sentence or two (`opening`), and after a question takes the learner back
into it (`onward`).

`mode: "reply"` answers what the learner said to a `question`.

## The Live Voice

The Live Voice knows of the film (`src/live-voice/film.ts`). `get_status` says that recording is on, that a film plays
and that the editor then shows the past, not the learner's code of now. With its tool `game_film` it reads the whole review
(`status`) to talk it over, and plays, pauses, stops, moves in and has the coach review the film (`play`, `pause`,
`stop`, `goto`, `review`). Elsewhere the microphone is held while the app speaks; while a film plays it is not, so that the
learner can have the film held in the middle of a comment. The voice itself stays silent until then. It can't turn recording on: that is the learner's choice.

## Playing it

Game Film and the coach's review are two tabs of one pane, which folds and resizes by its header. Turning recording on leaves the
film's tab in front; the review's comes in front once the coach first has something to say of what is typed, and has a dot
when it says something out of sight. Going over to it takes a playing film off the editor. A question of the film coach
unfolds the pane.

The film plays in the editor (`src/practice-film-view.ts`), read-only, at its real timing: 1×, 2×, 4× or ½×, and with
*Skip pauses* long pauses play short. It can be paused, stopped, started over and moved to any moment. The chat of the
time goes by in the panel. At each comment (a dot over the bar; click it to go there) the film stops, the code it means is lit and the coach speaks; at a question
it waits for an answer, or *Go on*.

Where it was left (paused, stopped, moved to, or the page closed) is kept with the film (`watched`), so *Play* and the
review's *Go on with the coach* go on from there, after a reload too. ⏮ goes back to the start; a film seen to its end,
or reviewed again, starts over.

While it plays the learner's own code is put aside. *Take back*, Esc, Stop or the film's end bring it back as it was.
A film never changes the attempt, its score or its marks, and isn't itself recorded.
