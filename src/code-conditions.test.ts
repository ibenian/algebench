// Every if / elif / while line a recorded run stops on gets its ✅ / ❌ in the Code panel: the condition must
// translate (code-watch.ts) and evaluate to a truth value from the frame's recorded values, at every such frame,
// in every lesson. A name the run does not record (and the scene's inputs do not hold) makes the mark vanish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as mathjs from 'mathjs';
import { create, all } from 'mathjs';
import { arrayAt, arrayCount } from '/array-operations.js';
import { keyIndex } from '/objects/dict-keys.js';
import { watchExpr, conditionOf, truthOf, WATCH_SCOPE, PendingCall } from '/code-watch.js';

const g = globalThis as unknown as { math: typeof mathjs; window: typeof globalThis };
g.math = mathjs; g.window ??= globalThis;
const { _normalizeSingleQuotes } = await import('/expr.js') as { _normalizeSingleQuotes: (s: string) => string };

type Row = Record<string, unknown>;
type CodeRef = { file?: string; lineExpr?: string; codeNames?: Record<string, string> };
type Lesson = { codeFiles?: { id: string; source: string }[]; scenes?: { id: string; data?: Record<string, Row[]>; codeRef?: CodeRef; steps?: { id?: string; codeRef?: CodeRef }[] }[] };

const SCENES = new URL('../scenes/', import.meta.url);
function lessons(dir: URL): URL[] {
    return readdirSync(dir).flatMap(name => {
        const url = new URL(name, dir);
        if (statSync(url).isDirectory()) return lessons(new URL(`${name}/`, dir));
        return name.endsWith('.json') ? [url] : [];
    });
}

const raw = create(all!);
raw.import({ arrayAt, arrayCount, keyIndex }, { override: true });

test('every if / while line a run stops on evaluates to True or False', () => {
    const failures: string[] = [];
    for (const url of lessons(SCENES)) {
        let lesson: Lesson;
        try { lesson = JSON.parse(readFileSync(url, 'utf8')); } catch { continue; }
        for (const scene of lesson.scenes ?? []) {
            for (const step of scene.steps ?? []) {
                const ref = step.codeRef ?? scene.codeRef;
                // Runs played by the frame slider; the Code panel reads their conditions the same way.
                const table = /^dataTable\('([^']+)', frame, 'line'\)$/.exec(ref?.lineExpr ?? '')?.[1];
                const rows = table ? scene.data?.[table] : undefined;
                const file = lesson.codeFiles?.find(f => f.id === ref?.file);
                if (!table || !Array.isArray(rows) || !rows.length || !file) continue;
                const lines = file.source.split('\n');
                const names = Object.keys(rows[0]!).filter(k => k !== 'line' && k !== 'message' && !Object.hasOwn(ref?.codeNames ?? {}, k));
                const input = table !== 'input' ? scene.data?.input?.[0] : undefined;
                const fixed = { ...Object.fromEntries(Object.keys(input ?? {}).map(k => [k, `dataTable('input', 0, '${k}')`])), ...(ref?.codeNames ?? {}) };
                const scope = (frame: number) => ({ ...WATCH_SCOPE, frame, dataTable: (t: string, r: number, c: string) => scene.data![t]![r]![c] });
                const seen = new Set<string>();
                rows.forEach((_, frame) => {
                    const line = raw.evaluate(_normalizeSingleQuotes(ref!.lineExpr!), scope(frame)) as number;
                    const condition = conditionOf(lines[line - 1] ?? '');
                    if (!condition) return;
                    let truth: boolean | null = null, why = '';
                    try { truth = truthOf(raw.evaluate(_normalizeSingleQuotes(watchExpr(condition, table, names, names, fixed)), scope(frame))); }
                    catch (e) {
                        // A call the run has not returned from (dfs(v) in a test) has no value yet: no mark, by design.
                        if (e instanceof PendingCall || (e as {cause?: unknown}).cause instanceof PendingCall || /has not returned yet/.test((e as Error).message)) return;
                        why = (e as Error).message;
                    }
                    const where = `${url.pathname.split('/scenes/')[1]} ${scene.id}/${step.id ?? '?'} line ${line} \`${condition}\``;
                    if (truth === null && !seen.has(where)) { seen.add(where); failures.push(`${where} (frame ${frame}): ${why || 'not a truth value'}`); }
                });
            }
        }
    }
    assert.deepEqual(failures, [], `conditions without a ✅ / ❌:\n${failures.join('\n')}`);
});
