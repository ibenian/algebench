// Builds scenes/draft/test-threads.json: one scene per thread scenario (scenarios.ts), each a recorded run of its
// threads that the Code panel's Execution tab shows as one tree per thread and a timeline. Prints the lesson JSON;
// build.py (beside this file) formats and writes it.
import { scenarios, type Scenario } from './scenarios.js';
import { ragColumns } from '../threads.js';
import { THREAD_ILLUSTRATIONS } from './illustrations.js';
import { codeDerivations } from './derivations.js';

type Json = Record<string, unknown>;
const tr = (col: string) => `dataTable('trace', frame, '${col}')`;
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

function scene(sc: Scenario, k: number, all: Scenario[]): Json {
    const rows = lessonRows(sc);
    const labels = [
        { id: 'running', type: 'expression_label', position: [-4.5, 3.2, 0], textExpr: `concat('running: ', ${tr('running')})` },
        // A shared variable's label is named after it, so a lock that protects the variable guards the label (its
        // Threading column, shown from the start here).
        ...Object.entries(sc.shows).map(([col, caption], i) => ({ id: col, type: 'expression_label', position: [-3, 2.4 - i * 0.8, 0], threading: true,
            textExpr: `concat('${caption} = ', ${tr(`${col}_text`)})` })),
        // Each thread's state, read straight from the snapshot column: thread data stays reachable through dataTable.
        ...Object.keys(rows[0]!.threads as Json).map((id, i) => ({ id: `state-${id}`, type: 'expression_label', position: [3.5, 3.2 - i * 0.8, 0],
            textExpr: `concat('${id}: ', ${tr('threads')}.${id}.state)` })),
    ];
    return {
        id: sc.id, title: `${k + 1}. ${sc.title}`, description: sc.description,
        markdown: `# ${k + 1}. ${sc.title}\n\n${sc.description}\n\n**Concepts:** ${sc.concepts.join(', ')}\n\n` +
            'Open the **Execution** tab of the Code panel: each thread has its own tree, coloured as its lane in the timeline below them. ' +
            'Play or drag the slider; click a lane to jump to that frame.' + (k + 1 < all.length ? `\n\n**Next:** ${k + 2}. ${all[k + 1]!.title}.` : ''),
        prompt: sc.prompt,
        range: [[-6, 6], [-4, 4], [-1, 1]], camera: { position: [0, 0, 9], target: [0, 0, 0] },
        elements: labels,
        data: { trace: rows },
        stepPlayback: { slider: 'frame', intervalMs: 1100 },
        steps: [{
            id: 'run', title: sc.title, description: sc.description, descriptionExpr: tr('message'), prompt: sc.prompt,
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: rows.length - 1, step: 1, default: 0, reset: true }],
            codeRef: { file: sc.file.id, lineExpr: tr('line') },
            // Objects that size themselves from the run (lengthExpr) come with the step, which brings its frame slider.
            ...(sc.objects?.length || sc.rag ? { add: [...(sc.objects ?? []), ...(sc.rag ? [rag()] : [])] } : {}),
        }],
    };
}

/** The Resource Allocation Graph: an ordinary graph over the rag_* columns (threads.ts ragColumns), coloured by threadColor. */
function rag(): Json {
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
        ],
    };
}

export function lesson(): Json {
    const all = scenarios();
    return {
        title: 'Test: threads in the Execution visualizer',
        // Each file's Illustration and Algorithm Recipe (illustrations.ts), shown on the Code panel's Illustration tab.
        codeFiles: all.map(sc => ({ id: sc.file.id, path: sc.file.path, language: 'python', source: sc.file.source, ...(THREAD_ILLUSTRATIONS[sc.file.id] ?? {}),
            ...(sc.file.alternatives ? { alternatives: sc.file.alternatives } : {}),
            // Where the file is shown (its scene's one step): a derivation's Code it goes there for its target.
            locations: [{ line: 1, scene: sc.id, step: 'run', label: sc.title }] })),
        // From each problem's code to its fix (derivations.ts): Type along's 🛠 Fix, walked step by step.
        codeDerivations: codeDerivations(),
        scenes: all.map((sc, k) => scene(sc, k, all)),
    };
}

if (import.meta.url === `file://${process.argv[1]}`) process.stdout.write(JSON.stringify(lesson()));
