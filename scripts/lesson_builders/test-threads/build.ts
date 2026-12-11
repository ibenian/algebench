// Builds scenes/draft/test-threads.json: one scene per thread scenario (scenarios.ts), each a recorded run of its
// threads that the Code panel's Execution tab shows as one tree per thread and a timeline. Prints the lesson JSON;
// build.py (beside this file) formats and writes it.
import { scenarios, type Scenario } from './scenarios.js';
import { ragColumns } from '../threads.js';
import { THREAD_ILLUSTRATIONS } from './illustrations.js';
import { codeDerivations } from './derivations.js';
import { glossary, knowledgeGraph } from './knowledge.js';

/** A plane title's height in the lesson: the app's default (.95) is larger than the objects' own text. */
const TITLE_SIZE = 0.4;

type Json = Record<string, unknown>;
const shown = (v: unknown) => Array.isArray(v) ? `[${v.map(x => typeof x === 'string' ? `'${x}'` : String(x)).join(', ')}]` : typeof v === 'string' ? v : String(v);

/** The rows as the lesson stores them: every frame has a message, and `running` names the threads running (or —). */
export function lessonRows(sc: Scenario): Json[] {
    const rows = sc.rag ? ragColumns(sc.rows, sc.rag) : sc.rows;
    // Every column in every row (null where a thread's local is not in scope): the Code panel learns a table's names
    // from its first row, so a condition on a local of a thread that steps later still reads.
    const names = [...new Set(rows.flatMap(r => Object.keys(r)))];
    return rows.map(r => ({ ...Object.fromEntries(names.map(k => [k, null])), ...r })).map(r => {
        const running = Object.entries(r.threads as Record<string, { state: string }>).filter(([, t]) => t.state === 'running').map(([id]) => id);
        // Every frame names its thread ('' when none steps), so bindings may compare with it.
        const out: Json = { ...r, thread: r.thread ?? '', running: running.length ? running.join(', ') : '—', message: String(r.message || (r.thread ? `${r.thread} runs line ${r.line}.` : 'No thread runs.')) };
        // Lists and text are shown as the code writes them.
        for (const k of Object.keys(sc.shows)) out[`${k}_text`] = shown(r[k]);
        return out;
    });
}

/** A run's labels, objects and RAG, reading its trace from `table`. */
function runElements(sc: Scenario, rows: Json[], table: string): Json[] {
    const tr = (col: string) => `dataTable('${table}', frame, '${col}')`;
    // On a board the thread nodes say each thread's state, so the loose state labels would only repeat them.
    const board = !!sc.rag?.board;
    return [
        ...(board ? [] : [{ id: 'running', type: 'expression_label', position: [-4.5, 3.2, 0], textExpr: `concat('running: ', ${tr('running')})` }]),
        // A shared variable's label is named after it, so a lock that protects the variable guards the label (its
        // Threading column, shown from the start here).
        ...Object.entries(sc.shows).map(([col, caption], i) => ({ id: col, type: 'expression_label', position: [-3, 2.4 - i * 0.8, 0], threading: true,
            textExpr: `concat('${caption} = ', ${tr(`${col}_text`)})` })),
        // Each thread's state, read straight from the snapshot column: thread data stays reachable through dataTable.
        ...(board ? [] : Object.keys(rows[0]!.threads as Json)).map((id, i) => ({ id: `state-${id}`, type: 'expression_label', position: [3.5, 3.2 - i * 0.8, 0],
            textExpr: `concat('${id}: ', ${tr('threads')}.${id}.state)` })),
    ];
}

/** The runs as scenes: a run is a scene of its own, unless runs share a `scene`, which makes them one scene's steps. */
export function sceneGroups(all: Scenario[]): Scenario[][] {
    const groups: Scenario[][] = [];
    for (const sc of all) {
        const last = groups[groups.length - 1];
        if (sc.scene && last?.[0]!.scene?.id === sc.scene.id) last.push(sc);else groups.push([sc]);
    }
    return groups;
}
/** Where a run is shown: its scene and step. */
const placeOf = (sc: Scenario) => ({ scene: sc.scene?.id ?? sc.id, step: sc.scene?.step ?? 'run' });
const headOf = (g: Scenario[]) => g[0]!.scene ?? g[0]!;

function scene(group: Scenario[], k: number, groups: Scenario[][]): Json {
    const head = headOf(group), shared = group.length > 1;
    const next = groups[k + 1] ? headOf(groups[k + 1]!) : undefined;
    // One run: its trace is the scene's 'trace' and its objects the scene's. Several: each step its own trace and
    // objects, clearing the step before's (a step's elements and slider stay until removed).
    const runs = group.map(sc => ({ sc, rows: lessonRows(sc), table: shared ? `trace_${sc.scene!.step.replace(/-/g, '_')}` : 'trace' }));
    const stepsMd = shared ? '\n\n' + runs.map(({ sc }, i) => `${i + 1}. **${sc.title}.** ${sc.description}`).join('\n') : '';
    return {
        id: head.id, title: `${k + 1}. ${head.title}`, description: head.description,
        markdown: `# ${k + 1}. ${head.title}\n\n${head.description}${stepsMd}\n\n**Concepts:** ${head.concepts.join(', ')}\n\n` +
            'Open the **Execution** tab of the Code panel: each thread has its own tree, coloured as its lane in the timeline below them. ' +
            'Play or drag the slider; click a lane to jump to that frame.' + (next ? `\n\n**Next:** ${k + 2}. ${next.title}.` : ''),
        prompt: head.prompt,
        range: [[-6, 6], [-4, 4], [-1, 1]], camera: { position: [0, 0, 9], target: [0, 0, 0] },
        elements: shared ? [] : runElements(group[0]!, runs[0]!.rows, 'trace'),
        data: Object.fromEntries(runs.map(r => [r.table, r.rows])),
        stepPlayback: { slider: 'frame', intervalMs: 1100 },
        steps: runs.map(({ sc, rows, table }, i) => runStep(sc, rows, table, shared, i > 0 ? [{ id: '*' }, { type: 'slider' }] : undefined)),
    };
}

/**
 * A run as a step reading its trace from `table`: its slider, code ref, objects and RAG (`labels`: the running and
 * state labels too, which a scene of one run has as its own elements instead).
 */
function runStep(sc: Scenario, rows: Json[], table: string, labels: boolean, remove?: Json[]): Json {
    const tr = (col: string) => `dataTable('${table}', frame, '${col}')`;
    // Objects that size themselves from the run (lengthExpr) come with the step, which brings its frame slider.
    // A run's objects read its trace as 'trace'; elsewhere that is the step's own table.
    const objects = (sc.objects ?? []).map(o => table === 'trace' ? o : JSON.parse(JSON.stringify(o).replaceAll("dataTable('trace',", `dataTable('${table}',`)) as Json);
    const add = [...(labels ? runElements(sc, rows, table) : []), ...objects, ...(sc.rag ? [rag(table, !!sc.rag.board)] : [])]
        .map(o => o.axisLabels === 'plane' && o.label && o.labelSize === undefined ? { ...o, labelSize: TITLE_SIZE } : o)
        // A dict's title goes on top, as an array's does: open, its card then grows up, not over the cells.
        .map(o => o.type === 'dict' && o.axisLabels === 'plane' && o.label && o.labelSide === undefined ? { ...o, labelSide: 'top' } : o);
    return {
        id: placeOf(sc).step, title: sc.title, description: sc.description, descriptionExpr: tr('message'), prompt: sc.prompt,
        ...(remove ? { remove } : {}),
        sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: rows.length - 1, step: 1, default: 0, reset: true }],
        codeRef: { file: sc.file.id, lineExpr: tr('line') },
        ...(add.length ? { add } : {}),
    };
}

/** The code file a run shows, as a lesson's codeFiles entry. */
function codeFile(sc: Scenario, location: Json): Json {
    return { id: sc.file.id, path: sc.file.path, language: 'python', source: sc.file.source, ...(THREAD_ILLUSTRATIONS[sc.file.id] ?? {}),
        ...(sc.file.alternatives ? { alternatives: sc.file.alternatives } : {}), locations: [{ line: 1, ...location, label: sc.title }] };
}

/**
 * One run for another lesson to show as a step (interview-questions-2026's thread-safe LRU): its code file, its
 * trace (as `table`) and the step, with every label, placed at `scene` / `step` there.
 */
export function exportRun(id: string, table: string, scene: string, step: string): Json {
    const sc = scenarios().find(x => x.id === id);
    if (!sc) throw new Error(`no thread scenario "${id}"`);
    return exportScenario(sc, table, scene, step);
}
/** The same for a run that lesson defines itself (interview-questions-2026/rate_limiter_threads.ts). */
export function exportScenario(sc: Scenario, table: string, scene: string, step: string): Json {
    const rows = lessonRows(sc);
    return { codeFile: codeFile(sc, { scene, step }), table, rows, step: { ...runStep(sc, rows, table, true), id: step } };
}

/** The Resource Allocation Graph: an ordinary graph over the rag_* columns (threads.ts ragColumns), coloured by threadColor. */
function rag(table = 'trace', board = false): Json {
    const tr = (col: string) => `dataTable('${table}', frame, '${col}')`;
    const at = (c: string, i = 'idx') => `arrayAt(${tr(c)}, ${i})`;
    // A node's edges: its row of an edge table (padded with -1, which draws nothing).
    const row = (c: string) => `${tr(c)}[idx + 1, :]`;
    return {
        id: 'rag', type: 'graph', label: 'resource allocation', lengthExpr: `arrayCount(${tr('rag_ids')})`, valueExpr: at('rag_text'), idExpr: at('rag_ids'),
        positionExpr: [at('rag_x'), at('rag_y'), '0'], nodeShape: 'rect', nodeWidth: 2.5, nodeHeight: 0.7, nodeCornerRadius: 0.2,
        valueLabel: 'inside', showIndices: false, axisLabels: 'plane',
        // Threads in their colours; a lock in its owner's colour (neutral while free); what is guarded, quiet.
        // Strings compare with equalText: math.js's == reads both sides as numbers.
        colorExpr: `equalText(${at('rag_kind')}, 'resource') ? '#2b3a4d' : threadColor(${at('rag_of')})`,
        // The thread stepping now stands out.
        highlightExpr: `equalText(${at('rag_ids')}, ${tr('thread')})`,
        connectTo: [
            { indexExpr: row('rag_holds'), arrow: true, pinned: true, colorExpr: `threadColor(${at('rag_ids')})`, labelExpr: "'acquired'" },
            { indexExpr: row('rag_wait'), arrow: true, pinned: true, dashed: true, colorExpr: `threadColor(${at('rag_ids')})`,
                labelExpr: `equalText(${at('rag_kind', 'to')}, 'thread') ? 'waits to finish' : 'waits for'` },
            { indexExpr: row('rag_protects'), arrow: true, pinned: true, color: '#6f7d8f', labelExpr: "'protects'" },
            // On a board, from a lock to the data object itself (rag_guards names it), not to a stand-in node.
            ...(board ? [{ objectExpr: at('rag_guards'), arrow: true, pinned: true, color: '#6f7d8f', labelExpr: "'protects'" }] : []),
        ],
    };
}

export function lesson(): Json {
    const all = scenarios();
    return {
        title: 'Test: threads in the Execution visualizer',
        // Each file's Illustration and Algorithm Recipe (illustrations.ts), shown on the Code panel's Illustration tab.
        // Where each file is shown (its run's step): a derivation's Code goes there for its target.
        codeFiles: all.map(sc => codeFile(sc, placeOf(sc))),
        // From each problem's code to its fix (derivations.ts): Type along's 🛠 Fix, walked step by step.
        codeDerivations: codeDerivations(),
        scenes: sceneGroups(all).map((g, k, groups) => scene(g, k, groups)),
        // The concepts the runs teach, where, and how they relate (knowledge.ts).
        knowledgeGraph: knowledgeGraph(sceneGroups(all)),
        // Each concept's definition, and the other terms the lesson uses, hoverable wherever the text names them.
        glossary: glossary(),
    };
}

// `build.ts --run <id> <table> <scene> <step>`: one run for another lesson (exportRun); else the whole lesson.
if (import.meta.url === `file://${process.argv[1]}`) {
    const [flag, id, table, scene, step] = process.argv.slice(2);
    process.stdout.write(JSON.stringify(flag === '--run' ? exportRun(id!, table!, scene!, step!) : lesson()));
}
