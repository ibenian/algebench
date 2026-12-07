// The lesson's derivations: both ends are functions of the lesson's code files, step ids are unique, every derivation has a leap,
// and its last step's code is exactly the fix it arrives at (so Code it and Let me code end on the target).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeDerivations, functionCode } from './derivations.ts';
import { scenarios } from './scenarios.ts';

const files = new Map(scenarios().map(sc => [sc.file.id, sc.file.source]));
// Where each run is shown, as build.ts places it: its scene and step.
const places = new Set(scenarios().map(sc => `${sc.scene?.id ?? sc.id}/${sc.scene?.step ?? 'run'}`));
type Step = { id: string; code?: string; leap?: { insight: string; visualization?: { scene?: string; step?: string } } };
type Deriv = { id: string; intent: string; from: { file: string; function: string }; to: { file: string; function: string }; steps: Step[] };

for (const d of codeDerivations() as unknown as Deriv[]) {
    test(`${d.id}: a fix from one of the lesson's files to another, ending on the target`, () => {
        assert.equal(d.intent, 'fix');
        assert.ok(files.has(d.from.file) && files.has(d.to.file), 'both ends are code files');
        assert.equal(new Set(d.steps.map(s => s.id)).size, d.steps.length, 'step ids are unique');
        const leaps = d.steps.filter(s => s.leap);
        assert.ok(leaps.length >= 1, 'it names the idea the fix rests on');
        for (const l of leaps) assert.ok(places.has(`${l.leap!.visualization!.scene}/${l.leap!.visualization!.step}`), `${l.id} points at a scene and step of the lesson`);
        const coded = d.steps.filter(s => s.code);
        // Both ends are functions (Type along types one at a time), found in their files.
        const target = functionCode(files.get(d.to.file)!, d.to.function), source = functionCode(files.get(d.from.file)!, d.from.function);
        assert.equal(coded.at(-1)!.code, target, 'the last state is the target function');
        assert.notEqual(coded[0]!.code, source, 'the first state changes the source');
        for (const s of coded) assert.match(s.code!, new RegExp(`^def ${d.to.function}\\(`), `${s.id} is the whole function`);
    });
}
