/** Animated structure diagrams: what each operation's frames show, saved states and jumps, and what is refused. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {type Action, type Animation, type Plan, animationFromExpert, describeAnimation, splitTop, isGap, keyPositions, planAnimation} from '/structure/animation.js';
import {normalizeDiagram} from '/structure/model.js';
import {layoutDiagram} from '/structure/layout.js';

type Raw = Record<string, unknown>;
const act = (op: string, target: string, more: Partial<Action> = {}): Action =>
    ({op, target, targets: [], index: null, index2: null, value: '', key: '', expect: null, ...more});
const anim = (items: Raw[], steps: {actions: Action[]; say?: string; save?: string; go?: string}[]): Animation =>
    ({scene: {items}, steps: steps.map(s => ({say: s.say ?? '', ...s}))});
const ARRAY = (values: unknown[]) => ({kind: 'array', id: 'a', items: values});

/** A sequence's values in a frame, a gap shown as `_` (reserved room left out). */
function values(plan: Plan, frame: number, id = 'a'): string[] {
    const shape = (plan.frames[frame]!.diagram.items as Raw[]).find(s => s.id === id)!;
    return ((shape.items ?? shape.entries) as Raw[]).filter(it => !String(it.id).startsWith('__pad'))
        .map(it => String(it.id).startsWith('__slot') ? '_' : shape.kind === 'map' ? `${it.key}=${it.value}` : String(it.value));
}
const stepFrames = (plan: Plan, i: number) => plan.frames.slice(plan.steps[i]!.from + 1, plan.steps[i]!.to + 1);

test('inserting into an array shifts each later element right, one at a time, last first', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30])], [{actions: [act('insert', 'a', {index: 1, value: '99'})]}]));
    assert.deepEqual(plan.problems, []);
    const seen = stepFrames(plan, 0).map((_, k) => values(plan, plan.steps[0]!.from + 1 + k).join(' '));
    assert.deepEqual(seen, ['10 20 30 _', '10 20 _ 30', '10 _ 20 30', '10 99 20 30']);
    // The two shifts are each their own step of work, in turn.
    assert.deepEqual(stepFrames(plan, 0).map(f => f.via), ['together', 'seq', 'seq', 'together']);
});

test('appending with room places the new element and moves nothing', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30])], [{actions: [act('append', 'a', {value: '40'})]}]));
    const frames = stepFrames(plan, 0);
    assert.equal(frames.length, 1);
    assert.equal(frames[0]!.via, 'together');
    assert.deepEqual(values(plan, plan.frames.length - 1), ['10', '20', '30', '40']);
});

test('the more an insert has to shift, the more steps of work it shows', () => {
    const work = (index: number) => stepFrames(planAnimation(anim([ARRAY([1, 2, 3, 4, 5])], [{actions: [act('insert', 'a', {index, value: '9'})]}])), 0)
        .filter(f => f.via === 'seq').length;
    assert.deepEqual([work(0), work(2), work(4), work(5)], [5, 3, 1, 0]);
});

test('every element keeps its name as it moves, so the drawing can follow it', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30])], [{actions: [act('insert', 'a', {index: 0, value: '5'})]}]));
    const idOf = (frame: number, v: string) => ((plan.frames[frame]!.diagram.items as Raw[])[0]!.items as Raw[]).find(it => String(it.value) === v)?.id;
    assert.equal(idOf(0, '30'), idOf(plan.frames.length - 1, '30'));
});

test('a hash map adds, finds and replaces at once: no entry shifts', () => {
    const plan = planAnimation(anim([{kind: 'map', id: 'm', entries: [{key: 2, value: 0}]}], [
        {actions: [act('put', 'm', {key: '7', value: '1'})]},
        {actions: [act('get', 'm', {key: '7'})]},
        {actions: [act('put', 'm', {key: '7', value: '5'})]},
    ]));
    assert.deepEqual(plan.problems, []);
    for (let i = 0; i < 3; i++) assert.ok(stepFrames(plan, i).every(f => f.via === 'together'), `step ${i}`);
    assert.deepEqual(values(plan, plan.frames.length - 1, 'm'), ['2=0', '7=5']);
});

test('a monotonic stack: push, push, then pop the smaller ones before pushing the larger', () => {
    const plan = planAnimation(anim([{kind: 'stack', id: 's', items: []}], [
        {actions: [act('push', 's', {value: '5'})]},
        {actions: [act('push', 's', {value: '3'})]},
        {actions: [act('peek', 's')]},
        {actions: [act('pop', 's')]},
        {actions: [act('pop', 's')]},
        {actions: [act('push', 's', {value: '7'})]},
    ]));
    assert.deepEqual(plan.problems, []);
    const after = (i: number) => values(plan, plan.steps[i]!.to, 's').join(' ');
    assert.deepEqual([0, 1, 3, 4, 5].map(after), ['5', '5 3', '5', '', '7']);
});

test('a heap push sifts up by swaps, each its own step', () => {
    const plan = planAnimation(anim([{kind: 'heap', id: 'h', items: [1, 5, 3, 8]}], [{actions: [act('push', 'h', {value: '0'})]}]));
    assert.deepEqual(values(plan, plan.frames.length - 1, 'h'), ['0', '1', '3', '8', '5']);
    assert.equal(stepFrames(plan, 0).filter(f => f.via === 'seq').length, 2);
});

test('a fork: the right way, back to the start by a jump, then the wrong way', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30])], [
        {actions: [], save: 'A'},
        {actions: [act('insert', 'a', {index: 1, value: '99'})]},
        {actions: [], go: 'A'},
        {actions: [act('copy', 'a', {index: 1, index2: 2}), act('update', 'a', {index: 1, value: '99'})]},
    ]));
    assert.deepEqual(plan.problems, []);
    assert.deepEqual(values(plan, plan.steps[1]!.to), ['10', '99', '20', '30']);
    const back = stepFrames(plan, 2);
    assert.deepEqual(back.map(f => f.via), ['jump']);
    assert.deepEqual(values(plan, plan.steps[2]!.to), ['10', '20', '30']);
    // Shifted the wrong way: 30 is overwritten, never moved.
    assert.deepEqual(values(plan, plan.steps[3]!.to), ['10', '99', '20']);
});

test('key positions: the start, the fork point right after a save, and the branch going back to it', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30])], [
        {say: 'Insert 99.', actions: [], save: 'A'},
        {say: 'The right way.', actions: [act('insert', 'a', {index: 1, value: '99'})]},
        {say: 'Now the wrong way.', actions: [], go: 'A'},
        {say: 'Overwritten.', actions: [act('copy', 'a', {index: 1, index2: 2})]},
    ]));
    assert.deepEqual(keyPositions(plan).map(k => [k.step, k.kind]), [[0, 'start'], [1, 'saved'], [2, 'branch'], [3, 'step']]);
    assert.match(keyPositions(plan)[2]!.label, /^Back to "A" · Now the wrong way/);
});

test('an expected result the action does not give is shown as a state change, never as that action\'s work', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30])], [{actions: [act('insert', 'a', {index: 0, value: '5', expect: ['10', '5', '20', '30']})]}]));
    assert.match(plan.problems.join('\n'), /not the expected 10, 5, 20, 30/);
    assert.deepEqual(stepFrames(plan, 0).map(f => f.via), ['together']);
    assert.deepEqual(values(plan, plan.frames.length - 1), ['10', '5', '20', '30']);
});

test('what can\'t be done is skipped and listed, never thrown', () => {
    const plan = planAnimation(anim([ARRAY([1]), {kind: 'map', id: 'm', entries: []}], [
        {actions: [act('insert', 'a', {index: 9, value: 'x'})]},
        {actions: [act('push', 'm', {value: '1'})]},
        {actions: [act('pop', 'nowhere')]},
        {actions: [], go: 'never-saved'},
    ]));
    assert.equal(plan.problems.length, 4);
    assert.equal(plan.steps.length, 4);
});

test('every frame is a sound diagram, its room reserved so growing moves nothing beside it', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30]), {kind: 'stack', id: 's', items: [1]}], [
        {actions: [act('insert', 'a', {index: 1, value: '99'})]}, {actions: [act('push', 's', {value: '2'})]}]));
    for (const f of plan.frames) assert.deepEqual(normalizeDiagram(f.diagram).problems, []);
    const stackAt = (k: number) => layoutDiagram(normalizeDiagram(plan.frames[k]!.diagram).diagram!).anchors.get('s')!;
    assert.deepEqual(stackAt(0), stackAt(plan.frames.length - 1));
    assert.ok(layoutDiagram(normalizeDiagram(plan.frames[1]!.diagram).diagram!).prims.some(p => isGap(p.own ?? p.id ?? '')));
});

test('the expert\'s flat answer becomes a scene; a shape copied from the lesson is a copy, adapted', () => {
    const source = {items: [{kind: 'group', id: 'g', items: [{kind: 'map', id: 'seen', label: 'seen', header: ['number', 'index'], entries: [{key: 2, value: 0}]}]}]};
    const before = JSON.stringify(source);
    const {animation, problems} = animationFromExpert({
        shapes: [{id: 'seen', kind: '', reuse: 'seen', keys: '4, 11', values: '0, 1'}, {id: 'nums', kind: 'array', values: '4, 11, 7'}, {id: 'bad id', kind: 'array'}, {id: 'x', kind: 'svg'}],
        steps: [{say: 'Put 7.', action: 'put', target: 'seen', key: '7', value: '2'}, {say: 'Run code', action: 'eval', target: 'nums'}, {say: 'Hm', action: 'push', target: 'nowhere'}],
    }, source);
    assert.equal(JSON.stringify(source), before);
    assert.equal(problems.length, 4);
    const seen = (animation.scene.items as Raw[])[0]!;
    assert.deepEqual([seen.kind, seen.label, seen.header], ['map', 'seen', ['number', 'index']]);
    assert.deepEqual((seen.entries as Raw[]).map(e => `${e.key}=${e.value}`), ['4=0', '11=1']);
    assert.equal(animation.steps.length, 3);
    assert.deepEqual(animation.steps[1]!.actions, []);
    assert.deepEqual(planAnimation(animation).problems, []);
});

test('a state set on any kind of shape works, and an action that trips over something is skipped, the rest played', () => {
    const plan = planAnimation(anim([{kind: 'value', id: 'other', value: 1}, ARRAY([1, 2])], [
        {actions: [act('set_values', 'other', {expect: ['7']})]},
        {actions: [act('append', 'a', {value: '3'})]},
    ]));
    assert.deepEqual(plan.problems, []);
    assert.equal((plan.frames[plan.steps[0]!.to]!.diagram.items as Raw[])[0]!.value, '7');
    assert.deepEqual(values(plan, plan.frames.length - 1), ['1', '2', '3']);
});

test('the work an operation does is counted as it is done, with what it costs', () => {
    const plan = planAnimation(anim([ARRAY([1, 2, 3, 4])], [
        {actions: [act('insert', 'a', {index: 1, value: '9'})]},
        {actions: [act('highlight', 'a', {targets: ['a']})]},
        {actions: [act('append', 'a', {value: '7'})]},
    ]));
    const counts = stepFrames(plan, 0).map(f => f.work?.count);
    assert.deepEqual(counts, [0, 1, 2, 3, 3]);
    assert.deepEqual({...stepFrames(plan, 0).at(-1)!.work}, {op: 'insert', unit: 'shift', count: 3, cost: 'O(n)'});
    // Pointing at the result keeps the count on screen; the next operation starts its own.
    assert.equal(stepFrames(plan, 1)[0]!.work?.count, 3);
    assert.deepEqual({...stepFrames(plan, 2).at(-1)!.work}, {op: 'append', unit: 'step', count: 1, cost: 'amortized O(1)'});
    // A heap counts its swaps (log n), a hash map one step.
    const heap = planAnimation(anim([{kind: 'heap', id: 'h', items: [1, 5, 8, 9]}], [{actions: [act('push', 'h', {value: '0'})]}]));
    assert.deepEqual({...heap.frames.at(-1)!.work}, {op: 'push', unit: 'swap', count: 2, cost: 'O(log n)'});
});

test('each change is drawn as what it means: shifts hop, the new value lands, a found key is probed, a miss shakes', () => {
    const kinds = (plan: Plan, step: number) => stepFrames(plan, step).map(f => (f.fx ?? []).map(e => e.kind).join('+'));
    const ins = planAnimation(anim([ARRAY([1, 2, 3])], [{actions: [act('insert', 'a', {index: 1, value: '9'})]}]));
    assert.deepEqual(kinds(ins, 0), ['', 'hop', 'hop', 'land']);
    const map = planAnimation(anim([{kind: 'map', id: 'm', entries: [{key: 2, value: 0}]}], [
        {actions: [act('get', 'm', {key: '2'})]}, {actions: [act('get', 'm', {key: '5'})]}, {actions: [act('put', 'm', {key: '2', value: '4'})]},
    ]));
    assert.deepEqual([kinds(map, 0), kinds(map, 1), kinds(map, 2)], [['probe'], ['miss'], ['flash']]);
    const stack = planAnimation(anim([{kind: 'stack', id: 's', items: [1, 2]}], [{actions: [act('pop', 's')]}]));
    const leave = stepFrames(stack, 0).flatMap(f => f.fx ?? []).find(e => e.kind === 'leave')!;
    assert.equal(leave.dir, 'up');
    const swap = planAnimation(anim([ARRAY([1, 2, 3])], [{actions: [act('swap', 'a', {index: 0, index2: 2})]}]));
    assert.deepEqual(kinds(swap, 0), ['pulse', 'arc']);
});

test('the animation in words for the tutor: its start, every step with where it is now, what is drawn and the work', () => {
    const plan = planAnimation(anim([ARRAY([10, 20, 30])], [
        {say: 'Insert 99.', actions: [], save: 'A'},
        {say: 'Shift from the end.', actions: [act('insert', 'a', {index: 1, value: '99'})]},
        {say: 'The wrong way.', actions: [], go: 'A'},
    ]));
    const text = describeAnimation(plan, {step: 1, frame: plan.steps[1]!.to, playing: false});
    assert.match(text, /It starts with:\n  a .*\(array\): 10, 20, 30/);
    assert.match(text, /  1\. Insert 99\. \[then saves "A"\]/);
    assert.match(text, /▶ 2\. Shift from the end\. \[insert a index=1 value=99\]/);
    assert.match(text, /  3\. The wrong way\. \[back to saved "A"\]/);
    assert.match(text, /Drawn now:\n  a .*: 10, 99, 20, 30\n/);
    assert.match(text, /Work counted now: insert · 2 shifts · O\(n\)/);
    assert.doesNotMatch(text, /__pad|__slot/);
});

test('a lone bracket or quote is an element, not the start of a group (a bracket-matching stack)', () => {
    assert.deepEqual(splitTop('(, [, {'), ['(', '[', '{']);
    assert.deepEqual(splitTop('(, [, {, }'), ['(', '[', '{, }']);   // { … } pair up: kept as one, as a tuple is
    assert.deepEqual(splitTop("', \", x"), ["'", '"', 'x']);
    assert.deepEqual(splitTop('(, [1, 2], {'), ['(', '[1, 2]', '{']);
});

test('tuples and pairs stay whole: commas inside brackets or parentheses do not split an element', () => {
    assert.deepEqual(splitTop('[1, 3], [2,6], (8, 10), x'), ['[1, 3]', '[2, 6]', '(8, 10)', 'x']);
    const {animation, problems} = animationFromExpert({shapes: [{id: 'intervals', kind: 'array', values: '[1, 3], [2, 6], [8, 10], [15, 18]'}],
        steps: [{say: 'Add one.', action: 'append', target: 'intervals', value: '[9, 12]'}]});
    assert.deepEqual(problems, []);
    assert.deepEqual((animation.scene.items[0] as {items: string[]}).items, ['[1, 3]', '[2, 6]', '[8, 10]', '[15, 18]']);
    const plan = planAnimation(animation);
    assert.deepEqual(values(plan, plan.frames.length - 1, 'intervals'), ['[1, 3]', '[2, 6]', '[8, 10]', '[15, 18]', '[9, 12]']);
});

test('a trie insert walks the shared prefix, then adds each missing node one at a time and marks the end', () => {
    const plan = planAnimation(anim([{kind: 'trie', id: 't', words: ['car', 'cat']}], [{actions: [act('insert', 't', {value: 'cart'})]}]));
    assert.deepEqual(plan.problems, []);
    const frames = stepFrames(plan, 0);
    // c, a, r are walked (each a letter of work), t lands, then the end is marked.
    assert.deepEqual(frames.map(f => f.fx?.[0]?.kind), ['pulse', 'pulse', 'pulse', 'land', 'flash']);
    assert.deepEqual(frames.at(-1)!.work, {op: 'insert', unit: 'letter', count: 4, cost: 'O(length of the word)'});
    assert.deepEqual(frames[3]!.fx![0]!.targets, ['t.cart']);
    // The trie draws: its nodes named by their prefixes, as the lesson's trie names them.
    const d = normalizeDiagram(frames.at(-1)!.diagram);
    assert.deepEqual(d.problems, []);
});

test('a trie search fails at a missing letter or where no word ends; starts_with only needs the path', () => {
    const scene = [{kind: 'trie', id: 't', words: ['car', 'cart']}];
    const last = (op: string, value: string) => {
        const plan = planAnimation(anim(scene, [{actions: [act(op, 't', {value})]}]));
        assert.deepEqual(plan.problems, []);
        return plan.frames.at(-1)!.fx![0]!;
    };
    assert.deepEqual(last('search', 'cab'), {kind: 'miss', targets: ['t']});
    assert.deepEqual(last('search', 'ca'), {kind: 'miss', targets: ['t']});
    assert.deepEqual(last('starts_with', 'ca'), {kind: 'probe', targets: ['t.ca']});
    assert.deepEqual(last('search', 'car'), {kind: 'probe', targets: ['t.car']});
});

test('the expert can reuse the lesson trie, keeping its words, or give new ones', () => {
    const source = {items: [{kind: 'group', id: 'build', function: 'build', items: [{kind: 'trie', id: 'trie', words: ['car', 'cat']}]}]};
    const kept = animationFromExpert({shapes: [{id: 'trie', reuse: 'trie'}], steps: [{say: 'Add cart.', action: 'insert', target: 'trie', value: 'cart'}]}, source);
    assert.deepEqual(kept.problems, []);
    assert.deepEqual((kept.animation.scene.items as Raw[])[0]!.words, ['car', 'cat']);
    const fresh = animationFromExpert({shapes: [{id: 'tr', kind: 'trie', values: 'do, dog'}], steps: []});
    assert.deepEqual((fresh.animation.scene.items as Raw[])[0]!.words, ['do', 'dog']);
});

test('highlighting a whole trie marks its letters, not a box around it', () => {
    const plan = planAnimation(anim([{kind: 'trie', id: 't', words: ['ca', 'do']}], [{actions: [act('highlight', 't', {tone: 'info'})]}]));
    const hl = plan.frames.at(-1)!.diagram.highlights as {targets: string[]}[];
    assert.deepEqual(hl.flatMap(h => h.targets).sort(), ['t.c', 't.ca', 't.d', 't.do']);
});

test('every kind of the diagram language can be drawn: a matrix from its fields, a box written whole as JSON', () => {
    const {animation, problems} = animationFromExpert({
        shapes: [{id: 'grid', kind: 'matrix', label: 'grid', values: '0, 1; 1, 0'},
            {id: 'note', kind: '', spec: '{"kind": "box", "title": "visited", "text": "written 0"}'}],
        steps: [{say: 'Sink it.', action: 'matrix:update', target: 'grid', index: 0, index2: 1, value: '0'},
            {say: 'Look here.', action: 'highlight', target: 'grid.1.0', tone: 'warn'},
            {say: 'And the note.', action: 'set_values', target: 'note', value: 'visited, both sunk'}],
    });
    assert.deepEqual(problems, []);
    const plan = planAnimation(animation);
    assert.deepEqual(plan.problems, []);
    const last = plan.frames.at(-1)!.diagram.items as Raw[];
    const grid = last.find(s => s.id === 'grid')!, note = last.find(s => s.id === 'note')!;
    // Both axes numbered (no table-like asymmetry), the cell updated in place.
    assert.equal(grid.kind, 'matrix');assert.equal(grid.indices, true);
    assert.deepEqual(grid.rows, [['0', '0'], ['1', '0']]);
    assert.equal(note.kind, 'box');assert.equal(note.title, 'visited');assert.equal(note.text, 'both sunk');
    // A frame of it draws as a diagram.
    const n = normalizeDiagram(plan.frames.at(-1)!.diagram);
    assert.equal(n.problems.length, 0, n.problems.join('; '));
});

test("a model's Markdown escapes are dropped from what a shape shows, but kept inside TeX", async () => {
    const { plainText, animationFromExpert: fromExpert } = await import('/structure/animation.js');
    assert.equal(plainText('su = min(sol\\_duvar, sağ\\_duvar) − h'), 'su = min(sol_duvar, sağ_duvar) − h');
    assert.equal(plainText('a \\* b, $x\\_1$'), 'a * b, $x\\_1$');
    assert.equal(plainText('C:\\path'), 'C:\\path');
    const {animation} = fromExpert({shapes: [
        {id: 'f', kind: 'box', values: 'su = min(sol\\_duvar, sağ\\_duvar) − h'},
        {id: 'g', spec: JSON.stringify({kind: 'box', title: 'left\\_max'})},
    ] as never[], steps: [{say: 'sol\\_duvar is the left wall'}] as never[]});
    const json = JSON.stringify(animation);
    assert.ok(!json.includes('\\\\_'), json);
    assert.ok(json.includes('sol_duvar') && json.includes('left_max'));
});

test("an animation's legend goes on its scene and under its stage", () => {
    const {animation} = animationFromExpert({title: 't', legend: 'n: the words; L: a word\'s length; junk',
        shapes: [{id: 'q', kind: 'queue', values: 'hit'}], steps: [{say: 'start'}]});
    assert.deepEqual(animation.scene.legend, ['n: the words', 'L: a word\'s length']);
    assert.deepEqual(planAnimation(animation).legend, ['n: the words', 'L: a word\'s length']);
    assert.equal(planAnimation(animationFromExpert({shapes: [{id: 'q', kind: 'queue', values: 'a'}], steps: [{say: 's'}]}).animation).legend, undefined);
});

test("a string whose letters are listed is that text, not one with commas and spaces in it", () => {
    const text = (values: string) => (animationFromExpert({shapes: [{id: 's', kind: 'string', values}], steps: [{say: 'x'}]}).animation.scene.items as {text: string}[])[0]!.text;
    assert.equal(text('B, A, N, C'), 'BANC');
    assert.equal(text('BANC'), 'BANC');
    assert.equal(text('1,#,2'), '1,#,2', 'commas of its own');
    assert.equal(text('hello, world'), 'hello, world');
    const {animation} = animationFromExpert({shapes: [{id: 's', kind: 'string', values: 'ADOBEC'}], steps: [{say: 'the window', action: 'set_values', target: 's', value: 'B, A, N, C'}]});
    const last = planAnimation(animation).frames.at(-1)!;
    assert.equal((last.diagram.items as {text: string}[])[0]!.text, 'BANC');
});
