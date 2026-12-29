# Game Film

Game Film records a learner's **Type along** session and goes over it with them, the way a coach goes over a match
with a player. It is off until the learner turns it on (🎬 Film in Type along's toolbar, then *Turn on recording*).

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

The film closes when the code is complete, on Reset, or when recording is turned off. One left unfinished goes on after
a reload if the code is still as it left it. While recording, the toolbar button has a red dot and the status bar a
badge, whose × turns recording off. Turned off, the film ends there and
is shown at once, ready to play or review; turned on again, the next edit starts a new one. The film panel takes the
coach's place only while it is open with a film in it; turning recording on closes it. What is said to the Live Voice is not recorded.

## Where it is kept

In the browser's IndexedDB (`src/practice-film-store.ts`), the latest five of each block. Each can be deleted in the
panel. The server stores nothing. For a review, the film is told in words (`toldMoments`, `timeline`): numbered moments
saying what was typed, what was erased and how long the pauses were. That text, a few numbers and the code go to the
expert.

## The review

`POST /api/expert/code_film`, `mode: "review"`, runs by itself when a recorded session completes the code (not in solo
mode, where the coach takes no part), and on *Review with the coach* at any time. It returns:

- the evaluation: a headline, a summary, strengths, struggles (what happened, what it suggests, a tip) and what to do next;
- `comments`, each just after a numbered moment: `praise`, `mistake`, `thinking`, `tip` or `question`.

The client places each moment number at its time in the film and keeps the review with it.

`mode: "reply"` answers what the learner said to a `question`.

## The Live Voice

The Live Voice knows of the film (`src/live-voice/film.ts`). `get_status` says that recording is on, that a film plays
and that the editor then shows the past, not the learner's code of now. With `type_along` it reads the whole review
(`film_status`) to talk it over, and plays, pauses, stops, moves in and has the coach review the film (`film_play`, `film_pause`,
`film_stop`, `film_goto`, `film_review`). It can't turn recording on: that is the learner's choice.

## Playing it

The film plays in the editor (`src/practice-film-view.ts`), read-only, at its real timing: 1×, 2×, 4× or ½×, and with
*Skip pauses* long pauses play short. It can be paused, stopped, started over and moved to any moment. The chat of the
time goes by in the panel. At each comment (a dot over the bar; click it to go there) the film stops, the code it means is lit and the coach speaks; at a question
it waits for an answer, or *Go on*.

While it plays the learner's own code is put aside. *Take back*, Esc, Stop or the film's end bring it back as it was.
A film never changes the attempt, its score or its marks, and isn't itself recorded.
