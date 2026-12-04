/** Display-only Python and recorded runs for the Largest Rectangle in Histogram scene: one algorithm version per step. */
import { recorder, lineIn } from './algorithms.js';

/**
 * The bars every step runs on. The largest rectangle is 15: height 5 over bars 3..5. Bar 6 (height 2) pops three bars
 * off the stack at once, and the 0 at the end pops three more.
 */
export const BARS = [2, 1, 3, 6, 5, 6, 2, 3];

/** An independent reference: for every height v, the longest run of bars at least v tall, times v. */
export function largestReference(heights: number[]): number {
    let best = 0;
    for (const v of new Set(heights)) {
        let run = 0;
        for (const h of heights) { run = h >= v ? run + 1 : 0; best = Math.max(best, run * v); }
    }
    return best;
}
/** The largest rectangle as bars lo..hi at height h: the first one found by the final version. */
export function bestRect(heights: number[]): { lo: number; hi: number; h: number; area: number } {
    let r = { lo: -1, hi: -1, h: 0, area: 0 };
    const stack: number[] = [];
    [...heights, 0].forEach((h, i) => {
        while (stack.length && heights[stack.at(-1)!]! >= h) {
            const k = stack.pop()!, left = stack.length ? stack.at(-1)! : -1, a = heights[k]! * (i - left - 1);
            if (a > r.area) r = { lo: left + 1, hi: i - 1, h: heights[k]!, area: a };
        }
        stack.push(i);
    });
    return r;
}
/** For every bar k, its nearest lower bar on the left (−1: none) and on the right (n: none). */
export function nearestLower(heights: number[]) {
    const n = heights.length;
    const left = heights.map((h, k) => { let l = k - 1; while (l >= 0 && heights[l]! >= h) l--; return l; });
    const right = heights.map((h, k) => { let r = k + 1; while (r < n && heights[r]! >= h) r++; return r; });
    return { left, right };
}
/** The line holding `text`, first after the line holding `after`. */
const lineAfter = (source: string, after: string, text: string): number => {
    const lines = source.split('\n'), from = lines.findIndex(l => l.includes(after));
    const i = lines.findIndex((l, k) => k > from && l.includes(text));
    if (from < 0 || i < 0) throw new Error(`no line holds ${JSON.stringify(text)} after ${JSON.stringify(after)}`);
    return i + 1;
};
const plural = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
const span = (lo: number, hi: number) => (lo === hi ? `bar ${lo}` : `bars ${lo}..${hi}`);
const Span = (lo: number, hi: number) => (lo === hi ? `Bar ${lo}` : `Bars ${lo}..${hi}`);
/** A number as the frames print it: a true minus sign, and brackets when it is subtracted. */
const neg = (x: number) => (x < 0 ? `(−${-x})` : `${x}`);

// ── Prep: the area of the rectangle over bars i..j ──

export const AREA_SOURCE = `def area(heights, i, j):
    low = min(heights[i:j + 1])  # the lowest bar from i to j
    return (j - i + 1) * low  # as wide as the bars, as tall as the lowest`;

/** One decision per call. Per frame: heights, i and j (−1), low (−1), rlo/rhi/rh (the rectangle; −1 unset), and texts. */
export function areaTrace(heights: number[], calls: [number, number][]) {
    const L = lineIn(AREA_SOURCE);
    const v = { heights, i: -1, j: -1, low: -1, rlo: -1, rhi: -1, rh: -1, callText: 'call: —', lowText: 'low: —', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([i, j], c) => {
        const last = c === calls.length - 1, w = j - i + 1, low = Math.min(...heights.slice(i, j + 1)), at = i + heights.slice(i, j + 1).indexOf(low);
        Object.assign(v, { i, j, low: -1, rlo: -1, rhi: -1, rh: -1, callText: `call ${c + 1} of ${calls.length}: area(heights, ${i}, ${j})`, lowText: 'low: —', outText: 'returns: —' });
        emit(L('def area('), c === 0 ? `One decision per call, and no search: how big is the largest rectangle that covers ${span(i, j)} from side to side? The bars are ${heights.slice(i, j + 1).join(', ')} tall.`
            : `A new call: ${span(i, j)}, ${heights.slice(i, j + 1).join(', ')} tall.`);
        v.low = low; v.lowText = `low = min(${heights.slice(i, j + 1).join(', ')}) = ${low}`;
        emit(L('low = min('), `A rectangle over all ${w} bars can be no taller than the lowest of them: bar ${at}, ${low} tall. Any taller and it would stick out over bar ${at}.`);
        Object.assign(v, { rlo: i, rhi: j, rh: low, outText: `returns ${w} × ${low} = ${w * low}` });
        const said = `The rectangle is ${w} wide and ${low} tall: ${w * low}.`;
        emit(L('return (j - i + 1) * low'), last ? `${said} One low bar inside the span pulls the whole rectangle down. The whole rule: the largest rectangle over bars i..j is (j − i + 1) × the lowest of them. The answer is the largest of these over every span; every version below finds it, and they differ only in how.` : said, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Base solution: every span, its lowest bar found from scratch. O(n³) ──

export const BRUTE_SOURCE = `def largest_brute(heights):
    n = len(heights)
    best = 0
    for i in range(n):
        for j in range(i, n):
            low = heights[i]
            for k in range(i, j + 1):  # the lowest bar from i to j
                low = min(low, heights[k])
            best = max(best, (j - i + 1) * low)
    return best`;

/** The best rectangle so far, for the frames: bestLo, bestHi, bestH (−1 unset), best. */
const bestOf = () => ({ best: 0, bestLo: -1, bestHi: -1, bestH: -1 });
type Best = ReturnType<typeof bestOf>;
const better = (v: Best, lo: number, hi: number, h: number) => {
    const a = (hi - lo + 1) * h;
    if (a > v.best) Object.assign(v, { best: a, bestLo: lo, bestHi: hi, bestH: h });
    return a;
};
const bestText = (v: Best) => (v.bestLo < 0 ? `best = ${v.best}` : `best = ${v.best} (${span(v.bestLo, v.bestHi)}, height ${v.bestH})`);

/**
 * Per frame: heights, read (how many times each bar was read), i, j (−1 unset), low (−1), rlo/rhi/rh (the rectangle
 * being measured; −1), best and its rectangle, reads, pairs, and label texts.
 */
export function bruteTrace(heights: number[]) {
    const L = lineIn(BRUTE_SOURCE), n = heights.length;
    const v = { heights, read: heights.map(() => 0), i: -1, j: -1, low: -1, rlo: -1, rhi: -1, rh: -1, ...bestOf(), reads: 0, pairs: 0,
        iText: 'i: —', rectText: 'rectangle: —', bestText: 'best = 0', readsText: 'bars read = 0' };
    const { trace, emit } = recorder(v);
    emit(L('def largest_brute('), `The bars are ${heights.join(', ')} tall, each one unit wide. What is the largest rectangle that fits inside them? The plainest correct idea: try every span of bars i..j, find its lowest bar by reading them all, and keep the largest area.`);
    emit(L('best = 0'), 'No rectangle measured yet.');
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, j: -1, low: -1, rlo: -1, rhi: -1, rh: -1, iText: `i = ${i} (height ${heights[i]})`, rectText: 'rectangle: —' });
        emit(L('for i in range(n)'), `Spans that start at bar ${i}: ${n - i} of them, ending at bars ${i}..${n - 1}.`);
        for (let j = i; j < n; j++) {
            const w = j - i + 1, low = Math.min(...heights.slice(i, j + 1));
            for (let k = i; k <= j; k++) v.read[k]!++;
            v.reads += w; v.pairs++;
            Object.assign(v, { j, low, rlo: i, rhi: j, rh: -1, readsText: `bars read = ${v.reads}`, rectText: `${span(i, j)}: lowest ${low}` });
            emit(L('low = min(low, heights[k])'), `${Span(i, j)}: read ${plural(w, 'bar')} from scratch${w > 1 ? `, though ${plural(w - 1, 'of them was', 'of them were')} read for the span before` : ''}. The lowest is ${low}.`);
            const old = v.best, a = better(v, i, j, low); v.rh = low;
            Object.assign(v, { rectText: `${span(i, j)}: ${w} × ${low} = ${a}`, bestText: bestText(v) });
            emit(L('best = max(best, (j - i + 1) * low)'), `A rectangle ${w} wide and ${low} tall: ${a}. ${a > old ? `The largest so far (it was ${old}).` : `Not more than ${old}.`}`);
        }
    }
    Object.assign(v, { i: -1, j: -1, low: -1, rlo: v.bestLo, rhi: v.bestHi, rh: v.bestH, iText: 'i: —', rectText: `largest: ${span(v.bestLo, v.bestHi)}, height ${v.bestH}` });
    emit(L('return best'), `${v.best}: the rectangle ${v.bestH} tall over ${span(v.bestLo, v.bestHi)}. Why it is right: every rectangle stands on some span of bars, is at most as tall as the lowest bar of it, and every span was measured that way. Cost: ${v.pairs} spans and ${v.reads} bar reads for ${n} bars: each span's lowest bar is found from scratch, though the span one shorter was just read (the row "read" counts each bar's reads). That is O(n³) time, and O(1) extra space.`, 'Done');
    return trace;
}

// ── Leap 1: the span i..j+1 is the span i..j and one bar more, so keep a running minimum. O(n²) ──

export const RUNNING_MIN_SOURCE = `def largest_running_min(heights):
    n = len(heights)
    best = 0
    for i in range(n):
        low = heights[i]
        for j in range(i, n):
            low = min(low, heights[j])  # the lowest bar from i to j
            best = max(best, (j - i + 1) * low)
    return best`;

/** Per frame: heights, i, j, low (−1), rlo/rhi/rh, best and its rectangle, steps, texts. */
export function runningMinTrace(heights: number[]) {
    const L = lineIn(RUNNING_MIN_SOURCE), n = heights.length, top = L('def largest_running_min('), base = bruteTrace(heights).at(-1)!;
    const v = { heights, i: -1, j: -1, low: -1, rlo: -1, rhi: -1, rh: -1, ...bestOf(), steps: 0,
        keyText: 'key point: —', iText: 'i: —', lowText: 'low: —', bestText: 'best = 0', stepsText: 'spans = 0' };
    const { trace, emit } = recorder(v);
    emit(top, `The base solution read ${base.reads} bars for ${base.pairs} spans. Before any new code, look at two spans in a row: bars 2..4 and bars 2..5. The second is the first with one bar more.`);
    emit(top, 'The question for this leap: The lowest bar of i..j + 1 is looked for from scratch, right after the lowest bar of i..j was found. Is any of that work new?');
    v.keyText = 'key point: one span contains the other';
    emit(top, 'Key point 1: only one bar is new. The lowest bar of i..j + 1 is the lower of two things: the lowest bar of i..j (already found), and bar j + 1.');
    v.keyText = 'key point: low = min(low, heights[j])';
    emit(top, 'Key point 2: so keep the lowest bar as j moves right, in one number: low = min(low, heights[j]). The innermost loop goes; each span costs one read.');
    v.keyText = 'key point: the rule is unchanged';
    emit(top, 'Key point 3: every span is still measured, with the same rule, (j − i + 1) × the lowest bar. Only the way the lowest bar is found has changed.');
    emit(L('best = 0'), 'No rectangle measured yet.');
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, j: -1, low: heights[i]!, rlo: -1, rhi: -1, rh: -1, iText: `i = ${i}`, lowText: `low = ${heights[i]}` });
        emit(L('low = heights[i]'), `Spans that start at bar ${i}. The lowest bar so far is bar ${i} itself, ${heights[i]} tall.`);
        for (let j = i; j < n; j++) {
            const old = v.low, oldBest = v.best; v.low = Math.min(old, heights[j]!); v.steps++;
            const a = better(v, i, j, v.low);
            Object.assign(v, { j, rlo: i, rhi: j, rh: v.low, lowText: `low = min(${old}, ${heights[j]}) = ${v.low}`, bestText: bestText(v), stepsText: `spans = ${v.steps}` });
            const why = j === i ? 'One bar.' : heights[j]! < old ? `Bar ${j} (${heights[j]}) is lower: low falls to ${v.low}.` : `Bar ${j} (${heights[j]}) is not lower: low stays ${old}. One read, not ${j - i + 1}.`;
            emit(L('best = max(best, (j - i + 1) * low)'), `${why} ${Span(i, j)}: ${j - i + 1} × ${v.low} = ${a}.${a > oldBest ? ' The largest so far.' : ''}`);
        }
    }
    Object.assign(v, { i: -1, j: -1, rlo: v.bestLo, rhi: v.bestHi, rh: v.bestH, iText: 'i: —', keyText: 'key point: O(n²) time, O(1) space' });
    emit(L('return best'), `${v.best}, as before: ${span(v.bestLo, v.bestHi)}, ${v.bestH} tall. Why it is right: low is exactly the lowest bar of i..j each time, so every span gets the same area as before. Cost: ${v.steps} spans, one read each, where the base solution read ${base.reads} bars. O(n²) time, O(1) space. Every span is still tried, and there are n(n + 1)/2 of them.`, 'Done');
    return trace;
}

// ── Leap 2: the largest rectangle is as tall as one of its bars, so try each bar as the lowest. Still O(n²) worst case ──

export const BY_BAR_SOURCE = `def largest_by_bar(heights):
    n = len(heights)
    best = 0
    for k in range(n):  # bar k is the lowest bar of the rectangle
        left = k - 1
        while left >= 0 and heights[left] >= heights[k]:
            left -= 1  # left ends on the nearest lower bar (or -1)
        right = k + 1
        while right < n and heights[right] >= heights[k]:
            right += 1  # right ends on the nearest lower bar (or n)
        best = max(best, heights[k] * (right - left - 1))
    return best`;

/** Per frame: heights, area (bar k's rectangle; −1 not yet), k, left, right (−9: unset), side (0 left, 1 right, −1), rlo/rhi/rh, best…, steps, texts. */
export function byBarTrace(heights: number[]) {
    const L = lineIn(BY_BAR_SOURCE), n = heights.length, top = L('def largest_by_bar('), prev = runningMinTrace(heights).at(-1)!;
    const U = -9;
    const v = { heights, area: heights.map(() => -1), k: -1, left: U, right: U, side: -1, rlo: -1, rhi: -1, rh: -1, ...bestOf(), steps: 0,
        keyText: 'key point: —', kText: 'k: —', scanText: 'nearest lower: —', bestText: 'best = 0', stepsText: 'bars passed = 0' };
    const { trace, emit } = recorder(v);
    emit(top, `The last version tried all ${prev.steps} spans. Look at the largest rectangle it found: ${span(prev.bestLo as number, prev.bestHi as number)}, ${prev.bestH} tall. Which bar sets its height? And what stops it from being wider?`);
    emit(top, 'The question for this leap: Most spans cannot hold the largest rectangle. Which spans could, and how many are there?');
    v.keyText = 'key point: as tall as its lowest bar';
    const lo = prev.bestLo as number, hi = prev.bestHi as number, kb = lo + heights.slice(lo, hi + 1).indexOf(prev.bestH as number);
    emit(top, `Key point 1: the largest rectangle is as tall as its lowest bar, bar k say (here bar ${kb}, ${prev.bestH} tall). If it were lower than every bar it covers, it could be raised.`);
    v.keyText = 'key point: as wide as it can be';
    emit(top, 'Key point 2: and it is as wide as that height allows: it runs from just after the nearest bar LOWER than k on the left, to just before the nearest lower bar on the right. If it stopped sooner, it could be widened.');
    v.keyText = 'key point: one rectangle per bar';
    emit(top, `Key point 3: so only ${n} rectangles can be the largest, one per bar: heights[k] × (right − left − 1), where left and right are k's nearest lower bars. Find them by walking out from k.`);
    emit(L('best = 0'), 'No rectangle measured yet.');
    for (let k = 0; k < n; k++) {
        const h = heights[k]!;
        Object.assign(v, { k, left: k - 1, right: U, side: 0, rlo: -1, rhi: -1, rh: -1, kText: `k = ${k} (height ${h})`, scanText: 'nearest lower: —' });
        emit(L('left = k - 1'), `Bar ${k}, ${h} tall, as the lowest bar of a rectangle. How far can it reach? Walk left first.`);
        while (v.left >= 0 && heights[v.left]! >= h) {
            v.left--; v.steps++; v.stepsText = `bars passed = ${v.steps}`;
            emit(L('left -= 1'), `Bar ${v.left + 1} (${heights[v.left + 1]}) is at least ${h} tall: the rectangle can cover it. Walk on.`);
        }
        v.scanText = `nearest lower left: ${v.left}`;
        emit(L('while left >= 0 and heights[left] >= heights[k]'), v.left < 0 ? `No bar on the left is lower than ${h}: the rectangle reaches bar 0. left = −1.` : `Bar ${v.left} (${heights[v.left]}) is lower than ${h}: the rectangle stops just after it. left = ${v.left}.`);
        Object.assign(v, { right: k + 1, side: 1 });
        emit(L('right = k + 1'), 'Now walk right.');
        while (v.right < n && heights[v.right]! >= h) {
            v.right++; v.steps++; v.stepsText = `bars passed = ${v.steps}`;
            emit(L('right += 1'), `Bar ${v.right - 1} (${heights[v.right - 1]}) is at least ${h} tall. Walk on.`);
        }
        v.scanText = `nearest lower: left ${v.left}, right ${v.right}`;
        emit(L('while right < n and heights[right] >= heights[k]'), v.right >= n ? `No bar on the right is lower than ${h}: the rectangle reaches bar ${n - 1}. right = ${n}.` : `Bar ${v.right} (${heights[v.right]}) is lower than ${h}: the rectangle stops just before it. right = ${v.right}.`);
        const w = v.right - v.left - 1, oldBest = v.best, a = better(v, v.left + 1, v.right - 1, h);
        v.area[k] = a;
        Object.assign(v, { side: -1, rlo: v.left + 1, rhi: v.right - 1, rh: h, bestText: bestText(v) });
        emit(L('best = max(best, heights[k] * (right - left - 1))'), `Bar ${k}'s rectangle: ${span(v.left + 1, v.right - 1)}, ${w} wide and ${h} tall: ${h} × (${v.right} − ${neg(v.left)} − 1) = ${a}.${a > oldBest ? ' The largest so far.' : ''}`);
    }
    Object.assign(v, { k: -1, left: U, right: U, rlo: v.bestLo, rhi: v.bestHi, rh: v.bestH, kText: 'k: —', keyText: 'key point: n rectangles, but the walks repeat' });
    emit(L('return best'), `${v.best}, as before. Why it is right: the largest rectangle is one of the ${n} rectangles measured, the one for its own lowest bar. Cost: ${n} rectangles, and the walks passed ${v.steps} bars. On these bars that is fewer than ${prev.steps} spans; but on bars that rise all the way, every walk to the right runs to the end: still O(n²) in the worst case. O(1) space.`, 'Done');
    return trace;
}

// ── Leap 3: a stack of bars finds every nearest lower bar in one pass. O(n) time, O(n) space ──

export const TWO_STACKS_SOURCE = `def largest_two_stacks(heights):
    n = len(heights)
    left = [-1] * n  # left[k]: the nearest lower bar left of k (-1: none)
    stack = []  # bars that may still be someone's nearest lower bar
    for k in range(n):
        while stack and heights[stack[-1]] >= heights[k]:
            stack.pop()  # never the nearest lower bar of k, or of anything after k
        left[k] = stack[-1] if stack else -1
        stack.append(k)
    right = [n] * n  # right[k]: the nearest lower bar right of k (n: none)
    stack = []
    for k in range(n - 1, -1, -1):
        while stack and heights[stack[-1]] >= heights[k]:
            stack.pop()
        right[k] = stack[-1] if stack else n
        stack.append(k)
    best = 0
    for k in range(n):
        best = max(best, heights[k] * (right[k] - left[k] - 1))
    return best`;

/**
 * Per frame: heights, left and right (the tables as the code holds them), lset and rset (how many entries of each are
 * filled, from the left and from the right), stack (bar indices, bottom first), inStack (1 per bar on it), k, phase
 * (0 left pass, 1 right pass, 2 areas, −1), area (−1), rlo/rhi/rh, best…, pushes, pops, texts.
 */
export function twoStacksTrace(heights: number[]) {
    const S = TWO_STACKS_SOURCE, L = lineIn(S), n = heights.length, top = L('def largest_two_stacks('), prev = byBarTrace(heights).at(-1)!;
    const v = { heights, left: heights.map(() => -1), right: heights.map(() => n), lset: 0, rset: 0, stack: [] as number[], inStack: heights.map(() => 0), k: -1, phase: -1,
        area: heights.map(() => -1), rlo: -1, rhi: -1, rh: -1, ...bestOf(), pushes: 0, pops: 0,
        keyText: 'key point: —', kText: 'k: —', stackText: 'stack: —', stepText: 'step: —', bestText: 'best = 0', opsText: 'pushes = 0, pops = 0' };
    const { trace, emit } = recorder(v);
    const sync = () => { v.inStack = heights.map((_, x) => (v.stack.includes(x) ? 1 : 0)); v.stackText = `stack = [${v.stack.join(', ')}]`; v.opsText = `pushes = ${v.pushes}, pops = ${v.pops}`; };
    const pass = (side: 0 | 1) => {
        const ks = side === 0 ? [...Array(n).keys()] : [...Array(n).keys()].reverse(), after = side === 0 ? 'left = [-1] * n' : 'right = [n] * n';
        const word = side === 0 ? 'left' : 'right', ahead = side === 0 ? 'right' : 'left', none = side === 0 ? -1 : n;
        for (const k of ks) {
            const h = heights[k]!; v.k = k;
            v.stepText = `k = ${k} (height ${h})`; v.kText = `k = ${k}`;
            while (v.stack.length && heights[v.stack.at(-1)!]! >= h) {
                const p = v.stack.pop()!; v.pops++; sync();
                emit(lineAfter(S, after, 'stack.pop()'), `Bar ${p} (${heights[p]}) is not lower than bar ${k} (${h}), so it is not bar ${k}'s nearest lower bar. Nor can it be for any bar further ${ahead}: bar ${k} is nearer to them, and at least as low. Pop it.`);
            }
            const got = v.stack.length ? v.stack.at(-1)! : none;
            if (side === 0) { v.left[k] = got; v.lset++; } else { v.right[k] = got; v.rset++; }
            v.stepText = `${word}[${k}] = ${got}`;
            emit(lineAfter(S, after, `${word}[k] = stack[-1]`), got === none ? `The stack is empty: no bar on the ${word} of bar ${k} is lower than ${h}. ${word}[${k}] = ${none < 0 ? '−1' : none}.` : `The top of the stack, bar ${got} (${heights[got]}), is lower than ${h}, and it is the nearest such bar: ${word}[${k}] = ${got}.`);
            v.stack.push(k); v.pushes++; sync();
            emit(lineAfter(S, after, 'stack.append(k)'), `Push bar ${k}: it may be the nearest lower bar of a bar further ${ahead}. The stack rises from bottom to top: [${v.stack.map(x => heights[x]).join(', ')}] tall.`);
        }
    };
    // The bar whose walk to the left passed the most bars.
    const { left: nl } = nearestLower(heights), far = heights.reduce((b, _, k) => (k - nl[k]! > b - nl[b]! ? k : b), 0);
    const passed = Array.from({ length: far - nl[far]! - 1 }, (_, x) => far - 1 - x);
    emit(top, `The last version walked out from every bar and passed ${prev.steps} bars in all. Look at bar ${far}'s walk to the left: it passed ${passed.length ? `bars ${passed.join(', ')}` : 'no bars'} to stop on ${nl[far]! < 0 ? 'the left end' : `bar ${nl[far]}`}. Every bar after ${far} that walks left meets bar ${far} first.`);
    emit(top, 'The question for this leap: When a lower bar arrives, some earlier bars can never again be the nearest lower bar of anything to its right. Which ones, and what does that leave to keep?');
    v.keyText = 'key point: a lower, nearer bar hides the taller ones';
    emit(top, 'Key point 1: when bar k arrives, every earlier bar at least as tall as bar k is useless from then on: for any bar after k, bar k is nearer, and at least as low. Those bars can be dropped.');
    v.keyText = 'key point: what is left rises';
    emit(top, 'Key point 2: what is left, read from left to right, rises: each kept bar is lower than every bar after it. So keep them on a stack: pop from the top while the top is not lower than bar k; the top that is left is bar k\'s nearest lower bar. Then push k.');
    v.keyText = 'key point: each bar pushed once, popped once';
    emit(top, 'Key point 3: each bar is pushed once and popped at most once, so the whole pass is O(n). Run it from the left for left[], and from the right for right[]; then each bar\'s rectangle is one lookup.');
    v.phase = 0;
    emit(L('stack = []  # bars'), 'The pass from the left. left[] starts as −1 everywhere: "no lower bar".');
    pass(0);
    Object.assign(v, { phase: 1, stack: [], k: -1, kText: 'k: —' }); sync();
    emit(L('right = [n] * n'), `left[] is full: [${v.left.join(', ')}]. Now the same from the right, with an empty stack. right[] starts as ${n} everywhere: "no lower bar".`);
    pass(1);
    Object.assign(v, { phase: 2, stack: [], stepText: 'step: —' }); sync();
    emit(L('best = 0'), `right[] is full: [${v.right.join(', ')}]. Every bar's rectangle is now a lookup.`);
    for (let k = 0; k < n; k++) {
        const w = v.right[k]! - v.left[k]! - 1, oldBest = v.best, a = better(v, v.left[k]! + 1, v.right[k]! - 1, heights[k]!);
        v.area[k] = a;
        Object.assign(v, { k, rlo: v.left[k]! + 1, rhi: v.right[k]! - 1, rh: heights[k]!, kText: `k = ${k}`, stepText: `${heights[k]} × (${v.right[k]} − ${neg(v.left[k]!)} − 1) = ${a}`, bestText: bestText(v) });
        emit(L('best = max(best, heights[k] * (right[k] - left[k] - 1))'), `Bar ${k}: ${span(v.left[k]! + 1, v.right[k]! - 1)}, ${w} wide, ${heights[k]} tall: ${a}.${a > oldBest ? ' The largest so far.' : ''}`);
    }
    Object.assign(v, { k: -1, rlo: v.bestLo, rhi: v.bestHi, rh: v.bestH, kText: 'k: —', keyText: 'key point: O(n) time, O(n) space' });
    emit(L('return best'), `${v.best}, as before. Why it is right: left[k] and right[k] are exactly the bars the walks stopped on, and the rectangles are the same ${n}. Cost: ${v.pushes} pushes and ${v.pops} pops over both passes, never more than 2n each: O(n) time. The price: two tables and a stack, O(n) space.`, 'Done');
    return trace;
}

// ── Leap 4: the pop itself tells both ends. One pass, one stack. O(n) time, O(n) space ──

export const ONE_STACK_SOURCE = `def largest_one_stack(heights):
    stack = []  # bars whose right end is not found yet; heights rise from bottom to top
    best = 0
    for i, h in enumerate(heights + [0]):  # the 0 at the end empties the stack
        while stack and heights[stack[-1]] >= h:
            k = stack.pop()  # bar i ends k's rectangle on the right
            left = stack[-1] if stack else -1  # and the bar below k ends it on the left
            best = max(best, heights[k] * (i - left - 1))
        stack.append(i)
    return best`;

/** Per frame: heights, stack, inStack, i (n: the sentinel), k (the popped bar; −1), area (−1), rlo/rhi/rh, best…, pushes, pops, texts. */
export function oneStackTrace(heights: number[]) {
    const L = lineIn(ONE_STACK_SOURCE), n = heights.length, top = L('def largest_one_stack('), prev = twoStacksTrace(heights).at(-1)!;
    const v = { heights, stack: [] as number[], inStack: heights.map(() => 0), i: -1, k: -1, area: heights.map(() => -1), rlo: -1, rhi: -1, rh: -1, ...bestOf(), pushes: 0, pops: 0,
        keyText: 'key point: —', iText: 'i: —', stackText: 'stack = []', popText: 'pop: —', bestText: 'best = 0', opsText: 'pushes = 0, pops = 0' };
    const { trace, emit } = recorder(v);
    const sync = () => { v.inStack = heights.map((_, x) => (v.stack.includes(x) ? 1 : 0)); v.stackText = `stack = [${v.stack.join(', ')}]`; v.opsText = `pushes = ${v.pushes}, pops = ${v.pops}`; };
    emit(top, `The last version made two passes, each with its own stack, and kept two tables: ${prev.pushes} pushes and ${prev.pops} pops. Look at the pass from the left: what does it know at the moment it pops a bar?`);
    emit(top, 'The question for this leap: When bar i pops bar k off the stack, what has just been learned about bar k?');
    v.keyText = 'key point: the popper is the right end';
    emit(top, 'Key point 1: bar i is lower than bar k, and every bar between them is at least as tall as k (lower ones would have popped k already). So bar i is k\'s nearest lower bar on the right: its right end.');
    v.keyText = 'key point: the bar below is the left end';
    emit(top, 'Key point 2: the bar under k on the stack is k\'s nearest lower bar on the left, as in the last version. So at the pop both ends are known, and k\'s rectangle, heights[k] × (i − left − 1), can be measured right there. No tables.');
    v.keyText = 'key point: a 0 at the end empties the stack';
    emit(top, 'Key point 3: bars still on the stack at the end have no lower bar on the right. A bar of height 0 after the last one pops them all, with right end n. (With equal heights, a bar can be popped by one as tall as itself; its rectangle is then too narrow, but the bar that popped it has the same height and gets the full width later.)');
    emit(L('best = 0'), 'An empty stack; no rectangle measured yet.');
    const all = [...heights, 0];
    all.forEach((h, i) => {
        Object.assign(v, { i, k: -1, rlo: -1, rhi: -1, rh: -1, iText: i < n ? `i = ${i} (height ${h})` : `i = ${n} (the 0 at the end)`, popText: 'pop: —' });
        emit(L('for i, h in enumerate'), i < n ? `Bar ${i}, ${h} tall, arrives. ${v.stack.length && heights[v.stack.at(-1)!]! >= h ? `The top of the stack, bar ${v.stack.at(-1)} (${heights[v.stack.at(-1)!]}), is not lower: it ends here.` : v.stack.length ? `The top of the stack, bar ${v.stack.at(-1)} (${heights[v.stack.at(-1)!]}), is lower: nothing ends here.` : 'The stack is empty.'}`
            : `The 0 after the last bar arrives. Every bar still on the stack, [${v.stack.join(', ')}], ends here.`);
        while (v.stack.length && heights[v.stack.at(-1)!]! >= h) {
            const k = v.stack.pop()!, left = v.stack.length ? v.stack.at(-1)! : -1; v.pops++; v.k = k; sync();
            v.popText = `pop ${k}: left ${left}, right ${i}`;
            emit(L('k = stack.pop()'), `Pop bar ${k} (${heights[k]}). Bar ${i}${i < n ? ` (${h})` : ', the 0,'} is its nearest lower bar on the right; ${left < 0 ? 'the stack is now empty, so nothing on the left is lower: left = −1.' : `the bar now on top, bar ${left} (${heights[left]}), is its nearest lower bar on the left.`}`);
            const oldBest = v.best, a = better(v, left + 1, i - 1, heights[k]!); v.area[k] = a;
            Object.assign(v, { rlo: left + 1, rhi: i - 1, rh: heights[k]!, popText: `bar ${k}: ${heights[k]} × (${i} − ${neg(left)} − 1) = ${a}`, bestText: bestText(v) });
            emit(L('best = max(best, heights[k] * (i - left - 1))'), `Bar ${k}'s rectangle: ${span(left + 1, i - 1)}, ${i - left - 1} wide, ${heights[k]} tall: ${a}.${a > oldBest ? ' The largest so far.' : ''}`);
        }
        if (i < n) {
            v.stack.push(i); v.pushes++; v.k = -1; sync();
            emit(L('stack.append(i)'), `Push bar ${i}. Its right end is not known yet. The stack rises: [${v.stack.map(x => heights[x]).join(', ')}] tall.`);
        }
    });
    Object.assign(v, { i: -1, k: -1, rlo: v.bestLo, rhi: v.bestHi, rh: v.bestH, iText: 'i: —', popText: 'pop: —', keyText: 'key point: O(n) time, O(n) space' });
    emit(L('return best'), `${v.best}, as before: ${span(v.bestLo, v.bestHi)}, ${v.bestH} tall. Why it is right: every bar is popped exactly once, and at its pop both of its nearest lower bars are known, so each of the ${n} rectangles is measured once. Cost: ${v.pushes} pushes and ${v.pops} pops in one pass: O(n) time. Space: the stack, O(n) when the bars rise all the way.`, 'Done');
    return trace;
}

// ── Compare and reflect ──

/** The base solution's bar reads and the final version's stack operations. */
export const histCost = (heights: number[]) => {
    const b = bruteTrace(heights).at(-1)!, f = oneStackTrace(heights).at(-1)!;
    return { reads: b.reads as number, pairs: b.pairs as number, ops: (f.pushes as number) + (f.pops as number) };
};

/** Every list of 0..maxLen bars from 0..maxHeight: whether all five versions agree with the reference on each. */
export function histAgreement(maxLen: number, maxHeight: number) {
    let arrays = 0, agree = 0;
    const walk = (heights: number[]) => {
        arrays++;
        const want = largestReference(heights);
        const got = [bruteTrace(heights), runningMinTrace(heights), byBarTrace(heights), twoStacksTrace(heights), oneStackTrace(heights)].map(t => t.at(-1)!.best);
        if (got.every(x => x === want)) agree++;
        if (heights.length < maxLen) for (let x = 0; x <= maxHeight; x++) walk([...heights, x]);
    };
    walk([]);
    return { arrays, agree };
}

/** Per frame: heights, area (every bar's rectangle), rlo/rhi/rh (the largest), and label texts. One frame per point to compare or reflect on. */
export function histReflectTrace(heights: number[], tested: { arrays: number; agree: number }) {
    const c = histCost(heights), r = bestRect(heights), { left, right } = nearestLower(heights);
    const v = { heights, area: heights.map((h, k) => h * (right[k]! - left[k]! - 1)), rlo: r.lo, rhi: r.hi, rh: r.h,
        baseText: `every span: ${c.reads} bar reads, O(n³) time`, midText: 'running min: O(n²); one rectangle per bar: O(n²) worst', finalText: `one stack: ${c.ops} pushes and pops, O(n) time, O(n) space`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same bars: every span and the one stack both find ${r.area}, the rectangle ${r.h} tall over ${span(r.lo, r.hi)}. The base solution read ${c.reads} bars for ${c.pairs} spans; the stack made ${c.ops} pushes and pops.`);
    emit(1, `Not only on these bars: all five versions were run on every list of up to 6 bars from 0 to 3 tall (${tested.arrays} lists) when this lesson was built, and they agreed with an independent count on ${tested.agree === tested.arrays ? 'every one' : `${tested.agree} of them`}.`);
    const asks = ['Why could the lowest bar of i..j + 1 be found with one read, once the lowest bar of i..j was known?',
        'Why must the largest rectangle be as tall as one of its bars, and as wide as that bar\'s nearest lower bars allow? What did that do to the number of rectangles worth measuring?',
        'Why can a bar popped off the stack never be the nearest lower bar of anything later? Why does that make the pass O(n)?',
        'In the one-pass version, why does the pop tell you both ends of the popped bar\'s rectangle? What would go wrong without the 0 at the end?',
        'Trapping Rain Water can also be solved with a stack, of bars waiting for a TALLER bar on their right. Compare it with this stack of bars waiting for a LOWER one. Name another problem where a stack of waiting items finds each one\'s nearest smaller or larger neighbour.'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
