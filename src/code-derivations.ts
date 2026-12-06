/**
 * Code derivations: authored, directed transformations from one implementation to another (`codeDerivations` in the
 * lesson, docs/code-derivations.md). Together they form a directed graph over implementations, not a sequence: any
 * number may leave the code in hand, and the learner picks where to go.
 *
 * This module is the model: resolving the two ends, finding what leaves the code in hand, grouping it by intent,
 * finding the edge between two implementations, and the bounded snapshot the chat tutor is told
 * (`runtime.codeDerivations`, rendered by backend/agent_tools.py). Pure apart from the small active-derivation store at
 * the end, so it is unit-tested in Node. Nothing here invents an edge: every derivation offered is one the lesson
 * authored, with both ends found in its code.
 */
import { topLevelFunctions } from '/code-alternatives.js';
import type { AltGroup, AltSource } from '/code-alternatives.js';
import type { CodeDerivation, CodeFile, CodeImplementationRef, KnowledgeGraph } from '/types/lesson.js';

export type { CodeDerivation } from '/types/lesson.js';

/** What the lesson says about its code: the files, the derivations between them and the concepts they cite. */
export interface DerivationLesson { codeFiles?: CodeFile[]; codeDerivations?: CodeDerivation[]; knowledgeGraph?: KnowledgeGraph }
/** The code in hand: a file and the lines on screen (Type along's block, or the Code tab's view). */
export interface CodeAt { file: string; from: number; to: number }

/**
 * The intents the menu knows by name, in the order it offers them. Any other kebab-case intent is accepted and shown
 * under its own name (`intentInfo`): the list names the common ones, it does not close the set.
 */
export const DERIVATION_INTENTS: Record<string, {label: string; icon: string; blurb: string}> = {
    optimize: {label: 'Optimize', icon: '⚡', blurb: 'Same answers, less time or memory'},
    simplify: {label: 'Simplify', icon: '✂', blurb: 'Same behaviour, less to read'},
    refactor: {label: 'Refactor', icon: '♻', blurb: 'Same behaviour, better structure'},
    generalize: {label: 'Generalize', icon: '⤢', blurb: 'Solve a wider problem'},
    alternative: {label: 'Alternative', icon: '⇋', blurb: 'Another way to the same answer'},
    fix: {label: 'Fix', icon: '🛠', blurb: 'Same goal, without the bug'},
};

export function intentInfo(intent: string): {label: string; icon: string; blurb: string} {
    return DERIVATION_INTENTS[intent]
        ?? {label: intent.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), icon: '➜', blurb: ''};
}

/** One end of a derivation, found in the lesson's code. */
export interface Implementation { ref: CodeImplementationRef; file: CodeFile; name: string; from: number; to: number; code: string }

/** The function (or whole file) a reference names; null when the file or the function isn't there. */
export function resolveImplementation(files: readonly CodeFile[], ref: CodeImplementationRef): Implementation | null {
    const file = files.find(f => f.id === ref.file);
    if (!file) return null;
    const lines = file.source.split('\n');
    if (ref.function === undefined) {
        return {ref, file, name: file.path.split('/').pop() ?? file.path, from: 1, to: lines.length, code: file.source.replace(/\s+$/, '')};
    }
    const fn = topLevelFunctions(file.source).find(f => f.name === ref.function);
    return fn ? {ref, file, name: fn.name, from: fn.from, to: fn.to, code: lines.slice(fn.from - 1, fn.to).join('\n').replace(/\s+$/, '')} : null;
}

export const implementationKey = (ref: CodeImplementationRef): string => `${ref.file}#${ref.function ?? ''}`;
export const sameImplementation = (a: CodeImplementationRef, b: CodeImplementationRef): boolean => implementationKey(a) === implementationKey(b);

/** Whether the code in hand is (or is inside) this implementation: same file, overlapping lines. */
export function implementationAt(files: readonly CodeFile[], ref: CodeImplementationRef, at: CodeAt): boolean {
    if (ref.file !== at.file) return false;
    const impl = resolveImplementation(files, ref);
    return !!impl && impl.from <= at.to && impl.to >= at.from;
}

/** The derivations whose two ends both resolve: the only ones ever offered. */
export function resolvedDerivations(lesson: DerivationLesson | null | undefined): CodeDerivation[] {
    const files = lesson?.codeFiles ?? [];
    return (lesson?.codeDerivations ?? []).filter(d => resolveImplementation(files, d.from) && resolveImplementation(files, d.to));
}

/**
 * What leaves the code in hand. A function-level end is preferred over a whole-file one: on `fib`, a derivation from
 * `fib` is what is meant, not one from the file `fib` sits in (both are offered when both exist).
 */
export function outgoingDerivations(lesson: DerivationLesson | null | undefined, at: CodeAt | null): CodeDerivation[] {
    if (!at) return [];
    const files = lesson?.codeFiles ?? [];
    return resolvedDerivations(lesson).filter(d => implementationAt(files, d.from, at));
}

/** What arrives at the code in hand: the derivations it is the target of, each from another starting code. */
export function incomingDerivations(lesson: DerivationLesson | null | undefined, at: CodeAt | null): CodeDerivation[] {
    if (!at) return [];
    const files = lesson?.codeFiles ?? [];
    return resolvedDerivations(lesson).filter(d => implementationAt(files, d.to, at) && !implementationAt(files, d.from, at));
}

export interface IntentGroup { intent: string; label: string; icon: string; blurb: string; derivations: CodeDerivation[] }

/** Derivations by intent: the known intents in their order, then any others by name. Only intents with derivations. */
export function groupByIntent(derivations: readonly CodeDerivation[]): IntentGroup[] {
    const known = Object.keys(DERIVATION_INTENTS);
    const intents = [...new Set(derivations.map(d => d.intent))]
        .sort((a, b) => (known.indexOf(a) + 1 || known.length + 1) - (known.indexOf(b) + 1 || known.length + 1) || a.localeCompare(b));
    return intents.map(intent => ({intent, ...intentInfo(intent), derivations: derivations.filter(d => d.intent === intent)}));
}

/** The authored derivation from `from` to `to`, respecting direction; null when the lesson has none. */
export function derivationBetween(lesson: DerivationLesson | null | undefined, from: CodeImplementationRef, to: CodeImplementationRef): CodeDerivation | null {
    return resolvedDerivations(lesson).find(d => sameImplementation(d.from, from) && sameImplementation(d.to, to)) ?? null;
}

/**
 * The two ends by name, as the learner is told them. Versions of one function in different files share its name
 * (min_jumps in v2_table.py and in v3_bfs.py): each then says its file, so "from" and "to" can be told apart.
 */
export function derivationEndNames(files: readonly CodeFile[], d: CodeDerivation): [string, string] {
    const from = resolveImplementation(files, d.from), to = resolveImplementation(files, d.to);
    const plain = (impl: Implementation | null, ref: CodeImplementationRef) => impl?.name ?? ref.function ?? ref.file;
    const a = plain(from, d.from), b = plain(to, d.to);
    if (a !== b || !from || !to) return [a, b];
    const inFile = (impl: Implementation) => `${impl.name} (${impl.file.path.split('/').pop()})`;
    return [inFile(from), inFile(to)];
}

/** The two ends in full, for a list of choices: the function with its file (`fib (recursion.py)`), or the file alone. */
export function derivationEndLabels(files: readonly CodeFile[], d: CodeDerivation): [string, string] {
    const label = (ref: CodeImplementationRef) => {
        const impl = resolveImplementation(files, ref), file = impl?.file.path.split('/').pop() ?? ref.file;
        return ref.function ? `${impl?.name ?? ref.function} (${file})` : file;
    };
    return [label(d.from), label(d.to)];
}

export const leapCount = (d: CodeDerivation): number => d.steps.filter(s => s.leap).length;

export function findDerivation(lesson: DerivationLesson | null | undefined, id: string): CodeDerivation | null {
    return resolvedDerivations(lesson).find(d => d.id === id) ?? null;
}

/** The id Alternatives gives a source (`alt:<file>:<function>`), so a derivation's ends can go in its pickers. */
export const altSourceId = (ref: CodeImplementationRef): string => `alt:${ref.file}:${ref.function ?? ''}`;
/** Back from an Alternatives source id to the implementation it names. */
export function refFromAltId(id: string): CodeImplementationRef | null {
    const m = /^alt:([^:]+):(.*)$/.exec(id);
    return m ? {file: m[1]!, ...(m[2] ? {function: m[2]} : {})} : null;
}

/**
 * A derivation as an Alternatives group, to set its two ends side by side in that view: the source as the code in
 * hand, the target as the one other member. The derivation's description stands in for the group's prompt.
 */
export function derivationAltGroup(lesson: DerivationLesson | null | undefined, d: CodeDerivation): AltGroup | null {
    const files = lesson?.codeFiles ?? [];
    const from = resolveImplementation(files, d.from), to = resolveImplementation(files, d.to);
    if (!from || !to) return null;
    const source = (impl: Implementation, label: string): AltSource => ({id: altSourceId(impl.ref), name: impl.name, label, code: impl.code});
    return {title: d.title, prompt: [d.description, d.expert?.prompt].filter(Boolean).join('\n'),
        here: source(from, 'before'), others: [source(to, 'after')]};
}

// ----- What the tutor is told -----

export interface DerivationEdge { id: string; title: string; intent: string; from: string; to: string; leaps: number }
export interface DerivationStepContext { id: string; title: string; description?: string; leap?: CodeDerivation['steps'][number]['leap'] }
export interface ActiveDerivationContext extends DerivationEdge {
    description?: string;
    expertPrompt?: string;
    concepts: {id: string; label: string}[];
    steps: DerivationStepContext[];
    /** The step the learner has selected in the derivation view, if any. */
    currentStep: string | null;
    fromCode: string;
    toCode: string;
    language: string;
}
export interface DerivationContext {
    /** The code in hand, by name: what "this" means in "let's optimize this". */
    atCode: string | null;
    /** Derivations leaving the code in hand. */
    available: DerivationEdge[];
    /** Every authored derivation in the lesson (bounded): the graph, for "how do we get from this to that?". */
    graph: DerivationEdge[];
    graphOmitted: number;
    /** The derivation open in the view, with its steps and both ends' code. */
    active: ActiveDerivationContext | null;
}

export const CONTEXT_MAX_EDGES = 30;
const CODE_MAX_LINES = 60;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const clipCode = (code: string) => code.split('\n').slice(0, CODE_MAX_LINES).join('\n');

function endName(files: readonly CodeFile[], ref: CodeImplementationRef): string {
    const impl = resolveImplementation(files, ref);
    return impl ? (ref.function ? `${impl.name} (${impl.file.path})` : impl.file.path) : implementationKey(ref);
}

function edge(files: readonly CodeFile[], d: CodeDerivation): DerivationEdge {
    return {id: d.id, title: clip(d.title, 120), intent: d.intent, from: endName(files, d.from), to: endName(files, d.to), leaps: leapCount(d)};
}

/** The bounded snapshot the chat sends as `runtime.codeDerivations`; null when the lesson has no derivations. */
export function derivationContext(lesson: DerivationLesson | null | undefined, at: CodeAt | null, active: ActiveDerivation | null): DerivationContext | null {
    const all = resolvedDerivations(lesson);
    if (!all.length) return null;
    const files = lesson?.codeFiles ?? [];
    const hand = at && files.find(f => f.id === at.file);
    const handFn = hand ? topLevelFunctions(hand.source).find(f => f.from <= at!.to && f.to >= at!.from) : undefined;
    const d = active ? all.find(x => x.id === active.id) ?? null : null;
    let activeCtx: ActiveDerivationContext | null = null;
    if (d) {
        const from = resolveImplementation(files, d.from)!, to = resolveImplementation(files, d.to)!; // resolvedDerivations checked both
        const concepts = (d.concepts ?? []).map(id => ({id, label: lesson?.knowledgeGraph?.concepts?.find(c => c.id === id)?.label ?? id}));
        activeCtx = {...edge(files, d), concepts, currentStep: active!.step && d.steps.some(s => s.id === active!.step) ? active!.step : null,
            steps: d.steps.map(s => ({id: s.id, title: s.title, ...(s.description ? {description: s.description} : {}), ...(s.leap ? {leap: s.leap} : {})})),
            fromCode: clipCode(from.code), toCode: clipCode(to.code), language: from.file.language ?? '',
            ...(d.description ? {description: d.description} : {}), ...(d.expert?.prompt ? {expertPrompt: d.expert.prompt} : {})};
    }
    return {
        atCode: hand ? (handFn ? `${handFn.name} (${hand.path})` : hand.path) : null,
        available: outgoingDerivations(lesson, at).map(x => edge(files, x)),
        graph: all.slice(0, CONTEXT_MAX_EDGES).map(x => edge(files, x)),
        graphOmitted: Math.max(0, all.length - CONTEXT_MAX_EDGES),
        active: activeCtx,
    };
}

// ----- The derivation open now -----

/** The derivation the learner opened and the step they are on: what the tutor guides through. */
export interface ActiveDerivation { id: string; step: string | null }
let active: ActiveDerivation | null = null;

export const activeDerivation = (): ActiveDerivation | null => active;

export function setActiveDerivation(next: ActiveDerivation | null): void {
    if (JSON.stringify(next) === JSON.stringify(active)) return;
    active = next;
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('algebench:derivation'));
}

/**
 * The derivation as the code assistant is briefed for Code it (code_assist's `derivation`): what it does, the
 * author's guidance, and each step in order, a leap with its insight, reasoning and check. Bounded to the field's size.
 */
export function derivationBrief(d: CodeDerivation, fromName: string, toName: string): string {
    const lines = [`Derivation: ${d.title} [${d.intent}], from ${fromName} to ${toName}.`];
    if (d.description) lines.push(`What it does: ${d.description}`);
    if (d.expert?.prompt) lines.push(`Author's guidance: ${d.expert.prompt}`);
    lines.push('Steps, in order:');
    d.steps.forEach((s, k) => {
        lines.push(`${k + 1}. ${s.leap ? 'LEAP: ' : ''}${s.title}${s.description ? ` — ${s.description}` : ''}`);
        if (s.leap) {
            lines.push(`   Insight: ${s.leap.insight}`);
            if (s.leap.reasoning) lines.push(`   Why it holds: ${s.leap.reasoning}`);
            if (s.leap.verification) lines.push(`   The learner should come away able to: ${s.leap.verification}`);
        }
        if (s.code) lines.push(`   The code after this step:\n${s.code.split('\n').map(l => '      ' + l).join('\n')}`);
    });
    return lines.join('\n').slice(0, 8000);
}

/** Code compared as a person reads it: no comment-only or blank lines, no trailing spaces, no trailing comments. */
function codeShape(code: string): string {
    return code.split('\n').map(l => l.replace(/\s+#.*$/, '').replace(/\s+$/, '')).filter(l => l.trim() && !/^\s*#/.test(l)).join('\n');
}

/** A line as it counts when two versions of code are compared: no comment, no indentation, spacing evened out. */
const lineShape = (line: string): string => line.replace(/\s+#.*$/, '').trim().replace(/\s+/g, ' ').replace(/\s*([(),:[\]=+\-*/<>])\s*/g, '$1');

/** How alike two pieces of code are, as sets of lines (order and layout aside): 1 when each holds every line of the other. */
function alike(a: string, b: string): number {
    const lines = (code: string) => codeShape(code).split('\n').map(lineShape).filter(Boolean);
    const x = lines(a), y = lines(b);
    if (!x.length || !y.length) return 0;
    const inY = new Set(y), inX = new Set(x);
    return Math.min(x.filter(l => inY.has(l)).length / x.length, y.filter(l => inX.has(l)).length / y.length);
}

/**
 * Let me code: how many of the derivation's steps the learner's code has reached, by the authored states (each step's
 * `code`, and the target's at the last step). The furthest step whose state the editor holds counts, with every step
 * before it; 0 until one is reached. A learner's code is theirs: comments, blank lines, spacing and the order of
 * lines don't count against a match, and the state it is nearest to is the one it has reached.
 */
export function derivationProgress(d: CodeDerivation, targetCode: string, typed: string): number {
    let done = 0, best = 0;
    d.steps.forEach((s, k) => {
        const state = s.code ?? (k === d.steps.length - 1 ? targetCode : null);
        if (state === null) return;
        const score = alike(state, typed);
        // All its lines, or (the layout apart) the nearest state and near enough: later states win a tie.
        if (score >= MATCH && score >= best) { best = score;done = k + 1; }
    });
    return done;
}
/** How alike the code and a state must be for the state to count as reached. */
const MATCH = 0.9;

/** What the chat is asked when the learner starts a guided derivation: the tutor's obligations are in its prompt. */
export function guidePrompt(d: CodeDerivation): string {
    const leaps = leapCount(d);
    return `Guide me through the derivation "${d.title}", from the code I have to the target, step by step.`
        + (leaps ? ` It has ${leaps} conceptual leap${leaps === 1 ? '' : 's'}; make sure I get each one.` : '');
}

/** What the chat is asked about one step of the open derivation. */
export function stepPrompt(d: CodeDerivation, stepId: string): string {
    const k = d.steps.findIndex(s => s.id === stepId), s = d.steps[k];
    if (!s) return guidePrompt(d);
    return `In the derivation "${d.title}", explain step ${k + 1}, "${s.title}"`
        + (s.leap ? ': it is a conceptual leap, so help me see the idea, not just the edit.' : ': what changes in the code, and why.');
}
