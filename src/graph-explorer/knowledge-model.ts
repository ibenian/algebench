// ============================================================
// knowledge-model.ts — the KNOWLEDGE GRAPH's own data model on top of the
// generic GraphEngine: concept nodes, typed relations, lesson references, and
// the validation + merge of a lesson's optional `knowledgeGraph` block.
// Import-free apart from the engine, so the Node suite loads it directly.
//
// Rules this file enforces (see docs/knowledge-graph-explorer.md):
//  - identity is the explicit concept `id` only. Two lessons that use the same
//    id describe the same concept and are merged; similar labels, glossary
//    aliases or shared glossary keys never merge anything.
//  - relations come only from authored data. Nothing is inferred.
//  - a malformed entry costs that entry (reported as an issue), never the lesson.
// ============================================================

import { GraphEngine, isValidId } from '/graph-explorer/graph-engine.js';

/** Where a concept is taught: one lesson, optionally specific scenes/steps. */
export interface LessonRef {
    lessonId: string;
    lessonTitle: string;
    draft: boolean;
    /** Scene / step positions (0-based, step -1 = the scene's base view). */
    places: { scene: number; step: number; label?: string; /** What this place is mainly about: comes first among the concepts there. */ main?: boolean }[];
}

/** A link from this node into ANOTHER graph type (future: expression graphs). */
export interface CrossGraphRef {
    graphType: string;
    nodeId: string;
    label?: string;
}

export interface ConceptData {
    label: string;
    category?: string;
    /** Markdown definition: the concept's own, else its linked glossary entry. */
    definition?: string;
    /** Other names (a function that solves it, a problem's number): shown in its details, and search finds it by them. */
    aliases?: string[];
    /** Explicit glossary key this concept is defined by (never inferred). */
    glossaryKey?: string;
    lessons: LessonRef[];
    links?: CrossGraphRef[];
    /** Set on nodes added at runtime (not from lesson files) — shown as such. */
    origin?: 'lesson' | 'runtime';
}

export interface RelationData {
    description?: string;
    /** Lesson ids that assert this relation. */
    lessons: string[];
    origin?: 'lesson' | 'runtime';
}

export type KnowledgeGraph = GraphEngine<ConceptData, RelationData>;

export function createKnowledgeGraph(): KnowledgeGraph {
    return new GraphEngine<ConceptData, RelationData>();
}

/**
 * The relation vocabulary. A relation reads "source <verb> target". Each type
 * names its inverse reading so the details panel can phrase incoming edges.
 * Unknown types are accepted (the vocabulary is open) and drawn neutrally.
 */
export interface RelationTypeInfo { verb: string; inverse: string; kind: 'structural' | 'dependency' | 'analysis' | 'association' }
export const RELATION_TYPES: Record<string, RelationTypeInfo> = {
    'prerequisite-of': { verb: 'is a prerequisite of', inverse: 'requires', kind: 'dependency' },
    'specializes':     { verb: 'specializes', inverse: 'is generalized by', kind: 'structural' },
    'part-of':         { verb: 'is part of', inverse: 'has part', kind: 'structural' },
    'uses':            { verb: 'uses', inverse: 'is used by', kind: 'dependency' },
    'maintains':       { verb: 'maintains', inverse: 'is maintained by', kind: 'structural' },
    'solves':          { verb: 'solves', inverse: 'is solved by', kind: 'dependency' },
    'analyzed-by':     { verb: 'is analyzed by', inverse: 'analyzes', kind: 'analysis' },
    'measured-by':     { verb: 'is measured by', inverse: 'measures', kind: 'analysis' },
    'related-to':      { verb: 'is related to', inverse: 'is related to', kind: 'association' },
};

export function relationInfo(type: string): RelationTypeInfo {
    return RELATION_TYPES[type] ?? { verb: type.replace(/-/g, ' '), inverse: `(${type.replace(/-/g, ' ')}) from`, kind: 'association' };
}

const RELATION_TYPE_RE = /^[a-z][a-z0-9-]{0,47}$/;

/** The stable id of a relation, derived from its endpoints and type. */
export function relationId(source: string, type: string, target: string): string {
    return `${source}|${type}|${target}`;
}

// ---------- lesson-block parsing ----------

/** The authored shape (schemas/lesson.schema.json `knowledgeGraph`). */
export interface RawKnowledgeGraph {
    mainConcept?: unknown;
    /** Deprecated alias of mainConcept. */
    focus?: unknown;
    concepts?: unknown;
    relations?: unknown;
}

export interface ParsedConcept { id: string; data: ConceptData }
export interface ParsedRelation { id: string; source: string; target: string; type: string; data: RelationData }
export interface ParsedLessonGraph {
    /** What the lesson is mainly about: its default focus (`mainConcept`, or the
     *  deprecated `focus`). Absent when the block names none. */
    mainConcept?: string;
    concepts: ParsedConcept[];
    relations: ParsedRelation[];
    issues: string[];
}

export interface LessonInfo {
    lessonId: string;
    lessonTitle: string;
    draft?: boolean;
    /** The lesson's glossary, for concepts that name a `glossary` key. */
    glossary?: Record<string, { term?: string; markdown?: string } | undefined>;
}

const str = (v: unknown, max = 4000): string | undefined =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function parsePlaces(raw: unknown, issues: string[], where: string): LessonRef['places'] {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) { issues.push(`${where}: "refs" must be an array`); return []; }
    const out: LessonRef['places'] = [];
    for (const r of raw) {
        if (!isObj(r) || !Number.isInteger(r.scene) || (r.scene as number) < 0) {
            issues.push(`${where}: ref needs a non-negative integer "scene"`); continue;
        }
        const step = r.step === undefined ? -1 : r.step;
        if (!Number.isInteger(step) || (step as number) < -1) { issues.push(`${where}: bad ref "step"`); continue; }
        const label = str(r.label, 200);
        out.push({ scene: r.scene as number, step: step as number, ...(label ? { label } : {}), ...(r.main === true ? { main: true } : {}) });
    }
    return out;
}

function parseConcepts(raw: unknown, lesson: LessonInfo, issues: string[], seen: Set<string>): ParsedConcept[] {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) { issues.push('"concepts" must be an array'); return []; }
    const out: ParsedConcept[] = [];
    for (const c of raw) {
        if (!isObj(c)) { issues.push('concept entry is not an object'); continue; }
        const id = c.id;
        if (!isValidId(id)) { issues.push(`concept with invalid id ${JSON.stringify(id)}`); continue; }
        if (seen.has(id)) { issues.push(`duplicate concept id "${id}" in one lesson (first kept)`); continue; }
        const label = str(c.label, 200);
        if (!label) { issues.push(`concept "${id}": missing label`); continue; }
        seen.add(id);
        const glossaryKey = str(c.glossary, 200);
        let definition = str(c.definition);
        if (!definition && glossaryKey) {
            const entry = lesson.glossary?.[glossaryKey];
            if (entry && typeof entry.markdown === 'string') definition = entry.markdown;
            else issues.push(`concept "${id}": glossary key "${glossaryKey}" not found`);
        }
        const category = str(c.category, 80);
        const data: ConceptData = {
            label,
            lessons: [{ lessonId: lesson.lessonId, lessonTitle: lesson.lessonTitle, draft: !!lesson.draft,
                        places: parsePlaces(c.refs, issues, `concept "${id}"`) }],
            origin: 'lesson',
        };
        if (category) data.category = category;
        if (definition) data.definition = definition;
        if (glossaryKey) data.glossaryKey = glossaryKey;
        const aliases = Array.isArray(c.aliases) ? c.aliases.map((a) => str(a, 80)).filter((a): a is string => !!a).slice(0, 24) : [];
        if (aliases.length) data.aliases = aliases;
        out.push({ id, data });
    }
    return out;
}

function parseRelations(raw: unknown, lesson: LessonInfo, known: (id: string) => boolean, issues: string[]): ParsedRelation[] {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) { issues.push('"relations" must be an array'); return []; }
    const out: ParsedRelation[] = [];
    const seen = new Set<string>();
    for (const r of raw) {
        if (!isObj(r)) { issues.push('relation entry is not an object'); continue; }
        const { source, target, type } = r;
        if (!isValidId(source) || !isValidId(target)) { issues.push('relation needs string "source" and "target" ids'); continue; }
        if (typeof type !== 'string' || !RELATION_TYPE_RE.test(type)) {
            issues.push(`relation ${source} → ${target}: "type" must be a lowercase-kebab relation type`); continue;
        }
        if (source === target) { issues.push(`relation ${source} → ${target}: a concept cannot relate to itself`); continue; }
        if (!known(source) || !known(target)) {
            issues.push(`relation ${source} -${type}-> ${target}: unknown concept id (relations never create concepts)`); continue;
        }
        const id = relationId(source, type, target);
        if (seen.has(id)) { issues.push(`duplicate relation ${id}`); continue; }
        seen.add(id);
        const description = str(r.description, 1000);
        out.push({ id, source, target, type,
                   data: { lessons: [lesson.lessonId], origin: 'lesson', ...(description ? { description } : {}) } });
    }
    return out;
}

/**
 * Validate a lesson's `knowledgeGraph` block. Never throws; anything malformed
 * is dropped and described in `issues`. `known` lets relations point at
 * concepts defined by OTHER lessons already in the store.
 */
export function parseLessonKnowledgeGraph(raw: unknown, lesson: LessonInfo,
                                          known: (id: string) => boolean = () => false): ParsedLessonGraph {
    const issues: string[] = [];
    if (raw === undefined || raw === null) return { concepts: [], relations: [], issues };
    if (!isObj(raw)) return { concepts: [], relations: [], issues: ['"knowledgeGraph" must be an object'] };
    const seen = new Set<string>();
    const concepts = parseConcepts(raw.concepts, lesson, issues, seen);
    const has = (id: string) => seen.has(id) || known(id);
    const relations = parseRelations(raw.relations, lesson, has, issues);
    const result: ParsedLessonGraph = { concepts, relations, issues };
    // `mainConcept`; `focus` is its deprecated alias, still accepted.
    if (raw.mainConcept !== undefined && raw.focus !== undefined && raw.mainConcept !== raw.focus) {
        issues.push(`"mainConcept" and the deprecated "focus" disagree; using mainConcept`);
    }
    const main = raw.mainConcept !== undefined ? raw.mainConcept : raw.focus;
    const field = raw.mainConcept !== undefined ? 'mainConcept' : 'focus';
    if (main !== undefined) {
        if (isValidId(main) && has(main)) result.mainConcept = main;
        else issues.push(`${field} "${String(main)}" is not a known concept`);
    }
    return result;
}

// ---------- lesson position → concept ----------

/**
 * The concept a lesson teaches at a scene/step, from the concepts' authored
 * `refs` (no extra schema): an exact step reference first, else the nearest
 * earlier step in the same scene, else the scene's own reference (step -1).
 * Ties go to the place's `main` concept, then `preferred` (the lesson's mainConcept), then authored order.
 * Returns null when nothing in the lesson points at that scene.
 */
export function conceptAtPlace(concepts: ParsedConcept[], lessonId: string, scene: number, step: number,
                               preferred?: string): string | null {
    let best: { id: string; rank: number; order: number } | null = null;
    concepts.forEach((c, order) => {
        const ref = c.data.lessons.find((l) => l.lessonId === lessonId);
        if (!ref) return;
        for (const p of ref.places) {
            if (p.scene !== scene) continue;
            // rank: lower is better. exact = 0; earlier step = 1 + distance; scene-level = 1000.
            let rank: number;
            if (p.step === step) rank = 0;
            else if (p.step >= 0 && p.step < step) rank = 1 + (step - p.step);
            else if (p.step === -1) rank = 1000;
            else continue;                       // a later step: not taught yet
            if (p.main) rank -= 0.75;            // what this very place is about
            else if (c.id === preferred) rank -= 0.5;  // tie-break toward the lesson's main concept
            if (!best || rank < best.rank || (rank === best.rank && order < best.order)) best = { id: c.id, rank, order };
        }
    });
    return best ? (best as { id: string }).id : null;
}

/** Most concepts one piece of work at a place counts for. */
const TAUGHT_MAX = 4;

/**
 * The concepts work done at a place is evidence of: those the lesson maps to this very step, and the problem the scene
 * is about (its main one, where the lesson says which, and none if the step itself is mainly about another problem). A
 * scene's other concepts (its whole background) don't count, unless it names nothing closer: then its first.
 */
export function conceptsTaughtAt(concepts: Iterable<{ id: string; data: ConceptData }>, lessonId: string, scene: number, step: number): string[] {
    const exact: string[] = [], problem: string[] = [], whole: string[] = [];
    let main = '', ownProblem = false, sceneMain = '';
    for (const c of concepts) {
        const places = (c.data.lessons.find((l) => l.lessonId === lessonId)?.places ?? []).filter((p) => p.scene === scene);
        const here = step >= 0 ? places.find((p) => p.step === step) : undefined, base = places.find((p) => p.step === -1);
        if (here?.main) { main = c.id; ownProblem = c.data.category === 'problem'; }
        if (base?.main && c.data.category === 'problem') sceneMain = c.id;
        if (here) { if (!here.main) exact.push(c.id); }
        else if (places.some((p) => p.step === -1)) (c.data.category === 'problem' ? problem : whole).push(c.id);
    }
    const about = ownProblem ? [] : sceneMain ? problem.filter((id) => id === sceneMain) : problem;
    const near = [...(main ? [main] : []), ...about, ...exact];
    return near.length ? near.slice(0, TAUGHT_MAX) : whole.slice(0, 1);
}

/**
 * The concept a lesson explicitly links to a glossary key (`"glossary": "<key>"`
 * on the concept) — never by label or alias, and only among concepts that
 * lesson references: another lesson may use the same key for something else.
 */
export function conceptForGlossaryKey(kg: KnowledgeGraph, lessonId: string, key: string): string | null {
    if (!lessonId || !key) return null;
    for (const n of kg.allNodes()) {
        if (n.data.glossaryKey === key && n.data.lessons.some((l) => l.lessonId === lessonId)) return n.id;
    }
    return null;
}

// ---------- runtime updates ----------

/** The authored shape a runtime update uses — the same as a lesson block's
 *  concepts/relations, so one validator guards both doors. */
export interface RuntimeUpdate { concepts?: unknown; relations?: unknown }

/**
 * Validate and merge a runtime update (a tutor/Expert proposal, a personal
 * graph, a dev check) into the store in ONE batch, so every view gets one
 * incremental patch. Same validation as lesson content: malformed entries are
 * dropped with an issue, relations may only join concepts that exist (already
 * in the store or in this update), nothing is inferred. Runtime records carry
 * no lesson reference and are tagged `origin: "runtime"`.
 *
 * An existing concept id is merged, not replaced (lesson-authored label and
 * definition win; a runtime update can fill what is missing).
 */
export function applyRuntimeUpdate(kg: KnowledgeGraph, update: RuntimeUpdate): MergeResult & { parseIssues: string[] } {
    const p = parseLessonKnowledgeGraph(update, { lessonId: 'runtime', lessonTitle: 'Runtime update' },
                                        (id) => kg.hasNode(id));
    for (const c of p.concepts) { c.data.lessons = []; c.data.origin = 'runtime'; }
    for (const r of p.relations) { r.data.lessons = []; r.data.origin = 'runtime'; }
    const res = mergeIntoGraph(kg, p);
    return { ...res, parseIssues: p.issues };
}

// ---------- merging into the store ----------

function mergeLessonRefs(a: LessonRef[], b: LessonRef[]): LessonRef[] {
    const out = a.slice();
    for (const ref of b) {
        const i = out.findIndex((r) => r.lessonId === ref.lessonId);
        if (i < 0) { out.push(ref); continue; }
        const cur = out[i]!;
        const places = cur.places.slice();
        for (const p of ref.places) {
            if (!places.some((q) => q.scene === p.scene && q.step === p.step)) places.push(p);
        }
        out[i] = { ...cur, places };
    }
    return out;
}

/** Combine two records of the SAME concept id. The first definition and label win. */
export function mergeConcept(existing: ConceptData, incoming: ConceptData): ConceptData {
    const lessons = mergeLessonRefs(existing.lessons, incoming.lessons);
    const changed = lessons.length !== existing.lessons.length
        || lessons.some((l, i) => l.places.length !== existing.lessons[i]!.places.length)
        || (!existing.definition && !!incoming.definition)
        || (!existing.category && !!incoming.category)
        || (incoming.aliases ?? []).some((a) => !existing.aliases?.includes(a));
    if (!changed) return existing;
    return {
        ...existing,
        lessons,
        definition: existing.definition ?? incoming.definition,
        category: existing.category ?? incoming.category,
        ...(existing.aliases || incoming.aliases ? { aliases: [...new Set([...(existing.aliases ?? []), ...(incoming.aliases ?? [])])] } : {}),
        glossaryKey: existing.glossaryKey ?? incoming.glossaryKey,
    };
}

export function mergeRelation(existing: RelationData, incoming: RelationData): RelationData {
    const add = incoming.lessons.filter((l) => !existing.lessons.includes(l));
    if (!add.length && (existing.description || !incoming.description)) return existing;
    return { ...existing, lessons: [...existing.lessons, ...add], description: existing.description ?? incoming.description };
}

export interface MergeResult { conceptsAdded: number; conceptsMerged: number; relationsAdded: number; issues: string[] }

/**
 * Merge parsed concepts/relations into the store in ONE engine batch (one
 * patch to subscribers). A concept already present (same id) is merged; a
 * label disagreement between lessons is reported, not silently overwritten.
 */
export function mergeIntoGraph(kg: KnowledgeGraph, parsed: { concepts: ParsedConcept[]; relations: ParsedRelation[] }): MergeResult {
    const res: MergeResult = { conceptsAdded: 0, conceptsMerged: 0, relationsAdded: 0, issues: [] };
    kg.batch(() => {
        for (const c of parsed.concepts) {
            const cur = kg.getNode(c.id);
            if (cur && cur.data.label !== c.data.label) {
                res.issues.push(`concept "${c.id}" is labelled "${cur.data.label}" elsewhere; keeping that label`);
            }
            const r = kg.upsertNode(c.id, c.data, mergeConcept);
            if (r === 'added') res.conceptsAdded++; else res.conceptsMerged++;
        }
        for (const r of parsed.relations) {
            if (!kg.hasNode(r.source) || !kg.hasNode(r.target)) {
                res.issues.push(`relation ${r.id}: endpoint missing`); continue;
            }
            if (kg.upsertEdge(r, mergeRelation) === 'added') res.relationsAdded++;
        }
    });
    return res;
}

/**
 * Text a search matches against, the best matches on the first line: its names (label, id, category and other names, a
 * function's also with spaces for its underscores); then the titles of the scenes and steps mainly about it; then of
 * the others it is taught at.
 */
export function conceptSearchText(id: string, c: ConceptData): string {
    const names = (c.aliases ?? []).map((a) => `${a} ${a.replace(/_/g, ' ')}`).join(' ');
    const titles = (main: boolean) => c.lessons.flatMap((l) => l.places).filter((p) => !!p.main === main && p.label).map((p) => p.label).join(' · ');
    return [`${c.label} ${id} ${c.category ?? ''} ${names}`, titles(true), titles(false)].join('\n').toLowerCase();
}
