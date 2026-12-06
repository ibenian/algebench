/**
 * The threads of the run playing now: the thread trace of the current step's trace table (the table its codeRef
 * reads `line` from) and the frame shown. The one place every view (Code panel, playback bar, Vars boxes, 3D
 * objects, the `threadColor` expression) gets thread identity from, so a thread has one colour everywhere.
 */

import { state } from './state.js';
import { isThreadTrace, threadTrace, type ThreadTrace } from './thread-trace.js';

type Row = Record<string, unknown>;
interface SceneLike {
    codeRef?: { lineExpr?: string; callsExpr?: string };
    steps?: { codeRef?: { lineExpr?: string; callsExpr?: string } }[];
    data?: Record<string, Row[]>;
    stepPlayback?: { slider: string };
}

export interface ActiveThreads { trace: ThreadTrace; frame: number; table: string; rows: Row[]; slider?: string }

let cached: { rows: Row[]; callsColumn?: string; trace: ThreadTrace } | null = null;

/** The current step's trace table: its name, rows and calls column, if its codeRef plays one. */
export function activeTraceTable(): { table: string; rows: Row[]; callsColumn?: string } | null {
    const scene = state.lessonSpec?.scenes?.[state.currentSceneIndex] as SceneLike | undefined;
    const ref = scene?.steps?.[state.currentStepIndex]?.codeRef ?? scene?.codeRef;
    const table = /^dataTable\('([^']+)', frame, 'line'\)$/.exec(ref?.lineExpr ?? '')?.[1];
    if (!table) return null;
    const rows = (state.sceneData as Record<string, unknown>)?.[table] ?? scene?.data?.[table];
    if (!Array.isArray(rows)) return null;
    const callsColumn = /^dataTable\('[^']+', frame, '([^']+)'\)$/.exec(ref?.callsExpr ?? '')?.[1];
    return { table, rows: rows as Row[], callsColumn };
}

/** The thread trace of a table (read once per table). */
export function threadTraceOf(rows: Row[], callsColumn?: string): ThreadTrace {
    if (cached?.rows !== rows || cached.callsColumn !== callsColumn) cached = { rows, callsColumn, trace: threadTrace(rows, 'line', callsColumn) };
    return cached.trace;
}

/** The threads playing now, or null when the step's run has fewer than two threads (or none). */
export function activeThreads(): ActiveThreads | null {
    const t = activeTraceTable();
    if (!t || !isThreadTrace(t.rows)) return null;
    const scene = state.lessonSpec?.scenes?.[state.currentSceneIndex] as SceneLike | undefined;
    const slider = scene?.stepPlayback?.slider;
    const value = Number((slider ? state.sceneSliders?.[slider]?.value : undefined) ?? (state.sceneSliders?.frame?.value ?? 0));
    const frame = Math.max(0, Math.min(t.rows.length - 1, Number.isFinite(value) ? Math.round(value) : 0));
    return { trace: threadTraceOf(t.rows, t.callsColumn), frame, table: t.table, rows: t.rows, slider };
}

/** A thread's colour, as every view draws it; neutral gray for no thread (a free lock). `strength` below 1 mixes it
 *  toward the scene's dark ground: a read drawn at 0.5 is the same thread's colour, quieter than its write. */
export const NEUTRAL = '#8a94a3';
const GROUND = [0x1f, 0x26, 0x2f];
export function threadColor(id: unknown, strength: unknown = 1): string {
    if (id == null || id === '') return NEUTRAL;
    const trace = activeThreads()?.trace;
    const color = trace?.ids.includes(String(id)) ? trace.color(String(id)) : NEUTRAL;
    const k = Math.max(0, Math.min(1, Number(strength)));
    if (!Number.isFinite(k) || k >= 1 || !/^#[0-9a-f]{6}$/i.test(color)) return color;
    const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    return '#' + rgb.map((c, i) => Math.round(GROUND[i]! + (c - GROUND[i]!) * k).toString(16).padStart(2, '0')).join('');
}

/** Every thread trace among the current scene's data tables (a scene may play several runs, one per step). */
export function sceneThreadTraces(): { table: string; trace: ThreadTrace }[] {
    const scene = state.lessonSpec?.scenes?.[state.currentSceneIndex] as SceneLike | undefined;
    const tables = { ...(scene?.data ?? {}), ...((state.sceneData as Record<string, unknown>) ?? {}) } as Record<string, unknown>;
    const out: { table: string; trace: ThreadTrace }[] = [];
    for (const [table, rows] of Object.entries(tables)) {
        if (!Array.isArray(rows) || !isThreadTrace(rows as Row[])) continue;
        out.push({ table, trace: tableTrace(rows as Row[]) });
    }
    return out;
}

const byRows = new WeakMap<Row[], ThreadTrace>();
/** A table's thread trace without a calls column (enough for sync objects), read once per table. */
function tableTrace(rows: Row[]): ThreadTrace {
    const active = activeTraceTable();
    if (active?.rows === rows) return threadTraceOf(rows, active.callsColumn);
    let t = byRows.get(rows);
    if (!t) { t = threadTrace(rows, 'line');byRows.set(rows, t); }
    return t;
}

/** Each object's threading toggle, by element id: the learner's choice survives a step's re-render; until they choose,
 *  the element's own `threading` (default off). */
const toggled = new Map<string, boolean>();
export function threadingOn(key: string, initial: boolean | undefined): boolean {
    return toggled.get(key) ?? !!initial;
}
export function setThreadingOn(key: string, on: boolean): void { toggled.set(key, on); }
