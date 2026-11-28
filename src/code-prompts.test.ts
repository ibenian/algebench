import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODE_PROMPTS, enclosingFunction, codePromptMessage, explainPrompt, execNodePrompt, repeatedCallsPrompt } from '/code-prompts.js';

/** A preset by its label: the list grows, so tests name the one they mean instead of counting to it. */
const preset = (label: string) => { const found = CODE_PROMPTS.find(p => p.label === label);assert.ok(found, label);return found!; };
const GIST = preset('Explain the gist of this code'), WHAT_FOR = preset("What's this line for?"), SHARE = preset("This line's share of the complexity");

const SOURCE = `def subsets(nums):
    out, path = [], []

    def backtrack(start):
        out.append(path[:])
        for i in range(start, len(nums)):
            path.append(nums[i])
            backtrack(i + 1)
            path.pop()

    backtrack(0)
    return out`;

test('a line belongs to the nearest def above it that is indented less', () => {
    assert.deepEqual(enclosingFunction(SOURCE, 7), {name: 'backtrack', line: 4}, 'inside the loop of the inner function');
    assert.deepEqual(enclosingFunction(SOURCE, 11), {name: 'subsets', line: 1}, 'after the inner function ends');
    assert.deepEqual(enclosingFunction(SOURCE, 4), {name: 'backtrack', line: 4}, 'a def line is its own function');
    assert.deepEqual(enclosingFunction(SOURCE, 3), {name: 'subsets', line: 1}, 'a blank line');
    assert.equal(enclosingFunction('x = 1\ny = 2', 2), null, 'module level');
});

test('a prompt carries the selection, its function, waiting calls and, with nothing running, the numbered source', () => {
    const message = codePromptMessage(WHAT_FOR, {path: 'patterns/subsets.py', source: SOURCE, first: 8, last: 8,
        excerpt: '            backtrack(i + 1)', waitingCalls: [11, 8]});
    assert.ok(message.startsWith(WHAT_FOR.prompt));
    assert.match(message, /Selected: line 8, inside backtrack\(\) \(line 4\)/);
    assert.match(message, /Calls waiting to return \(call-site lines, outermost first\): 11, 8/);
    assert.doesNotMatch(message, /Executing now|Scene:|Scalar variables/, 'the chat context has the state');
    assert.match(message, / {2}8 {2}\s+backtrack\(i \+ 1\)/, 'numbered, so the tutor can cite lines');
    assert.equal(new Set(CODE_PROMPTS.map(p => p.label)).size, CODE_PROMPTS.length);
});

test('a prompt with an active block answers for that block only, the rest of the file being context', () => {
    const source = `def bfs(g):\n    return 1\n\ndef dfs(g):\n    return 2`;
    const message = codePromptMessage(SHARE, {path: 'g.py', source, first: 5, last: 5, excerpt: '    return 2',
        waitingCalls: [], active: {from: 4, to: 5}});
    assert.match(message, /Answer only for the active code: lines 4–5, dfs\(\)/);
    assert.match(message, /Active code:\n {2}4 {2}def dfs\(g\):\n {2}5 {6}return 2/);
    assert.doesNotMatch(message.split('Full source')[0]!, /def bfs/, 'the other function is only in the full source');
    assert.match(message, /Full source \(context only\):/);
    const whole = codePromptMessage(SHARE, {path: 'g.py', source, first: 1, last: 1, excerpt: 'def bfs(g):',
        waitingCalls: [], active: {from: 1, to: 5}});
    assert.doesNotMatch(whole, /Answer only/, 'a block that is the whole file needs no restriction');
});

test('without a selection a prompt is about the active code as a whole; line prompts are marked as needing one', () => {
    const source = `def bfs(g):\n    return 1\n\ndef dfs(g):\n    return 2`;
    const gist = GIST;
    const message = codePromptMessage(gist, {path: 'g.py', source, first: 0, last: 0, excerpt: '',
        waitingCalls: [], active: {from: 4, to: 5}});
    assert.doesNotMatch(message, /Selected/);
    assert.match(message, /Nothing is selected: the question is about the active code as a whole\./);
    assert.match(message, /Answer only for the active code: lines 4–5, dfs\(\)/);
    assert.ok(!gist.line, 'the gist needs no selection');
    assert.ok(CODE_PROMPTS.some(p => p.line) && CODE_PROMPTS.some(p => !p.line));
});

test('with code running, the Active Code the context carries is named, not repeated, and the file is left out', () => {
    const source = `def bfs(g):\n    return 1\n\ndef dfs(g):\n    return 2`;
    const gist = GIST;
    const message = codePromptMessage(gist, {path: 'g.py', source, first: 0, last: 0, excerpt: '',
        waitingCalls: [], active: {from: 4, to: 5}, inContext: {from: 4, to: 5}});
    assert.match(message, /Answer only for the active code: lines 4–5, dfs\(\)/);
    assert.match(message, /the Active Code in the context/);
    assert.doesNotMatch(message, /Active code:\n|Full source/);
    // An active block other than the context's (a selection elsewhere): sent, though the file still is not.
    const other = codePromptMessage(SHARE, {path: 'g.py', source, first: 2, last: 2, excerpt: '    return 1',
        waitingCalls: [], active: {from: 1, to: 2}, inContext: {from: 4, to: 5}});
    assert.match(other, /Active code:\n {2}1 {2}def bfs/);
    assert.match(other, /Selected text:\n {4}return 1/, 'a line outside the context is sent');
    assert.doesNotMatch(other, /Full source/);
});

test('a question about a line the context already lists sends the request and the line number only', () => {
    const source = `def bfs(g):\n    return 1\n\ndef dfs(g):\n    return 2`;
    const base = {path: 'g.py', source, first: 5, last: 5, excerpt: '    return 2', sections: 'lines 1–2: A\nlines 4–5: B',
        section: 'lines 4–5: B', active: {from: 4, to: 5}, inContext: {from: 4, to: 5}};
    const message = codePromptMessage(SHARE, {...base, waitingCalls: []});
    assert.equal(message, `${SHARE.prompt}\n\nSelected: line 5 of \`g.py\`, inside dfs(), in the Active Code of the context.\nIts section: lines 4–5: B`);
    assert.match(codePromptMessage(SHARE, {...base, waitingCalls: [11, 8]}), /\nCalls waiting to return \(call-site lines, outermost first\): 11, 8$/);
});

test("the tooltip's explain prompt names its subject and carries the code's note when there is one", () => {
    const withNote = explainPrompt('`h`', 'The heuristic.');
    assert.ok(withNote.line, 'it is about the selected lines');
    assert.match(withNote.prompt, /^Explain `h` in the selected code/);
    assert.match(withNote.prompt, /The code's own note about it:\nThe heuristic\.$/);
    assert.doesNotMatch(explainPrompt('lines 3–5', null).prompt, /note/);
});

test('an execution-tree node asks about that step through the code structure and its cost', () => {
    const loop = execNodePrompt({ kind: 'loop', label: 'for v in adj[u]', path: ['dfs(0)', 'for v in adj[u]'], iteration: null,
        iterations: 2, totalIterations: 3, children: 1, done: false, run: '2 calls', whole: '5 calls' });
    assert.ok(loop.line);
    assert.match(loop.prompt, /the loop `for v in adj\[u\]`, at iteration 2 of 3/);
    assert.match(loop.prompt, /dfs\(0\) → for v in adj\[u\]/);
    assert.match(loop.prompt, /complexity/);
    const call = execNodePrompt({ kind: 'call', label: 'fib(3)', path: ['fib(4)', 'fib(3)'], iteration: 2,
        iterations: 0, totalIterations: 0, children: 2, done: true, run: 'a', whole: 'b' });
    assert.match(call.prompt, /the call `fib\(3\)` \(it has returned\), which made 2 calls or loops so far, made in iteration 2/);
});

test('a node the run has not reached yet is asked about as one still to come', () => {
    const p = execNodePrompt({ kind: 'loop', label: 'for ch in word', path: ['build(words)', 'for word in words', 'for ch in word'], iteration: 4,
        iterations: 4, totalIterations: 4, children: 0, done: false, future: true, run: 'a', whole: 'b' });
    assert.match(p.prompt, /the loop `for ch in word`, which the run has not reached yet \(it will run 4 iterations\)/);
});

test('the repeated-calls alert asks for a way to compute each distinct call once', () => {
    const p = repeatedCallsPrompt([{ label: 'fib(2)', count: 2 }, { label: 'fib(1)', count: 3 }], 3, '9 calls');
    assert.ok(p.line);
    assert.match(p.prompt, /fib\(2\) ×2, fib\(1\) ×3 \(3 calls repeated; the whole run: 9 calls\)/);
    assert.match(p.prompt, /memoization/);
});

test('walk me through it end to end: a whole-code preset, offered right after the gist', () => {
    const walk = preset('Walk me through it end to end');
    assert.equal(CODE_PROMPTS.indexOf(walk), 1);
    // It is about the whole code, so it needs no selected line, and its message carries the code.
    assert.ok(!walk.line);
    const message = codePromptMessage(walk, {path: 'rate_limiter/token_bucket.pseudo', source: 'Function Allow-Request(user, now):\n    Return allowed', first: 0, last: 0, excerpt: '', waitingCalls: []});
    assert.ok(message.startsWith(walk.prompt) && message.includes('Return allowed'));
    assert.match(walk.prompt, /in the order the lines run/);
});

test('mnemonic: a whole-code preset asking for one memorable sentence, for any code, not only an algorithm', () => {
    const m = preset('Mnemonic');
    assert.ok(!m.line, 'about the active code, no selection needed');
    assert.match(m.prompt, /one-sentence mnemonic for this code/);
});

test('a selection outside the active code is what is asked about: it wins over the active code', () => {
    const source = `def bfs(g):\n    return 1\n\ndef dfs(g):\n    return 2`;
    const message = codePromptMessage(SHARE, {path: 'g.py', source, first: 1, last: 1, excerpt: 'def bfs(g):',
        waitingCalls: [], active: {from: 4, to: 5}, inContext: {from: 4, to: 5}});
    assert.doesNotMatch(message, /Answer only for the active code/);
    assert.match(message, /The selection \(line 1, bfs\(\)\) is outside the active code \(lines 4–5, dfs\(\), what runs now\): answer about the selection/);
    assert.match(message, /Selected text:\ndef bfs\(g\):/);
});

test('the question the chat shows is short: the prompt and where it points', async () => {
    const { codePromptQuestion } = await import('/code-prompts.js');
    const source = `def bfs(g):\n    return 1\n\ndef dfs(g):\n    return 2`;
    assert.equal(codePromptQuestion(SHARE, {source, first: 5, last: 5}), `${SHARE.label} · \`dfs()\`, line 5`);
    assert.equal(codePromptQuestion(SHARE, {source, first: 0, last: 0, active: {from: 4, to: 5}}), `${SHARE.label} · \`dfs()\``);
});
