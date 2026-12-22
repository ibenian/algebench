/**
 * The Notebook's model (docs/notebook.md): notebooks of cells, the working-cell rules, and the compact views of a
 * notebook that the chat and the experts are given. Pure: no DOM, no storage, no network.
 *
 * A cell is a snapshot: it keeps its content (a diagram's JSON, an animation's scene and steps), never a reference to
 * lesson state, so later edits to a lesson don't change it.
 */
import type { Animation, ExpertShape } from '/structure/animation.js';
import { animationFromExpert } from '/structure/animation.js';
import { withoutIdentity } from '/visual-identity.js';
import { patternById } from './objectives.js';

/** Where a cell came from, to go back to it (and, later, to present from it). */
export interface SourceRef {
    /** The lesson (lesson-id.ts) and its title; `scene`/`step` 0-based (step -1: the scene's base view). */
    lesson?: string;
    lessonTitle?: string;
    scene?: number;
    step?: number;
    code?: {path: string; from?: number; to?: number};
    /** A Knowledge Graph concept id. */
    concept?: string;
    /** The view it was made in (view-state.ts, no camera): applied to go back there, as the Learning Plan does. */
    view?: Record<string, unknown>;
}

/** A diagram (structure-diagram JSON, model.ts) or an animation (its scene and steps): what questions, options and
 *  evaluations carry. */
export interface Visual { diagram?: Record<string, unknown>; animation?: Animation }

export type QuestionKind = 'single' | 'multiple' | 'free' | 'code' | 'next-move';
/** A Next Move question: its animation (`visual.animation`) plays up to `pause` (the steps before it, the setup), the
 *  student predicts what happens next, then it plays on from `pause` (the outcome). `scenario` is the setup in words
 *  and `variations` the what-ifs that each change one of its parameters (a follow-up question each). */
export interface NextMove { pause: number; scenario: string; variations: string[] }

/** The first outcome step's words begin with this mark (backend notebook handler). */
const NEXT_MARK = /^\s*NEXT\s*:\s*/i;
/** The animation without its mark, and where it pauses: the marked step, else `fallback`; always at least one step on
 *  each side (none for an animation of fewer than two steps). */
export function splitNextMove(a: Animation, fallback: number): {animation: Animation; pause: number} {
    const marked = a.steps.findIndex(s => NEXT_MARK.test(s.say ?? ''));
    const steps = a.steps.map(s => NEXT_MARK.test(s.say ?? '') ? {...s, say: (s.say ?? '').replace(NEXT_MARK, '')} : s);
    const pause = Math.min(Math.max(1, marked >= 0 ? marked : Math.round(fallback) || 0), Math.max(1, steps.length - 1));
    return {animation: {...a, steps}, pause};
}
/** The setup: the steps a Next Move question plays before the student answers. */
export const nextMoveSetup = (a: Animation, pause: number): Animation => ({...a, steps: a.steps.slice(0, Math.max(1, pause))});
/** A code-completion question's snippet: its lines, `blanks` the indices of the missing ones (the student writes
 *  those; the response's `choices` are their lines, in order). */
export interface CodeBlanks { language: string; lines: string[]; blanks: number[] }

/** The snippet as words for an expert: each missing line marked (with what the student wrote there, when given). */
export function snippetText(code: CodeBlanks, wrote: readonly string[] = []): string {
    let k = 0;
    return code.lines.map((line, i) => {
        if (!code.blanks.includes(i)) return line;
        const indent = /^\s*/.exec(line)?.[0] ?? '', n = ++k, w = wrote[n - 1]?.trim();
        return `${indent}${w ? `${w}   # <- the student's line ${n}` : `[missing line ${n}]`}`;
    }).join('\n');
}
export interface QuestionOption { id: string; text: string; visual?: Visual }
export interface Question {
    kind: QuestionKind;
    /** Markdown (math allowed). */
    prompt: string;
    visual?: Visual;
    options: QuestionOption[];
    /** Whether the student writes their reasoning: never, if they like, or always (a free question: always). */
    reasoning: 'none' | 'optional' | 'required';
    concepts: string[];
    difficulty?: string;
    /** `code` only: the snippet with its missing lines. */
    code?: CodeBlanks;
    /** `next-move` only: where its animation pauses, its scenario and its what-ifs. */
    move?: NextMove;
    /** The learning objective and question pattern it was written for (objectives.ts ids); absent on older questions
     *  and on the chat's own. */
    objective?: string;
    pattern?: string;
    /** A check question (a plan step's, or a presentation's Quick check): its feedback is one short sentence. */
    check?: boolean;
    /** The answer key: never drawn before the question is evaluated, sent only to the evaluator. */
    key: {correct: string[]; answer: string; criteria: string; /** By option id: why it is right, or the misconception it stands for. */ why?: Record<string, string>;
        /** A graded question (several valid approaches): the known ones with their scores, and each option's credit. */
        rubric?: Solution[]; credit?: Record<string, number>};
}
/** One known approach to a graded question (backend Solution): a guide for the evaluator, not every valid answer. */
export interface Solution { approach: string; complexity: string; verdict: 'optimal' | 'suboptimal' | 'incorrect'; score: number; note: string }
export interface Response { choices: string[]; text: string; at: number }
export type Verdict = 'correct' | 'partial' | 'incorrect';
export interface Evaluation {
    id: string;
    /** 0..1 */
    score: number;
    verdict: Verdict;
    feedback: string;
    /** Each assessed concept's own score, 0..1. */
    concepts: {id: string; score: number}[];
    /** A graded question's answer: does it solve the problem, and is it the best way (absent: not assessed). */
    correctness?: Verdict;
    efficiency?: 'optimal' | 'suboptimal';
    /** An interview question's answer: how the student got there. */
    interview?: InterviewAssessment;
    visual?: Visual;
    at: number;
}

/** What an interview assessment tells apart, in the order shown (backend INTERVIEW_SKILLS). */
export const INTERVIEW_SKILLS = {comprehension: 'Problem comprehension', discovery: 'Independent pattern discovery', reduction: 'Problem reduction',
    strategy: 'Solution strategy', correctness: 'Correctness and efficiency', complexity: 'Complexity analysis'} as const;
export type InterviewSkill = keyof typeof INTERVIEW_SKILLS;
/** `discovery`: whether the student found the solution, or was guided to it. A skill the interview never reached is absent. */
export interface InterviewAssessment { discovery: 'independent' | 'guided' | 'not_reached'; assistance: 'none' | 'light' | 'moderate' | 'heavy';
    skills: {skill: InterviewSkill; score: number; note: string}[] }
/** One message of an interview, as said in the chat. */
export interface InterviewLine { who: 'student' | 'interviewer'; text: string }

interface CellBase { id: string; createdAt: number; source?: SourceRef; concepts?: string[];
    /** The cells in scope it was written on (Next question with cells in scope): linked from its bar. */
    basedOn?: string[] }
export type Cell = CellBase & (
    | {type: 'text'; title?: string; markdown: string}
    | {type: 'student'; text: string}
    | {type: 'question'; question: Question; response?: Response; evaluation?: Evaluation; attempts?: {response: Response; evaluation: Evaluation; discussion?: InterviewLine[]}[];
        /** An interview question only: what was said about it in the chat, before it was assessed. */
        discussion?: InterviewLine[]}
    | {type: 'diagram'; title?: string; diagram: Record<string, unknown>}
    | {type: 'animation'; title?: string; animation: Animation}
    | {type: 'code'; path?: string; language: string; code: string}
    | {type: 'card'; title: string; markdown: string; diagram?: Record<string, unknown>}
);
export type CellType = Cell['type'];
/** A cell before it is added: no id or time yet. */
export type NewCell = Cell extends infer C ? C extends Cell ? Omit<C, 'id' | 'createdAt'> & {id?: string; createdAt?: number} : never : never;

export interface Notebook { id: string; name: string; createdAt: number; updatedAt: number; workingCellId: string | null; cells: Cell[];
    /** Cells the student put in scope: what Next question (and an explanation) works on, beside the concepts in scope. */
    scopeCells?: string[] }

export const CELL_LIMIT = 400;

export const newId = (prefix: string, now = Date.now()): string => `${prefix}-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function newNotebook(name: string, now = Date.now()): Notebook {
    return {id: newId('nb', now), name: name.trim().slice(0, 80) || 'Notebook', createdAt: now, updatedAt: now, workingCellId: null, cells: []};
}

/** Cells that begin an exploration context: added, they become the working cell. */
export const startsContext = (c: {type: CellType}): boolean => c.type === 'student' || c.type === 'question';

/**
 * Add `cell` at the end. A cell that starts a context (a student's question, a generated question) becomes the working
 * cell, unless `working` says otherwise; supporting content never moves it.
 */
export function appendCell(nb: Notebook, cell: NewCell, opts: {working?: boolean; now?: number} = {}): {notebook: Notebook; cell: Cell} {
    const now = opts.now ?? Date.now();
    const full = {...cell, id: cell.id ?? newId('c', now), createdAt: cell.createdAt ?? now} as Cell;
    const cells = [...nb.cells, full].slice(-CELL_LIMIT);
    const working = opts.working ?? startsContext(full);
    const workingCellId = working ? full.id : cells.some(c => c.id === nb.workingCellId) ? nb.workingCellId : null;
    return {notebook: {...nb, cells, workingCellId, updatedAt: now}, cell: full};
}

/** The student makes `id` the working cell; nothing else does that to an existing cell. */
export function setWorkingCell(nb: Notebook, id: string | null, now = Date.now()): Notebook {
    if (id !== null && !nb.cells.some(c => c.id === id)) return nb;
    return {...nb, workingCellId: id, updatedAt: now};
}

/** Replace a cell (an answer, an evaluation added) in place; the working cell stays. */
export function updateCell(nb: Notebook, id: string, f: (c: Cell) => Cell, now = Date.now()): Notebook {
    return {...nb, cells: nb.cells.map(c => c.id === id ? f(c) : c), updatedAt: now};
}

/** Delete a cell. Deleting the working cell moves the working context to the nearest earlier cell that starts one. */
export function deleteCell(nb: Notebook, id: string, now = Date.now()): Notebook {
    const k = nb.cells.findIndex(c => c.id === id);
    if (k < 0) return nb;
    const cells = nb.cells.filter(c => c.id !== id);
    let workingCellId = nb.workingCellId;
    if (workingCellId === id) workingCellId = [...nb.cells.slice(0, k)].reverse().find(startsContext)?.id ?? null;
    const scopeCells = nb.scopeCells?.filter(x => x !== id);
    return {...nb, cells, workingCellId, ...(scopeCells ? {scopeCells} : {}), updatedAt: now};
}

/** Whether cell `id` is in the notebook's scope. */
export const inScope = (nb: Notebook, id: string): boolean => !!nb.scopeCells?.includes(id);

/** Put cell `id` in the scope, or take it out. */
export function toggleScopeCell(nb: Notebook, id: string, now = Date.now()): Notebook {
    if (!nb.cells.some(c => c.id === id)) return nb;
    const was = nb.scopeCells ?? [];
    return {...nb, scopeCells: was.includes(id) ? was.filter(x => x !== id) : [...was, id], updatedAt: now};
}

/** The cells in scope, each in full (a code cell's code whole, not a summary): the `material` the experts work on. */
export function scopeMaterialText(nb: Notebook, budget = 11_000): string {
    const cells = (nb.scopeCells ?? []).map(id => nb.cells.find(c => c.id === id)).filter((c): c is Cell => !!c);
    const one = (c: Cell): string => {
        const src = sourceSummary(c.source);
        switch (c.type) {
            case 'code': return `code${c.path ? ` ${c.path}` : ''} (${c.language})${src ? `, ${src}` : ''}:\n${c.code.slice(0, 6000)}`;
            case 'text': return `explanation${c.title ? ` "${c.title}"` : ''}:\n${c.markdown.slice(0, 4000)}`;
            case 'card': return `cheat-sheet card "${c.title}":\n${c.markdown.slice(0, 3000)}${c.diagram ? `\n${visualSummary({diagram: c.diagram})}` : ''}`;
            case 'student': return `student question: ${c.text}`;
            default: return cellLine(c, {key: false});
        }
    };
    let out = '';
    for (const [i, c] of cells.entries()) {
        const part = `[${i + 1}] ${one(c)}\n\n`;
        if (out.length + part.length > budget) break;
        out += part;
    }
    return out.trim();
}

export function renameNotebook(nb: Notebook, name: string, now = Date.now()): Notebook {
    const n = name.trim().slice(0, 80);
    return n ? {...nb, name: n, updatedAt: now} : nb;
}

/** The working context: the working cell and every cell after it (none without a working cell). */
export function workingContext(nb: Notebook): Cell[] {
    const k = nb.cells.findIndex(c => c.id === nb.workingCellId);
    return k < 0 ? [] : nb.cells.slice(k);
}

/** Notebooks whose name holds `query` (any case), most recently changed first. */
export function searchNotebooks<T extends {name: string; updatedAt: number}>(all: T[], query: string): T[] {
    const q = query.trim().toLowerCase();
    return all.filter(n => !q || n.name.toLowerCase().includes(q)).sort((a, b) => b.updatedAt - a.updatedAt);
}

// ── Interview questions (the Real question pattern) ──

type QuestionCell = Cell & {type: 'question'};
/** A question talked through in the chat, its tutor the interviewer. */
export const isInterview = (q: Question): boolean => q.kind === 'free' && patternById(q.pattern)?.kind === 'interview';

/** The interview under way: the working cell, when it is an interview question not assessed yet. */
export function openInterview(nb: Notebook | null): QuestionCell | null {
    const c = nb?.cells.find(x => x.id === nb.workingCellId);
    return c?.type === 'question' && !c.evaluation && isInterview(c.question) ? c : null;
}

/** The learner's words that open an interview or go on with it (its button): requests, not part of their reasoning. */
export const INTERVIEW_OPENING = "Let's talk through this interview question";
export const INTERVIEW_RESUME = "Let's continue the interview";
const INTERVIEW_LINES = 120, INTERVIEW_LINE_MAX = 2000;

/** An exchange in the chat added to the interview's record. */
export function addExchange(c: QuestionCell, said: string, reply: string): QuestionCell {
    const line = (who: InterviewLine['who'], text: string): InterviewLine[] => text.trim() ? [{who, text: text.trim().slice(0, INTERVIEW_LINE_MAX)}] : [];
    const added = [...([INTERVIEW_OPENING, INTERVIEW_RESUME].includes(said.trim()) ? [] : line('student', said)), ...line('interviewer', reply)];
    return added.length ? {...c, discussion: [...(c.discussion ?? []), ...added].slice(-INTERVIEW_LINES)} : c;
}

/** Whether the student has said anything in the interview: enough to assess without a written summary. */
export const hasSpoken = (c: QuestionCell): boolean => !!c.discussion?.some(l => l.who === 'student');

/** The interview as the evaluator reads it, the most recent kept when it is long. */
export const interviewText = (c: QuestionCell, budget = 13_500): string =>
    fitLines((c.discussion ?? []).map(l => `${l.who === 'student' ? 'Student' : 'Interviewer'}: ${l.text}`), budget, 'last', INTERVIEW_LINE_MAX + 20);

// ── Compact views ──

const clip = (s: unknown, n: number): string => {
    const t = String(s ?? '').replace(/\s+/g, ' ').trim();
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** A diagram or animation in a few words: its title and its shapes (kind, label, a few values). */
export function visualSummary(v: Visual | undefined): string {
    if (!v) return '';
    const scene = (v.animation?.scene ?? v.diagram) as {title?: unknown; items?: unknown} | undefined;
    const shapes: string[] = [];
    const walk = (items: unknown) => {
        if (!Array.isArray(items)) return;
        for (const s of items as Record<string, unknown>[]) {
            if (!s || typeof s !== 'object') continue;
            if (s.kind === 'group') { walk(s.items);continue; }
            const vals = Array.isArray(s.items) ? s.items : Array.isArray(s.words) ? s.words : Array.isArray(s.nodes) ? s.nodes : null;
            const shown = vals ? `: ${clip(vals.slice(0, 8).map(x => typeof x === 'object' && x ? (x as {value?: unknown}).value ?? '' : x).join(', '), 60)}` : s.value !== undefined ? ` = ${clip(s.value, 30)}` : '';
            shapes.push(`${String(s.kind ?? 'shape')}${s.label ? ` "${clip(s.label, 30)}"` : ''}${shown}`);
        }
    };
    walk(scene?.items);
    const title = v.animation?.title ?? scene?.title;
    const kind = v.animation ? `animation (${v.animation.steps.length} steps)` : 'diagram';
    return clip(`${kind}${title ? ` "${clip(title, 60)}"` : ''}${shapes.length ? `: ${shapes.slice(0, 4).join('; ')}` : ''}`, 240);
}

export function sourceSummary(s: SourceRef | undefined): string {
    if (!s) return '';
    const parts = [s.lessonTitle ?? s.lesson, s.scene !== undefined ? `scene ${s.scene + 1}` : '', s.step !== undefined && s.step >= 0 ? `step ${s.step + 1}` : '',
        s.code ? `${s.code.path}${s.code.from ? `:${s.code.from}${s.code.to && s.code.to !== s.code.from ? `-${s.code.to}` : ''}` : ''}` : '', s.concept ? `concept ${s.concept}` : ''].filter(Boolean);
    return parts.length ? `from ${parts.join(', ')}` : '';
}

const DISCOVERY_WORDS = {independent: 'found independently', guided: 'reached with guidance', not_reached: 'not reached'} as const;

/** One line for a cell: what it is and says, compact and deterministic (no diagram JSON, no frames). */
export function cellLine(c: Cell, opts: {key?: boolean} = {}): string {
    const src = sourceSummary(c.source);
    const tail = src ? ` (${src})` : '';
    switch (c.type) {
        case 'student': return `student question: ${clip(c.text, 300)}${tail}`;
        case 'text': return `explanation${c.title ? ` "${clip(c.title, 60)}"` : ''}: ${clip(c.markdown, 300)}${tail}`;
        case 'card': return `cheat-sheet card "${clip(c.title, 60)}": ${clip(c.markdown, 200)}${c.diagram ? `; ${visualSummary({diagram: c.diagram})}` : ''}${tail}`;
        case 'diagram': return `${visualSummary({diagram: c.diagram})}${tail}`;
        case 'animation': return `${visualSummary({animation: c.animation})}${tail}`;
        case 'code': return `code${c.path ? ` ${c.path}` : ''} (${c.language}): ${clip(c.code, 200)}${tail}`;
        case 'question': {
            const q = c.question;
            // What was asked, what the student did and how it went first; then the options and the rest.
            const opts2 = q.options.map(o => `${o.id}) ${clip(o.text, opts.key ? 120 : 60)}${o.visual ? ` [${visualSummary(o.visual)}]` : ''}`).join(' | ');
            const parts = [`${q.kind === 'next-move' ? 'next-move (predict what happens next)' : q.kind === 'free' ? 'free-form' : q.kind === 'multiple' ? 'multiple-choice (select all)' : q.kind === 'code' ? 'code-completion' : 'single-choice'} question: ${clip(q.prompt, opts.key ? 400 : 220)}`];
            if (q.move) parts.push(`scenario (animated, paused before the next move): ${clip(q.move.scenario, opts.key ? 400 : 200)}`);
            if (q.code) parts.push(`snippet (${q.code.language}): ${clip(snippetText(q.code).replace(/\n/g, ' ⏎ '), opts.key ? 600 : 240)}`);
            if (c.response) parts.push(q.kind === 'code'
                ? `student wrote: ${c.response.choices.map(l => clip(l, 100)).join(' | ') || '-'}${c.response.text ? `, reasoning: ${clip(c.response.text, 160)}` : ''}`
                : `student answered: ${c.response.choices.join(', ') || '-'}${c.response.text ? `, reasoning: ${clip(c.response.text, 160)}` : ''}`);
            else parts.push('not answered yet');
            if (c.evaluation) parts.push(`evaluation: ${c.evaluation.verdict} (${c.evaluation.score.toFixed(2)})${c.evaluation.interview ? `, solution ${DISCOVERY_WORDS[c.evaluation.interview.discovery]}, help given: ${c.evaluation.interview.assistance}` : ''}: ${clip(c.evaluation.feedback, 200)}`);
            if (c.attempts?.length) parts.push(`earlier attempts: ${c.attempts.map(a => `${a.response.choices.join(', ') || '-'} ${a.evaluation.verdict}`).join('; ')}`);
            if (opts2) parts.push(`options: ${opts2}`);
            if (q.visual) parts.push(`shows ${visualSummary(q.visual)}`);
            if (q.concepts.length) parts.push(`concepts: ${q.concepts.join(', ')}`);
            if (q.pattern) parts.push(`pattern: ${q.pattern}`);
            if (opts.key) parts.push(`answer key: correct ${q.key.correct.join(', ') || '-'}; ${clip(q.key.answer, 200)}; criteria: ${clip(q.key.criteria, 200)}`);
            return parts.join('; ') + tail;
        }
    }
}

/** An evaluation's feedback without a verdict it opens with ("Correct!", "Not quite."): the verdict is shown and
 *  spoken before it, so it would be said twice. */
export function feedbackBody(feedback: string): string {
    const rest = feedback.replace(/^\s*(?:\*\*)?(?:(?:that's|that is|you're|you are)\s+)?(?:(?:absolutely|exactly|fully|mostly|partly|partially)\s+)?(?:correct|right|incorrect|wrong|not quite|well done|great job|nice work)(?:\s+answer)?\s*[!.:,—–-]+(?:\*\*)?\s*/i, '');
    return rest.trim() ? rest.charAt(0).toUpperCase() + rest.slice(1) : feedback;
}

export const CHAT_CONTEXT_CELLS = 12;

/** What the chat agent is told (`runtime.notebook`), rebuilt for each request: the notebook, its working cell, and the
 *  working context, a line a cell. */
export interface NotebookChatContext { id: string; name: string; workingCellId: string | null; cells: {id: string; type: CellType; working: boolean; line: string}[]; total: number; omitted: number;
    /** The working cell in full: what it says, and what it draws (a diagram's JSON, an animation's scene and steps). */
    working?: WorkingCellDetail;
    /** Where Next question draws from (ops.ts scopeInfo): the choice, where it comes from, its concepts as `id (label)`. */
    scope?: {choice: string; source: string; mode?: string; concepts: string[]; omitted: number;
        /** This lesson's concepts, `id (label)`: what the chat can pick for the scope by id. */
        lessonConcepts?: string[]} }
export interface WorkingCellDetail { id: string; type: CellType; text: string; visual?: Record<string, unknown>;
    /** An interview question not assessed yet: the chat agent is its interviewer. */
    interview?: true }
export function notebookChatContext(nb: Notebook): NotebookChatContext {
    const ctx = workingContext(nb);
    const shown = ctx.slice(0, CHAT_CONTEXT_CELLS);
    const working = nb.cells.find(c => c.id === nb.workingCellId);
    return {id: nb.id, name: nb.name, workingCellId: nb.workingCellId, total: nb.cells.length, omitted: ctx.length - shown.length,
        cells: shown.map(c => ({id: c.id, type: c.type, working: c.id === nb.workingCellId, line: cellLine(c)})),
        ...(working ? {working: {...workingCellDetail(working), ...(openInterview(nb) ? {interview: true as const} : {})}} : {})};
}

/** What one cell holds, in full (within WORKING_TEXT_MAX): its text, a question with the student's work on it (its
 *  answer key only once evaluated, as the working context gives it), and the visual it draws. */
const WORKING_TEXT_MAX = 6000;
export function workingCellDetail(c: Cell): WorkingCellDetail {
    const src = sourceSummary(c.source), lines: string[] = [];
    let visual: Record<string, unknown> | undefined;
    switch (c.type) {
        case 'student': lines.push(`The student's question: ${c.text}`);break;
        case 'text': lines.push(`Explanation${c.title ? ` "${c.title}"` : ''}:`, c.markdown);break;
        case 'card': lines.push(`Cheat-sheet card "${c.title}":`, c.markdown);visual = c.diagram;break;
        case 'diagram': lines.push(`Diagram${c.title ? ` "${c.title}"` : ''} (its JSON below).`);visual = c.diagram;break;
        case 'animation': lines.push(`Animation${c.title ? ` "${c.title}"` : ''}, ${c.animation.steps.length} steps (its scene and steps below).`);
            visual = c.animation as unknown as Record<string, unknown>;break;
        case 'code': {
            const at = c.source?.code;
            lines.push(`Code${c.path ? ` from ${c.path}` : ''}${at?.from ? `, lines ${at.from}–${at.to ?? at.from}` : ''} (${c.language}):`, c.code);
            break;
        }
        case 'question': {
            const q = c.question;
            lines.push(`Question (${q.kind}): ${q.prompt}`);
            if (q.code) lines.push(`Snippet (${q.code.language}):`, snippetText(q.code));
            if (q.move) lines.push(`Scenario, animated and paused before the next move: ${q.move.scenario}`);
            for (const o of q.options) lines.push(`  ${o.id}) ${o.text}${o.visual ? ` [${visualSummary(o.visual)}]` : ''}`);
            if (q.visual) {lines.push(`It shows ${visualSummary(q.visual)} (below).`);visual = (q.visual.diagram ?? q.visual.animation) as Record<string, unknown> | undefined;}
            if (c.response) lines.push(q.kind === 'code' ? `The student wrote:\n${c.response.choices.join('\n')}` : `The student answered: ${c.response.choices.join(', ') || '-'}`,
                ...(c.response.text ? [`Their reasoning: ${c.response.text}`] : []));
            else lines.push('Not answered yet.');
            if (c.attempts?.length) lines.push(`Earlier attempts: ${c.attempts.map(a => `${a.response.choices.join(', ') || '-'} (${a.evaluation.verdict})`).join('; ')}`);
            if (c.evaluation) lines.push(`Evaluation: ${c.evaluation.verdict} (${c.evaluation.score.toFixed(2)}): ${c.evaluation.feedback}`,
                `Answer key: correct ${q.key.correct.join(', ') || '-'}; ${q.key.answer}; criteria: ${q.key.criteria}`);
            if (q.concepts.length) lines.push(`Concepts: ${q.concepts.join(', ')}`);
            break;
        }
    }
    if (c.concepts?.length && c.type !== 'question') lines.push(`Concepts: ${c.concepts.join(', ')}`);
    if (src) lines.push(`From: ${src}`);
    const text = lines.join('\n');   // as written: code and markdown keep their lines
    return {id: c.id, type: c.type, text: text.length > WORKING_TEXT_MAX ? `${text.slice(0, WORKING_TEXT_MAX - 1)}…` : text, ...(visual ? {visual: withoutIdentity(visual)} : {})};
}

/** The question history an expert writes the next question from: every question in the notebook (also outside the
 *  working context) with the response and evaluation, oldest first, the last `max`. */
export function questionHistory(nb: Notebook, max = 20): string[] {
    return nb.cells.filter(c => c.type === 'question').slice(-max).map(c => cellLine(c));
}

/** What an expert request may carry in one text field (the handlers' limits, with room to spare). */
export const EXPERT_TEXT_BUDGET = 9000;

/**
 * Lines joined within `budget` characters, whatever the notebook's size: the most recent kept (`keep: 'last'`, a
 * history) or the first (`keep: 'first'`, a working context, which starts at the working cell), each line capped,
 * and a note of how many were left out.
 */
export function fitLines(lines: string[], budget = EXPERT_TEXT_BUDGET, keep: 'first' | 'last' = 'last', lineMax = 1500): string {
    const capped = lines.map(l => clip(l, lineMax));
    const order = keep === 'last' ? [...capped].reverse() : capped;
    const out: string[] = [];
    let used = 0;
    for (const l of order) {
        if (used + l.length + 1 > budget - 60) break;
        out.push(l);used += l.length + 1;
    }
    const left = capped.length - out.length;
    if (keep === 'last') out.reverse();
    const note = left ? (keep === 'last' ? `(${left} earlier left out)` : `(${left} more left out)`) : '';
    return (keep === 'last' ? [note, ...out] : [...out, note]).filter(Boolean).join('\n');
}

/** The question history an expert request carries, numbered, within the budget. */
export const questionHistoryText = (nb: Notebook): string => fitLines(questionHistory(nb).map((l, i) => `${i + 1}. ${l}`), EXPERT_TEXT_BUDGET, 'last', 900);

/** The working context as an expert sees it: full lines, answer keys of evaluated questions included, within the budget. */
export function workingContextText(nb: Notebook, max = 16): string {
    return fitLines(workingContext(nb).slice(0, max).map((c, i) => `${i + 1}. ${c.id === nb.workingCellId ? '[working] ' : ''}${cellLine(c, {key: c.type === 'question' && !!c.evaluation})}`), EXPERT_TEXT_BUDGET, 'first');
}

// ── Visuals from an expert ──

/** The shapes an expert returns for one owner (the question, an option, the feedback), drawn as one structure diagram:
 *  validated by the animation pipeline's own reading of shapes (animationFromExpert). */
export function visualFromShapes(shapes: ExpertShape[], source?: unknown): {diagram?: Record<string, unknown>; problems: string[]} {
    if (!shapes.length) return {problems: []};
    const {animation, problems} = animationFromExpert({shapes, steps: []}, source);
    const items = (animation.scene as {items?: unknown[]}).items ?? [];
    return items.length ? {diagram: animation.scene as Record<string, unknown>, problems} : {problems};
}

/** Group an expert's owned shapes by owner. */
export function shapesByOwner(shapes: (ExpertShape & {owner?: string})[]): Map<string, ExpertShape[]> {
    const out = new Map<string, ExpertShape[]>();
    for (const s of shapes) {
        const owner = String(s.owner ?? '').trim() || 'question';
        const {owner: _o, ...shape} = s;
        void _o;
        out.set(owner, [...(out.get(owner) ?? []), shape]);
    }
    return out;
}

/** What the chat's `notebook` tool passes (backend/agent_tools.py NOTEBOOK_TOOL_DECL); runNotebookTool (ops.ts) runs it. */
export interface NotebookToolArgs {
    action?: unknown; text?: unknown; title?: unknown; kind?: unknown; prompt?: unknown;
    options?: unknown; correct?: unknown; answer?: unknown; concepts?: unknown; what?: unknown; scope?: unknown;
}

const strings = (v: unknown, max: number): string[] => Array.isArray(v) ? v.map(x => String(x ?? '').trim()).filter(Boolean).slice(0, max) : [];

/** The chat's own question, as it asked it, kept as a question cell the student answers here (and the evaluator checks
 *  against the chat's key). Options become A, B, C…; without options it is a written answer. */
export function chatQuestion(args: NotebookToolArgs, known: (id: string) => boolean): NewCell | null {
    const prompt = String(args.text ?? '').trim().slice(0, 4000);
    if (!prompt) return null;
    const options = strings(args.options, 8).map((text, i) => ({id: String.fromCharCode(65 + i), text: text.slice(0, 600)}));
    const ids = new Set(options.map(o => o.id));
    // The key: letters (A, "b") or the options' own words.
    const correct = strings(args.correct, 8).map(c => {
        const up = c.toUpperCase();
        return ids.has(up) ? up : options.find(o => o.text.toLowerCase() === c.toLowerCase())?.id ?? '';
    }).filter(Boolean);
    const kind: Question['kind'] = !options.length ? 'free' : args.kind === 'multiple' || correct.length > 1 ? 'multiple' : 'single';
    const concepts = strings(args.concepts, 8).filter(known);
    const answer = String(args.answer ?? '').trim().slice(0, 2000);
    return {type: 'question', concepts, question: {kind, prompt, options, concepts,
        reasoning: kind === 'free' ? 'required' : 'optional',
        key: {correct, answer, criteria: answer ? `Matches: ${answer}` : 'Judge on the reasoning.'}}};
}

/**
 * Analyze Options: what the chat is asked for an answered choice question. A comparative analysis of every option:
 * each one's validity, correctness and cost (the key's notes and credits, and the graded rubric, as the tutor's
 * guide), the valid but slower ones discussed, and the right ones kept for last. `display` is the learner's short
 * question; `text` carries the details to the tutor.
 */
export function analyzeOptionsAsk(q: Question, chose: readonly string[] = []): {text: string; display: string} | null {
    if (q.options.length < 2) return null;
    const option = (o: QuestionOption) => {
        const credit = q.key.credit?.[o.id];
        const notes = [q.key.correct.includes(o.id) ? 'right' : '', credit !== undefined ? `credit ${credit}` : '', q.key.why?.[o.id] ?? ''].filter(Boolean).join('; ');
        return `${o.id}) ${o.text || '(its diagram)'}${notes ? `  [key: ${notes}]` : ''}`;
    };
    const rubric = q.key.rubric?.length
        ? `\nKnown approaches (graded by efficiency): ${q.key.rubric.map(s => `${s.approach}${s.complexity ? ` (${s.complexity})` : ''}: ${s.verdict}, ${s.score}`).join('; ')}`
        : '';
    const display = 'Analyze the options';
    const text = [
        `${display} of this question in my notebook, one by one.`,
        `Question (${q.kind === 'multiple' ? 'select all that apply' : 'one answer'}): ${q.prompt}`,
        `Options:\n${q.options.map(option).join('\n')}${rubric}`,
        q.key.answer ? `Reference answer: ${q.key.answer}` : '',
        chose.length ? `I chose: ${chose.join(', ')}.` : '',
        'Go through the wrong and the valid-but-slower options first, each on its own: is it valid, is it correct, what does it cost '
        + 'and why (its misconception when wrong; what makes it slower when valid; for a combination, judge the techniques together). '
        + 'Keep the right (or most efficient) option(s) for last, and end with why they are the best answer. Compare, don\'t just restate.',
    ].filter(Boolean).join('\n');
    return {text, display};
}
