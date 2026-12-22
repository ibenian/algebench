/**
 * The Notebook tab (docs/notebook.md §8), in the left dock beside Scenes · Math · Code: the notebook picker (search,
 * open, new, rename, delete), Next question, and the cells. Every cell is drawn with the app's own renderers: markdown
 * (renderMarkdown), structure diagrams (renderStructure), animations (the animation card, embedded, with its player),
 * code (highlightCode). One ⋯ menu a cell. Cells are redrawn only when they change, so a playing animation or a
 * half-written answer survives other changes.
 */
import { SPEAKER_SVG } from '/icons.js';
import { renderMarkdown, makeAiAskButton, sendAiPrompt } from '/labels.js';
import { renderStructure } from '/structure/view.js';
import { planAnimation } from '/structure/animation.js';
import { openAnimationOverlay, replayAnimation, type AnimationOverlay } from '/structure/animation-present.js';
import { highlightCode, lineTokens, paintTokens } from '/code-highlight.js';
import { codeView } from '/code-panel.js';
import { dockFullscreen } from '/dock-fullscreen.js';
import { INTERVIEW_OPENING, INTERVIEW_RESUME, INTERVIEW_SKILLS, analyzeOptionsAsk, cellLine, feedbackBody, hasSpoken, inScope, isInterview, nextMoveSetup, searchNotebooks, snippetText, sourceSummary, type CodeBlanks, type Cell, type InterviewAssessment, type Notebook, type Question, type Visual } from './model.js';
import { SPEECH_LINES, cellSpeech, type SpeechPart } from './speech.js';
import { saidLines } from '/said-lines.js';
import type { ConceptProgress } from './progress.js';
import { openConcept, toggleGlobalExplorer } from '/graph-explorer/knowledge-app.js';
import {
    NOTEBOOK_EVENT, NOTEBOOK_SHOW_EVENT, activeNotebook, lessonFileName, animateCell, busyOps, clearNotebookError, closeNotebook, createNotebook, deleteNotebook, goToSource,
    conceptLabel, conceptProgress, scopeInfo, setScopeChoice, type ScopeChoice, type ScopeInfo, initNotebooks, listNotebooks, nextQuestion, notebookError, varyNextMove, openNotebook, removeCell, renameActive, resetAnswer, setWorking, submitAnswer, toggleCellScope,
    learningObjective, setLearningObjective, questionPattern, setQuestionPattern,
} from './ops.js';
import { ALL_PATTERNS, OBJECTIVES, RANDOM, objectiveById, patternById } from './objectives.js';

const TYPE_LABEL: Record<Cell['type'], string> = {
    student: 'You asked', question: 'Question', text: 'Explanation', diagram: 'Diagram', animation: 'Animation', code: 'Code', card: 'Cheat sheet',
};

/** What the student is writing or choosing in an unanswered question, kept across redraws. */
const drafts = new Map<string, {choices: string[]; text: string}>();

let root: HTMLElement;
let list: HTMLElement;
let status: HTMLElement;
let title: HTMLButtonElement;
let nextBtn: HTMLButtonElement;
/** One thing to say or play: a cell (or part of it); an animation from step `from` on (a Next Move's outcome). */
type SpeechItem = {id: string; part: SpeechPart; from?: number};
let empty: HTMLElement;
const drawn = new Map<string, {el: HTMLElement; sig: string}>();
let drawnFor: string | null = null;
let speakAll: HTMLButtonElement;
let scopeBtn: HTMLButtonElement;
let objectiveBtn: HTMLButtonElement;
let objectivePop: HTMLElement | null = null;
let scopePop: HTMLElement | null = null;
let scopeKey = '';

// ── Scope ──

function scopeLabel(s: ScopeInfo): string {
    if (s.source === 'none') return 'no scope';
    const n = s.ids.length + s.omitted;
    if (s.mode === 'picked') return `${s.ids.slice(0, 2).map(conceptLabel).join(', ')}${n > 2 ? ` +${n - 2}` : ''}`;
    if (s.mode === 'route' && s.stops?.length) return `route ${s.stops.map(x => x.label).join(' → ')} (${n})`;
    if (s.mode === 'selection' && s.focus && s.selected) return `${s.focus.label} · ${s.selected.label}${n > 2 ? ` +${n - 2}` : ''}`;
    if (s.focus) return `${s.focus.label}${n > 1 ? ` +${n - 1}` : ''}`;
    return s.source === 'global' ? `all lessons (${n} concepts)` : s.source === 'lesson' ? `this lesson's ${n} concepts` : `${n} concepts`;
}

function paintScope(): void {
    const s = scopeInfo();
    const cells = activeNotebook()?.scopeCells ?? [];
    const key = JSON.stringify([s.choice, s.source, s.mode, s.focus?.id, s.selected?.id, s.stops?.map(x => x.id), s.ids, s.omitted, s.graph, cells]);
    if (key === scopeKey) return;
    scopeKey = key;
    scopeBtn.textContent = `🎯 ${scopeLabel(s)}${cells.length ? ` + ${cells.length} cell${cells.length > 1 ? 's' : ''}` : ''}`;
    scopeBtn.title = 'What Next question explores (click for the concepts, and how to change it)';
    if (scopePop) fillScope(scopePop);
}

let closeScopeListeners: (() => void) | null = null;
function closeScope(): void {
    scopePop?.remove();scopePop = null;
    closeScopeListeners?.();closeScopeListeners = null;
}

// ── Learning objective and question pattern ──

/** The objective button: the objective, and the pattern when one is chosen (its full names in the tooltip). */
function paintObjective(): void {
    const o = objectiveById(learningObjective()), q = patternById(questionPattern());
    objectiveBtn.textContent = `${o ? o.name : '🎲 Random'}${q ? ` · ${q.name}` : ''} ▾`;
    objectiveBtn.title = `What Next question assesses: ${o ? `${o.name}: ${o.summary}` : 'Random, a mix of learning objectives'}`
        + (o ? `\nQuestion pattern: ${q ? q.name : 'All patterns, taken in turn'}` : '') + '\nClick to choose';
    objectiveBtn.classList.toggle('nb-objective-pattern', !!q);
}

let closeObjectiveListeners: (() => void) | null = null;
function closeObjective(): void {
    objectivePop?.remove();objectivePop = null;
    closeObjectiveListeners?.();closeObjectiveListeners = null;
}

/** The objective popup, the scope popup's kind: the objectives, then the chosen one's question patterns. */
function toggleObjective(): void {
    if (objectivePop) { closeObjective();return; }
    closeScope();
    objectivePop = h('div', 'nb-scope-pop nb-objective-pop');objectivePop.setAttribute('role', 'dialog');objectivePop.setAttribute('aria-label', 'Learning objective');
    fillObjective(objectivePop);
    objectiveBtn.after(objectivePop);
    const down = (e: PointerEvent) => {
        const t = e.target as Node;
        if (objectivePop && !objectivePop.contains(t) && !objectiveBtn.contains(t)) closeObjective();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeObjective(); };
    document.addEventListener('pointerdown', down, true);document.addEventListener('keydown', key, true);
    closeObjectiveListeners = () => { document.removeEventListener('pointerdown', down, true);document.removeEventListener('keydown', key, true); };
}

function fillObjective(pop: HTMLElement): void {
    const group = (name: string, label: string, rows: [string, string, string][], value: string, set: (v: string) => void) => {
        const box = h('div', 'nb-scope-choices');box.setAttribute('role', 'radiogroup');box.setAttribute('aria-label', label);
        for (const [id, text, tip] of rows) {
            const row = h('label', 'nb-scope-choice');row.title = tip;
            const input = h('input');input.type = 'radio';input.name = name;input.value = id;input.checked = value === id;
            input.addEventListener('change', () => { if (input.checked) { set(id);paintObjective();fillObjective(pop); } });
            row.append(input, h('span', '', text));
            box.append(row);
        }
        return box;
    };
    const o = objectiveById(learningObjective());
    pop.replaceChildren(h('div', 'nb-scope-heading', 'Learning objective'),
        group('nb-objective-choice', 'Learning objective', [[RANDOM, '🎲 Random', 'A mix of learning objectives, varied by what was asked before'],
            ...OBJECTIVES.map((x): [string, string, string] => [x.id, x.name, x.summary])], learningObjective(), setLearningObjective));
    if (o) {
        // The patterns of the chosen objective only: a pattern under another objective never pairs with this one.
        pop.append(h('div', 'nb-scope-heading', 'Question pattern'),
            group('nb-pattern-choice', 'Question pattern', [[ALL_PATTERNS, 'All patterns', `Next question takes ${o.name}'s patterns in turn`],
                ...o.patterns.map((q): [string, string, string] => [q.id, q.name, `${q.instruction}\n\nFor example: ${q.example}`])], questionPattern(), setQuestionPattern));
    } else pop.append(h('div', 'nb-scope-note', 'Choose a learning objective to practise one of its question patterns.'));
}

function toggleScope(): void {
    closeObjective();
    if (scopePop) { closeScope();return; }
    scopePop = h('div', 'nb-scope-pop');scopePop.setAttribute('role', 'dialog');scopePop.setAttribute('aria-label', 'Exploration scope');
    fillScope(scopePop);
    scopeBtn.after(scopePop);
    // Any press outside it closes it, a button's included (caught before the button runs, so one that stops its click
    // from bubbling still closes it); so does Escape. Its own button toggles it.
    const down = (e: PointerEvent) => {
        const t = e.target as Node;
        if (scopePop && !scopePop.contains(t) && !scopeBtn.contains(t)) closeScope();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeScope(); };
    document.addEventListener('pointerdown', down, true);document.addEventListener('keydown', key, true);
    closeScopeListeners = () => { document.removeEventListener('pointerdown', down, true);document.removeEventListener('keydown', key, true); };
}

/** The three scopes the popup offers. */
const SCOPE_CHOICES: [ScopeChoice, string, string][] = [
    ['lesson', 'Concepts in this lesson', 'Local scope'],
    ['global', 'Concepts in all lessons', 'Global scope'],
    ['graph', 'Only concepts selected in the Knowledge Graph', ''],
];

function fillScope(pop: HTMLElement): void {
    const s = scopeInfo();
    pop.replaceChildren(h('div', 'nb-scope-heading', 'Scope'));
    // Cells put in scope (from a cell's ◎ or its ⋯ menu): Next question works on them, beside the concepts below.
    const nb = activeNotebook(), cells = (nb?.scopeCells ?? []).map(id => nb!.cells.find(c => c.id === id)).filter((c): c is Cell => !!c);
    if (cells.length) {
        const box = h('div', 'nb-scope-cells');
        box.append(h('div', 'nb-scope-sub', 'Cells in scope: Next question works on these'));
        for (const c of cells) {
            const row = h('div', 'nb-scope-cell');
            row.append(button('nb-link nb-scope-cell-name', `${TYPE_LABEL[c.type]}: ${cellLine(c).slice(0, 70)}`, 'Show this cell', () => {
                jumpToCell(c.id);
            }), button('nb-link', '×', 'Take this cell out of the scope', () => void toggleCellScope(c.id)));
            box.append(row);
        }
        pop.append(box);
    }
    const choices = h('div', 'nb-scope-choices');choices.setAttribute('role', 'radiogroup');choices.setAttribute('aria-label', 'Scope');
    for (const [value, label, note] of SCOPE_CHOICES) {
        const row = h('label', 'nb-scope-choice');
        const input = h('input');input.type = 'radio';input.name = 'nb-scope-choice';input.value = value;input.checked = s.choice === value;
        input.addEventListener('change', () => { if (input.checked) { setScopeChoice(value);scopeKey = '';paintScope(); } });
        row.append(input, h('span', '', label));
        if (note) row.append(h('span', 'nb-scope-note', `(${note})`));
        if (value === 'graph') row.append(button('nb-link', 'Open it', 'Open the Knowledge Graph, to select concepts there', e => {
            e.preventDefault();
            if (s.focus) void openConcept(s.focus.id, 'popup');else void toggleGlobalExplorer();
        }));
        choices.append(row);
    }
    pop.append(choices);
    if (s.choice !== 'graph') { scopeConcepts(pop, s, s.source === 'global'
        ? `Every lesson's concepts (${s.ids.length + s.omitted}); each question draws on a fresh sample of ${s.ids.length}.`
        : s.source === 'lesson' ? `All of this lesson's concepts (${s.ids.length + s.omitted})${s.omitted ? `; each question draws on a fresh sample of ${s.ids.length}` : ''}.`
        : 'No concepts here: questions come from what you ask for and what the notebook holds.');return; }
    const graph = s.graph?.lesson ? 'the lesson\'s Knowledge Graph' : 'the Knowledge Graph';
    const why = s.source === 'graph'
        ? s.mode === 'picked'
            ? `The concepts the tutor picked, shown in ${graph}: ${s.ids.map(id => `**${conceptLabel(id)}**`).join(', ')}. Move the focus there to change it.`
            : s.mode === 'route'
            ? `The route picked in ${graph}${s.stops?.length ? `, **${s.stops.map(x => x.label).join(' → ')}**,` : ''} and every concept along it${s.focus ? `, with the focus, **${s.focus.label}**` : ''}.`
            : s.mode === 'selection'
            ? `The focus in ${graph}, **${s.focus?.label ?? ''}**, with the concept selected there${s.selected ? `, **${s.selected.label}**,` : ''} and the concepts highlighted around it.`
            : s.mode === 'focus'
                ? `The focus in ${graph}: **${s.focus?.label ?? ''}**${s.graph?.lesson && !s.graph.open ? ' (it follows the lesson as you move through its steps)' : ''}.`
                : `What ${graph} shows (it has no focus).`
        : s.source === 'lesson' ? 'Nothing is selected in the Knowledge Graph yet, so this lesson\'s concepts stand in. Select concepts there to narrow it.'
        : 'No concepts: questions come from what you ask for and what the notebook holds.';
    const how = [
        '- **Click a concept** in the Knowledge Graph: it and the concepts highlighted around it join the focus.',
        '- **Shift- or ⌘-click concepts** to pick a route: every concept along it joins.',
        '- **Click the empty canvas** to drop the selection or the route: only the focus stays.',
        '- **Focus another concept**, or **move** to another step: the focus follows.',
        '- **Ask in the chat** for a topic ("quiz me on prefix sums"): your words steer the next question.',
    ].join('\n');
    scopeConcepts(pop, s, why);
    pop.append(h('div', 'nb-scope-title', 'To change it'), markdown(how));
}

/** What Next question explores now, and its concepts with how far the student has got with each. */
function scopeConcepts(pop: HTMLElement, s: ScopeInfo, why: string): void {
    pop.append(h('div', 'nb-scope-title', 'Next question explores'), markdown(why));
    const list = h('div', 'nb-scope-list');
    pop.append(list);
    const draw = (progress: Map<string, ConceptProgress>) => {
        list.replaceChildren(...s.ids.map(id => {
            const p = progress.get(id);
            const chip = h('span', 'nb-scope-chip', conceptLabel(id));
            chip.title = id;
            const m = h('span', 'nb-scope-mastery', !p || !p.evaluated ? (p?.exposures ? 'seen' : 'new') : `${Math.round((p.mastery ?? 0) * 100)}%`);
            m.title = !p || !p.evaluated ? (p?.exposures ? `Seen ${p.exposures}×, not evaluated yet` : 'Not explored yet') : `Mastery ${Math.round((p.mastery ?? 0) * 100)}% from ${p.evaluated} evaluated answer(s)`;
            chip.append(m);
            return chip;
        }));
        if (s.omitted) list.append(h('span', 'nb-scope-more', s.choice === 'graph' ? `+${s.omitted} more not sent` : `+${s.omitted} more, sampled in turn`));
    };
    draw(new Map());
    void conceptProgress(s.ids).then(draw, () => undefined);
}

// ── Speech ──
// The chat's speech path (algebenchSpeakText), as its own speaker `notebook`: one voice at a time, whoever speaks last
// has the page. A run reads cells one after another; another voice taking over, or a stop, ends it.

/** The notebook's own spoken words ("Question.", "Not quite.") in the learner's language: rendered once and kept. */
const say = saidLines('nb', SPEECH_LINES);
const READ_KEY = 'algebench.notebookRead';
/** The cells' font size, as the Code panel's: A− / the size (back to the default) / A+; kept per viewer. The cells'
 *  illustrations scale with it. */
const FONT_KEY = 'algebench.notebookFont', FONT = 12, FONT_MIN = 9, FONT_MAX = 28;
function fontTools(): HTMLElement {
    const wrap = h('span', 'code-font');
    let font = FONT;
    try { const n = Number(localStorage.getItem(FONT_KEY));if (n >= FONT_MIN && n <= FONT_MAX) font = Math.round(n); } catch { /* the default */ }
    const down = button('', 'A−', 'Smaller text', () => set(font - 1)), size = button('', '', 'Back to the default size', () => set(FONT)), up = button('', 'A+', 'Larger text', () => set(font + 1));
    for (const [b, label] of [[down, 'Smaller text'], [size, 'Back to the default size'], [up, 'Larger text']] as const) b.setAttribute('aria-label', label);
    const paint = () => {
        root.style.setProperty('--nb-font', `${font}px`);
        // Illustrations scale with the text (as the Code panel's zoom scales its own).
        root.style.setProperty('--nb-zoom', String(font / FONT));
        size.textContent = String(font);
        down.disabled = font <= FONT_MIN;up.disabled = font >= FONT_MAX;
    };
    function set(next: number): void {
        font = Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(next)));
        try { if (font === FONT) localStorage.removeItem(FONT_KEY);else localStorage.setItem(FONT_KEY, String(font)); } catch { /* not kept */ }
        paint();
    }
    wrap.append(down, size, up);
    paint();
    return wrap;
}
/** Auto-speak: the header's toggle; on, each new cell (and a question's evaluation, when it arrives) is spoken as it
 *  is added. Turning it on reads nothing already there; turning it off stops what it is saying. */
let readAloud = true;
// On by default: off only once the learner turns it off (kept as '0').
try { readAloud = localStorage.getItem(READ_KEY) !== '0'; } catch { /* on */ }
let run = 0;
let speakingId: string | null = null;
/** Which part of that cell speaks: the whole cell, or an answer's evaluation (its own speaker). */
let speakingPart: SpeechPart = 'all';
let queue: SpeechItem[] = [];
let queueAt = 0;
/** The evaluation each question cell had when last drawn: a new one is read when it arrives. */
const evaluated = new Map<string, string | undefined>();
/** Each animation card drawn in a cell, by its box: auto-speak plays a new one. */
const animCards = new WeakMap<HTMLElement, AnimationOverlay>();
/** The card auto-speak is playing (its own voice is ours, not another speaker's). */
let playingCard: AnimationOverlay | null = null;
/** A cell's last animation card, to play. */
const cardOf = (id: string): AnimationOverlay | null => {
    const boxes = drawn.get(id)?.el.querySelectorAll<HTMLElement>('.nb-animation');
    const box = boxes?.[boxes.length - 1];
    const o = box ? animCards.get(box) : undefined;
    return o && !o.closed ? o : null;
};
/** Whether an item has something to say or play. */
const hasSpeech = (it: SpeechItem): boolean => {
    if (it.part === 'animation') return !!cardOf(it.id);
    const c = activeNotebook()?.cells.find(x => x.id === it.id);
    return !!c && !!cellSpeech(c, it.part);
};

let speakPoll = 0;
/** Each cell's speaker as the chat's are drawn (msg-speak-btn): idle, loading (fetching the speech), active (playing). */
function paintSpeakButtons(): void {
    const s = window._ensureTTSPlayer?.()?._state;
    for (const [cid, d] of drawn) {
        // The cell's speaker and its evaluation's: each lights for its own part.
        for (const b of d.el.querySelectorAll<HTMLElement>('.nb-cell-speak')) {
            const mine = cid === speakingId && (b.dataset.part ?? 'all') === (speakingPart === 'evaluation' ? 'evaluation' : 'all');
            const state = !mine ? 'idle' : s === 'playing' ? 'active' : 'loading';
            b.classList.toggle('idle', state === 'idle');b.classList.toggle('loading', state === 'loading');b.classList.toggle('active', state === 'active');
            b.title = state === 'idle' ? (b.dataset.idle ?? 'Read aloud') : state === 'loading' ? 'Loading audio (click to cancel)' : 'Playing (click to stop)';
        }
    }
}

function markSpeaking(id: string | null, part: SpeechPart = 'all'): void {
    speakingId = id;speakingPart = part;
    for (const [cid, d] of drawn) {
        d.el.classList.toggle('nb-speaking', cid === id);
    }
    paintSpeakButtons();
    // While a cell speaks, its button follows the player: loading, then playing (as a chat message's does).
    clearInterval(speakPoll);
    if (id) speakPoll = window.setInterval(paintSpeakButtons, 100);
    const el = id ? drawn.get(id)?.el : null;
    // What is spoken shows: an evaluation its box, an animation its card (the last one, under the answer), not the
    // question above them; a working-cell announcement doesn't move the list (the student just clicked the cell).
    const part2 = el && part === 'animation' ? [...el.querySelectorAll<HTMLElement>('.nb-animation')].at(-1) : null;
    if (el && part !== 'working') revealCell(part === 'evaluation' ? el.querySelector<HTMLElement>('.nb-eval') ?? el
        : part2 ? part2.closest<HTMLElement>('.nb-visual') ?? part2 : el);
}

/** The student makes a cell the working cell: with the notebook's speaker on, it says so. */
async function makeWorking(id: string): Promise<void> {
    await setWorking(id);
    if (readAloud && activeNotebook()?.workingCellId === id) speak([{id, part: 'working'}]);
}

/** Read `items` in turn: a new run, which ends the one before it (the last speech started wins). */
function speak(items: SpeechItem[]): void {
    // Nothing to say (a diagram, code): what is speaking goes on.
    if (!items.some(hasSpeech)) return;
    const mine = ++run;
    if (playingCard) { playingCard.el.querySelector<HTMLButtonElement>('.sv-anim-play')?.click();playingCard = null; }
    queue = items;queueAt = 0;
    const next = () => {
        if (mine !== run) return;
        const nb = activeNotebook();
        while (queueAt < queue.length) {
            const item = queue[queueAt++]!;
            if (item.part === 'animation') {
                // An animation, played on its card (frames and its own words), the run going on when it is done.
                const o = cardOf(item.id);
                if (!o) continue;
                markSpeaking(item.id);playingCard = o;
                void replayAnimation(o, item.from).finally(() => { if (playingCard === o) playingCard = null;next(); });
                return;
            }
            const cell = nb?.cells.find(c => c.id === item.id);
            const text = cell ? cellSpeech(cell, item.part, say) : '';
            if (!text) continue;
            markSpeaking(item.id, item.part);
            // A question is read as written: a rewrite in character can drop its options' words, or answer it.
            window.algebenchSpeakText?.(text, next, 'notebook', null, cell?.type === 'question' && item.part === 'all');
            return;
        }
        markSpeaking(null);
    };
    next();
}

/** Cells added by one operation arrive in quick succession (an explanation, its diagram, its animation): gathered for
 *  a moment and spoken as one run, so the last of them doesn't cut off the first. */
let autoBatch: SpeechItem[] = [];
let autoTimer = 0;
function autoSpeak(items: SpeechItem[]): void {
    autoBatch.push(...items);
    clearTimeout(autoTimer);
    autoTimer = window.setTimeout(() => { const b = autoBatch;autoBatch = [];speak(b); }, 350);
}

function stopSpeaking(): void {
    const was = speakingId;
    run++;queue = [];autoBatch = [];clearTimeout(autoTimer);
    if (playingCard) { playingCard.el.querySelector<HTMLButtonElement>('.sv-anim-play')?.click();playingCard = null; }
    markSpeaking(null);
    if (was) window.algebenchStopTTS?.();
}

/**
 * A cell going: whatever it is saying stops. Its words read aloud (or the run reading from it), and its animation card
 * playing on its own (its ▶): paused, so its words stop too.
 */
function silenceCell(id: string): void {
    const el = document.querySelector<HTMLElement>(`.nb-cell[data-cell="${id}"]`);
    if (speakingId === id || (playingCard && el?.contains(playingCard.el))) { stopSpeaking();return; }
    let paused = false;
    el?.querySelectorAll<HTMLButtonElement>('.sv-anim-play').forEach(b => {
        if (/pause/i.test(b.title || b.getAttribute('aria-label') || '')) { b.click();paused = true; }
    });
    if (paused) window.algebenchStopTTS?.();
}

function setReadAloud(on: boolean): void {
    readAloud = on;
    try { localStorage.setItem(READ_KEY, on ? '1' : '0'); } catch { /* not kept */ }
    paintSpeakAll();
    if (!on) {
        stopSpeaking();
        // Whatever the notebook set speaking stops too, even between two cells or after its run moved on (a card's
        // animation, a reading still playing out): off means quiet now.
        if (window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
    }
}

/** Operations that add cells at the end: while one runs, a placeholder cell there says what is coming. */
const APPENDING = ['question', 'explain', 'animate'];
let pending: HTMLElement | null = null;
function paintPending(): void {
    const label = APPENDING.map(k => busyOps().get(k)).find(Boolean);
    if (!label) { pending?.remove();pending = null;return; }
    const fresh = !pending;
    if (!pending) {
        pending = h('section', 'nb-cell nb-pending');
        pending.setAttribute('role', 'status');
        // The chat's thinking dots (chat-loading), then what is being written.
        const dots = h('div', 'chat-loading');dots.innerHTML = '<span></span><span></span><span></span>';
        pending.append(dots, h('span', 'nb-pending-label'));
    }
    pending.querySelector('.nb-pending-label')!.textContent = label;
    if (list.lastElementChild !== pending) list.append(pending);
    if (fresh) revealCell(pending);
}

function paintSpeakAll(): void {
    speakAll.classList.toggle('active', readAloud);speakAll.setAttribute('aria-pressed', String(readAloud));
    speakAll.title = readAloud ? 'Auto-speak is on: each new cell is spoken as it is added (click to turn off)' : 'Auto-speak: speak each new cell as it is added';
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
};
const button = (cls: string, text: string, title2: string, onClick: (e: MouseEvent) => void): HTMLButtonElement => {
    const b = h('button', cls, text);b.type = 'button';b.title = title2;b.setAttribute('aria-label', title2);
    b.addEventListener('click', e => { e.stopPropagation();onClick(e); });
    return b;
};

export function setupNotebook(): void {
    const host = document.getElementById('dock-tab-notebook');
    if (!host) return;
    root = host;
    root.classList.add('nb-root');
    // Only the cells scroll: something brought into view (a focus, scrollIntoView) must never scroll the tab itself,
    // which would push the header (the notebook, its speaker, Next question) out of sight.
    root.addEventListener('scroll', () => { if (root.scrollTop) root.scrollTop = 0; });
    // Header: the notebook's name (the picker), Next question with its kind.
    const head = h('div', 'nb-head');
    title = button('nb-title', 'Notebook', 'Your notebooks: open, search, new, rename, delete', () => togglePicker());
    title.setAttribute('aria-haspopup', 'menu');
    nextBtn = button('nb-next', '✨ Next question', 'Generate the next question: chosen from your scope, what you are exploring and how your answers went', () => {
        // The expert picks the kind of question from the context (a kind asked for in the chat still goes to it).
        void nextQuestion();
    });
    speakAll = button('nb-speak-all', '', '', () => setReadAloud(!readAloud));
    speakAll.innerHTML = SPEAKER_SVG;
    paintSpeakAll();
    // Fullscreen, as the Code panel's: the notebook covers the scene panel and the view, up to the right panel.
    const full = document.createElement('button');full.type = 'button';full.className = 'code-full-btn nb-full-btn';
    dockFullscreen(full, {tab: 'notebook', bodyClass: 'notebook-fullscreen', ariaLabel: 'Fullscreen notebook',
        title: 'Fullscreen notebook: cover the scene panel and the view, keeping the chat',
        // The notebook picker, the scope popup and the objective popup take their own Esc first.
        keepOnEscape: () => !!(picker || scopePop || objectivePop)});
    // The notebook and its speaker on top; making the next question below.
    head.append(title, fontTools(), speakAll, full);
    // Next question at the bottom, where the question it writes will appear.
    const foot = h('div', 'nb-foot');
    // What Next question explores: always in sight, and how to change it, one click away.
    scopeBtn = button('nb-scope', '', '', () => toggleScope());
    scopeBtn.setAttribute('aria-haspopup', 'dialog');
    // What Next question assesses: one learning objective, or Random (a mix, chosen from what was asked before).
    // Within it, one of its question patterns, or All patterns (taken in turn).
    objectiveBtn = button('nb-objective', '', '', () => toggleObjective());
    objectiveBtn.setAttribute('aria-haspopup', 'dialog');objectiveBtn.setAttribute('aria-label', 'Learning objective and question pattern');
    paintObjective();
    foot.append(nextBtn, objectiveBtn, scopeBtn);
    paintScope();
    // The scope follows the graph (a focus, Local/Global, an expansion) and the lesson (a step, a scene).
    let scopeTimer = 0;
    const later = () => { clearTimeout(scopeTimer);scopeTimer = window.setTimeout(paintScope, 150); };
    for (const ev of ['algebench:kgchange', 'algebench:navchange', 'algebench:lessonload', 'algebench:stepchange']) window.addEventListener(ev, later);
    status = h('div', 'nb-status');status.setAttribute('role', 'status');
    list = h('div', 'nb-cells');
    empty = h('div', 'nb-empty');
    root.append(head, status, list, foot);
    window.addEventListener(NOTEBOOK_EVENT, paint);
    // The title bar shows the active notebook beside the lesson's file; a click opens it.
    const badge = document.getElementById('notebook-badge');
    if (badge) {
        const paintBadge = () => {
            const nb = activeNotebook();
            badge.hidden = !nb;
            badge.querySelector('.nb-badge-name')!.textContent = nb?.name ?? '';
            badge.title = nb ? `Active notebook: ${nb.name} (${nb.cells.length} cells). Click to open it.` : '';
        };
        badge.addEventListener('click', show);
        window.addEventListener(NOTEBOOK_EVENT, paintBadge);
        paintBadge();
    }
    window.addEventListener(NOTEBOOK_SHOW_EVENT, e => {
        show();
        // A cell to go to: once the tab has painted it.
        const cell = (e as CustomEvent<{cell?: string}>).detail?.cell;
        if (cell) {goTo = cell;goToTries = 0;goToPending();}
    });
    // Another voice took the page (the chat, a walk-through, an animation): this run is over.
    window.addEventListener('algebench:voice', e => {
        const owner = (e as CustomEvent<{owner?: string}>).detail?.owner;
        if (owner === 'animation' && playingCard) return;   // the card auto-speak is playing
        if (owner !== 'notebook' && speakingId) { run++;queue = [];playingCard = null;markSpeaking(null); }
    });
    void initNotebooks();
    paint();
}

/** Open the side dock on the Notebook tab. */
function show(): void {
    const panel = document.getElementById('scene-dock-panel');
    if (panel && !panel.classList.contains('open')) document.getElementById('scene-dock-toggle')?.click();
    const tab = document.querySelector<HTMLButtonElement>('.dock-tab[data-dock-tab="notebook"]');
    if (tab && !tab.classList.contains('active')) tab.click();
}

function paint(): void {
    const nb = activeNotebook();
    const ops = busyOps();
    title.textContent = nb ? `📓 ${nb.name} ▾` : '📓 No notebook ▾';
    paintScope();   // its label counts the cells in scope
    nextBtn.disabled = ops.has('question');
    const err = notebookError();
    status.replaceChildren();
    // A new cell on its way shows as a placeholder at the end (paintPending); the rest of the work, up here.
    for (const [key, label] of ops) if (!APPENDING.includes(key)) status.append(h('div', 'nb-busy', label));
    if (err) {
        const e = h('div', 'nb-error', err);
        e.append(button('nb-link', '×', 'Dismiss', () => clearNotebookError()));
        status.append(e);
    }
    // A notebook just opened: its cells were there already (not scrolled to, not spoken).
    const switched = drawnFor !== (nb?.id ?? null);
    if (switched) { if (speakingId) stopSpeaking();drawn.clear();evaluated.clear();list.replaceChildren();drawnFor = nb?.id ?? null; }
    if (!nb || !nb.cells.length) {
        empty.innerHTML = nb
            ? 'Empty so far. Ask a question in the chat ("why does sliding window fail with negative numbers?"), press <b>Next question</b>, or add a diagram or animation with its 📓 button.'
            : 'A notebook keeps what you explore: your questions, the AI\'s questions and your answers, explanations, diagrams and animations. Press <b>Next question</b> or ask in the chat to start one, or open one from the menu above.';
        list.replaceChildren(empty);drawn.clear();
        paintPending();
        return;
    }
    empty.remove();
    const keep = new Set(nb.cells.map(c => c.id));
    for (const [id, d] of drawn) if (!keep.has(id)) { d.el.remove();drawn.delete(id); }
    let prev: HTMLElement | null = null;
    // A cell added since the last paint is scrolled into view, whole; not the cells there when the notebook opened.
    const opening = switched;
    const toRead: SpeechItem[] = [];
    let added: HTMLElement | null = null;
    for (const c of nb.cells) {
        const evNow = c.type === 'question' && c.evaluation ? c.evaluation.id : undefined;
        const evBefore = evaluated.get(c.id)?.split('+')[0];
        const existed = drawn.has(c.id);
        const sig = JSON.stringify(c) + (ops.has(`eval:${c.id}`) ? '|e' : '') + (ops.has(`anim:${c.id}`) ? '|a' : '') + (inScope(nb, c.id) ? '|s' : '');
        let d = drawn.get(c.id);
        if (!d || d.sig !== sig) {
            const el = drawCell(c, nb);
            if (d) {
                // Something new inside a cell already there (an animation or a diagram added under an answer, by
                // Animate explanation): that is what comes into view.
                const visuals = (x: HTMLElement) => [...x.querySelectorAll<HTMLElement>('.nb-animation, .nb-diagram')];
                const was = visuals(d.el).length, now = visuals(el);
                d.el.replaceWith(el);
                if (!opening && now.length > was) added = now.at(-1)!.closest<HTMLElement>('.nb-visual') ?? now.at(-1)!;
            } else if (!opening) added = el;
            if (readAloud && !opening) {
                // Reading aloud: a new cell is read when it comes; a question's evaluation, when it arrives.
                const ev = c.type === 'question' && c.evaluation ? `${c.evaluation.id}${c.evaluation.visual?.animation ? '+a' : ''}` : undefined;
                const was = evaluated.get(c.id);
                if (!d) toRead.push({id: c.id, part: c.type === 'animation' ? 'animation' : 'all'});
                else if (ev && was !== ev) {
                    // A new evaluation is read, then its animation played; an animation added to it later, played.
                    if (!was || was.split('+')[0] !== ev.split('+')[0]) toRead.push({id: c.id, part: 'evaluation'});
                    if (ev.endsWith('+a')) toRead.push({id: c.id, part: 'animation'});
                }
            }
            // A Next Move question plays its setup when it comes, then asks (read, when reading aloud); its outcome
            // plays when the answer's evaluation comes, before the evaluation is read.
            if (c.type === 'question' && c.question.move && !opening) {
                const mine = (x: SpeechItem) => x.id === c.id;
                if (!d && !c.evaluation) {
                    const read = toRead.some(x => mine(x) && x.part === 'all');
                    for (let i = toRead.length - 1; i >= 0; i--) if (mine(toRead[i]!)) toRead.splice(i, 1);
                    toRead.push({id: c.id, part: 'animation'}, ...(read ? [{id: c.id, part: 'all' as const}] : []));
                } else if (d && evNow && evBefore !== evNow) {
                    const at = toRead.findIndex(x => mine(x) && x.part === 'evaluation');
                    const reveal: SpeechItem = {id: c.id, part: 'animation', from: c.question.move.pause};
                    if (at >= 0) toRead.splice(at, 0, reveal);else toRead.push(reveal);
                    for (let i = toRead.length - 1; i >= 0; i--) if (mine(toRead[i]!) && toRead[i]!.part === 'animation' && toRead[i] !== reveal) toRead.splice(i, 1);
                }
            }
            d = {el, sig};drawn.set(c.id, d);
            if (!opening && existed && evNow && evBefore !== evNow) added = el.querySelector<HTMLElement>('.nb-eval') ?? el;
        }
        if (c.type === 'question') evaluated.set(c.id, c.evaluation ? `${c.evaluation.id}${c.evaluation.visual?.animation ? '+a' : ''}` : undefined);
        d.el.classList.toggle('nb-speaking', c.id === speakingId);
        d.el.classList.toggle('working', c.id === nb.workingCellId);
        const tag = d.el.querySelector<HTMLButtonElement>('.nb-working-tag');
        if (tag) paintWorkingTag(tag, c.id === nb.workingCellId);
        if (prev ? prev.nextElementSibling !== d.el : list.firstElementChild !== d.el) (prev ? prev.after(d.el) : list.prepend(d.el));
        prev = d.el;
    }
    if (added) revealCell(added);
    // A notebook just opened starts at its end, where the last work is: a jump, not a glide.
    if (opening) atBottom = true;
    if (atBottom) jumpToBottom();
    goToPending();
    paintSpeakButtons();
    if (toRead.length) autoSpeak(toRead);
    paintPending();
}

/** The notebook just opened and is to start at its end (until it has been shown there, or the student scrolls). */
let atBottom = false, bottomWatch: ResizeObserver | null = null;
/**
 * Jump the cell list to its end, at once (no smooth scroll). A hidden tab has no size yet: the jump waits until the
 * list is shown. Cells that draw late (diagrams, math, colours) grow the list for a moment: it stays at the end while
 * they do, unless the student scrolls away.
 */
function jumpToBottom(): void {
    const jump = () => { list.scrollTo({top: list.scrollHeight, behavior: 'instant'}); };
    bottomWatch?.disconnect();
    let last = -1, settling = 0;
    const settle = () => {
        if (!atBottom) return;
        if (!list.clientHeight) return;   // not shown yet: the observer calls again when it is
        // The student scrolled up since the last jump: leave them there.
        if (last >= 0 && list.scrollTop < last - 4) { stop();return; }
        jump();last = list.scrollTop;
        // Shown and at the end: settled in a moment; what grows later (a cell the student opens) is theirs to scroll to.
        if (!settling) settling = window.setTimeout(stop, 1500);
    };
    const stop = () => { atBottom = false;bottomWatch?.disconnect();bottomWatch = null; };
    bottomWatch = new ResizeObserver(settle);
    bottomWatch.observe(list);
    for (const cell of list.children) bottomWatch.observe(cell);
    requestAnimationFrame(() => requestAnimationFrame(settle));
}

/** Scroll the cell list so `el` (a cell, or a part of one: an evaluation) shows whole (its top, when it is taller than
 *  the list), once it has its size. */
function revealCell(el: HTMLElement): void {
    requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!el.isConnected) return;
        const box = list.getBoundingClientRect(), r = el.getBoundingClientRect();
        const pad = 8;
        const top = r.top - box.top + list.scrollTop - pad;
        const fits = r.height + 2 * pad <= list.clientHeight;
        const target = fits ? Math.max(list.scrollTop, top + r.height + 2 * pad - list.clientHeight) : top;
        const to = Math.min(target, top), far = Math.abs(to - list.scrollTop) > 1.5 * list.clientHeight;
        // Near: glide there; far (the end of a long notebook): jump, as a long smooth scroll only delays it.
        if (Math.abs(to - list.scrollTop) > 1) list.scrollTo({top: to, behavior: far ? 'auto' : 'smooth'});
    }));
}

// ── The picker ──

let picker: HTMLElement | null = null;
function togglePicker(): void {
    if (picker) { picker.remove();picker = null;return; }
    picker = h('div', 'nb-picker');picker.setAttribute('role', 'menu');
    const search = h('input', 'nb-search');search.type = 'search';search.placeholder = 'Search notebooks';search.setAttribute('aria-label', 'Search notebooks');
    const items = h('div', 'nb-picker-list');
    const nb = activeNotebook();
    const actions = h('div', 'nb-picker-actions');
    // In place of the actions: a question, answered here (the app's own panes don't support prompt() or confirm()).
    // `field` asks for a name; without it, a yes or no. Escape or Cancel puts the actions back.
    const ask = (label: string, ok: string, done: (name: string) => void, opts: {field?: string; danger?: boolean} = {}) => {
        const row = h('div', 'nb-picker-ask');
        const input = opts.field !== undefined ? h('input', 'nb-search') : null;
        const yes = button(`nb-link${opts.danger ? ' nb-danger' : ''}`, ok, ok, () => {
            if (input && !input.value.trim()) { input.focus();return; }
            done(input?.value.trim() ?? '');close();
        });
        const back = () => { row.replaceWith(actions); };
        row.append(h('span', 'nb-picker-ask-label', label));
        if (input) {
            input.type = 'text';input.value = opts.field!;input.setAttribute('aria-label', label);
            input.addEventListener('keydown', e => {
                if (e.key === 'Enter') { e.preventDefault();yes.click(); }
                if (e.key === 'Escape') { e.preventDefault();e.stopPropagation();back(); }
            });
            row.append(input);
        }
        row.append(yes, button('nb-link', 'Cancel', 'Cancel', back));
        actions.replaceWith(row);
        (input ?? yes).focus();input?.select();
    };
    actions.append(button('nb-link', '+ New', 'A new notebook', () => ask('Name the new notebook', 'Create', name => void createNotebook(name), {field: lessonFileName()})));
    if (nb) {
        actions.append(button('nb-link', 'Rename', 'Rename this notebook', () => ask('Rename the notebook', 'Save', name => void renameActive(name), {field: nb.name})),
            // Put it away (kept in the list): the next thing added starts a new notebook.
            button('nb-link', 'Close', 'Close this notebook: it stays in the list, and the next item you add starts a new one', () => { void closeNotebook();close(); }),
            button('nb-link nb-danger', 'Delete', 'Delete this notebook', () => ask(`Delete "${nb.name}" and its ${nb.cells.length} cells? This cannot be undone.`,
                'Delete', () => void deleteNotebook(nb.id), {danger: true})));
    }
    let all: Notebook[] = [];
    const fill = () => {
        items.replaceChildren(...searchNotebooks(all, search.value).map(n => {
            const it = button(`nb-picker-item${n.id === nb?.id ? ' current' : ''}`, '', `Open "${n.name}"`, () => { void openNotebook(n.id);close(); });
            it.append(h('span', 'nb-picker-name', n.name), h('span', 'nb-picker-meta', `${n.cells.length} · ${new Date(n.updatedAt).toLocaleDateString()}`));
            return it;
        }));
        if (!items.childElementCount) items.append(h('div', 'nb-picker-none', all.length ? 'No notebook by that name.' : 'No notebooks yet.'));
    };
    search.addEventListener('input', fill);
    picker.append(search, items, actions);
    title.after(picker);
    search.focus();
    void listNotebooks().then(r => { all = r;fill(); }, () => { all = [];fill(); });
    const close = () => { picker?.remove();picker = null;document.removeEventListener('click', outside); };
    const outside = (e: MouseEvent) => { if (picker && !picker.contains(e.target as Node) && e.target !== title) close(); };
    setTimeout(() => document.addEventListener('click', outside));
}

// ── Cells ──

function drawCell(c: Cell, nb: Notebook): HTMLElement {
    // A code cell's class is its own: `nb-code` is the code block inside it (a scroll box of its own).
    const el = h('section', `nb-cell nb-${c.type === 'code' ? 'code-cell' : c.type}`);el.dataset.cell = c.id;
    const bar = h('div', 'nb-cell-bar');
    bar.append(h('span', 'nb-cell-type', TYPE_LABEL[c.type]));
    // On every cell: the working cell's mark, or (on the others) the button that makes it the working cell.
    const working = button('nb-working-tag', '', '', () => { if (activeNotebook()?.workingCellId !== c.id) void makeWorking(c.id); });
    paintWorkingTag(working, c.id === nb.workingCellId);
    bar.append(working);
    // In scope: Next question works on this cell (beside the concepts in scope). Shown only while it is; ⋯ adds it.
    if (inScope(nb, c.id)) {
        el.classList.add('nb-in-scope');
        bar.append(button('nb-scope-tag', '◎ in scope', 'In scope: Next question works on this cell. Click to take it out', () => void toggleCellScope(c.id)));
    }
    if (c.source && (c.source.view || c.source.code || c.source.concept)) {
        bar.append(button('nb-source', `↗ ${sourceSummary(c.source).replace(/^from /, '')}`, 'Go to where this came from', () => void goToSource(c.source!)));
    }
    if (cellSpeech(c)) {
        // Its own speaker, as a chat message's: read it aloud, or stop it.
        const sp = button('nb-cell-speak msg-speak-btn idle', '', 'Read aloud', () => {
            if (speakingId === c.id) stopSpeaking();else speak([{id: c.id, part: 'all'}]);
        });
        sp.innerHTML = SPEAKER_SVG;
        bar.append(sp);
    }
    // Written on cells in scope: a link to each, in this notebook (a code cell's code, an explanation).
    for (const id of c.basedOn ?? []) {
        const of = nb.cells.find(x => x.id === id);
        if (!of) continue;
        const label = of.type === 'code' ? `{ } ${of.path ?? 'code'}${of.source?.code?.from ? `:${of.source.code.from}${of.source.code.to && of.source.code.to !== of.source.code.from ? `-${of.source.code.to}` : ''}` : ''}` : `↳ ${TYPE_LABEL[of.type]}`;
        bar.append(button('nb-source nb-based-on', label, 'Written on this cell in scope: click to jump to it', () => jumpToCell(id)));
    }
    bar.append(cellMenu(c, nb));
    const body = h('div', 'nb-cell-body');
    el.append(bar, body);
    switch (c.type) {
        case 'student': body.append(h('p', 'nb-student-text', c.text));break;
        case 'text': {
            if (c.title) body.append(h('h4', 'nb-cell-title', c.title));
            body.append(markdown(c.markdown));break;
        }
        case 'card': {
            body.append(h('h4', 'nb-cell-title', c.title), markdown(c.markdown));
            if (c.diagram) body.append(visual({diagram: c.diagram}));
            break;
        }
        case 'diagram': body.append(visual({diagram: c.diagram}));break;
        case 'animation': body.append(visual({animation: c.animation}));break;
        case 'code': body.append(code(c.code, c.language, c.path));break;
        case 'question': drawQuestion(body, c);break;
    }
    return el;
}

/** A cell asked to be shown (showNotebook(cell)), kept until it is drawn and the list has its size: it wins over the
 *  start-at-the-end of a notebook that opens meanwhile. */
let goTo: string | null = null, goToTries = 0;
function goToPending(): void {
    if (!goTo) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!goTo) return;
        const ready = list.clientHeight > 0 && list.querySelector(`.nb-cell[data-cell="${goTo}"]`);
        if (ready) {const id = goTo;goTo = null;jumpToCell(id);}
        else if (++goToTries < 60) goToPending();
        else goTo = null;
    }));
}

/** Bring a cell of the notebook into view, flashed so the eye finds it. */
function jumpToCell(id: string): void {
    const el = document.querySelector<HTMLElement>(`.nb-cell[data-cell="${id}"]`);
    if (!el) return;
    // Going to this cell: no longer held at the notebook's end (a notebook just opened starts there).
    atBottom = false;bottomWatch?.disconnect();bottomWatch = null;
    // Near: glide there; far: jump, as a long smooth scroll only delays it (as revealCell).
    const far = Math.abs(el.getBoundingClientRect().top - list.getBoundingClientRect().top) > 1.5 * list.clientHeight;
    el.scrollIntoView({block: 'start', behavior: far ? 'auto' : 'smooth'});
    el.classList.remove('nb-flash');void el.offsetWidth;el.classList.add('nb-flash');
    window.setTimeout(() => el.classList.remove('nb-flash'), 1600);
}

function paintWorkingTag(tag: HTMLButtonElement, on: boolean): void {
    tag.classList.toggle('on', on);
    // Just the mark: the word would wrap in a narrow bar, so it is in the tooltip.
    tag.textContent = on ? '●' : '○';
    tag.title = on ? 'Working cell: what you are exploring now starts here (the chat and the next question read from it)'
        : 'Not the working cell. Click to make it the working cell: explore from here (the chat and the next question read from this cell on)';
    tag.setAttribute('aria-label', tag.title);tag.setAttribute('aria-pressed', String(on));
}

function cellMenu(c: Cell, nb: Notebook): HTMLElement {
    const wrap = h('span', 'nb-menu');
    const items = h('div', 'nb-menu-items');items.hidden = true;items.setAttribute('role', 'menu');
    const btn = button('nb-menu-btn', '⋯', 'More', () => { items.hidden = !items.hidden; });
    const item = (text: string, tip: string, f: () => void) => button('nb-menu-item', text, tip, () => { items.hidden = true;f(); });
    if (c.id !== nb.workingCellId) items.append(item('Set as working cell', 'Explore from here: the chat and the next question read from this cell on', () => void makeWorking(c.id)));
    const animatable = (c.type === 'question' && c.evaluation && !c.evaluation.visual?.animation) || c.type === 'text' || c.type === 'card' || c.type === 'diagram';
    if (animatable) items.append(item('Animate', 'An animated explanation of this', () => void animateCell(c.id)));
    items.append(inScope(nb, c.id)
        ? item('Remove from scope', 'Next question stops working on this cell', () => void toggleCellScope(c.id))
        : item('Add to scope', 'Next question works on this cell (beside the concepts in scope)', () => void toggleCellScope(c.id)));
    if (c.source) items.append(item('Go to source', 'Back to where this came from', () => void goToSource(c.source!)));
    // Asked first, in place of the menu (the app's panes don't support confirm()): Delete, or Cancel back to the menu.
    const confirmRow = h('div', 'nb-menu-confirm');confirmRow.hidden = true;
    const back = () => { confirmRow.hidden = true;for (const x of items.children) if (x !== confirmRow) (x as HTMLElement).hidden = false; };
    confirmRow.append(h('span', 'nb-menu-confirm-label', 'Delete this cell? This cannot be undone.'),
        button('nb-menu-item nb-danger', 'Delete', 'Delete this cell', () => { items.hidden = true;back();silenceCell(c.id);void removeCell(c.id); }),
        button('nb-menu-item', 'Cancel', 'Keep this cell', () => { items.hidden = true;back(); }));
    items.append(button('nb-menu-item nb-danger', 'Delete', 'Delete this cell', () => {
        for (const x of items.children) (x as HTMLElement).hidden = x !== confirmRow;
        confirmRow.hidden = false;
    }), confirmRow);
    document.addEventListener('click', e => { if (!wrap.contains(e.target as Node)) { items.hidden = true;back(); } });
    wrap.append(btn, items);
    return wrap;
}

function markdown(md: string): HTMLElement {
    const d = h('div', 'nb-md');
    d.innerHTML = renderMarkdown(md, {untrusted: true});
    d.querySelectorAll<HTMLElement>('pre > code').forEach(colourCode);
    return d;
}

/**
 * A code block in markdown (a question, an explanation, feedback), coloured as the Code panel colours a file: its
 * language from the fence (```python), else the lesson's (the file in the Code panel); uncoloured when neither says.
 */
function colourCode(el: HTMLElement): void {
    const language = /\blanguage-([\w+#.-]+)/.exec(el.className)?.[1] ?? codeView()?.file.language ?? '';
    if (!language) return;
    const source = (el.textContent ?? '').replace(/\n$/, '');
    el.textContent = '';
    const lines = source.split('\n').map(t => { const l = h('span', 'nb-code-line', t);el.append(l, '\n');return l; });
    void highlightCode({language, source}).then(tokens => lines.forEach((l, i) => paintTokens(l, lineTokens(tokens, i + 1))), () => undefined);
}

/** A diagram, drawn as the lesson's are; an animation, as its card with its own player. A snapshot: never tied to the
 *  lesson's state. */
function visual(v: Visual): HTMLElement {
    const box = h('div', 'nb-visual');
    if (v.diagram) {
        const d = h('div', 'nb-diagram');
        try { renderStructure(d, v.diagram); } catch (e) { d.textContent = `The diagram could not be drawn (${(e as Error).message}).`; }
        box.append(d);
    }
    if (v.animation) {
        const a = h('div', 'nb-animation');
        box.append(a);
        try { animCards.set(a, openAnimationOverlay(a, planAnimation(v.animation), () => undefined, {embedded: true})); } catch (e) { a.textContent = `The animation could not be played (${(e as Error).message}).`; }
    }
    return box;
}

function code(source: string, language: string, path?: string): HTMLElement {
    const pre = h('pre', 'nb-code');
    if (path) pre.dataset.path = path;
    const lines = source.split('\n').map(t => { const l = h('code', 'nb-code-line', t);pre.append(l, '\n');return l; });
    void highlightCode({language, source}).then(tokens => lines.forEach((l, i) => paintTokens(l, lineTokens(tokens, i + 1))), () => undefined);
    return pre;
}

/** A code-completion snippet: its lines coloured as the Code panel's, a one-line input in place of each missing line
 *  (indented as the line would be). `lines` holds what is written, by missing line; Enter submits. */
function codeBlanks(code: CodeBlanks, lines: string[], locked: boolean, changed: () => void, enter: () => void): HTMLElement {
    const pre = h('pre', 'nb-code nb-code-q');
    const shown: HTMLElement[] = [];
    let k = 0;
    code.lines.forEach((line, i) => {
        if (!code.blanks.includes(i)) { const l = h('code', 'nb-code-line', line);pre.append(l, '\n');shown.push(l);return; }
        const n = k++;
        const row = h('span', 'nb-code-blank-row');
        // The indentation in a span of its own: a flex row drops whitespace-only text.
        row.append(h('span', 'nb-code-indent', /^\s*/.exec(line)?.[0] ?? ''));
        const input = h('input', 'nb-code-blank');
        input.type = 'text';input.spellcheck = false;input.autocomplete = 'off';input.value = lines[n] ?? '';input.disabled = locked;
        input.placeholder = code.blanks.length > 1 ? `missing line ${n + 1}` : 'missing line';input.setAttribute('aria-label', input.placeholder);
        input.addEventListener('input', () => { lines[n] = input.value;changed(); });
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault();enter();return; }
            // ↑/↓ move between the missing lines, as between lines in an editor (the caret keeps its column).
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            const inputs = [...pre.querySelectorAll<HTMLInputElement>('.nb-code-blank')], at = inputs.indexOf(input);
            const to = inputs[at + (e.key === 'ArrowUp' ? -1 : 1)];
            if (!to) return;
            e.preventDefault();
            const col = Math.min(input.selectionStart ?? 0, to.value.length);
            to.focus();to.setSelectionRange(col, col);
        });
        row.append(input);pre.append(row);shown.push(h('code'));   // a block of its own: no newline after it
    });
    const source = code.lines.map((l, i) => code.blanks.includes(i) ? '' : l).join('\n');
    void highlightCode({language: code.language, source}).then(tokens => shown.forEach((l, i) => paintTokens(l, lineTokens(tokens, i + 1))), () => undefined);
    return pre;
}

/** A Next Move question's animation. Before an answer only its setup (nothing ahead to peek at), shown at the
 *  critical moment; once answered the whole scenario, shown at its end (its outcome plays when the evaluation comes). */
function moveVisual(q: Question, answered: boolean): HTMLElement {
    const a = q.visual!.animation!, pause = q.move!.pause;
    const box = visual({animation: answered ? a : nextMoveSetup(a, pause)});
    box.classList.add('nb-move');
    const card = box.querySelector<HTMLElement>('.nb-animation');
    try { (card && animCards.get(card))?.stage.show(answered ? a.steps.length - 1 : pause - 1); } catch { /* drawn at its start */ }
    return box;
}

/** How an interview went: whether the solution was the student's own, the help it took, and each skill's score. */
function interviewResult(a: InterviewAssessment): HTMLElement {
    const box = h('div', 'nb-interview-result');
    const found = {independent: '💡 You found the solution yourself', guided: '🧭 Reached with guidance', not_reached: '○ Solution not reached yet'}[a.discovery];
    const help = {none: 'no help', light: 'light help', moderate: 'some help', heavy: 'a lot of help'}[a.assistance];
    box.append(h('div', `nb-interview-found ${a.discovery}`, `${found} · ${help}`));
    const list = h('ul', 'nb-interview-skills');
    for (const s of a.skills) {
        const li = h('li');
        li.append(h('span', 'nb-interview-skill', INTERVIEW_SKILLS[s.skill]), h('span', 'nb-interview-score', `${Math.round(s.score * 100)}%`));
        if (s.note) { const note = markdown(s.note);note.classList.add('nb-interview-note');li.append(note); }
        list.append(li);
    }
    if (a.skills.length) box.append(list);
    return box;
}

function drawQuestion(body: HTMLElement, c: Cell & {type: 'question'}): void {
    const q = c.question;
    const answered = !!c.evaluation, evaluating = busyOps().has(`eval:${c.id}`);
    const locked = answered || evaluating;
    const draft = drafts.get(c.id) ?? {choices: c.response?.choices ?? [], text: c.response?.text ?? ''};
    const interview = isInterview(q);
    const meta = [interview ? '💬 Interview question' : q.kind === 'next-move' ? '🎬 Predict the next move' : q.kind === 'single' ? 'One answer' : q.kind === 'multiple' ? 'Select all that apply' : q.kind === 'code' ? 'Complete the code' : 'Written answer',
        objectiveById(q.objective)?.name, q.difficulty].filter(Boolean).join(' · ');
    const patternName = patternById(q.pattern)?.name;
    // Ask AI about the question, as elsewhere (✨): before an answer, a hint that leaves the answer to the student.
    const optionsText = q.options.map(o => `${o.id}) ${o.text}`).join('; ') || (q.code ? `the ${q.code.language} snippet to complete:\n${snippetText(q.code)}\n` : '');
    const metaRow = h('div', 'nb-q-meta');
    const metaText = h('span', '', meta);
    if (patternName) metaText.title = `Question pattern: ${patternName}`;
    metaRow.append(metaText, makeAiAskButton('ai-ask-btn nb-q-ask', answered ? 'Ask AI about this question' : 'Ask AI for a hint (it won\'t give the answer away)', () => ({
        text: answered
            ? `About this question in my notebook: "${q.prompt}"${optionsText ? ` Options: ${optionsText}.` : ''} Explain the idea it tests and why the right answer is right.`
            : `About this question in my notebook, which I haven't answered yet: "${q.prompt}"${optionsText ? ` Options: ${optionsText}.` : ''} Give me a hint to think it through. Don't tell me the answer or which option is right.`,
        display: answered ? 'Explain this question' : 'Give me a hint for this question',
    })));
    // A Next Move question shows its scenario first, then asks.
    if (q.move && q.visual?.animation) body.append(metaRow, moveVisual(q, answered), markdown(q.prompt));
    else {
        body.append(metaRow, markdown(q.prompt));
        if (q.visual) body.append(visual(q.visual));
    }
    // An interview question is talked through in the chat, the tutor as interviewer; the summary below is optional.
    if (interview && !locked) {
        const row = h('div', 'nb-interview');
        const said = c.discussion?.filter(l => l.who === 'student').length ?? 0;
        row.append(button('nb-link', said ? '💬 Continue in the chat' : '💬 Talk it through', 'Reason about it aloud with the tutor as your interviewer: no code needed (⌘-click to edit the request first)', e => sendAiPrompt(said
            ? {text: 'Let\'s go on with the interview question in my notebook, from where we left it. Don\'t give anything away.', display: INTERVIEW_RESUME}
            : {text: `${INTERVIEW_OPENING}, the one in my notebook: "${q.prompt}" You are the interviewer. Open briefly and let me lead; no hint yet, and don't name an approach.`, display: INTERVIEW_OPENING}, e)));
        if (said) row.append(h('span', 'nb-interview-said', `${said} ${said === 1 ? 'message' : 'messages'} from you so far`));
        body.append(row);
    }
    // The question's default action: Enter (in an answer, ⌘/Ctrl+Enter) presses it, and it looks the part.
    const submitKey = q.kind === 'free' || q.reasoning !== 'none' ? 'Enter on a choice, or ⌘/Ctrl+Enter in your answer' : 'Enter';
    const submit = button('nb-submit nb-submit-default', evaluating ? 'Evaluating…' : interview ? 'Finish and assess' : 'Submit answer', `${interview ? 'End the interview: what you said in the chat, and your summary if any, are assessed' : 'Submit your answer to be evaluated'} (${submitKey})`, () => {
        drafts.delete(c.id);
        void submitAnswer(c.id, draft.choices, draft.text);
    });
    if (!evaluating) submit.append(h('kbd', 'nb-submit-key', '↵'));
    const ready = () => { if (interview) { submit.disabled = locked || (!draft.text.trim() && !hasSpoken(c));return; }
        submit.disabled = locked || (q.kind === 'free' ? !draft.text.trim() : q.code ? q.code.blanks.some((_, n) => !draft.choices[n]?.trim()) : !draft.choices.length) || (q.reasoning === 'required' && !draft.text.trim()); };
    if (q.code) {
        // Code completion: the snippet as the Code panel colours it, an input in place of each missing line.
        draft.choices = q.code.blanks.map((_, n) => draft.choices[n] ?? '');
        body.append(codeBlanks(q.code, draft.choices, locked, () => { drafts.set(c.id, draft);ready(); }, () => { if (!submit.disabled) submit.click(); }));
    }
    if (q.options.length) {
        const opts = h('div', `nb-options${q.options.some(o => o.visual) ? ' visual' : ''}`);
        opts.setAttribute('role', q.kind === 'multiple' ? 'group' : 'radiogroup');
        for (const o of q.options) {
            const lab = h('label', 'nb-option');
            const input = h('input');input.type = q.kind === 'multiple' ? 'checkbox' : 'radio';input.name = `nb-${c.id}`;input.value = o.id;
            input.checked = draft.choices.includes(o.id);input.disabled = locked;
            if (answered) {
                const right = q.key.correct.includes(o.id), chose = draft.choices.includes(o.id);
                lab.classList.toggle('right', right);lab.classList.toggle('wrong', chose && !right);
            }
            // Enter on a choice submits the answer (as the button does, when it can).
            input.addEventListener('keydown', e => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (q.kind !== 'multiple' && !input.checked) { input.checked = true;input.dispatchEvent(new Event('change')); }
                if (!submit.disabled) submit.click();
            });
            input.addEventListener('change', () => {
                draft.choices = q.kind === 'multiple' ? [...opts.querySelectorAll<HTMLInputElement>('input:checked')].map(i => i.value) : [o.id];
                drafts.set(c.id, draft);ready();
            });
            const text = h('span', 'nb-option-text');
            text.append(h('b', 'nb-option-id', o.id));
            if (o.text) text.append(' ', ...[...markdown(o.text).childNodes].flatMap(n => n.nodeName === 'P' ? [...n.childNodes] : [n]));
            lab.append(input, text);
            if (o.visual) lab.append(visual(o.visual));
            opts.append(lab);
        }
        body.append(opts);
    }
    if (q.kind === 'free' || q.reasoning !== 'none') {
        const ta = h('textarea', 'nb-reasoning');
        ta.placeholder = interview ? 'Your solution in words (optional if you talked it through)' : q.kind === 'free' ? 'Your answer' : q.reasoning === 'required' ? 'Your reasoning (needed)' : 'Your reasoning (optional)';
        ta.value = draft.text;ta.disabled = locked;ta.rows = q.kind === 'free' ? 3 : 2;
        ta.addEventListener('input', () => { draft.text = ta.value;drafts.set(c.id, draft);ready(); });
        // Enter is a new line here; ⌘/Ctrl+Enter submits.
        ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault();if (!submit.disabled) submit.click(); } });
        body.append(ta);
    }
    if (!answered) { ready();body.append(submit);return; }
    const ev = c.evaluation!;
    const box = h('div', `nb-eval ${ev.verdict}`);
    const head = h('div', 'nb-eval-head');
    const chose = c.response?.choices.join(', ') || 'nothing';
    // Valid but not the best way: correct, and said so (not "partly right").
    const validSlow = ev.correctness === 'correct' && ev.efficiency === 'suboptimal';
    head.append(h('span', 'nb-verdict', validSlow ? '✓ Correct · not optimal' : ev.verdict === 'correct' ? '✓ Correct' : ev.verdict === 'partial' ? '◐ Partly right' : '✗ Not quite'), h('span', 'nb-score', `${Math.round(ev.score * 100)}%`),
        makeAiAskButton('ai-ask-btn nb-eval-ask', 'Ask AI about your answer', () => ({
            text: `About my answer to the notebook question "${q.prompt}"${optionsText ? ` (options: ${optionsText})` : ''}: I chose ${chose}${c.response?.text ? ` and reasoned: "${c.response.text}"` : ''}. It was evaluated ${ev.verdict}: ${ev.feedback} Explain my answer further: where my thinking went right or wrong.`,
            display: 'Explain my answer further',
        })));
    // Its own speaker: the verdict and the feedback, read aloud again.
    const sp = button('nb-cell-speak nb-eval-speak msg-speak-btn idle', '', 'Read the evaluation aloud', () => {
        if (speakingId === c.id && speakingPart === 'evaluation') stopSpeaking();else speak([{id: c.id, part: 'evaluation'}]);
    });
    sp.dataset.part = 'evaluation';sp.dataset.idle = 'Read the evaluation aloud';sp.innerHTML = SPEAKER_SVG;
    head.querySelector('.nb-score')?.after(sp);
    box.append(head, markdown(feedbackBody(ev.feedback)));
    if (ev.interview) box.append(interviewResult(ev.interview));
    if (q.key.answer) {
        const key = h('details', 'nb-key');
        key.append(h('summary', '', 'The reference answer'), markdown(q.code
            ? `\`\`\`${q.code.language}\n${q.key.answer.replace(/^\s*```[\w+#.-]*\n?|\n?```\s*$/g, '')}\n\`\`\``
            : `${q.key.correct.length ? `**${q.key.correct.join(', ')}**: ` : ''}${q.key.answer}`
                + (q.key.why ? `\n\n${q.options.filter(o => q.key.why?.[o.id]).map(o => `- **${o.id}**${q.key.credit?.[o.id] !== undefined ? ` (${Math.round(q.key.credit[o.id]! * 100)}%)` : ''}: ${q.key.why![o.id]}`).join('\n')}` : '')));
        box.append(key);
    }
    // Several valid approaches: the known ones, revealed on a click (they include the better way, which the feedback
    // leaves for the student to find).
    if (q.key.rubric?.length) {
        const alts = h('details', 'nb-key nb-alternatives');
        const icon = (v: string) => v === 'optimal' ? '★' : v === 'suboptimal' ? '✓' : '✗';
        // A list, not a table: the notebook is narrow.
        alts.append(h('summary', '', `Alternative solutions (${q.key.rubric.length})`), markdown(
            q.key.rubric.map(s => `- ${icon(s.verdict)} **${s.approach}** · ${s.complexity || '–'} · **${Math.round(s.score * 100)}%**${s.note ? `  \n  ${s.note}` : ''}`).join('\n')
            + '\n\n★ the most efficient · ✓ correct but slower · ✗ wrong in general'));
        box.append(alts);
    }
    if (ev.visual) box.append(visual(ev.visual));
    const acts = h('div', 'nb-eval-actions');
    if (!ev.visual?.animation && !q.move) {
        const anim = button('nb-link', busyOps().has(`anim:${c.id}`) ? '🎬 Animating…' : '🎬 Animate explanation', 'An animated explanation of this answer', () => void animateCell(c.id));
        anim.disabled = busyOps().has(`anim:${c.id}`);
        acts.append(anim);
    }
    // Analyze Options: once answered, the chat goes through every option, the right one(s) last.
    const analysis = analyzeOptionsAsk(q, c.response?.choices ?? []);
    if (analysis) acts.append(button('nb-link', '🔍 Analyze options', 'Every option analyzed in the chat, one by one, the best answer last (⌘-click to edit the request first)',
        e => sendAiPrompt(analysis, e)));
    // A Next Move's what-ifs: the same scenario with one thing changed, each a follow-up question.
    if (q.move?.variations.length) {
        const vary = h('div', 'nb-move-vary');
        vary.append(h('span', 'nb-move-vary-label', 'What if…'));
        for (const v of q.move.variations) {
            const b = button('nb-link nb-move-what-if', v, `A follow-up: this scenario, ${v}`, () => void varyNextMove(c.id, v));
            b.disabled = busyOps().has('question');
            vary.append(b);
        }
        box.append(vary);
    }
    acts.append(button('nb-link', '↻ Try again', 'Answer it again (this attempt stays in the record)', () => {
        drafts.set(c.id, {choices: [], text: ''});
        void resetAnswer(c.id);
    }));
    box.append(acts);
    body.append(box);
}

