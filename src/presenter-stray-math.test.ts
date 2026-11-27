// A presenter note may hold LaTeX the model wrote without $...$. strayMath finds the formula runs in such text.
import test from 'node:test';
import assert from 'node:assert/strict';

import * as mathjs from 'mathjs';

const g = globalThis as unknown as { math: typeof mathjs; window: typeof globalThis };
g.math = mathjs;
g.window ??= globalThis;

const { strayMath } = await import('/presenter-math.js');
/** A stand-in for KaTeX that shows what it was asked to set, and refuses what KaTeX would: unbalanced braces. */
const katex = { renderToString(t: string) {
    let depth = 0;
    for (const c of t) { if (c === '{') depth++;if (c === '}' && --depth < 0) throw new Error('unbalanced'); }
    if (depth) throw new Error('unbalanced');
    return `«${t}»`;
} };

test('a formula is not cut at its minus sign', () => {
    assert.equal(strayMath('overlap = \\frac{10 − 1}{10} = 0.9', katex), 'overlap «= \\frac{10 − 1}{10} = 0.9»');
    assert.equal(strayMath('overlap = \\frac{10 - 1}{10} = 0.9', katex), 'overlap «= \\frac{10 - 1}{10} = 0.9»');
});

test('words inside open braces stay in the formula; words outside stay text', () => {
    assert.equal(strayMath('so \\text{rate} = \\frac{limit}{period} tokens a second', katex), 'so «\\text{rate} = \\frac{limit}{period}» tokens «a» second');
    assert.equal(strayMath('the rate-limit is \\le 3 per user', katex), 'the rate-limit is «\\le 3» per user');
});

test("a quote escaped as in a string is set as a plain quote, not KaTeX's accent", async () => {
    const { mathHtml } = await import('/presenter-math.js');
    assert.equal(mathHtml("i = 0, \\text{text}[0] = \\text{\\'a\\'}", false, katex), "«i = 0, \\text{text}[0] = \\text{'a'}»");
});
