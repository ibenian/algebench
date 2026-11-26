# Expert framework (DSPy)

An extensible framework of optimizable AI **experts**: each is a `dspy.Module`
that takes typed, Pydantic-validated input and emits typed, validated output.
Everything self-registers via **decorators** — there is **no config file**.
Adding an expert = drop a self-contained package under `modules/`; the registries
are the single source of truth, and every dispatch is a dict lookup (no
name-branching).

This package is independent of the chat/server stack and the pydantic-ai
enricher; it is never imported by `server.py`.

## Layout

Generic framework (top level):
```
__init__.py    init_experts(): configure DSPy + discover (import expert packages)
registry.py    EXPERT / CONTEXT_MODELS / METRIC registries + decorators
context_id.py  hierarchical target id: build / parse / terminal (the scope key)
outputs.py     the Output base (subclasses declare a `kind` Literal) + ExpertResult
service.py     stateless invoke(): payload -> validated context -> module -> ExpertResult
llm_config.py  configure_dspy() -> Gemini via litellm
modules/       one self-contained expert *package* each (discovered on startup)
```

Each expert lives in its own package under `modules/<name>/` and documents
itself in its own `README.md`. Current experts:

- **`modules/proof_completion/`** — start + target expression → a step-by-step
  derivation (trajectory of complete-expression *states*; atomic graph edits are
  recovered in code, each state SymPy-verified). See `modules/proof_completion/README.md`.

## How registration works

`init_experts()` calls `configure_dspy()` then `discover()`, which imports every
package under `modules/`. Each package's `__init__.py` imports its submodules so
the decorators fire:

- `@register_expert(name, context_scope=…, context_model=…)` on the `dspy.Module`
- `@register_metric(name)` on the metric
- `Output` subclasses declare a `kind` Literal (consumers dispatch on it)

`invoke` returns a typed `ExpertResult` holding the typed outputs (no dicts, no
output/handler registries); the transport edge serializes it once. No central
catalog file — the registries *are* the source of truth.

## Adding another expert

Drop a new package under `modules/<name>/` with: `module.py`
(`@register_expert`), `signature.py`, `metric.py` (`@register_metric`), and —
if it introduces a new output kind — `outputs.py` (an `Output` subclass with its
own `kind` Literal). Its `__init__.py` imports those submodules so the decorators
fire; discovery picks the package up automatically. `service.py`,
`context_id.py`, and the registries are never touched, and there is no config
file to edit. Add a `README.md` in the package documenting it.

## Invited participants (multi-voice presentations)

`participants.py` lets a learner invite AI participants (Critic, Curious Student, Challenger, Skeptic, Co-Explorer,
Interviewer) into a presentation. It is **not** a separate expert: the presenting experts (`scene_present`, and
`code_assist` in its presenting scopes) take an optional `participants` list and write the participants' lines in
the same call, each step naming its `speaker` (empty = the primary presenter). One call keeps the conversation
coherent and in sync with what the steps do on screen; the client still gets one playback object.

- **Roles** (why and how a participant contributes) are registered with `register_role(Role(...))`: an id, a label,
  a one-line summary, the `purpose` the expert is told, and default `character` / `voice` / `mode` (Read, Perform,
  Silent). The client lists them from `POST /api/expert/participant_roles` (no LM call).
- **Characters and voices** (how a participant sounds) stay with the client and the TTS: the role never binds one.
- **Backward compatible:** without participants, an expert's signature and prompt are exactly as before.
  `with_participants(sig, step_model)` builds the variant used when someone is invited: the `participants` input, a
  `speaker` on each step, and how to share the floor (`SHARED_FLOOR`, plus the expert's own note).

Client side: `src/participants.ts` (roles, per-role preferences, the session's participants, who is speaking),
`src/invite-ui.ts` (the Invite popup and the session strip), and `algebenchSpeakText(text, onEnd, owner, voice)` in
`src/chat.ts`, which speaks a line in a participant's character, voice and delivery mode.

### In the normal chat

Ordinary chat replies take part too, with no expert call: `backend/chat_contributors.py`. The client's live chat
context carries `runtime.sessionContributors` (id, role, name, character, muted); the server adds a
`## Session Contributors` section to the chat system prompt (visible in the CTX inspector) with each role's
instructions from the same `ROLES` registry. The model marks contributors' lines with `[SPEAKER: <id>]` and its own
with `[SPEAKER: main]`; `split_reply` turns a marked reply into the presentation shape, `steps: [{say, speaker}]`,
keeping only invited, unmuted contributors (muted, removed and unknown speakers are dropped, markers never shown or
spoken). A reply without markers is unchanged. The client plays the steps through the same per-speaker voice path,
and keeps the marked text in the chat history so later turns know who said what.
