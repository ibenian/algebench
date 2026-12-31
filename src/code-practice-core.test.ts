import { test } from 'node:test';
import assert from 'node:assert/strict';
import { similarity, alignLines, scorePractice, rescorePractice, finishedScore, partsOf, focusSection, finishLine, carryMarks, withoutUndone, ownNames, isNeutral, trimTrailingBlanks, indentEdit, doubleSpacePeriod, PEEK_FACTOR, ASSIST_FACTOR } from '/code-practice-core.js';

const REF = ['def f(n):', '    # sum it', '    total = 0', '    for i in range(n):', '        total += i', '', '    return total'].join('\n');
const sections = [{id: 'init', title: 'Start at zero', from: 11, to: 12}, {id: 'loop', title: 'Add each', from: 13, to: 14}, {id: 'ret', title: 'Answer', from: 16, to: 16}];

test('the same code is an exact match, whatever its spacing; other text costs its edits', () => {
    assert.equal(similarity('    total = 0  ', '    total = 0'), 1);
    assert.equal(similarity('    total=0', '    total = 0'), 1);
    assert.equal(similarity('total = 0', '    total = 0'), 1, 'indentation too');
    assert.ok(similarity('    totl = 0', '    total = 0') < .95);
    assert.equal(similarity('', 'x'), 0);
    assert.equal(similarity('    state = [0] * n', '    state = [0] * n  # 0 new, 1 open'), 1, 'a trailing comment is not typed');
    assert.equal(similarity('    state = [0] * n  #', '    state = [0] * n'), 1, 'a comment just begun is a comment already');
});

test('a line typed right at another depth is not exact, so out-of-place code earns no check', () => {
    const ref = ['def dfs(u):', '    for v in adj[u]:', '        if state[v] == 1:', '            return True', '    return False'];
    const typed = ['def dfs(u):', '    for v in adj[u]:', '        if state[v] == 2:', '            return False'];
    const pairs = alignLines(ref, typed);
    const last = pairs.find(p => p.typed === 3)!;
    assert.ok(last.similarity < 1, 'return False inside the if is not the return False after the loop');
    assert.equal(alignLines(['def f():', '    x = 1', '    if x:', '        y'], ['def f():', '  x = 1', '  if x:', '    y']).every(p => p.similarity === 1), true,
        'two-space indentation nests the same way');
    // One line a space short (break at 11 under an if at 8) once set the indent unit to 1 for the whole block.
    assert.equal(alignLines(['def f():', '    for x in y:', '        if x:', '            break', '    return x'],
        ['def f():', '    for x in y:', '        if x:', '           break', '    return x']).every(p => p.similarity === 1), true,
        'a line a space off still nests under its block, and the rest keep their depth');
});

test('blank and comment lines are neutral', () => {
    assert.ok(isNeutral('   ') && isNeutral('  # note') && isNeutral('// note') && !isNeutral('x = 1  # set'));
});

test('alignment keeps order, so a skipped line costs only itself', () => {
    const pairs = alignLines(REF.split('\n'), ['def f(n):', '    for i in range(n):', '        total += i', '    return total']);
    assert.deepEqual(pairs.map(p => [p.typed, p.reference]), [[0, 0], [1, 3], [2, 4], [3, 6]]);
    assert.deepEqual(alignLines(['a = 1'], ['completely different text here']), [], 'too unlike to pair');
});

test('a fully typed block, unseen, scores 100 in every section', () => {
    const score = scorePractice(REF, 10, REF.replace('    # sum it\n', ''), new Set());
    assert.equal(score.total, 100);
    assert.ok(score.typedAll);
    const s = scorePractice(REF, 10, REF, new Set(), sections);
    assert.deepEqual(s.sections.map(x => [x.id, x.score, x.lines]), [['init', 100, 1], ['loop', 100, 2], ['ret', 100, 1]]);
});

test('a line seen in the Code panel scores at most PEEK_FACTOR, even typed exactly', () => {
    const score = scorePractice(REF, 10, REF, new Set([12]), sections);
    assert.equal(score.lines.find(l => l.line === 12)!.score, 100 * PEEK_FACTOR);
    assert.ok(score.typedAll && score.total < 100);
    assert.equal(score.sections[0]!.score, 50);
});

test('typed lines know their reference line and whether they are exact', () => {
    const score = scorePractice(REF, 10, 'def f(n):\n\n    total=0\n    xyz', new Set());
    assert.deepEqual(score.typed.map(t => [t.reference, t.exact, t.neutral]), [[10, true, false], [null, false, true], [12, true, false], [null, false, false]]);
    assert.equal(score.lines.filter(l => l.typed == null).length, 3, 'loop and return not typed yet');
});

test('the focus section follows the cursor, else the next one to type', () => {
    const typed = 'def f(n):\n    total = 0\n    for i in range(n):\n';
    const score = scorePractice(REF, 10, typed, new Set(), sections);
    assert.equal(focusSection(score, 1, sections)?.id, 'init');
    assert.equal(focusSection(score, 2, sections)?.id, 'loop');
    assert.equal(focusSection(score, 3, sections)?.id, 'loop', 'a blank line after the loop header: the loop goes on');
    assert.equal(focusSection(scorePractice(REF, 10, '', new Set(), sections), 0, sections)?.id, 'init');
});

test('a line the AI assistant typed scores at most ASSIST_FACTOR, below a seen one, and is not counted as seen', () => {
    const line = scorePractice(REF, 10, REF, new Set([12]), sections, new Set([12])).lines.find(l => l.line === 12)!;
    assert.equal(line.score, 100 * ASSIST_FACTOR);
    assert.ok(line.assisted && !line.peeked);
    assert.ok(ASSIST_FACTOR < PEEK_FACTOR);
});

test('a line written in pair programming scores the share the learner typed, and an AI-typed mark wins over it', () => {
    const paired = scorePractice(REF, 10, REF, new Set(), sections, new Set(), new Map([[12, 0.6]])).lines.find(l => l.line === 12)!;
    assert.equal(paired.score, 60);
    assert.ok(paired.paired && !paired.peeked && !paired.assisted && paired.share === 0.6);
    const seenToo = scorePractice(REF, 10, REF, new Set([12]), sections, new Set(), new Map([[12, 0.8]])).lines.find(l => l.line === 12)!;
    assert.equal(seenToo.score, 100 * PEEK_FACTOR, 'seen as well: the lower of the two');
    const both = scorePractice(REF, 10, REF, new Set(), sections, new Set([12]), new Map([[12, 0.6]])).lines.find(l => l.line === 12)!;
    assert.equal(both.score, 100 * ASSIST_FACTOR);
});

test('finishing a line rewrites the learner\'s attempt at it, not a blank line beside it', () => {
    const ref = 'def merge(intervals):\n    intervals.sort(key=lambda iv: iv[0])\n    merged = []';
    const fixed = 'def merge(intervals):\n    intervals.sort(key=lambda iv: iv[0])';
    const finish = (typed: string, j: number) => finishLine(ref, 1, typed, j, scorePractice(ref, 1, typed, new Set()));
    // On the attempt itself.
    assert.equal(finish('def merge(intervals):\n    intervals.sort(lambda k: k[0])', 1), fixed);
    // On a blank line above or below the attempt: the attempt is fixed and the blank line goes.
    assert.equal(finish('def merge(intervals):\n    \n    intervals.sort(lambda k: k[0])', 1), fixed);
    assert.equal(finish('def merge(intervals):\n    intervals.sort(lambda k: k[0])\n    ', 2), fixed);
    // A blank line with no attempt anywhere is where the line is written.
    assert.equal(finish('def merge(intervals):\n    intervals.sort(key=lambda iv: iv[0])\n    ', 2), `${fixed}\n    merged = []`);
});

test('a wrong line takes nothing from the renamed lines before it', () => {
    const ref = 'def power(x, n):\n    if n == 0:\n        return 1\n    return x';
    const top = 'def power(num, exp):\n    if exp == 0:\n        return 1\n';
    const exact = (last: string) => scorePractice(ref, 1, top + last, new Set()).typed.map(t => t.exact);
    assert.deepEqual(exact('    return num'), [true, true, true, true]);
    assert.deepEqual(exact('    return num * 2'), [true, true, true, false], 'more than the code has');
    assert.deepEqual(exact('    return exp'), [true, true, true, false], 'the wrong one of their names');
    // The code's own name, after they renamed it, isn't defined in their code: it doesn't count as a match.
    assert.deepEqual(exact('    return x'), [true, true, true, false]);
});

test('names of the learner\'s own, used one for one, score as the code\'s', () => {
    const ref = 'def single_number(nums):\n    result = 0\n    for x in nums:\n        result ^= x\n    return result';
    const mine = 'def singlenumber(nums):\n    result = 0\n    for num in nums:\n        result ^= num\n    return result\n    ';
    const s = scorePractice(ref, 1, mine, new Set());
    assert.equal(s.renamed, true);
    assert.equal(s.total, 100);
    assert.equal(s.typedAll, true);
    // Part way through, the names so far count too.
    assert.equal(ownNames(ref, 'def singlenumber(nums):\n    result = 0\n    for num in nu').text, 'def single_number(nums):\n    result = 0\n    for x in nu');
    // One name for two of the code's is not a renaming: the line that tries it is left as typed. Nor is the language's own name for another.
    assert.equal(ownNames(ref, 'def f(nums):\n    nums = 0').text, 'def single_number(nums):\n    nums = 0');
    assert.equal(ownNames('n = max(a)', 'n = min(a)').renamed, false);
    // A method or a call to something the code does not define is typed as it is.
    assert.equal(ownNames('xs.append(1)', 'xs.add(1)').renamed, false);
    assert.equal(ownNames('i = bisect_left(a, x)', 'i = bisect_right(a, x)').renamed, false);
    assert.equal(ownNames('i = bisect_left(a, x)', 'j = bisect_left(b, y)').text, 'i = bisect_left(a, x)');
});

test('pairing keeps one empty line at the end: the one the cursor is on', () => {
    assert.equal(trimTrailingBlanks('a\n    ', 6), null, 'already one');
    assert.equal(trimTrailingBlanks('a\nb', 1), null, 'none');
    assert.deepEqual(trimTrailingBlanks('a\n\n    \n', 7), {from: 1, to: 8, insert: '\n    ', caret: 6}, 'the cursor\'s, with its indentation');
    assert.deepEqual(trimTrailingBlanks('a\n\n', 1), {from: 1, to: 3, insert: '', caret: 1}, 'the cursor is above them: none stay');
    assert.deepEqual(trimTrailingBlanks('a\n', 1), {from: 1, to: 2, insert: '', caret: 1}, 'not even one');
    assert.deepEqual(trimTrailingBlanks('\n  \n', 3), {from: 0, to: 4, insert: '  ', caret: 2}, 'nothing typed yet');
});


/** The editor after an indent edit, with the selection marked by [ and ]. */
function tab(marked: string, out: boolean): string {
    const start = marked.indexOf('['), end = marked.indexOf(']') - 1, text = marked.replace(/[[\]]/g, '');
    const e = indentEdit(text, start, end, out);
    if (!e) return marked;
    const after = text.slice(0, e.from) + e.insert + text.slice(e.to);
    return after.slice(0, e.start) + '[' + after.slice(e.start, e.end) + ']' + after.slice(e.end);
}

test('Tab fills to the next tab stop at the cursor, replacing a selection on one line', () => {
    assert.equal(tab('x[]', false), 'x   []');
    assert.equal(tab('    [x]', false), '        []');
    assert.equal(tab('[]', false), '    []');
});

test('Shift+Tab takes the cursor line back to the previous tab stop, the cursor with it', () => {
    assert.equal(tab('        re[]turn x', true), '    re[]turn x');
    assert.equal(tab('      x[]', true), '    x[]', 'off a tab stop: back to the one before');
    assert.equal(tab('  [] x', true), '[]x', 'a cursor inside the indentation stops at the line start');
    assert.equal(tab('x = 1[]', true), 'x = 1[]', 'nothing to take away');
    assert.equal(tab('\tx[]', true), 'x[]');
});

test('with lines selected both ways work on every line touched, and the selection stays on them', () => {
    assert.equal(tab('def f():\n    [a = 1\n    b = 2]\nc', true), 'def f():\n[a = 1\nb = 2]\nc');
    assert.equal(tab('[a = 1\n\nb = 2]', false), '[    a = 1\n\n    b = 2]', 'empty lines are left empty');
    assert.equal(tab('a = 1\n[b = 2\nc = 3\n]d = 4', false), 'a = 1\n[    b = 2\n    c = 3\n]d = 4', 'a selection ending at a line start leaves that line');
    assert.equal(tab('    a[ = 1\n  b] = 2', true), 'a[ = 1\nb] = 2');
});

test('a double space turned into ". " is found, and nothing else is', () => {
    assert.equal(doubleSpacePeriod('x = 1 ', 6, 'x = 1. '), 5, 'the space before the caret became the period');
    assert.equal(doubleSpacePeriod('a \nb', 2, 'a. \nb'), 1, 'mid-text');
    assert.equal(doubleSpacePeriod('x = 1', 5, 'x = 1.'), null, 'a period typed after no space');
    assert.equal(doubleSpacePeriod('x ', 2, 'x  '), null, 'two spaces as typed');
    assert.equal(doubleSpacePeriod('x ', 2, 'x . '), null, 'not a replacement of the space');
});

test('finished code as evidence: from memory in full, seen at half, the AI\'s not judged', () => {
    const all = new Set([11, 13, 14, 15, 16, 17]);
    const at = (peeked: Set<number>, assisted = new Set<number>()) => scorePractice(REF, 11, REF, peeked, [], assisted);
    assert.equal(finishedScore(at(new Set())), 1);
    assert.equal(finishedScore(at(all)), 0.5);
    assert.equal(finishedScore(at(new Set(), all)), null);
    // Written their own way, right by the coach: its score, less the help taken.
    const own = 'def g(k):\n    return k * (k - 1) // 2';
    assert.equal(finishedScore(scorePractice(REF, 11, own, new Set()), 90), 0.9);
    assert.equal(finishedScore(scorePractice(REF, 11, own, all), 100), 0.5);
    assert.equal(finishedScore(scorePractice(REF, 11, own, new Set(), [], all), 100), null);
});

test('SQL comments are not typed: a comment line is neutral, a trailing one ignored; a decrement is code', () => {
    assert.ok(isNeutral('-- Two sessions.') && isNeutral('--'));
    assert.ok(!isNeutral('--i;'));
    assert.equal(similarity('COMMIT;', 'COMMIT;  -- releases every lock'), 1);
});

test('recognised as another solution, the same typing is scored against that one', () => {
    const mine = 'def order(n):\n    out = try_all(n)\n    return out', other = 'def order_dfs(n):\n    seen = set()\n    for v in range(n):\n        visit(v, seen)\n    return seen';
    const typed = 'def order(n):\n    seen = set()\n    for v in range(n):\n        visit(v, seen)\n    return seen';
    const own = scorePractice(mine, 10, typed, new Set());
    assert.ok(own.total < 100);
    assert.equal(rescorePractice(other, typed, {peeked: []}, own).total, 100, 'its own function name is fine');
    assert.equal(rescorePractice(other, typed, {peeked: [2]}, own).lines.find(l => l.line === 2)!.score, 100 * PEEK_FACTOR, 'a line Compare showed');
    const helped = scorePractice(mine, 10, typed, new Set(), [], new Set([10]));
    assert.equal(rescorePractice(other, typed, {peeked: []}, helped).lines[0]!.score, 100 * ASSIST_FACTOR, 'the AI\'s line stays the AI\'s');
});

test('help given on another solution counts there, whatever this block\'s own code makes of it', () => {
    const mine = 'def f():\n    return 1', other = 'Take the zeros\nReturn the order', own = scorePractice(mine, 1, other, new Set());
    const s = rescorePractice(other, other, {peeked: [], assisted: [1], paired: {2: 0.6}}, own);
    assert.deepEqual(s.lines.map(l => l.score), [100 * ASSIST_FACTOR, 60]);
});

test('marks follow the learner\'s lines to a regenerated text; those on lines not typed go', () => {
    const was = {text: 'Function F(n):\n    total ← 0\n    Add each item to total\n    Return total', first: 1};
    const now = {text: '// Sum the items\nFunction F(n):\n    total ← 0\n    Add each item to the total\n    Return the total', first: 1};
    const typed = 'Function F(n):\n    total ← 0\n    Add each item to total';
    assert.deepEqual(carryMarks({peeked: [1, 4], assisted: [2], paired: {3: 0.5}}, typed, was, now), {peeked: [2], assisted: [3], paired: {4: 0.5}});
    assert.deepEqual(carryMarks({peeked: []}, typed, was, now), {peeked: []});
});

test('a mark goes with the line the learner deletes, and only then', () => {
    const lines = ['def f(n):', '    total = 0', '    return total'], ref = lines.join('\n'), none = new Set<number>(), at = (typed: string) => scorePractice(ref, 1, typed, none);
    const marks = {peeked: [], assisted: [2, 3]};
    assert.equal(withoutUndone(marks, at(ref), at(ref.slice(0, -1))), null, 'edited, not deleted');
    assert.deepEqual(withoutUndone(marks, at(ref), at(`${lines[0]}\n${lines[2]}`)), {peeked: [], assisted: [3], paired: {}});
});

test('a part of the code is scored by its own lines', () => {
    const score = scorePractice('a = 1\nb = 2\nc = 3', 10, 'a = 1\nb = 2', new Set([11]));
    const first = partsOf(score, [{from: 10, to: 10}]), both = partsOf(score, [{from: 10, to: 10}, {from: 11, to: 11}]);
    assert.deepEqual([first.total, first.typedAll], [100, true]);
    assert.deepEqual([both.lines.length, both.typedAll, finishedScore(both)], [2, true, .75]);
    assert.equal(partsOf(score, [{from: 12, to: 12}]).typedAll, false);
    assert.equal(partsOf(score, [{from: 40, to: 41}]).typedAll, false, 'no lines, nothing finished');
});
