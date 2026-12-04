// The shared kit of the Progressive Algorithm Optimization scenes: layout helpers, code sections and docs, the tutor
// prompts made from a plan, and scene(), which turns a plan and its parts (one step each) into a scene and its code files.
// Each problem's scene lives in its own module (jump-scene.ts, rain-scene.ts, …) and build.ts puts them together.
import type { Frame } from './algorithms.js';
import type { Leap, Plan } from './plan.js';


export type Json = Record<string, unknown>;

// ── Layout helpers (as in common-algorithm-patterns) ──
export const GOLD = '#f1c65b', TEAL = '#77bfae', PINK = '#e67db0', VIOLET = '#b69bea';
/** One colour per layer (the number of jumps an index costs). */
export const LAYERS = [GOLD, TEAL, '#9dbde3', PINK, VIOLET, '#e0a071'];
export const RANGE = [[-7, 10], [-5, 5], [-2, 2]];
export const grid = { id: 'grid', type: 'grid', plane: 'xy', range: [[-7, 10], [-5, 5]], divisions: [17, 10], opacity: 0.09 };
export const column = (table: string) => (col: string) => `dataTable('${table}', frame, '${col}')`;
export type Col = (col: string) => string;
export const marker = (indexName: string, indexExpr: string, color = GOLD, visibleExpr?: string) =>
    ({ type: 'step_marker', indexName, indexExpr, ...(visibleExpr ? { visibleExpr } : {}), color });
export const array = (id: string, label: string, origin: number[], from: string, rest: Json): Json =>
    ({ id, type: 'array', itemType: 'number', origin, cellSize: 1.35, fontSize: 16, indexFontSize: 10, label, labelSide: 'left', axisLabels: 'plane',
        lengthExpr: `arrayCount(${from})`, valueExpr: `arrayAt(${from}, idx)`, ...rest });
/** Expression labels at the same position merge into one draggable box. */
export const label = (id: string, textExpr: string, position: number[], extra: Json = {}): Json => ({ id, type: 'expression_label', position, textExpr, ...extra });
export const LEFT = [-4, -3.4, 0], RIGHT = [3.5, -3.4, 0];
/** The colour of the layer an index is drawn in: reads the frame's `shade` (−1: none). */
export const shadeColor = (c: Col) => LAYERS.reduceRight((rest, color, k) => `arrayAt(${c('shade')}, idx) == ${k} ? '${color}' : (${rest})`, `''`);
export function lineOf(source: string, text: string): number {
    const i = source.split('\n').findIndex(l => l.includes(text));
    if (i < 0) throw new Error(`no line holds ${JSON.stringify(text)}`);
    return i + 1;
}
/** One section of a code file's teaching structure: the lines from the one holding start to the one holding end. */
export const section = (source: string, id: string, title: string, start: string, end: string | null, hint: string): Json =>
    ({ id, title, from: start === '' ? 1 : lineOf(source, start), to: lineOf(source, end ?? start), hint });
export const doc = (name: string, text: string): Json => ({ name, text });
export function docExpr(source: string, lineText: string, snippet: string, text: string): Json {
    const line = lineOf(source, lineText), col = source.split('\n')[line - 1]!.indexOf(snippet);
    if (col < 0) throw new Error(`line ${line} has no ${JSON.stringify(snippet)}`);
    return { line, col, endCol: col + snippet.length, text };
}
export const CLEAR = [{ id: '*' }, { type: 'slider' }];

/** How the tutor handles a leap's step: lead to the idea with one hint at a time; the step's own frames state it. */
export const leapPrompt = (leap: Leap, n: number) => `This step is conceptual leap ${n}: ${leap.title}. Its first frames pose the question ("${leap.question}") and then state the key points; the rest runs the improved code. If the learner is still on the opening frames and has not seen the key points, help them find the idea themselves: ask one focused question at a time, and when they are stuck or ask for a hint give the next hint level and no more, in this order: (1) ${leap.hints[0]} (2) ${leap.hints[1]} (3) ${leap.hints[2]} (4) ${leap.hints[3]} (5, only when asked for the answer or after the other four) ${leap.hints[4]} Once they have the idea, check they can justify it: ${leap.validation} Then connect it to the code: what the previous version kept that this one drops, and what that does to the cost (${leap.complexity})`;

/** What a scene's doc says about its leaps: the count first, then the ordered list. */
export function leapDoc(plan: Plan): string {
    const rows = plan.leaps.map((leap, k) => `${k + 1}. **${leap.title}.** ${leap.insight} *Cost:* ${leap.complexity}`);
    return `**Conceptual leaps: ${plan.leaps.length}.** From the base solution (${plan.baseline.time} time, ${plan.baseline.space} space) to the final version (${plan.target.time} time, ${plan.target.space} space), one leap per step:\n\n${rows.join('\n')}`;
}

/** The code's names the run does not record but the conditions read: `n = len(nums)`, from the recorded list (`nums`, `height`). */
export const codeNames = (p: Part, c: Col): Json => {
    const of = /^\s*n = len\((\w+)\)$/m.exec(p.source)?.[1];
    return of && of in (p.trace[0] ?? {}) && !('n' in (p.trace[0] ?? {})) ? { codeNames: { n: `arrayCount(${c(of)})` } } : {};
};
export interface Part { id: string; title: string; description: string; source: string; file: string; trace: Frame[]; elements: (c: Col) => Json[]; sections: Json[]; annotations: Json[]; prompt: string; alternatives?: Json[]; structure?: Json }
/** A scene from its plan and its parts (one step each, each with its own table and code file). */
export function scene(plan: Plan, o: { title: string; description: string; markdown: string; prompt: string; parts: Part[]; recipes: Record<string, Json> }): { scene: Json; files: Json[] } {
    const table = (id: string) => id.replace(/-/g, '_');
    const steps = o.parts.map((p, k) => {
        const c = column(table(p.id));
        return { id: p.id, title: p.title, description: p.description, descriptionExpr: c('message'), prompt: p.prompt,
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: p.trace.length - 1, step: 1, default: 0 }],
            codeRef: { file: `${plan.id}-${p.id}`, lineExpr: c('line'), ...codeNames(p, c) }, ...(k ? { remove: CLEAR } : {}), add: p.elements(c) };
    });
    return {
        scene: { id: plan.id, title: o.title, description: o.description, range: RANGE, camera: { position: [0, 0, 16], target: [0, 0, 0] },
            data: Object.fromEntries(o.parts.map(p => [table(p.id), p.trace])), markdown: o.markdown, prompt: o.prompt, elements: [grid], steps,
            stepPlayback: { slider: 'frame', intervalMs: 1200 }, codeRef: steps[0]!.codeRef },
        files: o.parts.map(p => ({ id: `${plan.id}-${p.id}`, path: `${plan.id.replace(/-/g, '_')}/${p.file}`, language: 'python', source: p.source, sections: p.sections, annotations: p.annotations, ...(p.alternatives ? { alternatives: p.alternatives } : {}), ...(p.structure ? { structure: p.structure } : {}), ...(o.recipes[p.file] ? { recipe: o.recipes[p.file] } : {}),
            locations: p.trace.map((f, snapshot) => ({ line: f.line, scene: plan.id, step: p.id, snapshot, label: `${p.title} · ${f.message}` })) })),
    };
}
