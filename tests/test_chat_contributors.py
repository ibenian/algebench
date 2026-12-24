"""Session contributors in the normal chat: the prompt section and the speaker-marked reply split into steps."""
from __future__ import annotations

from backend.agent_tools import build_system_prompt
from backend.chat_contributors import contributors, contributors_section, split_reply, strip_markers

CRITIC = {"id": "critic", "role": "critic", "name": "Critic", "character": "Rigor Mind", "muted": False}
EXPLORER = {"id": "co_explorer", "role": "co_explorer", "name": "Co-Explorer", "character": "Curious", "muted": False}
SKEPTIC_MUTED = {"id": "skeptic", "role": "skeptic", "name": "Skeptic", "character": "Skeptic", "muted": True}


def _rt(*cs):
    return {"sessionContributors": list(cs)}


# ── The context ──

def test_no_contributors_no_section_and_the_prompt_is_unchanged():
    assert contributors_section({}) == ""
    assert contributors_section(_rt()) == ""
    ctx = {"runtime": {}}
    assert "Session Contributors" not in build_system_prompt(ctx)


def test_the_section_lists_each_contributor_with_role_character_and_mute_state():
    s = contributors_section(_rt(CRITIC, SKEPTIC_MUTED))
    assert s.lstrip().startswith("## Session Contributors")
    assert "- `critic`: Critic (Critic), unmuted. Role: You weigh the explanation" in s
    assert "Rigor Mind" in s
    assert "- `skeptic`: Skeptic (Skeptic), MUTED" in s
    assert "Attitude: Precise and direct" in s, "a role's own attitude when the learner set none"
    assert "Attitude: Blunt." in contributors_section(_rt({**CRITIC, "style": "Blunt."}))
    assert "[SPEAKER: critic]" in s and "[SPEAKER: main]" in s
    assert "## Session Contributors" in build_system_prompt({"runtime": _rt(CRITIC)})


def test_an_addressed_contributor_answers_first_without_the_main_ai_opening():
    s = contributors_section(_rt(CRITIC))
    assert "the reply STARTS with its marker, with no\n  line of yours before it" in s
    from backend.chat_contributors import presenter_style_section
    assert "you say nothing before it" in presenter_style_section({"presenterStyle": "grumpy"}), "a mood never makes it speak first"


def test_contributors_are_checked_against_the_role_registry():
    got = contributors(_rt(CRITIC, {"id": "x", "role": "jester"}, {"id": "Bad Id", "role": "critic"}, CRITIC,
                           {"id": "main", "role": "critic"}, "nonsense"))
    assert [c["id"] for c in got] == ["critic"]
    assert contributors({"sessionContributors": "nope"}) == []


# ── The reply ──

def test_a_reply_without_markers_is_one_voice_as_before():
    assert split_reply("Just the answer.", _rt(CRITIC)) == (None, "Just the answer.")
    assert split_reply("", _rt(CRITIC)) == (None, "")


def test_speaker_switching_main_a_b_main():
    text = ("We can solve Two Sum with a hash map.\n\n[SPEAKER: co_explorer]\nBut which number do we look for?\n\n"
            "[SPEAKER: critic]\nCheck the map before inserting.\n\n[SPEAKER: main]\nExactly.")
    steps, plain = split_reply(text, _rt(CRITIC, EXPLORER))
    assert steps == [{"say": "We can solve Two Sum with a hash map.", "speaker": ""},
                     {"say": "But which number do we look for?", "speaker": "co_explorer"},
                     {"say": "Check the map before inserting.", "speaker": "critic"},
                     {"say": "Exactly.", "speaker": ""}]
    assert "[SPEAKER" not in plain and plain.endswith("Exactly.")


def test_a_reply_may_be_one_contributors_alone_named_loosely():
    steps, _ = split_reply("[SPEAKER: Co-Explorer]\nLet me try a small example.", _rt(EXPLORER))
    assert steps == [{"say": "Let me try a small example.", "speaker": "co_explorer"}]
    steps, _ = split_reply("[speaker: rigor mind] Too vague.", _rt(CRITIC))
    assert steps == [{"say": "Too vague.", "speaker": "critic"}]


def test_muted_removed_and_unknown_speakers_are_dropped_never_shown():
    text = "Main first.\n[SPEAKER: skeptic]\nMuted words.\n[SPEAKER: interviewer]\nNot invited.\n[SPEAKER: critic]\nFair point."
    steps, plain = split_reply(text, _rt(CRITIC, SKEPTIC_MUTED))
    assert steps == [{"say": "Main first.", "speaker": ""}, {"say": "Fair point.", "speaker": "critic"}]
    assert "Muted" not in plain and "Not invited" not in plain
    # Only dropped speakers besides the main AI: one voice, without their lines.
    assert split_reply("Hi.\n[SPEAKER: skeptic]\nShh.", _rt(SKEPTIC_MUTED)) == (None, "Hi.")


def test_malformed_markers_do_not_break_the_reply():
    steps, plain = split_reply("A.\n[SPEAKER: ]\nB.\n[SPEAKER critic]\n[SPEAKER: critic]\n\n[SPEAKER: critic] C.", _rt(CRITIC))
    assert steps == [{"say": "A.\n\nB.", "speaker": ""}, {"say": "C.", "speaker": "critic"}]
    assert split_reply("One voice [SPEAKER critic] still.", _rt(CRITIC)) == (None, "One voice  still.")
    assert strip_markers("x [SPEAKER: main] y") == "x  y"


# ── The presenter muted ──

def test_a_contributor_presenting_for_the_muted_presenter_is_the_main_ai():
    lead = {**CRITIC, "presenting": True}
    s = contributors_section(_rt(lead, EXPLORER))
    assert "## Presenting voice" in s and "the Critic presents in its place" in s and "Rigor Mind" in s
    assert "- `critic`" not in s and "- `co_explorer`" in s
    # Its marker is the main AI's: its lines go to the main AI (the client gives them to it).
    steps, _ = split_reply("Hi.\n[SPEAKER: critic]\nMore.\n[SPEAKER: co_explorer]\nWhy?", _rt(lead, EXPLORER))
    assert steps == [{"say": "Hi.\n\nMore.", "speaker": ""}, {"say": "Why?", "speaker": "co_explorer"}]
    # Alone, it is just the presenting voice: no contributors to list.
    alone = contributors_section(_rt(lead))
    assert "## Presenting voice" in alone and "## Session Contributors" not in alone


def test_only_one_unmuted_contributor_may_present():
    got = contributors(_rt({**SKEPTIC_MUTED, "presenting": True}, {**CRITIC, "presenting": True}, {**EXPLORER, "presenting": True}))
    assert [c["presenting"] for c in got] == [False, True, False]


def test_the_presenters_style_is_a_section_of_its_own_only_when_given():
    from backend.chat_contributors import presenter_style_section
    assert presenter_style_section({}) == "" and presenter_style_section({"presenterStyle": "  "}) == ""
    s = presenter_style_section({"presenterStyle": "feels a bit\n grumpy today"})
    assert "## Your manner" in s and "feels a bit grumpy today" in s
    assert "## Your manner" in build_system_prompt({"runtime": {"presenterStyle": "grumpy"}})
    assert "## Your manner" not in build_system_prompt({"runtime": {}})


def test_connected_voice_is_known_but_never_cast_as_a_contributor():
    from backend.live_names import SessionContext

    rt = {**_rt(CRITIC, SKEPTIC_MUTED), "liveVoice": "Kore"}
    assert "Live Voice is connected as Natural" in contributors_section(rt)
    assert [c["id"] for c in contributors(rt)] == ["critic", "skeptic"]
    assert "connected as Southern Cowboy" in contributors_section({"liveVoice": "Fola", "liveCharacter": "Southern Cowboy"})
    assert contributors_section({"liveVoice": "unlisted"}) == ""
    note = SessionContext(live_voice="Kore", roster=[{"name": "Mira", "role": "critic", "presenting": True},
                                                    {"name": "Ali", "role": "skeptic", "muted": True, "status": "muted"}]).team_note()
    assert all(word in note for word in ("Natural", "Mira", "Ali", "muted", "presenting"))
