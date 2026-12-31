/**
 * The Notebook's operations (docs/notebook.md §2): the one implementation both the Notebook tab's buttons and the
 * chat's `notebook` tool call. Holds the active notebook; every change is serialized, saved (store.ts) and announced
 * (NOTEBOOK_EVENT). Each AI operation is one request to its backend handler, which runs every program it needs.
 */
import { invokeExpert } from '/expert-client.js';
import { animationFromExpert, type Animation, type ExpertShape, type ExpertStep } from '/structure/animation.js';
import { state } from '/state.js';
import { lessonId, lessonTitle } from '/lesson-id.js';
import { captureViewState, applyViewState, sceneMaps } from '/view-state-bridge.js';
import { pushView } from '/nav-history.js';
import type { ViewState } from '/view-state.js';
import type { LessonFormat } from '/types/lesson.js';
import { conceptByLabel } from '/graph-explorer/agent-context.js';
import { activeKnowledgeView, conceptsTaughtHere, knowledgeStore, loadGlobalKnowledge, openConcept, pickConcepts, pickedConcepts } from '/graph-explorer/knowledge-app.js';
import { revealCodeLines } from '/code-panel.js';
import { shownAnimation } from '/structure/animation-present.js';
import { shownDiagram } from '/structure/ask-message.js';
import { copiedVisual, identify, withoutIdentity, type VisualContent } from '/visual-identity.js';
import {
    addExchange, appendCell, chatQuestion, interviewText, isInterview, openInterview, splitNextMove, type NextMove, deleteCell, fitLines, snippetText, newId, newNotebook, notebookChatContext, questionHistoryText, renameNotebook, setWorkingCell, shapesByOwner,
    scopeMaterialText, toggleScopeCell, updateCell, visualFromShapes, visualSummary, workingContextText,
    type Cell, type Evaluation, type NewCell, type Solution, type Notebook, type NotebookChatContext, type NotebookToolArgs, type Question, type SourceRef, type Visual,
} from './model.js';
import { applyEvaluation, applyExposure, applyOutside, conceptScores, emptyProgress, progressLines, type ConceptProgress, type OutsideSource } from './progress.js';
import { notebookStore, type NotebookStore } from './store.js';
import { NOTEBOOK_CAPTURE_EVENT } from './contribute.js';
import { ALL_PATTERNS, RANDOM, carryPattern, chooseObjective, choosePattern, objectiveById, patternBrief, type AskedPattern } from './objectives.js';

/** Fired after any change: the active notebook, a busy operation, an error. */
export const NOTEBOOK_EVENT = 'algebench:notebook';
/** Asks the Notebook tab to show itself. */
export const NOTEBOOK_SHOW_EVENT = 'algebench:notebookshow';
const ACTIVE_KEY = 'algebench.activeNotebook';
const OBJECTIVE_KEY = 'algebench.notebookObjective', PATTERN_KEY = 'algebench.notebookPattern';
const TIMEOUT_MS = 180_000;

let store: NotebookStore = notebookStore;
let active: Notebook | null = null;
let queue: Promise<unknown> = Promise.resolve();
/** Operations under way, by key (`question`, `explain`, `eval:<cellId>`, `anim:<cellId>`), with what they do. */
const busy = new Map<string, string>();
let lastError = '';

const emit = () => window.dispatchEvent(new CustomEvent(NOTEBOOK_EVENT));
export const activeNotebook = (): Notebook | null => active;
export const busyOps = (): ReadonlyMap<string, string> => busy;
export const notebookError = (): string => lastError;
export function clearNotebookError(): void { lastError = '';emit(); }
/** The learning objective Next question assesses: an objective id (objectives.ts) or `random`. Kept per viewer. */
let objectiveChoice = RANDOM;
try { const v = localStorage.getItem(OBJECTIVE_KEY) ?? ''; if (objectiveById(v)) objectiveChoice = v; } catch { /* random */ }
/** The question pattern within it: a pattern id of that objective, or `all` (the app takes them in turn). Kept too. */
let patternChoice = ALL_PATTERNS;
try { patternChoice = carryPattern(localStorage.getItem(PATTERN_KEY) ?? '', objectiveChoice); } catch { /* all */ }
export const learningObjective = (): string => objectiveChoice;
export const questionPattern = (): string => patternChoice;
/** Choose the objective; the pattern chosen stays if the objective has it (or one of the same name), else All patterns. */
export function setLearningObjective(id: string): void {
    objectiveChoice = objectiveById(id) ? id : RANDOM;
    patternChoice = carryPattern(patternChoice, objectiveChoice);
    try { localStorage.setItem(OBJECTIVE_KEY, objectiveChoice);localStorage.setItem(PATTERN_KEY, patternChoice); } catch { /* not kept */ }
    emit();
}
/** Choose a pattern of the chosen objective, or `all`; one it doesn't have is All patterns. */
export function setQuestionPattern(id: string): void {
    patternChoice = carryPattern(id, objectiveChoice);
    try { localStorage.setItem(PATTERN_KEY, patternChoice); } catch { /* not kept */ }
    emit();
}

/** For tests: another store. */
export function useNotebookStore(s: NotebookStore): void { store = s;active = null; }

const remember = (id: string | null) => { try { if (id) localStorage.setItem(ACTIVE_KEY, id);else localStorage.removeItem(ACTIVE_KEY); } catch { /* not kept */ } };

/** Reopen the notebook that was active last. */
export async function initNotebooks(): Promise<void> {
    let id: string | null = null;
    try { id = localStorage.getItem(ACTIVE_KEY); } catch { /* none */ }
    if (id) active = await store.get(id).catch(() => null);
    window.addEventListener(NOTEBOOK_CAPTURE_EVENT, e => {
        const d = (e as CustomEvent<{cell?: NewCell; cells?: NewCell[]; done?: (n: number) => void}>).detail;
        // Where it came from: here, plus what the activity says (its code lines, its concept, its step).
        const add = (cell: NewCell) => addCell({...cell, source: currentSource(cell.source ?? {})} as NewCell);
        if (d?.cell) void add(d.cell).then(() => showNotebook());
        if (d?.cells) void (async () => {
            let n = 0, first = '';
            for (const c of d.cells!) { const cell = await add(c).catch(() => null);if (cell) {n++;first ||= cell.id;} }
            // Then the notebook, at the first of them.
            if (first) showNotebook(first);
            d.done?.(n);
        })();
    });
    emit();
}

export const listNotebooks = (): Promise<Notebook[]> => store.list();

export async function createNotebook(name: string): Promise<Notebook> {
    const nb = newNotebook(name);
    await store.save(nb);
    active = nb;remember(nb.id);emit();
    return nb;
}

export async function openNotebook(id: string): Promise<void> {
    const nb = await store.get(id);
    if (!nb) return;
    active = nb;remember(nb.id);emit();
}

export async function closeNotebook(): Promise<void> { active = null;remember(null);emit(); }

export async function deleteNotebook(id: string): Promise<void> {
    await store.delete(id);
    if (active?.id === id) { active = null;remember(null); }
    emit();
}

/** Change notebook `id` through `f`, in turn with every other change, wherever it is (the student may have switched
 *  notebooks while an answer was being evaluated: the result still lands in its own). */
function mutate(id: string, f: (nb: Notebook) => Notebook): Promise<Notebook | null> {
    const run = queue.then(async () => {
        const cur = active?.id === id ? active : await store.get(id);
        if (!cur) return null;
        const next = f(cur);
        if (next === cur) return cur;
        if (active?.id === id) active = next;
        await store.save(next);
        emit();
        return next;
    });
    queue = run.catch(() => undefined);
    return run;
}

export const renameActive = (name: string): Promise<Notebook | null> => active ? mutate(active.id, nb => renameNotebook(nb, name)) : Promise.resolve(null);
export const setWorking = (cellId: string | null): Promise<Notebook | null> => active ? mutate(active.id, nb => setWorkingCell(nb, cellId)) : Promise.resolve(null);
/** Answer a question again: the current attempt moves to its record (kept as evidence), the question opens again. */
export const resetAnswer = (cellId: string): Promise<Notebook | null> => active ? mutate(active.id, nb => updateCell(nb, cellId, c =>
    c.type === 'question' && c.response && c.evaluation ? {...c, attempts: [...(c.attempts ?? []), {response: c.response, evaluation: c.evaluation, ...(c.discussion ? {discussion: c.discussion} : {})}], response: undefined, evaluation: undefined, discussion: undefined} : c)) : Promise.resolve(null);
/** Put a cell in the scope (what Next question works on, beside the concepts in scope), or take it out. */
export const toggleCellScope = (cellId: string): Promise<Notebook | null> => active ? mutate(active.id, nb => toggleScopeCell(nb, cellId)) : Promise.resolve(null);
export const removeCell = (cellId: string): Promise<Notebook | null> => active ? mutate(active.id, nb => deleteCell(nb, cellId)) : Promise.resolve(null);

/** The name of the lesson file in hand, without its folder or extension ("progressive-algorithm-optimization"); "" with none. */
export function lessonFileName(): string {
    const label = state.currentSceneSourceLabel || '';
    return (label.split(/[\\/]/).pop() ?? '').replace(/\.json$/i, '');
}

async function ensureNotebook(): Promise<Notebook> {
    if (active) return active;
    const when = new Date().toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
    return createNotebook(state.lessonSpec?.title ? `${String(state.lessonSpec.title)} · ${when}` : `Notebook · ${when}`);
}

/** A cell's illustration or animation as the notebook keeps it: one copied from the lesson is named as its own. */
function ownVisuals(cell: NewCell): NewCell {
    if ((cell.type === 'diagram' || cell.type === 'card') && cell.diagram) return {...cell, diagram: copiedVisual('illustration', cell.diagram, state.lessonSpec)};
    if (cell.type === 'animation') return {...cell, animation: copiedVisual('animation', cell.animation as unknown as VisualContent, state.lessonSpec) as unknown as Animation};
    return cell;
}

/** Append `cell` to the active notebook (made when there is none). Returns the cell as added. */
export async function addCell(cell: NewCell, opts: {working?: boolean} = {}): Promise<Cell | null> {
    const nb = await ensureNotebook(), named = ownVisuals(cell);
    let added: Cell | null = null;
    await mutate(nb.id, cur => { const r = appendCell(cur, named, opts);added = r.cell;return r.notebook; });
    if (added) await exposeConcepts(added);
    return added;
}

/** Where the student is now, for a cell made here: the lesson, scene, step and the view to come back to. */
export function currentSource(extra: Partial<SourceRef> = {}): SourceRef | undefined {
    if (!state.lessonSpec) return Object.keys(extra).length ? extra : undefined;
    let view: Record<string, unknown> | undefined;
    try { const v = captureViewState() as ViewState;view = {...v, cam: undefined, cv: undefined, proj: undefined, oz: undefined}; } catch { /* no view */ }
    // A cell from another scene or step than the one shown goes back there: its view names that scene and step.
    if (view && extra.scene !== undefined) {
        const maps = sceneMaps(state.lessonSpec as unknown as LessonFormat);
        view.sc = maps.sceneIds[extra.scene];
        view.st = extra.step !== undefined && extra.step >= 0 ? maps.stepIds[extra.scene]?.[extra.step] : undefined;
    }
    return {lesson: lessonId(), lessonTitle: lessonTitle() || undefined, scene: state.currentSceneIndex >= 0 ? state.currentSceneIndex : undefined,
        step: state.currentSceneIndex >= 0 ? state.currentStepIndex : undefined, ...(view ? {view} : {}), ...extra};
}

/** Back to where a cell came from, with the app's own navigation: the view (lesson, scene, step), then the code lines,
 *  or the concept in the Knowledge Graph. */
export async function goToSource(s: SourceRef): Promise<void> {
    if (s.view) {
        const v = s.view as ViewState;
        pushView({...v, cam: undefined});
        await applyViewState(v);
    }
    if (s.code) await revealCodeLines(s.code.path, s.code.from ?? 1, s.code.to ?? s.code.from ?? 1);
    else if (s.concept) await openConcept(s.concept, 'popup');
}

// ── Scope and progress ──

/**
 * Which concepts Next question draws from, chosen in the scope popup (kept per viewer): this lesson's (Local), every
 * lesson's (Global), or only what is selected in the Knowledge Graph (its focus, a selection, a route).
 */
export type ScopeChoice = 'lesson' | 'global' | 'graph';
const SCOPE_KEY = 'algebench.notebookScope';
let scopeChoice: ScopeChoice = 'graph';
try { const v = localStorage.getItem(SCOPE_KEY);if (v === 'lesson' || v === 'global' || v === 'graph') scopeChoice = v; } catch { /* the default */ }
export const scopeChoiceNow = (): ScopeChoice => scopeChoice;
export function setScopeChoice(c: ScopeChoice): void {
    scopeChoice = c;
    try { localStorage.setItem(SCOPE_KEY, c); } catch { /* not kept */ }
    if (c === 'global') ensureGlobalKnowledge();
    emit();
}

let globalAsked = false;
/** Every lesson's concepts, loaded once (on demand: a page opens with only its lesson's); the scope repaints when they come. */
function ensureGlobalKnowledge(): void {
    if (globalAsked) return;
    globalAsked = true;
    void loadGlobalKnowledge().then(() => window.dispatchEvent(new CustomEvent('algebench:kgchange')), () => { globalAsked = false; });
}

/** The subject area, as chosen (`ScopeChoice`). */
export interface ScopeInfo {
    ids: string[];
    choice: ScopeChoice;
    /** Where it comes from: the Knowledge Graph's selection, the lesson's concepts, every lesson's, or nothing
     *  (direction and notebook only). */
    source: 'graph' | 'lesson' | 'global' | 'none';
    /** Knowledge Graph chosen, nothing selected there: the lesson's concepts stand in. */
    fallback?: boolean;
    /** The graph's focus (the concept the view is centred on), when it has one. */
    focus?: {id: string; label: string};
    /** The concept selected in the graph (not the focus): it and the concepts highlighted around it join the scope. */
    selected?: {id: string; label: string};
    /** How the graph gives it: the focus alone, the focus with a selection and what it highlights, a route picked in
     *  it (every concept along it), or (no focus) the view. */
    mode?: 'focus' | 'selection' | 'route' | 'view' | 'picked';
    /** A route's stops (the concepts picked), when the scope is a route. */
    stops?: {id: string; label: string}[];
    /** Whether the graph is the lesson's own (following the lesson) or the global one, and on screen or not. */
    graph?: {lesson: boolean; open: boolean; scope: string};
    /** Concepts there were beyond the `max` sent. */
    omitted: number;
}

/** What Next question explores, and why: shown in the notebook so the student knows how to change it. */
export function scopeInfo(max = 40): ScopeInfo {
    const lessonIds = () => ((state.lessonSpec as {knowledgeGraph?: {concepts?: {id?: unknown}[]}} | null)?.knowledgeGraph?.concepts ?? [])
        .map(c => String(c.id ?? '')).filter(Boolean);
    const choice = scopeChoice;
    if (choice === 'global') ensureGlobalKnowledge();
    if (choice !== 'graph') {
        const all = choice === 'lesson' ? [...new Set(lessonIds())] : [...knowledgeStore.allNodes()].map(n => n.id);
        return {ids: all.slice(0, max), omitted: Math.max(0, all.length - max), choice, source: all.length ? choice : 'none'};
    }
    let ids: string[] = [], info: Omit<ScopeInfo, 'ids' | 'omitted' | 'choice'> = {source: 'none'};
    try {
        // The graph says it: its focus always; a concept selected besides it, with the concepts highlighted around it
        // (its links lit, to concepts on screen); a selection dropped (back to the focus), the focus alone.
        const view = activeKnowledgeView();
        if (view) {
            const {vm} = view, focus = vm.focus, sel = vm.selection, shown = vm.visibleNodes;
            const named = (id: string) => ({id, label: conceptLabel(id)});
            let mode: ScopeInfo['mode'] = 'view', selected: string | null = null, stops: string[] = [];
            const pick = pickedConcepts();
            const ownSelection = !!sel && !(sel.kind === 'node' && sel.id === focus);
            if (pick && focus === pick.focus && !view.route?.nodes.length && !ownSelection) {
                // Concepts the tutor picked (the notebook tool's `scope`), while their focus stays.
                mode = 'picked';ids = [...pick.ids];
            } else if (view.route?.nodes.length) {
                // A route picked (Shift/⌘-click): the focus and every concept along it.
                mode = 'route';stops = view.route.stops;
                ids = [...(focus ? [focus] : []), ...view.route.nodes];
            } else if (sel && !(sel.kind === 'node' && sel.id === focus)) {
                mode = 'selection';
                if (sel.kind === 'node') { selected = sel.id;ids = [sel.id, ...knowledgeStore.neighbors(sel.id).filter(v => shown.has(v))]; }
                else { const e = knowledgeStore.getEdge(sel.id);ids = e ? [e.source, e.target] : []; }
                if (focus) ids = [focus, ...ids];
            } else if (focus) { mode = 'focus';ids = [focus]; }
            else ids = [...shown];
            ids = [...new Set(ids)];
            if (ids.length) info = {source: 'graph', mode, ...(focus ? {focus: named(focus)} : {}), ...(selected ? {selected: named(selected)} : {}),
                ...(stops.length ? {stops: stops.map(named)} : {}),
                graph: {lesson: view.context === 'lesson', open: vm.presentation !== 'closed', scope: vm.scopeId}};
        }
    } catch { /* no graph */ }
    if (!ids.length) {
        // Nothing selected in the graph: the lesson's concepts stand in (said so in the popup).
        ids = lessonIds();
        if (ids.length) info = {source: 'lesson', fallback: true};
    }
    const all = [...new Set(ids)];
    return {ids: all.slice(0, max), omitted: Math.max(0, all.length - max), choice, ...info};
}

export const conceptLabel = (id: string): string => String(knowledgeStore.getNode(id)?.data.label ?? id);

export function explorationScope(max = 40): {ids: string[]; text: string} {
    const info = scopeInfo(max);
    let ids = info.ids;
    // A lesson's or every lesson's concepts, more than can be sent: a fresh sample of them each time, so questions range
    // across all of them.
    if (scopeChoice !== 'graph' && info.omitted) {
        const all = [...scopeInfo(Infinity).ids];
        for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[all[i], all[j]] = [all[j]!, all[i]!]; }
        ids = all.slice(0, max);
    }
    return {ids, text: scopeText(ids)};
}

/** The concepts an expert is to work on, a line each. */
const scopeText = (ids: string[]): string => fitLines(ids.map(id => {
    const d = knowledgeStore.getNode(id)?.data;
    return `${id}: ${d?.label ?? id}${d?.definition ? ` - ${String(d.definition).replace(/\s+/g, ' ').slice(0, 160)}` : ''}`;
}), 7500, 'first', 260);

let progressQueue: Promise<unknown> = Promise.resolve();
/** Apply `f` to the records of `concepts`, in turn with every other update. */
function updateProgress(concepts: string[], f: (p: ConceptProgress) => ConceptProgress): Promise<void> {
    if (!concepts.length) return Promise.resolve();
    const run = progressQueue.then(async () => {
        const idx = await store.progress(concepts);
        await store.saveProgress(concepts.map(id => f(idx.get(id) ?? emptyProgress(id))));
    });
    progressQueue = run.catch(e => console.info('[notebook] progress not saved', e));
    return progressQueue as Promise<void>;
}

const cellConcepts = (c: Cell): string[] => c.type === 'question' ? c.question.concepts : c.concepts ?? [];
async function exposeConcepts(c: Cell): Promise<void> { await updateProgress(cellConcepts(c), p => applyExposure(p, c.id)); }

/**
 * A score from outside the notebooks (code finished in Type along, a quiz question answered there or in chat) for
 * `concepts`. `score` in 0..1, or null when the concepts were met but nothing was judged.
 */
export async function recordOutside(source: OutsideSource, concepts: string[], score: number | null): Promise<void> {
    const ev = {id: newId('o'), source, score, at: Date.now()};
    await updateProgress([...new Set(concepts)], p => applyOutside(p, ev));
}
/** The same for work that shows each concept to its own extent: `weights`, by concept, up to 1 (a whole answer). */
export async function recordOutsideWeighted(source: OutsideSource, weights: ReadonlyMap<string, number>, score: number): Promise<void> {
    const ev = {id: newId('o'), source, score, at: Date.now()};
    await updateProgress([...weights.keys()], p => applyOutside(p, {...ev, weight: weights.get(p.concept) ?? 0}));
}

/** An answer was judged, here or in a chat quiz, and its concepts' progress is saved: for whoever asked the question to
 *  learn something (a Learning Plan's assessment). `detail` is a `JudgedAnswer`. */
export const JUDGED_EVENT = 'algebench:judged';
export interface JudgedAnswer {
    source: 'notebook' | 'chat';
    /** One per answer. */
    id: string;
    /** The notebook question's cell. */
    cell?: string;
    question: string;
    feedback: string;
    score: number;
    concepts: {id: string; score: number}[];
}
const tellJudged = (detail: JudgedAnswer): void => { window.dispatchEvent(new CustomEvent(JUDGED_EVENT, {detail})); };

/** A quiz answer the tutor judged in chat: its concepts by label as the tutor named them, else those taught here.
 *  `asked` and `said`: the exchange it judged, for whoever follows the quiz. */
export async function recordChatQuiz(score: number, labels: string[], asked = '', said = ''): Promise<void> {
    const named = labels.map(l => conceptByLabel(knowledgeStore, l)).filter((id): id is string => !!id);
    const ids = named.length ? named : conceptsTaughtHere();
    await recordOutside('chat-quiz', ids, score);
    tellJudged({source: 'chat', id: newId('q'), question: asked, feedback: said ? `They answered: ${said}` : '', score, concepts: ids.map(id => ({id, score}))});
}

/** The progress records the next question is written from. */
export const conceptProgress = (concepts?: string[]): Promise<Map<string, ConceptProgress>> => store.progress(concepts);

// ── AI operations ──

async function run<T>(key: string, label: string, f: () => Promise<T>): Promise<T | null> {
    if (busy.has(key)) return null;
    busy.set(key, label);lastError = '';emit();
    try {
        return await f();
    } catch (e) {
        lastError = (e as Error).message || 'Something went wrong.';
        return null;
    } finally {
        busy.delete(key);emit();
    }
}

interface ExpertReply<R> { result?: R; reason?: string }
async function call<R>(name: string, body: unknown): Promise<R> {
    const out = await invokeExpert(name, body, {timeoutMs: TIMEOUT_MS}) as ExpertReply<R>;
    if (!out?.result) throw new Error(out?.reason || 'No answer came back.');
    return out.result;
}

type OwnedShape = ExpertShape & {owner?: string};
interface AnimReply { title?: string; layout?: string; shapes?: ExpertShape[]; steps?: ExpertStep[] }
const animationOf = (a: AnimReply | undefined, source?: unknown): Animation | undefined => {
    if (!a?.steps?.length) return undefined;
    const {animation} = animationFromExpert(a, source);
    return animation.steps.length ? identify('animation', animation) : undefined;
};
/** The diagram an expert's shapes draw for one owner, named as it is made. */
const diagramOf = (shapes: OwnedShape[] | undefined, owner: string): VisualContent | undefined => {
    const diagram = visualFromShapes(shapesByOwner(shapes ?? []).get(owner) ?? []).diagram;
    return diagram && identify('illustration', diagram);
};
/** `{visual}` for a cell's part that has one, else nothing. */
const withVisual = (visual: Visual | undefined): {visual?: Visual} => visual ? {visual} : {};
const visualOf = (shapes: OwnedShape[] | undefined, owner: string, animation?: Animation): Visual | undefined => {
    const diagram = diagramOf(shapes, owner);
    return diagram || animation ? {...(diagram ? {diagram} : {}), ...(animation ? {animation} : {})} : undefined;
};

interface QuestionReply { question: {kind: Question['kind']; prompt: string; options: {id: string; text: string; why?: string; score?: number}[]; rubric?: Solution[]; correct: string[]; reasoning: Question['reasoning']; answer: string; criteria: string; concepts: string[]; difficulty?: string; code?: Question['code']; move?: NextMove}; shapes?: OwnedShape[]; animation?: AnimReply }

/** Generate Next Question: one request; the question is appended and becomes the working cell. `concepts` and
 *  `objective` replace the student's chosen scope and objective for this one question (an assessment asks for its own). */
/** What a check question assesses (a learning plan step's): in place of an objective's pattern. */
const CHECK_BRIEF = 'Check understanding: one very short question (a single sentence, short options) on the one idea '
    + 'the focus names, and nothing beyond it: did the student get it? No code, no tricks, no long scenario.';

/** Kinds asked for by name that are a pattern's own: the pattern each is. */
const KIND_PATTERN: Record<string, string> = {'next-move': 'algorithm_execution.next_move', interview: 'pattern_recognition.real_question'};

export function nextQuestion(opts: {direction?: string; kind?: 'any' | 'interview' | Question['kind']; focus?: string; concepts?: string[]; objective?: string; vary?: string;
    /** A check question: very short, only on what `focus` names. */
    check?: boolean} = {}): Promise<Cell | null> {
    return run('question', 'Writing the next question…', async () => {
        const nb = await ensureNotebook();
        const own = opts.concepts;
        if (own || scopeChoice === 'global') await loadGlobalKnowledge().catch(() => undefined);
        const scope = own ? {ids: own, text: scopeText(own)} : explorationScope();
        const seen = [...new Set(nb.cells.flatMap(c => c.type === 'question' ? c.question.concepts : []))];
        const ids = scope.ids.length ? scope.ids : seen;
        const idx = await store.progress(ids).catch(() => new Map<string, ConceptProgress>());
        // The app decides what to assess (the objective, then one of its patterns, from what was asked before); the
        // expert decides how.
        const asked: AskedPattern[] = nb.cells.flatMap(c => c.type === 'question' ? [{objective: c.question.objective, pattern: c.question.pattern}] : []);
        // A Next Move or an interview question asked for by name (the chat, a what-if) is its own pattern.
        const named = KIND_PATTERN[opts.kind ?? ''];
        const objective = chooseObjective(named ? named.split('.')[0]! : opts.objective ?? objectiveChoice, asked);
        // An interview question brings its own problem: never for a question that must be about something given (a plan's
        // concepts, a check), and with cells in scope or a focus only when the student chose the pattern.
        const about = !!own || !!opts.objective || !!opts.check, narrowed = about || !!opts.focus || !!nb.scopeCells?.length;
        const suits = (q: {id: string; kind?: string}) => q.kind !== 'interview' || q.id === named || (!about && (!narrowed || q.id === patternChoice));
        const pattern = choosePattern({...objective, patterns: objective.patterns.filter(suits)}, asked, Math.random, named ?? patternChoice);
        // A kind asked for wins; otherwise a pattern asked as its own kind (Next move) is asked as that kind.
        const kind = opts.kind && opts.kind !== 'any' ? opts.kind : pattern.kind ?? 'any';
        const interview = kind === 'interview';
        const r = await call<QuestionReply>('notebook_question', {
            objective: opts.check ? CHECK_BRIEF : patternBrief(objective, pattern, pattern.id === patternChoice),
            scope: scope.text, scope_ids: scope.ids, working_context: workingContextText(nb), material: own || interview ? '' : scopeMaterialText(nb),
            history: opts.check ? 'none' : questionHistoryText(nb), progress: fitLines(progressLines(ids, idx), 5500, 'first', 200),
            direction: (opts.direction ?? '').slice(0, 1000), focus: (opts.focus ?? '').slice(0, 4000), kind,
            ...(opts.vary ? {vary: opts.vary.slice(0, 3000)} : {}),
        });
        const q = r.question;
        // A Next Move question: its animation, paused where the outcome starts.
        let move: {visual: Visual; move: NextMove} | null = null;
        if (q.kind === 'next-move') {
            const anim = animationOf(r.animation);
            if (!anim || !q.move || anim.steps.length < 2) throw new Error('The scenario could not be animated this time.');
            const {animation, pause} = splitNextMove(anim, q.move.pause);
            move = {visual: {animation}, move: {pause, scenario: q.move.scenario, variations: q.move.variations ?? []}};
        }
        const question: Question = {kind: q.kind, prompt: q.prompt, visual: visualOf(r.shapes, 'question'), reasoning: q.reasoning,
            options: q.options.map(o => ({id: o.id, text: o.text, ...withVisual(visualOf(r.shapes, o.id))})),
            concepts: q.concepts, ...(q.difficulty ? {difficulty: q.difficulty} : {}), ...(q.code ? {code: q.code} : {}), ...(move ?? {}), objective: objective.id, pattern: pattern.id, ...(opts.check ? {check: true} : {}), key: {correct: q.correct, answer: q.answer, criteria: q.criteria, ...(q.options.some(o => o.why) ? {why: Object.fromEntries(q.options.filter(o => o.why).map(o => [o.id, o.why!]))} : {}),
                ...(q.rubric?.length ? {rubric: q.rubric} : {}), ...(q.options.some(o => typeof o.score === 'number') ? {credit: Object.fromEntries(q.options.filter(o => typeof o.score === 'number').map(o => [o.id, o.score!]))} : {})}};
        if (!question.visual) delete question.visual;
        // Written on cells in scope: it links to them, and goes back to their code (the first one with code lines).
        const basedOn = own || interview ? [] : (nb.scopeCells ?? []).filter(id => nb.cells.some(c => c.id === id));
        const coded = basedOn.map(id => nb.cells.find(c => c.id === id)!).find(c => c.source?.code);
        return addCell({type: 'question', question, source: coded?.source ?? currentSource(), ...(basedOn.length ? {basedOn} : {})}, {working: true});
    });
}

interface ExplainReply { title: string; markdown: string; concepts: string[]; shapes?: OwnedShape[]; animation?: AnimReply }

/**
 * The student's question answered in the notebook: their question (a new working context, when `record`), then the
 * explanation and, as supporting cells, its diagram and animation. `form: 'card'` makes a cheat-sheet card instead.
 */
export function explain(text: string, opts: {form?: 'explanation' | 'card'; record?: boolean; focus?: string} = {}): Promise<Cell | null> {
    const form = opts.form ?? 'explanation';
    return run('explain', form === 'card' ? 'Making the card…' : 'Explaining…', async () => {
        if (form === 'explanation' && opts.record !== false) await addCell({type: 'student', text: text.slice(0, 2000), source: currentSource()});
        const nb = await ensureNotebook();
        if (scopeChoice === 'global') await loadGlobalKnowledge().catch(() => undefined);
        const scope = explorationScope();
        const r = await call<ExplainReply>('notebook_explain', {question: text.slice(0, 2000), form, focus: (opts.focus ?? '').slice(0, 4000), working_context: workingContextText(nb), material: scopeMaterialText(nb), scope: scope.text, scope_ids: scope.ids});
        const diagram = diagramOf(r.shapes, 'explanation');
        const source = currentSource();
        const main = form === 'card'
            ? await addCell({type: 'card', title: r.title || text.slice(0, 60), markdown: r.markdown, ...(diagram ? {diagram} : {}), concepts: r.concepts, source})
            : await addCell({type: 'text', title: r.title, markdown: r.markdown, concepts: r.concepts, source});
        if (form !== 'card' && diagram) await addCell({type: 'diagram', title: r.title, diagram, source});
        const animation = animationOf(r.animation);
        if (animation) await addCell({type: 'animation', title: animation.title, animation, source});
        return main;
    });
}

/** A graded question's rubric, for the evaluator: the known approaches (a guide, not every valid answer). */
function rubricText(q: Question): string {
    const r = q.key.rubric;
    if (!r?.length) return '';
    return `\nGraded: several approaches are valid, scored by efficiency. Known approaches (a guide; judge others on their merits):\n`
        + r.map(s => `- ${s.approach}${s.complexity ? ` (${s.complexity})` : ''}: ${s.verdict}, score ${s.score}${s.note ? `. ${s.note}` : ''}`).join('\n');
}

/** The question as the evaluator reads it: the prompt, its diagram, the options with theirs. */
function questionText(q: Question): string {
    return [q.prompt, q.move ? `(An animation played this scenario and paused before the next move: ${q.move.scenario}. The student predicts what happens next.)`
        : q.visual ? `(The question shows: ${visualSummary(q.visual)})` : '',
        q.code ? `Complete the missing line(s) of this ${q.code.language} snippet:\n${snippetText(q.code)}` : '',
        ...q.options.map(o => `${o.id}) ${o.text}${o.visual ? ` [shows: ${visualSummary(o.visual)}]` : ''}`),
        q.kind === 'multiple' ? '(Select all that apply.)' : ''].filter(Boolean).join('\n');
}

interface EvaluateReply { verdict: Evaluation['verdict']; score: number; concepts: {id: string; score: number}[]; feedback: string; correctness?: Evaluation['correctness']; efficiency?: Evaluation['efficiency']; interview?: Evaluation['interview']; shapes?: OwnedShape[]; animation?: AnimReply }

/** Submit Answer: the response is saved, then evaluated in one request; the evaluation is kept in the cell and the
 *  assessed concepts' progress is updated (once per evaluation). */
export function submitAnswer(cellId: string, choices: string[], text: string): Promise<Evaluation | null> {
    const nbId = active?.id;
    if (!nbId) return Promise.resolve(null);
    return run(`eval:${cellId}`, 'Evaluating your answer…', async () => {
        let cell: Cell | undefined;
        await mutate(nbId, nb => updateCell(nb, cellId, c => { cell = c;return c.type === 'question' ? {...c, response: {choices, text: text.slice(0, 4000), at: Date.now()}, evaluation: undefined} : c; }));
        if (cell?.type !== 'question') return null;
        const q = cell.question;
        const labels = q.concepts.map(id => `${id}: ${knowledgeStore.getNode(id)?.data.label ?? id}`).join('\n');
        const r = await call<EvaluateReply>('notebook_evaluate', {
            question: questionText(q).slice(0, 7900), answer_key: `${q.check ? 'A quick check: the feedback is one short sentence.\n' : ''}Correct: ${q.key.correct.join(', ') || '(written answer)'}\nAnswer: ${q.key.answer}\nCriteria: ${q.key.criteria}${q.key.why ? `\nEach option:\n${Object.entries(q.key.why).map(([id, w]) => `${id}) ${q.key.credit?.[id] !== undefined ? `[credit ${q.key.credit[id]}] ` : ''}${w}`).join('\n')}` : ''}${rubricText(q)}`.slice(0, 3900),
            concepts: labels.slice(0, 3900), concept_ids: q.concepts.slice(0, 20),
            // An interview is judged on what was said in the chat, with the summary when there is one.
            ...(isInterview(q) ? {interview: true, conversation: interviewText(cell)} : {}),
            response: (isInterview(q) ? (text.trim() ? 'Their written summary:' : 'No written summary: judge the conversation.') : q.code ? `Wrote, in place of the missing line(s):\n${snippetText(q.code, choices)}`
                : choices.length ? `Chose: ${choices.join(', ')}` : 'Chose nothing').concat(text.trim() ? `\n${isInterview(q) ? '' : 'Reasoning: '}${text.trim()}` : '').slice(0, 3900),
            ...(q.visual?.diagram ? {structure: withoutIdentity(q.visual.diagram)} : {}),
        });
        const animation = animationOf(r.animation, q.visual?.diagram);
        const evaluation: Evaluation = {id: newId('ev'), score: r.score, verdict: r.verdict, feedback: r.feedback, concepts: r.concepts, at: Date.now(),
            ...(r.correctness ? {correctness: r.correctness} : {}), ...(r.efficiency ? {efficiency: r.efficiency} : {}), ...(r.interview ? {interview: r.interview} : {}),
            ...withVisual(visualOf(r.shapes, 'feedback', animation))};
        await mutate(nbId, nb => updateCell(nb, cellId, c => c.type === 'question' ? {...c, evaluation} : c));
        const scores = conceptScores(q.concepts, evaluation.concepts, evaluation.score);
        for (const s of scores) await updateProgress([s.id], p => applyEvaluation(p, evaluation.id, s.score, evaluation.at));
        tellJudged({source: 'notebook', id: evaluation.id, cell: cellId, question: q.prompt, feedback: evaluation.feedback, score: evaluation.score, concepts: scores});
        return evaluation;
    });
}

/**
 * A turn of the chat while an interview question is open: the exchange joins its record, and when the interviewer closed
 * it (the `notebook` tool's `assess`), it is assessed, this last exchange included.
 */
export async function interviewTurn(said: string, reply: string, assess = false): Promise<void> {
    const nb = active, open = openInterview(nb);
    if (!nb || !open || busy.has(`eval:${open.id}`)) return;
    await mutate(nb.id, cur => updateCell(cur, open.id, c => c.type === 'question' && !c.evaluation ? addExchange(c, said, reply) : c));
    if (!assess || active?.id !== nb.id) return;
    showNotebook(open.id);
    await submitAnswer(open.id, [], '');
}

/**
 * Animate Explanation: the existing structure-animation expert, one request. On an evaluated question the animation
 * goes into its evaluation; on an explanation or card it is appended after it.
 */
export function animateCell(cellId: string): Promise<Animation | null> {
    const nbId = active?.id, cell = active?.cells.find(c => c.id === cellId);
    if (!nbId || !cell) return Promise.resolve(null);
    return run(`anim:${cellId}`, 'Animating…', async () => {
        let topic: string, context: string, structure: unknown;
        if (cell.type === 'question') {
            const q = cell.question, ev = cell.evaluation;
            topic = ev ? `Show why the right answer is right${ev.verdict === 'correct' ? '' : ' and where the student\'s answer goes wrong'}: ${ev.feedback}` : `Illustrate the question: ${q.prompt}`;
            context = `${questionText(q)}\nKey: ${q.key.correct.join(', ')} ${q.key.answer}\n${cell.response ? `Student chose: ${cell.response.choices.join(', ')} ${cell.response.text}` : ''}`;
            structure = q.visual?.diagram;
        } else if (cell.type === 'text' || cell.type === 'card') {
            topic = `Animate this explanation: ${cell.title ?? ''} ${cell.markdown}`;context = cell.markdown;structure = cell.type === 'card' ? cell.diagram : undefined;
        } else if (cell.type === 'diagram') {
            topic = `Animate how this diagram's data structures work: ${cell.title ?? ''}`;context = '';structure = cell.diagram;
        } else return null;
        const r = await call<AnimReply>('structure_animation', {topic: topic.slice(0, 1000), context: context.slice(0, 8000), ...(structure ? {structure: withoutIdentity(structure)} : {})});
        const animation = animationOf(r, structure);
        if (!animation) throw new Error('No animation came back.');
        if (cell.type === 'question' && cell.evaluation) {
            await mutate(nbId, nb => updateCell(nb, cellId, c => c.type === 'question' && c.evaluation ? {...c, evaluation: {...c.evaluation, visual: {...c.evaluation.visual, animation}}} : c));
        } else {
            await mutate(nbId, nb => appendCell(nb, {type: 'animation', title: animation.title, animation, source: cell.source}).notebook);
        }
        return animation;
    });
}

// ── The chat ──

/** `runtime.notebook`: the active notebook's working context, compact, for this chat request only, with the scope its
 *  questions come from. */
export function notebookContext(): NotebookChatContext | null {
    if (!active) return null;
    let scope: NotebookChatContext['scope'];
    try {
        const s = scopeInfo(20);
        const lessonIds = ((state.lessonSpec as {knowledgeGraph?: {concepts?: {id?: unknown}[]}} | null)?.knowledgeGraph?.concepts ?? [])
            .map(c => String(c.id ?? '')).filter(Boolean).slice(0, 120);
        scope = {choice: s.choice, source: s.source, ...(s.mode ? {mode: s.mode} : {}), concepts: s.ids.map(id => `${id} (${conceptLabel(id)})`), omitted: s.omitted,
            lessonConcepts: lessonIds.map(id => `${id} (${conceptLabel(id)})`)};
    } catch { /* no scope known */ }
    return {...notebookChatContext(active), ...(scope ? {scope} : {})};
}

/**
 * The chat's `notebook` tool, action `scope`: where the next questions come from. `lesson` (this lesson's concepts),
 * `global` (every lesson's) or `graph` (what is selected in the Knowledge Graph); with `concepts` the Knowledge Graph
 * shows those concepts and they become the scope, none drops them. Concepts alone mean `graph`.
 */
export async function setNotebookScope(scope: unknown, concepts: unknown): Promise<void> {
    const names = Array.isArray(concepts) ? concepts.map(c => String(c).trim()).filter(Boolean).slice(0, 40) : null;
    const choice: ScopeChoice | null = scope === 'lesson' || scope === 'global' || scope === 'graph' ? scope : names ? 'graph' : null;
    if (names) await pickConcepts(choice === 'graph' ? names : []);
    if (choice) setScopeChoice(choice);
    else emit();
}

/** Shows the Notebook tab; with `cell`, brought into view there. */
export function showNotebook(cell?: string): void { window.dispatchEvent(new CustomEvent(NOTEBOOK_SHOW_EVENT, {detail: {cell}})); }

/** The chat agent's `notebook` tool: the same operations the tab's buttons run. */

/** An animation made now on `topic` (the structure-animation expert), over the diagram on screen if there is one. */
export function animateTopic(topic: string, focus = ''): Promise<Cell | null> {
    return run('animate', 'Animating…', async () => {
        await ensureNotebook();
        const shown = shownDiagram();
        const structure = shown?.diagram;
        const r = await call<AnimReply>('structure_animation', {topic: topic.slice(0, 1000),
            context: [focus ? `What the student is looking at: ${focus}` : '', shown?.path ? `The diagram on screen is of ${shown.path}.` : ''].filter(Boolean).join('\n').slice(0, 8000),
            ...(structure ? {structure: withoutIdentity(structure)} : {})});
        const animation = animationOf(r, structure);
        if (!animation) throw new Error('No animation came back.');
        return addCell({type: 'animation', title: animation.title ?? topic.slice(0, 80), animation, source: currentSource()});
    });
}

/** Keep what is on screen: the animation (else the diagram), or the one `what` names. */
async function keepShown(what: string, title: string): Promise<void> {
    const anim = what !== 'diagram' ? shownAnimation() : null;
    if (anim) {
        await addCell({type: 'animation', title: title || anim.title, animation: structuredClone(anim.animation), source: currentSource()});
        return;
    }
    const shown = what !== 'animation' ? shownDiagram() : null;
    if (shown?.diagram) {
        await addCell({type: 'diagram', title: title || shown.title || shown.path || 'Diagram', diagram: structuredClone(shown.diagram) as Record<string, unknown>,
            source: currentSource(shown.path ? {code: {path: shown.path}} : {})});
        return;
    }
    lastError = what === 'animation' ? 'No animation is on screen to keep.' : what === 'diagram' ? 'No diagram is on screen to keep.' : 'Nothing on screen to keep.';
    emit();
}

/** A follow-up to a Next Move question: the same scenario with one parameter changed (one of its what-ifs). */
export function varyNextMove(cellId: string, change: string): Promise<Cell | null> {
    const c = active?.cells.find(x => x.id === cellId);
    const q = c?.type === 'question' ? c.question : null;
    if (!q?.move) return Promise.resolve(null);
    return nextQuestion({kind: 'next-move', concepts: q.concepts.length ? q.concepts : undefined,
        vary: `The earlier scenario: ${q.move.scenario}\nIts question: ${q.prompt}\nWhat happened: ${q.key.answer}\nThe one change to make: ${change}`});
}

/**
 * The chat's `notebook` tool: anything the student asks the chat to put in the notebook. Their question (answered, or
 * only noted), the chat's own words (a note), the chat's own question, the diagram or animation on screen, a new
 * animation, a card, or the next question.
 */
export async function runNotebookTool(args: NotebookToolArgs): Promise<void> {
    const text = String(args.text ?? '').trim();
    const title = String(args.title ?? '').trim().slice(0, 120);
    const kind = ['single', 'multiple', 'free', 'code', 'next-move', 'interview'].includes(String(args.kind)) ? args.kind as Question['kind'] | 'interview' : 'any';
    // The chat's instructions to the expert: what the student is looking at, which the expert can't see.
    const focus = String(args.prompt ?? '').trim().slice(0, 4000);
    showNotebook();
    switch (String(args.action ?? '')) {
        case 'next_question': await nextQuestion({direction: text, kind, focus});break;
        case 'card': if (text) await explain(text, {form: 'card', focus});break;
        case 'explain': if (text) await explain(text, {focus});break;
        case 'record_question': if (text) await addCell({type: 'student', text: text.slice(0, 2000), source: currentSource()});break;
        case 'note': if (text) await addCell({type: 'text', ...(title ? {title} : {}), markdown: text.slice(0, 20000), source: currentSource()});break;
        case 'ask': { const cell = chatQuestion(args, id => !!knowledgeStore.getNode(id));if (cell) await addCell({...cell, source: currentSource()}, {working: true});break; }
        case 'animate': if (text) await animateTopic(text, focus);break;
        case 'keep': await keepShown(String(args.what ?? ''), title);break;
        case 'scope': await setNotebookScope(args.scope, args.concepts);break;
    }
}
