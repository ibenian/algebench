// ============================================================
// agent-context.ts — what the AI tutor is told about the Knowledge Graph:
// a compact, bounded snapshot of the view the learner last looked at (focus,
// selection, visible concepts and relations, scope, recent foci). Pure — no
// DOM — so it is unit-tested in Node. knowledge-app.ts keeps the latest
// snapshot and src/chat.ts sends it as `runtime.knowledgeGraph`, where
// backend/agent_tools.py renders it into the system prompt.
//
// The snapshot outlives the explorer: closing the graph marks it `open:false`
// but keeps it, so the tutor still knows what the learner was exploring.
// ============================================================

import type { GraphViewModel } from '/graph-explorer/view-model.js';
import { relationInfo, type ConceptData, type KnowledgeGraph, type RelationData } from '/graph-explorer/knowledge-model.js';

export interface KGContextConcept {
    id: string;
    label: string;
    category?: string;
    /** Short definition (only for the focus / selection, to keep the prompt small). */
    definition?: string;
    role?: 'focus' | 'selected';
    expanded?: boolean;
    lessons?: string[];
}

export interface KnowledgeGraphContext {
    /** True while the explorer is on screen; false = last view before it closed. */
    open: boolean;
    /** False when no graph has been opened yet: the lesson's graph as it follows the lesson (focus = the concept taught here). */
    opened?: boolean;
    /** Which explorer: "global" (status bar) or "lesson:<id>" (Doc tab). */
    context: string;
    presentation: string;
    scope: string;
    focus: KGContextConcept | null;
    selected: KGContextConcept | { kind: 'relation'; sentence: string; description?: string } | null;
    /** Visible concepts (focus first, then expanded, then the rest), bounded. */
    visibleConcepts: KGContextConcept[];
    /** Visible relations as "A uses B" sentences, bounded. */
    visibleRelations: string[];
    conceptsOmitted: number;
    relationsOmitted: number;
    /**
     * Where the open lesson shows the concepts in this context (visible, focus, selection, route), by label: places as
     * navigate_to takes them ("scene 3, step 2"; step 0 = the scene's base view). Concepts it doesn't show are left out.
     */
    shownAt?: Record<string, string[]>;
    /**
     * Where other lessons show the concepts here that the open lesson doesn't, by label: `"Title" (lesson id), scene 3,
     * step 2`, as open_lesson takes it. Concepts no lesson shows are left out.
     */
    shownElsewhere?: Record<string, string[]>;
    /**
     * The route the learner picked (⇧/⌘-click on concepts), absent with none: its stops in order, and when they connect
     * (`found`) the concepts it runs through and the relation of each hop as a sentence, with the step on now (`at`).
     */
    route?: { stops: string[]; found: boolean; concepts: string[]; hops: string[]; at: string | null };
    /** Earlier foci, most recent first (labels). */
    recentFoci: string[];
    /** Concepts in the whole store vs. lessons covered (for "what exists beyond the view"). */
    totalConcepts: number;
    /** ISO time of the snapshot. */
    at: string;
}

export const CONTEXT_MAX_CONCEPTS = 40;
export const CONTEXT_MAX_RELATIONS = 60;
const DEF_MAX = 300;

const clip = (s: string | undefined, n: number): string | undefined =>
    s === undefined ? undefined : (s.length > n ? s.slice(0, n - 1) + '…' : s);

function concept(kg: KnowledgeGraph, id: string, extra: Partial<KGContextConcept> = {}): KGContextConcept | null {
    const n = kg.getNode(id);
    if (!n) return null;
    const c: KGContextConcept = { id, label: n.data.label, ...extra };
    if (n.data.category) c.category = n.data.category;
    if (n.data.lessons.length) c.lessons = n.data.lessons.map((l) => l.lessonTitle);
    return c;
}

/**
 * A concept named by the tutor (by its label, as the context gives it, or by its id), or null. Case and spacing are
 * forgiven; an exact label wins over a looser match.
 */
export function conceptByLabel(kg: KnowledgeGraph, name: string): string | null {
    const want = name.trim();
    if (!want) return null;
    if (kg.hasNode(want)) return want;
    const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
    let loose: string | null = null;
    for (const n of kg.allNodes()) {
        if (n.data.label === want) return n.id;
        if (!loose && norm(n.data.label) === norm(want)) loose = n.id;
    }
    return loose;
}

/** One relation as a sentence, read source → target. */
export function relationSentence(kg: KnowledgeGraph, id: string): string | null {
    const e = kg.getEdge(id);
    if (!e) return null;
    const name = (n: string) => kg.getNode(n)?.data.label ?? n;
    return `${name(e.source)} ${relationInfo(e.type).verb} ${name(e.target)}`;
}

/** A route the explorer shows (explorer.routeState()): the stops picked, the concepts and relations along it, the step on now. */
export interface KGRoute { stops: string[]; nodes: string[]; edges?: string[]; found?: boolean; at?: number }

export const CONTEXT_MAX_ROUTE = 30;
/** Places listed per concept (a concept may be shown in many steps: the first few say where to go). */
export const CONTEXT_MAX_PLACES = 3;

/** A concept's places in lesson `lessonId`, as navigate_to takes them (1-based scene; step 0 = the base view). */
export function conceptPlaces(kg: KnowledgeGraph, id: string, lessonId: string | null): string[] {
    if (!lessonId) return [];
    const ref = kg.getNode(id)?.data.lessons.find((l) => l.lessonId === lessonId);
    return (ref?.places ?? []).slice(0, CONTEXT_MAX_PLACES).map((p) => `scene ${p.scene + 1}, step ${p.step + 1}`);
}

/** Other lessons listed for a concept the open lesson doesn't show (the first place in each says where to open it). */
export const CONTEXT_MAX_LESSONS = 2;

/** Where other lessons show a concept, as open_lesson takes it: `"Title" (lesson id), scene 3, step 2`. */
export function conceptElsewhere(kg: KnowledgeGraph, id: string, lessonId: string | null): string[] {
    return (kg.getNode(id)?.data.lessons ?? [])
        .filter((l) => l.lessonId !== lessonId && !l.lessonId.startsWith('local:') && l.places.length)
        .slice(0, CONTEXT_MAX_LESSONS)
        .map((l) => `"${l.lessonTitle}" (lesson ${l.lessonId}), scene ${l.places[0]!.scene + 1}, step ${l.places[0]!.step + 1}`);
}

export function snapshotKnowledgeView(vm: GraphViewModel<ConceptData, RelationData>, open: boolean,
                                      now: Date = new Date(), route: KGRoute | null = null,
                                      lessonId: string | null = null): KnowledgeGraphContext {
    const kg = vm.engine;
    const def = (id: string) => clip(kg.getNode(id)?.data.definition, DEF_MAX);
    const focus = vm.focus ? concept(kg, vm.focus, { role: 'focus', definition: def(vm.focus) }) : null;

    let selected: KnowledgeGraphContext['selected'] = null;
    const sel = vm.selection;
    if (sel?.kind === 'node' && sel.id !== vm.focus) {
        selected = concept(kg, sel.id, { role: 'selected', definition: def(sel.id) });
    } else if (sel?.kind === 'edge') {
        const sentence = relationSentence(kg, sel.id);
        if (sentence) {
            const d = kg.getEdge(sel.id)?.data.description;
            selected = { kind: 'relation', sentence, ...(d ? { description: clip(d, DEF_MAX) } : {}) };
        }
    }

    // Focus first, then expanded neighbourhoods, then the rest by label.
    const rank = (id: string) => (id === vm.focus ? 0 : vm.isExpanded(id) ? 1 : 2);
    const label = (id: string) => kg.getNode(id)?.data.label ?? id;
    const ids = [...vm.visibleNodes].sort((a, b) => rank(a) - rank(b) || label(a).localeCompare(label(b)));
    const visibleConcepts: KGContextConcept[] = [];
    for (const id of ids.slice(0, CONTEXT_MAX_CONCEPTS)) {
        const extra: Partial<KGContextConcept> = {};
        if (id === vm.focus) extra.role = 'focus';
        else if (sel?.kind === 'node' && sel.id === id) extra.role = 'selected';
        if (vm.isExpanded(id)) extra.expanded = true;
        const c = concept(kg, id, extra);
        if (c) { delete c.lessons; visibleConcepts.push(c); }
    }
    const rels = [...vm.visibleEdges].map((id) => relationSentence(kg, id)).filter((s): s is string => !!s).sort();

    // Where the open lesson shows each concept named here, so the tutor can go to it before talking about it.
    const shownAt: Record<string, string[]> = {};
    const named = [...ids.slice(0, CONTEXT_MAX_CONCEPTS), ...(vm.focus ? [vm.focus] : []), ...(sel?.kind === 'node' ? [sel.id] : []),
        ...(route?.nodes.slice(0, CONTEXT_MAX_ROUTE) ?? [])];
    const shownElsewhere: Record<string, string[]> = {};
    for (const id of named) {
        const at = conceptPlaces(kg, id, lessonId);
        if (at.length) { shownAt[label(id)] = at; continue; }
        const elsewhere = conceptElsewhere(kg, id, lessonId);
        if (elsewhere.length) shownElsewhere[label(id)] = elsewhere;
    }

    const found = !!route && (route.found ?? route.nodes.length > 1);
    const routeCtx = route && route.stops.length ? {
        stops: route.stops.slice(0, CONTEXT_MAX_ROUTE).map(label),
        found,
        concepts: found ? route.nodes.slice(0, CONTEXT_MAX_ROUTE).map(label) : [],
        hops: found ? (route.edges ?? []).slice(0, CONTEXT_MAX_ROUTE).map((e) => relationSentence(kg, e)).filter((x): x is string => !!x) : [],
        at: route.at != null && route.nodes[route.at] != null ? label(route.nodes[route.at]!) : null,
    } : null;

    return {
        open,
        context: vm.contextId,
        presentation: vm.presentation,
        scope: vm.scopeId,
        focus,
        selected,
        visibleConcepts,
        visibleRelations: rels.slice(0, CONTEXT_MAX_RELATIONS),
        conceptsOmitted: Math.max(0, ids.length - CONTEXT_MAX_CONCEPTS),
        relationsOmitted: Math.max(0, rels.length - CONTEXT_MAX_RELATIONS),
        ...(routeCtx ? { route: routeCtx } : {}),
        ...(Object.keys(shownAt).length ? { shownAt } : {}),
        ...(Object.keys(shownElsewhere).length ? { shownElsewhere } : {}),
        recentFoci: vm.recentFoci(5).map(label),
        totalConcepts: kg.nodeCount,
        at: now.toISOString(),
    };
}
