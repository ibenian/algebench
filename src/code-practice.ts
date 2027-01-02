/**
 * Type along: under the Doc, the learner types the code running now (the Code panel's running block; in a scene
 * that runs no code, the file open in the Code panel) and sees,
 * as they type, how each line, each section and the whole block matches it (code-practice-core.ts). Lines they
 * could see in the Code panel score less; "Hide code" hides it there. The coach (✦) reviews the typed code by
 * meaning (the code_practice expert): while it is on, on each new line and after a pause (and at once on Cmd/Ctrl+Enter).
 * The same review names any new conceptual achievement in the code, celebrated on the code before the review plays
 * (microfeedback, code-microfeedback.ts). When the code has a structure diagram, the same review reveals its elements
 * one by one as the learner writes what each stands for (Visual Cue, docs/visual-cue.md): in focus mode, a tab beside
 * the code or a panel docked to its right.
 */
import { setModes } from '/mode-badges.js';
import { state } from '/state.js';
import { navigateTo } from '/scene-loader.js';
import { codePanelFiles, codeView, ensurePseudocode, HIDE_CODE_ICON, onPseudocodeSwap, PSEUDOCODE_EVENT, pseudocodeRestored, pseudocodeState, setStructureReveal } from '/code-panel.js';
import { WINDOW_EXIT_FULLSCREEN_ICON, WINDOW_FULLSCREEN_ICON } from '/icons.js';
import type { CodeView } from '/code-panel.js';
import { codeSections } from '/code-sections.js';
import type { CodeSection } from '/code-sections.js';
import { scorePractice, rescorePractice, carryMarks, withoutUndone, finishedScore, partsOf, focusSection, finishLine, isNeutral, trimTrailingBlanks, indentEdit, doubleSpacePeriod, PEEK_FACTOR, ASSIST_FACTOR, OTHER_DEPTH } from '/code-practice-core.js';
import type { LineMarks, PracticeScore } from '/code-practice-core.js';
import { lineTokens, paintTokens } from '/code-highlight.js';
import type { CodeToken } from '/code-highlight.js';
import { invokeExpert } from '/expert-client.js';
import { getLanguage, onLanguageChange } from '/language.js';
import { saidLines } from '/said-lines.js';
import { presenterOn, presenting, presentQuestion, stopPresenting, pointerTrace, pointerTo, pointerDone, pointerMark } from '/presenter.js';
import { suppressChatWelcome } from '/chat.js';
import { sceneHasCode, sceneRunsFile } from '/describe-problem.js';
import { attemptKey, createPracticeStore } from '/practice-store.js';
import { noteBegun, noteCompleted, practiceBlock } from '/practice-progress.js';
import { dotAtFrontier, fadeLetters, isRushed, LETTER_FADE_MS, rushLetters, settleLetters } from '/letter-fade.js';
import { clock, FilmRecorder, filmLength, filmText, newFilm, worthKeeping } from '/practice-film.js';
import type { Film } from '/practice-film.js';
import { createFilmStore } from '/practice-film-store.js';
import { createFilmView } from '/practice-film-view.js';
import { conceptsNearHere, conceptsTaughtHere } from '/graph-explorer/knowledge-app.js';
import { recordOutside, recordOutsideWeighted } from '/notebook/ops.js';
import { isQuizVerdict, VERDICT_SCORES } from '/notebook/progress.js';
import { lessonId, formerLessonKeys } from '/lesson-id.js';
import { renderMarkdown, sendAiPrompt } from '/labels.js';
import { editsBetween, keystrokes, backspaces, keyDelay, findSelection } from '/code-assist-play.js';
import { createCodeCanvas } from '/code-canvas.js';
import { createMicrofeedback, planFeedback, isCue, nextCueOf } from '/code-microfeedback.js';
import { playChime } from '/chime.js';
import type { Achievement, FeedbackEvent } from '/code-microfeedback.js';
import { discloseStructure, renderStructure } from '/structure/view.js';
import type { Rendered } from '/structure/view.js';
import { elementIds, normalizeDiagram } from '/structure/model.js';
import { scopeDiagram } from '/structure/scope.js';
import { dividedBlocks, pseudoPair } from '/code-panel-model.js';
import { animationPlaceNow, bringAnimationIntoView, bringBackAnimation, dockAnimation, dockedAnimation, openAnimationOverlay, pinnedAnimationsButton, placeInView, playAnimation, requestAnimation, structureSummary, type AnimationOverlay } from '/structure/animation-present.js';
import type { Plan } from '/structure/animation.js';
import { enableStructureAsk, structureRect } from '/structure/ask.js';
import { scrollRectIntoView, seenWithin } from '/on-screen.js';
import { registerStructureSurface } from '/structure/ask-message.js';
import { createCompareView, describePart, ORIGINAL_KIND } from '/code-compare.js';
import type { CompareMatch, CompareResult } from '/code-compare.js';
import { createQuestionLayer, questionRequest } from '/code-question.js';
import { alternativesFocus, blockAlternatives, codeAlternatives, createAlternativesView, pseudocodeAlternatives, pseudocodeGroup, pseudocodeParts, toView, wholePseudocodeAlternatives } from '/code-alternatives.js';
import type { AltGroup, AltResult, AltSource } from '/code-alternatives.js';
import { activeDerivation, derivationBrief, derivationEndLabels, derivationEndNames, derivationProgress, findDerivation, implementationAt, derivationAltGroup, derivationBetween, guidePrompt, incomingDerivations, outgoingDerivations, refFromAltId, resolveImplementation, stepPrompt, intentInfo } from '/code-derivations.js';
import type { CodeDerivation } from '/code-derivations.js';
import { createDerivationView } from '/code-derivation-view.js';
import type { CodeFile, LessonFormat } from '/types/lesson.js';
import type { CodeMark } from '/code-canvas-core.js';
import { getCursor, getStack } from '/nav-history.js';
import { addSlips, slipRecord, type Slip } from '/practice-slips.js';
import { registerFilm } from '/live-voice/film.js';
import { HintClock, type HintSpot } from '/practice-hints.js';
import { codeStepsOpen, registerKeyboard, stopSteps, type VoiceStep } from '/live-voice/code-steps.js';
import { forExpert, lead, liveContext, participants, presenterStyleNow, soloNote, soloOn, speakerOf, speakerTag, voiceOf, type Participant } from '/participants.js';

/** The assistant's words are written this far apart. */
const WORD_MS = 140;
/** The picker's value for typing the whole file as one block. */
const WHOLE_FILE = 'file';
/** The file's last line that holds code (trailing blank lines left out). */
const lastLine = (source: string) => source.replace(/\s+$/, '').split('\n').length;
/** The coach looks again after this long without typing. */
const IDLE_REVIEW_MS = 5000;
/** How many celebrated achievements a review sends back (the server's MAX_ACHIEVED). */
const MAX_ACHIEVED = 60;
/** How many of the participants' past remarks on a block a review sends back (the server's limit is 12). */
const HEARD_KEPT = 8;
const INDENT = '    ';
/** The editor's font size in px: by default, and in focus mode (twice it); the range the learner can choose from. */
const BASE_FONT = 12, FOCUS_FONT = 24, MIN_FONT = 9, MAX_FONT = 48;
/** The chat's text against the code's, its smallest size, and the size style.css writes it in (--cp-zoom scales it from there). */
const TALK_OF_CODE = .8, MIN_TALK = 11, TALK_BASE = 12.5;
const FOCUS_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘⇧Enter' : 'Ctrl+Shift+Enter';
/** Where attempts were kept before IndexedDB: read to move them, emptied as they go. */
const LEGACY_KEY = 'algebench-code-practice', VIEW_KEY = 'algebench-code-practice-view';

/** One block's practice. `reviewed` is the text the coach last saw, so the next review knows what just changed;
 *  `assisted`, the reference lines the AI assistant typed (Help me); `paired`, those written in pair programming,
 *  each with the share of it the learner typed. */
interface Attempt { text: string; peeked: number[]; assisted?: number[]; paired?: Record<number, number>; reviews: Record<string, number>; celebrated: string[]; reviewed?: string; issues?: {line: number; note: string}[];
    /** What the coach found wrong so far, put right or not (practice-slips.ts). Reset keeps it: the next try is judged by it too. */
    slips?: Slip[];
    /** Microfeedback: the conceptual achievements celebrated in this attempt, by concept, never celebrated again in it (Reset starts afresh). */
    achieved?: {concept: string; message: string}[];
    /** The lines of the code (from 1) whose ✓ was rewarded (a ding and a pop): once each in this attempt, however often
     *  the line is undone and typed again (Reset starts afresh). */
    rewarded?: number[];
    /** Visual Cue: the elements of the code's structure diagram revealed in this attempt, in the order they were
     *  (accumulated progress: editing the code hides nothing again; Reset starts afresh). */
    revealed?: string[];
    /** Visual Hint: the element the coach last named as next (its `next_cue`), shown for a moment on request; never revealed by it. */
    hint?: string;
    /** Visual Cue: the code is complete (a success), so the whole diagram shows, as in Full. */
    visualDone?: boolean;
    /** This attempt's finished code already counted toward the concepts' mastery (Reset starts afresh). */
    counted?: boolean;
    /** The sections of this attempt that counted toward the concepts' mastery already, by id (Reset starts afresh). */
    progressed?: string[];
    /** The score its ring last showed, null while it showed none: the scene tree tells it (practice-progress.ts). */
    percent?: number | null;
    /** Allow alternatives: the solution the coach or Compare recognised theirs as (an alternative's id, or "expected" for
     *  this block's own), which it is scored against; absent until then. */
    solution?: string;
    /** Allow alternatives: what is remembered of another solution's lines, by its id: those Compare showed, and those the
     *  assistant typed, or typed part of. `of` is the text they are numbered in: when its pseudocode has been written again,
     *  they are carried over to the new one. */
    solutionMarks?: Record<string, LineMarks & {of: string}> }
/** Help me's reply: how it will go about it, its moves at the keyboard (each the whole editor after it), and its hand-back. */
interface AssistPlan { plan: string; steps: {say: string; code: string; derivation_step?: number; clear?: boolean; explain: string; draft?: string; notice?: string; select?: string; select_line?: number; cursor_line?: number; draw?: CodeMark[]; erase_marks?: string[];
    /** Animation Presentation: what an animation plays after this step's words (over the code); asked for as the turn arrives. */
    animate?: string; _anim?: Promise<{plan: Plan | null; reason?: string}>;
    /** Who says it: an invited participant's id (participants.ts); empty or absent, the assistant. */
    speaker?: string}[]; closing: string; needs_fix?: boolean }
/** Help me's choices kept behind "…": the everyday ones (fix, walk through, next step, compare, pair) show at once. */
const MORE_CHOICES = new Set<AssistScope>(['dryrun', 'complexity', 'section', 'all', 'quiz', 'series', 'funfact', 'mnemonic', 'improve', 'candidate', 'think', 'debug', 'hunt']);
/** The walk through the learner's code, on Help me's row and on pairing's: its words and its tooltip. */
const WALK_CHOICE: [string, string] = ['Walk me through this code', 'I go through your code piece by piece and explain it, pointing out what is wrong and where something is missing, with ideas for it. I type nothing: only what you selected, if you selected some'];
/** What the Fun fact preset asks of the assistant, and what the chat shows as the learner's message. */
const FUN_FACT_ASKED = 'Tell me a fun fact about this algorithm.';
const FUN_FACT_REQUEST = `${FUN_FACT_ASKED} One fact: where it came from, a surprising place it is used, or a quirk of how it works. Only what you are sure is true: no dates, names or numbers you are unsure of, and don't overstate (the idea behind something is not its exact code). Explain it on the code where it fits, and type nothing in my editor.`;
/** What the Mnemonic preset asks of the assistant, and what the chat shows as the learner's message. */
const MNEMONIC_ASKED = 'If I asked you to give me a one-sentence mnemonic for this algorithm, what would you say?';
const MNEMONIC_REQUEST = `${MNEMONIC_ASKED} One sentence that is easy to remember and holds the algorithm's key idea, the part that makes it work, not its name or a summary of every line. Then say in a sentence or two how it maps onto the code, pointing at the lines it stands for, and type nothing in my editor.`;
/** What the "What should I improve?" preset asks. The record of their mistakes goes with it (practice-slips.ts), and how to read it is the handler's (code_assist). */
const IMPROVE_ASKED = 'Going by the mistakes I made here, what should I improve?';
/** What the Reason through complexity preset asks of the assistant. */
const COMPLEXITY_REQUEST = 'Reason through the runtime and space complexity, and explain it on the code.';
/** What the Dry run preset asks: executing the code by hand, as a coder debugging it in their head. */
const DRY_RUN_ASKED = 'Dry-run my code: execute it step by step.';
const DRY_RUN_REQUEST = `Dry-run my code in your head, typing nothing. Pick one small input that reaches every branch and first note the call with it beside the function header (\`bfs(3, adj, 0)\`). Then run the code in execution order, a step per line or decision, noting the values it changes beside the line (\`i = 2\`), replacing stale ones. Evaluate each condition on the real values. In a loop trace the first passes, skip the repeats, trace the last pass and the exit. Animate its data structure on that input (\`animate\`). Stop at a bug without fixing it. End with the result, checked.`;
/** How much a pairing turn helps (Pair with me), most first: the choice stays until changed. */
type HintLevel = 'direct' | 'point' | 'question' | 'vague';
const HINT_LEVELS: {level: HintLevel; label: string; title: string; start: string; noun: string}[] = [
    {level: 'direct', label: 'Direct', title: 'I start each line, and hint plainly when you ask or a line goes wrong', start: '', noun: 'Hint'},
    {level: 'point', label: 'Point', title: 'I select the code and ask about it, then leave your cursor where to work. I write no code, at most an example in a comment', start: 'OK, you type. After each line you finish, I\'ll point at the code and ask about it, without writing it.', noun: 'Look here'},
    {level: 'question', label: 'Question', title: 'I only ask a question, for you to reason it out', start: 'OK, you type. After each line you finish, I\'ll only ask you a question to reason through.', noun: 'Question'},
    {level: 'vague', label: 'Vague', title: 'I only say what may break, not where or how to fix it', start: 'OK, you type. After each line you finish, I\'ll only say what may break, not where.', noun: 'Think about'},
];
/** The modes that run stage after stage with a director's note: the assistant keeps the editor between turns. */
const STAGED = new Set<string>(['candidate', 'think', 'debug']);
const TYPE_HERE = 'Type the code here, from memory if you can. Ask or explain anything in a # comment: the coach answers.';
const PROVE_HERE = 'Write the proof here, in your own words, a line for each thing you claim and why. Ask anything in a # comment: the coach answers.';
/** Structured English pseudocode (docs/pseudocode-language.md), a proof text too: wording is the learner's own, so text is not matched. */
const isPseudocode = (language?: string): boolean => /^(pseudo(code)?|proof)$/i.test(language?.trim() ?? '');
type AssistScope = 'next' | 'section' | 'all' | 'fix' | 'narrate' | 'complexity' | 'dryrun' | 'funfact' | 'mnemonic' | 'improve' | 'ask' | 'quiz' | 'series' | 'grade' | 'pairing' | 'pair' | 'hint' | 'finish' | 'candidate' | 'think' | 'debug' | 'hunt';
/** One question of a quiz (Quiz me), and how it went: sent with the next ask, so the questions build on each other. */
interface QuizTurn { question: string; kind: 'type' | 'answer'; outcome: 'correct' | 'partly' | 'incorrect' | 'shown' | 'skipped'; answer: string }
type AssistStep = AssistPlan['steps'][number];
/** Ask me a question (the code_quiz expert): the question, how it is answered, and what it expects (kept until judged). */
interface QuizAsk { plan: string; steps: AssistStep[]; question: string; kind: 'type' | 'answer'; answer_key: string }
interface QuizGrade { verdict: 'correct' | 'partly' | 'incorrect' | 'question'; steps: AssistStep[]; feedback: string }
/** How long a voice may stay silent (preparing, or stuck) before its words are left on screen and the turn goes on. */
const STALL_MS = 30000;
const QUIZ_VERDICTS: Record<string, string> = {correct: 'Correct', partly: 'Partly right', incorrect: 'Not quite', question: 'Your question'};
/** A sentence that opens with a line's number ("13. satırda …", Turkish for "on line 13") is no list of one. */
const notAList = (text: string) => (text.match(/^\s*\d+\.\s/gm) ?? []).length === 1 ? text.replace(/^(\s*\d+)\.(?=\s)/m, '$1\\.') : text;
interface Review { complete?: boolean; /** Allow alternatives: the solution it was judged by; empty while the text fits several. */ reference?: string; /** Added here, not by the expert: that their approach was just recognised, or changed. */ approach?: string; score: number; verdict: string; commentary: string; direction: string; reply?: string; reminder?: string; show?: string; line_notes: {line: number; note: string}[]; achievements?: Achievement[];
    /** What invited participants say after the review, in their roles. */
    remarks?: {speaker: string; say: string}[];
    /** Timed hints for the lines still to put right or to write. */
    line_hints?: {line: number; hints: string[]}[] }

const VERDICTS: Record<string, string> = {correct: 'Correct', close: 'Close', partial: 'Partly there', off_track: 'Off track', empty: 'Nothing yet'};

function loadJson<T>(key: string, fallback: T): T {
    try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback; } catch { return fallback; }
}
function saveJson(key: string, value: unknown) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: the practice lasts the session */ }
}
const svg = (d: string, size = 13, width = 2): string =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/** The side sections' fold chevrons (side-sections.ts), and the two headers' icons: a keyboard, the coach's spark. */
const ICON_FOLD = svg('<path d="M6 9l6 6 6-6"/>', 12, 2.2), ICON_UNFOLD = svg('<path d="M6 15l6-6 6 6"/>', 12, 2.2);
const ICON_TYPE = svg('<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h1M10.5 10h1M14.5 10h1M8 14h8"/>');
/** A line the AI assistant typed (Help me): its spark, where a seen line has the eye. */
const ICON_AI = '<svg class="cp-ai-mark" viewBox="0 0 24 24" width="10" height="10" fill="currentColor" aria-label="typed by the AI"><path d="M12 2l2.4 7.1L22 12l-7.6 2.9L12 22l-2.4-7.1L2 12l7.6-2.9z"/></svg>';
/** A line written in pair programming: the assistant's spark and the learner's figure, side by side. */
const ICON_PAIR = '<svg class="cp-pair-mark" viewBox="0 0 34 24" width="14" height="10" aria-label="written with the AI"><path fill="#a78bfa" d="M10 2l2.1 6.4L18 11l-5.9 2.6L10 20l-2.1-6.4L2 11l5.9-2.6z"/><circle cx="26" cy="7" r="4" fill="#4fb39a"/><path fill="#4fb39a" d="M19 21c0-4.4 3.1-7 7-7s7 2.6 7 7z"/></svg>';
const ICON_SEEN = '<svg class="cp-eye" viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-label="seen"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICON_DOC = svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>');
const ICON_CODE = svg('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>');
/** Visual Hint: a light bulb. */
const ICON_HINT = svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>');
/** Visual Cue: dock it to the right of the code, or back to its tab. */
const ICON_DOCK = svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M14 4v16"/><path d="M16.5 9.5l2 2.5-2 2.5"/>');
const ICON_UNDOCK = svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M14 4v16"/><path d="M18.5 9.5l-2 2.5 2 2.5"/>');
/** How much of the structure diagram Visual Cue shows: what is revealed, that and the silhouettes of the rest, or all of it
 *  (revealing nothing by it). */
type VisualMode = 'hidden' | 'partial' | 'full';
/** Focus mode fills the window and comes back to the panel: arrows out to the corners, then back in. */
const ICON_FOCUS = WINDOW_FULLSCREEN_ICON, ICON_FOCUS_EXIT = WINDOW_EXIT_FULLSCREEN_ICON;
const ICON_NEXT = svg('<path d="M4 12h14M13 6l6 6-6 6"/>');
const ICON_COACH = svg('<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/>');

function foldButton(): HTMLButtonElement {
    const b = document.createElement('button');b.type = 'button';b.className = 'side-head-btn side-fold-btn';return b;
}
function paintFold(b: HTMLButtonElement, folded: boolean, title: string) {
    b.innerHTML = folded ? ICON_UNFOLD : ICON_FOLD;b.title = title;
    b.setAttribute('aria-label', title);b.setAttribute('aria-expanded', String(!folded));
}

export function setupCodePractice(): void {
    const doc = document.getElementById('tab-doc');
    if (!doc) return;
    const prefs = loadJson<{/** Game Film: the learner turned recording on. */ film?: boolean;allowAlternatives?: boolean; coach?: boolean; hints?: boolean; speak?: boolean; height?: number; reportHeight?: number; reportFolded?: boolean; codeFolded?: boolean; docFolded?: boolean; focusReportHeight?: number; font?: number; focusFont?: number; hintLevel?: HintLevel; pairKey?: string;
        /** Visual Cue's presentation (never what is revealed): its tab, docked or not and how wide, and how much it shows. */
        visualTab?: 'code' | 'visual'; visualDocked?: boolean; visualWidth?: number; visualMode?: VisualMode; recipeFolded?: boolean; structureFolded?: boolean}>(VIEW_KEY, {});
    // Attempts live in IndexedDB (practice-store.ts), one per lesson and block; this session's are cached here.
    const store = createPracticeStore<Attempt>();
    const cache = new Map<string, Attempt>();
    const legacy = loadJson<Record<string, Attempt>>(LEGACY_KEY, {});
    let saveTimer = 0;

    // Type along starts folded on every load; opening it is a choice made each time, never restored from a past visit.
    const root = el('section', 'code-practice');root.hidden = true;
    // Headers as the side panel's sections (Proof, Chat): accent icon, small-caps title, fold chevron; the header folds.
    const head = el('div', 'side-section-head side-section-foldable cp-head');
    const title = el('span', 'side-section-title');title.textContent = 'Type along';
    const toggle = foldButton();
    const target = el('span', 'cp-target');
    const targetText = el('span', '');
    // Several functions to pick from: the header still reads as one (the name, the file, the lines), with a ▾; the
    // picker itself lies unseen over it, so a click there opens the native list.
    const chooser = el('span', 'cp-target-choose');
    const picker = document.createElement('select');picker.className = 'cp-target-pick';picker.hidden = true;
    picker.setAttribute('aria-label', 'Function to type');
    chooser.append(targetText, picker);
    target.append(chooser);
    // The header folds on a click: choosing a function must not.
    picker.addEventListener('click', e => e.stopPropagation());
    picker.addEventListener('change', () => {
        // The whole file, typed as one block where the run stands: every function, and the lines around them.
        if (picker.value === WHOLE_FILE && current) { pinned = {file: current.file.id, place: `${state.currentSceneIndex}/${state.currentStepIndex}`, from: 1, to: lastLine(current.file.source)};retarget();return; }
        const block = current?.blocks().find(b => String(b.from) === picker.value);
        if (!block || !current) return;
        // A function the run never enters has no state to go to: it is typed where the run stands.
        if (block.run === false) { pinned = {file: current.file.id, place: `${state.currentSceneIndex}/${state.currentStepIndex}`, from: block.from, to: block.to};retarget(); }
        else { pinned = null;current.jumpTo(block);retarget(); }
    });
    const total = el('span', 'cp-total');total.setAttribute('role', 'status');
    const tools = el('div', 'cp-tools');
    const hide = tool('Hide code', 'Hide the code in the Code panel: lines typed without seeing them score in full');
    hide.insertAdjacentHTML('afterbegin', HIDE_CODE_ICON);
    const coach = tool('✦ Coach', 'The coach reviews your code on each new line and after a 5 s pause');
    const hint = tool('Hint', 'Hints: the coach also says how to begin and what to write next, and when you pause on a line that isn\'t done, gives up to three hints for it, each saying more. Off, it only comments on what you typed');
    const allowAlt = tool('', '');allowAlt.classList.add('cp-allow-alt');allowAlt.hidden = true;
    const reset = tool('Reset', 'Start this block again');
    // Speaker, as on the state player: the coach's commentary is read aloud while it is on.
    const speak = tool('', '');speak.classList.add('cp-speak');
    speak.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
    // The bulb its hints show on the line.
    hint.classList.add('cp-hint-tool');hint.innerHTML = `${ICON_HINT}<span>Hint</span>`;
    tools.append(hide, coach, hint, allowAlt, speak, reset);
    head.insertAdjacentHTML('beforeend', ICON_TYPE);
    head.append(title, target, toggle);
    const bodyEl = el('div', 'cp-body');
    bodyEl.append(tools);
    const chips = el('div', 'cp-sections');
    const editor = el('div', 'cp-editor');
    const gutter = el('div', 'cp-gutter');gutter.setAttribute('aria-hidden', 'true');
    const stack = el('div', 'cp-stack');
    const paint = el('pre', 'cp-paint');paint.setAttribute('aria-hidden', 'true');
    const input = el('textarea', 'cp-input');
    input.spellcheck = false;input.wrap = 'off';input.setAttribute('autocapitalize', 'off');input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocorrect', 'off');
    // Code, not prose: the system's "double space adds a period" (macOS) would turn two spaces into ". ". It arrives
    // as ". " typed after the space, or as the space selected and replaced by ". "; either is refused and the spaces
    // go in as typed. Whatever slips past (another way of putting it in) is undone right after (doubleSpacePeriod).
    input.addEventListener('beforeinput', e => {
        if (e.inputType !== 'insertText' && e.inputType !== 'insertReplacementText') return;
        const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
        if (text !== '. ') return;
        const s = input.selectionStart, en = input.selectionEnd, v = input.value;
        if (s === en && v[s - 1] === ' ') { e.preventDefault();document.execCommand('insertText', false, ' '); }
        else if (en - s === 1 && v[s] === ' ') { e.preventDefault();document.execCommand('insertText', false, '  '); }
    });
    let typedValue = '', typedCaret = 0;
    const noteTyped = () => { typedValue = input.value;typedCaret = input.selectionEnd; };
    input.addEventListener('keyup', noteTyped);input.addEventListener('pointerup', noteTyped);input.addEventListener('focus', noteTyped);
    input.addEventListener('input', e => {
        const kind = (e as InputEvent).inputType;
        if ((kind === 'insertText' || kind === 'insertReplacementText') && input.value.includes('. ')) {
            const at = doubleSpacePeriod(typedValue, typedCaret, input.value);
            // Just after this edit (an edit can't be made inside another one), as one undoable keystroke.
            if (at !== null) queueMicrotask(() => {
                if (input.value[at] !== '.') return;
                input.setSelectionRange(at, at + 1);document.execCommand('insertText', false, ' ');input.setSelectionRange(at + 2, at + 2);
            });
        }
        noteTyped();
    });
    input.setAttribute('aria-label', 'Type the code');input.placeholder = TYPE_HERE;
    stack.append(paint, input);editor.append(gutter, stack);
    const cheer = el('div', 'cp-cheer');cheer.hidden = true;cheer.setAttribute('role', 'status');
    // The review keeps one height, the learner's to drag (its top edge), so a new review never moves the editor.
    const reportGrip = el('div', 'cp-report-grip');reportGrip.setAttribute('role', 'separator');reportGrip.setAttribute('aria-orientation', 'horizontal');
    reportGrip.setAttribute('aria-label', 'Resize the coach\'s review and Game Film');reportGrip.title = 'Click to fold · drag to resize · double-click to reset';
    // The review's bar: its title folds the review away (its verdict stays on the bar), the rest of it is the grip.
    reportGrip.classList.add('side-section-head', 'side-section-foldable');
    // Two tabs share the pane: the coach's review, and Game Film.
    const lowerTabs = el('span', 'cp-tabs');lowerTabs.setAttribute('role', 'tablist');
    const [reviewTab, filmTab] = ['Coach review', 'Game Film'].map((text, j) => {
        const b = el('button', 'cp-tab');b.type = 'button';b.setAttribute('role', 'tab');b.textContent = text;b.setAttribute('aria-selected', String(!j));lowerTabs.append(b);return b;
    }) as [HTMLButtonElement, HTMLButtonElement];
    reviewTab.classList.add('cp-review-tab');
    const reportToggle = foldButton();
    const reportSummary = el('span', 'cp-report-summary');
    reportGrip.insertAdjacentHTML('beforeend', ICON_COACH);
    reportGrip.append(lowerTabs, reportSummary, reportToggle);
    const report = el('div', 'cp-report');report.setAttribute('aria-live', 'polite');
    const MAX_MESSAGES = 30;
    const WELCOME = 'OK, let\'s start coding. I\'ll guide you along the way. You can talk to me in comments: explain your thinking or ask me anything about the code.';
    const EMPTY_REPORT = 'The coach reviews each new line and after a pause.';
    /** The chat has offered to record Game Film since it was last empty. */
    let filmOffered = false;
    const clearReport = () => { filmOffered = false;reportSummary.textContent = '';reportGrip.classList.remove('fresh', 'perfect');report.replaceChildren(Object.assign(el('div', 'cp-report-empty'), {textContent: EMPTY_REPORT})); };
    clearReport();
    // Read at the bottom, the thread stays at the bottom: whatever grows it (words as they're said, the reply's
    // rendered markdown, Help me, a quiz card, the pane itself resized) keeps the newest line in view. Scrolled up
    // to read back, it stays put. A replay scrolls to each bubble it says itself.
    let reportPinned = true;
    report.addEventListener('scroll', () => { reportPinned = report.scrollTop + report.clientHeight >= report.scrollHeight - 24; }, {passive: true});
    const keepReportPinned = () => { if (reportPinned && !replaying) report.scrollTop = report.scrollHeight; };
    new MutationObserver(keepReportPinned).observe(report, {childList: true, subtree: true, characterData: true});
    new ResizeObserver(keepReportPinned).observe(report);
    // The editor's own header, as the review's: what it holds and how much of it is typed exactly.
    // A part of Type along, not a pane of its own: its header folds it (the review takes the room) but sizes nothing.
    const codeHead = el('div', 'side-section-head side-section-foldable cp-code-head');
    const codeTitle = el('span', 'side-section-title');codeTitle.textContent = 'Your code';
    const codeSummary = el('span', 'cp-code-summary');
    const codeToggle = foldButton();
    codeHead.insertAdjacentHTML('beforeend', ICON_CODE);
    // The score ring sits with the code it scores.
    codeHead.append(codeTitle, codeSummary, total, codeToggle);
    // Visual Cue: the code's structure diagram, beside the editor (docked) or in its place (its tab). Built here;
    // what it shows is decided further down (paintVisual), once the attempt it belongs to exists.
    const work = el('div', 'cp-work');
    const visual = el('div', 'cp-visual');visual.hidden = true;visual.setAttribute('role', 'region');visual.setAttribute('aria-label', 'Visual Cue');
    const visualBar = el('div', 'cp-visual-bar');
    const visualTitle = el('span', 'cp-visual-title');visualTitle.textContent = 'Visual Cue';
    const visualModes = el('span', 'cp-visual-modes');visualModes.setAttribute('role', 'group');visualModes.setAttribute('aria-label', 'How much of the diagram shows');
    const modeButton = (mode: VisualMode, text: string, title: string) => {
        const b = el('button', 'cp-visual-mode');b.type = 'button';b.textContent = text;b.title = title;b.dataset.mode = mode;visualModes.append(b);return b;
    };
    modeButton('hidden', 'Hidden', 'Only what your code has established so far');
    modeButton('partial', 'Partial', 'What your code has established, and the silhouettes of what is still to come (no text)');
    modeButton('full', 'Full', 'The whole diagram, for a look ahead (what you have revealed is kept)');
    const dockBtn = el('button', 'cp-visual-dock');dockBtn.type = 'button';
    // Visual Hint: what comes next, faded in for a moment and out again; it reveals nothing.
    const hintBtn = el('button', 'cp-visual-hint');hintBtn.type = 'button';hintBtn.innerHTML = `${ICON_HINT}<span>Hint</span>`;
    // The animations pinned for this step (structure/animation-store.ts), listed under ⋯ and brought back by a click.
    const pinnedList = pinnedAnimationsButton(animationPlaceNow, rec => bringBack(rec));
    visualBar.append(visualTitle, pinnedList.el, hintBtn, visualModes, dockBtn);
    const visualHost = el('div', 'cp-visual-host');
    const visualEmpty = el('div', 'cp-visual-empty');visualEmpty.hidden = true;
    visualEmpty.textContent = 'The structure appears here, a piece at a time, as your code builds it.';
    // The structure as revealed, then the code's Algorithm Recipe (its steps as a cheat sheet), revealed the same way:
    // each folds away (kept per viewer).
    const recipeBox = el('details', 'cp-recipe');recipeBox.hidden = true;recipeBox.open = !prefs.recipeFolded;
    const recipeHead = el('summary', 'cp-recipe-head');recipeHead.textContent = 'Algorithm Recipe';
    const recipeHost = el('div', 'cp-recipe-host');
    recipeBox.append(recipeHead, recipeHost);
    recipeBox.addEventListener('toggle', () => { prefs.recipeFolded = !recipeBox.open;savePrefs(); });
    const visualStage = el('div', 'cp-visual-stage');visualStage.append(visualHost, visualEmpty);
    const structBox = el('details', 'cp-recipe cp-structure-section');structBox.open = !prefs.structureFolded;
    const structHead = el('summary', 'cp-recipe-head');structHead.textContent = 'Illustration';
    structBox.append(structHead, visualStage);
    structBox.addEventListener('toggle', () => { prefs.structureFolded = !structBox.open;savePrefs(); });
    const visualScroll = el('div', 'cp-visual-scroll');visualScroll.append(structBox, recipeBox);
    visual.append(visualBar, visualScroll);
    const visualSplit = el('div', 'cp-visual-split');visualSplit.hidden = true;visualSplit.setAttribute('role', 'separator');visualSplit.setAttribute('aria-orientation', 'vertical');
    visualSplit.setAttribute('aria-label', 'Resize Visual Cue');visualSplit.title = 'Drag to resize · double-click to reset';
    work.append(editor, visualSplit, visual);
    // Its tab beside "Your code" on the editor's header (not docked); the header still folds the code on a click elsewhere.
    const tabs = el('span', 'cp-tabs');tabs.hidden = true;tabs.setAttribute('role', 'tablist');
    const tabButton = (text: string) => { const b = el('button', 'cp-tab');b.type = 'button';b.setAttribute('role', 'tab');b.textContent = text;tabs.append(b);return b; };
    const codeTabBtn = tabButton('Your code'), visualTabBtn = tabButton('Visual Cue');
    codeTitle.after(tabs);
    bodyEl.append(codeHead, chips, work, cheer, reportGrip, soloNote(), report);
    // The top edge resizes the panel, as the side panel's edge does; double-click returns to the default height.
    const grip = el('div', 'cp-resize');grip.setAttribute('role', 'separator');grip.setAttribute('aria-orientation', 'horizontal');
    grip.setAttribute('aria-label', 'Resize the Type along panel');grip.title = 'Drag to resize · double-click to reset';
    root.append(grip, head, bodyEl);
    doc.append(root);
    const MIN_HEIGHT = 160;
    function setHeight(px: number | null) {
        if (px == null) { root.style.removeProperty('flex');root.style.removeProperty('max-height');root.style.removeProperty('--cp-h');return; }
        const max = Math.max(MIN_HEIGHT, doc!.clientHeight - 80);
        const h = Math.round(Math.max(MIN_HEIGHT, Math.min(max, px)));
        root.style.flex = `0 0 ${h}px`;root.style.maxHeight = 'none';root.style.setProperty('--cp-h', `0 0 ${h}px`);
    }
    if (prefs.height) setHeight(prefs.height);
    grip.addEventListener('pointerdown', e => {
        if (!root.classList.contains('open')) return;
        e.preventDefault();grip.setPointerCapture(e.pointerId);grip.classList.add('dragging');
        const startY = e.clientY, startH = root.offsetHeight;
        document.body.style.cursor = 'row-resize';document.body.style.userSelect = 'none';
        const move = (ev: PointerEvent) => setHeight(startH + startY - ev.clientY);
        const up = () => {
            grip.removeEventListener('pointermove', move);grip.classList.remove('dragging');
            document.body.style.cursor = '';document.body.style.userSelect = '';
            prefs.height = root.offsetHeight;savePrefs();
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', up, {once: true});
        grip.addEventListener('pointercancel', up, {once: true});
    });
    grip.addEventListener('dblclick', () => { prefs.height = undefined;setHeight(null);savePrefs(); });
    function foldCode(folded: boolean) {
        root.classList.toggle('cp-code-folded', folded);codeHead.classList.toggle('folded', folded);codeHead.classList.toggle('side-section-folded', folded);
        paintFold(codeToggle, folded, folded ? 'Show the code' : 'Fold the code down to its header');
    }
    foldCode(!!prefs.codeFolded);
    const flipCode = () => { prefs.codeFolded = !root.classList.contains('cp-code-folded');foldCode(prefs.codeFolded);savePrefs(); };
    codeToggle.addEventListener('click', e => { e.stopPropagation();flipCode(); });
    codeHead.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) flipCode(); });
    const REPORT_HEIGHT = 140;
    const setReportHeight = (px: number) => {
        // Leave the editor room when the panel is showing (a collapsed panel has no height to measure).
        const max = bodyEl.clientHeight > 0 ? Math.max(48, bodyEl.clientHeight - 120) : px;
        bodyEl.style.setProperty('--report-h', `${Math.round(Math.max(48, Math.min(px, max)))}px`);
    };
    setReportHeight(prefs.reportHeight ?? REPORT_HEIGHT);
    /** A pane's header is its grip too: a drag resizes the pane under it, a click (no drag) folds it, a double click resets it. */
    function paneGrip(head: HTMLElement, height: () => number, does: {set: (px: number) => void; done: () => void; flip: () => void; reset: () => void}) {
        let dragged = false;
        const onButton = (e: Event) => !!(e.target as HTMLElement).closest('button');
        head.addEventListener('pointerdown', e => {
            dragged = false;
            if (onButton(e) || head.classList.contains('folded')) return;
            e.preventDefault();head.setPointerCapture(e.pointerId);
            const startY = e.clientY, startH = height();
            const move = (ev: PointerEvent) => {
                if (!dragged && Math.abs(ev.clientY - startY) < 4) return;
                if (!dragged) { dragged = true;head.classList.add('dragging');document.body.style.cursor = 'row-resize';document.body.style.userSelect = 'none'; }
                does.set(startH + startY - ev.clientY);
            };
            const up = () => {
                head.removeEventListener('pointermove', move);
                if (!dragged) return;
                head.classList.remove('dragging');
                document.body.style.cursor = '';document.body.style.userSelect = '';
                does.done();savePrefs();
            };
            head.addEventListener('pointermove', move);
            head.addEventListener('pointerup', up, {once: true});
            head.addEventListener('pointercancel', up, {once: true});
        });
        head.addEventListener('click', e => { if (!dragged && !onButton(e)) does.flip(); });
        head.addEventListener('dblclick', e => { if (!onButton(e)) { does.reset();savePrefs(); } });
    }
    function foldReport(folded: boolean) {
        report.hidden = folded;reportGrip.classList.toggle('folded', folded);reportGrip.classList.toggle('side-section-folded', folded);
        paintFold(reportToggle, folded, folded ? 'Show the pane' : 'Fold the pane down to its header');
    }
    foldReport(!!prefs.reportFolded);
    /** The coach's review in view: unfolded, its tab in front. */
    const reviewInView = () => { if (report.hidden) foldReport(false);if (root.classList.contains('cp-film-open')) void openFilmPanel(false); };
    const flipReport = () => {
        if (!coachPressed() && !root.classList.contains('cp-film-open') && !root.classList.contains('cp-alt-comparing')) { void openFilmPanel(true);return; }   // without the coach the film is all there is
        prefs.reportFolded = !report.hidden;foldReport(prefs.reportFolded);savePrefs();if (!report.hidden) reportGrip.classList.remove('fresh'); };
    reportToggle.addEventListener('click', e => { e.stopPropagation();flipReport(); });
    const lowerHeight = () => root.classList.contains('cp-film-open') ? film.el.offsetHeight : report.offsetHeight;
    paneGrip(reportGrip, lowerHeight, {set: setReportHeight, flip: flipReport,
        done: () => { if (focused) prefs.focusReportHeight = lowerHeight();else prefs.reportHeight = lowerHeight(); },
        reset: () => {
            if (focused) { prefs.focusReportHeight = undefined;setReportHeight(focusReportDefault()); }
            else { prefs.reportHeight = undefined;setReportHeight(REPORT_HEIGHT); }
        }});
    // Fold the Doc away to give Type along the whole tab; the Doc's own toolbar gets the switch.
    // The Doc gets the same header: its fold chevron shows only when Type along is there to take the room.
    const docHead = el('div', 'side-section-head doc-head');
    const docTitle = el('span', 'side-section-title');docTitle.textContent = 'Doc';
    const docToggle = foldButton();
    docHead.insertAdjacentHTML('beforeend', ICON_DOC);
    docHead.append(docTitle, docToggle);
    const content = document.getElementById('explanation-content');
    function foldDoc(folded: boolean) {
        doc!.classList.toggle('doc-folded', folded);docHead.classList.toggle('side-section-folded', folded);
        paintFold(docToggle, folded, folded ? 'Show the Doc' : 'Fold the Doc down to its header (the sections below get the room)');
    }
    if (content) { doc.prepend(docHead);foldDoc(!!prefs.docFolded); }
    const flipDoc = () => { if (docToggle.hidden) return;prefs.docFolded = !doc!.classList.contains('doc-folded');foldDoc(prefs.docFolded);savePrefs(); };
    docToggle.addEventListener('click', e => { e.stopPropagation();flipDoc(); });
    docHead.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) flipDoc(); });

    let current: CodeView | null = null, key = '', block = '', sections: CodeSection[] = [];
    /** The derivation this block is being worked through (Code it / Let me code), while Type along stays on it. */
    let deriving: {id: string; key: string; floor?: number} | null = null;   // floor: steps Code it has moved past
    let focused = false, setFocus: (on: boolean) => void = () => {};
    /** This block's film is looked up: whether its recording goes on is known. */
    let filmReady: Promise<void> = Promise.resolve();
    /** Game Film: the recording of this block going on (null: off, or nothing typed yet), and, while a film plays in the
     *  editor, the learner's own code, put aside. */
    let recorder: FilmRecorder | null = null, filmKept: {text: string; from: number; to: number} | null = null;
    let wasHidden = true;   // root.hidden as last told to the Code panel
    // The Question tool put down (another block, Reset): set once it exists.
    let clearQuestion = () => {}, questionAnswered = () => {};
    const focusReportDefault = () => Math.round(window.innerHeight * .34);
    let attempt: Attempt = {text: '', peeked: [], reviews: {}, celebrated: []};
    /** `score` is always against this block's own code; `shownScore` is what the learner sees: against the solution recognised as theirs, null while none is. */
    let shownScore: PracticeScore | null = null, shownOn = '';   // the other solution's text it is against, or empty
    let score: PracticeScore | null = null, tokens: CodeToken[] = [], tokenText = '';
    /**
     * A line's ✓ is rewarded as it appears: a ding, and its mark popping with a sparkle and the line glowing. The
     * gutter and the painted text are redrawn on every keystroke, so each typed row's reward start is kept here and
     * the redraw resumes it where it was (a negative delay), or the next key would cut it off.
     */
    const rewardAt = new Map<number, number>();
    const REWARD_MS = 900;
    const rewarding = (j: number): number | null => {
        const at = rewardAt.get(j);
        if (at == null) return null;
        const elapsed = performance.now() - at;
        if (elapsed < REWARD_MS) return elapsed;
        rewardAt.delete(j);return null;
    };
    const markReward = (row: HTMLElement, elapsed: number) => { row.classList.add('cp-flash');row.style.setProperty('--flash-delay', `${-Math.round(elapsed)}ms`); };
    // Bug hunt: the assistant slipped one bug into the code and the learner looks for it. `saved` is the attempt as
    // it was (the hunt works on a copy, and nothing of it is stored); `before` the editor to put back; `secret` the
    // assistant's private note on the bug; `seen` the editor at the last turn, to tell what the learner added since.
    const huntPast: string[] = [];   // the bugs planted so far this session: the next one is another
    let hunt: {saved: Attempt; before: string; secret: string; found: boolean; hints: number; seen: string; nudged: number} | null = null, huntIdle = 0;
    // The lines the app itself says (not written by the AI on the spot). In another language, the assistant
    // renders them once and they are kept; until then, and in English, these are said.
    const SAID = {
        huntAsk: 'Give me a bug to find: slip one into the code, and I\'ll hunt for it.',
        huntStart: 'Done: there is one bug in the code now. It still runs, but it gives a wrong answer on some input. Find it: tell me what you think, or reason in comments in the code and press Enter. You can fix it too.',
        huntStuck: 'Stuck? Tell me what you have checked so far, or ask for a hint.',
        huntHint: 'Want a hint? I can narrow down where to look.',
        huntWon: 'Bug found! Nice hunting.',
        pairNudge: 'Need a hand with this line? I can give you a hint, or finish it.',
        // A derivation's Code it / Let me code.
        codeItWhere: 'To code it, open {path} on a step that shows {target}.',
        codeItReplace: 'The editor for {target} already has code. This starts again from {source}, so it replaces what is there.',
        replaceStart: 'Replace and start',
        keepMine: 'Keep my code',
        // Endings and short replies.
        stillPairing: "Still pairing. Finish a line and I'll take my turn.",
        derivationDone: 'The code is already {target}: nothing is left of this derivation.',
        interviewOver: 'OK, the interview is over. The code so far is yours to carry on with.',
        thinkStopped: "OK, I'll stop there. The notes and the code so far are yours to carry on with.",
        huntOver: 'OK, the hunt is over. Your code is back as you left it.',
        debugStopped: "OK, I'll stop there. My notes and the code are yours to carry on with.",
        // Allow alternatives: which solution theirs is, said when that is first recognised or changes.
        approachTaken: 'I see you are going with “{now}”, so I judge and score your code as that one.',
        approachChanged: 'You changed approach, from “{before}” to “{now}”. I judge and score your code as that one now.',
        compareFirst: 'Type some code first, then I can compare it with the original.',
        askAnyTime: 'OK. Ask me about them any time.',
        keyboardYours: 'OK, the keyboard is yours again.',
    };
    type SaidKey = keyof typeof SAID;
    const saidKeys = Object.keys(SAID) as SaidKey[];
    const ownLine = saidLines('cp', SAID);
    let notes = new Map<number, string>(), cheerTimer = 0, reviewSeq = 0, lastReviewed = '', idle = 0, highlightTimer = 0;
    // Coach, Hint and the speaker are on until the learner turns them off.
    coach.setAttribute('aria-pressed', String(prefs.coach !== false));
    hint.setAttribute('aria-pressed', String(prefs.hints !== false));
    // The coach's controls and its review show only while the coach is on.
    for (const b of [hint, speak]) b.classList.add('cp-coach-only');
    const paintCoach = () => root.classList.toggle('coach-off', coach.getAttribute('aria-pressed') !== 'true');
    paintCoach();
    paintSpeak(prefs.speak !== false);

    function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] {
        const node = document.createElement(tag);node.className = cls;return node;
    }
    function tool(text: string, title: string) {
        const b = el('button', 'cp-tool');b.type = 'button';b.textContent = text;b.title = title;return b;
    }
    /** The Coach button is on (the learner's setting). */
    const coachPressed = () => coach.getAttribute('aria-pressed') === 'true';
    /** The coach takes part: not in solo, where only the live voice does. */
    const coachOn = () => coachPressed() && !soloOn();
    /** The speaker button is on (the learner's setting). */
    const speakPressed = () => speak.getAttribute('aria-pressed') === 'true';
    /** Type along is on screen: open, and not in a hidden tab or a folded panel. */
    const shownNow = () => !root.hidden && root.classList.contains('open') && root.isConnected && (root.checkVisibility?.() ?? root.offsetParent !== null);
    /** The coach speaks: the speaker on, and only while Type along can be seen. */
    const speakOn = () => speakPressed() && shownNow();
    /** What the coach says the same way again and again (hello, welcome back, on to the next function, a mode ended), not
     *  about what the learner wrote, is heard in focus mode only. Beside the lesson it is there to read, with its Replay. */
    const routineAloud = () => focused && speakOn();
    const hintsOn = () => hint.getAttribute('aria-pressed') === 'true';
    const savePrefs = () => saveJson(VIEW_KEY, {film: prefs.film, allowAlternatives: prefs.allowAlternatives, coach: coachPressed(), hints: hintsOn(), speak: speakPressed(), height: prefs.height, reportHeight: prefs.reportHeight,
        reportFolded: prefs.reportFolded, codeFolded: prefs.codeFolded, docFolded: prefs.docFolded, focusReportHeight: prefs.focusReportHeight, font: prefs.font, focusFont: prefs.focusFont, hintLevel: prefs.hintLevel, pairKey: pairing ? key : undefined,
        visualTab: prefs.visualTab, visualDocked: prefs.visualDocked, visualWidth: prefs.visualWidth, visualMode: prefs.visualMode});
    function paintSpeak(on: boolean) {
        speak.setAttribute('aria-pressed', String(on));
        speak.title = on ? 'Reading the coach aloud · click to stop' : 'Read the coach\'s commentary aloud';
        speak.setAttribute('aria-label', speak.title);
    }
    /** The review as it is spoken: the commentary and what to do next, without markdown. */
    let spoken = '';
    let coachTalking = false;
    /** The lesson's chat is answering, presenting or speaking (its voice, not the coach's). */
    const chatTalking = () => !!window.algebenchChatBusy?.() || presenting() || (!coachTalking && !!window.algebenchTTSActive?.());
    /**
     * Speak the review, then `then`. While the chat is talking the coach doesn't talk over it: it waits, and speaks
     * once the chat is done (the newest review, if more came meanwhile).
     */
    let held: {text: string; then?: () => void} | null = null, holdTimer = 0;
    /** Type along was just opened: the coach's first word since then doesn't wait for the chat, it takes the floor. */
    let freshOpen = false;
    /** Type along was opened to be used now: whatever was talking before (a walk-through, a reply read aloud, an
     *  animation's narration) stops, once, as the coach starts to speak. */
    function claimFloor() {
        if (!freshOpen || !speakOn()) return;
        freshOpen = false;
        clearInterval(holdTimer);holdTimer = 0;held = null;
        window.algebenchStopSpeech?.();
    }
    function speakReview(text: string, then?: () => void) {
        // A greeting not yet heard goes first, so the first review doesn't cut it off.
        if (greeting && text) { text = `${greeting} ${text}`;greeting = ''; }
        spoken = text;
        if (text) claimFloor();
        if (chatTalking()) {
            // A newer review replaces the one waiting, but a concept that one was to hand over still goes.
            const before = held?.then;
            held = {text, then: before && then ? () => { before();then(); } : then ?? before};
            if (!holdTimer) {
                let quiet = 0;
                holdTimer = window.setInterval(() => {
                    quiet = chatTalking() ? 0 : quiet + 1;
                    if (quiet < 3) return;   // quiet for a moment, not a pause between two beats
                    clearInterval(holdTimer);holdTimer = 0;
                    const next = held;held = null;
                    if (next) speakReview(next.text, next.then);
                }, 400);
            }
            return;
        }
        if (!speakOn() || !text || !window.algebenchSpeakText) { then?.();return; }
        coachTalking = true;
        window.algebenchSpeakText(text, () => { coachTalking = false;then?.(); }, 'coach');
    }
    /** Whether the coach has handed a concept of its own to the chat on this block: one a block. Its wording changes
     *  from review to review, so the same concept would otherwise be shown again and again. */
    let coachShowed = false;
    /**
     * The coach asks the chat to show a concept on the view (pointing, writing, drawing on the scratchpad): only with
     * the presenter on, once the review has been said, and not over the chat's own answer.
     */
    function showInChat(request: string, body: HTMLElement, asked = false) {
        // The learner's own ask always goes; the coach's own idea, one a block.
        if (!request || (!asked && coachShowed) || !presenterOn()) return null;
        if (!asked) coachShowed = true;
        const note = el('div', 'cp-report-show');note.textContent = '🎯 Showing it in the chat…';body.append(note);
        return async () => {
            if (!presenterOn()) { note.textContent = '🎯 The presenter is off: ask the chat to show this.';return; }
            // A message is on its way: the Chat tab's welcome must not greet first and hold it up.
            suppressChatWelcome(60000);
            // The chat finishes what it is saying or presenting first (quiet for a moment, not a pause between beats).
            for (let quiet = 0;quiet < 3;) { await sleep(400);quiet = chatTalking() || coachTalking ? 0 : quiet + 1; }
            setFocus(false);   // what it shows is in the scene and the chat, which focus mode hides
            window.switchPanelTab?.('chat');   // where the answer comes
            // Straight to the presenter, in its own words: the chat would retell it, and may drop how to show it
            // ("draw it on the scratchpad" came out as "show it", and the scene's own animation was played instead).
            window.addChatMessage?.('user', request);
            void presentQuestion(request);
        };
    }
    /**
     * Turning the coach on with nothing typed yet, it says hello and how to talk to it (once per switch, not on
     * every block); with code already in the editor the learner is under way, so it goes straight to the review. A review
     * that starts at once speaks the greeting first, so it isn't cut off; otherwise it is spoken on its own.
     */
    let greeting = '';
    function welcome() {
        if (!current || !coachOn() || input.value.trim()) return;
        const msg = message('assistant', Object.assign(el('div', 'cp-report-text'), {textContent: WELCOME}), WELCOME);
        offerHelp(msg);
        greeting = routineAloud() ? WELCOME : '';
    }
    /**
     * Help me is there from the start: a block that opens with nothing for the coach to say (code from an earlier
     * visit that it has already reviewed, or an empty editor with hints off) gets a line from it with the choices under it.
     */
    function standby() {
        if (!current || !coachOn() || !root.classList.contains('open') || report.querySelector('.chat-msg')) return;
        if (!input.value.trim()) { welcome();return; }
        const at = key;
        void filmHere().then(async kept => {
            if (key !== at) return;
            const told = !kept ? '' : kept.live ? ' Say too that their game film of it is still recording: the button below stops it, to go over it with the coach.'
                : ' Say too that there is a game film of them writing it, which the button below opens, to go over with the coach.';
            const text = await aiLine(`the learner is back at code they typed earlier, as they left it, and you reviewed it already. Welcome them back to it and say they can carry on, or ask you for a hand.${told}`,
                `Your code is as you left it. Carry on, or ask me for a hand.${!kept ? '' : ` ${filmNote(kept.live)}`}`);
            if (key !== at || assisting || report.querySelector('.chat-msg')) return;
            if (routineAloud()) claimFloor();
            const body = voiced(Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: text})), msg = message('assistant', body, text);
            if (kept) body.append(filmRow(kept.film));
            offerHelp(msg);
            if (routineAloud()) window.algebenchSpeakText?.(text, undefined, 'coach');
        });
    }
    /**
     * The attempt for a block: this session's, else the stored one, else one stored under a former key of the lesson
     * (formerLessonKeys), else one kept in localStorage; an older one moves to the new key now. What was seen in the
     * Code panel counts only in the session it was seen in: an attempt from an earlier one comes back without it.
     */
    async function loadAttempt(lesson: string, file: string, block: string): Promise<Attempt> {
        const here = cache.get([lesson, file, block].join('\u0000'));
        if (here) return here;
        const found = await storedAttempt(lesson, file, block);
        return {...found, peeked: []};
    }
    async function storedAttempt(lesson: string, file: string, block: string): Promise<Attempt> {
        const hit = await store.get(lesson, file, block);
        if (hit) return hit;
        // Keys before lesson ids and file paths: the title with the block alone, or an earlier id with this file.
        for (const former of formerLessonKeys()) {
            const moved = await store.take(`${former}\u0000${block}`) ?? await store.take([former, file, block].join('\u0000'));
            if (moved) { await store.put(lesson, file, block, moved);return moved; }
        }
        const old = legacy[block];
        if (old) {
            await store.put(lesson, file, block, old);
            delete legacy[block];
            if (Object.keys(legacy).length) saveJson(LEGACY_KEY, legacy);
            else try { localStorage.removeItem(LEGACY_KEY); } catch { /* storage blocked */ }
            return old;
        }
        return {text: '', peeked: [], reviews: {}, celebrated: []};
    }
    function persist() {
        if (!key || hunt) return;   // nothing targeted yet; a bug hunt's code is not the learner's attempt
        // Kept now in memory; written a moment after the typing stops, so each keystroke isn't a write.
        const lesson = lessonId(), file = current?.file.path ?? '', block = key, now = attempt;
        cache.set([lesson, file, block].join('\u0000'), now);
        noteBegun(lesson, file, block, !!now.text.trim(), now.percent ?? null);
        clearTimeout(saveTimer);
        pendingSave = () => { pendingSave = null;void store.put(lesson, file, block, now); };
        saveTimer = window.setTimeout(() => pendingSave?.(), 400);
    }
    // Leaving the page writes what is still waiting for its moment.
    let pendingSave: (() => void) | null = null;
    window.addEventListener('pagehide', () => { clearTimeout(saveTimer);pendingSave?.();savePrefs(); });

    /** Leaving a block (a scene or step switch): the coach's word on it is over, spoken or still coming. */
    function hushCoach() {
        stopAssist();
        if (hunt) { attempt = hunt.saved;hunt = null;modesChanged();clearTimeout(huntIdle);root.classList.remove('cp-hunting'); }
        reviewSeq++;greeting = '';freshOpen = false;
        recorder?.leave('left this code');void saveFilm();
        if (spoken && window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
        spoken = '';
    }
    /**
     * What is being typed: the file and the block's lines. A step whose run goes through several functions offers
     * them to pick from; picking one moves the run to where it first runs, and Type along follows it there. The
     * file's functions the run never enters are offered too: picking one types it, the run left where it is.
     */
    /** The one top-level function in the lines shown, when nothing runs yet (no run, no blocks): its name, or none. */
    function onlyFunction(v: CodeView): string | undefined {
        const names = v.file.source.split('\n').slice(v.from - 1, v.to)
            .flatMap(line => /^(?:async\s+)?(?:def|function|class)\s+([A-Za-z_]\w*)/.exec(line)?.[1] ?? []);
        return names.length === 1 ? names[0] : undefined;
    }
    function showTarget(v: CodeView) {
        const name = v.file.path.split('/').pop(), blocks = v.running ? v.blocks() : [];
        const label = (from: number, to: number) => `${name} · lines ${from}–${to}`;
        const theirs = recognised(), theirFile = theirs ? solutionFile(theirs) : '';
        const last = lastLine(v.file.source), whole = v.from === 1 && v.to >= last;
        // The function being typed, named first: a file name and line numbers say nothing of what the code is.
        input.placeholder = v.file.proof ? PROVE_HERE : TYPE_HERE;
        const fn = whole ? v.file.proof ? 'proof' : 'entire file' : (blocks.length ? blocks : v.blocks()).find(b => b.from <= v.from && v.to <= b.to)?.name ?? onlyFunction(v);
        const fnEl = el('span', 'cp-target-fn');fnEl.textContent = theirs?.name ?? fn ?? '';
        targetText.classList.toggle('cp-target-recognised', !!theirs);
        targetText.title = theirs ? `Your code is recognised as ${theirs.name} (${theirs.label}), so it is scored against that one, not ${fn ?? name}` : '';
        targetText.replaceChildren(...(theirs ? [fnEl, ` · ${theirFile} · ${theirs.label}`] : fn ? [fnEl, ` · ${label(v.from, v.to)}`] : [label(v.from, v.to)]));
        // A choice when there is one: two functions or more, or one with other lines around it (imports, module code).
        const choice = blocks.length >= 2 || (blocks.length === 1 && (blocks[0]!.from > 1 || blocks[0]!.to < last));
        chooser.classList.toggle('cp-target-picking', choice);
        if (!choice) { picker.hidden = true;return; }
        const caret = el('span', 'cp-target-caret');caret.textContent = '▾';caret.setAttribute('aria-hidden', 'true');
        targetText.append(caret);
        const options = `${blocks.map(b => `${b.from}:${b.to}:${b.name}`).join('|')}|1:${last}:${WHOLE_FILE}`;
        if (picker.dataset.options !== options) {
            picker.dataset.options = options;
            picker.replaceChildren(...blocks.map(b => Object.assign(document.createElement('option'), {value: String(b.from), textContent: `${b.name} · ${b.from}–${b.to}${b.run === false ? ' (not run)' : ''}`})),
                Object.assign(document.createElement('option'), {value: WHOLE_FILE, textContent: `Entire file · 1–${last}`}));
        }
        picker.value = whole ? WHOLE_FILE : String(v.from);picker.hidden = false;
        picker.title = `${name}: the functions in this step. Pick one to go to where it first runs; one marked "not run" is typed without moving the run. Entire file types every function, and the lines around them, as one block.`;
    }
    let shownScene = -1, shownPlace = '';
    /** The block the learner is typing (its key), '' when they have typed nothing in the one in hand: noteSession. */
    let session = '';
    /** Nothing clicked or typed since the page opened: where it opens is where the learner left off. */
    let untouched = true;
    for (const kind of ['pointerdown', 'keydown'] as const) window.addEventListener(kind, () => { untouched = false; }, {capture: true, once: true});
    /** A function picked that the run never enters: typed in place of the running block until the step or file changes. */
    let pinned: {file: string; place: string; from: number; to: number} | null = null;
    /** A file the learner opened in the Code panel and then asked to type along (its Type along button): typed as the
     *  panel shows it, in place of the running block, until the step changes or the panel shows another file. */
    let opened: {file: string; place: string} | null = null;
    /** A block's text, and the key its attempt is kept under: another text is another attempt. */
    function blockOf(file: CodeFile, at: {from: number; to: number}): {text: string; key: string} {
        return practiceBlock(file, at.from, at.to);
    }
    /** Follow the Code panel to the block running now; each block keeps its own attempt. */
    function retarget() {
        // The block running now; in a scene that runs no code, the file open in the Code panel. A scene that runs
        // code types only its running block, so a moment between steps that runs nothing doesn't swap the attempt;
        // a file it never runs (a reference script) is typed whole when the Code panel opens it.
        const shown = codeView();
        if (opened && (!shown || shown.file.id !== opened.file || opened.place !== `${state.currentSceneIndex}/${state.currentStepIndex}`)) opened = null;
        const live = shown && (opened || !shown.held && (shown.running || !sceneHasCode() || !sceneRunsFile(shown.file.id))) ? shown : null;
        if (pinned && (!live || live.file.id !== pinned.file || pinned.place !== `${state.currentSceneIndex}/${state.currentStepIndex}`)) pinned = null;
        let v = live && pinned ? {...live, from: pinned.from, to: pinned.to} : live;
        // Another file opened in the Code panel to read, or a frame of this step where nothing runs (every thread
        // blocked, a deadlock): the block being typed stays.
        const place = `${state.currentSceneIndex}/${state.currentStepIndex}`;
        // Unless the step itself moved to another file (a slider chose another scenario): that one is typed now.
        const run = !v && shown && !shown.held ? shown.blocks().filter(b => b.run) : [];
        if (!v && current && shown && place === shownPlace && !(run.length && shown.file.id !== current.file.id)) return;
        // A step reached before anything of it runs (its first frame): the block being typed if the step runs it too,
        // else the first it runs. The run then takes over, as always.
        if (!v && shown && run.length) {
            const at = run.find(b => current?.file.id === shown.file.id && b.from === current.from) ?? run[0]!;
            v = {...shown, from: at.from, to: at.to, running: true};
        }
        if (v) shownPlace = place;
        // Focus mode stays through a moment between steps that runs nothing; another scene without a block ends it.
        if (!v && focused && state.currentSceneIndex !== shownScene) setFocus(false);
        root.hidden = !v && !focused;
        // The Code panel's Type along button shows while there is a block to type.
        if (root.hidden !== wasHidden) { wasHidden = root.hidden;window.dispatchEvent(new CustomEvent('algebench:practiceavailable', {detail: {available: !root.hidden}})); }
        // The Doc folds whether or not Type along is shown: the Knowledge Graph and a docked plan share the panel too.
        docToggle.hidden = false;docHead.classList.add('side-section-foldable');
        foldDoc(!!prefs.docFolded);
        // Another scene ends the coach's word; the view between steps can briefly run nothing, which must not.
        const scene = state.currentSceneIndex, left = scene !== shownScene;shownScene = scene;
        if (!v) { if (current && left) hushCoach();current = null;session = '';paintSession();paintAltTool();paintVisual();return; }
        const {text, key: next} = blockOf(v.file, v);
        current = v;
        showTarget(v);paintAltTool();
        paintVisual();
        if (next === key) return;
        if (key) hushCoach();
        session = '';paintSession();
        if (key) filmingOff();   // a film is of one code: it is kept up to here, and recording is off
        void closeFilm();
        key = next;block = text;quiz = null;askedQuestions = [];coachShowed = false;series = null;pairing = false;modesChanged();pairSaid = '';turns = [];clearTimeout(pairIdle);
        // The block's sections, kept to it: the first may start above it (taking the imports).
        // (Its last line is the last with code: a section running on over the blank line after it still fits.)
        const last = v.from + text.split('\n').length - 1;
        sections = codeSections(v.file).filter(s => s.to >= v.from && s.from <= last)
            .map(s => s.from < v.from || s.to > last ? {...s, from: Math.max(s.from, v.from), to: Math.min(s.to, last)} : s);
        const count = v.to - v.from + 1;
        target.title = `${count} lines${sections.length ? `, ${sections.length} sections` : ''}`;
        // Empty until the stored attempt arrives; a move to another block meanwhile leaves it unused.
        attempt = {text: '', peeked: [], reviews: {}, celebrated: []};input.value = '';input.disabled = true;
        notes = new Map();clearReport();cheer.hidden = true;score = null;render(false);canvas.clear();micro.clear();closeAnimations();clearQuestion();closeAlternatives(false);closeCompare(false);
        pendingCues.clear();paintVisual();
        const wanted = key;
        void loadAttempt(lessonId(), v.file.path, wanted).then(found => {
            if (key !== wanted) return;
            attempt = found;input.disabled = false;
            input.value = attempt.text;score = null;   // another block: nothing to compare with
            filmReady = openFilm();
            if (untouched) noteSession();   // the page opened (or reloaded) on code they had begun: they are still at it
            paintVisual();
            lastReviewed = attempt.reviewed != null ? reviewKey(attempt.reviewed) : '';
            render(false);
            highlight();
            // Theirs was recognised on an earlier visit, and its pseudocode isn't there: asked for, to be scored again.
            void pseudocodeRestored().then(() => { if (key === wanted && unready()) void preparePseudocode(); });
            // Pairing on this block when the page went away (a reload): it carries on, and says so.
            if (prefs.pairKey === wanted) {
                prefs.pairKey = undefined;
                pairing = true;modesChanged();pairNudged = -1;pairStarted.clear();pairBase = new Set((score as PracticeScore | null)?.lines.filter(l => l.similarity === 1).map(l => l.line));pairBaseOther = exactOther();
                trimPairTail();
                const body = Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: ownLine('stillPairing')});
                offerHelp(message('assistant', body));
                void filmHere().then(kept => { if (kept && key === wanted && body.isConnected) body.insertBefore(filmRow(kept.film, filmNote(kept.live)), body.querySelector('.cp-help')); });
                pairWait();
                return;
            }
            // An empty block is a beginning, each time it is reached: the coach says how to start, even if it said so
            // on an earlier visit (that start was stored as reviewed, and would be skipped as nothing new).
            if (hintsOn() && !input.value.trim() && root.classList.contains('open')) void review(true);
            standby();
        });
    }

    let hadText = false;
    /**
     * The learner's caret, kept in view as they type or move it. The editor grows with the code, so what scrolls may
     * be the editor or a panel around it (focus mode's body): each one that scrolls, from the editor out to Type
     * along's own box, is moved just enough. Sideways, only the editor pans, as for the AI's caret.
     */
    let caretFrame = 0;
    function followCaret() {
        cancelAnimationFrame(caretFrame);
        caretFrame = requestAnimationFrame(() => {
            if (document.activeElement !== input) return;
            const offset = input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
            const before = input.value.slice(0, offset).split('\n'), line = before.length - 1, col = before[line]!.length;
            const row = paint.children[line] as HTMLElement | undefined;
            if (!row) return;
            measure();
            const r = row.getBoundingClientRect(), margin = Math.min(24, r.height);
            for (let box: HTMLElement | null = editor; box && root.contains(box); box = box.parentElement) {
                if (!/(auto|scroll)/.test(getComputedStyle(box).overflowY) || box.scrollHeight <= box.clientHeight) continue;
                const view = box.getBoundingClientRect(), top = r.top - view.top, bottom = r.bottom - view.top;
                if (bottom > box.clientHeight - 6) box.scrollTop += bottom - box.clientHeight + margin;
                else if (top < 6) box.scrollTop -= 6 - top + margin;
                else continue;
                break;   // scrolled: the panels outside it see the caret where it now is, in view
            }
            const x = gutter.offsetWidth + row.offsetLeft + col * charWidth;
            if (x + 40 > editor.scrollLeft + editor.clientWidth) editor.scrollLeft = x + 60 - editor.clientWidth;
            else if (x - gutter.offsetWidth < editor.scrollLeft + 20) editor.scrollLeft = Math.max(0, x - gutter.offsetWidth - 40);
        });
    }
    function render(celebrate = true) {
        if (!current || filmKept) return;   // a film's code is not the attempt's
        filmTyped();
        paintDerivationProgress();
        // Emptying the editor is starting again, as Reset is: what was seen or written with help before goes too. Only
        // when it held code: lines seen before typing anything still count.
        const empty = !input.value.trim();
        if (empty && hadText && (attempt.peeked.length || attempt.assisted?.length || Object.keys(attempt.paired ?? {}).length)) {
            attempt.peeked = [];delete attempt.assisted;delete attempt.paired;persist();
        }
        if (empty && hadText && (attempt.counted || attempt.progressed)) { delete attempt.counted;delete attempt.progressed;persist(); }
        if (empty && attempt.solution) { delete attempt.solution;delete attempt.solutionMarks;persist(); }
        hadText = !empty;
        const before = score;
        score = scorePractice(block, current.from, input.value, new Set(attempt.peeked), sections, new Set(attempt.assisted), pairedShares());
        // A seen line the learner deletes is theirs to type again: if they retype it with the code hidden, it
        // scores in full (seen again meanwhile, it is marked again). Seen before it was ever typed, it stays seen.
        // A line the AI assistant typed is the same: deleted, it is the learner's to type.
        if (before && (attempt.peeked.length || attempt.assisted?.length || Object.keys(attempt.paired ?? {}).length)) {
            const was = new Set(before.lines.filter(l => l.similarity === 1).map(l => l.line));
            // Taken apart means removed (no typed line pairs with it any more), not edited: adding a comment, or a
            // keystroke on the way to the same text, leaves the line seen.
            const undone = new Set(score.lines.filter(l => l.typed == null && was.has(l.line)).map(l => l.line));
            if (undone.size) {
                attempt.peeked = attempt.peeked.filter(line => !undone.has(line));
                if (attempt.assisted) attempt.assisted = attempt.assisted.filter(line => !undone.has(line));
                if (attempt.paired) for (const line of undone) delete attempt.paired[line];
                persist();
                score = scorePractice(block, current.from, input.value, new Set(attempt.peeked), sections, new Set(attempt.assisted), pairedShares());
            }
        }
        // Complete however it got there (typed, the AI's part in it, an attempt finished before this was kept): every
        // line right is the code complete, so Visual Cue and the Structure tab show the whole diagram.
        // (After this turn: render runs while Type along is still being set up.)
        if (score.typedAll && !attempt.visualDone) queueMicrotask(() => completeVisual());
        const cursor = input.value.slice(0, input.selectionStart).split('\n').length - 1;
        const focus = focusSection(score, cursor, sections);
        const theirs = recognised(), open = allowing() && !empty && !theirs && attempt.solution !== 'expected';
        let shown = theirs ? rescorePractice(theirs.code, input.value, marksOn(theirs), score) : score;
        // As above, of their solution's lines: one taken apart is theirs to type again.
        const kept = theirs && shownScore && shownOn === theirs.code ? withoutUndone(marksOn(theirs), shownScore, shown) : null;
        if (theirs && kept) { setMarks(theirs, kept);persist();shown = rescorePractice(theirs.code, input.value, kept, score); }
        shownScore = open ? null : shown;shownOn = theirs?.code ?? '';
        const percent = shownScore?.total ?? null;
        if (!empty && !hunt && attempt.percent !== percent) { attempt.percent = percent;persist(); }
        showTarget(current);
        const scoreOfTyped = new Map(shown.lines.filter(l => l.typed != null).map(l => [l.typed!, l]));
        const typedLines = input.value.split('\n');
        // Left of the line numbers, the section each line belongs to, in the Code panel's colour for it.
        const bands = sectionBands(typedLines.length);
        gutter.replaceChildren(...typedLines.map((text, j) => {
            const row = el('div', 'cp-mark'), t = shown.typed[j]!, line = scoreOfTyped.get(j);
            if (bands[j]) { row.classList.add('cp-in-section');row.style.setProperty('--section-tone', bands[j]!); }
            const n = el('span', 'cp-n');n.textContent = String(j + 1);
            const mark = el('span', 'cp-status');
            if (t.neutral) row.classList.add('neutral');
            else if (t.exact) { row.classList.add(line?.assisted ? 'assisted' : line?.paired ? 'paired' : line?.peeked ? 'seen' : 'exact');mark.textContent = '✓'; }
            // Close but not exact: a small meter filled to the match, not its number, which read as one more number
            // beside the line's own and the code's. The exact figure is in the row's tooltip.
            else if (line) { row.classList.add('fuzzy');const meter = el('span', 'cp-meter');meter.style.setProperty('--fill', `${line.score}%`);mark.append(meter); }
            else if (text.trim()) { row.classList.add('miss');mark.textContent = '✗'; }
            // Seen in the Code panel before it was typed: a small eye after the mark (the line counts half).
            if (line?.peeked) { mark.insertAdjacentHTML('beforeend', ICON_SEEN);row.classList.add('peeked'); }
            // Typed by the AI assistant: its spark instead (the line counts a tenth).
            if (line?.assisted) { mark.insertAdjacentHTML('beforeend', ICON_AI);row.classList.add('ai-typed'); }
            // Written in pair programming: the AI and the learner together (the line counts half).
            if (line?.paired) { mark.insertAdjacentHTML('beforeend', ICON_PAIR);row.classList.add('pair-typed'); }
            row.title = t.neutral ? '' : line
                ? `Matches line ${line.line}: ${line.score}%${line.assisted ? ` (typed by the AI assistant, so at most ${100 * ASSIST_FACTOR}%)`
                    : line.paired ? ` (written with the AI: you typed ${Math.round(100 * line.share)}% of it)`
                    : line.peeked ? ' (seen in the Code panel, so at most half)' : ''}`
                : 'No line of the code is like this one';
            const note = notes.get(j + 1);
            if (note) { row.classList.add('noted');row.title += `\nCoach: ${note}`; }
            const flash = t.exact ? rewarding(j) : null;
            if (flash != null) markReward(row, flash);
            row.append(n, mark);return row;
        }));
        paintLines(typedLines);
        // Judged by meaning, not by how alike the text is: pseudocode, and code that may still become any of the lesson's solutions.
        const prose = isPseudocode(current?.file.language) || open;
        root.classList.toggle('cp-prose', prose);
        chips.replaceChildren(...shown.sections.map(s => {
            const chip = el('span', 'cp-chip');
            chip.classList.toggle('focus', s.id === focus?.id);chip.classList.toggle('done', s.score === 100);
            chip.style.setProperty('--fill', `${s.score}%`);
            const tone = current?.tone(s.id);if (tone) chip.style.setProperty('--tone', tone);
            // Written in the learner's own words, or as another solution: a text match says nothing, so none is shown.
            chip.textContent = prose ? s.title : `${s.score === 100 ? '★ ' : ''}${s.title} · ${s.score}%`;
            chip.title = `${s.title}: lines ${s.from}–${s.to}`;
            return chip;
        }));
        chips.hidden = !shown.sections.length || open;
        const exact = shown.lines.filter(l => l.similarity === 1).length;
        if (!open && !prose) recorder?.score(exact, shown.lines.length);
        // The score is the match from memory: a line seen in the Code panel counts half, so say how many were.
        const seen = shown.lines.filter(l => l.peeked).length, helped = shown.lines.filter(l => l.assisted).length, together = shown.lines.filter(l => l.paired).length;
        const written = input.value.split('\n').filter(l => l.trim()).length;
        codeSummary.textContent = open ? `${written} line${written === 1 ? '' : 's'} · ${unready() ? 'solution recognised, scored once its pseudocode is written' : 'solution not recognised yet'}` : prose ? `${written} line${written === 1 ? '' : 's'} · judged by meaning, not wording`
            : `${exact} of ${shown.lines.length} lines exact${seen ? ` · ${seen} seen (half marks)` : ''}${together ? ` · ${together} AI + you` : ''}${helped ? ` · ${helped} AI-typed (${100 * ASSIST_FACTOR}%)` : ''}`;
        codeSummary.title = [seen ? 'Lines visible in the Code panel while you practised (marked with an eye) score half.' : '',
            together ? 'Lines written with the AI in pair programming (spark and figure) score the share of them you typed.' : '',
            helped ? `Lines the AI assistant typed (marked with a spark) score ${100 * ASSIST_FACTOR}%.` : '',
            seen || helped || together ? 'Hide code and type them from memory for full marks.' : ''].filter(Boolean).join(' ');
        total.textContent = open ? '–' : `${shown.total}%`;
        total.style.setProperty('--fill', `${open ? 0 : shown.total * 3.6}deg`);
        total.classList.toggle('done', !open && shown.total === 100);
        total.removeAttribute('title');total.setAttribute('aria-label', open ? unready() ? 'Not scored yet: the pseudocode of your solution is not written' : 'Not scored yet: your solution is not recognised' : `Typed from memory: ${shown.total}%`);
        if (!scoreTip.hidden) explainScore();
        if (celebrate && before) cheerFor(before, score);
    }

    /** Typed text coloured like the Code panel, by the same server lexer; plain until its colours arrive. */
    /**
     * Each typed line's section tone: a line paired with a reference line takes its section's; a line between two
     * paired lines of the same section (a blank, a line not matched yet) is part of it too.
     */
    function sectionBands(count: number): (string | undefined)[] {
        const own = Array.from({length: count}, (_, j) => {
            const ref = shownScore === score ? score?.typed[j]?.reference : null;   // another solution has none of these sections
            return ref == null ? undefined : sections.find(s => ref >= s.from && ref <= s.to)?.id;
        });
        const out: (string | undefined)[] = [];
        let before: string | undefined;
        for (let j = 0; j < count; j++) {
            if (own[j]) { before = own[j];out.push(current?.tone(own[j]!));continue; }
            const after = own.slice(j + 1).find(Boolean);
            out.push(before && before === after ? current?.tone(before) : undefined);
        }
        return out;
    }
    function paintLines(lines: string[]) {
        const fresh = tokenText === input.value;
        paint.replaceChildren(...lines.map((text, j) => {
            const row = el('div', 'cp-line');
            const t = filmKept ? null : shownScore?.typed[j];
            if (t && !t.neutral) row.classList.add(t.exact ? 'exact' : t.reference != null ? 'fuzzy' : text.trim() ? 'miss' : '');
            row.textContent = text || ' ';
            if (fresh && text) paintTokens(row, lineTokens(tokens, j + 1));
            const flash = t?.exact ? rewarding(j) : null;
            if (flash != null) markReward(row, flash);
            return row;
        }));
        // Room for the caret past the last character.
        paint.append(el('div', 'cp-line'));
    }
    function highlight() {
        clearTimeout(highlightTimer);
        const language = current?.file.language?.trim().toLowerCase(), text = input.value;
        if (!language || !text.trim()) return;
        highlightTimer = window.setTimeout(() => {
            fetch('/api/code/highlight', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({language, source: text})})
                .then(res => res.ok ? res.json() : null)
                .then((body: {tokens?: CodeToken[]} | null) => {
                    if (input.value !== text || !Array.isArray(body?.tokens)) return;
                    tokens = body!.tokens;tokenText = text;paintLines(text.split('\n'));
                })
                .catch(() => { /* offline: the code stays plain */ });
        }, 250);
    }

    /** How the ring's score was reached, shown while it is pointed at or focused: the rules, then this block's counts. */
    const scoreTip = el('div', 'cp-score-tip');scoreTip.hidden = true;scoreTip.setAttribute('role', 'tooltip');scoreTip.id = 'cp-score-tip';
    document.body.append(scoreTip);
    total.tabIndex = 0;total.setAttribute('aria-describedby', scoreTip.id);
    function explainScore() {
        if (!score) return;
        if (!shownScore) {
            scoreTip.replaceChildren(Object.assign(el('div', 'cp-tip-head'), {textContent: 'Not scored yet'}),
                Object.assign(el('p', ''), {textContent: 'Any of the lesson\'s solutions is accepted. Once the coach (or Compare) recognises which one you are writing, your code is scored against it.'}));
            return;
        }
        const scored = shownScore, theirs = recognised();
        const lines = scored.lines, n = lines.length;
        const exact = lines.filter(l => l.similarity === 1).length, typed = lines.filter(l => l.typed != null).length;
        const seen = lines.filter(l => l.peeked).length, helped = lines.filter(l => l.assisted).length, together = lines.filter(l => l.paired).length;
        const row = (label: string, value: string) => { const r = el('div', 'cp-tip-row');const a = el('span', '');a.textContent = label;const b = el('b', '');b.textContent = value;r.append(a, b);return r; };
        const p = (text: string) => Object.assign(el('p', ''), {textContent: text});
        const head = el('div', 'cp-tip-head');head.textContent = `Typed from memory: ${scored.total}%`;
        const rules = el('ul', 'cp-tip-rules');
        for (const t of ['✓ exact line: 100 (spaces and trailing comments don\'t count)',
            'close line: by how few edits it is away, up to 95',
            `right code at the wrong nesting depth: ×${OTHER_DEPTH}`,
            `👁 line seen in the Code panel before you typed it: ×${PEEK_FACTOR}`,
            '✦👤 line written with the AI (Pair with me): × the share of it you typed',
            `✦ line the AI assistant typed (Help me): ×${ASSIST_FACTOR}`,
            'line not typed yet: 0']) rules.append(Object.assign(el('li', ''), {textContent: t}));
        const now = el('div', 'cp-tip-now');
        now.append(row('Lines to type', String(n)), row('Exact', String(exact)), row('Close', String(typed - exact)), row('Not typed yet', String(n - typed)), row('Seen (count half)', String(seen)), row('AI + you (count your share)', String(together)), row(`AI-typed (count ${100 * ASSIST_FACTOR}%)`, String(helped)));
        const parts: HTMLElement[] = [head, ...(theirs ? [p(`Scored against ${theirs.name} (${theirs.label}), the solution yours is recognised as.`)] : []), p('The score is the average over its lines (blank and comment lines aside):'), rules, now];
        if (scored.sections.length) {
            const secs = el('div', 'cp-tip-now');
            for (const x of scored.sections) secs.append(row(x.title, `${x.score}%`));
            parts.push(p('By section:'), secs);
        }
        if (seen || helped || together) parts.push(p('Hide code, then retype a seen, paired or AI-typed line (or Reset) to earn it in full.'));
        scoreTip.replaceChildren(...parts);
    }
    function showScoreTip() {
        explainScore();scoreTip.hidden = false;
        const at = total.getBoundingClientRect(), tip = scoreTip.getBoundingClientRect();
        scoreTip.style.left = `${Math.max(8, Math.min(at.right - tip.width, window.innerWidth - 8 - tip.width))}px`;
        scoreTip.style.top = `${at.bottom + 6 + tip.height > window.innerHeight ? at.top - 6 - tip.height : at.bottom + 6}px`;
    }
    const hideScoreTip = () => { scoreTip.hidden = true; };
    total.addEventListener('pointerenter', showScoreTip);total.addEventListener('pointerleave', hideScoreTip);
    total.addEventListener('focus', showScoreTip);total.addEventListener('blur', hideScoreTip);
    total.addEventListener('click', e => e.stopPropagation());   // pointing at the ring isn't a click on the header

    /** A cheer over the editor, once per `id` for this attempt; a section's fades, the whole block's stays until the block changes. */
    function showCheer(id: string, text: string, big = false) {
        if (attempt.celebrated.includes(id)) return;
        attempt.celebrated.push(id);persist();
        cheer.textContent = text;cheer.classList.toggle('big', big);cheer.hidden = false;
        cheer.classList.remove('pop', 'fading');void cheer.offsetWidth;cheer.classList.add('pop');
        clearTimeout(cheerTimer);
        if (!big) cheerTimer = window.setTimeout(() => { cheer.classList.add('fading');cheerTimer = window.setTimeout(() => { cheer.hidden = true; }, 600); }, 4000);
    }
    /** Blocks whose next function was already offered after a success: once each. */
    const offeredNext = new Set<string>();
    /**
     * After a success, when the step has more functions to type (Type along's picker above offers them): the
     * assistant says so in its own words and offers to go on to the next one. Yes switches to it, as picking it in
     * the picker does; the picker stays there for any other.
     */
    function offerNextBlock() {
        if (!current || picker.hidden || offeredNext.has(key) || soloOn()) return;
        const blocks = current.blocks();
        if (blocks.length < 2) return;
        const at = blocks.findIndex(b => b.from === current!.from), next = blocks[(at + 1) % blocks.length];
        if (!next || next.from === current.from) return;
        offeredNext.add(key);
        const done = blocks[at]?.name ?? 'this function', from = key;
        const go = () => {
            if (key !== from || !current) return;
            picker.value = String(next.from);picker.dispatchEvent(new Event('change'));
        };
        const ask = () => void aiLine(`the learner just finished \`${done}\` correctly. This step has more functions to type: next is \`${next.name}\`${next.run === false ? ' (the run never enters it)' : ''}. Say so, and ask whether to go on to it now; they can also pick any of them in the list above the code.`,
            `Nicely done! This step has more to type: want to go on to \`${next.name}\`? You can also pick one in the list above.`).then(text => {
            if (key !== from || assisting) return;
            const body = voiced(Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: text}));
            const row = el('div', 'cp-help-row');
            const b = (label: string, run: () => void) => { const x = el('button', 'cp-help-btn');x.type = 'button';x.textContent = label;x.addEventListener('click', () => { row.remove();run(); });return x; };
            row.append(b(`Yes, go to ${next.name}`, go), b('Not now', () => {}));
            body.append(row);
            message('assistant', body, text);report.scrollTop = report.scrollHeight;
            if (routineAloud()) window.algebenchSpeakText?.(text, undefined, 'coach');
        });
        // After what is being said: the success comes first.
        const wait = () => { if (key !== from) return;if (assisting || window.algebenchTTSActive?.()) window.setTimeout(wait, 500);else ask(); };
        window.setTimeout(wait, 800);
    }
    /** The parts of each block the coach found fully correct by meaning (a section's id; '*' the whole block). */
    const meaningOk = new Map<string, Set<string>>();
    /** Lines just typed exactly flash; a section or the block reaching 100% is congratulated, once. */
    function cheerFor(before: PracticeScore, after: PracticeScore) {
        // Every new ✓ the learner typed (not a line the AI assistant typed) is rewarded, seen and heard: once a line of
        // the code, an attempt (deleted and typed again, it is not rewarded again; Reset starts afresh).
        const lineOf = new Map(after.lines.filter(l => l.typed != null).map(l => [l.typed!, l]));
        const rewarded = new Set(attempt.rewarded);
        let lines = 0;
        after.typed.forEach((t, j) => {
            const line = lineOf.get(j);
            if (!t.exact || before.typed[j]?.exact || !line || line.assisted || rewarded.has(line.line)) return;
            rewarded.add(line.line);rewardAt.set(j, performance.now());lines++;
            for (const row of [gutter.children[j], paint.children[j]]) if (row instanceof HTMLElement) markReward(row, 0);
        });
        if (lines) { attempt.rewarded = [...rewarded];persist(); }
        const was = new Map(before.sections.map(s => [s.id, s.score]));
        // One sound a keystroke: a section or the block completed by it, not cheered before, rings the bigger one.
        const completed = after.sections.some(s => s.score === 100 && was.get(s.id) !== 100 && !attempt.celebrated.includes(`section:${s.id}`))
            || (after.total === 100 && before.total !== 100 && !attempt.celebrated.includes('block'));
        if (completed) playChime('achieve');
        else if (lines) playChime('line');
        const say = showCheer;
        for (const s of after.sections) if (s.score === 100 && was.get(s.id) !== 100) say(`section:${s.id}`, `🎉 “${s.title}” — 100%, from memory!`);
        const typedNow = sections.filter(s => partsOf(after, [s]).typedAll && !partsOf(before, [s]).typedAll);
        if (typedNow.length) countParts(typedNow, finishedScore(partsOf(after, typedNow)));
        const names = after.renamed ? ', with names of your own' : '';
        if (after.total === 100 && before.total !== 100) { say('block', `🏆 The whole block, typed from memory${names}: 100%! Brilliant.`, true);completeVisual();countFinished();offerNextBlock(); }
        else if (after.typedAll && !before.typedAll && after.total < 100) {
            // Right, but not all from memory: say what held the score back, seen code or the AI's part in it.
            const seen = after.lines.some(l => l.peeked), helped = after.lines.some(l => l.assisted || l.paired);
            say('typed', `✓ Every line right${names}.${seen ? ' Hide the code and type it from memory for full marks.'
                : helped ? ' Part of it was written with the AI: type it all yourself for full marks.' : ''}`);
            completeVisual();countFinished();offerNextBlock();
        }
    }

    /** Since when each line has been on screen without a break: a glimpse (opening Type along before hiding the code, a redraw) isn't a read. */
    const inView = new Map<number, number>();
    const PEEK_MS = 1500;
    /** Lines on screen in the Code panel long enough to read count as seen, except those already typed exactly before. */
    function watchPeeks() {
        // Focus mode covers the Code panel: nothing in it can be read.
        if (!current || !root.classList.contains('open') || focused) { inView.clear();return; }
        hide.setAttribute('aria-pressed', String(current.hidden()));
        const seen = new Set(attempt.peeked), done = new Set(score?.lines.filter(l => l.similarity === 1).map(l => l.line));
        const reference = block.split('\n'), shown = current.shown(), now = performance.now();
        for (const line of inView.keys()) if (!shown.has(line)) inView.delete(line);
        let added = false;
        for (const line of shown) {
            if (line < current.from || line > current.to || seen.has(line) || done.has(line) || isNeutral(reference[line - current.from] ?? '')) continue;
            if (!inView.has(line)) { inView.set(line, now);continue; }
            if (now - inView.get(line)! < PEEK_MS) continue;
            attempt.peeked.push(line);added = true;
        }
        if (added) {
            persist();render(false);
            const lines = attempt.peeked.filter(l => !seen.has(l) && !done.has(l)).sort((a, b) => a - b).map(l => reference[l - current!.from]!.trim());
            if (lines.length) recorder?.act(`Read in the Code panel, before typing it: ${lines.slice(0, 4).join(' ⏎ ')}${lines.length > 4 ? ` and ${lines.length - 4} more lines` : ''}`);
        }
    }
    window.setInterval(watchPeeks, 500);

    /** Reviews on their way. */
    let reviewing = 0;
    /** Only a change to the code itself calls for a review: not Enter's new indented line, nor a move of the cursor. */
    const reviewKey = (text: string) => `${hintsOn()}${allowing() ? '+alternatives' : ''}\n${text.split('\n').map(l => l.trimEnd()).join('\n').trimEnd()}`;
    /** `next`: with Hint on, it also says what to write next. Not in a review that comes by itself while they are on a line
     *  that isn't done: the timed hints it brings lead them there, a little at a time, and this would give it away.
     *  `paused`: they only stopped typing. In the middle of a line with hints, it is then shown, not read: the hint is next. */
    async function review(force: boolean, next = force, paused = false) {
        // With hints, an empty editor is a beginning: the coach says how to start.
        // While a question waits for its answer, the coach holds its tongue: the answer is the learner's own.
        if (codeStepsOpen()) return;   // the live voice is teaching: it sees what they type itself
        if (assisting || quiz || pairing || hunt || !coachOn() || !current || !score || (!input.value.trim() && !hintsOn())) return;
        const cursor = input.value.slice(0, input.selectionStart).split('\n').length - 1;
        // Pseudocode is reviewed whole: its sections can't be placed in text the learner worded themself.
        // So is code that may follow another solution: this block's sections say nothing of that one.
        const focus = isPseudocode(current.file.language) || allowing() ? null : focusSection(score, cursor, sections);
        const signature = reviewKey(input.value);
        if (!force && signature === lastReviewed) return;
        lastReviewed = signature;reviewing++;
        const id = focus?.id ?? '*', seq = ++reviewSeq, sent = input.value, withNext = hintsOn() && (next || !sent.trim() || !hintSpot());
        // Who is in the session as it is asked: their remarks are said by them, even if one leaves meanwhile.
        const cast = participants(), invited = forExpert();
        // As in the chat: the learner's new comments are their message, the coach's review the reply.
        const asked = newComments(attempt.reviewed ?? '', sent);
        if (asked.length) message('user', Object.assign(el('div', ''), {textContent: asked.join('\n')}));
        const waiting = message('assistant', el('div', 'chat-loading'));
        waiting.querySelector('.chat-loading')!.innerHTML = '<span></span><span></span><span></span>';
        reportSummary.textContent = 'reviewing…';
        try {
            // Not held up by pseudocode still being written: a solution without it is judged by its program meanwhile.
            const alternatives = allowing() ? await acceptedAlternatives('start') : [];
            // Reading them took a moment: a newer review, or another block, took over meanwhile.
            if (seq !== reviewSeq || !current || !score) { waiting.remove();return; }
            const out = await invokeExpert('code_practice', {
                language: current.file.language ?? '', expected: block, first_line: current.from,
                section: focus ? {title: focus.title, hint: focus.hint ?? '', start: focus.from, end: focus.to} : null,
                typed: sent, ...(alternatives.length ? {alternatives, solution: attempt.solution ?? ''} : {}), ...(attempt.reviewed != null ? {previous: attempt.reviewed, open_notes: (attempt.issues ?? []).slice(0, 40)} : {}),
                match: score.typed.map((t, j) => ({typed: j + 1, score: Math.round(100 * t.similarity), ...(t.reference != null ? {reference: t.reference} : {})}))
                    .filter((_, j) => !score!.typed[j]!.neutral).slice(0, 400),
                attempts: attempt.reviews[id] ?? 0, hints: withNext, present: presenterOn(),
                ...(hintsOn() ? {cursor: cursor + 1, given: hintsGiven.slice(-9)} : {}),
                ...(derivingBrief() ? {derivation: derivingBrief()} : {}),
                ...(attempt.achieved?.length ? {achieved: attempt.achieved.slice(-MAX_ACHIEVED)} : {}),
                ...(visualContext() ? {visual: visualContext()} : {}),
                ...liveContext(), ...(invited.length ? {participants: invited, ...(heardOn.get(key)?.length ? {heard: heardOn.get(key)} : {})} : {}),
            }) as {result?: Review; reason?: string; compare?: boolean};
            waiting.remove();
            if (seq !== reviewSeq) return;
            // A comment asked for a comparison: Compare answers it, not a review.
            if (out.compare) { attempt.reviewed = sent;persist();reportSummary.textContent = '';void compare(false);return; }
            attempt.reviews[id] = (attempt.reviews[id] ?? 0) + 1;
            // What was open before, so a carried issue is hinted at rather than spelled out again.
            const before = new Set((attempt.issues ?? []).map(n => n.note));
            if (out.result) { attempt.reviewed = sent;attempt.issues = out.result.line_notes;noteSlips(out.result.line_notes.map(n => ({code: sent.split('\n')[n.line - 1] ?? '', note: n.note})));takeHints(out.result.line_hints ?? [], sent); }
            if (alternatives.length && out.result) out.result.approach = recognise(out.result.reference);
            persist();
            // Microfeedback first: each new achievement on the code, one at a time, then the review as always.
            const playedOn = key;
            if (out.result) out.result.achievements = await celebrate(out.result.achievements, 'review');
            if (out.result && key === playedOn) await markDone(out.result, focus);
            // The coach found the whole block written and correct: the code is complete (Visual Cue shows it all).
            if (out.result?.complete && key === playedOn) { if (onThisSolution(out.result)) completeVisual();countFinished(out.result.score); }
            if (key !== playedOn) return;   // another block was opened meanwhile: this review was about the last one
            showReview(out, focus, before, cast, paused && !!input.value.split('\n')[caretLine()]?.trim() && !!hintSpot() && !!hintsHere().length);
        } catch (e) {
            waiting.remove();
            if (seq !== reviewSeq) return;
            showReview({reason: (e as Error).message}, focus);
        } finally { reviewing--; }
    }
    /** Comments in `typed` that weren't in `before`: what the learner just said to the coach. */
    function newComments(before: string, typed: string): string[] {
        const said = (text: string) => text.split('\n').map(l => /(?:^|\s)(?:#|\/\/)\s?(.*)$/.exec(l)?.[1]?.trim() ?? '').filter(Boolean);
        const old = new Set(said(before));
        return said(typed).filter(c => !old.has(c));
    }
    /** One message in the review thread, styled as the chat's; the thread keeps the last MAX_MESSAGES. `aloud`: what is
     *  read of it (by `who`), so it can be heard again. */
    function message(role: 'user' | 'assistant', body: HTMLElement, aloud = '', who: Participant | null = null): HTMLElement {
        const msg = el('div', `chat-msg ${role} cp-msg`);
        const avatar = el('div', 'msg-avatar');
        const icon = role === 'user' ? window.algebenchIcons?.user : window.algebenchIcons?.ai;
        if (icon) avatar.innerHTML = icon;else avatar.textContent = role === 'user' ? '👤' : '🤖';
        body.classList.add('msg-body');
        msg.append(avatar, body);
        report.querySelector('.cp-report-empty')?.remove();
        report.append(msg);
        while (report.children.length > MAX_MESSAGES) report.firstElementChild!.remove();
        report.scrollTop = report.scrollHeight;
        filmSaid(role, body);
        if (aloud) { hearAgain(body, aloud, who);void writeOut(body); }
        return msg;
    }
    const writing = new WeakMap<HTMLElement, number>();
    /** Nothing more is written in `body`, and nothing said of it: all its words are there, and the dot is gone. */
    const endWriting = (body: HTMLElement) => { writing.delete(body);rushLetters(body);body.querySelectorAll('.letter-dot').forEach(d => d.remove()); };
    /**
     * Words already in `body` are written there letter by letter, as said; until they are, or `going` says no more. They
     * have their room from the start, also while `ready` is waited for, so nothing moves. Once another
     * text begins to be written elsewhere, the rest of this one is there at once. A dot goes
     * along right after the last letter to be seen; while the words are still being said (`.speaking`) it stays after the last one, until endWriting.
     */
    async function writeOut(body: HTMLElement, going: () => boolean = () => true, ready?: () => Promise<void>) {
        const turn = (writing.get(body) ?? 0) + 1;writing.set(body, turn);
        const on = () => writing.get(body) === turn && body.isConnected && going() && !isRushed(body);
        settleLetters(body);body.querySelectorAll('.letter-dot').forEach(d => d.remove());
        const words = fadeLetters(body, WORD_MS), dot = el('span', 'letter-dot');dot.setAttribute('aria-hidden', 'true');
        const last = [...body.querySelectorAll('.fade-letter')].at(-1);
        if (ready) { words[0]?.before(dot);body.classList.add('letters-held');await ready();body.classList.remove('letters-held'); }
        const arrived = dotAtFrontier(body, dot);
        // Taller than the thread, it is read from its top: the thread follows the word being written, unless the learner scrolls.
        let follow = !replaying && body.offsetHeight > report.clientHeight - 40;
        const theirs = () => { follow = false; };
        report.addEventListener('wheel', theirs, {passive: true});report.addEventListener('touchmove', theirs, {passive: true});
        for (const word of words) {
            if (!on()) break;
            if (follow) report.scrollTop += word.getBoundingClientRect().bottom + 24 - report.getBoundingClientRect().bottom;
            await sleep(WORD_MS);
        }
        if (on()) await sleep(LETTER_FADE_MS);
        report.removeEventListener('wheel', theirs);report.removeEventListener('touchmove', theirs);
        arrived();
        if (writing.get(body) !== turn) { dot.remove();return; }
        if (isRushed(body)) { dot.remove();return; }   // its letters settle by themselves, after their short fade
        last?.after(dot);settleLetters(body);
        if (!body.classList.contains('speaking')) dot.remove();
        if (follow) report.scrollTop = report.scrollHeight;
    }
    function showReview(out: {result?: Review; reason?: string}, focus: CodeSection | null, carried = new Set<string>(), cast: readonly Participant[] = participants(), unread = false) {
        const r = out.result;
        if (!r) {
            spoken = '';reportSummary.textContent = '';reportGrip.classList.remove('perfect');notes = new Map();
            message('assistant', Object.assign(el('div', 'cp-report-reason'), {textContent: out.reason ?? 'No review.'}));
            render(false);return;
        }
        notes = new Map(r.line_notes.map(n => [n.line, n.note]));
        const body = el('div', '');
        const top = el('div', 'cp-report-head');
        const badge = el('span', `cp-verdict cp-verdict-${r.verdict}`);badge.textContent = `${VERDICTS[r.verdict] ?? r.verdict} · ${r.score}%`;
        badge.title = 'The coach\'s judgement of this section\'s logic. The ring above scores typing it from memory.';
        // Folded, the bar still says what the coach thinks, and marks the review as new until it is opened.
        reportSummary.textContent = badge.textContent;reportGrip.classList.toggle('fresh', report.hidden === true);
        // A fully correct review is marked green: the badge, the message and the bar's summary.
        const perfect = r.verdict === 'correct' && r.score === 100;
        if (perfect) canvas.clearCrosses();
        // Right by meaning, in the learner's own way (names, order, an equivalent condition), though the typing score
        // stays under 100: once the whole block is, it is a success too.
        const ok = meaningOk.get(key) ?? new Set<string>();meaningOk.set(key, ok);
        if (perfect) ok.add(focus?.id ?? '*');else ok.delete(focus?.id ?? '*');
        // Judged complete while on one section (a bug put right in an earlier one, say): the whole block works.
        if (focus) { if (r.complete) ok.add('*');else ok.delete('*'); }
        if (!attempt.celebrated.includes('block') && (ok.has('*') || (sections.length > 0 && sections.every(sec => ok.has(sec.id)))))
            { showCheer('meaning', '🏆 Correct: the whole block works, written your own way. Well done!', true);if (onThisSolution(r)) completeVisual();countFinished(r.score);offerNextBlock(); }
        // The whole block judged correct (not one section), whatever the score's points for style: the code is complete,
        // so Visual Cue shows the whole diagram, as it does once the code is typed exactly.
        else if (r.verdict === 'correct' && !focus) { if (onThisSolution(r)) completeVisual();countFinished(r.score); }
        reportGrip.classList.toggle('perfect', perfect);
        const about = el('span', 'cp-report-about');about.textContent = focus ? focus.title : 'The whole block';
        top.append(badge, about);
        body.append(top);
        const md = (cls: string, text: string) => { const part = el('div', cls);part.innerHTML = renderMarkdown(notAList(text), {untrusted: true, glossary: false});body.append(part); };
        // The answer to the learner's own comments comes first: they asked.
        if (r.reply) md('cp-report-reply', r.reply);
        if (r.approach) md('cp-report-text', r.approach);
        if (r.commentary) md('cp-report-text', r.commentary);
        // An issue still open from before stays marked on its line; the review only nudges back to it.
        if (r.reminder) md('cp-report-reminder', r.reminder);
        const fresh = r.line_notes.filter(n => !carried.has(n.note));
        if (fresh.length) {
            const list = el('ul', 'cp-report-notes');
            for (const n of fresh) { const li = el('li', '');li.textContent = `Line ${n.line}: ${n.note}`;list.append(li); }
            body.append(list);
        }
        if (r.direction) md('cp-report-next', `**Next:** ${r.direction}`);
        // What microfeedback just celebrated stays on record in the review (not read again: it was just shown).
        if (r.achievements?.length) {
            const list = el('ul', 'cp-report-achieved');
            for (const a of r.achievements) { const li = el('li', '');li.textContent = `✦ ${a.message}`;li.title = `Line ${a.line}`;list.append(li); }
            body.append(list);
        }
        const show = showInChat(r.show ?? '', body);
        // Read as shown: the answer, the comment, the reminder, each new line issue, then what to do next.
        const aloud = [r.reply, r.approach, r.commentary, r.reminder, ...fresh.map(n => `Line ${n.line}: ${n.note}`), r.direction && `Next: ${r.direction}`].filter(Boolean).join(' ');
        const msg = message('assistant', body, aloud);msg.classList.toggle('cp-msg-perfect', perfect);
        offerHelp(msg);
        render(false);
        // The participants' remarks follow the coach's words, each in its own voice; a concept handed to the chat after them.
        const remarks = (r.remarks ?? []).map(x => ({say: x.say, who: speakerOf(x.speaker, cast)})).filter((x): x is {say: string; who: Participant} => !!x.who && !!x.say);
        // Only that a line isn't finished yet, and a hint is about to say more: not read. Anything found wrong or asked is.
        if (unread && !r.reply && !r.approach && !fresh.length && !remarks.length && !show) return;
        speakReview(aloud.replace(/[`*]/g, ''), remarks.length ? () => sayRemarks(remarks, show ?? undefined) : show ?? undefined);
    }
    /** What the participants said on each block's reviews (`speaker: line`, the last few): told back, so no idea is said twice. */
    const heardOn = new Map<string, string[]>();
    /**
     * Microfeedback (code-microfeedback.ts): the achievements an expert found in the learner's code (the coach's
     * review, a pairing turn), those not celebrated before played on the code one at a time and recorded on the
     * attempt, so they are never celebrated again. Resolves with those played, when their turn is done.
     */
    async function celebrate(found: readonly FeedbackEvent[] | undefined, from: string): Promise<Achievement[]> {
        // The expert's raw answer, for whoever looks (DevTools console).
        console.info(`[microfeedback] ${from}`, JSON.stringify(found ?? [], null, 2));
        const v = cueSet();
        // What shows already counts as revealed, so a cue for it plays nothing (nor its chime): everything once the code
        // is complete; else what was revealed, and every element inside a shape revealed whole (`g` shows `g.4`, `g.0-2`).
        const open = new Set([...v?.given ?? [], ...attempt.revealed ?? []]);
        const inside = (id: string) => id.split('.').some((_, k, parts) => k > 0 && open.has(parts.slice(0, k).join('.')));
        const ctx = v ? {ids: v.ids, revealed: visualDone() ? new Set(v.ids) : new Set([...open, ...[...v.ids].filter(inside)])} : undefined;
        const plan = planFeedback(found, new Set((attempt.achieved ?? []).map(a => a.concept)), ctx);
        // The element named as next, kept for the Hint button until another is named or it is revealed.
        const next = nextCueOf(found, ctx);
        if (next && next !== attempt.hint) { attempt.hint = next;persist();paintHint(); }
        if (!plan.length) return [];
        const wins = plan.flatMap(e => isCue(e) ? [] : [e.achievement]), cues = plan.flatMap(e => isCue(e) ? [e.cue] : []);
        if (wins.length) attempt.achieved = [...attempt.achieved ?? [], ...wins.map(w => ({concept: w.concept, message: w.message}))].slice(-MAX_ACHIEVED);
        // What is revealed is the attempt's at once (it lasts, whatever becomes of the playback); the view catches up
        // with it cue by cue, in its turn in the sequence.
        if (cues.length) {
            attempt.revealed = [...attempt.revealed ?? [], ...cues];for (const c of cues) pendingCues.add(c);
            if (attempt.hint && cues.includes(attempt.hint)) attempt.hint = undefined;
        }
        persist();
        const mine = attempt;
        // What of the diagram shows now: a reveal is seen only when it adds to it.
        const showing = () => [visualOf(), recipeVisOf()].reduce((k, l) => k + (l?.rendered?.drawn.filter(e => !e.classList.contains('sv-concealed')).length ?? 0), 0);
        await micro.play(plan, id => {
            if (attempt !== mine || !pendingCues.delete(id)) return false;
            // Seen appearing only when it was hidden before and now shows: not in Full, nor once the code is complete
            // (all of it shows), nor a connection whose ends are still hidden (a pointer at a node not revealed draws
            // nothing yet; it shows once they are).
            const could = visualSeen() && layerOf(id).box.open && visualMode() !== 'full' && !visualDone(), before = showing();
            paintVisual();
            return could && showing() > before;   // given its moment (and its chime) only when it can be seen appearing
        }, pointAtCue);
        pointerDone();
        if (attempt === mine && cues.some(c => pendingCues.has(c))) { for (const c of cues) pendingCues.delete(c);paintVisual(); }
        return wins;
    }

    /** How long the laser pointer stays on an element just revealed, before the next reveal. */
    const POINT_HOLD_MS = 900;
    /**
     * The laser pointer marks an element Visual Cue just revealed, while it lights up (view.ts `animate`): it loops
     * round it (underlines a wide one), holds a moment, and the mark goes; the next reveal waits for it. Not while a presentation has the pointer, nor when the
     * element isn't on screen (its Illustration section folded away, or scrolled off).
     */
    async function pointAtCue(cue: string) {
        const {layer, box, id} = layerOf(cue), r = layer?.rendered, structBox = box;
        if (!r || presenting() || !visualSeen() || !structBox.open) return;
        // Only what the user sees of it: its tab chosen, its section open, in view. Hidden while it points (another tab
        // chosen, the section folded, scrolled out): the mark goes rather than staying where it was.
        const where = () => structBox.open && visualSeen() ? seenWithin(structureRect(r, id), visualStage) : null;
        // Just revealed: brought into view first (scrolled within the stage and the panels round it), so the reveal is
        // seen wherever it lands in a diagram taller or wider than its box.
        await scrollRectIntoView(structureRect(r, id), visualStage);
        if (presenting() || !visualSeen() || !structBox.open) return;
        const at = where();
        if (!at) return;
        // A wide, flat element (an array, a row of values) is underlined; anything else is looped round.
        const shape = at.width > at.height * 2.5 ? 'underline' : 'circle';
        await pointerMark(where, shape, POINT_HOLD_MS);
    }
    /**
     * Visual Cue (docs/visual-cue.md): the structure diagram of the code being typed (its Code panel file's), shown
     * as the attempt has revealed it. What to reveal is the expert's alone, named in its answer (`celebrate`); here it
     * is kept, sent back, and drawn. Whether it is on screen changes nothing but the drawing: the expert is told of
     * the diagram, and cues are kept, with the code alone in view too.
     */
    type Layer = {source: unknown; fn: string | null; json: unknown; ids: Set<string>; given: string[]; rendered: Rendered | null};
    let vis: Layer | null = null, rvis: Layer | null = null;
    /** A cue naming an element of the Algorithm Recipe carries this prefix (backend RECIPE_PREFIX). */
    const RECIPE_CUE = 'recipe:';
    /** A hint is on screen (Visual Hint): its button waits for it to fade out. */
    let hinting = false;
    /** Cues kept on the attempt but not played yet: the view shows them in their turn. */
    const pendingCues = new Set<string>();
    /** One of the two drawings Visual Cue reveals, for the code being typed: built once per file and function. */
    function layer(had: Layer | null, source: unknown, host: HTMLElement): Layer | null {
        if (!source || !current) return null;
        // A diagram of several functions: only the parts for the one being typed (and those that name none).
        // Entire file draws them all.
        const whole = current.from === 1 && current.to >= lastLine(current.file.source);
        const fn = whole ? WHOLE_FILE : blockFunction() || blockTitle() || null;
        if (had?.source === source && had.fn === fn) return had;
        const json = whole ? source : scopeDiagram(source, fn), n = normalizeDiagram(json);
        host.replaceChildren();
        return {source, fn, json, ids: new Set(elementIds(n)), given: n.diagram?.given ?? [], rendered: null};
    }
    /** The structure diagram, revealed as the code builds it. */
    function visualOf() { return vis = layer(vis, current?.file.structure, visualHost); }
    /** The Algorithm Recipe, revealed the same way: its ids are cued with the prefix RECIPE_CUE. */
    function recipeVisOf() { return rvis = layer(rvis, current?.file.recipe, recipeHost); }
    /** Every id a cue may name, of both drawings (the recipe's prefixed), and those given from the start. */
    function cueSet(): {ids: Set<string>; given: string[]} | null {
        const v = visualOf(), r = recipeVisOf();
        if (!v && !r) return null;
        return {ids: new Set([...v?.ids ?? [], ...[...r?.ids ?? []].map(id => RECIPE_CUE + id)]),
            given: [...v?.given ?? [], ...(r?.given ?? []).map(id => RECIPE_CUE + id)]};
    }
    /** The drawing a cue names, its section, and the id within it. */
    function layerOf(cue: string): {layer: Layer | null; box: HTMLDetailsElement; id: string} {
        return cue.startsWith(RECIPE_CUE) ? {layer: recipeVisOf(), box: recipeBox, id: cue.slice(RECIPE_CUE.length)} : {layer: visualOf(), box: structBox, id: cue};
    }
    /** Of the attempt's reveals (played already), those of one drawing, by its own ids. */
    const revealedIn = (recipe: boolean, ids: readonly string[] = (attempt.revealed ?? []).filter(id => !pendingCues.has(id))) =>
        recipe ? ids.filter(id => id.startsWith(RECIPE_CUE)).map(id => id.slice(RECIPE_CUE.length)) : ids.filter(id => !id.startsWith(RECIPE_CUE));
    /** What the expert is told: the diagram as authored, the ids a cue may name, and those revealed already. */
    function visualContext() {
        const v = cueSet(), d = visualOf()?.json, r = recipeVisOf()?.json;
        // The diagram's given elements show from the start: to the expert they are revealed already.
        // What shows: what was revealed, and every element inside a shape revealed whole (it shows with it).
        const open = new Set([...v?.given ?? [], ...attempt.revealed ?? []]);
        const inside = (id: string) => id.split('.').some((_, k, parts) => k > 0 && open.has(parts.slice(0, k).join('.')));
        const revealed = visualDone() ? [...v?.ids ?? []] : [...new Set([...open, ...[...v?.ids ?? []].filter(inside)])];
        return v ? {...d ? {diagram: d as Record<string, unknown>} : {}, ...r ? {recipe: r as Record<string, unknown>} : {}, ids: [...v.ids].slice(0, 1000), revealed: revealed.filter(id => v.ids.has(id)).slice(0, 1000)} : null;
    }
    const visualMode = (): VisualMode => prefs.visualMode === 'full' || prefs.visualMode === 'partial' ? prefs.visualMode : 'hidden';
    // Docked unless the learner undocked it: an illustration shows beside the code from the start.
    const visualDocked = () => prefs.visualDocked !== false;
    /** On screen now: focus mode, with its tab chosen or docked. */
    const visualSeen = () => !visual.hidden && !root.hidden && root.classList.contains('open') && !root.classList.contains('cp-code-folded');
    /** The tab in view while two versions are compared: not remembered, and not the one of the learner's own code. */
    let compareTab: 'code' | 'visual' = 'code';
    /** Lays out the tabs, the docked panel and the editor for the code now, and draws what is revealed (or all of it). */
    function paintVisual() {
        pinnedList.refresh();
        // Whatever shows here, the Code panel's Structure tab follows what is revealed while the code is hidden.
        window.dispatchEvent(new CustomEvent('algebench:structurereveal'));
        const v = visualOf(), rv = recipeVisOf(), sideBySide = root.classList.contains('cp-comparing') || root.classList.contains('cp-alt-comparing');
        const on = !!(v || rv) && focused;
        // Two versions side by side need the room: Visual Cue is a tab until the comparison closes, which opens on the code.
        if (!sideBySide) compareTab = 'code';
        const docked = on && visualDocked() && !sideBySide, tab = on && !docked && (sideBySide ? compareTab : prefs.visualTab) === 'visual';
        root.classList.toggle('cp-has-visual', on);root.classList.toggle('cp-visual-docked', docked);root.classList.toggle('cp-visual-tab', tab);
        dockBtn.hidden = sideBySide;codeTabBtn.textContent = sideBySide ? 'Code' : 'Your code';
        tabs.hidden = !on || docked;codeTitle.hidden = on && !docked;
        codeTabBtn.setAttribute('aria-selected', String(!tab));visualTabBtn.setAttribute('aria-selected', String(tab));
        visual.hidden = !(docked || tab);visualSplit.hidden = !docked;visualTitle.hidden = !docked;
        for (const b of visualModes.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === visualMode()));
        dockBtn.innerHTML = docked ? ICON_UNDOCK : ICON_DOCK;
        dockBtn.title = docked ? 'Undock: Visual Cue goes back to its tab beside your code' : 'Dock Visual Cue to the right of your code, both in view';
        dockBtn.setAttribute('aria-label', dockBtn.title);
        if (docked) work.style.setProperty('--cp-visual-w', prefs.visualWidth ? `${prefs.visualWidth}px` : '40%');
        if (visual.hidden) return;
        // The structure and the recipe are revealed alike: the same modes, hint and cues for both.
        const all = visualMode() === 'full' || visualDone(), silhouettes = visualMode() === 'partial';
        const paint = (l: Layer | null, box: HTMLDetailsElement, host: HTMLElement, recipe: boolean) => {
            box.hidden = !l;
            if (!l) return;
            const shown = all ? 'all' as const : revealedIn(recipe);
            // Visual Cue always animates a reveal: what the learner's code just added pops in.
            if (!l.rendered) l.rendered = renderStructure(host, l.json, {reveal: shown, silhouettes, showProblems: false});
            else discloseStructure(l.rendered, shown, silhouettes, {animate: true});
        };
        paint(v, structBox, visualHost, false);paint(rv, recipeBox, recipeHost, true);
        paintEmpty(all || silhouettes);
        paintHint();
    }
    /** "The structure appears here…" while nothing of the diagram shows (a hint showing the next piece counts). */
    function paintEmpty(showing = false) {
        const drawn = [vis?.rendered, rvis?.rendered].flatMap(r => r?.drawn ?? []);
        visualEmpty.hidden = showing || hinting || !drawn.length || !drawn.every(e => e.classList.contains('sv-concealed'));
    }
    /** The recipe of the code being typed. */
    const recipeOf = () => current?.file.recipe ?? null;
    /** The element a hint would show: the coach's last named next, when it is still to be revealed. */
    const hintTarget = () => {
        const v = cueSet(), h = attempt.hint;
        return v && h && !visualDone() && v.ids.has(h) && !v.given.includes(h) && !(attempt.revealed ?? []).includes(h) ? h : null;
    };
    function paintHint() {
        const target = hintTarget(), full = visualMode() === 'full';
        hintBtn.disabled = !target || full || hinting;
        hintBtn.title = full ? 'The whole diagram is showing' : target ? 'Show what comes next, for a moment (it stays yours to build)'
            : 'No hint yet: the coach names what comes next as it reviews your code';
    }
    /** Fades the next element in, holds it a moment, and fades it out: drawn only, revealed by nothing. */
    const HINT_MS = 1800;
    hintBtn.addEventListener('click', () => {
        const target = hintTarget(), at = target ? layerOf(target) : null, v = at?.layer, recipe = at?.box === recipeBox;
        if (!v?.rendered?.svg || !at || hinting || visualMode() === 'full') return;
        hinting = true;paintHint();paintEmpty();
        const svg = v.rendered.svg, silhouettes = visualMode() === 'partial';
        const base = () => revealedIn(recipe);
        svg.classList.add('sv-hinting');
        discloseStructure(v.rendered, [...base(), at.id], silhouettes);
        window.setTimeout(() => {
            if ((recipe ? rvis : vis) === v && v.rendered) discloseStructure(v.rendered, visualMode() === 'full' ? 'all' : base(), visualMode() === 'partial');
            // The slow fade out runs under sv-hinting; then the usual transitions again.
            window.setTimeout(() => { svg.classList.remove('sv-hinting');hinting = false;paintHint();paintEmpty(visualMode() === 'full' || visualDone() || visualMode() === 'partial'); }, 900);
        }, HINT_MS);
    });
    // Ask AI about a hovered element of what shows; and the chat's context: the diagram (as revealed) while Visual
    // Cue is on screen, else only that there is one for the code being typed.
    const VISUAL_PLACE = 'Visual Cue, in Type along\'s focus mode';
    enableStructureAsk(visualHost, () => vis && current ? {rendered: vis.rendered, place: {where: VISUAL_PLACE, path: current.file.path}} : null);
    const RECIPE_PLACE = `${VISUAL_PLACE}, its Algorithm Recipe under the diagram`;
    enableStructureAsk(recipeHost, () => rvis?.rendered && current ? {rendered: rvis.rendered, place: {where: RECIPE_PLACE, path: current.file.path, title: String(recipeOf()?.title ?? ''), recipe: true}} : null);
    registerStructureSurface('type-along-recipe', () => {
        const r = recipeVisOf();
        if (!r || !current || root.hidden) return null;
        const revealed = [...new Set([...r.given, ...revealedIn(true)])];
        return {where: RECIPE_PLACE, path: current.file.path, title: String(recipeOf()?.title ?? ''), recipe: true, visible: focused && visualSeen() && recipeBox.open, diagram: r.json, revealed, mode: visualDone() ? 'full' : visualMode()};
    });
    registerStructureSurface('type-along', () => {
        const v = visualOf();
        if (!v || !current || root.hidden) return null;
        const revealed = [...new Set([...v.given, ...revealedIn(false)])];
        return {where: VISUAL_PLACE, path: current.file.path, visible: focused && visualSeen() && structBox.open, diagram: v.json, revealed, mode: visualDone() ? 'full' : visualMode()};
    });
    // The Code panel's Structure tab, while the code is hidden, shows what this attempt has revealed (no more).
    setStructureReveal((path, recipe) => current && current.file.path === path ? visualDone() ? 'all' : revealedIn(recipe) : null);
    /** Complete: marked so by a success, or (an attempt from before) by the success cheers it already had. */
    const visualDone = () => !!attempt.visualDone || !!score?.typedAll || attempt.celebrated.some(id => id === 'block' || id === 'meaning' || id === 'typed');
    /** The code is complete (a success): Visual Cue shows the whole diagram from now on, as Full does; Reset hides it again. */
    function completeVisual() {
        if (!cueSet()) return;
        // Marked once; drawn every time (a success cheer may have marked it done a moment before this runs).
        if (!attempt.visualDone) { attempt.visualDone = true;attempt.hint = undefined;persist(); }
        pendingCues.clear();paintVisual();
    }
    /**
     * Parts of the code are finished (sections, or the block itself when it has none): each counts once an attempt toward
     * the mastery of the concepts it shows. Those are looked for around what the step teaches in the Knowledge Graph;
     * which of them, and how much each moves, the code_progress expert judges. Without its answer, what is taught here
     * moves by the parts' share of the block. `theirs` null: too little of it was the learner's to judge.
     */
    function countParts(parts: readonly {id: string; title: string; from: number; to: number}[], theirs: number | null) {
        if (!current || theirs === null || attempt.counted) return;
        const left = parts.filter(p => !attempt.progressed?.includes(p.id));
        if (!left.length) return;
        attempt.progressed = [...(attempt.progressed ?? []), ...left.map(p => p.id)];persist();
        const taught = conceptsTaughtHere(), concepts = conceptsNearHere(), of = Math.max(blockSections().length, left.length);
        if (!concepts.length) return;
        const share = () => new Map(taught.map(id => [id, left.length / of]));
        void invokeExpert('code_progress', {language: current.file.language ?? '', expected: block, first_line: current.from, typed: input.value,
            parts: left.map(p => ({title: p.title, from_line: p.from, to_line: p.to})), of, concepts})
            .then(out => {
                const moves = (out as {result?: {moves: {concept: string; amount: number}[]}}).result?.moves;
                return moves ? new Map(moves.map(m => [m.concept, m.amount])) : share();
            }, share)
            .then(weights => recordOutsideWeighted('code', weights, theirs));
    }
    /** The sections inside the block being typed. */
    const blockSections = () => current ? sections.filter(s => s.from >= current!.from && s.to <= current!.to) : [];
    /** The code is finished: what of it hadn't counted yet toward the concepts' mastery does now, once an attempt. */
    function countFinished(review: number | null = null) {
        if (!score || attempt.counted) return;
        finishFilm();
        const theirs = finishedScore(shownScore ?? score, review);
        const own = blockSections();
        countParts(own.length ? own : current ? [{id: '*', title: 'The whole code', from: current.from, to: current.to}] : [], theirs);
        // Mostly the AI's: the concepts were met, no more, unless a part of it was the learner's.
        if (theirs === null && !attempt.progressed) void recordOutside('code', conceptsTaughtHere(), null);
        attempt.counted = true;persist();
        if (key) void noteCompleted(lessonId(), current?.file.path ?? '', key, theirs === null);
    }
    const pickTab = (t: 'code' | 'visual') => {
        if (comparing || alternating) { compareTab = t;paintVisual();return; }
        prefs.visualTab = t;savePrefs();paintVisual();if (t === 'code') input.focus(); };
    codeTabBtn.addEventListener('click', e => { e.stopPropagation();pickTab('code'); });
    visualTabBtn.addEventListener('click', e => { e.stopPropagation();pickTab('visual'); });
    dockBtn.addEventListener('click', () => { prefs.visualDocked = !visualDocked();savePrefs();paintVisual(); });
    visualModes.addEventListener('click', e => {
        const mode = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.mode as VisualMode | undefined;
        if (mode) { prefs.visualMode = mode;savePrefs();paintVisual(); }
    });
    // The splitter: drag to give the diagram more or less of the width; double-click for the default.
    visualSplit.addEventListener('pointerdown', e => {
        e.preventDefault();visualSplit.setPointerCapture(e.pointerId);visualSplit.classList.add('dragging');
        const startX = e.clientX, startW = visual.offsetWidth;
        document.body.style.cursor = 'col-resize';document.body.style.userSelect = 'none';
        const move = (ev: PointerEvent) => {
            const w = Math.round(Math.max(200, Math.min(work.clientWidth - 240, startW + startX - ev.clientX)));
            prefs.visualWidth = w;work.style.setProperty('--cp-visual-w', `${w}px`);
        };
        const up = () => {
            visualSplit.removeEventListener('pointermove', move);visualSplit.classList.remove('dragging');
            document.body.style.cursor = '';document.body.style.userSelect = '';savePrefs();
        };
        visualSplit.addEventListener('pointermove', move);
        visualSplit.addEventListener('pointerup', up, {once: true});
        visualSplit.addEventListener('pointercancel', up, {once: true});
    });
    visualSplit.addEventListener('dblclick', () => { prefs.visualWidth = undefined;savePrefs();paintVisual(); });

    /** The first time the coach judges a section fully correct, its lines on the code are marked done (a green mark,
     *  "✓ Correct: …" beside them), once per attempt: what the learner wrote there works, whether or not it held an
     *  achievement of its own. */
    async function markDone(r: Review, focus: CodeSection | null) {
        if (!focus || r.verdict !== 'correct' || !score) return;
        // Another solution's lines are numbered in it, not in this section: the help taken over all of it stands for them.
        const theirs = shownScore ?? partsOf(score, [focus]);
        countParts([focus], finishedScore({...theirs, typedAll: false}, r.score));
        if (r.score !== 100) return;
        const id = `done:${focus.id}`;
        if (attempt.celebrated.includes(id)) return;
        const lines = score.typed.flatMap((t, j) => t.reference != null && t.reference >= focus.from && t.reference <= focus.to ? [j + 1] : []);
        if (!lines.length) return;
        attempt.celebrated.push(id);persist();
        const line = Math.min(...lines), end = Math.max(...lines);
        await micro.play([{ms: 1100, achievement: {concept: id, kind: 'section', message: `Correct: ${focus.title}`, line, ...(end > line ? {end_line: end} : {})}}]);
    }
    /** Invited participants' remarks on a review, one after another: each its own message, shown as it is said (in its
     *  voice, when the speaker is on), then `then`. */
    function sayRemarks(remarks: {say: string; who: Participant}[], then?: () => void) {
        const next = () => {
            const item = remarks.shift();
            if (!item) { then?.();return; }
            heardOn.set(key, [...heardOn.get(key) ?? [], `${item.who.id}: ${item.say}`].slice(-HEARD_KEPT));
            const body = asGuest(el('div', 'cp-report-remark'), item.who);
            const words = el('div', '');words.innerHTML = renderMarkdown(item.say, {untrusted: true, glossary: false});
            body.append(speakerHead(item.who), words);
            message('assistant', body, item.say, item.who);
            const voice = voiceOf(item.who);
            if (speakOn() && window.algebenchSpeakText && voice?.mode !== 'silent') window.algebenchSpeakText(item.say.replace(/[`*_]/g, ''), next, 'coach', voice);
            else next();
        };
        next();
    }

    // ── The assistant takes the keyboard (the code_assist expert), asked from the choices under the coach's messages ──
    // It says how it will go about it, then, step by step, thinks aloud, types (the change from the editor to the
    // step's text, at a person's pace: code-assist-play.ts) and says why it works; then it hands the keyboard back.
    const takeBack = tool('■ Take back', 'Stop the assistant and type yourself again (Esc)');
    takeBack.classList.add('cp-take-back');takeBack.hidden = true;
    // Shown only while the assistant works, just before Reset.
    tools.insertBefore(takeBack, reset);
    // Its own caret, as a collaborator's in a shared editor, with its name on it.
    const aiCaret = el('div', 'cp-ai-caret');aiCaret.hidden = true;
    const aiTag = el('span', 'cp-ai-tag');aiTag.textContent = '✦ AI';aiCaret.append(aiTag);
    // What it points at while it talks: its selection, drawn over the code (the textarea's own needs focus).
    const aiSelection = el('div', 'cp-ai-selection');
    // The learner's own selection, kept on screen once the editor loses focus (a textarea hides it then): they select,
    // click Walk me through it, and still see what they asked about until the assistant takes over.
    const keptSelection = el('div', 'cp-ai-selection cp-kept-selection');
    stack.append(keptSelection, aiSelection, aiCaret);

    // ── Timed hints: with Hint on, a pause on a line that isn't done yet brings a hint for that line, then one that
    // says more, then one that says nearly all (practice-hints.ts has the timing, the coach's review brings the words). Each
    // is read aloud and goes in the review; a bulb after the line pulses while they are about it. ──
    const HINT_TICK_MS = 500, hintClock = new HintClock();
    const bulb = el('button', 'cp-line-hint');bulb.type = 'button';bulb.hidden = true;bulb.innerHTML = ICON_HINT;
    stack.append(bulb);
    /** The last review's hints by line (from 1), for a block and code of that many lines; the last one shown, and all those given on
     *  this line since they came to it. */
    let lineHints = new Map<number, string[]>(), hintedOn = '', hintedRows = 0, hintShown: HTMLElement | null = null, hintsGiven: string[] = [];
    // The keyboard stays in the code.
    bulb.addEventListener('mousedown', e => e.preventDefault());
    bulb.addEventListener('click', () => {
        reviewInView();hintShown?.scrollIntoView({block: 'nearest'});
        hintShown?.querySelector<HTMLElement>('.cp-replay')?.click();
    });
    /** Where a hint is wanted: the line the learner is on, unless it is right. Null too while something else goes on in the editor. */
    function hintSpot(): HintSpot | null {
        if (!current || !score || !hintsOn() || !coachOn() || !shownNow() || assisting || quiz || series || pairing || hunt || filmKept
            || comparing || alternating || codeStepsOpen()) return null;
        const line = caretLine(), judged = shownScore ?? score;
        if (judged.typedAll || judged.typed[line]?.exact) return null;
        return {line, code: input.value};
    }
    function placeBulb() {
        const row = bulb.hidden ? null : paint.children[caretLine()] as HTMLElement | undefined;
        if (!row) return;
        measure();
        bulb.style.left = `${row.offsetLeft + ((input.value.split('\n')[caretLine()] ?? '').length + 1.5) * charWidth}px`;
        bulb.style.top = `${row.offsetTop}px`;bulb.style.height = `${row.offsetHeight}px`;
    }
    /** The hints there are for the line they are on. Typing on it leaves them be; with lines added or taken out they no
     *  longer fit, and the next review brings new ones. */
    const hintsHere = () => key === hintedOn && input.value.split('\n').length === hintedRows ? lineHints.get(caretLine() + 1) ?? [] : [];
    function takeHints(found: {line: number; hints: string[]}[], code: string) {
        lineHints = new Map(found.map(h => [h.line, h.hints]));hintedOn = key;hintedRows = code.split('\n').length;
        hintClock.renew();
        if (!hintsHere().length) bulb.hidden = true;
    }
    const plainHint = (text: string) => text.replace(/[`*_]/g, '').trim();
    function showHint() {
        const all = hintsHere(), text = all[hintClock.level - 1]!;
        const body = el('div', 'cp-assist'), head = el('div', 'cp-assist-head'), words = el('div', '');
        head.textContent = `Hint ${hintClock.level} of ${all.length} · line ${caretLine() + 1}`;
        words.innerHTML = renderMarkdown(notAList(text), {untrusted: true, glossary: false});body.append(head, words);
        hintShown = message('assistant', voiced(body), text);hintsGiven.push(text);
        bulb.hidden = false;bulb.title = `${plainHint(text)}\n\nClick to hear it again`;bulb.setAttribute('aria-label', `Hint: ${plainHint(text)}`);
        placeBulb();
        bulb.classList.remove('flash');void bulb.offsetWidth;bulb.classList.add('flash');
        speakReview(plainHint(text));
    }
    window.setInterval(() => {
        const spot = hintSpot();
        // Only while they are at the code, and nobody speaks or is about to.
        const quiet = document.activeElement === input && !document.hidden && !held && !coachTalking && !micro.playing
            && !chatTalking() && !window.algebenchTTSActive?.();
        const due = hintClock.tick(HINT_TICK_MS, spot, spot ? hintsHere().length : 0, quiet, reviewing > 0);
        if (due === 'clear') { bulb.hidden = true;hintsGiven = [];hintShown = null; }
        else if (due === 'ready') { if (speakOn()) window.algebenchPrepareSpeech?.(plainHint(hintsHere()[hintClock.level]!)); }
        else if (due === 'show') showHint();
        placeBulb();
    }, HINT_TICK_MS);
    input.addEventListener('input', placeBulb);input.addEventListener('input', refreshHelp);
    // The agent's whiteboard over the code: in focus mode with the presenter on, on its turn (code-canvas.ts).
    const micro = createMicrofeedback({stack, editor, rowAt: k => paint.children[k] as HTMLElement | undefined, charWidth: () => { measure();return charWidth; },
        text: () => input.value, sound: () => speakOn()});
    const canvas = createCodeCanvas({stack, rowAt: k => paint.children[k] as HTMLElement | undefined, editor, charWidth: () => { measure();return charWidth; }, text: () => input.value,
        hand: {trace: pointerTrace, moveTo: pointerTo, done: pointerDone}});
    // The film coach's own board: what is drawn on the learner's code stays as it is under a film.
    const filmCanvas = createCodeCanvas({stack, rowAt: k => paint.children[k] as HTMLElement | undefined, editor, charWidth: () => { measure();return charWidth; }, text: () => input.value,
        hand: {trace: pointerTrace, moveTo: pointerTo, done: pointerDone}});
    // Compare: the original beside their code, in the editor's place, while the agent walks through the difference.
    const compareHost = el('div', 'cp-compare');
    editor.after(compareHost);
    let compareTitle = 'Original';
    const compareView = createCompareView({host: compareHost, charWidth: () => { measure();return charWidth; }, hand: {trace: pointerTrace, moveTo: pointerTo, done: pointerDone}, ask: askAboutPart,
        kind: {...ORIGINAL_KIND, titles: () => [compareTitle, 'Your code']}});
    const compareTool = tool('⇄ Compare', '');
    compareTool.classList.add('cp-coach-only');
    tools.insertBefore(compareTool, reset);
    // Pairing rests while the split is open, and goes on when it closes.
    // The comparison on screen, to show again for a replay of a turn about it.
    let compareShown: {result: CompareResult; reference: string[]; typed: string; language: string; blurred: boolean; blockKey: string; title?: string} | null = null;
    let comparing = false, comparedText = '', askAbout: CompareMatch | null = null, pairAfterCompare = false;
    function paintCompareTool() {
        compareTool.textContent = comparing ? '✕ Close compare' : '⇄ Compare';compareTool.setAttribute('aria-pressed', String(comparing));
        compareTool.title = comparing ? 'Back to your code (Esc)' : 'Compare your code with the original, side by side, and hear what matters. What you see of the original counts as seen';
    }
    paintCompareTool();
    function closeCompare(goOn = true) {
        if (!comparing) { pairAfterCompare = false;return; }
        comparing = false;askAbout = null;compareShown = null;compareQuestion.stop();root.classList.remove('cp-comparing');compareView.clear();paintCompareTool();paintVisual();
        if (goOn && pairAfterCompare) { pairing = true;modesChanged();pairWait(); }
        pairAfterCompare = false;
        if (assisting) stopAssist();
        else {
            // The box asked about the comparison, which is gone: the usual Help me takes its place.
            const asked = report.querySelector('.cp-help')?.closest<HTMLElement>('.chat-msg');
            if (asked) offerHelp(asked);
        }
        if (!root.hidden) input.focus();
    }
    compareTool.addEventListener('click', () => { if (comparing) closeCompare();else void compare(); });
    // Alternatives: two solutions to the same problem side by side (code-alternatives.ts), in the editor's place like
    // Compare but a comparison of its own: what is on each side is picked from what the expert finds in the lesson.
    const alt = createAlternativesView({charWidth: () => { measure();return charWidth; }, hand: {trace: pointerTrace, moveTo: pointerTo, done: pointerDone},
        ask: askAboutAltPart, choose: () => void compareAlternatives(),
        explain: (side, other) => { altAbout = null;void askAlternatives(`Explain ${side.name} — ${side.label}: how it works, what it costs, and when to choose it over ${other.name}.`); },
        picked: (left, right) => paintAltDerivation(left, right)});
    compareHost.after(alt.root);
    // The approaches, under the panel's title: above the code, not in it. The title bar folds them: the problem both
    // solve beside the title, a chevron at its end.
    codeHead.before(alt.info);
    title.after(alt.heading);
    const altFold = foldButton();altFold.classList.add('cp-alt-fold');altFold.hidden = true;
    head.insertBefore(altFold, toggle);
    const paintAltFold = () => paintFold(altFold, !alt.infoOpen(), alt.infoOpen() ? 'Hide the approaches' : 'Show the approaches: how each works and when to choose it');
    const flipAltInfo = () => { alt.setInfoOpen(!alt.infoOpen());paintAltFold(); };
    altFold.addEventListener('click', e => { e.stopPropagation();flipAltInfo(); });
    head.addEventListener('click', e => { if (alternating && !(e.target as HTMLElement).closest('button, select')) flipAltInfo(); });
    const altTool = tool('⇋ Alternatives', '');altTool.classList.add('cp-alt-keep');takeBack.classList.add('cp-alt-keep');speak.classList.add('cp-alt-keep');
    tools.insertBefore(altTool, reset);
    // Derivations: the authored derivations leaving the code in hand (code-derivations.ts), by intent, then by target.
    // The panel shows a derivation's structure; the chat tutor guides through it, told the open one and its step.
    const lessonCode = () => state.lessonSpec as LessonFormat | null;
    const derivationsHere = (): CodeDerivation[] => current ? outgoingDerivations(lessonCode(), {file: current.file.id, from: current.from, to: current.to}) : [];
    const derivationsInto = (): CodeDerivation[] => current ? incomingDerivations(lessonCode(), {file: current.file.id, from: current.from, to: current.to}) : [];
    const endName = (ref: CodeDerivation['from']) => resolveImplementation(lessonCode()?.codeFiles ?? [], ref)?.name ?? ref.function ?? ref.file;
    const derivation = createDerivationView({
        names: d => derivationEndNames(lessonCode()?.codeFiles ?? [], d),
        ends: d => derivationEndLabels(lessonCode()?.codeFiles ?? [], d),
        ask: (prompt, e) => sendAiPrompt(prompt, e),
        guidePrompt, stepPrompt,
        sideBySide: d => openDerivationSides(d),
        codeIt: d => void codeIt(d),
        letMeCode: d => void letMeCode(d),
        conceptLabel: id => lessonCode()?.knowledgeGraph?.concepts?.find(c => c.id === id)?.label ?? id,
        closed: () => paintNextTool(),
        section: {icon: ICON_NEXT, foldButton, paintFold},
    });
    codeHead.before(derivation.root);
    const nextTool = tool('➜ Derivations', '');nextTool.classList.add('cp-alt-keep');
    tools.insertBefore(nextTool, altTool);
    /** The block the open menu was made for: on another block it lists the wrong code's derivations. */
    let menuBlock = '';
    const blockKey = () => current ? `${current.file.id}:${current.from}-${current.to}` : '';
    /** Offered only on code the lesson has derivations leaving or arriving at, with how many. */
    function paintNextTool() {
        const leaving = derivationsHere(), into = derivationsInto(), list = [...leaving, ...into];
        // The derivation open stays open on either of its ends: Code it moves Type along to the target's block.
        const open = activeDerivation(), d = open ? findDerivation(lessonCode(), open.id) : null;
        const onEnd = !!d && !!current && [d.from, d.to].some(ref => implementationAt(lessonCode()?.codeFiles ?? [], ref, {file: current!.file.id, from: current!.from, to: current!.to}));
        nextTool.hidden = !list.length && !onEnd;
        nextTool.textContent = list.length ? `➜ Derivations · ${list.length}` : '➜ Derivations';nextTool.setAttribute('aria-pressed', String(derivation.isOpen()));
        // In focus mode the title bar folds Derivations, so it shows a pointer only while that section is open.
        root.classList.toggle('cp-deriv-open', derivation.isOpen());
        const titles = (ds: CodeDerivation[]) => ds.map(d => `${intentInfo(d.intent).label}: ${d.title}`).join('; ');
        nextTool.title = [leaving.length ? `Where this code can go next: ${titles(leaving)}` : '', into.length ? `How to arrive at this code from other code: ${titles(into)}` : ''].filter(Boolean).join('. ');
        // Another block: a derivation that doesn't start or end on it closes (the store, and so the tutor, let go of
        // it too), and so does the menu, made for the block before.
        if (derivation.isOpen() && (d ? !onEnd : menuBlock !== blockKey())) { derivation.close();nextTool.setAttribute('aria-pressed', 'false');root.classList.remove('cp-deriv-open'); }
    }
    nextTool.addEventListener('click', () => {
        if (derivation.isOpen()) { derivation.close();paintNextTool();return; }
        if (!current) return;
        menuBlock = blockKey();
        derivation.showMenu(derivationsHere(), endName({file: current.file.id, function: blockFunction()}), derivationsInto());
        paintNextTool();
    });
    /** The titled part of a SQL script being typed ("Session T1"): a diagram's part may name it as it would a function. */
    function blockTitle(): string {
        const at = current?.from ?? 0;
        return current ? dividedBlocks(current.file.source).find(b => at >= b.from && at <= b.to)?.name ?? '' : '';
    }
    /** The function the block in hand is, by name (the block is one top-level function in Type along). */
    function blockFunction(): string {
        return current?.file.source.split('\n')[current.from - 1]?.match(/^(?:async\s+)?(?:def|function|class)\s+([A-Za-z_]\w*)/)?.[1] ?? '';
    }
    /** A derivation's two ends side by side in Alternatives' split, compared at once; its own group, not the lesson's. */
    let altOverride: AltGroup | null = null;
    function openDerivationSides(d: CodeDerivation) {
        const group = derivationAltGroup(lessonCode(), d);
        if (!current || !score || assisting || !group) return;
        altOverride = group;
        // Read left to right: the code in hand (the source) on the left, the target on the right.
        enterAlternatives(group, 'scene', group.others[0]!.id);
        void compareAlternatives();
    }
    /**
     * Code it: the assistant turns the source into the target in the editor. Type along moves to the target's block
     * (what is typed is scored against it), the source goes in the editor, and each step is said, then its change
     * typed (to the step's authored `code`, or the target's at the last). Ordinary Help me rules: the lines it makes
     * exact are the assistant's, and Take back stops it.
     */
    /**
     * Code it and Let me code start the same way: Type along on the target's block (what is typed is scored against
     * it), the source in its editor. Other code there is asked about first, in the coach's thread (the app's browser
     * pane shows no dialogs; a confirm() there reads as Cancel); `again` is the same action, answered yes.
     */
    async function startDerivation(d: CodeDerivation, replace: boolean, again: () => void, mine?: string, keep?: () => void) {
        const files = lessonCode()?.codeFiles ?? [];
        const found = [resolveImplementation(files, d.from), resolveImplementation(files, d.to)], names = derivationEndNames(files, d);
        if (!current || assisting || !found[0] || !found[1]) return null;
        // Named apart: the two ends of a version chain are the same function in two files.
        // `mine`: the learner's own version of the source is what the editor starts from, not the lesson's.
        const from = {...found[0], name: mine === undefined ? names[0] : 'your code', ...(mine === undefined ? {} : {code: mine})}, to = {...found[1], name: names[1]};
        stopPresenting();closeAlternatives();closeCompare();
        // The click itself folds Derivations to its header: the editor and the coach's thread (where a question about
        // code already there is asked) take the room at once, not after the move to the target.
        derivation.fold(true);
        const at = (v: CodeView | null) => !!v && v.file.id === to.file.id && v.from === to.from;
        const here = () => current;   // read again after each wait: Type along moves on meanwhile
        if (!at(current)) {
            if (current.file.id !== to.file.id) {
                // The target is in another file (the next version of a chain): go to the first step that shows it.
                const scenes = state.lessonSpec?.scenes ?? [];
                const shown = (to.file.locations ?? []).map(l => {
                    const scene = scenes.findIndex(x => x.id === l.scene);
                    return {scene, step: scenes[scene]?.steps?.findIndex(x => x.id === l.step) ?? -1};
                }).find(l => l.scene >= 0 && l.step >= 0);
                if (shown) {
                    window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
                    navigateTo(shown.scene, shown.step);
                    for (let waited = 0; here()?.file.id !== to.file.id && waited <= 4000; waited += 50) await sleep(50);
                }
            }
            // The target's function, picked as the learner would pick it from the header.
            if (here()?.file.id !== to.file.id || !(at(here()) || [...picker.options].some(o => o.value === String(to.from)))) {
                message('assistant', Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: ownLine('codeItWhere', {path: to.file.path, target: to.name})}));
                return null;
            }
            if (!at(here())) { picker.value = String(to.from);picker.dispatchEvent(new Event('change')); }
            // Its attempt arrives from storage: wait for the editor to be the target's and ready.
            for (let waited = 0; !(at(here()) && !input.disabled && score); waited += 50) {
                if (waited > 4000) return null;
                await sleep(50);
            }
        }
        if (assisting || !current || !score) return null;
        if (!replace && input.value.trim() && input.value.trim() !== from.code.trim()) {
            const body = message('assistant', Object.assign(el('div', 'cp-assist cp-assist-close'),
                {textContent: ownLine('codeItReplace', {target: to.name, source: from.name})})).querySelector<HTMLElement>('.msg-body')!;
            const row = el('div', 'cp-code-it-ask');
            const choice = (label: string, title: string, act: () => void) => {
                const b = el('button', 'cp-help-btn');b.type = 'button';b.textContent = label;b.title = title;
                b.addEventListener('click', () => { row.remove();act(); });return b;
            };
            row.append(choice(ownLine('replaceStart'), `Start again from ${from.name}`, again), choice(ownLine('keepMine'), `Carry on toward ${to.name} from the code that is there`, () => {
                // Kept: the derivation goes on from the code as it is, not from its source.
                deriving = {id: d.id, key};paintDerivationProgress();keep?.();
            }));
            body.append(row);
            return null;
        }
        // A fresh attempt that starts at the source: the coach's baseline is the source (what changes from it is the
        // learner's work, not code removed from an earlier try), and nothing earlier counts as seen or AI-typed.
        // Code that changes goes in with the lights out, as a planted bug does: the swap reads as one move.
        const swap = input.value !== from.code, blockKey = key;
        if (swap) {
            input.readOnly = true;editor.classList.add('cp-hunt-dark');
            await sleep(600);
            if (assisting || key !== blockKey) { editor.classList.remove('cp-hunt-dark');input.readOnly = false;return null; }
        }
        input.value = from.code;
        attempt = {text: from.code, peeked: [], reviews: {}, celebrated: [], reviewed: from.code};lastReviewed = reviewKey(from.code);
        render(false);canvas.edited();highlight();persist();
        if (swap) {
            await sleep(500);
            editor.classList.remove('cp-hunt-dark');input.readOnly = false;
            if (assisting || key !== blockKey) return null;
        }
        // From here on this block's help (Help me, pairing, the coach) follows the derivation.
        deriving = {id: d.id, key};
        paintDerivationProgress();
        return {from, to};
    }
    /** Code it: the assistant turns the source into the target, briefed with the derivation (see startDerivation). */
    async function codeIt(d: CodeDerivation, replace = false, mine?: string) {
        if (soloOn()) return;
        const ends = await startDerivation(d, replace, () => void codeIt(d, true, mine), mine,
            () => { derivation.fold(true);codeItAt = {id: d.id, key, done: 0};resumeAfter = null;resumeCodeIt(); });
        if (!ends) return;
        const {from, to} = ends;
        // The coding takes the room: Derivations folds to its header (a click there brings the steps back).
        derivation.fold(true);
        codeItAt = {id: d.id, key, done: 0};   // under way: stopped partway, it can be resumed
        await assist('all', mine === undefined ? `Turn ${from.name} into ${to.name}: ${d.title}.`
            : `Turn my own code into ${to.name}: ${d.title}. The editor holds MY version of the source, not the lesson's: work from it as it is, keeping my names and lines where they survive.`, {
            derivation: derivationBrief(d, from.name, to.name),
            // The authored states, the target last: the change is cut into one-place moves between them.
            states: d.steps.flatMap((s, k) => { const code = s.code ?? (k === d.steps.length - 1 ? to.code : null);return code ? [{step: k + 1, code}] : []; }),
            display: mine === undefined ? `Code it: ${d.title}, from ${from.name} to ${to.name}.` : `${intentInfo(d.intent).label} from my code: ${d.title}, to ${to.name}.`,
        });
    }
    /**
     * Let me code: the same start, and the keyboard is the learner's. They edit the source into the target; Help me,
     * Pair with me and the coach's reviews are briefed with the derivation, so help comes step by step along it, and
     * the Derivations section ticks off each step the code reaches.
     */
    async function letMeCode(d: CodeDerivation, replace = false) {
        const ends = await startDerivation(d, replace, () => void letMeCode(d, true), undefined, () => {
            // The code there is kept: the learner carries on from it, with the same help along the derivation.
            const names = derivationEndNames(lessonCode()?.codeFiles ?? [], d);
            const text = `Your turn: carry on from the code that is there, toward ${names[1]}. Ask in a # comment, or use Help me or Pair with me when you want a hand.`;
            if (!soloOn()) offerHelp(message('assistant', voiced(Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: text})), text));
            if (speakOn()) window.algebenchSpeakText?.(text, undefined, 'coach');
            derivation.fold(true);input.focus();
        });
        if (!ends) return;
        const {from, to} = ends, leaps = d.steps.filter(s => s.leap).length;
        message('user', Object.assign(el('div', ''), {textContent: `Let me code it: ${d.title}, from ${from.name} to ${to.name}.`}));
        const text = `Your turn: edit ${from.name} into ${to.name}, step by step. There are ${d.steps.length} steps`
            + (leaps ? `, ${leaps} of them leaps` : '') + `; the first is “${d.steps[0]!.title}”. Ask in a # comment, or use Help me or Pair with me when you want a hand.`;
        if (!soloOn()) offerHelp(message('assistant', voiced(Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: text})), text));
        if (speakOn()) window.algebenchSpeakText?.(text, undefined, 'coach');
        // The editor takes the room: Derivations folds to its header, which keeps the progress (2/4 ✓).
        derivation.fold(true);
        input.focus();input.setSelectionRange(0, 0);
    }
    function derivingBrief(): string {
        const d = deriving && deriving.key === key ? findDerivation(lessonCode(), deriving.id) : null;
        if (!d) return '';
        const files = lessonCode()?.codeFiles ?? [];
        return derivationBrief(d, ...derivationEndNames(files, d));
    }
    /** Ticks off, in the Derivations section, the steps the editor's code has reached. */
    function paintDerivationProgress() {
        const d = deriving && deriving.key === key ? findDerivation(lessonCode(), deriving.id) : null;
        if (!d || activeDerivation()?.id !== d.id) return;
        const to = resolveImplementation(lessonCode()?.codeFiles ?? [], d.to);
        // The steps the code has reached, or (Code it) the ones the assistant has moved past, whichever is further.
        if (to) derivation.setProgress(Math.min(d.steps.length, Math.max(deriving?.id === d.id ? deriving.floor ?? 0 : 0, derivationProgress(d, to.code, input.value))));
    }
    /** In Alternatives, an authored derivation between the two sides (either way round) is offered as its intent. */
    function paintAltDerivation(left: AltSource | null, right: AltSource | null) {
        const group = altGroup();
        const ref = (s: AltSource | null) => !s ? null : s.id === 'scene' ? (group ? refFromAltId(group.here.id) : null) : refFromAltId(s.id);
        const l = ref(left), r = ref(right);
        const d = l && r ? derivationBetween(lessonCode(), l, r) ?? derivationBetween(lessonCode(), r, l) : null;
        if (!d) { alt.setAction(null);return; }
        const info = intentInfo(d.intent);
        const b = tool(`${info.icon} ${info.label}: ${endName(d.from)} → ${endName(d.to)}`, `Open the derivation "${d.title}"`);b.classList.add('cp-alt-derive');
        // The card shows with the approaches: unfold them if they were folded away, or it opens out of sight.
        b.addEventListener('click', () => { alt.setInfoOpen(true);paintAltFold();derivation.open(d);paintNextTool(); });
        alt.setAction(b);
    }
    // The lesson's alternatives group for the code in hand; what is on screen; the part asked about.
    // Its talk is its own context: kept apart from Type along's turns, and gone when it closes.
    let altTurns: string[] = [];
    // Where it was opened from, to go back to on close: focus mode or not, the panel folded or open.
    let altFrom = {focused: false, open: true};
    let altOpening = false;   // Alternatives clicked, and waiting for pseudocode still to be written
    let alternating = false, altShown: {left: AltSource; right: AltSource} | null = null, altAbout: CompareMatch | null = null;
    /** Of code, the lesson's group; of its pseudocode, the same group with each member's pseudocode. */
    const altGroup = (): AltGroup | null => altOverride ?? (current ? isPseudocode(current.file.language) ? pseudocodeGroup(codePanelFiles(), current) : blockAlternatives((state.lessonSpec as LessonFormat | null)?.codeFiles ?? [], {file: current.file.id, from: current.from, to: current.to}) : null);
    // Code it, stopped partway (a question asked meanwhile, or Take back): which derivation, on which block, and how
    // many of its steps were done. Resuming asks the expert again, from the code as it is NOW (the learner may have
    // changed it) through the steps that are left.
    interface CodeItAt { id: string; key: string; done: number }
    let codeItAt: CodeItAt | null = null, resumeAfter: CodeItAt | null = null, turnsOpen = 0;
    /**
     * Allow alternatives: the learner may write any solution of the lesson's group, and need not say which. The review
     * and Compare are given every member (its code, or on pseudocode its pseudocode) and judge by the one theirs fits;
     * nothing about the choice is kept between them. Off while a derivation is being worked through: that has one target.
     */
    const pseudoMembers = () => current && isPseudocode(current.file.language) ? wholePseudocodeAlternatives(codePanelFiles(), current) : null;
    /** The group as it is judged by; a member's code is empty while its pseudocode is not written. */
    const alternativesHere = (): AltGroup | null => !current || deriving?.key === key ? null
        : isPseudocode(current.file.language) ? pseudocodeGroup(codePanelFiles(), current, true)
        : codeAlternatives(lessonCode()?.codeFiles ?? [], {file: current.file.id, from: current.from, to: current.to});
    const allowing = () => prefs.allowAlternatives === true && !!alternativesHere();
    /** The other solution theirs is recognised as; null for this block's own, and while none is. */
    const recognised = (): AltSource | null => prefs.allowAlternatives === true && attempt.solution && attempt.solution !== 'expected'
        ? alternativesHere()?.others.find(o => o.id === attempt.solution && o.code) ?? null : null;
    /** Theirs is recognised, but there is no pseudocode of it to score against: being written, or it failed. */
    const unready = (): boolean => prefs.allowAlternatives === true && !!alternativesHere()?.others.some(o => o.id === attempt.solution && !o.code);
    /** What is remembered of another solution's lines, numbered as its text is now. */
    function marksOn(s: AltSource): LineMarks {
        const m = attempt.solutionMarks?.[s.id];
        if (!m) return {peeked: []};
        if (m.of !== s.code) { setMarks(s, carryMarks(m, input.value, {text: m.of, first: 1}, {text: s.code, first: 1}));persist(); }
        return attempt.solutionMarks![s.id]!;
    }
    function setMarks(s: AltSource, marks: LineMarks) { attempt.solutionMarks = {...attempt.solutionMarks, [s.id]: {...marks, of: s.code}}; }
    /** The solution help works towards: the one recognised as theirs, else this block's own; its first line, and the score against it. */
    const aim = () => { const s = recognised();return s && shownScore ? {code: s.code, first: 1, score: shownScore} : {code: block, first: current!.from, score: score!}; };
    /** The coach or Compare said which solution theirs is: it is scored against that one from here on, and named in the
     *  title bar. An answer that says none ("could still be several") leaves what was recognised before. Returns what
     *  the coach says of it: that their approach changed, or which one it is when not this block's; else nothing. */
    function recognise(id: string | undefined): string {
        const group = alternativesHere(), was = attempt.solution;
        if (!id || id === was || !group || !input.value.trim()) return '';
        attempt.solution = id;persist();render(false);
        const label = (of: string) => of === 'expected' ? group.here.label : group.others.find(o => o.id === of)?.label ?? '';
        const now = label(id), before = was ? label(was) : '';
        return before && now ? ownLine('approachChanged', {before, now}) : now && id !== 'expected' ? ownLine('approachTaken', {now}) : '';
    }
    /** The name of the file a solution is in: its pseudocode's, when pseudocode is typed. */
    function solutionFile(s: AltSource): string {
        const file = lessonCode()?.codeFiles?.find(f => f.id === refFromAltId(s.id)?.file);
        const shown = file && isPseudocode(current?.file.language) ? pseudoPair(file, codePanelFiles()) ?? file : file;
        return shown?.path.split('/').pop() ?? '';
    }
    /** The diagram on screen is this block's own solution: finishing another one doesn't reveal it. */
    const onThisSolution = (r: Review) => !r.reference || r.reference === 'expected';
    /** The missing pseudocode asked for, by block: once, until the option is switched on again. */
    const preparing = new Map<string, Promise<void>>();let preparingNow = 0;
    async function preparePseudocode() {
        const at = key;
        await pseudocodeRestored();   // what an earlier visit wrote is there first
        if (key !== at) return;
        const missing = (pseudoMembers() ?? (alternating || altOpening ? pseudoGroupHere() : null))?.others.filter(o => o.pseudocode === null) ?? [];
        if (missing.length && !preparing.has(at)) {
            preparingNow++;
            preparing.set(at, ensurePseudocode([...new Set(missing.map(o => o.file))]).finally(() => { preparingNow--;paintAltTool(); }));
            paintAltTool();
        }
        await preparing.get(at);
    }
    const pseudoGroupHere = () => current && isPseudocode(current.file.language) ? pseudocodeAlternatives(codePanelFiles(), current) : null;
    /** Another accepted solution as the experts take it; `form` "program" while its pseudocode isn't written (or couldn't be). */
    interface Accepted { id: string; label: string; approach: string; code: string; form?: 'program' }
    /**
     * The others, for an expert. None is left out for want of its pseudocode: its program goes in its place, so a right
     * answer is never called wrong because a generation failed. Missing pseudocode is waited for ("wait"), asked for in
     * the background ("start"), or left ("as-is").
     */
    async function acceptedAlternatives(missing: 'wait' | 'start' | 'as-is' = 'wait'): Promise<Accepted[]> {
        const at = key;
        await pseudocodeRestored();
        if (missing === 'wait') await preparePseudocode();
        else if (missing === 'start') void preparePseudocode();
        if (key !== at) return [];
        return (alternativesHere()?.others ?? []).flatMap((o): Accepted[] => {
            const code = o.code || o.program || '';
            return !code || code.length > 12_000 ? [] : [{id: o.id, label: o.label, approach: (o.approach ?? '').slice(0, 600), code, ...(o.code ? {} : {form: 'program' as const})}];
        });
    }
    /** For an expert that helps (Help me, pairing, the quiz): the other solutions, and which one is theirs. Nothing when
     *  alternatives aren't allowed: it is then asked as it always was. */
    async function solutionsForHelp(missing: 'start' | 'as-is' = 'start'): Promise<{alternatives: Accepted[]; solution: string} | Record<string, never>> {
        if (!allowing()) return {};
        // Theirs is known, only not written down yet: worth the wait, for help in its own words.
        const alternatives = await acceptedAlternatives(missing === 'start' && unready() ? 'wait' : missing);
        return alternatives.length ? {alternatives, solution: attempt.solution ?? ''} : {};
    }
    function paintAllowAlt() {
        const group = alternativesHere(), on = prefs.allowAlternatives === true, missing = group?.others.filter(o => !o.code).length ?? 0;
        paintAltStatus();
        allowAlt.hidden = !group;
        allowAlt.setAttribute('aria-pressed', String(on));
        allowAlt.textContent = on && preparingNow ? 'Preparing alternatives…' : 'Allow alternatives';
        allowAlt.title = !on ? 'Off: yours is judged against this solution. Click to accept any other solution the lesson has for this problem, without choosing one first'
            : preparingNow ? 'Writing the pseudocode the other solutions are missing. Yours is checked against their code meanwhile'
            : `On: any of the lesson's ${(group?.others.length ?? 0) + 1} solutions to this problem is accepted${missing ? ` (${missing} without pseudocode yet, so checked by ${missing === 1 ? 'its' : 'their'} code)` : ''}. Click to accept only this one`;
    }
    /** Under the tools: pseudocode being written for the other solutions, or that it failed, why, and Try again. */
    const altStatus = el('div', 'cp-pseudo-status');altStatus.setAttribute('role', 'status');altStatus.hidden = true;
    bodyEl.prepend(altStatus);
    function paintAltStatus() {
        const group = (prefs.allowAlternatives === true ? pseudoMembers() : null) ?? (alternating || altOpening ? pseudoGroupHere() : null);
        const missing = (group?.others ?? []).filter(o => o.pseudocode === null).map(o => ({...o, ...pseudocodeState(o.file)}));
        const busy = missing.filter(o => o.busy), failed = missing.filter(o => !o.busy && o.error);
        const shown = busy.length ? busy : failed, n = `${shown.length} other solution${shown.length === 1 ? '' : 's'}`;
        altStatus.hidden = !shown.length;altStatus.classList.toggle('failed', !busy.length);
        const says = !shown.length ? '' : busy.length ? `Writing pseudocode for ${n}. This can take a minute; you can keep going, and yours is checked against ${shown.length === 1 ? 'its' : 'their'} code meanwhile.`
            : `Pseudocode for ${n} couldn't be written (${(failed[0]!.error ?? '').replace(/^Couldn't generate it: /, '').replace(/\.$/, '')}). ${shown.length === 1 ? 'It is' : 'They are'} still accepted, checked by ${shown.length === 1 ? 'its' : 'their'} code.`;
        if (altStatus.dataset.says === says) return;   // said once, not on every repaint
        altStatus.dataset.says = says;altStatus.replaceChildren();
        if (!says) return;
        const text = el('span', '');text.textContent = says;
        if (busy.length) { const dots = el('div', 'chat-loading');dots.innerHTML = '<span></span><span></span><span></span>';altStatus.append(dots, text);return; }
        const again = tool('Try again', 'Ask for the missing pseudocode again');
        again.addEventListener('click', () => { preparing.delete(key);void preparePseudocode(); });
        altStatus.append(text, again);
    }
    // Pseudocode written, failed, regenerated, or back from an earlier visit: what theirs is scored against may be there now.
    window.addEventListener(PSEUDOCODE_EVENT, () => { paintAltTool();if (current && score) render(false); });
    // A pseudocode written again takes the old one's place: what was typed against it goes on against the new one.
    onPseudocodeSwap(async (code, was, now) => {
        const lesson = lessonId();
        while (assisting) await sleep(300);   // not under the assistant's hands
        if (lessonId() !== lesson) return;
        clearTimeout(saveTimer);pendingSave?.();
        for (const part of pseudocodeParts(code, was, now)) {
            const from = blockOf(was, part.was), to = blockOf(now, part.now), at = [lesson, was.path, from.key].join('\u0000');
            const found = cache.get(at) ?? await store.get(lesson, was.path, from.key);
            if (!found || from.key === to.key || !(found.text.trim() || found.peeked.length)) continue;
            const paired = Array.isArray(found.paired) ? Object.fromEntries((found.paired as number[]).map(l => [l, 0.5])) : found.paired;
            const marks = carryMarks({...found, ...(paired ? {paired} : {})}, found.text, {text: from.text, first: part.was.from}, {text: to.text, first: part.now.from});
            const {assisted: _a, paired: _p, rewarded: _r, ...rest} = structuredClone(found);
            const moved: Attempt = {...rest, ...marks};
            cache.set([lesson, now.path, to.key].join('\u0000'), moved);
            await store.put(lesson, now.path, to.key, moved);
        }
    });
    allowAlt.addEventListener('click', () => {
        prefs.allowAlternatives = !prefs.allowAlternatives;savePrefs();preparing.delete(key);
        // What was said before was judged the other way: the next review looks at the whole afresh.
        attempt.reviewed = undefined;attempt.issues = undefined;delete attempt.solution;notes = new Map();lastReviewed = '';reviewSeq++;persist();render(false);
        paintAllowAlt();
        if (allowing()) void preparePseudocode();
        if (input.value.trim()) void review(false);
    });
    /** Offered only on code the lesson gives alternatives for (or its pseudocode), with how many. */
    function paintAltTool() {
        const group = alternating ? null : altGroup();
        altTool.hidden = !alternating && !group;
        altTool.textContent = alternating ? '✕ Close alternatives' : altOpening ? 'Preparing alternatives…' : `⇋ Alternatives · ${group?.others.length ?? 0}`;altTool.setAttribute('aria-pressed', String(alternating));
        altTool.title = alternating ? 'Back to your code (Esc)'
            : `${group?.title ?? ''}: compare ${group?.here.name ?? ''} (${group?.here.label ?? ''}) side by side with\n${group?.others.map(o => `• ${o.name} (${o.label})`).join('\n') ?? ''}`;
        paintAllowAlt();
        // Shown with Alternatives and on every change of the code in hand, so Derivations follows the same block.
        paintNextTool();
    }
    paintAltTool();
    function closeAlternatives(goOn = true) {
        if (!alternating) return;
        alternating = false;altShown = null;altShownResult = null;altAbout = null;altTurns = [];altOverride = null;codeHead.before(derivation.root);altFold.hidden = true;head.classList.remove('cp-alt-foldable');altQuestion.stop();root.classList.remove('cp-alt-comparing');title.textContent = 'Type along';codeTitle.textContent = 'Your code';reviewTab.textContent = 'Coach review';alt.clear();paintAltTool();paintVisual();
        if (goOn && pairAfterCompare) { pairing = true;modesChanged();pairWait(); }
        pairAfterCompare = false;
        if (assisting) stopAssist();
        else {
            const asked = report.querySelector('.cp-help')?.closest<HTMLElement>('.chat-msg');
            if (asked) offerHelp(asked);
        }
        // Back where it was opened from: out of focus mode, and folded again, if that is how it was.
        if (!altFrom.focused && focused) setFocus(false);
        if (!altFrom.open && root.classList.contains('open')) flipOpen();
        if (!root.hidden) input.focus();
    }
    altTool.addEventListener('click', () => { if (alternating) closeAlternatives();else void openAlternatives(); });
    // Question: point at code (a line, more lines, or a box round any part) and ask about it beside it.
    const questionTool = tool('? Question', 'Ask about a piece of code: click a line (shift-click for more lines) or drag a box round any part, then type beside it: a question, an issue you see, or a change to make (Esc to cancel)');
    // Question, then Help me (Take back in its place on the assistant's turn), then the comparisons.
    tools.insertBefore(questionTool, takeBack);questionTool.classList.add('cp-alt-keep');
    const paintQuestion = (on: boolean) => questionTool.setAttribute('aria-pressed', String(on));
    paintQuestion(false);
    const QUESTION_HINT = 'Ask, point out an issue, or ask for a change…';
    const editorQuestion = createQuestionLayer({host: editor, view: editor, slack: 80, charWidth: () => { measure();return charWidth; },
        rows: () => { const text = input.value.split('\n');return text.map((t, k) => ({side: 'yours', line: k + 1, el: paint.children[k] as HTMLElement, hit: paint.children[k] as HTMLElement, text: t})).filter(r => r.el); },
        marksWithin: box => canvas.within(box), placeholder: QUESTION_HINT, maxLength: 380, cancelled: () => { paintQuestion(false);resumeCodeIt(); },
        send: async (pick, words) => { paintQuestion(false);await assist('ask', questionRequest(pick, words, 600, () => 'my code')); }});
    const compareQuestion = createQuestionLayer({host: compareView.grid, view: compareHost, charWidth: () => { measure();return charWidth; },
        rows: () => compareView.rows(), marksWithin: box => compareView.within(box), placeholder: QUESTION_HINT, maxLength: 380, cancelled: () => paintQuestion(false),
        send: async (pick, words) => { paintQuestion(false);askAbout = null;await askCompare(questionRequest(pick, words, 600, side => side === 'original' ? 'the original' : 'my code')); }});
    const altQuestion = createQuestionLayer({host: alt.view.grid, view: alt.scroll, charWidth: () => { measure();return charWidth; },
        rows: () => alt.view.rows(), marksWithin: box => alt.view.within(box), placeholder: QUESTION_HINT, maxLength: 380, cancelled: () => paintQuestion(false),
        send: async (pick, words) => { paintQuestion(false);altAbout = null;await askAlternatives(questionRequest(pick, words, 600, alt.sideName)); }});
    const questionLayer = () => comparing ? compareQuestion : alternating ? altQuestion : editorQuestion;
    function stopQuestion() { editorQuestion.stop();compareQuestion.stop();altQuestion.stop();paintQuestion(false); }
    clearQuestion = stopQuestion;
    questionAnswered = () => { editorQuestion.answered();compareQuestion.answered();altQuestion.answered(); };
    questionTool.addEventListener('click', () => {
        if (questionTool.getAttribute('aria-pressed') === 'true') { stopQuestion();resumeCodeIt();return; }
        if (!current) return;
        if (assisting) {
            // In the middle of Code it: it pauses on the step it is on, the question is asked, and it carries on.
            if (!codeItAt || replaying || codeItAt.key !== key) return;
            resumeAfter = codeItAt;stopAssist();
            void (async () => {
                for (let waited = 0; turnsOpen && waited < 15000; waited += 50) await sleep(50);   // the turn hands back first
                if (assisting || !resumeAfter) return;
                stopQuestion();paintQuestion(true);questionLayer().start();
            })();
            return;
        }
        stopQuestion();paintQuestion(true);
        // Code already selected in the editor is what the question is about.
        const a = input.selectionStart, b = input.selectionEnd;
        if (!comparing && b > a && input.value.slice(a, b).trim()) {
            const first = input.value.slice(0, a).split('\n').length, last = input.value.slice(0, b).replace(/\n$/, '').split('\n').length;
            editorQuestion.pickLines('yours', first, last);
        } else questionLayer().start();
    });
    // The talk on this block so far, for words that refer back to it (code_assist's recent_turns).
    let turns: string[] = [], turnWords: string[] = [];
    const recentTurns = () => turns.slice(-4).join('\n').slice(-2800);
    let selectedTo = 0, selection: [number, number] | null = null, kept: [number, number] | null = null, caretAt = 0;
    let assisting = 0, assistSeq = 0, charWidth = 0;
    function resumeCodeIt() {
        const at = resumeAfter ?? codeItAt;resumeAfter = null;
        const d = at && at.key === key ? findDerivation(lessonCode(), at.id) : null;
        if (!at || !d || assisting) return;
        const files = lessonCode()?.codeFiles ?? [], to = resolveImplementation(files, d.to), [fromName, toName] = derivationEndNames(files, d);
        if (!to) return;
        // The steps the code has reached count as done, whichever is further: where it stopped, or where the code is now.
        const done = Math.max(at.done, derivationProgress(d, to.code, input.value));
        const states = d.steps.flatMap((x, k) => { const code = x.code ?? (k === d.steps.length - 1 ? to.code : null);return code && k + 1 > done ? [{step: k + 1, code}] : []; });
        if (!states.length) { message('assistant', Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: ownLine('derivationDone', {target: toName})}));codeItAt = null;return; }
        codeItAt = {id: d.id, key, done};
        void assist('all', `Carry on the derivation from the code as it is now: it is partway from ${fromName} to ${toName}. Derivation steps 1 to ${done} are done; do not repeat or explain them again. The learner may have changed the code: work from what is there.`.slice(0, 590), {
            derivation: derivationBrief(d, fromName, toName), states, display: `Resume: ${d.title}, from the code as it is.`,
        });
    }
    // The question waiting for the learner's answer, and the ones asked on this block (so none is asked twice).
    let quiz: {question: string; kind: 'type' | 'answer'; answerKey: string; setup: string; card: HTMLElement} | null = null;
    let askedQuestions: string[] = [];
    // Pair with me: the learner types, the assistant starts each line, checks it when finished (Enter), hints when they
    // are wrong or stuck, finishes a line on request, and offers help after a long pause. Asking a question keeps it;
    // any other choice (or its badge's ×, Take back, Reset) ends it.
    let pairing = false, pairNudged = -1, pairIdle = 0, resumeAt = -1, userCaretAt = 0;
    // You be the candidate: the assistant writes the code turn by turn as a candidate would, the learner interviewing.
    let candidate = false;
    // Think it through: the assistant works the problem out from scratch in the editor (notes, examples, ideas tried
    // and dropped, a plan, then the code), stage by stage, the learner reasoning along. It runs as the interview does.
    let thinking = false;
    // Find the bug: the learner planted a bug; the assistant hunts for it as a person debugs (a look, tests traced by
    // hand until one fails, the trace that pins it down, the fix), stage by stage. It runs as thinking it through does.
    let debugging = false;
    /** A question being set up (Ask me a question, before it is posed): its badge shows from the start. */
    let quizAsking = false;
    /** The mode in which the assistant has the editor turn after turn, if any. */
    const acting = (): 'candidate' | 'think' | 'debug' | 'hunt' | null => candidate ? 'candidate' : thinking ? 'think' : debugging ? 'debug' : hunt ? 'hunt' : null;

    // ── The modes on, in the status bar: each its own badge, seen from any panel ──
    // Each mode keeps its own flag (above); wherever one changes, modesChanged() is called, and the badges are painted
    // once the change in hand is done (several flags change together).
    type ModeKind = 'candidate' | 'think' | 'debug' | 'hunt' | 'quiz' | 'pair';
    const MODE_BADGES: {kind: ModeKind; on: () => boolean; icon: string; label: () => string; title: string}[] = [
        {kind: 'candidate', on: () => candidate, icon: '🎤', label: () => 'Interview', title: 'You be the candidate: you interview the assistant as it solves it. End interview, or any other choice, ends it'},
        {kind: 'think', on: () => thinking, icon: '🧠', label: () => 'Think it through', title: 'The assistant works the problem out from scratch, stage by stage. Any other choice ends it'},
        {kind: 'debug', on: () => debugging, icon: '🐞', label: () => 'Debugging', title: 'The assistant hunts for the bug you planted, as a person debugs. Any other choice ends it'},
        {kind: 'hunt', on: () => !!hunt, icon: '🔍', label: () => hunt?.found ? 'Bug found' : 'Bug hunt', title: 'Your turn: find the bug the assistant slipped into the code. Any other choice ends it'},
        {kind: 'quiz', on: () => !!series, icon: '❓', label: () => `Quiz · Q${(series?.turns.length ?? 0) + 1}`, title: 'Quiz me: question after question. Any other choice ends it'},
        {kind: 'quiz', on: () => !series && (!!quiz || quizAsking), icon: '❔', label: () => 'Question', title: 'A question for you: being set up, or waiting for your answer'},
        {kind: 'pair', on: () => pairing, icon: '🤝', label: () => 'Pairing', title: 'Pair with me: you type, the assistant helps as the Hints level says. × or another choice ends it'},
    ];
    function paintModes() {
        setModes('practice', MODE_BADGES.filter(m => m.on()).map(m => ({icon: m.icon, label: m.label(), title: `${m.title}. × ends it now`, end: () => endMode(m.kind)})));
    }
    /** Leave a mode from its badge's ×, as its own End button does: the assistant gives the keyboard back if it has it,
     *  the mode ends, and Help me comes back. */
    function endMode(kind: ModeKind) {
        if (assisting) stopAssist();
        // What it says on ending a mode: its own words for the moment (the fixed line if none come).
        const say = (situation: string, fallback: string) => void aiLine(`${situation} Close it in your own words.`, fallback).then(text => {
            if (assisting) return;
            offerHelp(message('assistant', voiced(Object.assign(el('div', ''), {textContent: text})), text));
            if (routineAloud()) window.algebenchSpeakText?.(text, undefined, 'coach');
        });
        if (kind === 'candidate') { candidate = false;say('The learner ended the interview where you were the interviewer; the code so far is theirs to carry on with.', 'OK, the interview is over. The code so far is yours to carry on with.'); }
        else if (kind === 'think') { thinking = false;say('The learner stopped you thinking it through aloud; the notes and code so far are theirs to carry on with.', 'OK, I\'ll stop there. The notes and the code so far are yours to carry on with.'); }
        else if (kind === 'debug') { debugging = false;say('The learner stopped you debugging; your notes and the code are theirs to carry on with.', 'OK, I\'ll stop there. My notes and the code are yours to carry on with.'); }
        else if (kind === 'hunt') { endHunt();say('The learner ended the bug hunt; their own code is back as they left it.', 'OK, the hunt is over. Your code is back as you left it.'); }
        else if (kind === 'quiz') {
            const at = quiz?.card;
            at?.querySelector('.cp-quiz-controls')?.remove();quiz = null;series = null;
            if (at) offerHelp(at);else say('The learner ended the quiz.', 'OK, the quiz is over.');
        } else { pairing = false;clearTimeout(pairIdle);say('The learner ended pair programming with you; you are still here if they need you.', 'OK, no more pairing. Here if you need me.'); }
        modesChanged();
    }
    /** A mode's flag changed: the badges are painted after the code changing it is done (a function, so it can be
     *  called from anywhere above, before this point is reached in setup). */
    function modesChanged() {
        if (modesChanged.queued) return;
        modesChanged.queued = true;
        queueMicrotask(() => { modesChanged.queued = false;paintModes(); });
    }
    modesChanged.queued = false;
    // The first paint waits for the setup to finish: some flags are declared further down.
    modesChanged();
    // The lines exact when pairing began, and how many characters the assistant typed of each line it started (by
    // the line's place in the editor): a started line the learner then finishes is written together.
    let pairBase = new Set<number>();
    /** The same, of the other solution theirs is recognised as. */
    let pairBaseOther = new Set<number>();
    const exactOther = () => new Set(recognised() ? shownScore?.lines.filter(l => l.similarity === 1).map(l => l.line) : []);
    const pairStarted = new Map<number, number>();
    /** The paired lines' shares, as the scoring takes them (an attempt from before shares had a list: half each). */
    function pairedShares(): Map<number, number> {
        const p = attempt.paired as Record<number, number> | number[] | undefined;
        if (Array.isArray(p)) return new Map(p.map(line => [line, 0.5]));
        return new Map(Object.entries(p ?? {}).map(([line, share]) => [Number(line), share]));
    }
    /** While pairing, a line the assistant started and the learner made exact scores the share of it they typed. */
    function markPaired() {
        if (!pairing || !score) return;
        const lines = input.value.split('\n');
        const theirs = recognised(), other = theirs && shownScore ? shownScore : null, pairedNow: Record<number, number> = {};
        let added = false;
        for (const l of other?.lines ?? []) {
            const ai = l.typed == null ? 0 : pairStarted.get(l.typed) ?? 0, total = l.typed == null ? 0 : (lines[l.typed] ?? '').trim().length;
            if (l.similarity === 1 && ai && total && !pairBaseOther.has(l.line) && !l.assisted && !l.paired) pairedNow[l.line] = Math.max(0, 1 - ai / total);
        }
        if (theirs && Object.keys(pairedNow).length) { const m = marksOn(theirs);setMarks(theirs, {...m, paired: {...m.paired, ...pairedNow}});added = true; }
        for (const l of other ? [] : score.lines) {
            if (l.similarity !== 1 || l.typed == null || pairBase.has(l.line) || l.assisted || l.paired) continue;
            const ai = pairStarted.get(l.typed) ?? 0, total = (lines[l.typed] ?? '').trim().length;
            if (!ai || !total) continue;   // typed all by the learner: theirs in full
            if (Array.isArray(attempt.paired)) attempt.paired = Object.fromEntries(pairedShares());
            attempt.paired = {...(attempt.paired ?? {}), [l.line]: Math.max(0, 1 - ai / total)};
            added = true;
        }
        if (added) { persist();render(false); }
    }
    const hintLevel = (): HintLevel => HINT_LEVELS.some(h => h.level === prefs.hintLevel) ? prefs.hintLevel! : 'direct';
    /** The hint level's picker: on the row with Pair with me, and while pairing, where a change counts from the next turn. */
    function hintPicker(): HTMLElement {
        const box = el('label', 'cp-help-level');box.textContent = 'Hints';
        const pick = document.createElement('select');pick.className = 'cp-help-level-pick';
        pick.append(...HINT_LEVELS.map(h => Object.assign(document.createElement('option'), {value: h.level, textContent: h.label, title: h.title})));
        const paint = () => { pick.value = hintLevel();box.title = HINT_LEVELS.find(h => h.level === hintLevel())!.title; };
        paint();
        pick.addEventListener('change', () => { prefs.hintLevel = pick.value as HintLevel;savePrefs();paint(); });
        box.append(pick);
        return box;
    }
    /** What the last pairing turn said has to be fixed first, until the learner edits: Finish does that fix before the line. */
    let fixProposed = '';
    /** What the assistant last said while pairing: what the answer box's words may be replying to. */
    let pairSaid = '';
    const PAIR_IDLE_MS = 60000;
    // Typing in the answer box counts as much as typing in the editor.
    report.addEventListener('input', () => { pairWait();huntWait(); });
    const caretLine = () => input.value.slice(0, input.selectionStart).split('\n').length - 1;
    const HUNT_IDLE_MS = 45000;
    function huntWait() {
        clearTimeout(huntIdle);
        if (hunt && !hunt.found) huntIdle = window.setTimeout(huntNudge, HUNT_IDLE_MS);
    }
    /** A long pause in a bug hunt: an offer of help, twice at most, once nothing is being said. */
    function huntNudge() {
        if (!hunt || hunt.found || assisting || quiz) return;
        if (window.algebenchTTSActive?.() || chatTalking() || held) { huntIdle = window.setTimeout(huntNudge, 1000);return; }
        const active = document.activeElement;
        const answering = (!!active && report.contains(active) && active.matches('input, textarea'))
            || [...report.querySelectorAll<HTMLInputElement>('.cp-help-input')].some(box => box.value.trim());
        if (answering) { huntWait();return; }
        if (hunt.nudged >= 2) return;
        const second = hunt.nudged++ > 0, h = hunt;
        void aiLine(second
            ? 'the learner is still hunting the bug you planted, after a long pause. Offer a hint that narrows down where to look, without giving it.'
            : 'the learner has been hunting the bug you planted for a while in silence. Ask what they have checked so far, or offer a hint, never giving the bug away.',
        second ? 'huntHint' : 'huntStuck', {scope: 'hunt', secret: h.secret.slice(0, 600), hints: h.hints}).then(text => {
            if (hunt !== h || h.found || assisting) return;
            offerHelp(message('assistant', voiced(Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: text})), text));
            if (speakOn()) window.algebenchSpeakText?.(text, undefined, 'coach');
            huntWait();
        });
    }
    /** Bug hunt, its start: the assistant picks a bug unseen, the editor goes dark for a moment, and the code comes back with it in. */
    async function startHunt() {
        if (!current || assisting || soloOn()) return;
        endHunt();
        candidate = thinking = debugging = pairing = false;series = null;quiz?.card.querySelector('.cp-quiz-controls')?.remove();quiz = null;modesChanged();
        clearTimeout(pairIdle);clearTimeout(idle);reviewSeq++;
        report.querySelectorAll('.cp-help').forEach(h => h.remove());
        // The learner's own code when it is whole and right; otherwise the lesson's.
        const target = aim(), base = target.score?.typedAll ? input.value.replace(/\s+$/, '') : target.code;
        message('user', Object.assign(el('div', ''), {textContent: ownLine('huntAsk')}));
        const waiting = message('assistant', el('div', 'chat-loading'));
        waiting.querySelector('.chat-loading')!.innerHTML = '<span></span><span></span><span></span>';
        const run = ++assistSeq, blockKey = key;assisting = run;
        root.classList.add('cp-assisting');input.readOnly = true;takeBack.hidden = false;
        let failed = '';
        try {
            const solutions = await solutionsForHelp('as-is');
            if (assisting !== run || key !== blockKey) return;
            const out = await invokeExpert('code_assist', {language: current.file.language ?? '', expected: block, first_line: current.from, ...solutions, typed: base, scope: 'plant', request: huntPast.length ? `A different bug from these, which they have had: ${huntPast.slice(-4).join(' | ')}`.slice(0, 590) : ''}) as {planted?: string; secret?: string; reason?: string};
            if (assisting !== run || key !== blockKey) return;
            if (!out.planted) { failed = out.reason ?? 'No bug came back.';return; }
            // Lights out while the code changes, so the eye can't catch which line moved.
            editor.classList.add('cp-hunt-dark');
            await sleep(600);
            if (assisting !== run || key !== blockKey) return;
            hunt = {saved: attempt, before: input.value, secret: out.secret ?? '', found: false, hints: 0, seen: out.planted, nudged: 0};modesChanged();
            root.classList.add('cp-hunting');huntPast.push((out.secret ?? '').slice(0, 120));
            attempt = JSON.parse(JSON.stringify(attempt)) as Attempt;
            input.value = out.planted;attempt.text = input.value;cheer.hidden = true;
            render(false);highlight();canvas.clear();
            await sleep(500);
        } catch (e) {
            failed = (e as Error).message;
        } finally {
            waiting.remove();editor.classList.remove('cp-hunt-dark');
            if (assisting === run) assisting = 0;
            root.classList.remove('cp-assisting');input.readOnly = false;takeBack.hidden = true;
            if (key === blockKey) {
                const text = hunt ? ownLine('huntStart')
                    : failed || 'OK, no bug hunt.';
                offerHelp(message('assistant', voiced(Object.assign(el('div', hunt ? 'cp-assist cp-assist-close' : 'cp-report-reason'), {textContent: text})), hunt ? text : ''));
                if (hunt) { if (speakOn()) window.algebenchSpeakText?.(text, undefined, 'coach');if (!focusAnswer()) input.focus();huntWait(); }
            }
        }
    }
    /** The hunt is over: the learner's own code and attempt come back as they were. */
    function endHunt() {
        if (!hunt) return;
        clearTimeout(huntIdle);
        const h = hunt;hunt = null;modesChanged();
        attempt = h.saved;input.value = h.before;root.classList.remove('cp-hunting');
        editor.classList.remove('cp-hunt-won');
        render(false);highlight();canvas.clear();
    }
    /** The bug is found: a cheer and a green glow on the code (none when it was shown, not found). The talk goes on. */
    function huntWon(shown: boolean) {
        if (!hunt) return;
        hunt.found = true;modesChanged();clearTimeout(huntIdle);root.classList.remove('cp-hunting');
        // The row under the last message was drawn for a hunt still on: now it is a talk about the bug.
        if (report.lastElementChild && !quiz) offerHelp(report.lastElementChild as HTMLElement);
        if (shown) return;
        cheer.textContent = `🎯 ${ownLine('huntWon')}`;cheer.classList.add('big');cheer.hidden = false;
        cheer.classList.remove('pop', 'fading');void cheer.offsetWidth;cheer.classList.add('pop');
        clearTimeout(cheerTimer);
        cheerTimer = window.setTimeout(() => { cheer.classList.add('fading');cheerTimer = window.setTimeout(() => { cheer.hidden = true; }, 600); }, 6000);
        editor.classList.remove('cp-hunt-won');void editor.offsetWidth;editor.classList.add('cp-hunt-won');
        report.lastElementChild?.classList.add('cp-msg-perfect');
    }
    /** Enter in a bug hunt: comments the learner wrote since the last turn are their words; a change to the code is looked at. */
    function huntSaid() {
        if (!hunt || assisting) return;
        const said = newComments(hunt.seen, input.value);
        const code = (text: string) => text.split('\n').map(l => l.replace(/\s*(#|\/\/).*$/, '').trimEnd()).filter(l => l.trim()).join('\n');
        if (said.length) void assist('hunt', said.join('\n').slice(0, 580));
        else if (code(hunt.seen) !== code(input.value)) void assist('hunt', 'I changed the code: have a look.');
    }
    /**
     * A word the assistant says on its own (an offer of help after a pause): written by the model for this moment, in
     * the learner's language and the presenter's manner, from `situation` (what is going on and what it is for, no
     * set phrase). The fixed line `fallback` is said when no answer comes.
     */
    async function aiLine(situation: string, fallback: SaidKey | string, extra: Record<string, unknown> = {}): Promise<string> {
        const fixed = () => (saidKeys as string[]).includes(fallback) ? ownLine(fallback as SaidKey) : fallback;
        if (!current) return fixed();
        try {
            const own = {language: current.file.language ?? '', expected: block, first_line: current.from, typed: input.value}, solutions = await solutionsForHelp('as-is');
            const out = await Promise.race([
                invokeExpert('code_assist', {...own, ...solutions,
                    scope: 'ask', cursor: caretLine() + 1, hint_level: pairing ? hintLevel() : 'direct', recent_turns: recentTurns(),
                    ...liveContext(), ...(presenterStyleNow() ? {presenter_style: presenterStyleNow()} : {}),
                    request: `[Never typed or shown as asked: ${situation} Say it in one short sentence of your own that suits this moment, `
                        + 'with no set phrase. Type nothing, select nothing, give no hint yet.]', ...extra}),
                sleep(12000).then(() => null),
            ]) as {result?: {plan?: string; steps?: {say?: string}[]; closing?: string}; reason?: string} | null;
            const r = out?.result;
            const said = out?.reason ?? [r?.plan, ...(r?.steps ?? []).map(st => st.say), r?.closing].filter(Boolean).join(' ');
            return said?.trim() || fixed();
        } catch { return fixed(); }
    }
    function pairWait() {
        clearTimeout(pairIdle);
        if (pairing) pairIdle = window.setTimeout(pairNudge, PAIR_IDLE_MS);
    }
    /** A long pause on a line: the assistant offers help with it, once a line, once nothing is being said (the coach's word or the chat's). */
    function pairNudge() {
        if (!pairing || assisting || quiz || codeStepsOpen()) return;
        if (window.algebenchTTSActive?.() || chatTalking() || held) { pairIdle = window.setTimeout(pairNudge, 1000);return; }   // typing meanwhile resets the wait
        // In the answer box, or with words waiting there, they aren't stuck: another round. (The offer would wipe the words.)
        const active = document.activeElement;
        const answering = (!!active && report.contains(active) && active.matches('input, textarea'))
            || [...report.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.cp-help-input, .cp-quiz-input')].some(box => box.value.trim());
        if (answering) { pairWait();return; }
        const line = caretLine();
        if (pairNudged === line) return;
        pairNudged = line;
        void aiLine(`the learner has paused a while on line ${line + 1} while we pair. Offer a hand with it (a hint, or finishing the line), without pressing.`, 'pairNudge').then(text => {
            // Something started meanwhile (they typed on, asked, or pairing ended): the offer is late, so it is dropped.
            if (!pairing || assisting || codeStepsOpen() || caretLine() !== line) return;
            offerHelp(message('assistant', voiced(Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: text})), text));
            if (speakOn()) window.algebenchSpeakText?.(text, undefined, 'coach');
        });
    }
    /**
     * A line finished (Enter): the assistant looks at it, then hints or starts the next. Enter on an empty line is a
     * turn too: the learner has nothing to add there, and hands over after the last line they wrote.
     */
    function pairLineDone(finished: string, sameLine = false) {
        if (!pairing || assisting || codeStepsOpen()) return;
        // After Enter the finished line is the one above the caret; handed over with no new line, it is the caret's own.
        const lines = input.value.split('\n'), j = caretLine() - (sameLine ? 0 : 1), text = lines[j] ?? '';
        if (j < 0) return;
        // Empty or not by the line Enter was pressed on: trimming blank lines after it may have moved the caret up.
        if (finished.trim()) { if (text.trim()) void assist('pair', `I just finished line ${j + 1}: \`${text.trim()}\``);return; }
        let k = Math.min(j, lines.length - 1);
        while (k >= 0 && !lines[k]!.trim()) k--;
        void assist('pair', k >= 0 ? `I pressed Enter on an empty line after line ${k + 1} (\`${lines[k]!.trim()}\`): your turn.`
            : 'I pressed Enter on an empty editor: your turn to start.');
    }
    // Quiz me: a series of questions, each asked once the last is done, until another choice (or End quiz) ends it.
    let series: {topic: string; turns: QuizTurn[]} | null = null;
    /** The current question is done (judged, shown or skipped): in a quiz, the next one comes. */
    function quizTurnDone(outcome: QuizTurn['outcome'], answer = '') {
        const done = quiz;
        if (!series || !done) return;
        series.turns.push({question: done.question, kind: done.kind, outcome, answer: answer.slice(0, 1000)});modesChanged();
        series.turns = series.turns.slice(-20);modesChanged();
    }
    function nextInSeries() {
        if (series) window.setTimeout(() => { if (series && !assisting && !quiz) void assist('quiz', series.topic); }, 900);
    }
    class Stopped extends Error {}
    const sleep = (ms: number) => new Promise<void>(res => window.setTimeout(res, ms));

    function focusNow(): CodeSection | null {
        if (!score) return null;
        // Pseudocode in the learner's own words has no text to place a section by: the whole block is the unit.
        // Nor do this block's sections say anything of code that may be another solution.
        if (isPseudocode(current?.file.language) || allowing()) return null;
        return focusSection(score, input.value.slice(0, input.selectionStart).split('\n').length - 1, sections);
    }
    /** What the learner can ask for: the next step, the rest of the section they are on, or the rest of the block. */
    /** While comparing, Help me is one box: a question about what is on screen. Everything else is back at the editor. */
    function compareAsk(): HTMLElement {
        return askBox(askAbout ? `Ask about ${describePart(askAbout)}:` : 'Ask about this comparison:', 'e.g. "why does the order matter here?"', q => void askCompare(q));
    }
    /** The same box over two alternatives. */
    function alternativesAsk(): HTMLElement {
        return askBox(altAbout ? `Ask about ${describePart(altAbout, alt.kind)}:` : 'Ask about these two:', 'e.g. "when is the left one better?"', q => void askAlternatives(q));
    }
    function askBox(title: string, example: string, send: (question: string) => void): HTMLElement {
        const row = el('div', 'cp-help');
        const label = el('span', 'cp-help-label');label.textContent = title;
        const ask = el('form', 'cp-help-ask');
        const words = el('input', 'cp-help-input cmp-ask-input');words.type = 'text';words.maxLength = 600;
        words.placeholder = example;words.setAttribute('aria-label', 'Your question about the comparison');
        const go = el('button', 'cp-help-send');go.type = 'submit';go.textContent = '➤';go.title = 'Ask (Enter)';
        ask.append(words, go);
        ask.addEventListener('submit', e => { e.preventDefault();if (words.value.trim()) send(words.value.trim()); });
        row.append(label, ask);
        return row;
    }
    /** The AI button on a part: the expert explains what it found there; with Cmd/Ctrl, the learner's own question. */
    function askAboutAltPart(m: CompareMatch, ownWords: boolean) {
        if (assisting) return;
        altAbout = m;
        if (!ownWords) { void askAlternatives('Explain this part: how the two differ here, and why.');return; }
        const msg = report.lastElementChild as HTMLElement | null;
        if (msg) offerHelp(msg);
        report.querySelector<HTMLInputElement>('.cmp-ask-input')?.focus();
    }
    function askAboutPart(m: CompareMatch, ownWords: boolean) {
        if (assisting) return;
        askAbout = m;
        if (!ownWords) { void askCompare(m.yours_from ? 'Explain this difference.' : 'Help me with this part I haven\'t written yet.');return; }
        const msg = report.lastElementChild as HTMLElement | null;
        if (msg) offerHelp(msg);
        report.querySelector<HTMLInputElement>('.cmp-ask-input')?.focus();
    }
    function helpChoices(): HTMLElement {
        if (comparing) return compareAsk();
        if (alternating) return alternativesAsk();
        const row = el('div', 'cp-help');row.dataset.code = input.value.trim() ? 'some' : 'none';
        // Compare is its own turn, not a scope of the assistant's: the same as the toolbar's button.
        const compareChoice = () => {
            const b = el('button', 'cp-help-btn');b.type = 'button';b.textContent = 'Compare with the original';
            b.title = 'I show your code beside the original and go through what matters. What you see of the original counts as seen';
            b.addEventListener('click', () => void compare());
            return b;
        };
        const label = el('span', 'cp-help-label');label.textContent = 'Help me:';
        // In their own words: sent alone (Enter), it is the whole request; with a button, it says how to go about it.
        const ask = el('form', 'cp-help-ask');
        const words = el('input', 'cp-help-input');words.type = 'text';words.maxLength = 600;
        // With a question waiting for words, what is typed here is its answer: the two boxes look alike, and an
        // answer sent as a request for help would end the quiz instead of being judged.
        const answering = quiz?.kind === 'answer';
        words.placeholder = answering ? 'Your answer to the question above (Enter to send)…'
            : candidate ? 'Answer the candidate, or push back (Enter to send)…'
            : thinking ? 'Answer, or offer an idea to try (Enter to send)…'
            : debugging ? 'Answer, or give a hint about where to look (Enter to send)…'
            : hunt ? (hunt.found ? 'Ask anything about the bug (Enter to send)…' : 'Say where you think the bug is, or think aloud (Enter to send)…')
            : pairing ? 'Ask me anything about this line…' : 'say what you need, e.g. "write the loop" or "why {0: 1}?"';
        words.setAttribute('aria-label', answering ? 'Your answer to the question' : 'Describe the help you want');
        const send = el('button', 'cp-help-send');send.type = 'submit';send.textContent = '➤';send.title = 'Ask (Enter)';
        ask.append(words, send);
        ask.addEventListener('submit', e => {
            e.preventDefault();
            if (!words.value.trim()) return;
            // With a question waiting, what they send goes to it: an answer is judged, a question back is answered.
            void assist(quiz ? 'grade' : acting() ?? 'ask', words.value.trim());
        });
        row.append(label, ask);
        if (candidate) {
            // The interview: what is typed above is said to the candidate; or it goes on, or it ends.
            label.textContent = 'Interviewer:';
            const go = el('button', 'cp-help-btn');go.type = 'button';go.textContent = 'Go on';go.title = 'The candidate carries on (what you typed is said to them first)';
            go.addEventListener('click', () => void assist('candidate', words.value.trim()));
            const end = el('button', 'cp-help-btn cp-quiz-end');end.type = 'button';end.textContent = 'End interview';end.title = 'Stop the interview: the keyboard is yours';
            end.addEventListener('click', () => { candidate = false;modesChanged();offerHelp(message('assistant', Object.assign(el('div', ''), {textContent: ownLine('interviewOver')}))); });
            row.append(go, end);
            return row;
        }
        if (thinking) {
            // Thinking it through: what is typed above is an answer or an idea to test; or it goes on, or it stops.
            label.textContent = 'You:';
            const go = el('button', 'cp-help-btn');go.type = 'button';go.textContent = 'Keep thinking';go.title = 'The next stage of the reasoning (what you typed is taken up first)';
            go.addEventListener('click', () => void assist('think', words.value.trim()));
            const end = el('button', 'cp-help-btn cp-quiz-end');end.type = 'button';end.textContent = 'Stop thinking';end.title = 'Stop here: the keyboard is yours';
            end.addEventListener('click', () => { thinking = false;modesChanged();offerHelp(message('assistant', Object.assign(el('div', ''), {textContent: ownLine('thinkStopped')}))); });
            row.append(go, end);
            return row;
        }
        if (hunt) {
            // Bug hunt: what is typed above is the learner's reasoning, a guess or a question. Found, it is a talk about the bug.
            label.textContent = 'You:';
            const b = (text: string, title: string, run: () => void, cls = 'cp-help-btn') => { const x = el('button', cls);x.type = 'button';x.textContent = text;x.title = title;x.addEventListener('click', run);return x; };
            if (!hunt.found) row.append(
                b('Give me a hint', 'A nudge toward the bug, one step at a time', () => void assist('hunt', 'Give me a hint.')),
                b('Show me', 'I give up: point at the bug and explain it', () => void assist('hunt', 'I give up: show me the bug.')));
            row.append(b(hunt.found ? 'Back to my code' : 'End hunt', 'Stop the hunt: your own code comes back as it was', () => {
                endHunt();offerHelp(message('assistant', Object.assign(el('div', ''), {textContent: ownLine('huntOver')})));
            }, 'cp-help-btn cp-quiz-end'));
            return row;
        }
        if (debugging) {
            // Finding the bug: what is typed above is an answer or a hint; or the hunt goes on, or it stops.
            label.textContent = 'You:';
            const go = el('button', 'cp-help-btn');go.type = 'button';go.textContent = 'Keep debugging';go.title = 'The next stage of the hunt (what you typed is taken up first)';
            go.addEventListener('click', () => void assist('debug', words.value.trim()));
            const end = el('button', 'cp-help-btn cp-quiz-end');end.type = 'button';end.textContent = 'Stop debugging';end.title = 'Stop here: the keyboard is yours';
            end.addEventListener('click', () => { debugging = false;modesChanged();offerHelp(message('assistant', Object.assign(el('div', ''), {textContent: ownLine('debugStopped')}))); });
            row.append(go, end);
            return row;
        }
        if (pairing) {
            // Pairing: help with the line at hand, or stop pairing.
            const line = (scope: AssistScope, text: string, title: string) => {
                const b = el('button', 'cp-help-btn');b.type = 'button';b.textContent = text;b.title = title;
                b.addEventListener('click', () => void assist(scope, words.value.trim()));row.append(b);
            };
            row.append(hintPicker());
            line('hint', 'Give me a hint', 'A hint for the line you are on, not the code');
            line('finish', 'Finish this line', 'I finish the line you are on (it counts as AI-typed), then start the next');
            line('fix', 'Fix it', 'I fix what is wrong in your code, deleting what doesn\'t belong, and write nothing new. We keep pairing');
            if (input.value.trim()) { line('narrate', WALK_CHOICE[0], WALK_CHOICE[1]);row.append(compareChoice()); }
            // Pairing ends from its badge in the status bar (its ×), as every mode does.
            return row;
        }
        const focus = focusNow();
        const choices: [AssistScope, string, string][] = [
            // Only what is typed is fixed: nothing is written ahead.
            ...(input.value.trim() ? [['fix', 'Fix errors', 'I fix only what is wrong in what you typed, and write nothing new'],
                ['narrate', ...WALK_CHOICE],
                ['dryrun', 'Dry run', 'I execute your code by hand on a small input, step by step, noting the values on the lines as they change, typing nothing: only what you selected, if you selected some'],
                ['complexity', 'Reason through complexity', 'I work out the runtime and space complexity on your code, pointing at what sets each cost, typing nothing: only what you selected, if you selected some']] as [AssistScope, string, string][] : []),
            ['next', 'Next step', 'I take the keyboard for the next logical piece, then hand it back'],
            ...(focus ? [['section', `Finish “${focus.title}”`, 'I write the rest of this section, step by step, talking it through'] as [AssistScope, string, string]] : []),
            ['all', 'Write it all', 'I write the rest of the block, thinking aloud as I go'],
            ['quiz', 'Ask me a question', 'I ask you a question about the algorithm, setting it up in your code as an interviewer would'],
            ['series', 'Quiz me', 'A quiz: question after question, each building on the last, in a teaching order. Any other choice ends it'],
            ['funfact', 'Fun fact', 'A fun fact about this algorithm: where it came from, a surprising use, or a quirk. I type nothing'],
            ['mnemonic', 'Mnemonic', 'A one-sentence mnemonic for this algorithm: its key idea, easy to remember, and how it maps onto the code. I type nothing'],
            ['improve', 'What should I improve?', 'I look at the mistakes you made on this code, the ones you put right too, and say what to work on and how to practise it. I type nothing'],
            ['think', 'Think it through', 'I work the problem out from scratch in the editor as a person would: notes and a small example, a first idea and what is wrong with it, a plan, a question for you, then the code step by step, with a wrong turn caught on the way'],
            ['hunt', 'Give me a bug to find', 'Your turn: I slip one bug into the code without saying where, and you hunt for it: think aloud, reason in comments, test it by hand. I nudge you along and cheer when you find it'],
            ['debug', 'Debug my bug', 'You watch: change the code to plant a bug, then I hunt for it as a person debugs: a look over the code, tests run by hand until one fails, the trace that pins the bug down, and only then the fix'],
            ['candidate', 'You be the candidate', 'An interview with the roles swapped: I solve it as a candidate would, thinking aloud, asking you questions, taking a wrong turn and catching it, while you interview me'],
            ['pairing', 'Pair with me', 'You type, and I help as much as the Hints level says: from starting each line, down to only saying what may break'],
        ];
        // The everyday choices show; the rest wait behind "…", which opens them in place.
        const extra: HTMLButtonElement[] = [];
        const more = el('button', 'cp-help-btn cp-help-more');more.type = 'button';more.textContent = '…';
        more.title = 'More: dry run, complexity, finish or write it all, questions, quiz, fun fact, mnemonic, what to improve, think it through, a bug for you to find, a bug of yours for me to debug, you be the candidate';
        more.addEventListener('click', () => { extra.forEach(b => { b.hidden = false; });more.remove(); });
        // Code it stopped partway on this block: carrying it on is the first choice.
        const paused = codeItAt && codeItAt.key === key ? findDerivation(lessonCode(), codeItAt.id) : null;
        if (paused) {
            const b = el('button', 'cp-help-btn cp-resume');b.type = 'button';b.textContent = '▶ Resume derivation';
            b.title = `Carry on “${paused.title}” from the code as it is now: the assistant works out the steps that are left`;
            b.addEventListener('click', () => { resumeAfter = null;resumeCodeIt(); });row.append(b);
        }
        // Where this code can go, starting from what the learner has written, not from the lesson's version of it.
        if (!paused && input.value.trim()) {
            const leaving = derivationsHere(), files = lessonCode()?.codeFiles ?? [];
            for (const d of leaving) {
                const info = intentInfo(d.intent), toName = derivationEndNames(files, d)[1];
                const b = el('button', 'cp-help-btn cp-from-mine');b.type = 'button';
                b.textContent = `${info.icon} ${info.label} from my code${leaving.filter(x => x.intent === d.intent).length > 1 ? `: ${toName}` : ''}`;
                b.title = `${d.title}: the assistant starts from your code as it is and turns it into ${toName}, one step at a time`;
                b.addEventListener('click', () => void codeIt(d, false, input.value));row.append(b);
            }
        }
        for (const [scope, text, title] of choices) {
            // Pair with me stays beside the hint level it goes by, last on the row; "…" comes before them.
            if (scope === 'pairing') { row.append(more);if (input.value.trim()) row.append(compareChoice()); }
            const b = el('button', 'cp-help-btn');b.type = 'button';b.textContent = text;b.title = title;
            if (MORE_CHOICES.has(scope) && !(scope === 'improve' && attempt.slips?.length)) {   // mistakes to go by: it shows at once
                 b.hidden = true;extra.push(b); }
            b.addEventListener('click', () => void assist(scope, words.value.trim()));row.append(b);
        }
        row.append(hintPicker());
        return row;
    }
    /** Help me sits under the latest message only: an older one's choices would act on code that has moved on. */
    /** The cursor into the answer box under the last message, when there is one. */
    function focusAnswer(): boolean {
        const box = report.querySelector<HTMLInputElement>('.cp-help-input');
        box?.focus();
        return !!box;
    }
    /** The first message on a block offers to record the session, unless it is being recorded already. */
    function filmOffer(): HTMLElement {
        const row = el('div', 'cp-film-offer'), b = el('button', 'cp-film-btn cp-film-record'), why = el('span', '');
        b.type = 'button';b.textContent = '● Record Game Film';b.title = 'Record what you type here from now on, to watch it with the coach. The film stays in this browser';
        why.textContent = 'Watch yourself code afterwards, with the coach.';
        b.addEventListener('click', startFilming);
        row.append(b, why);
        return row;
    }
    /** Some choices are about what is typed: the row offered on an empty editor gets them with the first code, and the
     *  other way round. Words begun in its box stay as they are. */
    function refreshHelp() {
        const row = report.querySelector<HTMLElement>('.cp-help[data-code]');
        if (!row || assisting || row.dataset.code === (input.value.trim() ? 'some' : 'none') || row.querySelector<HTMLInputElement>('.cp-help-input')?.value) return;
        row.replaceWith(helpChoices());
    }
    function offerHelp(msg: HTMLElement) {
        report.querySelectorAll('.cp-help').forEach(h => h.remove());
        // A message, or its body itself (a question's card is one).
        const body = msg.classList.contains('msg-body') ? msg : msg.querySelector('.msg-body');
        if (!prefs.film && !filmOffered) body?.append(filmOffer());
        filmOffered = true;
        body?.append(helpChoices());
        report.scrollTop = report.scrollHeight;
    }
    /**
     * Replay: a turn's words as it said them, each with the bubble it was said into and what went with it (a mark on
     * the code, a selection, the laser and marks on a comparison), recorded while it plays. Played again, the same
     * words are said in the same bubbles and the same things pointed at and drawn; nothing is typed again. `prepare`
     * puts the view back as the turn had it (the comparison it was about), or says it can't (another block).
     */
    /** A line said in a turn, kept for its replay: its words, where they went, what it did, and who said it. */
    interface Said { text: string; into: HTMLElement; act?: () => unknown; who?: Participant | null }
    interface Recorded { said: Said[]; prepare: (() => boolean) | null; steps: StepRecord[]; replay?: HTMLElement }
    let recording: Recorded | null = null, recordAct: (() => unknown) | null = null, replaying = false;
    function startRecording(prepare: (() => boolean) | null) { recording = {said: [], prepare, steps: []};recordAct = null; }
    /** What puts the view back for this turn's replay, once it is known (a comparison, after it is shown). */
    function setRecordPrepare(prepare: () => boolean) { if (recording) recording.prepare = prepare; }
    function endRecording() {
        // A turn with steps has a replay on each: the first step's plays the whole turn, opening words included, so the
        // turn's own Replay would say the same thing twice. It stays on a turn without steps (a quiz, a reply alone).
        if (recording?.steps.length) recording.replay?.remove();
        recording = null;recordAct = null;
    }
    function replayButton(title: string): HTMLButtonElement {
        const btn = el('button', 'ai-present-replay cp-replay');btn.type = 'button';btn.title = title;
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg><span>Replay</span>';
        return btn;
    }
    /** What is being heard again, and how to end it. */
    const again = new WeakMap<HTMLElement, {btn: HTMLElement; text: string; who: Participant | null}>();
    let hearing: {btn: HTMLElement; end: () => void} | null = null;
    /**
     * Replay on words that were only read aloud (a review, a remark, a line of the coach's own): they are read again, in
     * the voice of who said them. Asked for, so with the speaker off too. Pressed again while it reads, it stops.
     */
    function hearAgain(into: HTMLElement, text: string, who: Participant | null = null) {
        const plain = text.replace(/[`*_]/g, '').trim(), body = into.closest<HTMLElement>('.msg-body') ?? into, before = again.get(body);
        if (!plain) return;
        // One a message: what the same voice says further on in it is read with the rest.
        if (before?.btn.isConnected && before.who === who) { before.text += ` ${plain}`;body.append(before.btn);return; }
        const btn = replayButton('Hear this again'), mine = {btn, text: plain, who};again.set(body, mine);
        btn.addEventListener('click', () => {
            const on = hearing?.btn === btn;
            if (assisting || !window.algebenchSpeakText) return;   // a turn is on: its own words come first
            hearing?.end();
            clearInterval(holdTimer);holdTimer = 0;held = null;
            if (on) { window.algebenchStopTTS?.();return; }   // the new words stop whatever else is being said
            const now = {btn, end: () => { if (hearing === now) { hearing = null;coachTalking = false; }body.classList.remove('speaking');endWriting(body); }};
            hearing = now;coachTalking = true;body.classList.add('speaking');
            void writeOut(body);
            window.algebenchSpeakText(mine.text, now.end, 'coach', voiceOf(who));
        });
        body.append(btn);
    }
    /**
     * The turn's Replay button, on its first message as soon as its first words are there: stopped partway, the turn
     * still has it, and it plays the turn from the start (as far as it got).
     */
    function addReplayButton(turn: Recorded, into: HTMLElement) {
        const body = into.closest('.chat-msg')?.querySelector<HTMLElement>('.msg-body');
        if (!body) return;
        const btn = replayButton('Play this again from the start: what was said, and what was pointed at and drawn');
        // A turn that changed the code plays again with its code changes, from where it started.
        btn.addEventListener('click', () => void (turn.steps.some(r => r.after !== null && r.after !== r.before) ? replayFrom(turn, 0) : replayTurn(turn.said, turn.prepare)));
        body.append(btn);turn.replay = btn;
    }
    async function replayTurn(said: Said[], prepare: (() => boolean) | null) {
        if (!current || assisting) return;
        if (prepare && !prepare()) return;
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
        const run = ++assistSeq;assisting = run;replaying = true;
        root.classList.add('cp-assisting');input.readOnly = true;takeBack.hidden = false;
        reportSummary.textContent = '↻ replaying';
        // A bubble said into may since hold more than its words (Help me, this button, a note): kept aside while its
        // words are said again, then put back.
        const kept = new Map(said.map(s => [s, [...s.into.children].filter(c => c.matches('.cp-help, .cp-film-offer, .cp-replay, .cp-assist-note'))]));
        try {
            for (const s of said) {
                if (!s.into.isConnected) continue;
                s.into.scrollIntoView({block: 'nearest'});
                await Promise.all([say(s.text, s.into, run, s.who), s.act?.()]);
                s.into.append(...kept.get(s)!);
            }
            compareView.endPointing();alt.view.endPointing();
        } catch (e) {
            if (!(e instanceof Stopped)) throw e;
        } finally {
            // Stopped partway, every bubble has its words back in full.
            for (const s of said) if (s.into.isConnected) { s.into.classList.remove('speaking');s.into.innerHTML = renderMarkdown(s.text, {untrusted: true, glossary: false});s.into.append(...kept.get(s)!); }
            replaying = false;turnWords = [];
            if (assisting === run) assisting = 0;
            root.classList.remove('cp-assisting');input.readOnly = false;takeBack.hidden = true;aiCaret.hidden = true;clearSelection();questionAnswered();
            reportSummary.textContent = '';
        }
    }
    /**
     * Replay with the code: every step of a turn knows where it started (the editor as it found it) and where it left
     * it. Played again from a step, the editor goes back to that step's start and the turn runs on from there as it
     * first did: the code about to change is selected while it is talked about, the change is typed, and so on
     * through the turn's last words. The code then stays as the replay left it: work goes on from there.
     */
    interface StepRecord { from: number; to: number; before: string; after: string | null }
    function addStepReplay(turn: Recorded, rec: StepRecord, body: HTMLElement) {
        const btn = el('button', 'cp-step-replay');btn.type = 'button';
        btn.title = 'Replay the code edits from this step on: the code goes back to where this step started, and stays where the replay ends';
        btn.setAttribute('aria-label', 'Replay from this step');
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
        btn.addEventListener('click', () => void replayFrom(turn, turn.steps.indexOf(rec)));
        body.prepend(btn);
    }
    async function replayFrom(turn: Recorded, first: number) {
        if (!current || assisting || first < 0) return;
        if (turn.prepare && !turn.prepare()) return;
        const steps = turn.steps.slice(first), end = (r: StepRecord) => r.to < 0 ? turn.said.length : r.to;
        const typed = (r: StepRecord) => r.after !== null && r.after !== r.before;
        // Nothing typed from here on: words and pointing alone, and the learner's code is left as it is now.
        if (!steps.some(typed)) return replayTurn(turn.said.slice(first ? steps[0]!.from : 0), turn.prepare);
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
        const run = ++assistSeq;assisting = run;replaying = true;
        clearTimeout(idle);reviewSeq++;
        root.classList.add('cp-assisting');input.readOnly = true;takeBack.hidden = false;
        reportSummary.textContent = '↻ replaying';
        const put = (code: string) => { if (input.value === code) return;input.value = code;attempt.text = code;render(false);canvas.edited();highlight(); };
        const all = turn.said.slice(first ? steps[0]!.from : 0).filter(x => x.into.isConnected);
        const kept = new Map(all.map(x => [x, [...x.into.children].filter(c => c.matches('.cp-help, .cp-film-offer, .cp-replay, .cp-assist-note'))]));
        const speak = async (x: Said, act: boolean) => {
            if (!x.into.isConnected) return;
            x.into.scrollIntoView({block: 'nearest'});
            await Promise.all([say(x.text, x.into, run, x.who), act ? x.act?.() : null]);
            x.into.append(...(kept.get(x) ?? []));
        };
        try {
            clearSelection();selectedTo = 0;
            // The code as the first step played found it, before a word is said.
            // Going back to that code is a fade out and in, as when a bug is planted: the swap reads as one move.
            if (input.value !== steps[0]!.before) {
                editor.classList.add('cp-hunt-dark');
                await sleep(600);
                if (assisting !== run) throw new Stopped();
                put(steps[0]!.before);
                await sleep(500);
                editor.classList.remove('cp-hunt-dark');
                if (assisting !== run) throw new Stopped();
            }
            if (!first) for (const x of turn.said.slice(0, steps[0]!.from)) await speak(x, true);   // the plan
            for (const r of steps) {
                const said = turn.said.slice(r.from, end(r)), types = typed(r);
                clearSelection();
                if (types) { put(r.before);selectChange(r.after!); }
                // What a typing step points at is in the code it types: after the typing, not with its first words.
                if (said[0]) await speak(said[0], !types);
                if (types) { clearSelection();await typeTo(r.after!, run);paintDerivationProgress();await said[0]?.act?.(); }
                for (const x of said.slice(1)) await speak(x, true);
            }
            clearSelection();
            for (const x of turn.said.slice(end(steps.at(-1)!))) await speak(x, true);   // the closing
            await sleep(400);
        } catch (e) {
            if (!(e instanceof Stopped)) throw e;
        } finally {
            for (const x of all) if (x.into.isConnected) { x.into.classList.remove('speaking');x.into.innerHTML = renderMarkdown(x.text, {untrusted: true, glossary: false});x.into.append(...(kept.get(x) ?? [])); }
            replaying = false;turnWords = [];editor.classList.remove('cp-hunt-dark');
            // The code stays where the replay left it (its end, or where it was stopped): the attempt is that code
            // now, and the coach and the help that follow go on from it.
            attempt.text = input.value;render(false);canvas.edited();highlight();persist();paintDerivationProgress();
            if (assisting === run) assisting = 0;
            root.classList.remove('cp-assisting');input.readOnly = false;takeBack.hidden = true;aiCaret.hidden = true;clearSelection();questionAnswered();
            reportSummary.textContent = '';
        }
    }
    /** Said aloud (when the speaker is on) while its words appear; otherwise it waits about as long as reading it takes.
     *  `who`: an invited participant says it, in its own character, voice and delivery mode. */
    /**
     * A line in the presenter's voice, marked as the lead's when the presenter is muted and a participant stands in for
     * it (it is said in that participant's voice): its name and colour, as its steps have.
     */
    function voiced<T extends HTMLElement>(node: T): T {
        const who = lead(), bubbleEl = node.closest<HTMLElement>('.cp-assist, .msg-body') ?? node;
        if (!who || bubbleEl.querySelector('.ai-speaker-tag')) return node;
        asGuest(bubbleEl, who).prepend(speakerHead(who));
        return node;
    }
    /** A message said by a participant: in its colour (its name goes in a `speakerHead`, or in the head it has). */
    function asGuest<T extends HTMLElement>(body: T, who: Participant): T {
        body.classList.add('cp-assist-guest');body.style.setProperty('--speaker-hue', String(who.hue));
        return body;
    }
    /** A participant's message head: its name tag. */
    function speakerHead(who: Participant): HTMLElement {
        const head = el('div', 'cp-assist-head');head.append(speakerTag(who));
        return head;
    }
    /** Words said later on in a bubble: there already, unseen, holding their place until they are said. */
    function toCome(cls: string, text: string, body: HTMLElement): HTMLElement {
        const into = el('div', `${cls} words-to-come`);into.innerHTML = renderMarkdown(notAList(text), {untrusted: true, glossary: false});
        body.append(into);
        return into;
    }
    async function say(text: string, into: HTMLElement, run: number, who: Participant | null = null) {
        const act = recordAct;recordAct = null;
        if (!text) return;
        if (!who && !replaying) voiced(into);
        const turn = !replaying ? recording : null;
        turn?.said.push({text, into, ...(act ? {act} : {}), ...(who ? {who} : {})});
        turnWords.push(text);
        into.classList.add('speaking');
        const plain = text.replace(/[`*_]/g, '');
        const words = plain.split(/\s+/).length;
        let spoken = false;
        const speech = new Promise<void>(done => {
            const res = () => { spoken = true;done(); };
            const speakNow = window.algebenchSpeakText;
            if (speakOn() && speakNow) {
                // The speech reports its end (a failed or cut-off stream's too): the next step waits for it, however
                // long its voice takes to prepare and say.
                speakNow(plain, res, 'coach', voiceOf(who));
                // A voice that stalls must not hold the turn: silent for STALL_MS (no sound yet, or none since it
                // last sounded) it is cut and the turn goes on (the words are on screen). Not a time for the words
                // themselves: a performing voice can take many seconds to prepare, and says more than it was given.
                let heard = Date.now();
                const watch = window.setInterval(() => {
                    if (spoken || assisting !== run) { clearInterval(watch);return; }
                    if (window.algebenchIsTTSSpeaking?.() || window.algebenchIsTTSPaused?.()) heard = Date.now();
                    else if (Date.now() - heard > STALL_MS) { clearInterval(watch);window.algebenchStopTTS?.();res(); }
                }, 500);
            } else window.setTimeout(res, Math.min(6000, Math.max(1200, words * 230)));
        });
        // The words come with the voice, not ahead of it: they wait for its first sound (a performing voice can take
        // a few seconds to prepare), and come anyway after a while.
        const voiceSounds = async () => {
            if (!speakOn() || voiceOf(who ?? lead())?.mode === 'silent') return;
            for (const until = Date.now() + 6000;!spoken && assisting === run && Date.now() < until && !window.algebenchIsTTSSpeaking?.();) await sleep(100);
        };
        // A replay's bubble keeps what else it holds (Help me, its buttons) where it is meanwhile.
        const held = [...into.children].filter(c => c.matches('.cp-help, .cp-film-offer, .cp-replay, .cp-assist-note'));
        into.innerHTML = renderMarkdown(notAList(text), {untrusted: true, glossary: false});into.append(...held);into.classList.remove('words-to-come');
        // The Replay button has its place beside the turn's first words from the start, so they don't move for it.
        if (turn && turn.said.length === 1 && turn.said[0]!.into === into) addReplayButton(turn, into);
        // A turn that is not recorded (a quiz's, pairing's): its words can still be heard again.
        if (!turn && !replaying) hearAgain(into, text, who);
        if (!replaying) report.scrollTop = report.scrollHeight;
        await writeOut(into, () => assisting === run, voiceSounds);
        await speech;
        into.classList.remove('speaking');endWriting(into);
        if (assisting !== run) throw new Stopped();
        await sleep(300);
    }
    /** The width of one character of the editor's monospace font, measured once. */
    function measure() {
        if (charWidth) return;
        const ctx = document.createElement('canvas').getContext('2d');
        if (ctx) { ctx.font = getComputedStyle(input).font;charWidth = ctx.measureText('M'.repeat(10)).width / 10; }
    }
    /** Select `snippet` in the editor, as a person points: where it starts on `line` if the model gave one, else the next
     *  one after the last selection, else the first. */
    function selectText(snippet: string, line = 0): boolean {
        clearSelection();
        const at = findSelection(input.value, snippet, selectedTo, line);
        if (!at) return false;
        drawRange(aiSelection, at[0], at[1], 'cp-ai-sel');
        selection = [at[0], at[1]];
        selectedTo = at[1];
        const boxes = [...aiSelection.children] as HTMLElement[];
        const left = boxes.length ? Math.min(...boxes.map(b => b.offsetLeft)) : undefined;
        placeCaret(at[1], left);
        // A selection wider than the view keeps its start in view; its end is then off to the right, so the caret
        // goes to the start, where it can be seen.
        const r = aiCaret.getBoundingClientRect(), view = editor.getBoundingClientRect();
        if (r.right > view.right - 4 || r.left < view.left) placeCaret(at[0], left);
        return true;
    }
    /** Boxes over the code from `start` to `end`, one per line, into `layer`. */
    function drawRange(layer: HTMLElement, start: number, end: number, cls: string) {
        measure();
        const lines = input.value.split('\n');
        let offset = 0;
        lines.forEach((text, k) => {
            const from = Math.max(start, offset), to = Math.min(end, offset + text.length);
            const row = paint.children[k] as HTMLElement | undefined;
            if (row && from <= to && !(from === to && start !== end)) {
                // A line inside the selection is lit from its indentation on, as a selection reads.
                const a = from - offset === 0 && start < offset ? text.length - text.trimStart().length : from - offset;
                const box = el('div', cls);
                box.style.left = `${row.offsetLeft + a * charWidth}px`;box.style.width = `${Math.max(2, (to - offset - a) * charWidth)}px`;
                box.style.top = `${row.offsetTop}px`;box.style.height = `${row.offsetHeight}px`;
                layer.append(box);
            }
            offset += text.length + 1;
        });
    }
    input.addEventListener('blur', () => {
        keptSelection.replaceChildren();kept = null;
        if (!assisting && input.selectionEnd > input.selectionStart) { kept = [input.selectionStart, input.selectionEnd];drawRange(keptSelection, kept[0], kept[1], 'cp-kept-sel'); }
    });
    const dropKept = () => { keptSelection.replaceChildren();kept = null; };
    input.addEventListener('focus', dropKept);input.addEventListener('input', dropKept);
    function clearSelection() { aiSelection.replaceChildren();selection = null; }
    /** Selects what a change to `target` will replace: its lines, from the first one touched to the last (an insertion: the caret where it goes). */
    function selectChange(target: string) {
        const edits = editsBetween(input.value, target), first = edits[0];
        if (!first) return;
        // Later edits are placed in the text as already edited: only the first is sure, and adjacent ones that touch it.
        const text = input.value;
        // New lines go in at the caret; a piece added inside a line (a rename, a parameter) changes that line.
        if (!first.remove && first.insert.includes('\n')) { placeCaret(Math.min(first.at, text.length));return; }
        let a = text.lastIndexOf('\n', Math.max(0, first.at - 1)) + 1, b = text.indexOf('\n', first.at + first.remove - 1);
        if (b < 0) b = text.length;
        while (a < b && /\s/.test(text[a]!)) a++;   // not the indentation
        if (a >= b) return;
        drawRange(aiSelection, a, b, 'cp-ai-sel');
        selection = [a, b];
        placeCaret(b);
    }
    /** After a pointing hint: the cursor at the end of the line to work on, what was asked about lit until they type. */
    function leavePointing(range: [number, number] | null, line: number) {
        const lines = input.value.split('\n');
        if (line >= 1 && line <= lines.length) {
            const at = lines.slice(0, line).join('\n').length;
            input.focus();input.setSelectionRange(at, at);
        }
        if (range) { keptSelection.replaceChildren();kept = range;drawRange(keptSelection, range[0], range[1], 'cp-kept-sel'); }
    }
    /** Drawn in px of the font it was drawn at: another font size draws what is showing again. */
    function redrawMarks() {
        canvas.redraw();
        if (selection) { aiSelection.replaceChildren();drawRange(aiSelection, selection[0], selection[1], 'cp-ai-sel'); }
        if (kept) { keptSelection.replaceChildren();drawRange(keptSelection, kept[0], kept[1], 'cp-kept-sel'); }
        if (aiCaret.hidden) return;
        const boxes = [...aiSelection.children] as HTMLElement[];
        placeCaret(Math.min(caretAt, input.value.length), boxes.length ? Math.min(...boxes.map(b => b.offsetLeft)) : undefined);
    }
    /** The assistant's caret at `offset`, kept in view; `left`, the left edge of what it points at (a selection), is
     *  kept in view first: the view pans right only as far as it can without hiding that. */
    function placeCaret(offset: number, left?: number) {
        const before = input.value.slice(0, offset).split('\n'), line = before.length - 1, col = before[line]!.length;
        const row = paint.children[line] as HTMLElement | undefined;
        if (!row) return;
        measure();
        caretAt = offset;
        aiCaret.hidden = false;
        aiCaret.style.left = `${row.offsetLeft + col * charWidth}px`;
        aiCaret.style.top = `${row.offsetTop}px`;aiCaret.style.height = `${row.offsetHeight}px`;
        aiCaret.classList.toggle('below', line === 0);
        const r = aiCaret.getBoundingClientRect(), view = editor.getBoundingClientRect();
        if (r.bottom > view.bottom - 6) editor.scrollTop += r.bottom - view.bottom + 24;
        if (r.top < view.top + 6) editor.scrollTop -= view.top - r.top + 24;
        // Sideways, the line starts stay in view whenever the caret fits; a long line scrolls only as far as it needs,
        // and never so far that the start of a selection goes out of view on the left.
        const x = gutter.offsetWidth + aiCaret.offsetLeft;
        const need = x + 40 < editor.clientWidth ? 0 : x + 60 - editor.clientWidth;
        editor.scrollLeft = left === undefined ? need : Math.max(0, Math.min(need, gutter.offsetWidth + left - 40));
    }
    /** Type the change from the editor to `target`: move there, backspace what goes, type what comes. */
    async function typeTo(target: string, run: number) {
        let text = input.value + '\n', caret = input.value.length;
        const show = (at: number) => { caret = at;resumeAt = at;input.value = text.slice(0, -1);attempt.text = input.value;render(false);canvas.edited();placeCaret(Math.min(at, input.value.length));highlight(); };
        for (const e of editsBetween(input.value, target)) {
            const end = e.at + e.remove;
            if (assisting !== run) throw new Stopped();
            // A hand moves to the spot first: a moment's pause where the caret jumps.
            const jump = Math.abs(end - caret) > 2;
            show(end);await sleep(jump ? 420 : 140);
            let at = end;
            for (const n of backspaces(text.slice(0, end), e.remove)) {
                if (assisting !== run) throw new Stopped();
                const line = text.slice(at - n, at).includes('\n');
                text = text.slice(0, at - n) + text.slice(at);at -= n;show(at);
                // deleting goes faster than typing; a whole line goes a little slower, so each can be seen to go
                await sleep(line ? 110 : n > 1 ? 75 : 28 + Math.random() * 22);
            }
            let prev = text[at - 1] ?? '\n';
            for (const key of keystrokes(e.insert, INDENT.length)) {
                await sleep(keyDelay(prev, key));
                if (assisting !== run) throw new Stopped();
                text = text.slice(0, at) + key + text.slice(at);at += key.length;prev = key;show(at);
            }
            await sleep(220);
        }
    }
    // The canvas needs both: focus mode, where the code is all there is to see, and the presenter on.
    const canvasOn = () => focused && presenterOn();
    // What is on it stays until the agent takes it off, whatever is switched: only hidden meanwhile.
    const drawOnCode = (step: AssistStep) => {
        if (!canvasOn()) return Promise.resolve();
        // The animation goes as the marks do: named, or with "all".
        if (step.erase_marks?.some(n => n === ANIMATION_MARK || n === 'all')) closeAnimations();
        canvas.erase(step.erase_marks ?? []);
        return canvas.play(step.draw ?? []);
    };
    /** What the expert is told of the canvas. */
    const canvasFor = () => ({canvas: canvasOn(), canvas_marks: canvasOn() ? [...animationMark(), ...canvas.describe()].slice(0, 40) : []});
    /** The coach's remarks, while they still number the lines as they are. */
    const openIssues = () => attempt.reviewed === input.value ? (attempt.issues ?? []).slice(0, 40) : [];
    /** What the expert is told of the code: the reference, the section and what is typed. */
    const whereFor = async (focus: CodeSection | null) => ({language: current!.file.language ?? '', expected: block, first_line: current!.from,
        section: focus ? {title: focus.title, hint: focus.hint ?? '', start: focus.from, end: focus.to} : null, typed: input.value, ...await solutionsForHelp()});
    function noteSlips(fresh: {code: string; note: string}[]) { if (fresh.length) { attempt.slips = addSlips(attempt.slips ?? [], fresh);persist(); } }
    /** What went wrong on this block, for the coach to say what to work on. */
    async function recordOfSlips(): Promise<string> {
        const reference = block.split('\n'), film = (await filmStore.list(filmBlock()))[0];
        return slipRecord({slips: attempt.slips ?? [], reviews: Object.values(attempt.reviews).reduce((a, n) => a + n, 0), assisted: assistedCount(),
            peeked: attempt.peeked.map(l => reference[l - current!.from] ?? '').filter(l => l.trim()), film: film ?? null});
    }
    /** A step's change typed, its lines counted as the assistant's, and what it points at selected. */
    async function typeStep(step: Pick<AssistStep, 'code' | 'select' | 'select_line'>, run: number, exactBefore: ExactBefore, body: HTMLElement) {
        clearSelection();
        await typeTo(step.code, run);
        paintDerivationProgress();   // Code it: a derivation step reached is ticked as it is reached
        markAssisted(exactBefore);
        body.classList.remove('typing');
        if (step.select) selectText(step.select, step.select_line);
    }
    // Animation Presentation (structure/animation-present.ts): a step's animation, played after its words, each of its
    // steps said in the same voice. Like the marks, it stays after it plays: until the assistant takes it off
    // (`erase_marks`: "animation" or "all", listed in `canvas_marks` by that name), another takes its place, Reset or
    // another block, or the learner closes it. A pinned one only goes with its ×.
    const animationsShown: AnimationOverlay[] = [];
    const closeAnimations = () => { for (const o of animationsShown.splice(0)) o.close(); };
    const ANIMATION_MARK = 'animation';
    const animationMark = () => {
        const o = animationsShown.find(a => !a.closed && !a.pinned);
        return o ? [`${ANIMATION_MARK}: the animation "${(o.el.querySelector('.sv-anim-title')?.textContent ?? '').slice(0, 80)}", still on screen`] : [];
    };
    /** What the animation expert is told about where it plays: the block, what the learner asked, the step around it. */
    const animationContext = (said: string, asked: string) => [`Type along: the learner types ${current?.file.path ?? 'code'} from memory.`,
        asked ? `The learner asked: ${asked}` : '', `Just said: ${said}`, `The code (reference):\n${(current ? aim().code : block).slice(0, 3000)}`,
        input.value.trim() ? `What the learner has typed:\n${input.value.slice(0, 2000)}` : ''].filter(Boolean).join('\n');
    async function animateStep(step: AssistStep, body: HTMLElement, run: number, who: Participant | null) {
        const got = await (step._anim ??= requestAnimation({topic: step.animate!, context: animationContext(step.say, ''), structure: visualOf()?.json}));
        if (assisting !== run) throw new Stopped();
        if (!got.plan) { if (got.reason) console.info('[animation]', got.reason);return; }
        const [host, place] = animationSpot(step.select_line || input.value.slice(0, input.selectionStart).split('\n').length);
        closeAnimations();   // it takes the place of the one before
        const overlay = openAnimationOverlay(host, got.plan, place, {at: animationPlaceNow()});
        animationsShown.push(overlay);
        // Put in the code beside its line, which may be scrolled away: brought to, so it is seen as it plays.
        if (host !== document.getElementById('viewport')) bringAnimationIntoView(overlay.el);
        await playAnimation(overlay, async text => {
            const line = el('div', 'cp-assist-say cp-assist-anim');body.append(line);
            await say(text, line, run, who);
        }, () => assisting === run);
        if (assisting !== run) throw new Stopped();
    }
    const placeAtTop = (el: HTMLElement) => Object.assign(el.style, {left: '12px', top: `${bodyEl.scrollTop + 8}px`, maxWidth: `${Math.max(200, bodyEl.clientWidth - 24)}px`});
    /**
     * Where an animation plays. Outside focus mode, over the main view (its top-left corner), as the chat's
     * walk-through plays them: there is room there. In focus mode, where the code is all there is to see, in the code,
     * as the presentation's other drawings are: beside the line it is about (below it when there is no room to its
     * right), scrolling with the code. With the code folded away, at the top of Type along's body. Never in Visual Cue
     * or the Structure tab.
     */
    function animationSpot(line: number): [HTMLElement, (el: HTMLElement) => void] {
        const view = document.getElementById('viewport');
        if (!focused && view && view.offsetWidth > 200 && view.offsetHeight > 160) return [view, placeInView(view)];
        if (editor.offsetHeight > 80 && editor.offsetWidth > 120) return [stack, el => placeInCode(el, line)];
        return [bodyEl, placeAtTop];
    }
    /** A pinned animation brought back from Visual Cue's list: where a step's would play, at the cursor's line. */
    function bringBack(rec: Parameters<typeof bringBackAnimation>[0]) {
        // With one docked in the Code panel, it docks there too, under those docked.
        const docking = !!dockedAnimation();
        const [host, place] = animationSpot(input.value.slice(0, input.selectionStart).split('\n').length);
        const o = bringBackAnimation(rec, host, place);
        if (docking) dockAnimation(o);
        else { animationsShown.push(o);if (host !== document.getElementById('viewport')) bringAnimationIntoView(o.el); }
    }
    /** An animation's box in the code: right of the code from `line` on when it fits there, else under that line. */
    function placeInCode(el: HTMLElement, line: number) {
        measure();
        const rows = paint.children, row = rows[Math.max(0, Math.min(line, rows.length) - 1)] as HTMLElement | undefined;
        const left = row?.offsetLeft ?? 0, top = row?.offsetTop ?? 4, h = row?.offsetHeight ?? 20;
        const cols = Math.max(20, ...input.value.split('\n').map(l => l.length));
        // The stack starts right of the gutter: what shows of it is the editor's width less that.
        const inset = stack.getBoundingClientRect().left - editor.getBoundingClientRect().left + editor.scrollLeft;
        const right = left + cols * charWidth + 36, visible = editor.scrollLeft + editor.clientWidth - inset - 12;
        el.style.maxWidth = 'none';
        const w = el.offsetWidth;
        if (visible - right >= Math.min(w, 280)) Object.assign(el.style, {left: `${right}px`, top: `${top}px`, maxWidth: `${visible - right}px`});
        else Object.assign(el.style, {left: `${left + 8}px`, top: `${top + h + 4}px`, maxWidth: `${Math.max(200, editor.clientWidth - inset - left - 24)}px`});
    }
    /** A turn in Compare: the keyboard held read only while `work` talks; whatever comes of it, handed back after. */
    async function compareTurn(asked: string, work: (run: number, bubble: (cls: string) => HTMLElement) => Promise<void>, done = () => { askAbout = null;compareView.unpin(); }) {
        if (!current || !score) return;
        if (pairing) pairAfterCompare = true;
        pairing = false;clearTimeout(pairIdle);series = null;quiz?.card.querySelector('.cp-quiz-controls')?.remove();quiz = null;modesChanged();fixProposed = '';
        const run = ++assistSeq, blockKey = key;assisting = run;
        clearTimeout(idle);reviewSeq++;
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
        report.querySelectorAll('.cp-help').forEach(h => h.remove());
        reviewInView();
        // Asked for in their own words, it is already there.
        if (asked) message('user', Object.assign(el('div', ''), {textContent: asked}));
        root.classList.add('cp-assisting');input.readOnly = true;takeBack.hidden = false;
        reportSummary.textContent = 'comparing…';
        startRecording(null);
        const exactBefore = exactNow();
        const assistedBefore = assistedCount();
        const waiting = message('assistant', el('div', 'chat-loading'));
        waiting.querySelector('.chat-loading')!.innerHTML = '<span></span><span></span><span></span>';
        turnWords = [];
        let ended = false;
        const bubble = (cls: string) => {
            waiting.remove();
            return message('assistant', el('div', `cp-assist ${cls}`)).querySelector<HTMLElement>('.msg-body')!;
        };
        try {
            await work(run, bubble);
            ended = true;
        } catch (e) {
            waiting.remove();
            if (!(e instanceof Stopped) && assisting === run) message('assistant', Object.assign(el('div', 'cp-report-reason'), {textContent: (e as Error).message}));
        } finally {
            waiting.remove();
            done();
            if (turnWords.length && key === blockKey) turns.push(`Learner: ${asked}\nYou: ${turnWords.join(' ')}`);
            handBack(run, blockKey, exactBefore, assistedBefore, ended);
            endRecording();
        }
    }
    const walk = async (steps: CompareResult['steps'], run: number, bubble: (cls: string) => HTMLElement, view = compareView) => {
        for (const step of steps) {
            const into = bubble('cp-assist-step');
            recordAct = () => view.step(step, canvasOn());
            await Promise.all([say(step.say, into, run), view.step(step, canvasOn())]);
        }
        view.endPointing();
    };
    /** Their block's code is on screen: what isn't right yet counts as seen, as correcting it from there would. */
    function markSeen() {
        const reference = block.split('\n'), start = current!.from;
        const seen = score!.lines.filter(l => l.similarity !== 1 && !isNeutral(reference[l.line - start] ?? '')).map(l => l.line);
        attempt.peeked = [...new Set([...attempt.peeked, ...seen])];persist();render(false);
    }
    /** Compare takes the turn: the original opens beside their code, read only, and the agent walks through what matters. */
    async function compare(announce = true) {
        if (!current || !score || assisting || soloOn()) return;
        closeAlternatives();
        setFocus(true);
        const typed = input.value.trimEnd();
        if (!typed.trim()) { offerHelp(message('assistant', Object.assign(el('div', ''), {textContent: ownLine('compareFirst')})));return; }
        await compareTurn(announce ? 'Compare my code with the original.' : '', async (run, bubble) => {
            const alternatives = allowing() ? await acceptedAlternatives() : [];
            if (assisting !== run) throw new Stopped();
            const out = await invokeExpert('code_compare', {language: current!.file.language ?? '', expected: block, typed, ...(alternatives.length ? {alternatives, solution: attempt.solution ?? ''} : {}), recent_turns: recentTurns(), canvas: canvasOn(), hint_level: hintLevel()}) as {result?: CompareResult; reason?: string};
            if (assisting !== run) throw new Stopped();
            if (!out.result) throw new Error(out.reason ?? 'No comparison came back.');
            // The original is on screen from here: what isn't right yet is seen, so correcting it scores as seen.
            // With Hide code on, what isn't done yet stays blurred: nothing they still have to write has been seen.
            // Another accepted solution fits theirs best: that one is shown, and nothing of this block's own is seen.
            const other = alternatives.find(a => a.id === out.result!.reference);
            const reference = (other?.code ?? block).split('\n'), blurred = current!.hidden();
            const approach = alternatives.length ? recognise(out.result.reference) : '';
            if (!blurred && !other) markSeen();
            if (!blurred && other && other.form !== 'program') {
                const left = scorePractice(other.code, 1, typed, new Set()).lines.filter(l => l.similarity !== 1).map(l => l.line);
                const source = alternativesHere()?.others.find(o => o.id === other.id && o.code === other.code);
                if (source) { const m = marksOn(source);setMarks(source, {...m, peeked: [...new Set([...m.peeked, ...left])]});persist();render(false); }
            }
            const shown = {result: out.result, reference, ...(other ? {title: `Original · ${other.label}${other.form === 'program' ? ' (its code: no pseudocode yet)' : ''}`} : {}), typed, language: current!.file.language ?? '', blurred, blockKey: key};
            showCompare(shown);setRecordPrepare(() => showCompare(shown));
            reportSummary.textContent = '✦ comparing with the original';
            const opening = bubble('cp-assist-plan');
            if (out.result.same_behaviour) { opening.closest('.chat-msg')?.classList.add('cp-msg-perfect');const badge = el('span', 'cp-verdict cp-verdict-correct');badge.textContent = '✓ Same behaviour';opening.append(badge, el('div', '')); }
            await say([approach, out.result.summary].filter(Boolean).join(' '), (opening.lastElementChild as HTMLElement | null) ?? opening, run);
            await walk(out.result.steps, run, bubble);
            // What to take away from it, once the walk is done.
            if (out.result.debrief?.length) {
                const body = bubble('cp-assist-step cmp-debrief');
                const head = el('div', 'cp-assist-head');head.textContent = 'Debrief';body.append(head);
                for (const point of out.result.debrief) { const line = el('div', 'cp-assist-say');body.append(line);await say(point, line, run); }
            }
            await say(out.result.closing || 'Over to you.', bubble('cp-assist-close'), run);
        });
    }
    /** A comparison shown in the split (again, for a replay); false when it is about another block than the one here. */
    function showCompare(s: NonNullable<typeof compareShown>): boolean {
        if (s.blockKey !== key) return false;
        closeAlternatives();setFocus(true);
        comparing = true;comparedText = s.typed;compareShown = s;root.classList.add('cp-comparing');paintCompareTool();paintVisual();
        compareTitle = s.title ?? 'Original';
        compareView.show(s.result, s.reference, s.typed.split('\n'), s.language, s.blurred);
        compareView.setVisible(canvasOn());
        return true;
    }
    /** A question about the comparison on screen: answered there, pointing and drawing, with the split left open. */
    async function askCompare(question: string) {
        if (!current || !score || assisting || !comparing) return;
        const about = askAbout, shownNow = compareShown;
        await compareTurn(about ? `About ${describePart(about)}: ${question}` : question, async (run, bubble) => {
            if (shownNow) setRecordPrepare(() => showCompare(shownNow));
            const out = await invokeExpert('code_compare', {language: current!.file.language ?? '', expected: compareShown?.reference.join('\n') ?? block, typed: comparedText, recent_turns: recentTurns(), canvas: canvasOn(), question, hint_level: hintLevel(),
                comparison: compareView.describe().slice(0, 8000), about: about ? `${describePart(about)}: ${about.verdict}${about.comment ? `: ${about.comment}` : ''}`.slice(0, 600) : ''}) as {result?: CompareResult; reason?: string};
            if (assisting !== run) throw new Stopped();
            if (!out.result) throw new Error(out.reason ?? 'No answer came back.');
            reportSummary.textContent = '✦ comparing with the original';
            await walk(out.result.steps, run, bubble);
            await say(out.result.closing, bubble('cp-assist-close'), run);
        });
    }
    const altFocus = (left: AltSource, right: AltSource) => { const group = altGroup();return group ? alternativesFocus(group, left, right) : ''; };
    /**
     * A turn in Alternatives: the agent talks over the split while `work` runs, and the box to ask more comes back after.
     * Unlike Compare's turn it leaves the attempt alone (no scoring, nothing marked reviewed, the editor untouched) and
     * keeps its own recent turns.
     */
    async function alternativesTurn(asked: string, work: (run: number, bubble: (cls: string) => HTMLElement) => Promise<void>, done: () => void) {
        if (!current || assisting) { done();return; }
        if (pairing) pairAfterCompare = true;
        pairing = false;clearTimeout(pairIdle);series = null;quiz?.card.querySelector('.cp-quiz-controls')?.remove();quiz = null;modesChanged();fixProposed = '';
        const run = ++assistSeq, blockKey = key;assisting = run;
        clearTimeout(idle);reviewSeq++;
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
        report.querySelectorAll('.cp-help').forEach(h => h.remove());
        reviewInView();
        if (asked) message('user', Object.assign(el('div', ''), {textContent: asked}));
        root.classList.add('cp-assisting');takeBack.hidden = false;
        reportSummary.textContent = 'comparing…';
        startRecording(null);
        const waiting = message('assistant', el('div', 'chat-loading'));
        waiting.querySelector('.chat-loading')!.innerHTML = '<span></span><span></span><span></span>';
        turnWords = [];
        let ended = false;
        const bubble = (cls: string) => {
            waiting.remove();
            return message('assistant', el('div', `cp-assist ${cls}`)).querySelector<HTMLElement>('.msg-body')!;
        };
        try {
            await work(run, bubble);
            ended = true;
        } catch (e) {
            waiting.remove();
            if (!(e instanceof Stopped) && assisting === run) message('assistant', Object.assign(el('div', 'cp-report-reason'), {textContent: (e as Error).message}));
        } finally {
            waiting.remove();done();
            if (turnWords.length && key === blockKey && alternating) altTurns.push(`Learner: ${asked}\nYou: ${turnWords.join(' ')}`);
            if (assisting === run) assisting = 0;
            root.classList.remove('cp-assisting');takeBack.hidden = true;aiCaret.hidden = true;questionAnswered();
            reportSummary.textContent = '';
            if (key === blockKey && alternating) offerHelp(ended ? report.lastElementChild as HTMLElement : message('assistant', Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: ownLine('askAnyTime')})));
            endRecording();
        }
    }
    /** Alternatives opens on the lesson's group: the first other way on the left, the code in hand on the right, compared at once. */
    async function openAlternatives() {
        if (soloOn()) return;
        let group = altGroup();
        if (!current || !score || assisting || altOpening || !group) return;
        // On pseudocode, what the others are missing is written first, all in one request.
        if (group.others.some(o => !o.code)) {
            const at = key;
            if (!preparingNow) preparing.delete(at);   // asked for again: what failed before gets another try
            altOpening = true;paintAltTool();
            try { await preparePseudocode(); } finally { altOpening = false;paintAltTool(); }
            group = altGroup();
            if (key !== at || !current || !score || assisting || alternating || !group) return;
            group = {...group, others: group.others.filter(o => o.code)};
            if (!group.others.length) { message('assistant', Object.assign(el('div', 'cp-report-reason'), {textContent: 'Couldn\'t write the other solutions\' pseudocode this time. Try again.'}));return; }
        }
        enterAlternatives(group, group.others[0]!.id, 'scene');
        void compareAlternatives();
    }
    /** Into Compare alternatives on the lesson's group, `left` and `right` picked (ids among its sources). */
    function enterAlternatives(group: AltGroup, left: string, right: string) {
        if (!alternating) {
            altFrom = {focused, open: root.classList.contains('open')};
            closeCompare();stopQuestion();setFocus(true);
            // The fold chevron goes last on the bar, after the focus switch: the far right.
            head.append(altFold);
            alternating = true;altTurns = [];altFold.hidden = false;paintAltFold();head.classList.add('cp-alt-foldable');reviewInView();root.classList.add('cp-alt-comparing');title.textContent = 'Compare alternatives';codeTitle.textContent = 'Code';reviewTab.textContent = 'Discussion';paintAltTool();paintVisual();
        }
        alt.clear();
        // The derivation card goes in with the approaches, so the title bar folds it away with them.
        alt.info.append(derivation.root);
        const here = {...group.here, id: 'scene'};
        alt.setSources(group.title, [here, ...group.others.filter(o => o.code)], left, right);
    }
    /** Two alternatives and their comparison, as shown: for a replay to show them again. */
    let altShownResult: {left: AltSource; right: AltSource; result: CompareResult; blockKey: string} | null = null;
    function showAlternatives(s: NonNullable<typeof altShownResult>): boolean {
        const group = altGroup();
        if (s.blockKey !== key || !group) return false;
        enterAlternatives(group, s.left.id, s.right.id);
        altShown = {left: s.left, right: s.right};altShownResult = s;alt.name(s.left, s.right);
        alt.view.show(s.result, s.left.code.split('\n'), s.right.code.split('\n'), current!.file.language ?? '');
        alt.view.setVisible(canvasOn());
        return true;
    }
    /** The two picked, compared: the split view shows them, and the agent talks through how the approaches differ. */
    async function compareAlternatives() {
        const sides = alt.picked();
        if (!current || !score || assisting || !alternating || !sides) return;
        if (sides.left.id === sides.right.id) { alt.view.clear();altShown = null;alt.setStatus('Pick two different ones.');return; }
        alt.setStatus('');alt.setBusy(true);
        const {left, right} = sides;
        await alternativesTurn(`Compare ${left.name} with ${right.name}.`, async (run, bubble) => {
            const out = await invokeExpert('code_alternatives', {action: 'compare', language: current!.file.language ?? '', focus: altFocus(left, right), left: left.code, left_name: left.name, right: right.code, right_name: right.name,
                recent_turns: altTurns.slice(-4).join('\n\n').slice(-3000), canvas: canvasOn()}) as {result?: AltResult; reason?: string};
            if (assisting !== run) throw new Stopped();
            if (!out.result) throw new Error(out.reason ?? 'No comparison came back.');
            // This scene's code on screen: what isn't typed exactly yet counts as seen, as in Compare.
            if ((left.id === 'scene' || right.id === 'scene') && score) markSeen();
            const result = toView(out.result);
            const shown = {left, right, result, blockKey: key};
            showAlternatives(shown);setRecordPrepare(() => showAlternatives(shown));
            reportSummary.textContent = '✦ comparing alternatives';
            await say(result.summary, bubble('cp-assist-plan'), run);
            await walk(result.steps, run, bubble, alt.view);
            if (result.debrief.length) {
                const body = bubble('cp-assist-step cmp-debrief');
                const head = el('div', 'cp-assist-head');head.textContent = 'When to use which';body.append(head);
                for (const point of result.debrief) { const line = el('div', 'cp-assist-say');body.append(line);await say(point, line, run); }
            }
            await say(result.closing || 'Ask me about them.', bubble('cp-assist-close'), run);
        }, () => { altAbout = null;alt.view.unpin();alt.setBusy(false); });
    }
    /** A question about the two on screen: answered there, pointing and drawing, with the split left open. */
    async function askAlternatives(question: string) {
        // About the two on screen, or, before a comparison has come back, the two picked.
        const sides = altShown ?? alt.picked();
        if (!current || assisting || !alternating || !sides) return;
        const about = altAbout, {left, right} = sides, shownNow = altShownResult;
        await alternativesTurn(about ? `About ${describePart(about, alt.kind)}: ${question}` : question, async (run, bubble) => {
            if (shownNow) setRecordPrepare(() => showAlternatives(shownNow));
            const out = await invokeExpert('code_alternatives', {action: 'ask', language: current!.file.language ?? '', focus: altFocus(left, right), left: left.code, left_name: left.name, right: right.code, right_name: right.name,
                recent_turns: altTurns.slice(-4).join('\n\n').slice(-3000), canvas: canvasOn(), question, comparison: alt.view.describe().slice(0, 8000),
                about: about ? `${describePart(about, alt.kind)}: ${about.verdict}${about.comment ? `: ${about.comment}` : ''}`.slice(0, 600) : ''}) as {result?: AltResult; reason?: string};
            if (assisting !== run) throw new Stopped();
            if (!out.result) throw new Error(out.reason ?? 'No answer came back.');
            reportSummary.textContent = '✦ comparing alternatives';
            const result = toView(out.result);
            await walk(result.steps, run, bubble, alt.view);
            await say(result.closing, bubble('cp-assist-close'), run);
        }, () => { altAbout = null;alt.view.unpin(); });
    }
    /** `extra`: Code it's derivation brief for the expert, and what the learner's message shows in place of the request. */
    async function assist(scope: AssistScope, request = '', extra: {derivation?: string; display?: string; states?: {step: number; code: string}[]} = {}) {
        if (!current || !score || assisting || soloOn()) return;
        // "resume" (or "continue") after Code it was stopped: the derivation carries on from the code as it is.
        if (scope === 'ask' && codeItAt?.key === key && /^\s*(resume|continue|carry on|go on|keep going)\b[\s.!]*$/i.test(request)) { resumeAfter = null;resumeCodeIt();return; }
        // A walk-through still playing (one asked for in the chat) ends here: this turn takes the voice and the pointer.
        stopPresenting();
        closeAlternatives();closeCompare();
        if (scope === 'grade' && !quiz) return;
        // Complexity is a walk through the code with one question in mind: nothing is typed.
        const complexity = scope === 'complexity';
        if (complexity) scope = 'narrate';
        // A dry run walks the code in the order it executes, on one input.
        const dryRun = scope === 'dryrun';
        if (dryRun) scope = 'narrate';
        // A fun fact is a question for the assistant, with nothing typed.
        const funFact = scope === 'funfact';
        if (funFact) { scope = 'ask';request = [FUN_FACT_REQUEST, request].filter(Boolean).join('\n'); }
        // So is a mnemonic.
        const mnemonic = scope === 'mnemonic';
        if (mnemonic) { scope = 'ask';request = [MNEMONIC_REQUEST, request].filter(Boolean).join('\n'); }
        // And what to work on, by the mistakes made here.
        const improve = scope === 'improve';
        if (improve) { scope = 'ask';request = [IMPROVE_ASKED, request].filter(Boolean).join('\n'); }
        // Quiz me starts a series; any other choice ends one (the series' own next question and its grading go on).
        // Pair with me starts pairing; a question, a hint, a fix, a walk through the code or finishing a line keep it; anything else ends it.
        const pairStart = scope === 'pairing', userCaret = input.selectionStart;userCaretAt = userCaret;resumeAt = -1;
        if (pairStart) { pairing = true;modesChanged();pairNudged = -1;scope = 'pair';pairStarted.clear();pairBase = new Set(score.lines.filter(l => l.similarity === 1).map(l => l.line));pairBaseOther = exactOther(); }
        else if (!['pair', 'hint', 'finish', 'ask', 'fix', 'narrate'].includes(scope)) pairing = false;modesChanged();
        // The candidate's turns keep the interview going; any other choice ends it.
        const candidateStart = scope === 'candidate' && !candidate;
        candidate = scope === 'candidate';modesChanged();
        const thinkStart = scope === 'think' && !thinking;
        thinking = scope === 'think';modesChanged();
        // Bug hunt: its first turn slips the bug in; a question asked meanwhile is part of the hunt; anything else ends it.
        if (scope === 'hunt' && !hunt) { void startHunt();return; }
        if (hunt && scope === 'ask') scope = 'hunt';
        if (scope !== 'hunt') endHunt();
        const debugStart = scope === 'debug' && !debugging;
        debugging = scope === 'debug';modesChanged();
        clearTimeout(pairIdle);
        // Below direct no line is started: the assistant opens by saying, in its own words, how it will go. With code
        // typed already it hands the keyboard straight back; on an empty editor it goes on to its first turn, to say
        // what the function is for, as far as the level allows.
        let pairOpening = '';   // told to the model, never shown as the learner's words
        if (pairStart && hintLevel() !== 'direct') {
            series = null;quiz?.card.querySelector('.cp-quiz-controls')?.remove();quiz = null;modesChanged();
            const level = HINT_LEVELS.find(h => h.level === hintLevel())!.title;
            const then = input.value.trim() ? 'then hand the keyboard back: no hint or question yet, I carry on from my code' : 'then take your first turn as usual';
            pairOpening = `[Pairing starts now: I type, and you help at hint level "${hintLevel()}" (${level}). Open it however suits this moment, `
                + `in a sentence or two of your own: nothing you must say, no set phrase or image; draw on the code, the step or what we just did if it helps. ${then}.]`;
        }
        if (scope === 'hint') {
            const j = caretLine();
            const text = (input.value.split('\n')[j] ?? '').trim();
            request = `I'm stuck on line ${j + 1}${text ? `: \`${text}\`` : ' (still empty)'}. Give me a hint, not the code.`;
        }
        const proposed = scope === 'finish' ? fixProposed : '';
        if (proposed) scope = 'fix';
        const proposedBefore = fixProposed, said = pairing && scope === 'ask' ? pairSaid : '';
        fixProposed = '';
        const starting = scope === 'series';
        if (starting) { series = {topic: request, turns: []};modesChanged();scope = 'quiz'; }
        else if (scope !== 'quiz' && scope !== 'grade') {
            // Another choice leaves the quiz, and the question waiting goes with it (the coach speaks again).
            series = null;quiz?.card.querySelector('.cp-quiz-controls')?.remove();quiz = null;modesChanged();
        }
        const pending = quiz;
        const run = ++assistSeq, blockKey = key;assisting = run;
        clearTimeout(idle);reviewSeq++;   // a review on its way is not shown over the takeover
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
        report.querySelectorAll('.cp-help').forEach(h => h.remove());
        reviewInView();
        const focus = focusNow();
        // Walking through: the learner's selection in the editor, if they made one (it outlasts the click), else all of it.
        const a = input.selectionStart, b = input.selectionEnd, picked = scope === 'narrate' && b > a && input.value.slice(a, b).trim();
        let span = '';
        const own = request;
        if (pairOpening) request = [pairOpening, request].filter(Boolean).join('\n');
        if (complexity) request = [COMPLEXITY_REQUEST, request].filter(Boolean).join('\n');
        if (dryRun) request = [DRY_RUN_REQUEST, request].filter(Boolean).join('\n');
        if (picked) {
            const first = input.value.slice(0, a).split('\n').length, last = input.value.slice(0, b).replace(/\n$/, '').split('\n').length;
            span = first === last ? `line ${first}` : `lines ${first}–${last}`;
            request = [`Only the part I selected, ${span} (nothing outside it):`, input.value.slice(a, b), request].filter(Boolean).join('\n');
        }
        const asked = funFact ? FUN_FACT_ASKED : mnemonic ? MNEMONIC_ASKED : improve ? IMPROVE_ASKED : {fix: 'Fix the errors in what I typed, without writing ahead.', narrate: complexity ? (picked ? `${COMPLEXITY_REQUEST} Only the selected ${span}.` : COMPLEXITY_REQUEST) : dryRun ? (picked ? `${DRY_RUN_ASKED} Only the selected ${span}.` : DRY_RUN_ASKED) : picked ? `Walk me through the selected ${span}.` : 'Walk me through my code.', next: 'Help me with the next step.',
            section: `Help me finish “${focus?.title ?? 'this section'}”.`, all: 'Write it all for me, and talk me through it.', ask: request,
            quiz: starting ? (own ? `Quiz me on this: ${own}` : 'Quiz me.') : own ? `Ask me a question about this: ${own}` : 'Ask me a question.',
            complexity: '', dryrun: '', funfact: '', mnemonic: '', improve: '', series: '', grade: pending?.kind === 'answer' ? own : 'Check my answer.',
            pairing: '', pair: 'Let\'s pair: you type, and I\'ll help when you need it.', hint: 'Give me a hint.', finish: 'Finish this line for me.',
            candidate: candidateStart ? 'You be the candidate: solve this as you would in an interview, and I\'ll interview you.' : own,
            think: thinkStart ? 'Think it through: work this out from scratch, and I\'ll follow your reasoning.' : own,
            debug: debugStart ? 'Debug my bug: I changed the code. Debug it and show me how you find it.' : own, hunt: own}[scope];
        // The next question of a quiz, and pairing's next line, come by themselves: no message from the learner for them.
        const finishing = scope === 'finish';
        if (scope === 'hint') scope = 'pair';
        // Nor for the candidate carrying on by themself: only what the interviewer says is theirs.
        if (!(scope === 'quiz' && series && !starting) && !(scope === 'pair' && !pairStart && asked !== 'Give me a hint.') && !(STAGED.has(scope) && !asked))
            message('user', Object.assign(el('div', ''), {textContent: extra.display ?? (!['ask', 'quiz', 'grade', 'candidate', 'think', 'debug', 'hunt'].includes(scope) && own && asked !== 'Give me a hint.' ? `${asked} ${own}` : asked)}));
        // A new question replaces one still waiting.
        if (scope === 'quiz') { quiz?.card.querySelector('.cp-quiz-controls')?.remove();quiz = null;quizAsking = true;modesChanged(); }
        root.classList.add('cp-assisting');input.readOnly = true;takeBack.hidden = false;
        reportSummary.textContent = 'taking the keyboard…';
        const exactBefore = exactNow();
        const assistedBefore = assistedCount();
        const waiting = message('assistant', el('div', 'chat-loading'));
        waiting.querySelector('.chat-loading')!.innerHTML = '<span></span><span></span><span></span>';
        turnWords = [];
        // Replayable: the walk-throughs and help that talk; pairing's small turns and a quiz's aren't worth one each.
        const blockAt = key;
        if (['narrate', 'next', 'section', 'all', 'fix', 'ask', 'candidate', 'think', 'debug', 'hunt'].includes(scope)) startRecording(() => {
            if (key !== blockAt) return false;
            closeAlternatives();closeCompare();canvas.clear();
            return true;
        });
        let ended = false, nextAfter = false, compareNext = false, pointed: [number, number] | null = null, leaveOn = 0, proposal = '';
        // The candidate's turn ended on a question to the interviewer: it waits for their answer.
        let candidateWaits = false, huntDone = false, huntShown = false;
        const hintWas = asked === 'Give me a hint.';
        turnsOpen++;
        try {
            // Who is in the session as the turn is asked: its steps are said as they were then.
            const cast = participants();
            // The session's participants, who may chip in while a question is set up or an answer explained.
            const quizCast = () => ({...liveContext(), ...(cast.length ? {participants: forExpert()} : {}), ...(presenterStyleNow() ? {presenter_style: presenterStyleNow()} : {})});
            const where = await whereFor(focus);
            if (assisting !== run) throw new Stopped();
            // Finishing a line needs no model: the reference has the line. That is the solution recognised as theirs.
            const goal = aim(), finishTo = finishing && !unready() ? finishLine(goal.code, goal.first, input.value, input.value.slice(0, userCaret).split('\n').length - 1, goal.score) : null;
            const out = (finishing ? (finishTo != null ? {result: {plan: '', steps: [{say: 'Here is how I would finish it.', code: finishTo, explain: ''}], closing: ''}}
                    : {reason: unready() ? 'I know which solution you are writing, but its pseudocode isn\'t written yet, so I can\'t finish its line. Try again in a moment.' : 'I am not sure which line you mean: put the cursor on it and ask again.'})
                : (scope === 'quiz' ? await invokeExpert('code_quiz', {...where, ...quizCast(), mode: 'ask', request, asked: askedQuestions.slice(-20), history: series?.turns ?? []})
                : scope === 'grade' ? await invokeExpert('code_quiz', {...where, ...quizCast(), mode: 'grade', question: pending!.question, kind: pending!.kind,
                    answer_key: pending!.answerKey, setup: pending!.setup, answer: request})
                // While pairing, the scene is shown only when the learner asks for something: a presentation of its
                // own pulls them away from the line they are typing.
                : await invokeExpert('code_assist', {...where, scope, ...liveContext(), ...(cast.length ? {participants: forExpert()} : {}), ...(presenterStyleNow() ? {presenter_style: presenterStyleNow()} : {}), ...((extra.derivation ?? derivingBrief()) ? {derivation: extra.derivation ?? derivingBrief()} : {}), ...(extra.states?.length ? {derivation_states: extra.states} : {}), request: proposed ? `Do the fix you just proposed: ${proposed}` : request, ...(scope === 'hunt' && hunt ? {secret: `${hunt.found ? 'FOUND. ' : ''}${hunt.secret}`.slice(0, 600), hints: hunt.hints} : {}), present: presenterOn() && !canvasOn() && !STAGED.has(scope) && scope !== 'hunt' && (!pairing || scope === 'ask'), hint_level: pairing ? hintLevel() : 'direct', last_said: said.slice(0, 600), recent_turns: recentTurns(), ...canvasFor(), ...(visualOf() ? {structure: structureSummary(visualOf()!.json).slice(0, 4000)} : {}), cursor: input.value.slice(0, userCaret).split('\n').length,
                    issues: openIssues(), ...(improve ? {record: await recordOfSlips()} : {}),
                    // Pairing: what was celebrated already, so the turn names only new achievements.
                    ...(scope === 'pair' ? {achieved: (attempt.achieved ?? []).slice(-MAX_ACHIEVED), ...(visualContext() ? {visual: visualContext()} : {})} : {})}))) as {result?: AssistPlan & Partial<QuizAsk> & Partial<QuizGrade>; reason?: string; complete?: boolean; show?: string; quiet?: boolean; answered?: boolean; compare?: boolean; achievements?: Achievement[]};
            waiting.remove();
            if (assisting !== run) throw new Stopped();
            // They asked for a comparison: Compare does that, once this turn is handed back.
            if (out.compare) { compareNext = true;ended = true;return; }
            if (out.answered) proposal = proposedBefore;   // a fix it proposed still stands
            // Pairing: what the learner just achieved is celebrated on their code first, then the partner speaks.
            if (scope === 'pair') {
                await celebrate(out.achievements, 'pair');
                if (assisting !== run) throw new Stopped();
            }
            if (pairing && (scope === 'pair' || scope === 'ask')) pairSaid = out.reason ?? out.result?.steps.at(-1)?.say ?? '';
            if (out.quiet) {
                // Nothing to say at this level. Asked for a hint, it still answers.
                if (hintWas) await say('Nothing looks off so far: keep going.', message('assistant', el('div', 'cp-assist cp-assist-close')).querySelector<HTMLElement>('.msg-body')!, run);
                ended = true;return;
            }
            const bubble = (cls: string) => message('assistant', el('div', `cp-assist ${cls}`)).querySelector<HTMLElement>('.msg-body')!;
            if (!out.result) {
                // Nothing to type: an answer to a question, or nothing to fix, is said like the rest of its help.
                if (out.show && out.reason) {
                    // Shown on the view by the chat, at once: the chat does the talking, so here it is only written.
                    const body = bubble('cp-assist-close');
                    body.innerHTML = renderMarkdown(out.reason, {untrusted: true, glossary: false});
                    void showInChat(out.show, body, true)?.();
                    ended = true;return;
                }
                // Nothing left to write: pairing is done. Below direct only a finished, right block ends it.
                if (scope === 'pair' && out.reason && (out.complete || hintLevel() === 'direct')) pairing = false;modesChanged();
                // The code is done and right: every step of the derivation it was following is done.
                if (scope === 'pair' && out.complete && deriving?.key === blockKey) { deriving.floor = 99;paintDerivationProgress(); }
                if (scope === 'hunt' && out.reason) {
                    // A turn of talk: whether the bug is found now, or was shown.
                    huntDone = !!out.complete;huntShown = !!(out as {shown?: boolean}).shown;
                    await say(out.reason, bubble('cp-assist-close'), run);
                    ended = true;return;
                }
                if (STAGED.has(scope) && out.reason) {
                    // A turn of talk alone: what the candidate said, and whether it waits on the interviewer.
                    candidateWaits = /\?\s*$/.test(out.reason);
                    if (out.complete) candidate = thinking = debugging = false;modesChanged();
                    await say(out.reason, bubble('cp-assist-close'), run);
                    ended = true;return;
                }
                if (['ask', 'fix', 'narrate', 'pair', 'finish'].includes(scope) && out.reason) {
                    const body = bubble('cp-assist-close');
                    // Pairing done, and the code right: said as plainly as a perfect review, whatever the names.
                    if (scope === 'pair' && out.complete) {
                        canvas.clearCrosses();
                        // The code is complete and right: Visual Cue shows the whole diagram, as after any success.
                        completeVisual();
                        body.closest('.chat-msg')?.classList.add('cp-msg-perfect');
                        const badge = el('span', 'cp-verdict cp-verdict-correct');badge.textContent = '✓ Correct';
                        const text = el('div', '');body.append(badge, text);
                        await say(out.reason, text, run);
                        offerNextBlock();
                    } else await say(out.reason, body, run);
                    ended = true;return;
                }
                message('assistant', Object.assign(el('div', 'cp-report-reason'), {textContent: out.reason ?? 'No help came back.'}));
                return;
            }
            const r = out.result;
            if (STAGED.has(scope)) { candidateWaits = /\?\s*$/.test(r.closing ?? '');if ((r as {complete?: boolean}).complete) candidate = thinking = debugging = false;modesChanged(); }
            if (scope === 'pair' && r.needs_fix) proposal = r.steps[r.steps.length - 1]?.say ?? '';
            if (scope === 'hunt') { huntDone = !!(r as {complete?: boolean}).complete;huntShown = huntDone && !!r.needs_fix; }
            dropKept();   // the assistant takes over: its own selections from here
            reportSummary.textContent = scope === 'quiz' ? '✦ setting a question' : scope === 'grade' ? '✦ checking your answer' : '✦ AI at the keyboard';
            // Pairing says what each line is for in that line's step: no plan before it.
            if (r.plan && scope !== 'pair' && scope !== 'finish') {
                if (r.steps[0]?.say && speakOn()) window.algebenchPrepareSpeech?.(r.steps[0].say.replace(/[`*_]/g, ''), voiceOf(speakerOf(r.steps[0].speaker, cast) ?? lead(cast)));
                await say(r.plan, bubble('cp-assist-plan'), run);
            }
            selectedTo = 0;
            // Each step can be played again by itself: its words, and the change it made.
            const turn = recording;
            const closeStep = () => { const last = turn?.steps.at(-1);if (last && turn) last.to = turn.said.length; };
            // Steps said by invited participants are theirs: tagged with their name, not numbered among the assistant's.
            const ownSteps = r.steps.filter(s => !speakerOf(s.speaker, cast));
            // Each step's speech is fetched while the one before it plays, so the next starts without the wait.
            const prepare = (step: AssistStep | undefined) => {
                if (step?.say && speakOn()) window.algebenchPrepareSpeech?.(step.say.replace(/[`*_]/g, ''), voiceOf(speakerOf(step.speaker, cast) ?? lead(cast)));
            };
            // Animations asked for now, while the first steps play, so each is ready by its step.
            for (const s of r.steps) if (s.animate?.trim()) s._anim = requestAnimation({topic: s.animate, context: animationContext(s.say, request), structure: visualOf()?.json});
            for (const [at, step] of r.steps.entries()) {
                // A step with nothing to say, type or point at shows nothing: no empty bubble under a name.
                if (!step.say?.trim() && !step.explain?.trim() && !step.code && !step.clear && !step.select) continue;
                prepare(r.steps[at + 1]);
                closeStep();
                // The presenter muted: its steps are the lead's, said in its voice and tagged with its name, still numbered.
                const guest = speakerOf(step.speaker, cast), who = guest ?? lead(cast), k = ownSteps.indexOf(step);
                // Code it: how far it has got, should it be stopped and resumed.
                if (scope === 'all' && codeItAt?.key === blockKey) {
                    const d = findDerivation(lessonCode(), codeItAt.id), to = d ? resolveImplementation(lessonCode()?.codeFiles ?? [], d.to) : null;
                    if (d && to) codeItAt.done = Math.max(codeItAt.done, derivationProgress(d, to.code, input.value));
                }
                const body = bubble('cp-assist-step');
                const noun = scope === 'fix' ? 'Fix' : scope === 'narrate' ? 'Part' : scope === 'quiz' ? 'Setting it up' : scope === 'grade' ? 'Look here'
                    : scope === 'pair' ? (hintLevel() !== 'direct' ? HINT_LEVELS.find(h => h.level === hintLevel())!.noun : step.code ? 'Next line' : 'Hint') : scope === 'finish' ? 'Finishing the line' : 'Step';
                const head = el('div', 'cp-assist-head');
                head.textContent = ownSteps.length > 1 && scope !== 'quiz' && scope !== 'grade' ? `${noun} ${k + 1} of ${ownSteps.length}` : scope === 'next' ? 'Next step' : noun;
                if (who) { if (guest) head.replaceChildren(speakerTag(who));else head.prepend(speakerTag(who), ' ');asGuest(body, who); }
                const thought = el('div', 'cp-assist-say');
                body.append(head, thought);
                // What it says later in this bubble has its room from the start, so the bubble keeps its height.
                const caught = step.draft && step.notice ? toCome('cp-assist-say cp-assist-notice', step.notice, body) : null;
                const why = step.explain ? toCome('cp-assist-why', step.explain, body) : null;
                // A step that types nothing points first, then talks; one that types points at what it typed, after.
                // Emptying the editor (asked for) is typing too: every line deleted.
                const types = step.clear ? !!input.value : !!step.code && step.code !== input.value;
                // Code it: each step, talk or move, says which derivation step it is on: the ones before it are done.
                // Let me code: the assistant says which step the learner's code is on, whatever its wording.
                if (step.derivation_step && deriving?.key === blockKey) { deriving.floor = Math.max(deriving.floor ?? 0, step.derivation_step - 1);paintDerivationProgress(); }
                if (turn && scope !== 'quiz' && scope !== 'grade') {
                    const rec: StepRecord = {from: turn.said.length, to: -1, before: input.value, after: types ? (step.clear ? '' : step.code) : null};
                    turn.steps.push(rec);addStepReplay(turn, rec, body);
                }
                clearSelection();
                // Judging an answer explains like a teacher at a board: what it types comes first, in silence, then
                // it points at it ("Look here") and talks. Elsewhere it thinks aloud first, then types.
                if (scope === 'grade' && types) {
                    head.hidden = true;thought.hidden = true;
                    await typeTo(step.code, run);
                    markAssisted(exactBefore);
                    // Pointing at what it means, else at the end of what it typed: either way there is now code to see.
                    if (!step.select || !selectText(step.select, step.select_line)) placeCaret(input.value.length);
                    head.hidden = false;thought.hidden = false;
                    recordAct = () => { if (step.select) selectText(step.select, step.select_line); };
                    await say(step.say, thought, run, who);
                    if (why) await say(step.explain, why, run, who);
                    continue;
                }
                const shown = !types && !!step.select && selectText(step.select, step.select_line);
                // Code it: the code about to change is selected while it is talked about, then changed.
                if (types && extra.derivation && !step.clear) selectChange(step.code);
                // "Look here" only when there is something to look at: a step pointing at nothing is talk.
                head.hidden = scope === 'grade' && !shown && !guest;
                // What it draws goes with what it says, as at a board; what is about to be typed isn't there to draw on yet.
                // Replayed, the code is already there: what it points at and draws goes with the words.
                recordAct = () => { if (step.select) selectText(step.select, step.select_line);return drawOnCode(step); };
                await Promise.all([say(step.say, thought, run, who), types ? null : drawOnCode(step)]);
                if (!types) {
                    if (why) await say(step.explain, why, run, who);
                    if (step.animate?.trim()) await animateStep(step, body, run, who);
                    continue;
                }
                body.classList.add('typing');
                // A slip and its catch: the first version typed, what is wrong with it said, then the fix.
                if (step.draft && step.notice) {
                    await typeTo(step.draft, run);
                    body.classList.remove('typing');
                    await sleep(500);await say(step.notice, caught!, run);
                    body.classList.add('typing');
                }
                await typeStep(step, run, exactBefore, body);
                const drawn = drawOnCode(step);
                if (why) await say(step.explain, why, run);
                await drawn;
                if (step.animate?.trim()) await animateStep(step, body, run, who);
            }
            closeStep();
            // Pointing: what it asked about stays lit after the hand-back, and the cursor waits where to work.
            if (scope === 'pair' && hintLevel() === 'point') { pointed = selection;leaveOn = r.steps[r.steps.length - 1]?.cursor_line ?? 0; }
            clearSelection();
            if (scope === 'quiz') await poseQuestion(r as QuizAsk, bubble('cp-quiz'), run);
            else if (scope === 'grade') {
                const body = bubble('cp-quiz-verdict');
                const asked = r.verdict === 'question';
                const badge = el('span', `cp-verdict cp-quiz-${r.verdict}`);badge.textContent = QUIZ_VERDICTS[r.verdict ?? ''] ?? 'Checked';
                const text = el('div', '');body.append(badge, text);
                // A question back isn't an answer: the question stays open, its controls with it, for the answer.
                if (!asked) {
                    // Answered: its card keeps the question, not its controls.
                    pending?.card.querySelector('.cp-quiz-controls')?.remove();
                    if (r.verdict === 'incorrect' || r.verdict === 'partly') noteSlips([{code: '', note: `Asked “${(pending?.question ?? '').slice(0, 200)}”, they answered ${r.verdict === 'partly' ? 'only partly right' : 'wrongly'}${own ? `: ${own.slice(0, 150)}` : ''}`}]);
                    quizTurnDone((r.verdict ?? 'partly') as QuizTurn['outcome'], pending?.kind === 'answer' ? own : '');quiz = null;modesChanged();
                    if (isQuizVerdict(r.verdict)) void recordOutside('code-quiz', conceptsTaughtHere(), VERDICT_SCORES[r.verdict]);
                }
                await say(r.feedback ?? '', text, run);
                // Still waiting for the answer: its box comes down under this reply, where the learner is reading.
                const controls = asked && quiz ? quiz.card.querySelector('.cp-quiz-controls') : null;
                if (controls && quiz) { body.append(controls);quiz.card = body; }
                nextAfter = !!series && !asked;
            }
            // Pairing hands the keyboard back without a word: the learner carries on with the line.
            else if (scope === 'pair' && (r as {complete?: boolean}).complete) {
                // Done and right, though someone chipped in on the way: pairing ends as plainly as a perfect review.
                pairing = false;modesChanged();
                completeVisual();countFinished(100);
                if (deriving?.key === blockKey) { deriving.floor = 99;paintDerivationProgress(); }
                canvas.clearCrosses();
                const body = bubble('cp-assist-close');body.closest('.chat-msg')?.classList.add('cp-msg-perfect');
                const badge = el('span', 'cp-verdict cp-verdict-correct');badge.textContent = '✓ Correct';
                const text = el('div', '');body.append(badge, text);
                if (r.closing) await say(r.closing, text, run);
                offerNextBlock();
            }
            else if (scope === 'pair' || scope === 'finish') { if (r.closing && !r.steps.length) { pairing = false;modesChanged();await say(r.closing, bubble('cp-assist-close'), run); } }
            else if (STAGED.has(scope) || scope === 'hunt') { if (r.closing) await say(r.closing, bubble('cp-assist-close'), run); }
            else await say(r.closing || 'Over to you.', bubble('cp-assist-close'), run);
            ended = true;if (scope === 'all' && extra.derivation) codeItAt = null;
        } catch (e) {
            waiting.remove();
            if (!(e instanceof Stopped) && assisting === run) message('assistant', Object.assign(el('div', 'cp-report-reason'), {textContent: (e as Error).message}));
        } finally {
            // Stopped (the keyboard taken back, a failure): the interview is over, before the help row is drawn.
            if (!ended) candidate = thinking = debugging = false;modesChanged();
            report.querySelectorAll('.words-to-come').forEach(w => w.remove());   // stopped before they were said
            if (turnWords.length && key === blockKey) turns.push(`Learner: ${asked && own ? `${own}` : asked ?? ''}\nYou: ${turnWords.join(' ')}`);
            handBack(run, blockKey, exactBefore, assistedBefore, ended);
            endRecording();
            turnsOpen--;
            // The assistant wrote the code to its end: complete for the film too, whoever typed it.
            if (ended && key === blockKey && (scope === 'all' || (assistedCount() > assistedBefore && !!(shownScore ?? score)?.typedAll))) finishFilm();
            if (scope === 'quiz' && quizAsking) { quizAsking = false;modesChanged(); }
            // The question that paused Code it is answered: the derivation carries on from the step it was on.
            if (scope === 'ask' && resumeAfter) { if (ended && key === blockKey) window.setTimeout(resumeCodeIt, 900);else resumeAfter = null; }
            // Any other turn started meanwhile leaves the paused one behind.
            else if (scope !== 'all' && scope !== 'ask') resumeAfter = null;
            if (compareNext && key === blockKey) { void compare(false);return; }
            if (scope === 'hunt' && hunt && key === blockKey) {
                hunt.seen = input.value;
                if (ended && /hint/i.test(asked ?? '')) hunt.hints++;
                if (ended && huntDone && !hunt.found) huntWon(huntShown);
                huntWait();
            }
            if (ended && pairing && key === blockKey) { leavePointing(pointed, leaveOn);trimPairTail();fixProposed = proposal; }
            // In a quiz, a judged answer leads to the next question; pairing, a finished line to the next line.
            if (ended && nextAfter) nextInSeries();
            if (ended && (finishing || (proposed && hintLevel() === 'direct')) && pairing) window.setTimeout(() => { if (pairing && !assisting) void assist('pair'); }, 700);
            else if (pairing) pairWait();
            // The candidate goes on by themself, unless they asked the interviewer something (or were stopped).
            if (ended && candidate && key === blockKey && !candidateWaits) window.setTimeout(() => { if (candidate && !assisting && key === blockKey) void assist('candidate'); }, 900);
            // So does thinking it through: stage after stage, stopping where it asked the learner something.
            if (ended && thinking && key === blockKey && !candidateWaits) window.setTimeout(() => { if (thinking && !assisting && key === blockKey) void assist('think'); }, 900);
            // And the hunt for a bug: stage after stage, stopping where it asked whether that is the one.
            if (ended && debugging && key === blockKey && !candidateWaits) window.setTimeout(() => { if (debugging && !assisting && key === blockKey) void assist('debug'); }, 900);
        }
    }
    /**
     * Ask me a question: the question is said in its card, then waits for the learner. Answered in words, the card
     * takes the answer; answered in code, the keyboard is theirs and the card checks the editor. Either way they can
     * see the expected answer instead, or let it go.
     */
    async function poseQuestion(q: QuizAsk, card: HTMLElement, run: number) {
        const head = el('div', 'cp-assist-head');head.textContent = series ? `Quiz · question ${series.turns.length + 1}` : 'Question';
        const text = el('div', 'cp-quiz-question');
        card.append(head, text);
        await say(q.question, text, run);
        quiz = {question: q.question, kind: q.kind, answerKey: q.answer_key, setup: input.value, card};modesChanged();
        askedQuestions.push(q.question);
        const controls = el('div', 'cp-quiz-controls');
        const button = (label: string, title: string, act: () => void, cls = 'cp-help-btn') => {
            const b = el('button', cls);b.type = 'button';b.textContent = label;b.title = title;b.addEventListener('click', act);return b;
        };
        const reveal = button('Show answer', 'See the answer I expected, without answering', () => {
            if (!quiz || assisting) return;
            const at = quiz.card;controls.remove();
            // The label is for the eye: what is read out is the answer alone.
            const key = el('div', 'cp-quiz-key'), label = el('div', 'cp-assist-head'), body = el('div', '');
            label.textContent = 'Expected answer';body.innerHTML = renderMarkdown(quiz.answerKey, {untrusted: true, glossary: false});
            key.append(label, body);hearAgain(key, quiz.answerKey);void writeOut(body);
            at.append(key);quizTurnDone('shown');quiz = null;modesChanged();
            const spoken = (body.textContent ?? '').replace(/[`*_]/g, '');
            if (series) {
                // In a quiz, the answer is read out, then the next question follows.
                const next = () => nextInSeries();
                if (speakOn() && window.algebenchSpeakText) window.algebenchSpeakText(spoken, next, 'coach');else next();
            } else { offerHelp(at);if (speakOn()) window.algebenchSpeakText?.(spoken, undefined, 'coach'); }
        });
        const skip = button('Skip', 'Let this question go', () => {
            if (!quiz || assisting) return;
            const at = quiz.card;controls.remove();quizTurnDone('skipped');quiz = null;modesChanged();
            if (series) nextInSeries();else offerHelp(at);
        });
        // A quiz ends here, or with any other choice: the question goes, and Help me comes back.
        const end = button('End quiz', 'Stop the quiz here', () => {
            if (assisting) return;
            const at = quiz?.card ?? card;controls.remove();quiz = null;series = null;modesChanged();offerHelp(at);
        }, 'cp-help-btn cp-quiz-end');
        if (q.kind === 'answer') {
            const answer = el('textarea', 'cp-quiz-input');answer.rows = 2;answer.placeholder = 'Your answer… (Enter to send, Shift+Enter for a new line)';
            answer.setAttribute('aria-label', 'Your answer');
            const send = () => { if (answer.value.trim()) void assist('grade', answer.value.trim()); };
            answer.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault();send(); } });
            controls.append(answer, button('Answer', 'Send your answer (Enter)', send, 'cp-help-btn cp-quiz-main'), reveal, skip, ...(series ? [end] : []));
        } else {
            const note = el('div', 'cp-quiz-turn');note.textContent = 'Your turn: change the code in the editor, then check it.';
            controls.append(note, button('Check my answer', 'I judge what you changed in the editor', () => void assist('grade'), 'cp-help-btn cp-quiz-main'), reveal, skip, ...(series ? [end] : []));
        }
        card.append(controls);
        report.scrollTop = report.scrollHeight;
    }
    /** The keyboard is the learner's again: the lines the assistant typed count as seen, and the coach starts from here. */
    /** Lines the assistant made exact are marked as its (✦, ASSIST_FACTOR) as soon as it has typed them. */
    interface ExactBefore { own: Set<number>; /** Of the other solution theirs is recognised as, whose text is `on`. */ other: Set<number>; on: string }
    /** How many lines the assistant typed so far, of the solution being written. */
    const assistedCount = () => { const s = recognised();return (s ? marksOn(s).assisted : attempt.assisted)?.length ?? 0; };
    const exactNow = (): ExactBefore => ({own: new Set((score as PracticeScore | null)?.lines.filter(l => l.similarity === 1).map(l => l.line)), other: exactOther(), on: shownOn});
    function markAssisted(exactBefore: ExactBefore) {
        render(false);
        // Theirs is another solution: its lines are the ones that count, so the assistant's part in it is kept on them.
        const theirs = recognised();
        if (theirs) {
            const typedNow = shownOn === exactBefore.on ? shownScore?.lines.filter(l => l.similarity === 1 && !exactBefore.other.has(l.line) && !l.assisted).map(l => l.line) ?? [] : [];
            if (typedNow.length) { const m = marksOn(theirs);setMarks(theirs, {...m, assisted: [...m.assisted ?? [], ...typedNow]});persist();render(false); }
            return;
        }
        const helped = score?.lines.filter(l => l.similarity === 1 && !exactBefore.own.has(l.line) && !l.assisted).map(l => l.line) ?? [];
        if (helped.length) { attempt.assisted = [...(attempt.assisted ?? []), ...helped];persist();render(false); }
    }
    /** The assistant's hands off the keyboard. */
    function releaseKeyboard(run: number) {
        if (assisting === run) assisting = 0;
        root.classList.remove('cp-assisting');input.readOnly = false;takeBack.hidden = true;aiCaret.hidden = true;clearSelection();questionAnswered();
        reportSummary.textContent = '';
    }
    /** What the assistant typed becomes the attempt, its lines counted as its own. */
    function settleTyped(exactBefore: ExactBefore) {
        attempt.text = input.value;render(false);
        // Not typed by the learner at all: a line the assistant wrote counts a tenth (ASSIST_FACTOR), seen or not.
        markAssisted(exactBefore);
        // What the assistant typed isn't news to the coach: its next review starts from here.
        attempt.reviewed = input.value;lastReviewed = reviewKey(input.value);
        persist();highlight();
    }
    function handBack(run: number, blockKey: string, exactBefore: ExactBefore, assistedBefore: number, ended: boolean) {
        releaseKeyboard(run);
        // The lesson moved on meanwhile (that block's report is gone), or Reset started the block afresh: nothing to hand back.
        if (key !== blockKey || dropped) { dropped = false;return; }
        settleTyped(exactBefore);
        const helped = Math.max(0, assistedCount() - assistedBefore);
        const msg = ended ? report.lastElementChild as HTMLElement : message('assistant', Object.assign(el('div', 'cp-assist cp-assist-close'), {textContent: ownLine('keyboardYours')}));
        if (helped) {
            const note = el('div', 'cp-assist-note');
            note.textContent = `The ${helped === 1 ? 'line' : `${helped} lines`} I typed count${helped === 1 ? 's' : ''} as AI-typed (✦, ${100 * ASSIST_FACTOR}% each). Delete or Reset and type ${helped === 1 ? 'it' : 'them'} from memory for full marks.`;
            msg.querySelector('.msg-body')?.append(note);
        }
        // A question waiting for its answer keeps its own controls; Help me comes back once it is answered.
        // In a quiz, the next question is on its way: no choices in between.
        if (!quiz && !(series && ended)) offerHelp(msg);
        if (quiz?.kind === 'answer') quiz.card.querySelector<HTMLTextAreaElement>('.cp-quiz-input')?.focus();
        else if (pairing) {
            // Pairing: at the end of the line the assistant started, else where the learner was.
            let at = resumeAt >= 0 ? Math.min(resumeAt, input.value.length) : Math.min(userCaretAt, input.value.length);
            if (resumeAt >= 0) {
                const end = input.value.indexOf('\n', at);at = end < 0 ? input.value.length : end;
                // The line it started: how much of it is the assistant's, for the learner's share once they finish it.
                const j = input.value.slice(0, at).split('\n').length - 1, started = (input.value.split('\n')[j] ?? '').trim();
                if (started && !pairStarted.has(j)) pairStarted.set(j, started.length);
            }
            input.focus();input.setSelectionRange(at, at);
        }
        // A talk (the interview, thinking aloud, debugging, a bug hunt): the answer box is where the next words go.
        else if ((candidate || thinking || debugging || hunt) && focusAnswer()) { /* in the answer box */ }
        else { input.focus();input.setSelectionRange(input.value.length, input.value.length); }
        resumeAt = -1;
    }
    /** Stop the assistant; `drop` when its work is being thrown away (Reset), so it hands nothing back. */
    let dropped = false;
    function stopAssist(drop = false) {
        if (!assisting) return;
        releaseFilm();
        assisting = 0;dropped = drop;series = null;pairing = false;modesChanged();clearTimeout(pairIdle);   // taking the keyboard back ends a quiz, and pairing
        root.classList.remove('cp-assisting');input.readOnly = false;takeBack.hidden = true;aiCaret.hidden = true;clearSelection();questionAnswered();
        if (!voiceTaken && window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
    }
    // Another voice started (the chat, the presenter, the Doc): the coach stops going on, its word and any move at the
    // keyboard. That voice silences this one itself. A pairing stays on: only this turn is over.
    let voiceTaken = false;
    window.addEventListener('algebench:voice', e => {
        if ((e as CustomEvent<{owner: string}>).detail.owner === 'coach') return;
        clearInterval(holdTimer);holdTimer = 0;held = null;coachTalking = false;
        if (!assisting) return;
        voiceTaken = true;stopTurn();voiceTaken = false;
    });
    /** Stop the turn alone: a pairing goes on. */
    function stopTurn() {
        const stillPairing = pairing && !!assisting;
        stopAssist();
        if (stillPairing) { pairing = true;modesChanged();pairWait(); }
    }
    takeBack.addEventListener('click', () => stopAssist());

    // ── The live voice at the keyboard (live-voice/code-steps.ts): it asks for steps and shows them one at a time,
    // telling them itself. The same typing, selecting and drawing as in any turn above, without a word said here. ──
    /** Why it can't have the keyboard now, in words for it; '' when it can. */
    function voiceBarred(): string {
        if (!current || !score || input.disabled || !shownNow()) return 'Type Along is not open on any code. Open it with type_along, action open_focus, then prepare.';
        const busy = filmKept ? 'The learner\'s game film is on in the editor (game_film, action stop, ends it)' : comparing ? 'The comparison with the original is open' : alternating ? 'The alternatives are open' : hunt ? 'A bug hunt is on'
            : quiz || series || quizAsking ? 'The coach\'s quiz is on' : candidate || thinking || debugging ? 'The coach is working through the problem in the editor' : replaying ? 'A replay is on'
            : assisting || turnsOpen ? 'The coach is at the keyboard' : '';
        if (busy) return `${busy}, so the keyboard is not free. It is once that is over, or the learner ends it.`;
        return chatTalking() ? 'The app is speaking. Try again once it is over.' : '';
    }
    async function voiceStep(step: VoiceStep, at: number, of: number): Promise<boolean> {
        const run = ++assistSeq, blockKey = key, exactBefore = exactNow();assisting = run;
        clearTimeout(idle);reviewSeq++;   // a review on its way is not shown over it
        clearInterval(holdTimer);holdTimer = 0;held = null;
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();   // the coach's word: chatTalking was asked before
        dropKept();clearSelection();selectedTo = 0;resumeAt = -1;
        root.classList.add('cp-assisting');input.readOnly = true;takeBack.hidden = false;
        reportSummary.textContent = '✦ live voice at the keyboard';
        const body = message('assistant', el('div', 'cp-assist cp-assist-step')).querySelector<HTMLElement>('.msg-body')!, head = el('div', 'cp-assist-head');
        head.textContent = `Live voice${of > 1 ? ` · step ${at + 1} of ${of}` : ''}`;body.append(head);
        if (step.title) { const name = el('div', '');name.textContent = step.title;body.append(name); }
        const types = step.clear ? !!input.value : !!step.code && step.code !== input.value;
        let done = false;
        try {
            if (types) { body.classList.add('typing');await typeStep(step, run, exactBefore, body); }
            else if (step.select) selectText(step.select, step.select_line);
            await drawOnCode(step as AssistStep);
            done = assisting === run;
        } catch (e) { if (!(e instanceof Stopped)) throw e; }
        finally {
            body.classList.remove('typing');
            const lit = done ? selection : null, caret = resumeAt;
            // Taken by another turn meanwhile: the keyboard is that one's.
            if (!assisting || assisting === run) releaseKeyboard(run);
            if (key !== blockKey || dropped) { dropped = false;done = false; }
            else if (types) { settleTyped(exactBefore);noteSession();if (caret >= 0) input.setSelectionRange(caret, caret); }
            // What it points at stays lit while it is talked about, until the learner turns to the editor.
            if (lit && key === blockKey) leavePointing(lit, 0);
            resumeAt = -1;
        }
        return done;
    }
    registerKeyboard({
        unavailable: voiceBarred, place: () => key, text: () => input.value, draws: () => canvasOn(),
        async ask(instruction) {
            const out = await invokeExpert('code_assist', {...await whereFor(focusNow()), scope: 'voice', request: instruction.slice(0, 2500), recent_turns: recentTurns(),
                ...(derivingBrief() ? {derivation: derivingBrief()} : {}), ...canvasFor(), issues: openIssues(), cursor: caretLine() + 1}) as {result?: {steps: VoiceStep[]}; reason?: string};
            return {steps: out.result?.steps, reason: out.reason};
        },
        focus: () => { focusOnShown();return focused; },
        leave: () => { setFocus(false);if (root.classList.contains('open')) flipOpen();return !focused; },
        play: voiceStep, halt: () => stopTurn(), ended: () => { if (pairing) pairWait(); },
    });
    // A toolbar button is the learner's word: whatever the AI is doing stops at once (its turn at the keyboard, a
    // review on its way, anything being said), before the button does its own work. Pairing stays on, as when
    // another voice takes over: only the turn is cut.
    tools.addEventListener('click', e => {
        const b = (e.target as HTMLElement).closest('button');
        if (b && !(filmKept && b === speak)) silenceCoach();   // the speaker is the film's too: it only mutes it
    }, true);
    function silenceCoach() {
        clearTimeout(idle);reviewSeq++;
        clearInterval(holdTimer);holdTimer = 0;held = null;coachTalking = false;
        stopTurn();
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
        // An answer still on its way is dropped when it lands: its waiting dots go now.
        for (const dots of report.querySelectorAll('.cp-msg > .chat-loading')) dots.parentElement!.remove();
        if (/^(reviewing|↻)/.test(reportSummary.textContent ?? '')) reportSummary.textContent = '';
    }
    // Solo: the coach steps out, with every mode it plays a part in, and what calls it can't be pressed. The live voice's
    // own steps at the keyboard go on.
    window.addEventListener('algebench:solo', () => {
        const on = soloOn();
        root.classList.toggle('cp-solo', on);
        for (const b of [coach, hint, compareTool, altTool, questionTool]) b.inert = on;
        if (!on) return;
        if (!codeStepsOpen()) silenceCoach();
        clearQuestion();closeCompare();closeAlternatives();endHunt();
        quiz?.card.querySelector('.cp-quiz-controls')?.remove();quiz = null;series = null;
        candidate = thinking = debugging = pairing = quizAsking = false;clearTimeout(pairIdle);modesChanged();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && assisting) { e.preventDefault();stopAssist(); } });

    /** While pairing, the empty lines at the end go: only the one being written on stays. */
    function trimPairTail() {
        const cut = trimTrailingBlanks(input.value, input.selectionStart);
        if (!cut) return;
        input.setSelectionRange(cut.from, cut.to);insert(cut.insert);
        input.setSelectionRange(cut.caret, cut.caret);
    }
    function insert(text: string) {
        // execCommand keeps the browser's undo history; setRangeText is the fallback.
        if (!document.execCommand('insertText', false, text)) { input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');input.dispatchEvent(new Event('input')); }
    }
    /** Enter gave up the turn: the live voice, if one is on, is shown the code as it is judged. Not twice for the same code. */
    let shownToVoice = '';
    function turnGiven(force = false) {
        const code = reviewKey(input.value);
        if (!input.value.trim() || (!force && code === shownToVoice)) return;
        shownToVoice = code;
        window.dispatchEvent(new CustomEvent('algebench:codeentered'));
    }
    input.addEventListener('keydown', e => {
        if (e.key === 'Tab') {
            e.preventDefault();
            const edit = indentEdit(input.value, input.selectionStart, input.selectionEnd, e.shiftKey, INDENT.length);
            if (!edit) return;
            input.setSelectionRange(edit.from, edit.to);insert(edit.insert);
            input.setSelectionRange(edit.start, edit.end);
        } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.isComposing) {
            // Cmd/Ctrl+Enter gives up the turn as Enter does, with no new line: the hunt hears what was reasoned, a
            // pairing partner takes the line the caret is on, and otherwise the coach reviews at once.
            e.preventDefault();
            const start = input.value.lastIndexOf('\n', input.selectionStart - 1) + 1;
            if (hunt) huntSaid();
            else if (pairing) pairLineDone(input.value.slice(start, input.selectionStart), true);
            else void review(true);
            turnGiven(true);
        } else if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            const start = input.value.lastIndexOf('\n', input.selectionStart - 1) + 1;
            const line = input.value.slice(start, input.selectionStart);
            const indent = /^\s*/.exec(line)![0] + (/[:{[(]\s*$/.test(line) ? INDENT : '');
            insert('\n' + indent);
            // With Shift it is only a new line: the AI doesn't take a turn, and the blank lines at the end are kept, so
            // the learner can leave room.
            const quiet = e.shiftKey;
            if (hunt) { if (!quiet) huntSaid(); }
            else if (pairing) { if (!e.shiftKey) trimPairTail();if (!quiet) pairLineDone(line); }
            else if (coachOn() && !quiet) void review(false);
            if (!quiet && (hunt || pairing || coachOn() || soloOn())) turnGiven();
        }
    });
    input.addEventListener('input', () => {
        fixProposed = '';
        // Typing on ends the celebrations' turn (the review follows at once); those shown stay, following the code.
        if (micro.playing) micro.stop();
        micro.relayout();
        attempt.text = input.value;persist();noteSession();
        render();highlight();markPaired();canvas.edited();
        clearTimeout(idle);
        if (coachOn()) idle = window.setTimeout(() => { void review(false, false, true); }, IDLE_REVIEW_MS);
        pairWait();huntWait();
    });
    input.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) render(false); });

    // ── Game Film (docs/game-film.md): with the learner's leave, the session is recorded, played back in the editor
    // and gone over by the film coach. What is here lends it the editor; practice-film-view.ts is its panel. ──
    const filmStore = createFilmStore();
    /** Recording was just turned on: the review's tab comes in front, once, when the coach has something to say. */
    let filmYields = false;
    let filmLast = '', filmKey = '', filmOpening = false, filmPasted = false, filmSave = 0;
    /** The coach's latest words: they come as they are said, so the film takes them again as it is saved. */
    let filmWords: {body: HTMLElement; set: (text: string) => void}[] = [];
    filmTab.title = 'Game Film: records how you write this code, every keystroke, pause, correction and question, then plays it back in the editor. The coach watches with you: it stops at the moments that mattered, shows on your code what went right or wrong, asks what you were thinking, and says what to practise next. Records only when you turn it on.';
    const film = createFilmView({
        take() {
            if (!current || input.disabled) return 'There is no code open to play the film in.';
            if (!filmKept) {
                if (hunt) return 'A bug hunt is on: end it first, then watch the film.';
                if (quiz || series || quizAsking) return 'A question is waiting for your answer: answer it or end it first, then watch the film.';
                if (comparing) closeCompare();
                if (alternating) closeAlternatives();
                if (assisting) stopAssist();
                if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
                if (root.classList.contains('cp-code-folded')) foldCode(false);
                if (visualTabBtn.getAttribute('aria-selected') === 'true') pickTab('code');
                recorder?.leave('watching the film');
                clearTimeout(idle);clearTimeout(pairIdle);clearTimeout(huntIdle);clearInterval(holdTimer);holdTimer = 0;held = null;reviewSeq++;
                dropKept();clearSelection();micro.clear();
                filmKept = {text: input.value, from: input.selectionStart, to: input.selectionEnd};
                root.classList.add('cp-assisting', 'cp-film-on');canvas.setVisible(false);input.readOnly = true;takeBack.hidden = false;replaying = true;
            }
            return assisting = ++assistSeq;
        },
        running: run => assisting === run,
        hold() { assisting = ++assistSeq;if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.(); },
        release: () => stopAssist(),
        show(s, ai) {
            const lines = s.text.split('\n');
            if (input.value !== s.text || !gutter.querySelector('.cp-film-n')) {
                input.value = s.text;paintLines(lines);highlight();
                gutter.replaceChildren(...lines.map((_, j) => { const row = el('div', 'cp-mark cp-film-n'), n = el('span', 'cp-n');n.textContent = String(j + 1);row.append(n);return row; }));
            }
            clearSelection();
            if (s.b > s.a) drawRange(aiSelection, s.a, s.b, 'cp-ai-sel');
            aiTag.textContent = ai ? '✦ AI' : '● You';
            placeCaret(s.b);
        },
        light(snippet) { clearSelection();selectedTo = 0;if (snippet) selectText(snippet); },
        draw(marks, keep = false) {
            if (!keep) filmCanvas.clear();
            // What it names has to be in the editor as it was then: drawn elsewhere it would mislead.
            return filmCanvas.play(marks.filter(m => (!m.text || input.value.includes(m.text)) && (!m.to_text || input.value.includes(m.to_text))));
        },
        say: (text, into, run) => say(text, into, run),
        about: async () => ({...await whereFor(null), ...liveContext(), ...(presenterStyleNow() ? {presenter_style: presenterStyleNow()} : {})}),
        recordingOn: () => !!prefs.film,
        setRecording(on) {
            if (!on) { stopRecording();return; }
            startFilming();
            filmYields = true;
        },
        recordingNow: () => recorder?.film ?? null,
        flush: () => saveFilm(),
        forget(id) { if (recorder?.film.id === id) { recorder = null;filmWords = [];filmLast = filmKept?.text ?? input.value;paintFilm(); } },
        unfold: () => foldReport(false),
    }, filmStore);
    report.after(film.el);
    // It shares the review's pane: one header, height and fold, two tabs. Its own controls stand on that header.
    reportToggle.before(film.tools);
    /** Recording on, from the code as it is now. */
    function startFilming() {
        prefs.film = true;savePrefs();
        filmLast = filmKept?.text ?? input.value;filmKey = key;paintFilm();
    }
    /** Recording off, its film marked as ended; `closeFilm` saves it. */
    function filmingOff() {
        const ended = recorder?.film;
        if (ended) ended.stopped = true;
        if (prefs.film) { prefs.film = false;savePrefs(); }
        return ended;
    }
    /** Recording turned off: the film ends there and is shown at once, and the coach goes over it if the code was completed.
     *  or they asked for it (`goOver`). With nothing worth a film recorded, the panel stays as it was. */
    function stopRecording(goOver = false) {
        const ended = filmingOff();
        const kept = !!ended && worthKeeping(ended);
        void closeFilm().then(() => openFilmPanel(kept || !film.el.hidden, ended?.id)).then(() => { if (kept && (goOver || ended.done) && !soloOn()) void film.review(ended); });
    }
    function openFilmPanel(on: boolean, id?: string) {
        root.classList.toggle('cp-film-open', on);
        reviewTab.setAttribute('aria-selected', String(!on));filmTab.setAttribute('aria-selected', String(on));film.tools.hidden = !on;
        if (!on) reviewTab.classList.remove('fresh');
        if (on) { foldReport(false);film.setBlock(filmBlock());return film.open(id); }
        film.close();return Promise.resolve();
    }
    reviewTab.addEventListener('click', () => { reviewInView(); });
    filmTab.addEventListener('click', () => void openFilmPanel(true));
    registerFilm({
        now: () => ({...film.now(), recording: !!prefs.film, open: !film.el.hidden && shownNow()}),
        async load() { film.setBlock(filmBlock());await film.load(); },
        async move(what, t) {
            if (!shownNow()) { focusOnShown();await sleep(400); }
            if (!current || !shownNow()) return 'Type Along is not open on any code. Open it with type_along, action open_focus.';
            stopSteps();   // the voice's own steps at the keyboard give way
            if (film.el.hidden) await openFilmPanel(true);
            return film.move(what, t);
        },
    });
    /** Recording shows from the moment it is turned on, typed or not: on the tab, and as a badge in the status bar whose × turns it off. */
    function paintFilm() {
        filmTab.classList.toggle('recording', !!prefs.film);
        if (prefs.film) report.querySelectorAll('.cp-film-offer:not(.cp-film-back)').forEach(o => o.remove());
        // The offer to stop has a live dot while its film is being recorded; after that it only opens the film.
        report.querySelectorAll<HTMLElement>('.cp-film-stop').forEach(paintFilmButton);
        setModes('film', prefs.film ? [{icon: '🔴', label: 'Recording film', title: 'Game Film: your Type along session is being recorded, in this browser. Press its dot or × to stop',
            end: () => stopRecording(), dot: 'Stop recording and open the film', info: filmInfo,
            press: () => { if (!shownNow()) focusOnShown();void openFilmPanel(true, recorder?.film.id); }}] : []);
    }
    const recordingIs = (id?: string) => !!recorder && recorder.film.id === id;
    function paintFilmButton(b: HTMLElement) {
        const live = recordingIs(b.dataset.film);
        b.classList.toggle('recording', live);
        b.textContent = live ? 'Stop and go over it with the coach' : '🎬 Go over it with the coach';
    }
    /** Stops this film's recording, if it goes on, and opens it; the coach goes over it, unless that is done already. */
    function filmButton(of: Film): HTMLElement {
        const b = el('button', 'cp-help-btn cp-film-stop');b.type = 'button';b.dataset.film = of.id;
        b.addEventListener('click', () => {
            if (recordingIs(of.id)) stopRecording(true);
            else void openFilmPanel(true, of.id).then(async () => {
                const now = (await filmStore.list(filmBlock())).find(f => f.id === of.id);   // gone over since the button was shown?
                if (now && !now.review && !soloOn()) void film.review(now);
            });
        });
        paintFilmButton(b);
        return b;
    }
    /** This block's film: the one being recorded, else the latest kept. */
    async function filmHere(): Promise<{film: Film; live: boolean} | null> {
        const at = key;
        await filmReady;
        const live = recorder?.film, last = live ?? (await filmStore.list(filmBlock()))[0];
        return key === at && last && worthKeeping(last) ? {film: last, live: !!live} : null;
    }
    const filmNote = (live: boolean) => live ? 'Your game film is still recording.' : 'There is a game film of you writing it.';
    function filmRow(of: Film, note = ''): HTMLElement {
        const row = el('div', 'cp-film-offer cp-film-back');row.append(...(note ? [note] : []), filmButton(of));
        return row;
    }
    /** Told over the badge: the recording as it stands. */
    function filmInfo(): string[] {
        const f = recorder?.film;
        if (!f) return ['🔴 Recording is on', 'The film begins when you type.', 'Click for the film panel; the dot stops it.'];
        const mine = f.events.filter(e => e.k === 'edit' && !e.by) as {ins: string; del: number}[], n = (k: number, what: string) => `${k} ${what}${k === 1 ? '' : 's'}`;
        const asked = f.events.filter(e => e.k === 'say' && e.who === 'learner').length;
        return [`🔴 Recording · ${clock(filmLength(f))}`, `${f.title}${score ? ` · ${score.lines.filter(l => l.similarity === 1).length} of ${score.lines.length} lines in place` : ''}${f.done ? ' · complete' : ''}`,
            [`${n(mine.reduce((k, e) => k + e.ins.length, 0), 'character')} typed`, `${mine.reduce((k, e) => k + e.del, 0)} erased`, asked ? `${n(asked, 'message')} to the coach` : ''].filter(Boolean).join(' · '),
            'Click for the film panel; the dot stops it and opens the film.'];
    }
    function filmBlock(): string { return current && key ? attemptKey(lessonId(), current.file.path, key) : ''; }
    /** Reached a block: a film left there without being stopped goes on, if the code is still as it left it. */
    async function openFilm() {
        filmLast = input.value;filmKey = key;recorder = null;filmWords = [];
        film.setBlock(filmBlock());paintFilm();
        if (!prefs.film) return;
        const wanted = key, text = input.value;
        filmOpening = true;
        const last = (await filmStore.list(filmBlock()))[0];
        filmOpening = false;
        if (key !== wanted || recorder || !prefs.film) return;
        if (last?.stopped === false && filmText(last) === text) { recorder = new FilmRecorder(last, () => performance.now());recorder.act('Came back to it');paintFilm(); }
        filmTyped();
    }
    /** The recording, started if it is on and there is something to record. */
    function rolling(): FilmRecorder | null {
        if (!prefs.film || hunt || filmKept || filmOpening || !current || filmKey !== key) return null;   // a planted bug's code is not theirs
        if (!recorder) {
            recorder = new FilmRecorder(newFilm(filmBlock(), blockFunction() || current.file.path.split('/').pop()!, filmLast), () => performance.now());
            paintFilm();
        }
        return recorder;
    }
    /** The editor changed (render() is told of every change, whoever made it). */
    function filmTyped() {
        if (filmKey !== key || input.value === filmLast) return;
        const pasted = filmPasted;filmPasted = false;
        const r = rolling();
        if (!r) return;
        r.edit(input.value, assisting ? caretAt : input.selectionEnd, assisting ? 'ai' : pasted ? 'paste' : undefined);
        filmLast = input.value;saveFilmSoon();
    }
    input.addEventListener('beforeinput', e => { filmPasted = e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop'; });
    document.addEventListener('selectionchange', () => {
        if (recorder && !filmKept && !assisting && document.activeElement === input && input.value === filmLast) recorder.caret(input.selectionStart, input.selectionEnd);
    });
    /** A message in the chat, its words taken again later: most come a word at a time. */
    function filmSaid(role: 'user' | 'assistant', body: HTMLElement) {
        if (root.classList.contains('cp-film-open')) {
            if (filmYields && prefs.film && !filmKept && coachPressed()) void openFilmPanel(false);
            else reviewTab.classList.add('fresh');
        }
        if (!prefs.film || filmKept) return;
        filmYields = false;
        if (!recorder && role !== 'user') return;
        const r = rolling();
        if (!r) return;
        filmWords = [...filmWords.slice(-5), {body, set: r.say(role === 'user' ? 'learner' : 'coach', saidIn(body))}];
        saveFilmSoon();
    }
    /** What a message says, without its buttons and choices. */
    function saidIn(body: HTMLElement): string {
        const copy = body.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('button, .cp-help, .cp-film-offer, .cp-quiz-controls, .cp-assist-note, .katex-html, textarea').forEach(n => n.remove());
        copy.querySelectorAll('div, p, li').forEach(n => n.append('\n'));
        return (copy.textContent ?? '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
    }
    // What is pressed around the code: hints, help, modes, folding, all by the name on the button.
    root.addEventListener('click', e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button, [role="button"]');
        if (!recorder || filmKept || !b || film.el.contains(b) || reportGrip.contains(b)) return;
        const name = (b.textContent?.trim() || b.getAttribute('aria-label') || b.title).replace(/\s+/g, ' ');
        const pressed = b.getAttribute('aria-pressed');
        if (name) { recorder.act(`Pressed “${name.slice(0, 80)}”${pressed ? ` (it was ${pressed === 'true' ? 'on' : 'off'})` : ''}`);saveFilmSoon(); }
    }, true);
    window.addEventListener('algebench:codehidden', e => { recorder?.act((e as CustomEvent<{hidden: boolean}>).detail.hidden ? 'Hid the reference code' : 'Showed the reference code'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { recorder?.leave('another tab or app');void saveFilm(); } else if (!filmKept) recorder?.back(); });
    window.addEventListener('pagehide', () => { void saveFilm(); });
    function saveFilmSoon() { if (!filmSave) filmSave = window.setTimeout(() => void saveFilm(), 3000); }
    async function saveFilm(): Promise<void> {
        clearTimeout(filmSave);filmSave = 0;
        for (const w of filmWords) w.set(saidIn(w.body));
        const now = recorder?.film;
        if (now && worthKeeping(now)) await filmStore.put(now);
    }
    /** The recording ends here (turned off, or another block). */
    function closeFilm(): Promise<void> {
        const saved = saveFilm();
        recorder = null;filmWords = [];filmLast = filmKept?.text ?? input.value;paintFilm();
        return saved;
    }
    /** The code is complete. The film goes on until the learner stops it: they may still talk it over, or start again. */
    let stopOffer = 0;
    function finishFilm() {
        const now = recorder;
        if (!now) return;
        now.act('The code is complete');now.film.done = true;saveFilmSoon();
        if (soloOn()) return;   // only the live voice takes part
        clearTimeout(stopOffer);stopOffer = window.setTimeout(() => {   // once the coach has had its last word; one offer, however it was completed
            if (recorder !== now) return;
            const body = el('div', 'cp-assist cp-assist-close');
            body.textContent = 'The code is complete, and your game film is still recording. ';
            body.append(filmButton(now.film));message('assistant', body);
        }, 2500);
    }
    /** The film is off the editor: the learner's own code is back, as they left it. */
    function releaseFilm() {
        if (!filmKept) return;
        const {text, from, to} = filmKept;filmKept = null;filmCanvas.clear();
        input.value = text;input.setSelectionRange(from, to);aiTag.textContent = '✦ AI';
        replaying = false;turnWords = [];root.classList.remove('cp-film-on');canvas.setVisible(canvasOn());
        render(false);highlight();film.stopped();
    }
    paintFilm();
    input.addEventListener('click', () => render(false));
    // Typing, or moving the caret with keys (Enter, arrows, Page Down, Home and End), keeps it in view.
    input.addEventListener('input', followCaret);
    input.addEventListener('keydown', e => { if (/^(Arrow|Page|Home|End|Enter|Backspace|Delete)/.test(e.key)) followCaret(); });
    const paintOpen = () => {
        const open = root.classList.contains('open');
        head.classList.toggle('side-section-folded', !open);
        paintFold(toggle, !open, open ? 'Fold Type along down to its header' : 'Show Type along');
        // The Code panel's titles-only view stops opening the running section by itself while the learner types.
        window.dispatchEvent(new CustomEvent('algebench:practiceopen', {detail: {open}}));
    };
    const flipOpen = () => {
        root.classList.toggle('open');paintOpen();savePrefs();
        // Opened on an empty editor, the coach says how to start, as on reaching an empty block; with code typed, it
        // reviews what is new since its last word.
        if (root.classList.contains('open')) { freshOpen = true;void review(!input.value.trim());standby(); }
        // Folded away, the coach is put aside too: its speech stops and a review still coming isn't shown.
        else hushCoach();
    };
    toggle.addEventListener('click', e => { e.stopPropagation();flipOpen(); });
    head.addEventListener('click', e => {
        if ((e.target as HTMLElement).closest('button, select')) return;
        if (!focused) flipOpen();
        // In focus mode the panel stays open; its title folds the Derivations section instead (Alternatives folds its own).
        else if (!alternating) derivation.toggleFold();
    });
    paintOpen();
    hide.addEventListener('click', () => { if (!current) return;current.setHidden(!current.hidden()); });
    // The Code panel's own Hide code button flips the same switch.
    window.addEventListener('algebench:codehidden', e => hide.setAttribute('aria-pressed', String((e as CustomEvent<{hidden: boolean}>).detail.hidden)));
    coach.addEventListener('click', () => {
        coach.setAttribute('aria-pressed', String(!coachPressed()));savePrefs();paintCoach();
        if (coachOn()) {
            const seq = reviewSeq;
            welcome();void review(false);
            if (reviewSeq === seq && greeting) { const hello = greeting;greeting = '';speakReview(hello); }
        }
        else if (speakPressed() && window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
    });
    hint.addEventListener('click', () => {
        hint.setAttribute('aria-pressed', String(!hintsOn()));savePrefs();
        // On: a hint for where the learner is now, a start if nothing is typed yet.
        if (hintsOn()) void review(false, true);
    });
    speak.addEventListener('click', () => {
        paintSpeak(!speakPressed());savePrefs();
        // On: read the review already shown. Off: stop, if speech is playing.
        if (speakOn()) { if (spoken) speakReview(spoken); }
        else if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
    });
    // Reset throws the typed code away, so it asks once more: the first click arms it ("Sure? Reset"), a second
    // within a few seconds resets. With nothing typed there is nothing to lose, and it resets at once.
    let resetArmed = 0;
    const disarmReset = () => { clearTimeout(resetArmed);resetArmed = 0;reset.textContent = 'Reset';reset.classList.remove('cp-armed');reset.title = 'Start this block again'; };
    reset.addEventListener('blur', disarmReset);
    reset.addEventListener('click', () => {
        if (input.value.trim() && !resetArmed) {
            reset.textContent = 'Sure? Reset';reset.classList.add('cp-armed');reset.title = 'Click again to erase your code and start this block again';
            resetArmed = window.setTimeout(disarmReset, 4000);
            return;
        }
        disarmReset();
        hunt = null;modesChanged();clearTimeout(huntIdle);root.classList.remove('cp-hunting');   // a bug hunt goes with the code it was in
        // Starting afresh ends Help me too: the assistant stops, and its work goes with the rest (a question too).
        stopAssist(true);quiz = null;series = null;pairing = false;modesChanged();clearTimeout(pairIdle);
        attempt = {text: '', peeked: [], reviews: {}, celebrated: [], ...(attempt.slips ? {slips: attempt.slips} : {})};input.value = '';notes = new Map();
        // Visual Cue starts over too: a review still on its way is dropped (it would reveal its cues on the fresh
        // attempt), and the score goes with the code, so a completed one no longer shows the whole diagram.
        reviewSeq++;score = null;
        micro.clear();closeAnimations();pendingCues.clear();meaningOk.delete(key);heardOn.delete(key);lineHints.clear();clearReport();cheer.hidden = true;lastReviewed = '';persist();noteSession();render(false);paintVisual();canvas.clear();clearQuestion();closeAlternatives(false);closeCompare(false);turns = [];input.focus();
        if (hintsOn()) void review(false);
    });
    // The editor's font size, one for each mode: A− and A+ on its header, the size between them back to the default.
    const fontSize = () => (focused ? prefs.focusFont : prefs.font) ?? (focused ? FOCUS_FONT : BASE_FONT);
    const fontDown = tool('A−', 'Smaller code'), fontSizeBtn = tool('', 'Back to the default size'), fontUp = tool('A+', 'Larger code');
    const fontTools = el('span', 'cp-font');fontTools.append(fontDown, fontSizeBtn, fontUp);
    // The font buttons, then the score and the fold at the far right.
    codeHead.insertBefore(fontTools, total);
    function paintFont() {
        root.style.setProperty('--cp-font', `${fontSize()}px`);
        // The chat, its pills and its input box are at 80% of the code's size, though never too small to read.
        const talk = Math.max(MIN_TALK, fontSize() * TALK_OF_CODE);
        root.style.setProperty('--cp-talk', `${talk}px`);root.style.setProperty('--cp-zoom', String(Math.round(talk / TALK_BASE * 1000) / 1000));
        fontSizeBtn.textContent = String(fontSize());
        fontDown.disabled = fontSize() <= MIN_FONT;fontUp.disabled = fontSize() >= MAX_FONT;
        charWidth = 0;   // measured again for what is drawn over the code
        redrawMarks();
        if (comparing) compareView.redraw();
        if (alternating) alt.view.redraw();
    }
    function setFont(size: number | undefined) {
        const next = size === undefined ? undefined : Math.max(MIN_FONT, Math.min(MAX_FONT, size));
        if (focused) prefs.focusFont = next;else prefs.font = next;
        paintFont();savePrefs();
    }
    fontDown.addEventListener('click', () => setFont(fontSize() - (focused ? 2 : 1)));
    fontUp.addEventListener('click', () => setFont(fontSize() + (focused ? 2 : 1)));
    fontSizeBtn.addEventListener('click', () => setFont(undefined));
    // Focus mode: Type along and its coach over the whole page, what is read at twice the size. A switch on the header (shown
    // folded too), Cmd/Ctrl+Shift+Enter from anywhere; Esc leaves, once it has no assistant to stop first.
    const focusBtn = foldButton();
    head.insertBefore(focusBtn, toggle);
    hide.classList.add('cp-hide-tool');
    function paintFocus() {
        focusBtn.innerHTML = focused ? ICON_FOCUS_EXIT : ICON_FOCUS;
        focusBtn.title = focused ? `Leave focus mode (Esc or ${FOCUS_KEYS})` : `Focus mode: only Type along and the coach, the code and the coach's words at twice the size (${FOCUS_KEYS})`;
        focusBtn.setAttribute('aria-label', focusBtn.title);focusBtn.setAttribute('aria-pressed', String(focused));
    }
    setFocus = (on: boolean) => {
        if (on === focused) return;
        if (!on) { closeAlternatives();closeCompare(); }
        focused = on;paintSession();
        // Without the folded panel's body there would be nothing to focus on: entering opens it, and it stays open.
        if (on && !root.classList.contains('open')) flipOpen();
        root.classList.toggle('cp-focus', on);document.body.classList.toggle('cp-focus-mode', on);
        head.classList.toggle('side-section-foldable', !on);toggle.hidden = on;
        // It doesn't fold here, so its header has the room: the toolbar moves up onto it.
        if (on) head.insertBefore(tools, focusBtn);else bodyEl.prepend(tools);
        paintFocus();paintFont();canvas.setVisible(canvasOn());paintVisual();
        setReportHeight(on ? prefs.focusReportHeight ?? focusReportDefault() : prefs.reportHeight ?? REPORT_HEIGHT);
        if (!root.hidden) input.focus();
        retarget();
        // The browser's Back leaves focus mode, as Esc does: entering adds a history entry for Back to take.
        try {
            if (on) window.history.pushState({...(window.history.state ?? {}), cpFocus: true}, '', window.location.href);
            else if (!leavingByBack && window.history.state?.cpFocus) { droppingEntry = true;window.history.back(); }
        } catch { /* a sandboxed page has no history to write */ }
    };
    let leavingByBack = false, droppingEntry = false;
    // Before the lesson's own Back handling (nav-history.ts), which would take the step back with it.
    window.addEventListener('popstate', e => {
        const mine = droppingEntry || focused;
        if (!mine) return;
        e.stopImmediatePropagation();
        // The entry gone back to may hold an older address (the sliders moved since): the lesson stays where it is.
        const query = getStack()[getCursor()];
        if (query !== undefined && query !== window.location.search.replace(/^\?/, '')) {
            try { window.history.replaceState({vs: query}, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash); } catch { /* as above */ }
        }
        if (droppingEntry) { droppingEntry = false;return; }
        // What Esc does, in its order: the assistant stops, a comparison closes, then focus mode ends.
        leavingByBack = true;
        document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
        leavingByBack = false;
        // Something else took that Esc (the assistant was typing): still in focus mode, so Back gets its entry again.
        if (focused) { try { window.history.pushState({...(window.history.state ?? {}), cpFocus: true}, '', window.location.href); } catch { /* as above */ } }
    }, true);
    focusBtn.addEventListener('click', e => { e.stopPropagation();setFocus(!focused); });
    // The Code panel's Type along button: straight into focus mode on the code shown there. A file opened to read, not
    // the one running, is typed in place of the running block (as the panel shows it).
    window.addEventListener('algebench:practicefocus', focusOnShown);
    function focusOnShown() {
        const shown = codeView();
        if (shown && !shown.running && shown.file.id !== current?.file.id) {
            opened = {file: shown.file.id, place: `${state.currentSceneIndex}/${state.currentStepIndex}`};pinned = null;retarget();
        }
        if (!root.hidden) setFocus(true);
    }
    // Anything that opens the chat (an Ask AI anywhere, Cmd-click filling its box) needs it on screen: focus mode
    // covers it, so it ends.
    window.addEventListener('algebench:chatopen', () => setFocus(false));
    // Focus mode hides the chat's Present button, so the toolbar has its own: a second face of the same switch. Turned
    // off from either, what the agent drew on the code hides; turned on, it is back.
    const presenterSwitch = document.getElementById('presenter-toggle-btn');
    if (presenterSwitch) {
        const present = tool('', '');present.classList.add('cp-present-tool', 'cp-alt-keep');present.innerHTML = presenterSwitch.innerHTML;
        tools.insertBefore(present, reset);
        const mirror = () => {
            const on = presenterOn();
            present.setAttribute('aria-pressed', String(on));present.classList.toggle('active', on);
            present.title = presenterSwitch.title;present.setAttribute('aria-label', presenterSwitch.getAttribute('aria-label') ?? 'AI presenter');
            canvas.setVisible(canvasOn());compareView.setVisible(canvasOn());alt.view.setVisible(canvasOn());
        };
        present.addEventListener('click', () => presenterSwitch.click());
        new MutationObserver(mirror).observe(presenterSwitch, {attributes: true, attributeFilter: ['aria-pressed', 'title']});
        mirror();
    }
    // In capture, ahead of the editor's own Cmd/Ctrl+Enter (review now) and Enter.
    document.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || !e.shiftKey || !(e.metaKey || e.ctrlKey) || (root.hidden && !focused)) return;
        e.preventDefault();e.stopPropagation();setFocus(!focused);
    }, true);
    // Registered after the assistant's Esc, which marks the key as used. Compare closes before focus mode does.
    // Esc puts the Question tool down first, before anything else Esc does (focus mode, Compare, the assistant): caught
    // on the way down, so nothing else sees it.
    window.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || (questionTool.getAttribute('aria-pressed') !== 'true' && !editorQuestion.picking && !compareQuestion.picking && !altQuestion.picking)) return;
        e.preventDefault();e.stopPropagation();stopQuestion();
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && comparing && !e.defaultPrevented) { e.preventDefault();closeCompare(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && alternating && !e.defaultPrevented) { e.preventDefault();closeAlternatives(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && focused && !e.defaultPrevented) setFocus(false); });
    paintFocus();paintFont();canvas.setVisible(canvasOn());
    // ── The status bar's Type along pill: shown while a block is being typed ──
    let pill: HTMLButtonElement | null = null;
    /** Edited by the learner: a session on this block, until its editor is emptied (Reset does) or another block's turn
     *  comes. Code found in a block they move to starts none, until they type. */
    function noteSession() {
        if (!current || hunt) return;   // a bug hunt's code is not the learner's
        session = input.value.trim() ? key : '';
        paintSession();
    }
    function paintSession() {
        if (!session || !current) { if (pill) pill.hidden = true;return; }
        if (!pill) {
            const plan = document.getElementById('plan-status') ?? document.getElementById('kg-status');
            const bar = plan?.parentElement ?? document.getElementById('status-bar');
            if (!bar) return;
            pill = document.createElement('button');pill.type = 'button';pill.id = 'practice-status';
            pill.innerHTML = `${ICON_TYPE}<span class="plan-status-label">Type Along</span>`;
            pill.addEventListener('click', () => setFocus(!focused));
            bar.insertBefore(pill, plan);
        }
        const name = blockFunction() || current.file.path.split('/').pop()!;
        pill.hidden = false;pill.classList.toggle('active', focused);
        pill.title = focused ? `Typing ${name}: click to leave focus mode` : `Go on typing ${name}, in focus mode`;
        pill.setAttribute('aria-label', pill.title);
    }
    window.addEventListener('algebench:codeview', retarget);
    window.addEventListener('algebench:navchange', retarget);
    retarget();
}
