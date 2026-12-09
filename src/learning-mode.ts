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
    };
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
export function captureScope(source: LearningSource, topic: string | undefined, kg: KnowledgeGraphContext | null,
    lesson: { title: string; scene?: number; sceneTitle?: string } | null): LearningScope {
    const scope: LearningScope = { source };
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
