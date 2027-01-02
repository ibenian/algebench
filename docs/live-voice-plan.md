# Live Voice Plan

Status: **phases 0 to 2 work** (`--live-voice`: the button in the status bar, and `/live-lab`); the rest is planned. Written 2026-12-22, based on `feat/code-glossary` (the invite system and the
session strip live there, not on `main`).

A fluent voice assistant for AlgeBench: the learner talks while looking at the scene, interrupts freely, and the
assistant drives the app as it speaks. It is an optional layer over the existing chat, not a replacement: anything
worth keeping ends up in the chat panel.

## Decisions

| Topic | Decision |
| --- | --- |
| Model | Gemini Live Duplex 1 (`gemini-live-duplex-1`), full duplex |
| Connection | Browser to Google directly over WebRTC, for latency. The backend only opens the session and mints a token |
| API key | The existing `GEMINI_API_KEY`, used only by the backend. The browser never sees it |
| Activation | Off by default. A server flag, `--live-voice`, turns it on; meant for local use |
| Where it appears | Its own button in the bottom session strip, not a role in the Invite popup |
| Chat | The assistant posts to the normal chat (visible prompt plus optional hidden prompt) and reads the latest replies |
| Transcript | Kept per lesson in this browser only (`localStorage`): the last turns word for word, older ones as a summary. The learner can read and delete it |
| Chat speech (TTS) | Keeps working. The live assistant pauses while it plays, then carries on |
| `build_scene` | Left out |
| Language | The app's language setting goes into the session instruction. No fallback model for now |
| Existing code | Disturbed as little as possible; without the flag nothing changes |

## Architecture

```mermaid
flowchart LR
    U[Learner] <-->|voice| B[Browser live client]
    B <-->|WebRTC audio and events| G[Gemini Live Duplex 1]
    B -->|start session| S[AlgeBench backend]
    S -->|create session, mint token| G
    B -->|send_to_chat| C[Existing chat panel]
    C <-->|existing chat API| S
    B -->|navigate, sliders, camera| V[Scene]
```

1. The learner presses the live button. The browser calls a new backend endpoint with the current context.
2. The backend creates the interaction (model, instruction, tools, voice, `store: false`), mints a token for it, and
   returns only the interaction id and the token.
3. The browser opens the WebRTC connection. Audio goes both ways; tool calls and results use the `events` channel.
4. The backend is out of the audio path. It is used again only for chat messages and server-side tools.

### No SDK upgrade needed

Google documents plain HTTP for every step, so neither side needs the 3.11 SDK (we lock Python `google-genai` 2.25.0,
and the `uv.toml` cooldown holds 3.11.0 back until about 2027-01-10):

- Create: `POST /v1beta/interactions`
- Token: `POST /v1beta/interactions/{id}/auth_tokens` (default life 30 minutes; reusable for reconnects)
- Connect: `POST /v1beta/interactions/{id}:webrtc?auth_token=...` with `{"offer_sdp": ...}`, answered by `answer_sdp`

Phase 0 proved this in Chrome, with no SDK on either side.

### Where the code lives

The live client and the token module are written as self-contained modules that know nothing about AlgeBench: the app
passes in its instruction, tool declarations and tool handlers. We prove them here first, then move them to
`gemini-live-tools` (a Python module plus one static JS file, served the way `tts-audio-player.js` is) so our other
apps can use them.

## Tools

One source of truth: declarations come from `backend/agent_tools.py`, filtered by an allowlist for live mode. The
browser handlers now sit inside the reply loop in `src/chat.ts`; they move to a shared module that both the chat and
the live client call, with no change in behaviour.

**First version (6)**

| Tool | What it does |
| --- | --- |
| `navigate_to` | Go to a scene and step |
| `set_sliders` | Move sliders |
| `set_3d_camera` | Move the viewport's camera (never a plain "camera": the model takes that for the learner's own, and says it cannot see) |
| `presentation` (new) | The live voice's own presentation, a step at a time (below) |
| `type_along` (new) | Steps in the learner's Type Along editor, one at a time (below) |
| `game_film` (new) | The recording of the learner's typing: its review, and playing it ([game-film.md](game-film.md)) |
| `send_to_chat` (new) | Post to the chat: a visible prompt and an optional hidden one |
| `get_status` (new) | Read one focused part of the app's state |

**Next, called directly:** `navigate_proof`, `open_lesson`, `show_concept`, `set_info_overlay`, `clear_info_overlays`,
`set_language`, `control_coach`, and the server-side `eval_math`, `mem_get`, `mem_set` (these need a small endpoint).

**Only through the chat:** `present_walkthrough`, `derive_proof_animation`, `draw_diagram`, `notebook`,
`set_learning_mode`, `record_quiz_answer`, `set_preset_prompts`. They are slow, or depend on the chat's own rules.

`send_to_chat` returns when the chat has answered and drawn what was asked, or with the error shown in the chat, after at
most 60 seconds. Google advises tools under about 15 to 20 seconds, but a result is the only way to tell the model
anything: returned at once, it never learned that the chat had failed and kept waiting.

## How the model knows what is going on

Duplex accepts no text and no instruction changes during a session, so the usual "send the context every turn" does
not work. Instead:

- **At the start:** the instruction carries the role, language, rules and a compact lesson outline (scenes, steps, what
  they mean). Google advises focused instructions, so this is not the full chat prompt.
- **In tool results:** `navigate_to` returns the new step's title, meaning and sliders, not just "ok".
- **On demand:** `get_status` takes a section and returns a small, complete answer for it. Never the whole state, which
  can reach a megabyte, and never a diff the model must piece together.

The learner can read all of it, word for word, under "What it knows" in the voice menu.

| `get_status` section | Returns |
| --- | --- |
| `scene` | All that is on screen, as text: scene, step, sliders, document, code and its running line, diagrams, animations, proof, notebook |
| `chat` | Last few messages, shortened, and whether a reply is pending |
| `voices` | Who is speaking and what they are saying, who is muted, whether speech was stopped |

The model calls it when it needs to, not every turn.

## Remembering earlier conversations

A new session is given what was talked about in this lesson before (`src/live-voice/memory.ts`). The browser keeps the
turns, with a short line for each thing the voice did in the app. Once there are more than 20 turns, all but the last 12
go to `/api/live/summary`, where the chat's model folds them into one summary of at most 150 words; so most sessions
cost no request, and what a session is given does not grow. It happens when a session ends, or before the next one if
the page was closed. "Earlier conversation" in the voice menu shows all of it, with a Delete button.

## Knowing when it was opened and closed

The browser keeps when each call began, ended and why (`src/live-voice/calls.ts`). A new call is told, in its
instruction, the time now, how long ago it was closed, and how long the session has lasted: a session is one tab, a
reload included, from its first call. After a return it is told to welcome the learner back without waiting for them,
in a way that fits how long they were away. During a call `get_status` section `time` returns the clock, how long the
call and the session have lasted, and the last calls. Another voice or character reconnects, but is the same call.

## Sharing the floor with the chat's voices

Chat replies and invited participants keep speaking. The live assistant must know about it, not merely be turned down.

- **Hearing it (to be tested):** mix the TTS player's output into the audio sent to the model. The player already offers
  `getMediaStream()`. The model then hears the other voice, what it says and when it stops, without waiting for a tool
  call. The microphone cannot be relied on for this: echo cancellation removes it, and headphones block it.
- **Knowing who:** `get_status(voices)` names the speaker and gives the text. The app already tracks the speaker.
- **Behaviour:** the instruction says to stop when another app voice speaks, then resume briefly ("I paused while the
  Critic was speaking"). The learner stopping or muting a participant shows in `voices`; the text stays readable.
- **Safety net:** the browser lowers the live voice while TTS plays, in case the model talks over it.

Risk: the model may take the mixed-in voice for the learner, as Duplex does not separate speakers. If tests show that,
we rely on lowering the voice plus `get_status`.

## What the learner sees and hears

- **Off:** a "Talk live" button in the session strip, only when the server runs with `--live-voice`.
- **Connecting:** a clear connecting state, then a start tone.
- **On:** an unmistakable live badge: listening, speaking or waiting for the chat, plus elapsed time, a microphone mute
  and an end button.
- **Tones:** new cues in `src/chime.ts`, distinct from the participants' join and leave: live start, live end, and a very
  soft reminder during long silences that the session is still open.
- **Long silence:** after a few reminders the live voice says that the time is up and says goodbye, and then the page ends the
  session. A session takes no text and sleeps by then, and only a voice wakes it: so the page plays it a recorded sentence
  (`static/live-closing.mp3`) in place of the microphone, which the learner does not hear; a soft low note
  every 2.5 seconds (`liveClosing`) tells them that something is going on. If no goodbye comes within about 8
  seconds, or its speaker is off, the session ends with the tone alone.
- **Errors:** microphone refused, connection lost or limit reached are said plainly, and the chat keeps working.

## Cost and safety

Duplex costs $0.09 per connected minute, silence included (about $5.40 an hour), plus the reasoning model's tokens. A
forgotten tab is the main risk, and the budget is shared with the chat.

- **Standby in silence.** Duplex can sleep when it goes quiet and wake when someone speaks, at $0.02 a minute instead of
  $0.09. We ask for it when the session is created (`generation_config.audio_config.standby_config`, 5 to 60 seconds;
  15 proposed; Google accepts the setting) and show it on the badge from its `media.standby` and `media.active` events.
  Not sending audio from the browser would save nothing: the bill is for connected time, not for sound. Paid tier only.
- A browser timer ends the session after about 2 minutes of silence, even if the model forgets to.
- No limit on a session's length: one in use never ends by itself. Chat speech left paused counts as silence.
- Closing the page ends the session. Google does not document how an abrupt close is billed, so we test it.
- Without `--live-voice`, the token endpoint does not exist and the button is not shown.
- The endpoint answers only local requests, checks the origin, and is rate limited.
- The token travels in a URL, so it must never be logged.
- The page's `connect-src 'self'` policy gains Google's API host only when the flag is on.

## Phases

0. **Proof of concept.** Flag, token endpoint and a bare page: talk to the model, one tool call. Confirms the no-SDK
   route, the browser policy, Turkish quality and real latency.
1. **Shared tool handlers.** Move them out of `src/chat.ts`, covered by tests, no behaviour change.
2. **First version.** The 6 tools, session strip button and badge, tones, standby, silence and time limits.
   Before the rest, test standby: how fast it wakes, and whether the learner's first words are lost.
3. **Sharing the floor.** TTS mixed into the input, pausing and resuming, `voices` status.
4. **More tools.** The rest of the direct list.
5. **Shared library.** Move the generic parts to `gemini-live-tools`.

The first version is done when, on a local server: the learner can interrupt mid-sentence; "set a to 2" moves the slider
while the assistant talks; a question sent to the chat is answered there and summarised aloud; silence ends the session;
and a server without the flag behaves exactly as today.

## Phase 0 results

Measured 2026-12-22 on the real model, in headless Chrome, with synthetic speech in place of a microphone:
ten sessions of about 40 seconds, five English and five Turkish. Small numbers, so a first impression, not a benchmark.

| What | Result |
| --- | --- |
| Pressing the button to connected | About 2 s (once 4.6 s) |
| End of the learner's sentence to the model's voice | 1.3 to 1.8 s (once 3.8 s) |
| Learner interrupts to the model going quiet | 1.7 to 2.7 s |
| End of the sentence to the slider moving, normally | 2.4 to 3.4 s |
| Turkish | Understood and answered in Turkish in every session, slider included |

- **Tool calls are sometimes skipped, and the model says it did the thing anyway.** The learner asked for zero, heard "I
  moved it to zero", and no `function_call` had come; it came 22 s later, after "it didn't". Google documents this for
  Duplex: tools may be delayed or skipped, so trust the events, not the voice. There is no setting that forces a call.
  - Eight short requests in a row, one session at a time: Turkish 14 of 16 called, English 5 of 16.
  - Four spaced-out Turkish requests in each of four sessions: 16 of 16.
  - Eight sessions at once did far worse, with the misses at the same moments in all of them, which looks like a shared
    quota. Measure one session at a time.
  - A stricter instruction ("never say it moved without a result") was no better (9 of 16, against 10 of 16), so the
    short one stays.
  - So the app must show what really happened, and nothing that matters may rest on a spoken confirmation.
- **Voices:** 31 work, each tried; Google lists none for Duplex. It accepts any name when the session is created and
  then drops the connection, so our server checks the name first. The voice is fixed for the session.
- **Video recording:** the Record button mixes one track (`src/recording-audio.ts`) from the sources: the app's speech and
  chimes, the model, and the learner's microphone while a session has it open and unmuted, unless they leave it out (in the Record menu, or
  the microphone button beside it while it records). The shared tab's sound is not used: the
  browser cancels echo in it, and the model went missing from real recordings.
- **Microphone:** one that never opens left the page waiting, so the client gives up after 10 s (60 s while the browser
  may be asking) and says what to do.
- **Thinking level `low` did not help**, so the default stays.
- **Google opens its own second `events` channel** and sends on it; ours only carries what we send.
- **Closing the tab** sends the end message, but whether Google stops billing at once is still unknown: its API does not
  report the state of a live session.

## Errors

A call that cannot start, breaks off, or gets an error event from Google plays its own tone (`liveError`), and the popup
opens with the message in a red box at the top, until the next call. An end by the learner or by the silence is none.

## Going in circles

The model can get caught saying that it waits for a result, though no tool runs, in the same sentences over and over, deaf
to the learner. `src/live-voice/stuck.ts` tells it by the repetition alone, in any language, and the page then connects
anew, as for a change of voice. Repeated sentences, and what was said while a tool ran, are left out of what the next
session is given: read there, they start the loop again. After Enter in Type Along one sentence is heard
(`Hush.unasked`), and the rest until the learner speaks or the model uses a tool is not.

## Solo

The Solo button on the voice's chip, there while a call is on, makes the live voice the only one taking part. The presenter and the invited participants count as muted
(their own mute comes back afterwards), and nothing asks them for a word: the chat sends no turn, no walk-through starts,
and Type Along's coach, its modes, Compare, Alternatives and Question are off. What the voice does with its own tools goes on; an
animation is read in the live voice's own voice. The state is `soloOn()` in `src/participants.ts`; it lasts for the call, a
change of voice included. The model reads it in `get_status`, `get_participants` and the header of each picture, one of
which is sent as it is switched. It can end solo itself, with `solo_off`, when the learner asks for that or agrees to it;
turning it on is the button's alone.

## Seeing the scene

The assistant is shown a still picture of the scene as the session starts and each time the view settles after a change,
and `look` takes a new one. Type Along is sent only when Enter hands the code to the coach (or a pairing partner, or a bug
hunt), or in Solo, once per change; Shift+Enter sends nothing. The page draws it itself (`src/live-voice/picture.ts`), so the browser asks for no screen
sharing. Google bills a second with a picture at $0.105 a minute instead of $0.09; each is sent for two or three seconds.
About 8 seconds after the last picture Google tells the model that its video is off, and it kept telling the learner so,
whatever the instruction said. So while the talk goes on the page repeats the last picture every 4 seconds (`repeatDue`),
which adds about 4% to the price of a minute; quiet for 12 seconds, it stops, so that the session can sleep.
`zoom_picture` takes one of a
named thing at its own size and a fifth more (`src/live-voice/things.ts`: a caption, an object, words on screen), or of a
named part (`src/live-voice/zoom.ts`), drawn larger by the page while the learner's screen stays as it is; the 3D canvas
itself is only enlarged. Before this it described colours it had never seen. `get_status` also tells the scene's steps apart, says which one the
learner is on, and gives the trace slider with the state at that moment.

## Checking each change

Right after a slider, step or camera change the page reads back only what was changed and compares it with what was asked
(`src/live-voice/check.ts`). The tool result's `check` says whether it holds and, if not, how things stand; the chip shows
"Not done: ..." too. Tried in a real session: a value past the slider's end, and a slider that kept being put back, were
both reported as not done.

## Characters

The live voice's popup offers the chat's own 64 characters (gemini-live-tools `CHARACTERS`, the same palette), and
"Natural" for none. Each brings its default voice; choosing one reconnects, as a voice does. The character opens and
closes the instruction: in one place only, the long lesson drowned it out. For another character the new session gets only
what the learner said before, since the model copies the manner of its own old lines. Duplex follows a character mostly in
its words; its accent and tone changed little even with nothing else in the instruction, so singers will not sing.

## One voice at a time

While the chat reads aloud or the presenter walks through something, the live voice is silent and its microphone is held
(`src/live-voice/floor.ts`); the chip says "waiting". What the learner says meanwhile is recorded in the page, and its
spoken parts are given to the model once the app is done, so it answers then (`src/live-voice/held-mic.ts`). A message
passed on to someone in the chat keeps the floor until its answer has been read out. `send_to_chat` returns once the walk-through is heard, so the live
voice does not announce it.

The model says it passes on a mere greeting ("Deniz'e selam söyle") but never calls the tool, so the page reads that
request in the learner's transcript and sends it itself, in Turkish and English (`src/live-voice/greeting.ts`).

What was said meanwhile, by the chat, the presenter, a contributor or the notebook, is not played to the model: every
voice that reaches it is the learner's to it. It used to be given the last seconds of it through the microphone, as a cue
to join in with a sentence, and then insisted that the learner had said it. Now it reads the words, with who said them,
with `get_status` section chat (`src/live-voice/unheard.ts`). `send_to_chat` returns when the answer is complete and tells it
to do so at once; that look returns when the reading aloud is over, and then it may add a sentence, or not. An answer to
what the learner typed in the chat themselves gives it no such call: a session takes no text, so it reads that when asked.

## Looking at the code

A picture of the Code panel has only the lines scrolled to, so `look` at it returns the open file too: its text, up to
8000 characters, with line numbers and the running lines. Code the learner hid to write it themselves is not sent.

## Its own presentation

`presentation` is one tool, like a remote control: `start`, `next`, `previous`, `goto`, `stop`. `start` takes a question
and what was talked about, has the `scene_present` expert make the beats the chat's presenter plays, and shows the first.
A step's marks, notes, drawings, sliders and animation begin as the tool is called; its result carries the words, which
the voice tells in its own way (`ownPresentation`, `ownStep` in `src/presenter.ts`). Nothing is spoken by the app and nothing moves by
itself, so there is nothing to synchronise and the learner can interrupt at any point. `code` and `illustration` (off, with, only) say what
it points at, as in the chat's walk-throughs; not given, the tab the learner has open is used beside the view.
Asked to explain something, the voice presents it when Present mode (the
switch beside the chat) is on; when it is off `start` shows nothing and says to explain in words.
The instruction does not mention the switch: told that it may be off, the voice said so while it was on. One made already
can be repeated either way. Each result says where it is (`2/6`), how
many steps are left and what they are called, but not what the others say: with that it told the rest without `next`.
After each step the voice names the next and asks whether to go on, and it says which is the last.
The result that ends it lists the steps again, as the presentation's and not the lesson's: without it the voice mixed them
up when asked about them later.
While it is open it comes first: every other tool's result says that it waits and at
which step, and `start` refuses until it is stopped. Going back wipes the view and
shows the steps before it at once. There is one at a time: another scene or step, Esc, a presentation
from the chat or the end of the call ends it. The last one is kept until another is made or the page is reloaded: the
popup lists its steps (each beat's `title`), a click shows one again, and `start` without a question repeats it. The
model gets no word of a click; it reads which step is showing in its next tool result. The chat's own presentations are as they were: spoken by the app, with the
live voice silent meanwhile.

Who is in the session is a tool of its own, `get_participants`; `send_to_chat` to a name that is not there answers with
who is, so passing on a message needs no look first.

"Ask the chat ..." and "ask <name> ...", in Turkish and English, are sent by the page too (`src/live-voice/ask.ts`): the
model takes some 5 seconds to call the tool. Its own call, when it comes, gets the same answer; nothing is asked twice.

## At the keyboard in Type Along

`type_along` is the same kind of remote control for the learner's editor: `prepare`, `next`, `status`, `stop`. The voice decides
and tells, the `code_assist` expert writes the steps, Type Along shows them.

- `prepare` sends the voice's instruction to `code_assist` with scope `voice` (`backend/experts/modules/code_assist/voice.py`: a
  signature of its own, so the other scopes' prompts are untouched). It returns every step with its number, name, `say`, the lines it changes,
  and what it selects and draws. Nothing is shown yet.
- `next` shows exactly one and answers as it begins, so that the voice talks while the code is typed; `typing_seconds` says for about
  how long. Asked for while one is still being shown, it waits for that one's end. No TTS is started, so nothing silences the voice.
- **Speech and steps together** (`src/live-voice/pace.ts`). Google documents that Duplex fills the time while a tool runs
  ("slow tools can cause repeated filler speech"), and no setting stops it. So the page listens to how loud the model's
  stream is. While steps are prepared (or a presentation, drawing or animation is made) its first sentence is heard and
  the rest is not, nor written down; the learner speaking opens it again. A step's `say` comes only as the step begins, and
  the next one waits until the step is shown, enough of its `say` was said (by the transcript) and the voice has been quiet
  for 0.9 s. Asked for with the step untold, `next` shows nothing and sends the voice back to tell it, once; if the learner
  spoke meanwhile, it goes on.
- `src/live-voice/code-steps.ts` holds only where the sequence is. The typing, selecting, drawing and the counting of AI-typed lines
  are Type Along's own (`typeStep`, `drawOnCode`, `settleTyped` in `src/code-practice.ts`), shared with Help me.
- Between steps the keyboard is the learner's. A step's code is the whole editor after it, so once they have changed the code the
  steps left are dropped: `next` shows nothing and returns their changes, for the voice to prepare anew.
- While steps are open the coach's own reviews and pairing turns are held. Take back, Esc, a toolbar button, another voice, another
  block or the end of the call stop it; what is typed stays.
- Not while a quiz, a bug hunt, a comparison, the alternatives or one of the coach's own talks is on: it says which.
- Drawing needs what it needs elsewhere: focus mode and Present on. Without them a step selects. Animations are left out: they
  speak for themselves.

## Drawing an illustration

`make_illustration` has one drawn as the tutor's `visuals` tool does (`runVisuals`, the `structure_diagram` expert) and puts
it on the Illustration tab. Its result comes when it is on screen, with its content and a picture of the whole drawing, so the voice can talk about it at once,
or start a `presentation` of it with `illustration` only. It is not made while a presentation is open or in Type Along.
Nothing is written in the chat. It is kept as other generated visuals are: pinning it is the learner's.

## Making an animation

`animation` (`make`, `play`) has one made by the `structure_animation` expert, docks it on the Animation tab and plays it as
its ▶ does: it says its own steps, so words and drawing go together. The live voice is silenced and its microphone held from
start to end, as for the chat's walk-throughs. `make` answers when it is ready and `play` when it is over or stopped (⏸, ×).
With one answer at the end the voice did not know that the animation had begun, and went on describing how it was making it,
unheard: silencing it does not stop it. A sentence it is in the middle of is waited for, up to 5 s, and an animation it does
not start within 6 s starts by itself. First the voice told the steps itself, over a silent animation timed by the length of
its words: the two drifted apart.

## The library

`get_status` "scene" says which page each side panel has open and names the pictures there,
with `looking_at` for the one most in view on a scrolled Illustration tab. `get_status` "library"
(`src/live-voice/library.ts`) lists the lesson's illustrations, animations (made here, pinned, or in the open notebook) and code files, those on
screen first; with `item`, a name from the list or a word of a title, it returns that one's content. Code the learner hid
to write it themselves is marked, so the voice gives hints.

## First version results

Seven sessions on 2026-12-22 in the app itself, synthetic Turkish speech, one at a time.

- **Works:** sliders, steps, asking the chat, its answer, a diagram announced when drawn (14 s), a failure reported and
  a retry offered (after 3 s and after 30 s), and a change of voice mid-conversation.
- **Hanging up by voice does not:** `end_session` was never called in five goodbyes, with three wordings, with standby
  on and off. The model just says goodbye. The × and the 2 minutes of silence end the session.
  Measured again on 2026-12-25 with `end_live_session`, ten short sessions, synthetic Turkish speech: with the app's
  instruction, long or cut to a third, with or without the lesson, never called. With two sentences for an instruction, in
  two sessions of three, once only at the second request. The model says "I am closing it, waiting for the result" and no
  `function_call` comes. Unasked, it also says that it cannot see the video any more, though no instruction mentions video.
  So the tool was removed: the assistant says goodbye and points to the ×.
- **Skipped calls remain**, mostly for the first request. While a result is slow the model may also claim it early; it
  corrects itself when the result comes. The chip shows what really ran.
- **Standby:** it woke for speech and the words that woke it were understood, both times.
- **A stopped server** cuts the chat's answer off, not the conversation, which goes to Google directly.

## Open questions

- **Voice:** which of the 31 should be the default, and should it follow the chat character's voice?
- **Reconnects:** Google keeps an active session up to 24 hours, but may ask it to reconnect for maintenance
  (`interaction.requires_reconnection`). Not handled: the session then ends and the learner starts it again.

## Sources

[Duplex guide](https://aistudio.google.com/docs/live-api/duplex) ·
[Live Interactions](https://aistudio.google.com/docs/live-api/live-interactions) ·
[Model page and pricing](https://aistudio.google.com/docs/models/gemini-live-duplex-1)
