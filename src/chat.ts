// ============================================================
// AlgeBench AI Chat Agent (Gemini-powered)
// Integrated as a tab in the explanation panel
// ============================================================
//
// Until phase 4e this file was a CLASSIC, non-module script
// (`<script src="/chat.js">`), so every top-level `function` became a window
// property automatically and other modules reached them as bare globals. It is
// now an ES module in the index bundle, which removes those automatic globals —
// so the whole public surface is re-assigned to `window` explicitly at the
// bottom of this file. Replacing that flat surface with an `AlgeBench`
// namespace is issue #406, deliberately deferred to post-migration.
//
// The ambient declarations for both directions live in src/globals.d.ts.

export {};

import { setModes } from '/mode-badges.js';
import { lead, participants, presenterStyle, presenterStyleNow, setPresenterStyle, setSpeaking, speakerOf, speakerTag, voiceOf, type Participant } from '/participants.js';
import { menuPlacement } from '/menu-placement.js';
import { playbackPosition } from '/step-player.js';
import { speechText, extractInlineToolCalls } from '/speech-text.js';
import { visibleAnnotationTexts } from '/labels.js';
import { compileExpr, evalExpr } from '/expr.js';
import { presenterOn, presenting, presentQuestion, stopPresenting, presentCodeSetting, presenterHasCode } from '/presenter.js';
import type { CodeMode } from '/presenter.js';
import { invokeExpert, ExpertError } from '/expert-client.js';
import { setLanguage } from '/language.js';
import { applyBuildOps, ensureLessonFormat, PlacementError } from '/lesson-placement.js';
import type { BuildOp } from '/placement.js';
import { findCamButton } from '/cam-buttons.js';
import { stripGlossaryMarkers } from '/glossary-core.js';
import { singleFlightSender } from '/chat-flight.js';
import { LEARNING_MODE_INFO, captureScope, isLearningMode, learningModeContext, learningModeOf, learningSourceOf, loadSession, saveSession,
    type LearningScope, type LearningSession, type LearningSource, type LearningMode, advanceTour, noteShown, tourDone } from '/learning-mode.js';
import { createTeachContinuation, teachNextPrompt } from '/teach-continuation.js';
import { activeDerivation, derivationContext } from '/code-derivations.js';
import { codeView } from '/code-panel.js';
import { diagramCard, requestDiagram } from '/structure/diagram-card.js';
import { illustrationPreset, sceneDigest, visualTopic } from '/illustration-prompts.js';
import { activitySource, type ChatModeKeeper } from '/activity-chat.js';
import { generatedVisuals } from '/visual-identity.js';
import { MAX_AUTO_TURNS, visualCall, visualsTurn, type VisualCall } from '/visual-request.js';
import { runVisuals, showVisuals } from '/visual-tools.js';
import { structureContext } from '/structure/ask-message.js';
import { animationsContext } from '/structure/animation-present.js';
import { interviewTurn, notebookContext, recordChatQuiz, runNotebookTool } from '/notebook/ops.js';
import { offerPresentationChips, onPresentationChipsChange, presentationChips } from '/presentation-chips.js';
import { isQuizVerdict, VERDICT_SCORES } from '/notebook/progress.js';
import type { LessonFormat } from '/types/lesson.js';
import { DESCRIBE_PROBLEM } from '/describe-problem.js';
import { stampBuilt } from '/visual-identity.js';
import {
    buildSceneRequestFromToolCall, interpretBuildSceneReply,
    type BuildSceneToolArgs,
} from '/build-scene-tool.js';
import {
    failedScene, isPlaceholder, landingStep, landOnSlot, placeholderScene,
    releaseOp, reserveOp, showBuildPill, slotIndex,
} from '/build-progress.js';

/**
 * How long to wait for a scene build.
 *
 * Shorter than DERIVE_TIMEOUT_MS: a build is ONE LM call with no verify-and-retry
 * loop behind it, so the 6-minute derivation budget would leave a user staring at
 * a dead chat for minutes after the request had already failed.
 */
const BUILD_SCENE_TIMEOUT_MS = 90_000;

/** One turn of the chat transcript sent back to the server as history. */
interface ChatHistoryEntry {
    role: 'user' | 'assistant';
    text: string;
}

/** The `/api/chat` response body. */
interface ChatApiResponse {
    response: string;
    toolCalls?: AlgeBenchChatToolCall[];
    debug?: { systemPrompt?: string; contents?: unknown[] };
    /** A reply in several voices (invited contributors spoke): its lines in order, `speaker` empty for the main AI
     *  (the presentation's shape; backend/chat_contributors.py). Absent for a one-voice reply. */
    steps?: { say: string; speaker?: string }[];
}

/** Visual state of a message's speaker button. */
type SpeakBtnState = 'active' | 'loading' | null;

/**
 * The per-message speaker button. chat.js hung its polling handles and helpers
 * straight onto the DOM node; the port keeps that exactly, typed.
 */
interface SpeakButton extends HTMLButtonElement {
    _ttsLoadPoll?: ReturnType<typeof setInterval> | null;
    _ttsStatePoll?: ReturnType<typeof setInterval> | null;
    _setBtnState?: (state: SpeakBtnState) => void;
    _downloadBtn?: HTMLAnchorElement;
    _ignoreNextClick?: boolean;
}

/** A rendered chat message; assistant messages carry their own speak starter. */
interface ChatMessageElement extends HTMLDivElement {
    /** `auto`: the reply's own playback as it arrives (a silent chat voice keeps the main AI's lines unspoken). */
    _startSpeak?: (opts?: { auto?: boolean }) => void;
    _replay?: () => void;   // a presenter walk-through: plays it again (presenter.ts)
    /** A reply in several voices (invited contributors): its lines in order, each with who says it. */
    _segments?: ReplySegment[];
}

/** A line of a reply in several voices: what is said, and by whom (null: the main AI). */
/** A line of a reply and who says it; `lead`: the presenter's line, said by the participant standing in for it. */
interface ReplySegment { say: string; who: Participant | null; lead?: boolean }

// ----- Chat State -----
let chatHistory: ChatHistoryEntry[] = [];
/** The lesson the last turn was sent in (chat history spans lessons). */
let turnLesson = '';       // [{role: 'user'|'assistant', text: string}]
let chatAvailable = false;  // set true if GEMINI_API_KEY is configured
/** Whether AI chat works here (a key is configured). Others — the learning
 *  plan's guide — read it, and hear 'algebench:chatavailability' when known. */
window.algebenchChatAvailable = () => chatAvailable;
function announceChatAvailability(): void {
    try { window.dispatchEvent(new CustomEvent('algebench:chatavailability', { detail: { available: chatAvailable } })); } catch (_) { /* ignore */ }
}
let chatSending = false;

/**
 * The one place `chatSending` changes. It's app-wide state — every AI ask
 * button reflects it — so each change is announced (`algebench:chatbusy`,
 * detail `{ busy }`) and readable via window.algebenchChatBusy().
 */
function setChatSending(busy: boolean): void {
    chatSending = busy;
    try { window.dispatchEvent(new CustomEvent('algebench:chatbusy', { detail: { busy } })); } catch (_) { /* ignore */ }
}
window.algebenchChatBusy = () => chatSending;
let activeSpeakBtn: SpeakButton | null = null;  // the .msg-speak-btn currently playing TTS
let welcomeInFlight = false;
let welcomeRequestId = 0;
let memorySnapshot: Record<string, AlgeBenchMemoryEntry> | null = null;
let ttsCharacterPicker: GeminiCharacterPicker | null = null;
/** The tutor's voice until the learner picks another: First Principles, in its own voice. */
const DEFAULT_TTS_CHARACTER = 'first_principles';
const DEFAULT_TTS_VOICE = 'Kore';
let selectedTtsCharacter = DEFAULT_TTS_CHARACTER;
let selectedTtsVoice = DEFAULT_TTS_VOICE;
let selectedTtsMode = 'read';

const CHAT_HISTORY_MAX = Infinity;

function _escHtml(s: string): string {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}

let _presetPrompts: string[] = [];

// Track which surface the user last interacted with so chat context can
// disambiguate "what are they looking at right now" — the dock tab being
// "graph" only tells us the graph is *visible*, not that the user is
// actually working in it (vs. the 3D viewport or the side panel).
// Values: 'graph' | 'viewport' | 'panel' | null
let _lastFocusedSurface: string | null = null;
function _classifyFocusTarget(target: EventTarget | null): string | null {
    // Event targets are only sometimes Elements (window, document, media
    // elements); the original guarded on `.closest` existing, so keep that.
    const el = target as Element | null;
    if (!el || !el.closest) return null;
    if (el.closest('.kg-explorer, #kg-layer')) return 'knowledge graph';
    if (el.closest('#graph-viewport, #dock-tab-graph, .graph-panel-info, .graph-panel-tooltip')) return 'graph';
    if (el.closest('#mathbox-container, #mathbox-overlay, canvas')) return 'viewport';
    if (el.closest('.explanation-panel, .panel-tab, .tab-content, #chat-input, #preset-prompts')) return 'panel';
    return null;
}
if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', (e) => {
        const surface = _classifyFocusTarget(e.target);
        if (surface) _lastFocusedSurface = surface;
    }, true);
}

/**
 * Common prompts that suit any view, behind the "More prompts" chip at the end of the preset row. The menu
 * shows the short label; the tutor gets the fuller request, since a bare "Guide me" is too vague to act on.
 */
/** takesOver: the prompt starts a conversation the reader drives (it waits for their answers), so playback stops
 *  and narration turns off first: otherwise each new state's narration would be asked and answered over it. */
/** A mode a prompt starts, lasting over the turns that follow (until the learner asks for something else): its badge
 *  in the status bar. */
interface ChatModeInfo { icon: string; name: string; id?: string }
/** Quiz Mode: one of the Learning Modes the app keeps as state (sent in the context every turn), not read from the history. */
const QUIZ_MODE: ChatModeInfo = LEARNING_MODE_INFO.quiz;
const COMMON_PROMPTS: {label: string; prompt: string; display?: string; takesOver?: boolean; mode?: ChatModeInfo; presents?: boolean}[] = [
    // Understand the question before any answer: the solution, the pattern and the code stay out of it.
    DESCRIBE_PROBLEM,
    {label: "1-sentence gist", prompt: "In one sentence, tell me what is happening right now in this scene at its current step and state: the specific values on screen and what the algorithm or system is doing with them at this moment, not a general summary of the topic."},
    {label: 'Gist as bullets', prompt: "Give me the gist of what is happening right now in this scene at its current step and state, as the shortest possible bulleted list: a few words per bullet, using the specific values on screen, no intro or outro."},
    // Pedagogy over precision: a rough restatement that lands beats an exact one that doesn't.
    {label: 'Rephrase from first principles', prompt: "Take what you just explained and say it again from first principles, in the plainest words you can: what is really going on underneath, stripped of jargon, notation and caveats. Rough and loose is fine as long as the core idea lands. Don't add anything new; keep it short."},
    {label: 'Walk me through this view', prompt: 'Walk me through what is on screen right now: what each object, label and highlight shows, and how they relate.'},
    {label: 'Walk me through end to end', prompt: 'Walk me through this scene end to end, from the start of the run to its result, whichever state is on screen now: go in order through the few states where something important happens, show what happens at each one and why it matters, skip the routine states in between, and finish on the result. If this scene has no run to step through, cover its key points in order, from start to finish.'},
    // An animation plays in a walk-through, so it needs the presenter: the chip turns it on.
    {label: 'Explain with an animation', display: '🎬 Explain with an animation', presents: true, prompt: "Animate it: explain what is on screen right now with an animation. Pick the one idea here that movement explains best (how its operation works, what it costs, or a short dry run on a small example) and animate it step by step, with the names and values on screen."},
    {label: 'Guide me', takesOver: true, mode: {icon: '🧭', name: 'Guide me'}, prompt: 'Guide me through this scene from where I am: tell me the one thing to look at or try next (step forward, move a slider, read a line of code), then wait for me before going on.'},
    {label: 'Ask me about the current step', takesOver: true, prompt: 'Ask me one question about the current step to check my understanding. Wait for my answer before explaining.'},
    {label: 'Ask me about the current scene', takesOver: true, prompt: "Ask me one question about this scene's main idea. Wait for my answer before explaining."},
    // Quiz mode lasts beyond one reply because the app keeps it (chatMode, sent as runtime.learningMode every turn), not
    // because this request stays in the history: how a quiz runs is in the system prompt, while the state says ON.
    {label: 'Quiz mode', takesOver: true, mode: QUIZ_MODE, prompt: 'Start quiz mode: quiz me on this lesson.'},
    // "Interview me" lasts like quiz mode, and steers by where the reader is: the question at the start, guiding
    // questions mid-run. Its options arrive as preset prompt chips, refreshed each turn.
    {label: 'Interview me', display: '🎤 Interview me', takesOver: true, mode: {icon: '🎤', name: 'Interview'}, prompt: "Switch to interview mode: act as a friendly but rigorous technical interviewer for the problem in this scene, and stay in role until I ask for something else. Read where I am from the scene, step and execution state. At the start (the first step, or the first execution state), present the question as an interviewer would: a short, natural problem statement with a small example, then ask how I'd approach it, without hinting at the pattern. Mid-run, treat the current state as where we are in my solution: ask one guiding question at a time about the next key decision the algorithm makes (what to check, what to store, why it's correct), wait for my answer, and react like an interviewer: confirm what's right, probe what's vague, and nudge me back when I drift, without handing over the answer. You know the algorithm's key steps, so pace the interview through them, raise an edge case or ask for the complexity when it fits, and close by summarizing how I did. After every reply, call set_preset_prompts with 2 to 4 short options that fit the moment. They are things I can ask of you as the candidate, such as 'Give me a hint', 'Edge cases?', 'Check my approach', 'What's the complexity?' or 'I'm stuck', never possible answers to your question: no option may name the technique, an action the algorithm takes, or the next step."},
    // The roles of interview mode swapped: the tutor is the candidate and models how a strong one works a problem
    // out, starting with the clarifying questions; the reader plays the interviewer.
    {label: 'You be the candidate', display: '🧑‍💻 You be the candidate', takesOver: true, mode: {icon: '🧑‍💻', name: 'Candidate'}, prompt: "Switch roles: put yourself in the place of the person being interviewed on the problem in this scene, and I am the interviewer. Stay in role until I ask for something else. Show me how a strong candidate thinks, out loud and in the first person, as if you had not seen the solution: never jump to the known answer. First, before any approach, ask me the probing questions a good candidate asks to pin the problem down (the input's size and range, duplicates, empty or degenerate input, what to return when there is no answer, whether the input may be modified, what matters more: time or memory), two or three at a time, and wait for my answers. If I say \"you decide\", state the assumption you will work under and go on. Then reason through it step by step, one stage per reply, stopping after each for my reaction: restate the problem in your own words with a small example worked by hand; the brute force and its cost; what it wastes, and the observation that removes the waste; the approach you settle on and why it is correct; a dry run on the example; the edge cases; the time and space complexity. Use the values on screen when a concrete case helps. When I push back or add a constraint, respond as a candidate would: reconsider aloud and adjust. Write code only when I ask for it. Stay on this scene and step throughout: when I say 'go on' or 'continue', I mean the next stage of your answer, never a move to another step or scene. After every reply, call set_preset_prompts with 2 to 4 short options an interviewer might say next, such as 'You decide', 'Go on', 'Why is that correct?', 'Can you do better?', 'What about an empty input?' or 'Write the code'."},
    // No interview and no audience: someone who knows data structures and basic computer science, but not this
    // algorithm, works the problem out aloud, wrong turns included, so the reader can reason along with them.
    {label: 'Think it through', display: '🧠 Think it through', takesOver: true, mode: {icon: '🧠', name: 'Think it through'}, prompt: "Think this scene's problem through out loud, from scratch, and stay in this mode until I ask for something else. Play someone who knows data structures, algorithms in general and basic computer science, but has never seen this algorithm and does not know its name or its trick: never jump to the known answer, and never say what the lesson calls it until you have worked it out yourself. This is not an interview and you are not speaking to anyone: it is your own reasoning, said aloud in the first person, so that I can reason along with you. Work like a real problem solver: ask yourself a question, then answer it; try a small example by hand before trusting an idea; propose a first solution, even a naive one; test it on the example and on edge cases (empty, one element, duplicates, the largest input); find where it is wrong, wasteful or incomplete and say exactly why; then repair or replace it, and test again. Let real wrong turns happen: follow a plausible idea that fails, notice the failure from a concrete case, and say what you learned from it. Go one stage per reply, short enough to follow, and stop after each so I can keep up: what the problem asks, in your own words, with a small example; a first idea and its cost; trying it by hand; what breaks or is wasted; the observation that fixes it; the improved idea and why it is correct; a dry run; the edge cases; the time and space cost, and whether it can be better still. Each reply ends with the question you will take up next, as your own open question, not one put to me. Use the values on screen when a concrete case helps. If I offer an idea or an objection, take it up as a thought worth testing: try it on a case and say what comes of it. Write code only once the idea is settled, or when I ask. Stay on this scene and step throughout: when I say 'Keep thinking', 'go on' or 'continue', I mean the next stage of your reasoning, never a move to another step or scene. After every reply, call set_preset_prompts with 2 to 4 short options I might say next, such as 'Keep thinking', 'Why does that fail?', 'Try another example', 'Is there a faster way?' or 'What about an empty input?'."},
    {label: 'Surprise me!', prompt: "Surprise me with an interesting fact, connection or what-if about what I'm looking at."},
];

/** A question the learner typed is about what is on screen now: playback stops at once (even while the turn waits
 *  for a narration in flight), so the next state and its narration don't move on and talk over the answer. */
/** An Ask-AI question put in the chat box to edit (⌘-click): the details behind it, sent with what is typed. */
let stagedAsk: { details: string } | null = null;

function sendTyped(text: string): void {
    window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
    // A walk-through still playing gives way to the new question.
    stopPresenting();
    // A question staged from an Ask-AI button: the chat shows what was typed; the tutor gets the details too.
    const staged = stagedAsk;stagedAsk = null;
    if (staged) { void sendChatMessage(`${text}\n\n(What the question above is about, for context; answer the question as written:)\n${staged.details}`, { typed: true, display: text });return; }
    void sendChatMessage(text, { typed: true });
}

// ---- The chat's mode: a prompt that lasts over the turns after it ----

/** The mode on in the chat, and the prompt that started it (it lasts while that prompt is in the history the tutor
 *  reads). Kept with the history: a reload, which starts the chat afresh, ends it too, except a Learning Mode (kept
 *  per tab, with its scope). */
let chatMode: (ChatModeInfo & { prompt: string }) | null = null;
/** The scope the Learning Mode on started with (learning-mode.ts); null with no Learning Mode. */
let learningScope: LearningScope | null = null;
/** Counts changes to `chatMode`: a reply to a request sent before the latest change doesn't undo it. */
let chatModeVersion = 0;

const tabStore = (): Storage | null => { try { return window.sessionStorage; } catch { return null; } };

/** The Learning Mode on (Teach, Mentor or Quiz) and its scope, or null: what the tutor is told and the pill shows. */
function learningSession(): LearningSession | null {
    return chatMode && isLearningMode(chatMode.id) ? { mode: chatMode.id, scope: learningScope ?? { source: 'lesson' } } : null;
}

/** The Learning Mode kept for this tab, so a reload keeps it on (and its pill): the app's state, not the history's. */
function keepLearningMode(): void {
    const store = tabStore();
    if (store) saveSession(store, learningSession());
}

/** The Learning Mode as it was before a reload of this tab. */
function restoreLearningMode(): void {
    const store = tabStore();
    const kept = store ? loadSession(store) : null;
    if (kept && !chatMode) { chatMode = { ...LEARNING_MODE_INFO[kept.mode], prompt: '' };learningScope = kept.scope;paintChatMode(); }
}

/** Where the learner is in the lesson, for a Learning Mode's scope. */
function lessonPlace(): { title: string; scene?: number; sceneTitle?: string } | null {
    const spec = typeof lessonSpec !== 'undefined' ? lessonSpec : null;
    if (!spec?.title) return null;
    const scene = spec.scenes?.[currentSceneIndex] as { title?: unknown } | undefined;
    return { title: spec.title, scene: currentSceneIndex + 1, ...(typeof scene?.title === 'string' ? { sceneTitle: scene.title } : {}) };
}

function paintChatMode(): void {
    setModes('chat', chatMode ? [{icon: chatMode.icon, label: chatMode.name,
        title: `${chatMode.name}: the chat stays in this mode until you ask for something else. × ends it.`,
        end: () => endChatMode(true)}] : []);
}

/** Start a mode (another one on is replaced: its prompt says to switch). A Learning Mode keeps `scope` (by default,
 *  this lesson, where the learner is now). */
function startChatMode(mode: ChatModeInfo, prompt: string, scope?: LearningScope): void {
    chatMode = { ...mode, prompt };
    learningScope = isLearningMode(mode.id) ? (scope ?? captureScope('lesson', undefined, null, lessonPlace())) : null;
    chatModeVersion++;
    teachNext.hold();
    keepLearningMode();
    paintChatMode();
}

/** End the chat's mode; `tell`: the tutor is told too, so it stops (the × on its badge). */
function endChatMode(tell = false): void {
    const was = chatMode;
    if (!was) return;
    chatMode = null;
    learningScope = null;
    chatModeVersion++;
    teachNext.hold();
    keepLearningMode();
    paintChatMode();
    if (tell) {
        stopPresenting();
        // A Learning Mode's name already says "Mode".
        void sendChatMessage(isLearningMode(was.id) ? `Let's stop ${was.name} here. Back to normal.`
            : `Let's stop the ${was.name.toLowerCase()} mode here. Back to normal.`);
    }
}

/** A mode as Activity Chat keeps it while a learning plan is walked. */
interface HeldMode { mode: ChatModeInfo & { prompt: string }; scope: LearningScope | null }
/** The chat's mode, to note when a learning plan is entered and put back when it is left. */
export const chatModeKeeper: ChatModeKeeper = {
    now: (): HeldMode | null => (chatMode ? { mode: { ...chatMode }, scope: learningScope } : null),
    restore(held) {
        const was = held as HeldMode | null, mode = was?.mode;
        // As it was: a lesson or quiz going on since before the plan keeps its place.
        if (mode && chatMode && mode.name === chatMode.name && mode.prompt === chatMode.prompt) return;
        // One that lives in the history is over once its prompt is gone from there (a reload starts the chat afresh).
        if (!mode || (!isLearningMode(mode.id) && !chatHistory.some(h => h.role === 'user' && h.text === mode.prompt))) { endChatMode();return; }
        startChatMode(mode, mode.prompt, was?.scope ?? undefined);
    },
};

/** The question the tutor asked last and the learner's answer to it, for whoever follows the quiz. */
function quizExchange(): [string, string] {
    const back = [...chatHistory].reverse();
    const at = back.findIndex(h => h.role === 'user');
    const asked = at < 0 ? undefined : back.slice(at).find(h => h.role === 'assistant' && !!h.text);
    return [(asked?.text ?? '').slice(-1200), (back[at]?.text ?? '').slice(0, 600)];
}

/** The mode's prompt no longer in the history (trimmed off): the tutor no longer knows of it, so it is over. */
function checkChatMode(): void {
    // A Learning Mode is the app's state, not the history's: it ends only by the pill's ×, another prompt or set_learning_mode.
    if (chatMode && !isLearningMode(chatMode.id) && !chatHistory.some(h => h.role === 'user' && h.text === chatMode!.prompt)) endChatMode();
}

/**
 * The tutor's set_learning_mode call: a Learning Mode turned on, switched, moved to other material, or off (no message:
 * the tutor already knows). Its scope is captured now, from where the learner is and the graph view they work in.
 */
function setLearningMode(mode: LearningMode, source: LearningSource, topic?: string, plan?: unknown): void {
    if (mode === 'none') { if (learningSession()) endChatMode();return; }
    const scope = captureScope(source, topic, window.algebenchGetKnowledgeGraphState?.() ?? null, lessonPlace(),
        mode === 'teach' ? plan : undefined);
    // Like the Quiz chip (takesOver): the mode leads the conversation, so playback and narration give way.
    window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
    window.dispatchEvent(new CustomEvent('algebench:narrationoff'));
    startChatMode(LEARNING_MODE_INFO[mode], '', scope);
}

/**
 * Teach Mode goes on by itself (teach-continuation.ts): once a segment has been delivered, the next is asked for in an
 * automatic turn, while nothing else is going on; the learner stopping or interrupting holds it until their next turn.
 */
const teachNext = createTeachContinuation({
    active: () => chatMode?.id === LEARNING_MODE_INFO.teach.id,
    busy: () => chatSending || makingVisuals > 0 || !!walkthroughPlaying || presenting() || !!window.algebenchTTSActive?.(),
    send: last => sendChatMessage(teachNextPrompt(last), { silent: true, asked: true, teachNext: true }),
    now: () => Date.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: h => window.clearTimeout(h as number),
});
// The learner stopping the voice or a walk-through, or Esc on a reply: the lesson waits for them.
window.addEventListener('algebench:learnerstop', () => teachNext.hold());

/** Send a prompt, or with ⌘/Ctrl held put it in the input to edit first. */
function usePrompt(text: string, e: MouseEvent, display?: string, takesOver = false, mode?: ChatModeInfo): void {
    if (e.metaKey || e.ctrlKey) {
        const input = document.getElementById('chat-input') as HTMLTextAreaElement | null;
        if (input) {
            input.value = text;
            input.focus();
            input.dispatchEvent(new Event('input'));
        }
    } else {
        // A prompt chip, like an Ask-AI button, is about what is on screen now: playback stops for the answer.
        window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
        if (takesOver) window.dispatchEvent(new CustomEvent('algebench:narrationoff'));
        stopPresenting();
        if (mode) startChatMode(mode, text);
        sendChatMessage(text, display ? { display } : undefined);
    }
}

onPresentationChipsChange(() => setPresetPrompts(_presetPrompts));

function setPresetPrompts(prompts: string[] | null | undefined): void {
    _presetPrompts = prompts || [];
    const container = document.getElementById('preset-prompts');
    if (!container) return;
    container.innerHTML = '';
    // The row always shows: the More prompts chip is useful even when the scene sets no presets.
    container.classList.remove('hidden');
    // A presentation just played: its Quick check and Animation come first.
    container.append(...presentationChips());
    for (const text of _presetPrompts) {
        const btn = document.createElement('button');
        btn.className = 'preset-prompt-btn';
        btn.textContent = text;
        btn.title = text + '\n\nClick to send · ⌘/Ctrl-click to edit';
        btn.addEventListener('click', (e) => usePrompt(text, e));
        container.appendChild(btn);
    }
    container.appendChild(morePromptsMenu());
}

/** A small chip that opens a menu of COMMON_PROMPTS above it. */
function morePromptsMenu(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'preset-more';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'preset-prompt-btn preset-more-btn';
    toggle.textContent = '⋯';
    toggle.title = 'More prompts';
    toggle.setAttribute('aria-label', 'More prompts');
    toggle.setAttribute('aria-haspopup', 'menu');
    toggle.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('div');
    menu.className = 'preset-more-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    const close = () => {
        menu.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', escape, true);
    };
    const outside = (e: Event) => { if (!wrap.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); toggle.focus(); } };
    for (const {label, prompt, display, takesOver, mode, presents} of COMMON_PROMPTS) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'preset-more-item';
        item.setAttribute('role', 'menuitem');
        item.textContent = label;
        item.title = prompt + '\n\nClick to send · ⌘/Ctrl-click to edit';
        item.addEventListener('click', (e) => {
            close();
            // Another of these is "something else": it ends a mode on (a mode's prompt starts its own instead).
            if (!mode && !(e.metaKey || e.ctrlKey)) endChatMode();
            if (presents && !presenterOn() && !(e.metaKey || e.ctrlKey)) document.getElementById('presenter-toggle-btn')?.click();
            usePrompt(prompt, e, display, takesOver, mode);
        });
        menu.appendChild(item);
    }
    toggle.addEventListener('click', () => {
        if (!menu.hidden) { close(); return; }
        menu.hidden = false;
        // Keep the menu inside the panel that clips it (the chat tab hides overflow), not just the window:
        // the chip often ends a row near either edge, and the panel can be narrower than the menu.
        menu.style.left = '0px'; menu.style.maxWidth = '';
        const bounds = (wrap.closest('.tab-content') ?? document.documentElement).getBoundingClientRect();
        const anchor = wrap.getBoundingClientRect().left;
        const {offset, maxWidth} = menuPlacement(anchor, menu.getBoundingClientRect().width, Math.max(0, bounds.left), Math.min(bounds.right, document.documentElement.clientWidth));
        menu.style.maxWidth = `${maxWidth}px`;
        menu.style.left = `${offset}px`;
        toggle.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', escape, true);
        menu.querySelector<HTMLButtonElement>('button')?.focus();
    });
    wrap.append(toggle, menu);
    return wrap;
}

/** Until this time (ms), the Chat-tab welcome is skipped — see suppressChatWelcome. */
let _welcomeSuppressedUntil = 0;

/**
 * Skip the Chat-tab welcome for the next `ms`. The learning plan's AI guide
 * calls this before it navigates: a plan jump to a proof step opens the Chat
 * tab (where the proof panel lives), and the guide is about to explain that
 * very screen — the welcome would talk over it with a second explanation.
 */
export function suppressChatWelcome(ms = 5000): void {
    _welcomeSuppressedUntil = Math.max(_welcomeSuppressedUntil, Date.now() + ms);
}

/** The welcome is said once, ever: after that the Chat tab opens quietly (remembered in this browser). */
const WELCOMED_KEY = 'algebench.chatWelcomed';
function welcomedBefore(): boolean {
    try { return localStorage.getItem(WELCOMED_KEY) === '1'; } catch { return false; }
}
function shouldSkipWelcome(): boolean {
    return welcomedBefore() || chatHistory.length > 0 || chatSending || Date.now() < _welcomeSuppressedUntil;
}

/** How long the Chat tab waits before greeting, so anything the learner starts first wins. */
const WELCOME_DELAY_MS = 1000;
/** Nothing else has started since the Chat tab opened: still on it, the box empty, no speech, no narration. */
function welcomeStillWanted(): boolean {
    if (!document.getElementById('tab-chat')?.classList.contains('active')) return false;
    const input = document.getElementById('chat-input') as HTMLInputElement | HTMLTextAreaElement | null;
    if (input?.value.trim()) return false;
    if (window.algebenchTTSActive?.()) return false;
    return !window.algebenchNarrating?.();
}

// ----- Context Snapshot -----
function buildChatContext(): AlgeBenchChatContext {
    const ctx: AlgeBenchChatContext = {};

    // ---- Lesson metadata ----
    if (typeof lessonSpec !== 'undefined' && lessonSpec && lessonSpec.title) {
        ctx.lessonTitle = lessonSpec.title;
    }

    // ---- Current scene JSON (the complete definition) ----
    if (typeof lessonSpec !== 'undefined' && lessonSpec && lessonSpec.scenes) {
        ctx.totalScenes = lessonSpec.scenes.length;
        const idx = typeof currentSceneIndex !== 'undefined' ? currentSceneIndex : 0;
        ctx.sceneNumber = idx + 1;  // 1-based for agent
        const scene = lessonSpec.scenes[idx];
        if (scene) {
            // Dump the full scene definition — the agent gets everything
            ctx.currentScene = scene;
        }

        // Scene tree for navigation awareness
        ctx.sceneTree = lessonSpec.scenes.map((s, i) => {
            const entry: AlgeBenchChatSceneTreeEntry = { sceneNumber: i + 1, title: s.title || ('Scene ' + (i + 1)) };
            if (s.steps && s.steps.length > 0) {
                entry.steps = s.steps.map((st, j) => ({
                    stepNumber: j + 1,  // 1-based: step 1 = first step
                    title: st.title || ('Step ' + (j + 1)),
                    description: st.description || ''
                }));
            }
            return entry;
        });
    }

    // ---- Live runtime state (not in scene JSON) ----
    const runtime: AlgeBenchChatRuntimeContext = {};

    // Step navigation — agent-facing: 0=root, 1=first step, 2=second, etc.
    // Internal currentStepIndex: -1=root, 0=first step, 1=second, etc.
    const internalStep = typeof currentStepIndex !== 'undefined' ? currentStepIndex : -1;
    runtime.stepNumber = internalStep + 1;  // Convert: internal -1→0 (root), 0→1 (first step), etc.

    // Camera
    if (typeof camera !== 'undefined' && camera) {
        runtime.cameraPosition = {
            x: +camera.position.x.toFixed(2),
            y: +camera.position.y.toFixed(2),
            z: +camera.position.z.toFixed(2)
        };
    }
    if (typeof controls !== 'undefined' && controls && controls.target) {
        runtime.cameraTarget = {
            x: +controls.target.x.toFixed(2),
            y: +controls.target.y.toFixed(2),
            z: +controls.target.z.toFixed(2)
        };
    }

    // Available camera views
    if (typeof CAMERA_VIEWS !== 'undefined') {
        const viewNames = Object.keys(CAMERA_VIEWS).filter(k => k !== '__agent' && k !== '_step' && k !== 'reset');
        if (viewNames.length > 0) {
            runtime.cameraViews = viewNames;
        }
    }

    // Visible elements (computed from scene + step)
    if (typeof lessonSpec !== 'undefined' && lessonSpec && lessonSpec.scenes && typeof getAllElements === 'function') {
        const scene = lessonSpec.scenes[currentSceneIndex];
        if (scene) {
            const els = getAllElements(scene, currentStepIndex);
            const NON_VISUAL_TYPES = new Set(['slider', 'info', 'preset_prompts']);
            runtime.visibleElements = els
                .filter(el => {
                    if (NON_VISUAL_TYPES.has(el.type)) return false;
                    if (typeof elementRegistry !== 'undefined' && el.id && elementRegistry[el.id]) {
                        return !elementRegistry[el.id]!.hidden;
                    }
                    return true;
                })
                .map(el => ({
                    label: el.label || el.id || el.type,
                    type: el.type
                }));
        }
    }

    // Slider current values + definitions
    if (typeof sceneSliders !== 'undefined' && sceneSliders) {
        const sliders: Record<string, AlgeBenchSliderState> = {};
        for (const [id, s] of Object.entries(sceneSliders)) {
            sliders[id] = {
                value: s.value,
                min: s.min,
                max: s.max,
                step: s.step,
                label: s.label || id,
                // A tensor slider's number is NaN; its table is what the model needs.
                ...(s.kind === 'tensor' && s.shape && s.values ? { shape: s.shape, values: s.values } : {}),
            };
        }
        if (Object.keys(sliders).length > 0) {
            runtime.sliders = sliders;
        }
    }

    // Explicit active execution context, using the same position mapping as the visible player.
    const playback = (ctx.currentScene as import('/types/lesson.js').Scene | undefined)?.stepPlayback;
    const executionSlider = playback ? runtime.sliders?.[playback.slider] : undefined;
    if (playback && executionSlider && Number.isFinite(executionSlider.value)
        && Number.isInteger(executionSlider.min) && Number.isInteger(executionSlider.max)
        && executionSlider.max >= executionSlider.min) {
        const position = playbackPosition(executionSlider.value, executionSlider.min, executionSlider.max);
        runtime.playback = {
            slider: playback.slider,
            value: position.current,
            min: executionSlider.min,
            max: executionSlider.max,
            total: position.total,
            displayedPosition: position.display,
        };
    }

    // Live simulation state the scene chooses to expose, so the tutor reasons about what is on screen.
    const promptExpr = (ctx.currentScene as import('/types/lesson.js').Scene | undefined)?.promptExpr;
    if (promptExpr) {
        try {
            const value = evalExpr(compileExpr(promptExpr), 0);
            if (value !== null && value !== undefined && value !== '') runtime.simulationState = String(value).slice(0, 6000);
        } catch { /* an unavailable binding omits the state rather than failing the message */ }
    }

    // The values on screen, as shown: the tutor reads these rather than re-deriving them from the data tables.
    const screenValues = visibleAnnotationTexts();
    if (screenValues.length) runtime.screenValues = screenValues;

    // Caption text — use raw data-markdown source to avoid KaTeX MathML artifacts
    const captionEl = document.getElementById('step-caption');
    if (captionEl && !captionEl.classList.contains('hidden')) {
        const raw = captionEl.dataset.markdown || captionEl.textContent;
        runtime.currentCaption = raw!.trim();
    }

    // Active panel tab (doc vs chat)
    const activeTab = document.querySelector('.tab-content.active');
    if (activeTab) {
        runtime.activeTab = activeTab.id.replace('tab-', '');
    }

    // Projection mode
    if (typeof currentProjection !== 'undefined') {
        runtime.projection = currentProjection;
    }

    // Proof context
    if (typeof getProofContext === 'function') {
        const proofCtx = getProofContext();
        if (proofCtx) {
            runtime.proof = proofCtx;
        }
    }

    // The code executing now: the tutor can quote and point at the line, not just read its number off the trace.
    if (typeof window.algebenchGetActiveCode === 'function') {
        try {
            const code = window.algebenchGetActiveCode();
            if (code) runtime.activeCode = code;
            // The reader fixed how walk-throughs use the code (Code ⚙): the agent's own choice gives way to it.
            // Told whenever there is code to point at (a file open, even when nothing of it runs here).
            const fixed = presentCodeSetting();
            if ((code || presenterHasCode()) && fixed !== 'auto') runtime.presenterCode = fixed;
        } catch (e) {
            console.warn('[chat] failed to read the active code:', e);
        }
    }

    // Semantic-graph dock context (issue #124)
    if (typeof window.algebenchGetGraphPanelState === 'function') {
        try {
            const gp = window.algebenchGetGraphPanelState();
            if (gp) runtime.graphPanel = gp;
        } catch (e) {
            console.warn('[chat] failed to read graph panel state:', e);
        }
    }

    // Knowledge Graph — the view the learner last explored, kept after the
    // explorer closes (`open: false`) so the tutor still knows what was studied.
    if (typeof window.algebenchGetKnowledgeGraphState === 'function') {
        try {
            const kg = window.algebenchGetKnowledgeGraphState();
            if (kg) runtime.knowledgeGraph = kg;
        } catch (e) {
            console.warn('[chat] failed to read knowledge graph state:', e);
        }
    }

    // Code derivations: what leaves the code in hand, the lesson's whole derivation graph, and the one open with its
    // step — so "let's optimize this" resolves to an authored derivation and the tutor never invents one.
    try {
        const v = codeView();
        const cd = derivationContext((typeof lessonSpec !== 'undefined' ? lessonSpec : null) as LessonFormat | null, v ? {file: v.file.id, from: v.from, to: v.to} : null, activeDerivation());
        if (cd) runtime.codeDerivations = cd;
    } catch (e) {
        console.warn('[chat] failed to read code derivations:', e);
    }

    // Structure diagrams: one on screen goes in whole, so the tutor can answer about it; one that isn't is only
    // named, so the tutor can say where to open it rather than describe what the learner can't see.
    try {
        const st = structureContext();
        if (st) runtime.structure = st;
    } catch (e) {
        console.warn('[chat] failed to read the structure diagrams:', e);
    }

    // Animation cards on screen: each in words (its steps, where it is, what it draws now), so the tutor can talk
    // about what the learner is watching.
    try {
        const an = animationsContext();
        if (an.length) runtime.animations = an;
    } catch (e) {
        console.warn('[chat] failed to read the animations:', e);
    }

    // The active notebook's working context, compact (no diagrams, no frames): rebuilt for every request from the
    // notebook itself, never kept in the chat's history.
    try {
        const nb = notebookContext();
        if (nb) runtime.notebook = nb;
    } catch (e) {
        console.warn('[chat] failed to read the notebook:', e);
    }

    // Which surface did the user last touch? Disambiguates dock visibility
    // from actual user attention (issue #124 follow-up).
    if (_lastFocusedSurface) {
        runtime.lastFocusedSurface = _lastFocusedSurface;
    }

    // High-level "what is the user actually seeing right now?" — composed
    // from the dock tab (main viewport), the right-panel tab, and the
    // proof-panel toggle. Gives the agent a one-glance summary it can use
    // for both the welcome message and contextual replies.
    // Examples:
    //   ['scene', 'doc']
    //   ['scene', 'chat', 'proof']
    //   ['semantic graph', 'chat', 'proof']
    const viewing: string[] = [];
    const graphActive = runtime.graphPanel && runtime.graphPanel.open;
    viewing.push(graphActive ? 'semantic graph' : 'scene');
    if (runtime.activeTab === 'chat') {
        viewing.push('chat');
        const proofPanel = document.getElementById('proof-panel');
        if (proofPanel && !proofPanel.classList.contains('hidden')) {
            viewing.push('proof');
        }
    } else if (runtime.activeTab === 'doc') {
        viewing.push('doc');
    }
    if (runtime.knowledgeGraph?.open) viewing.push(`knowledge graph (${runtime.knowledgeGraph.presentation})`);
    runtime.userViewing = viewing;

    // Guided-tour ("Coach") state so the agent can answer questions about it
    // and decide whether/how to drive it via the control_coach tool.
    try {
        const coachEngine = window.AlgeBenchCoach && window.AlgeBenchCoach.engine;
        if (coachEngine && typeof coachEngine.status === 'function') {
            runtime.coach = coachEngine.status();
        }
    } catch {}

    // The Learning Mode and its scope, as the app holds them (the pill shows the same): authoritative for the tutor over the history.
    runtime.learningMode = learningModeContext(learningSession());

    // Activity Chat: the learning plan being walked, read afresh, so it is always the step the learner is on now.
    try {
        const plan = activitySource().context();
        if (plan) runtime.activityChat = plan;
        const listed = new Set(plan?.activity?.visuals?.map(v => v.id));
        const made = generatedVisuals().filter(v => !listed.has(v.id)).slice(-12).map(({ id, kind, content }) => ({ id, kind, title: String(content.title ?? kind).slice(0, 160) }));
        if (made.length) runtime.visualsMade = made;
    } catch (e) {
        console.warn('[chat] failed to read the learning plan:', e);
    }

    // The presenter switch: on, the agent answers questions about the view with present_walkthrough.
    if (presenterOn()) (runtime as Record<string, unknown>).presenter = true;
    // The presenter's style, the learner's words on top of its character (not while a contributor stands in for it).
    const manner = presenterStyleNow();
    if (manner) (runtime as Record<string, unknown>).presenterStyle = manner;
    // The AI contributors invited into the session, muted ones included (they are there, silent): the server builds the
    // prompt's Session Contributors section from them, with their roles' instructions (backend/chat_contributors.py).
    const session = participants();
    if (session.length) {
        const label = (id: string) => window.GeminiVoiceCharacterSelector?.CHARACTER_OPTIONS.find(o => o.id === id)?.label;
        // The presenter muted: the first unmuted contributor presents in its place (`presenting`), as the main AI.
        const standIn = lead(session);
        (runtime as Record<string, unknown>).sessionContributors = session.map(p => ({id: p.id, role: p.role, name: p.name,
            character: String(label(p.character) ?? p.character), muted: !!p.muted, ...(p.style ? {style: p.style} : {}), ...(p.id === standIn?.id ? {presenting: true} : {})}));
    }

    ctx.runtime = runtime;
    return ctx;
}

window.algebenchBuildChatContext = buildChatContext;
// Inviting, removing, muting: the next prompt says so, and the CTX inspector shows it now.
window.addEventListener('algebench:participants', () => window.algebenchRefreshPromptContext?.('participants'));

// ---- A reply in several voices ----

/** The reply's steps (`[{say, speaker}]`, as the server split its speaker markers), as lines with who says them:
 *  only contributors in the session and unmuted (the server checked too; one may have left meanwhile). The presenter
 *  muted, the main AI's lines (a reply without markers is one) are the lead's, who stands in for it. Null when no
 *  contributor speaks: the reply is the main AI's alone, as before. */
function replySegments(steps: unknown, text: string): ReplySegment[] | null {
    const cast = participants(), standIn = lead(cast);
    if (!Array.isArray(steps)) return standIn && text.trim() ? [{ say: text.trim(), who: standIn, lead: true }] : null;
    const out: ReplySegment[] = [];
    for (const s of steps as { say?: unknown; speaker?: unknown }[]) {
        const say = typeof s?.say === 'string' ? extractInlineToolCalls(s.say).text.trim() : '';
        if (!say) continue;
        const id = typeof s.speaker === 'string' ? s.speaker : '';
        const who = id ? speakerOf(id, cast) : null;
        if (id && (!who || who.muted)) continue;
        out.push(who || !standIn ? { say, who } : { say, who: standIn, lead: true });
    }
    return out.some(s => s.who) ? out : null;
}

/** A reply in several voices as the history keeps it: with its speaker markers, so the next turns know who said
 *  what (the format the model writes them in). */
function markedText(segs: ReplySegment[]): string {
    return segs.map((s, i) => s.who && !s.lead ? `[SPEAKER: ${s.who.id}]\n${s.say}` : i ? `[SPEAKER: main]\n${s.say}` : s.say).join('\n\n');
}

/** The reply's lines in its bubble: the main AI's as any reply, a contributor's tagged with its name, in its colour. */
function renderSegments(body: HTMLElement, segs: ReplySegment[]): void {
    body.replaceChildren(...segs.map(s => {
        const line = document.createElement('div');
        line.className = 'chat-seg';
        if (s.who) {
            line.classList.add('chat-seg-guest');
            line.style.setProperty('--speaker-hue', String(s.who.hue));
            line.append(speakerTag(s.who));
        }
        const text = document.createElement('div');
        text.className = 'chat-seg-text';
        text.innerHTML = renderMarkdown(s.say, { untrusted: true });
        line.append(text);
        return line;
    }));
    body.dataset.markdown = stripGlossaryMarkers(segs.map(s => s.say).join('\n\n'));
}

// ----- Tab Switching -----
function switchPanelTab(tabName: string): void {
    // Update tab buttons
    document.querySelectorAll<HTMLElement>('.panel-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    // Update tab content
    document.querySelectorAll('.tab-content').forEach(el => {
        el.classList.toggle('active', el.id === 'tab-' + tabName);
    });
    // Deeplink sync: which right-panel tab (Doc/Chat) is open is shareable.
    try { window.dispatchEvent(new CustomEvent('algebench:panelchange')); } catch (_) { /* ignore */ }
    // Focus input and greet only when chat history is empty
    if (tabName === 'chat') {
        if (typeof refreshProofPanel === 'function') refreshProofPanel();
        const input = document.getElementById('chat-input');
        if (input) setTimeout(() => input.focus(), 50);
        if (chatAvailable && !welcomeInFlight && !shouldSkipWelcome()) {
            // Wait a moment, then greet only if nothing else has started: a message, a reply, speech, narration,
            // typing in the box, or leaving the Chat tab (welcomeStillWanted).
            setTimeout(() => {
                if (!welcomeInFlight && !shouldSkipWelcome() && welcomeStillWanted()) sendWelcomeMessage();
            }, WELCOME_DELAY_MS);
        }
    }
}

// ----- UI Setup -----
function setupChat(): void {
    restoreLearningMode();
    // Check availability and show/hide tab bar
    fetch('/api/chat/available')
        .then(r => r.json())
        .then((data: { available: boolean }) => {
            chatAvailable = data.available;
            announceChatAvailability();
            if (!chatAvailable) {
                const msg = document.getElementById('chat-unavailable-msg');
                const tab = document.getElementById('tab-chat');
                if (msg) msg.classList.remove('hidden');
                if (tab) tab.classList.add('unavailable');
            }
        })
        .catch(() => {
            chatAvailable = false;
            announceChatAvailability();
            const msg = document.getElementById('chat-unavailable-msg');
            const tab = document.getElementById('tab-chat');
            if (msg) msg.classList.remove('hidden');
            if (tab) tab.classList.add('unavailable');
        });

    // Tab click handlers
    document.querySelectorAll<HTMLElement>('.panel-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            switchPanelTab(btn.dataset.tab!);
        });
    });

    // 'C' keyboard shortcut — open panel on Chat tab
    document.addEventListener('keydown', (e) => {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        if (e.key === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const panel = document.getElementById('explanation-panel')!;
            const toggle = document.getElementById('explain-toggle')!;
            const handle = document.getElementById('panel-resize-handle')!;
            // Open panel if hidden
            if (panel.classList.contains('hidden')) {
                panel.classList.remove('hidden');
                handle.style.display = 'block';
                toggle.style.display = 'block';
                toggle.classList.add('active');
                setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
            }
            switchPanelTab('chat');
        }
    });

    const input = document.getElementById('chat-input') as HTMLTextAreaElement;
    const sendBtn = document.getElementById('chat-send')!;
    initChatTtsControls();

    // Send on Enter (Shift+Enter for newline)
    input.addEventListener('keydown', (e) => {
        // Esc stops the reply being waited for and the voice. (A walk-through ends on Esc by itself: presenter.ts.)
        if (e.key === 'Escape' && !e.isComposing) { if (stopReplyAndVoice()) e.preventDefault(); return; }
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault();sendNow(); }
    });
    // Sending cuts in, as Esc would: the reply still coming and the voice stop, and the new question goes once the
    // stopped turn has wound down (the sender queues it behind it).
    const sendNow = () => {
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        input.style.height = 'auto';
        stopReplyAndVoice();
        sendTyped(text);
    };

    // An Ask-AI ⌘-click: the short question goes in the box, to edit; its details wait to go with it. Emptying the
    // box drops them.
    window.algebenchStageAsk = (display: string, details: string) => {
        stagedAsk = { details };
        input.value = display;input.focus();input.dispatchEvent(new Event('input'));
    };
    input.addEventListener('input', () => { if (!input.value.trim()) stagedAsk = null; });

    // Auto-resize textarea
    input.addEventListener('input', () => {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    });

    sendBtn.addEventListener('click', sendNow);
}

function initChatTtsControls(): void {
    const lib = window.GeminiVoiceCharacterSelector;
    if (!lib) return;

    const characterBtn = document.getElementById('chatCharacterBtn');
    const characterPalette = document.getElementById('chatCharacterPalette');
    const characterSearch = document.getElementById('chatCharacterSearch');
    const characterList = document.getElementById('chatCharacterList');
    const characterBackdrop = document.getElementById('chatCharacterBackdrop');
    const voiceSelect = document.getElementById('chatVoiceSelect') as HTMLSelectElement | null;
    if (!characterBtn || !characterPalette || !characterSearch || !characterList || !characterBackdrop || !voiceSelect) {
        return;
    }

    // Keep overlay UI outside the panel's stacking/overflow context so it can
    // position globally and never be clipped by the right-side panel.
    if (characterPalette.parentElement !== document.body) {
        document.body.appendChild(characterPalette);
    }
    if (characterBackdrop.parentElement !== document.body) {
        document.body.appendChild(characterBackdrop);
    }

    selectedTtsVoice = lib.setupVoiceSelect(voiceSelect, {
        includeSystem: false,
        storageKey: 'algebenchTtsVoice',
        defaultValue: DEFAULT_TTS_VOICE
    });

    ttsCharacterPicker = new lib.CharacterPicker({
        buttonEl: characterBtn,
        paletteEl: characterPalette,
        searchEl: characterSearch,
        listEl: characterList,
        backdropEl: characterBackdrop,
        options: lib.CHARACTER_OPTIONS,
        groupMap: lib.CHARACTER_GROUPS,
        groupOrder: lib.CHARACTER_GROUP_ORDER,
        storageKey: 'algebenchTtsCharacter',
        recentsKey: 'algebenchTtsCharacterRecents',
        defaultId: DEFAULT_TTS_CHARACTER,
        hotkey: 'k',
        onChange: (characterId) => {
            selectedTtsCharacter = characterId;
            const opt = lib.CHARACTER_OPTIONS.find(o => o.id === characterId);
            if (opt && opt.defaultVoice && voiceSelect) {
                voiceSelect.value = opt.defaultVoice;
                selectedTtsVoice = opt.defaultVoice;
                localStorage.setItem('algebenchTtsVoice', opt.defaultVoice);
            }
            window.dispatchEvent(new CustomEvent('algebench:presenter'));
        }
    });
    selectedTtsCharacter = ttsCharacterPicker.init();

    voiceSelect.addEventListener('change', () => {
        selectedTtsVoice = voiceSelect.value || DEFAULT_TTS_VOICE;
    });

    const ttsModeSelect = document.getElementById('chatTtsModeSelect') as HTMLSelectElement | null;
    if (ttsModeSelect) {
        selectedTtsMode = localStorage.getItem('algebenchTtsMode') || 'read';
        ttsModeSelect.value = selectedTtsMode;
        ttsModeSelect.addEventListener('change', () => {
            selectedTtsMode = ttsModeSelect.value;
            localStorage.setItem('algebenchTtsMode', selectedTtsMode);
        });
    }

    // The presenter's voice, for the session strip's Presenter settings: the same controls, set as if changed by hand.
    const presenterChanged = () => window.dispatchEvent(new CustomEvent('algebench:presenter'));
    voiceSelect.addEventListener('change', presenterChanged);
    ttsModeSelect?.addEventListener('change', presenterChanged);
    window.algebenchPresenterVoice = {
        get: () => ({ character: selectedTtsCharacter || DEFAULT_TTS_CHARACTER, voice: selectedTtsVoice || DEFAULT_TTS_VOICE,
            mode: (['read', 'perform', 'silent'].includes(selectedTtsMode) ? selectedTtsMode : 'read') as SpeechVoice['mode'],
            style: presenterStyle() }),
        set: (v: SpeechVoice) => {
            // The character first: it brings its own voice, which the given one then replaces.
            if (v.character && v.character !== selectedTtsCharacter) ttsCharacterPicker?.setValue(v.character);
            if (v.voice) { voiceSelect.value = v.voice; voiceSelect.dispatchEvent(new Event('change')); }
            if (ttsModeSelect && v.mode) { ttsModeSelect.value = v.mode; ttsModeSelect.dispatchEvent(new Event('change')); }
            if (v.style !== undefined) { setPresenterStyle(v.style); window.algebenchRefreshPromptContext?.('presenter'); }
            presenterChanged();
        },
    };
}

// ----- Message Sending -----
/**
 * Run one `build_scene` tool call: assemble, ask the expert, apply, navigate.
 *
 * Returns the assistant text that must join `chatHistory`, or '' when there is
 * nothing to record. The CALLER pushes it, after the agent's own reply — order
 * matters. A clarifying question is recovered next turn by pairing an assistant
 * turn ending in '?' with the user's next turn, so a question filed BEFORE the
 * agent's reply has that reply sitting between it and the answer, the pair is
 * never made, and the expert asks the same question forever.
 */
async function runBuildSceneTool(tc: AlgeBenchChatToolCall): Promise<string> {
    const args = (tc.args || {}) as BuildSceneToolArgs;

    let body;
    try {
        body = buildSceneRequestFromToolCall(
            args,
            (typeof lessonSpec !== 'undefined' && lessonSpec ? lessonSpec : null) as never,
            chatHistory,
            memoryRefs(),
        );
    } catch (e) {
        // An impossible ask — an empty intent, or a replace naming a scene that
        // is not there. Local, so say so locally rather than spend a request.
        const why = e instanceof Error ? e.message : String(e);
        console.warn('build_scene: not sent —', why);
        const said = `I couldn't build that: ${why}`;
        addChatMessage('assistant', said);
        // RETURNED, not just shown. The caller files it into `chatHistory`, so
        // the agent knows what the reader was told and can act on it. Returning
        // '' here left the agent believing its build was still in flight.
        return said;
    }

    console.log('%c🎬 build_scene:', 'color: #ffaa00; font-weight: bold',
        body.op, 'at index', body.sceneIndex, '|', body.intent.slice(0, 120));

    // Promote a displayed single scene into a lesson wrapper if there isn't one
    // yet, so the very first build has somewhere to land.
    const { lesson, bootstrap } = ensureLessonFormat(
        (typeof lessonSpec !== 'undefined' && lessonSpec ? lessonSpec : null) as never,
        (typeof currentSpec !== 'undefined' && currentSpec ? currentSpec : null) as never,
    );
    const target = body.sceneIndex;

    // Reserve the slot BEFORE the request, and navigate to it. A build takes tens
    // of seconds; without this the whole interval looks like nothing happening,
    // because the only evidence is a chat bubble that arrives when it is over.
    // A replace needs no placeholder — the user is already looking at the scene
    // being rebuilt, and emptying it would hide what they are comparing against.
    const placeholder = body.op === 'insert' ? placeholderScene(body.intent) : null;
    let reserveFailure = '';
    if (placeholder) {
        try {
            applyBuildOps(lesson, [reserveOp(target, placeholder)]);
        } catch (e) {
            console.error('build_scene: could not reserve a slot', e);
            reserveFailure = `I couldn't make room for that scene: ${String(e)}`;
            addChatMessage('assistant', reserveFailure);
        }
    }
    if (reserveFailure) return reserveFailure;
    lessonSpec = lesson as never;
    // Bootstrapping made the displayed scene into scenes[0]; navigation still
    // thinks it is showing a standalone spec, so `navigateTo` would see no scene
    // change and refuse to move.
    if (bootstrap.bootstrapped && bootstrap.promotedScene) {
        currentSceneIndex = 0;
        currentStepIndex = -1;
    }
    showBuiltScene(lesson, target, -1);
    const hidePill = showBuildPill(body.op === 'replace' ? 'Rebuilding scene…' : 'Building scene…');

    /**
     * Leave the reason WHERE THE SCENE WOULD HAVE BEEN.
     *
     * A failed build used to release its slot: the scene vanished from the tree,
     * one sentence went past in chat, and there was nothing left to inspect. The
     * expert's reason names the element and the field it objected to, which is
     * the most useful thing it produces when it cannot build — so the slot
     * becomes a report the reader can navigate to and read at their own pace,
     * and delete like any other scene.
     *
     * Returns false when there was no slot to convert — a `replace`, which
     * reserves nothing because the reader is already looking at the scene being
     * rebuilt, and which leaves that scene untouched on failure.
     */
    const reportFailure = (reason: string): boolean => {
        if (!placeholder) return false;
        const at = slotIndex(lesson.scenes, placeholder);
        if (at < 0) return false;          // the reader deleted it mid-build
        try {
            applyBuildOps(lesson, [{
                op: 'replace', kind: 'scene',
                at: { index: at, id: (placeholder as { id?: string }).id },
                node: failedScene(body.intent, reason),
            } as BuildOp]);
        } catch (e) {
            console.error('build_scene: could not report the failure in place', e);
            return false;
        }
        showBuiltScene(lesson, at, -1);
        return true;
    };

    /** Undo the reservation, for outcomes that are not failures. */
    const release = (): void => {
        if (!placeholder) return;
        // By identity, not by the index it was reserved at: the lesson can move
        // during a build, and deleting index `target` blind would remove whatever
        // scene had shifted into it.
        const at = releaseOp(slotIndex(lesson.scenes, placeholder), placeholder);
        if (!at) return;
        try {
            applyBuildOps(lesson, [at]);
            showBuiltScene(lesson, Math.max(0, (at.at.index ?? 1) - 1), -1);
        } catch (e) {
            console.error('build_scene: could not release the reserved slot', e);
        }
    };

    let reply: unknown;
    try {
        reply = await invokeExpert('build_scene', body, { timeoutMs: BUILD_SCENE_TIMEOUT_MS });
    } catch (e) {
        hidePill();
        const msg = e instanceof ExpertError
            ? e.message
            : 'The scene builder could not be reached.';
        console.error('build_scene: request failed', e);
        reportFailure(msg);
        addChatMessage('assistant', msg);
        return msg;
    }
    hidePill();

    const outcome = interpretBuildSceneReply(reply);

    if (outcome.kind === 'passthrough') {
        // The expert read the intent as conversation, not a build. The agent has
        // already told the user it was building something, so silence would leave
        // them waiting for a scene that is never coming.
        console.log('build_scene: not a build → chat');
        release();
        const said = 'That reads more like a question than a scene to build — tell me what should be '
            + 'visible and I\'ll build it.';
        addChatMessage('assistant', said);
        return said;
    }

    if (outcome.kind === 'question') {
        console.log('build_scene: asking —', outcome.question);
        release();
        addChatMessage('assistant', outcome.question);
        return outcome.question;
    }

    if (outcome.kind === 'refused') {
        console.warn('build_scene: refused —', outcome.reason);
        // The reason stays in the lesson AND goes to the agent: it is filed as an
        // assistant turn by the caller, so the next turn can act on what the
        // expert objected to rather than guessing why nothing appeared.
        reportFailure(outcome.reason);
        const said = `I couldn't build that: ${outcome.reason}`;
        addChatMessage('assistant', said);
        return said;
    }

    const { ops, summary } = outcome.result;
    // The expert answers the request it was SENT — for an insert, "insert at N".
    // Applying that verbatim on top of the reserved slot would leave two scenes.
    const at = placeholder ? slotIndex(lesson.scenes, placeholder) : -1;
    const landed = placeholder ? ops.map((op) => landOnSlot(op, placeholder, at)) : ops;
    try {
        applyBuildOps(lesson, landed);
    } catch (e) {
        // A stale or malformed op. `applyBuildOps` is all-or-nothing, so the
        // lesson is as it was before this call — including the placeholder,
        // which still has to come out.
        const why = e instanceof PlacementError ? e.message : String(e);
        console.error('build_scene: could not apply', e);
        const said = `The scene was built but wouldn't fit the lesson: ${why}`;
        reportFailure(said);
        addChatMessage('assistant', said);
        return said;
    }

    showBuiltScene(lesson, landed[0]!.at.index ?? target);
    console.log('%c🎬 build_scene complete', 'color: #44ff44; font-weight: bold', summary);
    addChatMessage('assistant', summary);
    return summary;
}

/**
 * Agent-memory KEYS and their shapes — never their values.
 *
 * `MemoryRef` is `extra="forbid"` on the backend precisely so a ref carrying its
 * `value` is refused at the door: a computed 400-point array must not reach a
 * prompt. The builder only needs to know a key EXISTS and roughly what is in it
 * to reference one.
 *
 * Without this the field was always `[]` in the real client flow, so the whole
 * design was inert — the expert could never mention a stored value.
 */
function memoryRefs(): Array<{ key: string; shape: string }> {
    if (!memorySnapshot) return [];
    return Object.entries(memorySnapshot).map(([key, entry]) => ({
        key,
        shape: (entry && typeof entry.summary === 'string') ? entry.summary : '',
    }));
}

/**
 * Rebuild the scene tree and put the user on scene `index`.
 *
 * `step` defaults to "whichever step carries the sliders", because a scene whose
 * interactive part IS the point renders inert at its root view. Pass an explicit
 * step for the placeholder, which has none.
 */
function showBuiltScene(lesson: { scenes: unknown[] }, index: number, step?: number): void {
    stampBuilt(lesson);
    const scene = lesson.scenes[index] as
        { steps?: Array<{ sliders?: unknown[]; add?: unknown[] }> } | undefined;
    const targetStep = step !== undefined ? step : landingStep(scene);
    try {
        if (typeof buildSceneTree === 'function') buildSceneTree(lessonSpec!);
        if (typeof updateDockVisibility === 'function') updateDockVisibility();
        // `navigateTo` re-renders only on a CHANGE of position, and a build
        // replaces the scene the user is already standing on — the placeholder.
        // Without forgetting where we are it no-ops, and the finished scene sits
        // in the lesson behind a viewport still captioned "Building…".
        if (index === currentSceneIndex) currentSceneIndex = -1;
        if (typeof navigateTo === 'function') navigateTo(index, targetStep);
        // A placeholder and a failure report both have NO elements, and
        // `loadScene` reads "no elements" as "no scene loaded" — so the viewport
        // tells the reader to drag & drop a JSON file across the very message
        // explaining why their build failed. Any later navigation calls
        // `loadScene` again, which re-decides this correctly.
        if (isPlaceholder(lesson.scenes[index])) {
            const empty = document.getElementById('empty-state');
            if (empty) empty.style.display = 'none';
        }
        if (typeof window.algebenchEnsureSceneVisible === 'function') window.algebenchEnsureSceneVisible();
    } catch (e) {
        // The scene IS in the lesson; only the view failed to follow it there.
        console.error('build_scene: navigation/render failed:', e);
    }
}

/**
 * Send one chat turn. Single-flight (chat-flight.ts): mid-turn, a visible ask
 * is queued and a silent one is turned away with `false`.
 */
const sendChatMessage = singleFlightSender(() => chatSending, _sendTurn);

// The automatic turn in flight (silent, not asked by the learner): a narration, a welcome. It can be dropped.
let autoTurnAbort: AbortController | null = null;
// The turn the learner started, while its reply is awaited.
let turnAbort: AbortController | null = null;
window.algebenchCancelAutoTurn = () => autoTurnAbort?.abort();

/** `replay`: an earlier question asked again (see _sendTurn), whose reply mustn't change the app's modes.
 *  `presents`: an automatic turn that may be a walk-through (the learning plan's guide), unlike a welcome or a narration. */
type TurnOptions = { silent: boolean; noTools: boolean; display?: string; typed?: boolean; asked?: boolean; replay?: boolean; teachNext?: boolean; presents?: boolean };
// The walk-through answering the last turn, while it plays.
let walkthroughPlaying: Promise<void> | null = null;
// Questions given a second turn of their own already: one left unanswered again is not asked a third time.
const answeredAgain = new Set<string>();

/**
 * One turn the learner sees. A question of theirs left unanswered before it (its walk-through was cut off before a
 * word, by narration or by this very ask) is answered first, in a turn of its own, and this one after it: asked
 * together, the tutor answers the older one and the new one is lost.
 */
async function _sendTurn(text: string, opts: TurnOptions): Promise<void> {
    if (opts.silent) return _runTurn(text, opts, false);
    // A walk-through just stopped before its first word leaves an empty reply behind for a moment: not an answer.
    if (!presenting()) while (chatHistory.length && chatHistory[chatHistory.length - 1]!.role === 'assistant' && !chatHistory[chatHistory.length - 1]!.text) chatHistory.pop();
    const pending = chatHistory[chatHistory.length - 1];
    const earlier = pending?.role === 'user' && pending.text ? pending.text : null;
    if (!earlier) return _runTurn(text, opts, false);
    chatHistory.pop();
    if (answeredAgain.has(earlier)) return _runTurn(text, opts, false);
    answeredAgain.add(earlier);
    // This question's bubble shows now; its place in the history comes after the earlier one's answer.
    setChatSending(true);
    learnerBubble(text, opts.display);
    chatHistory.pop();
    await _runTurn(earlier, { silent: false, noTools: false, replay: true }, true);
    setChatSending(true);
    if (walkthroughPlaying) await walkthroughPlaying.catch(() => undefined);
    return _runTurn(text, opts, true);
}

/** `shown`: the learner's bubble is already in the chat (the question is added to the history only). */
async function _runTurn(text: string, { silent, noTools, display, typed, asked, replay, teachNext: autoSegment, presents }: TurnOptions, shown: boolean): Promise<void> {
    // A turn of the learner's own (not narration, not Teach Mode's own next segment): what Teach Mode had pending waits.
    if (!autoSegment && (!silent || asked)) teachNext.learnerTurn();
    // The learner spoke: the tutor may again have turns of its own after the visuals it makes.
    if (!silent) { learnerTurns++;visualTurns = 0; }
    setChatSending(true);
    // The modes as this request finds them: a set_learning_mode in its reply only applies if the learner hasn't changed
    // them since (the pill's ×, a chip), and never from a replayed question's reply.
    let modesAt = replay ? -1 : chatModeVersion;
    // Does this reply deliver Teach Mode's next tour stop? Its own next-segment turn does, and so does the reply that
    // starts a tour; the learner's own question doesn't (the tour resumes where it was after it).
    let tourStop = !!autoSegment;
    // The concepts this reply showed in the graph (show_concept), in order: which tour stop it delivered.
    const conceptsShown: string[] = [];
    const abort = silent && !asked ? new AbortController() : null;
    autoTurnAbort = abort;
    // Every other turn can be dropped by the learner (Esc in the chat box).
    const dropped = abort ? null : new AbortController();
    turnAbort = dropped;
    if (!silent && shown) chatHistory.push({ role: 'user', text });
    else if (!silent) {
        learnerBubble(text, display);
        // The bubble shows `display`; the history the tutor reads keeps the full request.
        if (display) chatHistory[chatHistory.length - 1]!.text = text;
    }

    const loadingEl = addChatLoading();
    // A walk-through the agent asked for (present_walkthrough), played once its reply is in.
    let presentAfter: (() => Promise<void>) | null = null;
    // A lesson the tutor opened (open_lesson) loads asynchronously: what plays over the view waits for it, or the
    // load would cut the walk-through off before its first word.
    let lessonOpening: Promise<unknown> = Promise.resolve();
    // The interviewer closed the interview (the notebook tool's `assess`): assessed after the reply.
    let assessInterview = false;
    // Diagrams asked for (draw_diagram): each drawn after the reply, into a card of its own.
    const diagramsAfter: (() => Promise<void>)[] = [];
    // Visuals asked for (visuals): made or shown after the reply, all its calls together.
    const visualsAfter: VisualCall[] = [];
    const context = buildChatContext();
    // The presenter answers the learner's own questions: an automatic turn (a welcome, a narration) is never
    // turned into a walk-through. A silent Ask-AI the learner clicked (the code panel's prompts) is their own question.
    // So is the learning plan's guide (`presents`): the learner moved to the step to be shown it.
    if (silent && !asked && !presents && context.runtime) delete (context.runtime as Record<string, unknown>).presenter;

    // The lesson the conversation's earlier turns were in, when the learner has opened another since: a request that
    // doesn't name its topic ("explain it", "animate this") is about the lesson on screen now, not the earlier one.
    const lessonNow = (typeof lessonSpec !== 'undefined' ? lessonSpec?.title : '') ?? '';
    const earlier = (silent ? chatHistory : chatHistory.slice(0, -1)).some(h => h.text);
    if (context.runtime && earlier && turnLesson && lessonNow && turnLesson !== lessonNow) context.runtime.movedFromLesson = turnLesson;
    turnLesson = lessonNow;

    // Log on send
    console.log('%c🤖 Chat send: %c' + text.substring(0, 60),
        'color: #8888ff; font-weight: bold', 'color: #ccc');

    const payload = {
        message: text,
        // silent: user wasn't added to chatHistory, so don't slice
        // (A walk-through that hasn't said its first word yet is an empty turn: left out.)
        history: (silent ? chatHistory : chatHistory.slice(0, -1)).filter(h => h.text),
        context: context,
        ...(noTools ? { noTools: true } : {}),
        ...(typed ? { typed: true } : {}),
    };

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: (abort ?? dropped)!.signal,
        });

        loadingEl.remove();

        if (!res.ok) {
            const err: { detail?: unknown; error?: unknown } =
                await res.json().catch(() => ({ error: 'Request failed' }));
            // FastAPI HTTPException (e.g. 429 rate limit) returns `detail`;
            // the app's own errors use `error`. Surface whichever is present.
            // `detail` may be a non-string (e.g. 422 returns a list of dicts),
            // so coerce to a string before logging/rendering — otherwise
            // renderMarkdown/renderKaTeX would throw or print "[object Object]".
            const rawMsg = err.detail ?? err.error;
            const msg = typeof rawMsg === 'string'
                ? rawMsg
                : (rawMsg != null ? JSON.stringify(rawMsg) : '');
            console.error('%c🤖 Chat error: %c' + res.status + ' — ' + (msg || 'unknown'),
                'color: #ff4444; font-weight: bold', 'color: #ccc');
            addChatMessage('assistant', msg || 'Something went wrong. Please try again.');
            if (chatHistory.length && chatHistory[chatHistory.length - 1]!.role === 'user') chatHistory.pop();
            setChatSending(false);
            return;
        }

        const data: ChatApiResponse = await res.json();
        // A text-only turn never acts on the app, even if a reply carried tool calls.
        if (noTools) data.toolCalls = [];

        const tcNames = (data.toolCalls || []).map(tc => tc.name).join(', ');
        console.log('%c🤖 Chat response: %c' + data.response.length + ' chars' + (tcNames ? ' | tools: ' + tcNames : ''),
            'color: #88ff88; font-weight: bold', 'color: #ccc');

        // Log full tool call details
        if (data.toolCalls && data.toolCalls.length > 0) {
            for (const tc of data.toolCalls) {
                console.groupCollapsed('%c🔧 TOOL CALL: ' + tc.name, 'color: #ff8844; font-weight: bold');
                console.log('%cRequest rawArgs:', 'color: #aaa; font-weight: bold', tc.rawArgs || tc.args);
                console.log('%cRequest exec args:', 'color: #aaa; font-weight: bold', tc.args);
                console.log('%cResult:', 'color: #aaa; font-weight: bold', tc.result);
                console.groupEnd();
            }
        }

        // Store full chat history (system prompt + all messages + this response)
        if (data.debug) {
            const contents = data.debug.contents || [];
            // Append the model's response just like other messages in the history
            const modelParts: unknown[] = [{ text: data.response }];
            if (data.toolCalls && data.toolCalls.length > 0) {
                for (const tc of data.toolCalls) {
                    modelParts.push({ functionCall: { name: tc.name, args: tc.rawArgs || tc.args } });
                }
            }
            contents.push({ role: 'model', parts: modelParts });

            window.geminiChatHistory = {
                systemPrompt: data.debug.systemPrompt,
                contents: contents,
            };
            try { localStorage.setItem('geminiChatHistory', JSON.stringify(window.geminiChatHistory)); } catch(e) {}
            console.log('%c📋 geminiChatHistory: %c' + (window.geminiChatHistory.systemPrompt || '').length + ' char prompt, ' +
                contents.length + ' messages (window.geminiChatHistory)',
                'color: #ffaa44; font-weight: bold', 'color: #ccc');
        }

        // Render tool calls first, then the text response
        if (data.toolCalls && data.toolCalls.length > 0) {
            const messagesEl = document.getElementById('chat-messages')!;
            for (const tc of data.toolCalls) {
                messagesEl.appendChild(renderToolCallChip(tc));
            }
            messagesEl.scrollTop = messagesEl.scrollHeight;
        }

        let assistantMsg: ChatMessageElement | null = null;
        // The model sometimes writes set_preset_prompts into its text instead of calling it: honour the call
        // and keep the tag out of the reply everywhere — the bubble hides it, speech would read it, and left
        // in the history the model would copy it into later replies.
        const reply = extractInlineToolCalls(data.response ?? '');
        for (const call of reply.calls) {
            if (call.name === 'set_preset_prompts' && Array.isArray(call.args.prompts)) setPresetPrompts(call.args.prompts.filter((p): p is string => typeof p === 'string'));
        }
        // Answered by a walk-through (present_walkthrough): the walk-through is the answer, so the agent's own
        // words aren't shown or spoken before it (they would say the same thing twice).
        const presenting = (data.toolCalls ?? []).some(tc => tc.name === 'present_walkthrough');
        // Invited contributors spoke too: the reply's lines, each in its speaker's name and voice.
        const segments = presenting ? null : replySegments(data.steps, reply.text);
        if (reply.text && !presenting) assistantMsg = addChatMessage('assistant', reply.text);
        if (assistantMsg && segments) {
            renderSegments((assistantMsg.querySelector('.msg-body') ?? assistantMsg) as HTMLElement, segments);
            assistantMsg._segments = segments;
        }

        // What a client-executed builder SAID, to be filed after the agent's own
        // reply so the thread reads in the order the user saw it.
        const builderTurns: string[] = [];

        // Execute tool calls client-side
        if (data.toolCalls && data.toolCalls.length > 0) {
            for (const tc of data.toolCalls) {
                if (tc.name === 'navigate_to') {
                    // Agent uses 1-based scenes, 1-based steps (0=root)
                    const agentScene = Math.round(Number(tc.args.scene) || 1);
                    const agentStep = tc.args.step !== undefined ? Math.round(Number(tc.args.step)) : 0;
                    // Internal uses 0-based scenes, -1=root for steps
                    const internalScene = agentScene - 1;
                    const internalStep = agentStep - 1;
                    const totalScenes = (typeof lessonSpec !== 'undefined' && lessonSpec && lessonSpec.scenes) ? lessonSpec.scenes.length : 0;
                    const beforeScene = currentSceneIndex;
                    const beforeStep = currentStepIndex;
                    console.log('%c📍 navigate_to: %cagent: scene=' + agentScene + ' step=' + agentStep +
                        ' → internal: scene=' + internalScene + ' step=' + internalStep +
                        ' | before: scene=' + (beforeScene + 1) + ' step=' + (beforeStep + 1) +
                        ' | totalScenes=' + totalScenes,
                        'color: #ff8844; font-weight: bold', 'color: #ccc');
                    if (internalScene < 0 || internalScene >= totalScenes) {
                        console.error('📍 navigate_to REJECTED: scene ' + agentScene + ' out of bounds (1-' + totalScenes + ')');
                    } else if (typeof navigateTo === 'function') {
                        navigateTo(internalScene, internalStep);
                        // Surface the scene the agent moved to: if the user is on the
                        // full-screen Math view, switch back to Scenes (unless split).
                        if (typeof window.algebenchEnsureSceneVisible === 'function') window.algebenchEnsureSceneVisible();
                        console.log('%c📍 navigate_to result: %cnow at scene ' + (currentSceneIndex + 1) + ' step ' + (currentStepIndex + 1) +
                            (currentSceneIndex === beforeScene && currentStepIndex === beforeStep ? ' ⚠️ NO CHANGE' : ''),
                            'color: #ff8844; font-weight: bold', 'color: #ccc');
                    }
                } else if (tc.name === 'set_camera') {
                    const viewName = tc.args.view;
                    // If a named view is specified, use it directly
                    if (viewName && typeof CAMERA_VIEWS !== 'undefined') {
                        const key = viewName.toLowerCase().replace(/\s+/g, '-');
                        if (CAMERA_VIEWS[key]) {
                            animateCamera(key, 800);
                        } else {
                            // Follow-cam and expr-camera views aren't in CAMERA_VIEWS;
                            // activate them by clicking the matching camera button.
                            const btn = findCamButton(key);
                            if (btn) btn.click();
                        }
                    } else if (tc.args.position || tc.args.target) {
                        const tgt = (tc.args.target as number[] | undefined) || [0, 0, 0];
                        let pos = tc.args.position as number[] | undefined;
                        const zoom = tc.args.zoom;
                        if (!pos && typeof camera !== 'undefined' && typeof controls !== 'undefined'
                            && typeof worldCameraToData === 'function') {
                            // Target-only: keep current camera offset, re-aim at new target
                            const curPosData = worldCameraToData([camera!.position.x, camera!.position.y, camera!.position.z]);
                            const curTgtData = worldCameraToData([controls!.target.x, controls!.target.y, controls!.target.z]);
                            pos = [
                                tgt[0]! + (curPosData[0]! - curTgtData[0]!),
                                tgt[1]! + (curPosData[1]! - curTgtData[1]!),
                                tgt[2]! + (curPosData[2]! - curTgtData[2]!),
                            ];
                        } else if (!pos) {
                            pos = [tgt[0]!, tgt[1]! + 50, tgt[2]! + 50]; // fallback offset
                        }
                        if (pos) {
                            // Direction vector from target to requested position
                            const dx = pos[0]! - tgt[0]!, dy = pos[1]! - tgt[1]!, dz = pos[2]! - tgt[2]!;
                            const dirLen = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
                            if (zoom != null && zoom > 0) {
                                // Explicit zoom: scale the requested distance
                                const s = 1 / zoom;
                                pos = [tgt[0]! + dx * s, tgt[1]! + dy * s, tgt[2]! + dz * s];
                            }
                        }
                        if (typeof CAMERA_VIEWS !== 'undefined' && typeof animateCamera === 'function') {
                            // Convert data-space coords to world-space (same as view buttons)
                            const wPos = (typeof dataCameraToWorld === 'function') ? dataCameraToWorld(pos!) : pos!;
                            const wTgt = (typeof dataCameraToWorld === 'function') ? dataCameraToWorld(tgt) : tgt;
                            // Preserve the current up vector so orientation isn't flipped
                            const sceneUp = (typeof camera !== 'undefined' && camera)
                                ? [camera.up.x, camera.up.y, camera.up.z]
                                : [0, 1, 0];
                            CAMERA_VIEWS['__agent'] = { position: wPos, target: wTgt, up: sceneUp };
                            animateCamera('__agent', 800);
                        }
                    }
                } else if (tc.name === 'build_scene') {
                    // Client-executed, like derive_proof_animation: the browser
                    // calls the build_scene expert and applies the BuildOp it
                    // returns. Anything the builder SAYS is collected and filed
                    // after the agent's own reply — see runBuildSceneTool.
                    //
                    // Respect the server's own refusal, the same way the derive
                    // branch below does. A call with no `intent`, or a replace
                    // naming no scene, comes back `status: 'error'` — the model
                    // sees that and explains it in `data.response`, so building
                    // anyway would fail again locally and tell the reader twice,
                    // in two different wordings.
                    if (tc.result && tc.result.status === 'error') {
                        console.log('build_scene: skipped —', tc.result.error || 'refused by the server');
                    } else {
                        const said = await runBuildSceneTool(tc);
                        if (said) builderTurns.push(said);
                    }
                } else if (tc.name === 'set_sliders') {
                    const values = tc.args.values || {};
                    const promises = Object.entries(values).map(([id, target]) =>
                        typeof animateSlider === 'function'
                            ? animateSlider(id, parseFloat(String(target)), 800)
                            : Promise.resolve(false)
                    );
                    await Promise.all(promises);
                } else if (tc.name === 'set_preset_prompts') {
                    setPresetPrompts(tc.args.prompts || []);
                } else if (tc.name === 'set_info_overlay') {
                    if (tc.args.id) {
                        if (typeof addInfoOverlay === 'function')
                            addInfoOverlay(tc.args.id, tc.args.content || '', (tc.args.position as string | undefined) || 'top-left');
                    } else {
                        console.warn('set_info_overlay: tool call missing required `id`; dropping', { args: tc.args });
                    }
                } else if (tc.name === 'clear_info_overlays') {
                    if (typeof removeAllInfoOverlays === 'function') removeAllInfoOverlays();
                } else if (tc.name === 'navigate_proof') {
                    const proofStep = parseInt(String(tc.result?.step ?? tc.args?.step ?? 0));
                    // Agent uses 1-based, navigateProof uses 0-based (-1 = goal)
                    if (typeof navigateProof === 'function') navigateProof(proofStep - 1);
                } else if (tc.name === 'derive_proof_animation') {
                    // Initiate a client-side derivation, docked into the current
                    // step's graph (same as clicking a node's Derive button). The
                    // result lives on the graph, not in chat. Respect the server
                    // guard: a non-success result (e.g. needsGraph) means there's no
                    // graph to derive on — skip it; the agent relays the message.
                    if (tc.result && tc.result.status !== 'success') {
                        console.log('derive_proof_animation: skipped —', tc.result.error || 'not permitted');
                    } else if (typeof window.algebenchDeriveProof === 'function') {
                        window.algebenchDeriveProof(tc.args || {});
                    } else {
                        console.warn('derive_proof_animation: graph view not ready to derive');
                    }
                } else if (tc.name === 'present_walkthrough') {
                    // The agent chose to answer by presenting (the presenter switch is on): play the walk-through
                    // after this reply. What it says is the agent's reply in the history, filled in beat by beat as
                    // it plays, so a question asked during or after it reads it in place.
                    const question = String(tc.args?.question || text);
                    const codeMode = (v: unknown): CodeMode => v === 'with' || v === 'only' ? v : 'off';
                    presentAfter = async () => {
                        const turn: ChatHistoryEntry = { role: 'assistant', text: '' };
                        chatHistory.push(turn);
                        await lessonOpening;
                        return presentQuestion(question, { joinHistory: false, asked: text, code: codeMode(tc.args?.code), structure: codeMode(tc.args?.structure), onProgress: said => { turn.text = said; } }).then(said => {
                            if (said) { turn.text = said;offerPresentationChips(question, said);return; }
                            // No walk-through after all: the agent's own words, held back for it, are the answer.
                            // (Stopped before a word, said === null: the turn has moved past it, nothing to show.)
                            if (said === '' && reply.text) { addChatMessage('assistant', reply.text);turn.text = reply.text;return; }
                            const at = chatHistory.indexOf(turn);
                            if (at >= 0) chatHistory.splice(at, 1);
                        });
                    };
                } else if (tc.name === 'draw_diagram') {
                    const topic = String(tc.args?.topic || text), aboutCode = tc.args?.code === true, kind = String(tc.args?.diagram ?? '').trim();
                    // In a learning plan's visual activity, what is drawn goes where its other visuals are, not in a card.
                    if (activitySource().about()) visualsAfter.push({ action: 'create', kind: 'illustration', topic, diagram: kind, code: aboutCode });
                    else diagramsAfter.push(() => drawDiagramInChat(topic, aboutCode, kind));
                } else if (tc.name === 'visuals') {
                    const call = visualCall(tc.args as Record<string, unknown> | undefined);
                    if (call) visualsAfter.push(call);
                } else if (tc.name === 'finish_activity') {
                    // The tutor's reading of a learning plan's activity; going on is the learner's (Forward).
                    activitySource().finish(tc.args?.result, tc.args?.summary);
                } else if (tc.name === 'notebook') {
                    // The notebook's own operation, the one its buttons run (notebook/ops.ts): its result lands in the
                    // notebook, not in this reply.
                    // An interview closed: assessed once this exchange is part of its record (below).
                    if (tc.args?.action === 'assess') assessInterview = true;
                    else void runNotebookTool(tc.args ?? {});
                } else if (tc.name === 'set_learning_mode') {
                    // A Learning Mode started, switched or ended by the tutor (the learner asked for it): the pill follows.
                    if (modesAt === chatModeVersion) {
                        setLearningMode(learningModeOf(tc.args?.mode), learningSourceOf(tc.args?.source), typeof tc.args?.topic === 'string' ? tc.args.topic : undefined, tc.args?.plan);
                        modesAt = chatModeVersion;
                        // A tour started here: this reply gives its first stop.
                        tourStop = learningModeOf(tc.args?.mode) === 'teach';
                    }
                } else if (tc.name === 'record_quiz_answer') {
                    // The tutor judged an answer to its question: it counts toward the mastery of the concepts it tested.
                    const labels = Array.isArray(tc.args?.concepts) ? tc.args.concepts.filter((c: unknown): c is string => typeof c === 'string') : [];
                    // Only on a turn the learner sent: on one the app sent (a quiz asked again, a narration) there is no
                    // new answer, and a verdict there judges an old one again.
                    if (isQuizVerdict(tc.args?.verdict) && !asked && !silent) void recordChatQuiz(VERDICT_SCORES[tc.args.verdict], labels, ...quizExchange());
                } else if (tc.name === 'open_lesson') {
                    // The tutor goes to another lesson, where it shows the concept being taught (1-based scene; step 0 = base).
                    const scene = Math.max(1, Math.round(Number(tc.args?.scene) || 1));
                    const step = Math.max(0, Math.round(Number(tc.args?.step) || 0));
                    lessonOpening = Promise.resolve(window.algebenchKnowledgeGraph?.openLesson?.(String(tc.args?.lesson ?? ''), scene - 1, step - 1))
                        .catch((e: unknown) => console.warn('[chat] open_lesson failed:', e));
                } else if (tc.name === 'show_concept') {
                    // The tutor brings a concept (and those it relates to) into the learner's Knowledge Graph view.
                    const related = Array.isArray(tc.args?.related) ? tc.args.related.filter((r: unknown): r is string => typeof r === 'string') : [];
                    void window.algebenchKnowledgeGraph?.showConcept?.(String(tc.args?.concept ?? ''), related);
                    conceptsShown.push(String(tc.args?.concept ?? ''));
                    // The tutor moved the graph, not the learner: that stays inside the mode's scope.
                    if (noteShown(learningScope, String(tc.args?.concept ?? ''), related)) keepLearningMode();
                } else if (tc.name === 'set_language') {
                    // The user asked to talk in another language: the setting changes, and every request after
                    // this one (this reply's speech included) carries it.
                    if (typeof tc.args?.language === 'string') setLanguage(tc.args.language);
                } else if (tc.name === 'control_coach') {
                    // Drive the guided-tour "Coach": start/stop/reset/goto/next/prev/status.
                    const engine = window.AlgeBenchCoach && window.AlgeBenchCoach.engine;
                    if (engine && typeof engine.control === 'function') {
                        engine.control(tc.args?.action, { step: tc.args?.step });
                    } else {
                        console.warn('control_coach: coach engine not available');
                    }
                }
            }
        }

        // A walk-through files what it said as the reply (presentAfter), in place of the unshown text.
        if (!presentAfter) chatHistory.push({ role: 'assistant', text: segments ? markedText(segments) : reply.text });
        for (const said of builderTurns) chatHistory.push({ role: 'assistant', text: said });
        // An interview question open in the notebook: what the learner said, and the reply, are its record.
        if (!silent) void interviewTurn(display ?? text, presentAfter ? '' : segments ? markedText(segments) : reply.text, assessInterview).catch(e => console.warn('[chat] interview:', e));
        for (const draw of diagramsAfter) void draw().catch(e => console.warn('[chat] diagram failed:', e));
        if (visualsAfter.length) void visualsInChat(visualsAfter).catch(e => console.warn('[chat] visuals failed:', e));
        if (presentAfter) {
            const playing = presentAfter().catch(() => undefined);
            walkthroughPlaying = playing;
            void playing.then(() => { if (walkthroughPlaying === playing) walkthroughPlaying = null; });
        }

        while (chatHistory.length > CHAT_HISTORY_MAX) {
            chatHistory.shift();
        }
        checkChatMode();

        // Refresh memory status pill/popup if any memory tools were used
        const memToolNames = ['eval_math', 'mem_get', 'mem_set'];
        if ((data.toolCalls || []).some(tc => memToolNames.includes(tc.name))) {
            updateMemoryStatus();
        }

        // Speak via the message's own speaker controller so UI state stays in sync.
        // Silent mode: skip auto-speak; user can still click the speaker button (uses Read).
        // A reply in several voices plays its lines in order whatever the chat's mode: each contributor in its own delivery,
        // the main AI's lines unspoken while the chat is silent.
        if (assistantMsg && typeof assistantMsg._startSpeak === 'function' && data.response && (selectedTtsMode !== 'silent' || assistantMsg._segments) && !abort?.signal.aborted && !dropped?.signal.aborted) {
            assistantMsg._startSpeak({ auto: true });
        }
        if (typeof window.algebenchRefreshPromptContext === 'function') {
            window.algebenchRefreshPromptContext('chat-turn');
        }
        // A Teach Mode segment delivered: the next is asked for once it has been heard (or read, unspoken) and the
        // walk-through it started has played. Not after a turn the learner dropped.
        if (!abort?.signal.aborted && !dropped?.signal.aborted) {
            // The tour moves on after a stop: its own next-stop turn, the reply that started it, or a reply to the
            // learner that showed its next stop (they asked to go on).
            const teaching = chatMode?.id === LEARNING_MODE_INFO.teach.id;
            const wasDone = teaching && tourDone(learningScope);
            if (teaching && advanceTour(learningScope, conceptsShown, !tourStop)) keepLearningMode();
            const spoken = !!assistantMsg && selectedTtsMode !== 'silent';
            // The last stop given: one more segment closes the tour. After that close, the tour waits for the learner
            // (to pick the new tour it proposed, or ask).
            if (wasDone && !tourStop) teachNext.hold();
            else teachNext.segmentDone(spoken || presentAfter ? 0 : readingMs(reply.text));
        }

    } catch (err) {
        loadingEl.remove();
        // Dropped on purpose (playback paused): no reply, and no error to show.
        if (abort?.signal.aborted) { if (autoTurnAbort === abort) autoTurnAbort = null; setChatSending(false); return; }
        // Dropped by the learner (Esc): no reply and no error.
        if (dropped?.signal.aborted) {
            if (turnAbort === dropped) turnAbort = null;
            // Its bubble stays, but an unanswered question is not sent again with the next one.
            if (!silent && chatHistory.length && chatHistory[chatHistory.length - 1]!.role === 'user') chatHistory.pop();
            setChatSending(false); return;
        }
        console.error('%c🤖 Chat error: %c' + (err as Error), 'color: #ff4444; font-weight: bold', 'color: #ccc', err);
        const isNetwork = err instanceof TypeError && /fetch|network|connect/i.test(err.message);
        const msg = isNetwork
            ? 'Failed to reach AI service. Check your connection.'
            : 'Error processing response: ' + (err as Error).message;
        addChatMessage('assistant', msg);
        if (chatHistory.length && chatHistory[chatHistory.length - 1]!.role === 'user') chatHistory.pop();
    }

    if (autoTurnAbort === abort) autoTurnAbort = null;
    if (turnAbort === dropped) turnAbort = null;
    setChatSending(false);
}

/** Esc in the chat box: drop the reply being waited for and silence the voice. Says whether there was anything to stop. */
function stopReplyAndVoice(): boolean {
    // The learner stopping it: Teach Mode's lesson waits for them (the mode stays on).
    window.dispatchEvent(new CustomEvent('algebench:learnerstop'));
    const waiting = !!(turnAbort || autoTurnAbort), speaking = !!activeSpeakBtn || !!window.algebenchTTSActive?.();
    turnAbort?.abort(); autoTurnAbort?.abort();
    if (activeSpeakBtn) {
        const btn = activeSpeakBtn;
        if (btn._ttsLoadPoll) { clearInterval(btn._ttsLoadPoll); btn._ttsLoadPoll = null; }
        if (btn._ttsStatePoll) { clearInterval(btn._ttsStatePoll); btn._ttsStatePoll = null; }
        btn._setBtnState?.(null);
        activeSpeakBtn = null;
    }
    if (speaking) window.algebenchStopTTS?.();
    return waiting || speaking;
}

window.algebenchStopReply = stopReplyAndVoice;

window.algebenchSpeechVolume = (): number => {
    const p = _ensureTTSPlayer();
    return !p ? 0.5 : p.isMuted() ? 0 : p.getVolume();
};

/** Stop whatever is speaking, as the learner's word (the session strip's lit dot): a walk-through or a Type along
 *  turn ends (they stop on 'algebench:voice' from another owner), a reply being read aloud stops and its button
 *  resets, a silent participant's line stops holding the floor. A reply still being written is left to arrive. */
window.algebenchStopSpeech = function(): void {
    window.dispatchEvent(new CustomEvent('algebench:voice', {detail: {owner: 'learner'}}));
    if (activeSpeakBtn) {
        const btn = activeSpeakBtn;
        if (btn._ttsLoadPoll) { clearInterval(btn._ttsLoadPoll); btn._ttsLoadPoll = null; }
        if (btn._ttsStatePoll) { clearInterval(btn._ttsStatePoll); btn._ttsStatePoll = null; }
        btn._setBtnState?.(null);
        activeSpeakBtn = null;
    }
    silentUntil = 0;
    window.algebenchStopTTS?.();
    setSpeaking(null);
};

// ----- Message Rendering -----
const ICON_HIDDEN_PROMPT = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>';

/** A learner's bubble whose words stand for a longer request (a chip, a preset, a button): a small icon in it shows the
 *  request the tutor was sent, in small type, and hides it again. */
function showsHiddenPrompt(msg: HTMLElement, prompt: string): void {
    const body = msg.querySelector<HTMLElement>('.msg-body');
    if (!body) return;
    const btn = document.createElement('button');
    btn.type = 'button';btn.className = 'msg-hidden-prompt-btn';btn.innerHTML = ICON_HIDDEN_PROMPT;
    const TITLE = 'Show the full request the tutor was sent';
    btn.title = TITLE;btn.setAttribute('aria-label', TITLE);btn.setAttribute('aria-expanded', 'false');
    const full = document.createElement('div');
    full.className = 'msg-hidden-prompt';full.hidden = true;full.textContent = prompt;
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        full.hidden = !full.hidden;
        btn.setAttribute('aria-expanded', String(!full.hidden));
        btn.title = full.hidden ? TITLE : 'Hide the full request';
    });
    body.append(btn, full);
}

/** The learner's bubble: `display` when the request has words of its own to show, with the request behind an icon. */
function learnerBubble(text: string, display?: string): void {
    const bubble = addChatMessage('user', display ?? text);
    if (display && display.trim() !== text.trim()) showsHiddenPrompt(bubble, text);
}

function addChatMessage(role: string, content: string, toolCalls?: AlgeBenchChatToolCall[]): ChatMessageElement {
    const messagesEl = document.getElementById('chat-messages')!;
    const msgDiv = document.createElement('div') as ChatMessageElement;
    msgDiv.className = 'chat-msg ' + role;

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    const _icons = window.algebenchIcons;
    if (_icons) avatar.innerHTML = role === 'user' ? _icons.user : _icons.ai;
    else avatar.textContent = role === 'user' ? '👤' : '🤖';   // fallback
    msgDiv.appendChild(avatar);

    const body = document.createElement('div');
    body.className = 'msg-body';

    if (typeof renderKaTeX === 'function' && typeof renderMarkdown === 'function') {
        body.innerHTML = role === 'user'
            ? renderKaTeX(content, false)
            // An AI reply: it may echo text it was given (an imported plan's,
            // via the guide), so no raw HTML or script links from it render.
            : renderMarkdown(content, { untrusted: true });
    } else {
        body.textContent = content;
    }
    // Speech reads this source; markers are spoken as their plain text.
    body.dataset.markdown = stripGlossaryMarkers(content);
    msgDiv.appendChild(body);

    // Speak / pause / resume button (assistant messages only)
    if (role === 'assistant') {
        const SVG_SPEAKER = '<svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>';

        const speakBtn = document.createElement('button') as SpeakButton;
        speakBtn.className = 'msg-speak-btn';
        speakBtn.title = 'Read aloud';
        speakBtn.innerHTML = SVG_SPEAKER;

        const setBtnState = (state: SpeakBtnState) => {
            speakBtn.classList.remove('active', 'loading', 'idle');
            if (state) speakBtn.classList.add(state);
            else speakBtn.classList.add('idle');
            msgDiv.classList.remove('tts-speaking', 'tts-loading');
            if (state === 'active') msgDiv.classList.add('tts-speaking');
            if (state === 'loading') msgDiv.classList.add('tts-loading');
            if (state === 'loading') {
                speakBtn.textContent = '...';
                speakBtn.title = 'Loading audio (click to cancel)';
            } else if (state === 'active') {
                speakBtn.innerHTML = SVG_SPEAKER;
                speakBtn.title = 'Playing (click to stop, double-click to restart)';
            } else {
                speakBtn.innerHTML = SVG_SPEAKER;
                speakBtn.title = 'Read aloud (click to play)';
            }
        };

        const stopOtherBtn = () => {
            if (activeSpeakBtn && activeSpeakBtn !== speakBtn) {
                // Only reset the previous button's UI — audio handoff is managed in speakText
                if (activeSpeakBtn._ttsLoadPoll) { clearInterval(activeSpeakBtn._ttsLoadPoll); activeSpeakBtn._ttsLoadPoll = null; }
                if (activeSpeakBtn._ttsStatePoll) { clearInterval(activeSpeakBtn._ttsStatePoll); activeSpeakBtn._ttsStatePoll = null; }
                if (typeof activeSpeakBtn._setBtnState === 'function') activeSpeakBtn._setBtnState(null);
                if (activeSpeakBtn._downloadBtn) activeSpeakBtn._downloadBtn.style.display = 'none';
                activeSpeakBtn = null;
            }
        };

        const stopAndReset = () => {
            if (typeof window.algebenchStopTTS === 'function') window.algebenchStopTTS();
            if (speakBtn._ttsStatePoll) { clearInterval(speakBtn._ttsStatePoll); speakBtn._ttsStatePoll = null; }
            setBtnState(null);
            if (activeSpeakBtn === speakBtn) activeSpeakBtn = null;
        };

        const startPlay = ({ auto = false }: { auto?: boolean } = {}) => {
            stopOtherBtn();
            if (typeof window.algebenchSpeakText !== 'function') return;
            if (speakBtn._ttsStatePoll) { clearInterval(speakBtn._ttsStatePoll); speakBtn._ttsStatePoll = null; }
            setBtnState('loading');
            activeSpeakBtn = speakBtn;
            const done = () => {
                if (speakBtn._ttsStatePoll) { clearInterval(speakBtn._ttsStatePoll); speakBtn._ttsStatePoll = null; }
                setBtnState(null);
                if (activeSpeakBtn === speakBtn) activeSpeakBtn = null;
            };
            const segs = msgDiv._segments;
            if (segs?.length) playSegments(segs, auto, done);
            else window.algebenchSpeakText(body.dataset.markdown || content, done);
            // Poll to keep button state synced with player state
            speakBtn._ttsStatePoll = setInterval(() => {
                if (activeSpeakBtn !== speakBtn) {
                    clearInterval(speakBtn._ttsStatePoll!); speakBtn._ttsStatePoll = null; return;
                }
                const p = typeof _ensureTTSPlayer === 'function' ? _ensureTTSPlayer() : null;
                if (!p) return;
                const playerState = p._state; // 'idle' | 'loading' | 'playing'
                if (playerState === 'loading') {
                    if (!speakBtn.classList.contains('loading')) setBtnState('loading');
                } else if (playerState === 'playing') {
                    if (!speakBtn.classList.contains('active')) setBtnState('active');
                }
            }, 80);
        };
        /** A reply in several voices, line after line, each in its speaker's voice and delivery (the presenter's
         *  speech path, algebenchSpeakText): the next line's voice is fetched while one plays, and stopping the button
         *  (or another voice taking over) ends the sequence. */
        const playSegments = (segs: ReplySegment[], auto: boolean, done: () => void) => {
            const voiceAt = (i: number): SpeechVoice | null => segs[i]!.who ? voiceOf(segs[i]!.who)
                : auto && selectedTtsMode === 'silent' ? { character: '', voice: '', mode: 'silent', speaker: 'presenter' } : null;
            const mark = (i: number) => body.querySelectorAll<HTMLElement>('.chat-seg').forEach((l, j) => l.classList.toggle('chat-seg-speaking', j === i));
            const at = (i: number) => {
                if (activeSpeakBtn !== speakBtn) { mark(-1); return; }
                if (i >= segs.length) { mark(-1); done(); return; }
                mark(i);
                if (segs[i + 1]) window.algebenchPrepareSpeech?.(segs[i + 1]!.say, voiceAt(i + 1));
                window.algebenchSpeakText(segs[i]!.say, () => at(i + 1), 'chat', voiceAt(i));
            };
            at(0);
        };
        speakBtn._setBtnState = setBtnState;
        msgDiv._startSpeak = startPlay;

        // Single click: play or stop (toggle)
        speakBtn.addEventListener('click', () => {
            if (speakBtn._ignoreNextClick) {
                speakBtn._ignoreNextClick = false;
                return;
            }
            // A walk-through's speaker stops it while it plays, and plays it again (pointer and all) after.
            // (The learner stopping it: Teach Mode's lesson waits for them.)
            if (msgDiv.classList.contains('presenting-now')) { window.dispatchEvent(new CustomEvent('algebench:learnerstop'));stopPresenting();return; }
            if (msgDiv._replay) { stopOtherBtn();if (activeSpeakBtn) stopAndReset();msgDiv._replay();return; }
            // If currently active (loading or playing), stop
            if (activeSpeakBtn === speakBtn) {
                window.dispatchEvent(new CustomEvent('algebench:learnerstop'));
                stopAndReset();
                return;
            }
            startPlay();
        });

        // Double click: restart from beginning
        speakBtn.addEventListener('dblclick', (e) => {
            e.preventDefault();
            if (msgDiv._replay || msgDiv.classList.contains('presenting-now')) return;   // its clicks did it
            speakBtn._ignoreNextClick = true;
            stopAndReset();
            startPlay();
        });
        const downloadBtn = document.createElement('a');
        downloadBtn.className = 'tts-download-btn';
        downloadBtn.href = '/api/tts/download';
        downloadBtn.download = '';
        downloadBtn.title = 'Download audio';
        downloadBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11"><path d="M19 9h-4V3H9v6H5l7 7 7-7zm-8 2V5h2v6h1.17L12 13.17 9.83 11H11zm-6 7h14v2H5v-2z"/></svg>';
        downloadBtn.style.display = 'none';
        speakBtn._downloadBtn = downloadBtn;

        const speakCol = document.createElement('div');
        speakCol.className = 'tts-speak-col';
        speakCol.appendChild(speakBtn);
        speakCol.appendChild(downloadBtn);
        msgDiv.appendChild(speakCol);
    }

    messagesEl.appendChild(msgDiv);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    if (role === 'user') {
        chatHistory.push({ role: 'user', text: content });
    }

    return msgDiv;
}

function addChatLoading(): HTMLDivElement {
    const messagesEl = document.getElementById('chat-messages')!;
    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'chat-msg assistant';

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    if (window.algebenchIcons) avatar.innerHTML = window.algebenchIcons.ai;
    else avatar.textContent = '🤖';   // fallback
    loadingDiv.appendChild(avatar);

    const body = document.createElement('div');
    body.className = 'msg-body chat-loading';
    body.innerHTML = '<span></span><span></span><span></span>';
    loadingDiv.appendChild(body);

    messagesEl.appendChild(loadingDiv);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return loadingDiv;
}

function renderToolCallChip(tc: AlgeBenchChatToolCall): HTMLDivElement {
    const chip = document.createElement('div');
    chip.className = 'chat-tool-call';
    const rawArgs = tc.rawArgs || tc.args;

    const e = _escHtml;
    let friendlyText = e(tc.name);
    if (tc.name === 'navigate_to') {
        const reason = tc.args.reason || '';
        const agentScene = Math.round(Number(tc.args.scene) || 1);  // 1-based
        const agentStep = tc.args.step !== undefined ? Math.round(Number(tc.args.step)) : 0;
        let sceneTitle = 'Scene ' + agentScene;
        let stepTitle = '';
        if (typeof lessonSpec !== 'undefined' && lessonSpec && lessonSpec.scenes) {
            const s = lessonSpec.scenes[agentScene - 1];  // convert to 0-based index
            if (s) {
                sceneTitle = s.title || sceneTitle;
                if (agentStep >= 1 && s.steps && s.steps[agentStep - 1]) {
                    stepTitle = s.steps[agentStep - 1]!.title || ('Step ' + agentStep);
                } else if (agentStep === 0) {
                    stepTitle = 'Root';
                }
            }
        }
        friendlyText = '📍 Navigated to "' + e(sceneTitle) + '"';
        if (stepTitle) friendlyText += ', ' + e(stepTitle);
        if (reason) friendlyText += ' — ' + e(reason);
    } else if (tc.name === 'set_camera') {
        const reason = tc.args.reason || 'better viewing angle';
        const viewLabel = tc.args.view ? ' (' + e(tc.args.view) + ')' : '';
        friendlyText = '🎥 Camera adjusted' + viewLabel + ' — ' + e(reason);
    } else if (tc.name === 'build_scene') {
        const verb = tc.args.op === 'replace' ? 'Rebuilding scene' : 'Building a scene';
        friendlyText = '🎬 ' + verb + ' — ' + e(String(tc.args.intent || 'new visualization'));
    } else if (tc.name === 'set_sliders') {
        const vals = tc.args.values || {};
        const parts = Object.entries(vals).map(([id, v]) => e(id) + '→' + e(String(v)));
        friendlyText = '🎚️ Set ' + (parts.length > 0 ? parts.join(', ') : 'sliders');
    } else if (tc.name === 'eval_math') {
        const expr = tc.args.expression || '';
        const result = tc.result && tc.result.result !== undefined ? tc.result.result : null;
        const storedAs = tc.result && tc.result.stored_as;
        const err = tc.result && tc.result.error;
        if (err) {
            friendlyText = '🧮 eval: ' + e(expr) + ' → ❌ ' + e(err);
        } else if (storedAs) {
            const summary = (tc.result && tc.result.summary) || '';
            friendlyText = '🧮 ' + e(expr) + ' → 💾 memory[\'' + e(storedAs) + '\'] ' + e(summary);
        } else if (Array.isArray(result) && result.length > 3) {
            friendlyText = '🧮 ' + e(expr) + ' → [' + result.length + ' points]';
        } else {
            const val = typeof result === 'number' ? (Number.isInteger(result) ? result : +result.toFixed(6)) : JSON.stringify(result);
            friendlyText = '🧮 ' + e(expr) + ' = ' + e(String(val));
        }
    } else if (tc.name === 'mem_get') {
        const key = tc.args.key || '';
        const err = tc.result && tc.result.error;
        if (key === '?') {
            const keys = tc.result && tc.result.keys;
            const keyList = keys && typeof keys === 'object' ? Object.keys(keys).join(', ') : '(empty)';
            friendlyText = '🗂️ memory keys: ' + e(keyList);
        } else if (err) {
            friendlyText = '🗂️ memory[\'' + e(key) + '\'] → ❌ not found';
        } else {
            const summary = (tc.result && tc.result.summary) || '';
            friendlyText = '🗂️ memory[\'' + e(key) + '\'] → ' + e(summary);
        }
    } else if (tc.name === 'mem_set') {
        const key = tc.args.key || '';
        const err = tc.result && tc.result.error;
        if (err) {
            friendlyText = '💾 mem_set[\'' + e(key) + '\'] → ❌ ' + e(err);
        } else {
            const summary = (tc.result && tc.result.summary) || '';
            friendlyText = '💾 memory[\'' + e(key) + '\'] = ' + e(summary);
        }
    } else if (tc.name === 'present_walkthrough') {
        friendlyText = '🎯 Presenting: ' + e(String(tc.args?.question || '').slice(0, 80));
    } else if (tc.name === 'set_preset_prompts') {
        const count = (tc.args.prompts || []).length;
        friendlyText = count === 0
            ? '💬 Cleared preset prompts'
            : '💬 Set ' + count + ' preset prompt' + (count === 1 ? '' : 's');
    } else if (tc.name === 'set_info_overlay') {
        if (tc.args.clear) {
            friendlyText = '🖼️ Cleared info overlays';
        } else {
            const id = tc.args.id || 'overlay';
            const pos = (tc.args.position as string | undefined) || 'top-left';
            friendlyText = '🖼️ Info overlay "' + e(id) + '" @ ' + e(pos);
        }
    } else if (tc.name === 'navigate_proof') {
        const step = tc.args.step || 0;
        const reason = tc.args.reason || '';
        friendlyText = step === 0
            ? '📐 Proof: showing goal overview'
            : '📐 Proof: step ' + step + (reason ? ' — ' + e(reason) : '');
    } else if (tc.name === 'set_learning_mode') {
        const mode = learningModeOf(tc.args.mode);
        // The topic says what the mode is on: a call with the mode already on moves it there (the learner's graph moved).
        const topic = String(tc.args.topic || '').trim();
        friendlyText = mode === 'none' ? '🎓 Learning mode off'
            : `${LEARNING_MODE_INFO[mode].icon} ${LEARNING_MODE_INFO[mode].name}` + (topic ? ` · ${e(topic)}` : ' on');
    } else if (tc.name === 'record_quiz_answer') {
        const v = String(tc.args.verdict || ''), about = Array.isArray(tc.args.concepts) ? tc.args.concepts.map(String).join(', ') : '';
        friendlyText = (v === 'correct' ? '✅ Correct' : v === 'partly' ? '🟡 Partly right' : '❌ Not right') + (about ? ' · ' + e(about) : '');
    } else if (tc.name === 'show_concept') {
        friendlyText = '🕸️ Showing ' + e(String(tc.args.concept || ''));
    } else if (tc.name === 'open_lesson') {
        friendlyText = '📖 Opening lesson ' + e(String(tc.args.title || tc.args.lesson || '')) + ', scene ' + e(String(tc.args.scene ?? 1))
            + ', step ' + e(String(tc.args.step ?? 0)) + (tc.args.reason ? ' — ' + e(String(tc.args.reason)) : '');
    } else if (tc.name === 'set_language') {
        friendlyText = '🌐 Language: ' + e(String(tc.args.language || ''));
    } else if (tc.name === 'visuals') {
        const what = String(tc.args.action || ''), kind = tc.args.kind === 'animation' ? 'an animation' : 'an illustration';
        friendlyText = what === 'create' ? `🎨 Making ${kind}: ` + e(String(tc.args.topic || '').slice(0, 80)) : what === 'compare' ? '🎨 Comparing visuals' : '🎨 Showing a visual again';
    } else if (tc.name === 'finish_activity') {
        friendlyText = '🗂️ ' + ({met: 'Activity: you got it', partial: 'Activity: partly there', not_met: 'Activity: not there yet'} as Record<string, string>)[String(tc.args.result)];
    } else if (tc.name === 'notebook') {
        const what = ({explain: 'explaining', next_question: 'next question', card: 'cheat-sheet card', record_question: 'your question',
            note: 'note', ask: 'question', keep: 'kept from the screen', animate: 'animating', assess: 'assessing the interview'} as Record<string, string>)[String(tc.args.action)] ?? String(tc.args.action || '');
        friendlyText = '📓 Notebook: ' + e(what) + (tc.args.text ? ' — ' + e(String(tc.args.text).slice(0, 80)) : '');
    } else if (tc.name === 'control_coach') {
        const action = tc.args.action || 'status';
        const step = tc.args.step ? ' → ' + e(String(tc.args.step)) : '';
        friendlyText = '🧭 Tour: ' + e(action) + step;
    }

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:8px;';
    chip.appendChild(header);

    const summary = document.createElement('div');
    summary.className = 'tool-call-summary';
    summary.style.flex = '1';
    if (typeof renderMarkdown === 'function') {
        summary.innerHTML = renderMarkdown(friendlyText, { untrusted: true });
    } else {
        summary.textContent = friendlyText;
    }
    header.appendChild(summary);

    // Tiny icon: opens popup with resolved exec args/result.
    const resolvedBtn = document.createElement('button');
    resolvedBtn.type = 'button';
    resolvedBtn.title = 'View resolved args/result';
    resolvedBtn.textContent = 'ⓘ';
    resolvedBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.2);background:transparent;color:#9aa0a6;border-radius:999px;width:18px;height:18px;line-height:16px;font-size:11px;cursor:pointer;padding:0;flex-shrink:0;';
    header.appendChild(resolvedBtn);

    // Expanded panel: full unresolved/raw tool call (no truncation).
    const details = document.createElement('div');
    details.className = 'tool-call-details hidden';
    details.textContent = JSON.stringify({ functionCall: { name: tc.name, args: rawArgs } }, null, 2);
    chip.appendChild(details);

    const resultPreview = document.createElement('div');
    resultPreview.className = 'tool-call-details hidden';
    resultPreview.style.cssText = 'margin-top:4px;font-size:11px;color:#7f8790;';
    const r = tc.result || {};
    if (typeof r.message === 'string' && r.message.trim()) {
        resultPreview.textContent = r.message.trim();
    } else if (typeof r.error === 'string' && r.error.trim()) {
        resultPreview.textContent = 'Error: ' + r.error.trim();
    } else if (typeof r.summary === 'string' && r.summary.trim()) {
        resultPreview.textContent = r.summary.trim();
    } else if (r.status) {
        resultPreview.textContent = 'Status: ' + r.status;
    }
    chip.appendChild(resultPreview);

    // Popup for resolved args/result.
    const resolvedBackdrop = document.createElement('div');
    resolvedBackdrop.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:9999;display:none;align-items:center;justify-content:center;padding:16px;';

    const resolvedPanel = document.createElement('div');
    resolvedPanel.style.cssText = 'width:min(760px,92vw);max-height:82vh;overflow:auto;background:#11161d;border:1px solid rgba(255,255,255,0.18);border-radius:10px;padding:10px 12px;';
    resolvedBackdrop.appendChild(resolvedPanel);

    const resolvedHeader = document.createElement('div');
    resolvedHeader.style.cssText = 'position:sticky;top:0;z-index:1;display:flex;justify-content:space-between;align-items:center;margin:-10px -12px 8px -12px;padding:10px 12px;background:#11161d;border-bottom:1px solid rgba(255,255,255,0.12);color:#cfd6df;font-size:12px;';
    resolvedHeader.textContent = 'Resolved args/result';
    resolvedPanel.appendChild(resolvedHeader);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.25);background:transparent;color:#cfd6df;border-radius:6px;padding:1px 6px;cursor:pointer;';
    resolvedHeader.appendChild(closeBtn);

    const resolvedBody = document.createElement('pre');
    resolvedBody.style.cssText = 'margin:0;font-size:12px;line-height:1.35;white-space:pre-wrap;word-break:break-word;color:#c9d1d9;';
    resolvedBody.textContent = JSON.stringify({
        functionCall: { name: tc.name, args: tc.args },
        result: tc.result
    }, null, 2);
    resolvedPanel.appendChild(resolvedBody);
    document.body.appendChild(resolvedBackdrop);

    summary.addEventListener('click', () => {
        details.classList.toggle('hidden');
        resultPreview.classList.toggle('hidden');
    });

    const hideResolvedPopup = () => { resolvedBackdrop.style.display = 'none'; };
    const onResolvedPopupKeydown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && resolvedBackdrop.style.display !== 'none') {
            hideResolvedPopup();
        }
    };
    resolvedBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        resolvedBackdrop.style.display = 'flex';
    });
    closeBtn.addEventListener('click', hideResolvedPopup);
    resolvedBackdrop.addEventListener('click', (e) => {
        if (e.target === resolvedBackdrop) hideResolvedPopup();
    });
    document.addEventListener('keydown', onResolvedPopupKeydown);

    return chip;
}

// ----- TTS Playback (via TTSAudioPlayer from gemini-live-tools) -----
const _SVG_UNMUTED = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M8 1.3L4.63 4H2.5A1.5 1.5 0 001 5.5v5A1.5 1.5 0 002.5 12h2.13L8 14.7V1.3zm3.74 2.04a4.5 4.5 0 010 9.32l-.55-.96a3.5 3.5 0 000-7.4l.55-.96zm-.93 2.17a2.5 2.5 0 010 4.98l-.55-.96a1.5 1.5 0 000-3.06l.55-.96z"/></svg>';
const _SVG_MUTED = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M8 1.3L4.63 4H2.5A1.5 1.5 0 001 5.5v5A1.5 1.5 0 002.5 12h2.13L8 14.7V1.3zm3 4.2l1.5 1.5L14 5.5l.7.7L13.2 7.7l1.5 1.5-.7.7L12.5 8.4 11 9.9l-.7-.7 1.5-1.5L10.3 6.2l.7-.7z"/></svg>';
let ttsRequestId = 0;         // Monotonic counter — invalidates stale streams on new request
let ttsPausedByUser = false;
let ttsPlayer: GeminiTTSAudioPlayer | null = null;         // TTSAudioPlayer instance (lazy-init)
let ttsHasOutputFile = false;
let ttsAbortController: AbortController | null = null; // AbortController for the active fetch stream

function _ensureTTSPlayer(): GeminiTTSAudioPlayer | null {
    if (!ttsPlayer && window.GeminiTTSPlayer) {
        ttsPlayer = new window.GeminiTTSPlayer.TTSAudioPlayer({
            volume: 0.5,
            persistKey: 'algebenchTTS',
            onVolumeChange(vol, muted) {
                const slider = document.getElementById('ttsVolumeSlider') as HTMLInputElement | null;
                const icon = document.getElementById('ttsVolumeIcon');
                if (slider) slider.value = String(muted ? 0 : vol);
                if (icon) icon.innerHTML = muted ? _SVG_MUTED : _SVG_UNMUTED;
            },
        });
        // Sync slider/icon to persisted volume on init
        const slider = document.getElementById('ttsVolumeSlider') as HTMLInputElement | null;
        const icon = document.getElementById('ttsVolumeIcon');
        if (slider) {
            slider.value = String(ttsPlayer.isMuted() ? 0 : ttsPlayer.getVolume());
            slider.addEventListener('input', () => ttsPlayer!.setVolume(parseFloat(slider.value)));
        }
        if (icon) {
            icon.innerHTML = ttsPlayer.isMuted() ? _SVG_MUTED : _SVG_UNMUTED;
            icon.addEventListener('click', () => ttsPlayer!.toggleMute());
        }
    }
    return ttsPlayer;
}

window.algebenchGetTTSAudioStream = function() {
    const p = _ensureTTSPlayer();
    return p ? p.getMediaStream() : null;
};

// ---- State queries ----

window.algebenchIsTTSSpeaking = function() {
    if (ttsPausedByUser) return false;
    const p = _ensureTTSPlayer();
    return p ? p._state === 'playing' : false;
};

window.algebenchIsTTSPaused = function() {
    return ttsPausedByUser;
};

window.algebenchIsTTSLoading = function() {
    const p = _ensureTTSPlayer();
    return p ? p._state === 'loading' : false;
};

// ---- Controls ----

window.algebenchPauseTTS = function() {
    const p = _ensureTTSPlayer();
    if (!p || !p._ctx) return;
    ttsPausedByUser = true;
    p._ctx.suspend().catch(() => {});
};

window.algebenchResumeTTS = function() {
    const p = _ensureTTSPlayer();
    if (!p || !p._ctx) return;
    ttsPausedByUser = false;
    p._ctx.resume().catch(() => {});
};

/** Whether this browser is speaking (or fetching speech) right now. Callers that
 *  only need to silence *their own* talk check this first: algebenchStopTTS
 *  also tells the server to kill every TTS stream. */
// A streamed reply can fall silent for a moment between its chunks; that gap is not the end of the speech.
const TTS_GAP_MS = 500;
let ttsLastHeard = 0;
window.algebenchTTSActive = function(): boolean {
    const p = _ensureTTSPlayer();
    if (ttsAbortController || (!!p && p.isPlaying())) { ttsLastHeard = Date.now(); return true; }
    return Date.now() - ttsLastHeard < TTS_GAP_MS;
};

window.algebenchStopTTS = function() {
    dropPreparedSpeech();
    ++ttsRequestId;
    ttsPausedByUser = false;
    ttsHasOutputFile = false;
    if (ttsAbortController) { ttsAbortController.abort(); ttsAbortController = null; }
    const p = _ensureTTSPlayer();
    if (p) p.stop();
    // Tell server to kill active TTS streams and broadcast stop
    fetch('/api/tts/kill', { method: 'POST' }).catch(() => {});
};

// ---- algebenchSpeakText with completion callback ----

/** One voice at a time: whoever speaks last has the page. The others hear this and stop going on. */
window.algebenchSpeakText = function(text, onEnd, owner = 'chat', voice = null, verbatim = false) {
    // The presenter's speech (no voice given), the presenter muted: the participant standing in for it says it.
    voice ??= leadVoice();
    // Read as written: the same voice and character, in read mode (perform rewrites the text first).
    if (verbatim && voice?.mode !== 'silent') {
        const v = speechVoice(voice);
        voice = { ...(voice ?? {}), character: v.character, voice: v.voice, style: v.style, mode: 'read' };
    }
    window.dispatchEvent(new CustomEvent('algebench:voice', {detail: {owner}}));
    // A participant who is silent: shown, not spoken. The voice before it stops, and the turn goes on after about
    // as long as reading the words takes.
    if (voice?.mode === 'silent') {
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS();
        // Shown, not spoken: it still has the floor while it is read.
        silentSpeaker = voice.speaker ?? '';silentUntil = Date.now() + readingMs(text);
        if (typeof onEnd === 'function') window.setTimeout(onEnd, readingMs(text));
        return;
    }
    const expectedId = ttsRequestId + 1;
    speakText(text, { explicit: true, voice });

    if (typeof onEnd !== 'function') return;

    let hasStarted = false;
    let sawNonIdle = false;
    let quietSince = 0;
    const poll = setInterval(() => {
        if (ttsRequestId !== expectedId) {
            clearInterval(poll); onEnd(); return;
        }
        const p = _ensureTTSPlayer();
        if (p && p._state !== 'idle') sawNonIdle = true;
        if (p && p.isPlaying()) hasStarted = true;
        // Only trigger onEnd after playback has actually started then stopped: stopped for good, the stream done
        // and no sound for TTS_GAP_MS, not a pause between two chunks of it.
        if (hasStarted && p && !p.isPlaying() && !ttsAbortController) {
            quietSince ||= Date.now();
            if (Date.now() - quietSince >= TTS_GAP_MS) { clearInterval(poll); onEnd(); return; }
        } else quietSince = 0;
        // Abort/error path: request became active, but the player returned to idle
        // before any audio started, so the button should reset immediately.
        if (!hasStarted && sawNonIdle && p && p._state === 'idle') {
            clearInterval(poll); onEnd(); return;
        }
        // No player, or the stream over (failed, or nothing to say) with no sound ever played: it is done.
        if (!p || (!hasStarted && !ttsAbortController && p._state === 'idle')) {
            clearInterval(poll); onEnd();
        }
    }, 80);
};

// ---- Core streaming speakText ----

// ---- Who is speaking: the session strip lights it, from what actually sounds ----

/** Whose voice the speech playing now is: a participant's id, else the presenter's (any other voice in the app). */
let soundingSpeaker = 'presenter';
/** A silent participant's line being read: who, and until when. */
let silentSpeaker = '', silentUntil = 0;
window.setInterval(() => {
    // From the one player every voice in the app goes through: whatever speaks, the strip follows.
    let sounding = false;
    try { sounding = !!ttsPlayer && ttsPlayer.isPlaying(); } catch { /* a player in a bad state: nothing sounding */ }
    setSpeaking(sounding ? soundingSpeaker : silentSpeaker && Date.now() < silentUntil ? silentSpeaker : null);
}, 120);

/** The presenter muted: the voice of the participant standing in for it (its character, voice and delivery), for any
 *  speech that is the presenter's (a reply, the coach, a document read aloud). Null: the chat's own voice. */
const leadVoice = (): SpeechVoice | null => voiceOf(lead());

/** About as long as reading `text` takes: how long a line that is shown but not spoken holds the turn. */
const readingMs = (text: string) => Math.min(9000, Math.max(1500, text.split(/\s+/).length * 260));

/** The TTS request's character, voice and mode: the given voice's (an invited participant's), else the chat's own. */
function speechVoice(voice?: SpeechVoice | null): { character: string; voice: string; mode: string; style: string } {
    if (voice) return { character: voice.character || DEFAULT_TTS_CHARACTER, voice: voice.voice || DEFAULT_TTS_VOICE, mode: voice.mode === 'perform' ? 'perform' : 'read', style: voice.style ?? '' };
    return {
        character: selectedTtsCharacter || DEFAULT_TTS_CHARACTER,
        voice: selectedTtsVoice || DEFAULT_TTS_VOICE,
        mode: (selectedTtsMode === 'silent') ? 'perform' : (selectedTtsMode || 'read'),
        // The learner's style for the presenter, on top of its character.
        style: presenterStyle(),
    };
}

function requestSpeech(clean: string, abort: AbortController, voice?: SpeechVoice | null): Promise<Response> {
    return fetch('/api/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abort.signal,
        body: JSON.stringify({ text: clean, ...speechVoice(voice) }),
    });
}

/** Speech requested before it is needed, by who says it and its text: a walk-through's next beat, fetched while this
 *  one plays. */
const preparedSpeech = new Map<string, { abort: AbortController; response: Promise<Response> }>();
const speechKey = (clean: string, voice?: SpeechVoice | null) => { const v = speechVoice(voice); return `${v.character}|${v.voice}|${v.mode}|${v.style}|${clean}`; };
const dropPreparedSpeech = () => { for (const p of preparedSpeech.values()) p.abort.abort(); preparedSpeech.clear(); };

/** The same response, read as it arrives whether or not anyone is listening yet, so the server is never held up. */
function drained(res: Response): Response {
    if (!res.ok || !res.body) return res;
    const reader = res.body.getReader();
    const stream = new ReadableStream<Uint8Array>({
        start(controller) {
            void (async () => {
                for (;;) {
                    const { done, value } = await reader.read();
                    if (done) { controller.close(); return; }
                    controller.enqueue(value);
                }
            })().catch(err => controller.error(err));
        },
        cancel() { void reader.cancel(); },
    });
    return new Response(stream, { status: res.status, headers: res.headers });
}

/** Fetch the speech for `text` now, to be played by a later algebenchSpeakText of the same text. Two are kept at
 *  most (the beat about to speak and the one after it); an older one is dropped. */
window.algebenchPrepareSpeech = function(text: string, voice: SpeechVoice | null = null): void {
    voice ??= leadVoice();
    if (voice?.mode === 'silent') return;
    const clean = speechText(stripGlossaryMarkers(text)), key = speechKey(clean, voice);
    if (!clean || preparedSpeech.has(key) || !_ensureTTSPlayer()) return;
    while (preparedSpeech.size >= 2) {
        const [oldest, entry] = preparedSpeech.entries().next().value!;
        entry.abort.abort(); preparedSpeech.delete(oldest);
    }
    const abort = new AbortController();
    const response = requestSpeech(clean, abort, voice).then(drained);
    // Never played (the walk-through stopped): the failure is nobody's.
    response.catch(() => {});
    preparedSpeech.set(key, { abort, response });
};

async function speakText(text: string, { explicit = false, voice = null }: { explicit?: boolean; voice?: SpeechVoice | null } = {}): Promise<void> {
    if (selectedTtsMode === 'silent' && !explicit) return;

    // Every spoken path lands here, so glossary markers are spoken as their
    // plain text whichever caller forgot to strip them.
    // Words only: markdown, LaTeX delimiters and stray tool tags would be pronounced (see speech-text.ts).
    const clean = speechText(stripGlossaryMarkers(text));

    if (!clean) return;

    const myId = ++ttsRequestId;
    ttsPausedByUser = false;
    ttsHasOutputFile = false;
    if (activeSpeakBtn && activeSpeakBtn._downloadBtn) activeSpeakBtn._downloadBtn.style.display = 'none';
    const myDownloadBtn = activeSpeakBtn ? activeSpeakBtn._downloadBtn : null;

    const player = _ensureTTSPlayer();
    if (!player) return;

    if (ttsAbortController) { ttsAbortController.abort(); ttsAbortController = null; }
    // What is still sounding stops now, not when the new voice's first sound arrives a moment later.
    player.stop();
    // Speech asked for ahead of time (algebenchPrepareSpeech) is already on its way: it starts without the wait.
    const key = speechKey(clean, voice);
    const ready = preparedSpeech.get(key);
    preparedSpeech.delete(key);
    const abort = ready?.abort ?? new AbortController();
    ttsAbortController = abort;
    let response: Response;
    try {
        response = await (ready?.response ?? requestSpeech(clean, abort, voice));
        if (!response.ok || ttsRequestId !== myId) return;
        soundingSpeaker = voice?.speaker || 'presenter';silentUntil = 0;

        ttsHasOutputFile = response.headers.get('X-TTS-Has-Output-File') === '1';

        // Delegate all audio decoding and playback to TTSAudioPlayer
        await player.playStreamWithAbort(response, abort);

        // Show download button if server saved audio to file
        if (ttsRequestId === myId && ttsHasOutputFile && myDownloadBtn) {
            myDownloadBtn.style.display = 'flex';
        }
    } catch (err) {
        return;
    } finally {
        if (ttsAbortController === abort) ttsAbortController = null;
    }
}

// ----- TTS Kill SSE Listener -----
(function _initTTSKillListener() {
    let es: EventSource | null = null;
    function connect() {
        es = new EventSource('/api/tts/events');
        es.addEventListener('kill', () => {
            // Stop locally only — don't call algebenchStopTTS which
            // would POST /api/tts/kill and create an infinite loop.
            ++ttsRequestId;
            ttsPausedByUser = false;
            ttsHasOutputFile = false;
            if (ttsAbortController) { ttsAbortController.abort(); ttsAbortController = null; }
            const p = _ensureTTSPlayer();
            if (p) p.stop();
        });
        es.onerror = () => {
            es!.close();
            setTimeout(connect, 3000);
        };
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', connect);
    } else {
        connect();
    }
})();

// ----- Context Change Tracking -----
let _lastContextJson = '';

function logContextIfChanged(): void {
    const context = buildChatContext();
    const json = JSON.stringify(context, null, 2);
    if (json === _lastContextJson) return;
    _lastContextJson = json;

    localStorage.setItem('algebench-chat-context', json);
    window.dispatchEvent(new CustomEvent('algebench-context-changed', {
        detail: { context, json }
    }));

    const scene = context.currentScene || {};
    const rt = context.runtime || {};
    const sceneParts = [
        scene.title ? `"${scene.title}"` : null,
        scene.steps ? `${scene.steps.length} steps` : null,
        scene.prompt ? 'has prompt' : null,
    ].filter(Boolean).join(', ');
    const rtParts = [
        rt.stepNumber !== undefined ? `step ${rt.stepNumber}` : null,
        rt.sliders ? `${Object.keys(rt.sliders).length} sliders` : null,
        rt.activeTab || null,
    ].filter(Boolean).join(', ');
    if (document.body.dataset.debugMode === 'true') console.log('%c🤖 Chat context updated: %c' +
        `scene=[${sceneParts}] runtime=[${rtParts}] (${json.length} chars)`,
        'color: #8888ff; font-weight: bold', 'color: #ccc');
}

// Poll for context changes (scene/step/camera/slider changes)
let _contextPollId: ReturnType<typeof setInterval> | null = null;
function startContextPolling(): void {
    if (_contextPollId) return;
    _contextPollId = setInterval(logContextIfChanged, 1000);
}

// ----- Welcome Message -----
function sendWelcomeMessage(): void {
    if (!chatAvailable || shouldSkipWelcome() || welcomeInFlight) return;
    welcomeInFlight = true;
    try { localStorage.setItem(WELCOMED_KEY, '1'); } catch { /* no storage: it may greet again next time */ }
    sendChatMessage(
        '**LENGTH OVERRIDE FOR THIS REPLY ONLY:** the usual brevity rule does NOT apply to this welcome. Subsequent replies revert to normal brevity.\n\n' +
        'The user just switched to the Chat tab. Read the **USER VIEWING** line in Current State and ground your welcome in exactly that surface. *Actually explain what is on screen* — do not just acknowledge it. Structure:\n\n' +
        '1. ONE short sentence acknowledging the surface (e.g. "You are looking at the semantic graph for step 3" or "You are on the 3D scene of …").\n' +
        '2. A SUBSTANTIVE explanation (3–6 sentences) of what is on screen right now:\n' +
        '   - If a graph node is selected: explain that node — what the symbol means in context, what role it plays in the equation, and how it relates to the surrounding nodes (use the incoming/outgoing neighbors from Active Semantic Graph).\n' +
        '   - If the semantic graph is open with no node selected: walk through the structure of the graph (root operator, key operands, the relationship the graph encodes).\n' +
        '   - If on the 3D scene: explain the visible elements and what the current step is demonstrating.\n' +
        '3. End with ONE concrete follow-up question the user is most likely to ask next, phrased as an offer (e.g. "Want me to walk through how … relates to … ?").\n\n' +
        'Do not be generic. Do not list capabilities. Use the specific names, symbols, and relationships from the Active Semantic Graph / Active Proof Step / Current Scene Definition sections of the system prompt.',
        { silent: true }
    ).finally(() => { welcomeInFlight = false; });
}

// ----- Memory Status Popup -----
function renderMemoryPopup(mem: Record<string, AlgeBenchMemoryEntry> | null, queryText?: string | null): void {
    const body = document.getElementById('memory-popup-body');
    if (!body) return;
    body.innerHTML = '';

    if (!mem || Object.keys(mem).length === 0) {
        const empty = document.createElement('div');
        empty.id = 'memory-popup-empty';
        empty.textContent = 'No keys stored yet.';
        body.appendChild(empty);
        return;
    }

    const q = (queryText || '').trim().toLowerCase();
    let matchCount = 0;

    for (const key of Object.keys(mem)) {
        const entry = mem[key] || {};
        const summary = entry.summary || '';
        const val = entry.value;
        let previewText = '';
        if (val !== null && val !== undefined) {
            previewText = JSON.stringify(val);
            if (previewText.length > 120) previewText = previewText.slice(0, 120) + '…';
        }

        if (q) {
            const haystack = `${key}\n${summary}\n${previewText}`.toLowerCase();
            if (!haystack.includes(q)) continue;
        }
        matchCount++;

        const div = document.createElement('div');
        div.className = 'memory-entry';

        const keyEl = document.createElement('span');
        keyEl.className = 'memory-entry-key';
        keyEl.textContent = key;
        div.appendChild(keyEl);

        const sep = document.createElement('span');
        sep.style.color = 'rgba(120,200,255,0.4)';
        sep.textContent = ' → ';
        div.appendChild(sep);

        const summaryEl = document.createElement('span');
        summaryEl.className = 'memory-entry-summary';
        summaryEl.textContent = summary;
        div.appendChild(summaryEl);

        if (previewText) {
            const preview = document.createElement('div');
            preview.className = 'memory-entry-preview';
            preview.textContent = previewText;
            div.appendChild(preview);
        }

        body.appendChild(div);
    }

    if (matchCount === 0) {
        const noRes = document.createElement('div');
        noRes.id = 'memory-popup-no-results';
        noRes.textContent = 'No matching memory entries.';
        body.appendChild(noRes);
    }
}

function updateMemoryStatus(): void {
    fetch('/api/memory')
        .then(r => r.ok ? r.json() : null)
        .then((mem: Record<string, AlgeBenchMemoryEntry> | null) => {
            if (!mem) return;
            memorySnapshot = mem;
            // Expose raw memory values globally so info overlays can evaluate
            // {{expr}} bindings against agent memory keys (c1, c2, ...).
            window.agentMemoryValues = Object.fromEntries(
                Object.entries(mem).map(([k, v]) => [k, v && Object.prototype.hasOwnProperty.call(v, 'value') ? v.value : undefined])
            );
            // Overlays may have been added before memory arrived; re-evaluate now.
            if (typeof updateInfoOverlays === 'function') {
                try { updateInfoOverlays(); } catch (_e) {}
            }
            const keys = Object.keys(mem);
            const pill = document.getElementById('memory-status');
            const countEl = pill && pill.querySelector('.memory-status-count');
            const searchInput = document.getElementById('memory-popup-search') as HTMLInputElement | null;

            if (!pill) return;

            if (keys.length === 0) {
                pill.classList.add('hidden');
                // Also close popup if open
                const popup = document.getElementById('memory-popup');
                if (popup) popup.classList.add('hidden');
                return;
            }

            // Update pill — String() is what the textContent setter did implicitly.
            if (countEl) countEl.textContent = String(keys.length);
            pill.classList.remove('hidden');

            // Update status bar visibility (show bar even if no sliders)
            const bar = document.getElementById('status-bar');
            if (bar) bar.classList.remove('hidden');

            renderMemoryPopup(mem, searchInput ? searchInput.value : '');
        })
        .catch(() => {});
}

// ----- Initialize on DOM ready -----
document.addEventListener('DOMContentLoaded', () => {
    setupChat();
    startContextPolling();

    // Wire memory pill → popup toggle
    const memPill = document.getElementById('memory-status');
    const memPopup = document.getElementById('memory-popup');
    const memClose = document.getElementById('memory-popup-close');
    const memSearch = document.getElementById('memory-popup-search') as HTMLInputElement | null;

    if (memPill && memPopup) {
        memPill.addEventListener('click', () => {
            memPopup.classList.toggle('hidden');
        });
    }
    if (memClose && memPopup) {
        memClose.addEventListener('click', () => {
            memPopup.classList.add('hidden');
        });
    }
    if (memSearch) {
        memSearch.addEventListener('input', () => {
            renderMemoryPopup(memorySnapshot, memSearch.value);
        });
    }
});

// ============================================================
// Re-publish the classic-script global surface.
//
// As a classic <script>, every top-level `function` in this file automatically
// became a property of `window`, and other modules reach several of them that
// way — `switchPanelTab` and `sendChatMessage` as bare globals behind
// `typeof … === 'function'` guards (src/overlay.js, src/labels.ts),

// ---- The tutor's visuals (visual-tools.ts) ----

/** Turns the learner has taken, turns the tutor took by itself after its visuals since the last, and replies whose visuals are being made. */
let learnerTurns = 0, visualTurns = 0, makingVisuals = 0;

/**
 * Do a reply's `visuals` calls and tell the tutor what is on screen, in a turn of its own, so it teaches from what the
 * learner sees. No such turn when the learner spoke or went to another step meanwhile (their own turn carries the same
 * context), or after a few in a row.
 */
async function visualsInChat(calls: VisualCall[]): Promise<void> {
    const turn = learnerTurns, step = activitySource().step(), about = activitySource().about();
    const wanted = () => turn === learnerTurns && step === activitySource().step();
    const msg = window.addChatMessage('assistant', '');
    const body = (msg.querySelector('.msg-body') ?? msg) as HTMLElement;
    body.innerHTML = '<div class="chat-loading"><span></span><span></span><span></span></div>';
    makingVisuals++;
    let results: Awaited<ReturnType<typeof runVisuals>>;
    try { results = await runVisuals(calls, about, () => step === activitySource().step()); }
    catch (e) { body.textContent = `I couldn't show that: ${(e as Error).message}`;return; }
    finally { makingVisuals--; }
    body.replaceChildren(...results.map(r => {
        const b = document.createElement('button');b.type = 'button';b.className = 'chat-visual-btn';
        const icon = r.kind === 'animation' ? '🎬' : '🖼️';
        b.textContent = r.problem ? `${icon} I couldn't show “${r.title}”: ${r.problem}` : `${icon} ${r.title}`;
        b.disabled = !r.id || !!r.problem;b.title = b.disabled ? '' : 'Show it again';
        b.addEventListener('click', () => void showVisuals([r.id!]));
        return b;
    }));
    // The next turns know what was made, and by which id to show it again.
    const shown = results.filter(r => !r.problem);
    if (shown.length) chatHistory.push({ role: 'assistant', text: `[On screen: ${shown.map(r => `${r.kind} "${r.title}" (${r.id})`).join(', ')}]` });
    if (!wanted() || visualTurns >= MAX_AUTO_TURNS) return;
    const text = visualsTurn(results, ++visualTurns === MAX_AUTO_TURNS);
    const tell = () => sendChatMessage(text, { silent: true, asked: true, presents: true });
    if (await tell() !== false) return;
    // Another turn was in flight: once it is over, if nothing has changed.
    const again = (e: Event) => {
        if ((e as CustomEvent<{ busy: boolean }>).detail?.busy) return;
        window.removeEventListener('algebench:chatbusy', again);
        if (wanted()) void tell();
    };
    window.addEventListener('algebench:chatbusy', again);
}

/**
 * A diagram the agent asked for (draw_diagram): drawn by the structure_diagram expert into a bubble of its own, as a
 * card that can go to the Structure tab or the notebook. About the code, it gets the open file's lines and diagram.
 */
async function drawDiagramInChat(asked: string, aboutCode: boolean, kind = ''): Promise<void> {
    const msg = window.addChatMessage('assistant', '');
    const body = (msg.querySelector('.msg-body') ?? msg) as HTMLElement;
    body.innerHTML = '<div class="chat-loading"><span></span><span></span><span></span></div>';
    const file = codeView()?.file;
    const spec = typeof lessonSpec !== 'undefined' ? lessonSpec : null;
    const scene = spec?.scenes?.[typeof currentSceneIndex !== 'undefined' ? currentSceneIndex : 0] as Parameters<typeof sceneDigest>[0];
    // A kind named (`diagram`) is drawn as its preset asks; a cheat sheet sums up the scene, so its text and steps go too.
    const preset = illustrationPreset(kind), topic = preset ? visualTopic(asked, preset, aboutCode && !!file) : asked;
    const context = [`Lesson: ${spec?.title ?? ''}`, `Scene: ${scene?.title ?? ''}`, ...(preset?.wholeScene ? [sceneDigest(scene)] : [])].join('\n');
    const made = await requestDiagram({topic, context, ...(aboutCode && file ? {code: {path: file.path, lines: file.source.split('\n')}, structure: file.structure} : {})});
    if ('reason' in made) { body.textContent = `I couldn't draw that diagram: ${made.reason}`;return; }
    body.replaceChildren(diagramCard(made, {path: file?.path}));
    // The next turns know what was drawn, as they know what was said.
    chatHistory.push({role: 'assistant', text: `[Drew a diagram: ${String(made.diagram.title ?? asked)}. ${made.takeaway}]`});
}

// `setPresetPrompts` likewise (src/scene-loader.js), and `window.*`-qualified
// in src/view-state-bridge.js and src/proof-animation/sg-proof.js.
//
// Module scope publishes nothing, so the full set is re-assigned here. This is
// deliberately the SAME flat surface as before — replacing it with an
// `AlgeBench` namespace is issue #406, out of scope for the migration.
//
// (The top-level `let`/`const` bindings — chatHistory, ttsPlayer, … — were
// never window properties even as a classic script: `let`/`const` land in the
// global LEXICAL scope, not on the global object. Nothing outside this file
// reads them, so there is nothing to re-publish.)
// ============================================================
window._escHtml = _escHtml;
window._classifyFocusTarget = _classifyFocusTarget;
window.setPresetPrompts = setPresetPrompts;
window.shouldSkipWelcome = shouldSkipWelcome;
window.buildChatContext = buildChatContext;
window.switchPanelTab = switchPanelTab;
window.setupChat = setupChat;
window.initChatTtsControls = initChatTtsControls;
window.sendChatMessage = sendChatMessage;
// A turn answered outside the chat (the presenter's walk-through) joins its history, so a follow-up reads in context.
window.algebenchRecordChatTurn = (question: string, answer: string) => {
    if (chatHistory.length && chatHistory[chatHistory.length - 1]!.role === 'user' && chatHistory[chatHistory.length - 1]!.text === question) chatHistory.pop();
    chatHistory.push({ role: 'user', text: question }, { role: 'assistant', text: answer });
};
window.addChatMessage = addChatMessage;
window.addChatLoading = addChatLoading;
window.renderToolCallChip = renderToolCallChip;
window._ensureTTSPlayer = _ensureTTSPlayer;
window.speakText = speakText;
window.logContextIfChanged = logContextIfChanged;
window.startContextPolling = startContextPolling;
window.sendWelcomeMessage = sendWelcomeMessage;
window.renderMemoryPopup = renderMemoryPopup;
window.updateMemoryStatus = updateMemoryStatus;
