// Builds scenes/draft/test-threads.json: one scene per thread scenario (scenarios.ts), each a recorded run of its
// threads that the Code panel's Execution tab shows as one tree per thread and a timeline. Prints the lesson JSON;
// build.py (beside this file) formats and writes it.
import { scenarios, type Scenario } from './scenarios.js';

type Json = Record<string, unknown>;
const tr = (col: string) => `dataTable('trace', frame, '${col}')`;
const shown = (v: unknown) => Array.isArray(v) ? `[${v.map(x => typeof x === 'string' ? `'${x}'` : String(x)).join(', ')}]` : typeof v === 'string' ? v : String(v);

/** The rows as the lesson stores them: every frame has a message, and `running` names the threads running (or —). */
export function lessonRows(sc: Scenario): Json[] {
    return sc.rows.map(r => {
        const running = Object.entries(r.threads as Record<string, { state: string }>).filter(([, t]) => t.state === 'running').map(([id]) => id);
        const out: Json = { ...r, running: running.length ? running.join(', ') : '—', message: String(r.message || (r.thread ? `${r.thread} runs line ${r.line}.` : 'No thread runs.')) };
        // Lists and text are shown as the code writes them.
        for (const k of Object.keys(sc.shows)) out[`${k}_text`] = shown(r[k]);
        return out;
    });
}

function scene(sc: Scenario, k: number, all: Scenario[]): Json {
    const rows = lessonRows(sc);
    const labels = [
        { id: 'running', type: 'expression_label', position: [-4, 2, 0], textExpr: `concat('running: ', ${tr('running')})` },
        ...Object.entries(sc.shows).map(([col, caption], i) => ({ id: `show-${col}`, type: 'expression_label', position: [-4, 1 - i, 0],
            textExpr: `concat('${caption} = ', ${tr(`${col}_text`)})` })),
        // Each thread's state, read straight from the snapshot column: thread data stays reachable through dataTable.
        ...Object.keys(rows[0]!.threads as Json).map((id, i) => ({ id: `state-${id}`, type: 'expression_label', position: [3, 2 - i, 0],
            textExpr: `concat('${id}: ', ${tr('threads')}.${id}.state)` })),
    ];
    return {
        id: sc.id, title: `${k + 1}. ${sc.title}`, description: sc.description,
        markdown: `# ${k + 1}. ${sc.title}\n\n${sc.description}\n\n**Concepts:** ${sc.concepts.join(', ')}\n\n` +
            'Open the **Execution** tab of the Code panel: each thread has its own tree, coloured as its lane in the timeline below them. ' +
            'Play or drag the slider; click a lane to jump to that frame.' + (k + 1 < all.length ? `\n\n**Next:** ${k + 2}. ${all[k + 1]!.title}.` : ''),
        prompt: sc.prompt,
        range: [[-6, 6], [-4, 4], [-1, 1]], camera: { position: [0, 0, 12], target: [0, 0, 0] },
        elements: labels,
        data: { trace: rows },
        stepPlayback: { slider: 'frame', intervalMs: 1100 },
        steps: [{
            id: 'run', title: sc.title, description: sc.description, descriptionExpr: tr('message'), prompt: sc.prompt,
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: rows.length - 1, step: 1, default: 0, reset: true }],
            codeRef: { file: sc.file.id, lineExpr: tr('line') },
        }],
    };
}

export function lesson(): Json {
    const all = scenarios();
    return {
        title: 'Test: threads in the Execution visualizer',
        codeFiles: all.map(sc => ({ id: sc.file.id, path: sc.file.path, language: 'python', source: sc.file.source })),
        scenes: all.map((sc, k) => scene(sc, k, all)),
    };
}

if (import.meta.url === `file://${process.argv[1]}`) process.stdout.write(JSON.stringify(lesson()));
