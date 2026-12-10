/**
 * Learning Mode: HOW the tutor teaches (Teach, Mentor, Quiz), held by the app, not read back from the chat history.
 * The tutor asks for a change with `set_learning_mode` (backend/agent_tools.py); the app applies it here, keeps it for
 * the tab (a reload restores it, and its pill), and sends it on every request as `runtime.learningMode`.
 *
 * The scope (WHAT material) is separate from the mode, and is kept as it was when the mode started, so a detour in the
 * conversation, or another view of the graph, does not lose it. It reuses the Knowledge Graph context's own shapes
 * (labels, relation sentences, the route) rather than a representation of its own. Pure apart from storage: tested in Node.
 */
import type { KnowledgeGraphContext } from '/graph-explorer/agent-context.js';

export type LearningMode = 'teach' | 'mentor' | 'quiz' | 'none';
export type ActiveLearningMode = Exclude<LearningMode, 'none'>;
export type LearningSource = 'lesson' | 'scene' | 'graph_view' | 'graph_concept' | 'graph_route' | 'graph_global';

export const LEARNING_MODES: readonly ActiveLearningMode[] = ['teach', 'mentor', 'quiz'];
export const LEARNING_SOURCES: readonly LearningSource[] = ['lesson', 'scene', 'graph_view', 'graph_concept', 'graph_route', 'graph_global'];

/** Each mode's pill: one status-bar pill for whichever is on. */
export const LEARNING_MODE_INFO: Record<ActiveLearningMode, { id: ActiveLearningMode; icon: string; name: string }> = {
    teach: { id: 'teach', icon: '🎓', name: 'Teach Mode' },
    mentor: { id: 'mentor', icon: '🤝', name: 'Mentor Mode' },
    quiz: { id: 'quiz', icon: '❓', name: 'Quiz Mode' },
};

export interface LearningScope {
    source: LearningSource;
    /** The subject as the tutor named it. */
    topic?: string;
    /** Where the learner was in the lesson when the mode started. */
    lesson?: { title: string; scene?: number; sceneTitle?: string };
    /** The graph material, captured from the Knowledge Graph context when the mode started on a graph source. */
    graph?: {
        route?: { stops: string[]; concepts: string[]; hops: string[] };
        concept?: string;
        concepts?: string[];
        /** Where the lesson shows the scope's concepts (navigate_to places, by label), as the graph context gave them. */
        shownAt?: Record<string, string[]>;
        /** Where other lessons show the scope's concepts this lesson doesn't (open_lesson takes them). */
        shownElsewhere?: Record<string, string[]>;
    };
    /**
     * Teach Mode's tour: the stops (concept labels) the tutor planned when it started, in order, and `at`, the next one
     * to deliver. The app keeps it and moves it on after each stop delivered, so the tutor neither repeats nor drifts.
     */
    tour?: { stops: string[]; at: number };
    /**
     * Concepts the tutor itself brought into the graph view (show_concept) while the mode is on: the graph moving to
     * them is the tutor's doing, not the learner moving it out of the scope.
     */
    shown?: string[];
}

export interface LearningSession { mode: ActiveLearningMode; scope: LearningScope }

export const isLearningMode = (v: unknown): v is ActiveLearningMode => typeof v === 'string' && (LEARNING_MODES as readonly string[]).includes(v);

/** The tool's `mode` argument as a mode: a model may vary its case or spacing; anything else is none. */
export function learningModeOf(v: unknown): LearningMode {
    const m = String(v ?? '').trim().toLowerCase();
    return isLearningMode(m) ? m : 'none';
}

export function learningSourceOf(v: unknown): LearningSource {
    const s = String(v ?? '').trim().toLowerCase();
    return (LEARNING_SOURCES as readonly string[]).includes(s) ? s as LearningSource : 'lesson';
}

const SCOPE_MAX = 40;

/**
 * The scope for a mode starting now: the source and topic the tutor gave, where the learner is in the lesson, and,
 * for a graph source, the part of the graph view it names (the view moves on; the scope stays).
 */
/** Most stops a tour keeps. */
export const TOUR_MAX = 12;

/** The tool's `plan` argument as a tour (its first stop next), or undefined without stops. */
export function tourOf(plan: unknown): LearningScope['tour'] {
    if (!Array.isArray(plan)) return undefined;
    const seen = new Set<string>();
    const stops = plan.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 120))
        .filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, TOUR_MAX);
    return stops.length ? { stops, at: 0 } : undefined;
}

/** Most concepts kept as shown by the tutor. */
export const SHOWN_MAX = 40;

/** The tutor showed `concept` (and `related`) in the graph: kept, so the graph sitting on it is no move of the learner's. */
export function noteShown(scope: LearningScope | null, concept: string, related: string[] = []): boolean {
    if (!scope) return false;
    const have = new Set((scope.shown ?? []).map((x) => x.toLowerCase()));
    const add = [concept, ...related].map((x) => x.trim().slice(0, 120)).filter((x) => x && !have.has(x.toLowerCase()) && have.add(x.toLowerCase()));
    if (!add.length) return false;
    scope.shown = [...(scope.shown ?? []), ...add].slice(-SHOWN_MAX);
    return true;
}

/**
 * A stop has been delivered: the tour moves on, after the stop the reply actually showed (`shown`: its show_concept
 * calls, in order): the last pending stop it showed, where it ended (an opening reply shows the tour's subject to
 * introduce it, then gives a stop). A pending stop shown out of order takes the next place, so the tour stays what was
 * said and nothing is skipped; a reply that only showed covered stops doesn't move it (the next stop is still to come); one
 * that showed none counts as the next stop. It stays at its end once all are covered.
 */
/** Every stop of the tour is covered (false without a tour). */
export function tourDone(scope: LearningScope | null): boolean {
    const t = scope?.tour;
    return !!t && t.stops.length > 0 && t.at >= t.stops.length;
}

export function advanceTour(scope: LearningScope | null, shown: string[] = [], onlyIfShown = false): boolean {
    const t = scope?.tour;
    if (!t || t.at >= t.stops.length) return false;
    const key = (x: string) => x.trim().toLowerCase();
    const idx = shown.map((c) => t.stops.findIndex((s) => key(s) === key(c))).filter((i) => i >= 0);
    // A reply to the learner's own message delivers a stop only when it showed a pending one (they asked to go on).
    if (onlyIfShown && !idx.some((i) => i >= t.at)) return false;
    if (idx.length) {
        const j = [...idx].reverse().find((i) => i >= t.at);
        if (j === undefined) return false;
        const [stop] = t.stops.splice(j, 1);
        t.stops.splice(t.at, 0, stop!);
    }
    t.at += 1;
    return true;
}

export function captureScope(source: LearningSource, topic: string | undefined, kg: KnowledgeGraphContext | null,
    lesson: { title: string; scene?: number; sceneTitle?: string } | null, plan?: unknown): LearningScope {
    const scope: LearningScope = { source };
    const tour = tourOf(plan);
    if (tour) scope.tour = tour;
    const t = topic?.trim();
    if (t) scope.topic = t.slice(0, 200);
    if (lesson?.title) scope.lesson = { ...lesson };
    if (!source.startsWith('graph') || !kg) return scope;
    if (source === 'graph_route' && kg.route?.found) {
        scope.graph = { route: { stops: kg.route.stops.slice(0, SCOPE_MAX), concepts: kg.route.concepts.slice(0, SCOPE_MAX), hops: kg.route.hops.slice(0, SCOPE_MAX) } };
    } else if (source === 'graph_concept') {
        const sel = kg.selected && 'label' in kg.selected ? kg.selected.label : null;
        const concept = sel ?? kg.focus?.label ?? null;
        if (concept) scope.graph = { concept };
    } else if (source === 'graph_view') {
        scope.graph = { concepts: kg.visibleConcepts.slice(0, SCOPE_MAX).map((c) => c.label) };
    }
    // The scope's concepts keep where the lesson shows them: the tutor goes there to teach each one.
    const g = scope.graph;
    const mine = g ? [...(g.route?.concepts ?? []), ...(g.concept ? [g.concept] : []), ...(g.concepts ?? [])] : [];
    const shownAt = Object.fromEntries(mine.filter((c) => kg.shownAt?.[c]).map((c) => [c, [...kg.shownAt![c]!]]));
    if (g && Object.keys(shownAt).length) g.shownAt = shownAt;
    const elsewhere = Object.fromEntries(mine.filter((c) => kg.shownElsewhere?.[c]).map((c) => [c, [...kg.shownElsewhere![c]!]]));
    if (g && Object.keys(elsewhere).length) g.shownElsewhere = elsewhere;
    return scope;
}

/** What `runtime.learningMode` carries: the mode on (or none) and its scope. */
export function learningModeContext(session: LearningSession | null): { mode: LearningMode; scope: LearningScope | null } {
    return session ? { mode: session.mode, scope: session.scope } : { mode: 'none', scope: null };
}

// ---- kept for this tab (sessionStorage): a reload keeps the mode, its pill and its scope ----

export const LEARNING_MODE_KEY = 'algebench.learningMode';
/** Where Quiz Mode alone was kept before Learning Mode: read once, so a tab open across the upgrade keeps its quiz. */
const LEGACY_QUIZ_KEY = 'algebench.quizMode';

interface KeyStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export function saveSession(store: KeyStore, session: LearningSession | null): void {
    try {
        if (session) store.setItem(LEARNING_MODE_KEY, JSON.stringify(session));
        else store.removeItem(LEARNING_MODE_KEY);
        store.removeItem(LEGACY_QUIZ_KEY);
    } catch { /* storage unavailable: the mode lasts until the reload */ }
}

export function loadSession(store: KeyStore): LearningSession | null {
    try {
        const raw = store.getItem(LEARNING_MODE_KEY);
        if (raw) {
            const v = JSON.parse(raw) as { mode?: unknown; scope?: { source?: unknown } };
            if (isLearningMode(v.mode)) return { mode: v.mode, scope: { ...(v.scope ?? {}), source: learningSourceOf(v.scope?.source) } as LearningScope };
        }
        if (store.getItem(LEGACY_QUIZ_KEY) === '1') return { mode: 'quiz', scope: { source: 'lesson' } };
    } catch { /* storage unavailable, or not ours */ }
    return null;
}

