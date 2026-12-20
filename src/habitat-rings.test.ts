import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as mathjs from 'mathjs';
import type { LessonFormat } from '/types/lesson.js';

(globalThis as unknown as { math: typeof mathjs }).math = mathjs;
const { compileExpr, evalExpr, setActiveSceneFunctions } = await import('/expr.js');

test('concentric floors, struts and walkers follow the lesson spin and 1 g lock', () => {
    const lesson: LessonFormat = JSON.parse(readFileSync(
        new URL('../scenes/rotating-habitat.json', import.meta.url), 'utf8',
    ));
    const scene = lesson.scenes.find(s => s.id === 'three-gravity-rings');
    assert.ok(scene?.steps);
    const defaults = Object.fromEntries((scene.steps[0]?.sliders ?? []).map(s => [s.id, s.default]));
    assert.deepEqual(defaults, { R: 1000, rpm: 0.9, v_walk: 0, lockG: 0 });
    setActiveSceneFunctions(scene);
    const close = (value: number, expected: number) =>
        assert.ok(Math.abs(value - expected) < 1e-8, `${value} ≠ ${expected}`);
    for (const [R, rpm, v_walk, lockG] of [
        [1000, 0.9, 0, 0], [300, 0.1, -4, 0], [1000, 0.9, 4, 1], [575, 2, -2, 1],
    ] as const) {
        const t = 13;
        const evaluate = (expr: string) => Number(evalExpr(compileExpr(expr), t,
            { useVirtualTime: false, extraScope: { R, rpm, v_walk, lockG } }));
        const omega = lockG ? Math.sqrt(9.81 / R) : Math.PI * rpm / 30;
        close(evaluate('ringOmega()'), omega);
        for (const [index, prefix, scale] of [[0, '', 1], [1, 'middle_', 3], [2, 'inner_', 6]] as const) {
            const find = (id: string) => scene.steps?.[index]?.add?.find(el => el.id === prefix + id);
            const radius = R / scale;
            close(evaluate(String(find('floor')?.radiusExpr)), radius);
            close(evaluate(String(find('hull_shell')?.radiusExpr)), radius + 10);
            close(evaluate(`loadG(${radius},0)`), lockG ? 1 / scale : omega ** 2 * radius / 9.81);
            close(evaluate(`loadG(${radius},v_walk)`), (omega * radius + v_walk) ** 2 / radius / 9.81);
            for (const id of ['strut_e_top', 'person_walk']) {
                const expr = find(id)?.expr;
                assert.ok(Array.isArray(expr));
                const angle = omega * t + (id === 'person_walk' ? index * 2 * Math.PI / 3 + t * v_walk / radius : 0);
                close(evaluate(String(expr[0])), radius * Math.cos(angle));
                close(evaluate(String(expr[1])), radius * Math.sin(angle));
            }
        }
    }
});
