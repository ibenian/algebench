// The Largest Rectangle in Histogram scene of Progressive Algorithm Optimization: from every span with its lowest bar
// found from scratch to one pass with a monotonic stack, in four leaps.
import { BARS, bestRect, AREA_SOURCE, areaTrace, BRUTE_SOURCE, bruteTrace, RUNNING_MIN_SOURCE, runningMinTrace, BY_BAR_SOURCE, byBarTrace,
    TWO_STACKS_SOURCE, twoStacksTrace, ONE_STACK_SOURCE, oneStackTrace, histReflectTrace, histAgreement, histCost } from './histogram.js';
import { histogramIllustrations } from './histogram-illustrations.js';
import { LARGEST_RECTANGLE } from './histogram-plan.js';
import { LARGEST_RECTANGLE_RECIPES } from './histogram-recipes.js';
import { GOLD, TEAL, PINK, VIOLET, array, doc, docExpr, label, leapDoc, leapPrompt, lineOf, marker, scene, section } from './kit.js';
import type { Json, Col, Part } from './kit.js';

// ── Largest Rectangle in Histogram ──
export const largestRectangle = (() => {
    const plan = LARGEST_RECTANGLE, n = BARS.length, best = bestRect(BARS), c0 = histCost(BARS), tested = histAgreement(6, 3);
    const HEIGHTS_DOC = doc('heights', '`heights[i]`: how tall bar i is. Each bar is one unit wide.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    // The bars, drawn above the heights row as unit blocks, one column per index.
    const X0 = -4.5, PITCH = 1.35, HALF = 0.525, FLOOR = 1.7, DEPTH = 0.22, UNIT = 0.7, GAP = 0.07, BAR = '#6b7787';
    const rect = (x: number, y0: number, y1: number) => [[`${x - HALF}`, `${y0}`, '0'], [`${x + HALF}`, `${y0}`, '0'], [`${x + HALF}`, `${y1}`, '0'], [`${x - HALF}`, `${y1}`, '0']];
    const bars: Json[] = [
        { id: 'floor', type: 'animated_polygon', vertices: [[`${X0 - HALF}`, `${FLOOR - 0.08}`, '0'], [`${X0 + (n - 1) * PITCH + HALF}`, `${FLOOR - 0.08}`, '0'], [`${X0 + (n - 1) * PITCH + HALF}`, `${FLOOR}`, '0'], [`${X0 - HALF}`, `${FLOOR}`, '0']], color: '#7f93aa', opacity: 0.9, thickness: DEPTH },
        ...BARS.flatMap((h, k) => Array.from({ length: h }, (_, u): Json => ({ id: `bar-${k}-${u}`, type: 'animated_polygon',
            vertices: rect(X0 + k * PITCH, FLOOR + u * UNIT + GAP / 2, FLOOR + (u + 1) * UNIT - GAP / 2), color: BAR, opacity: 0.95, thickness: DEPTH }))),
    ];
    /** A rectangle over bars lo..hi, h units tall, standing on the floor: hidden while h < 0. Drawn deeper than the
     *  blocks, so it shows around the bars it covers. */
    const area = (id: string, lo: string, hi: string, h: string, color: string, opacity: number, thickness: number): Json => {
        const on = `${h} >= 0`;
        const x0 = `(${on} ? ${X0 - HALF - 0.08} + ${lo} * ${PITCH} : 0)`, x1 = `(${on} ? ${X0 + HALF + 0.08} + ${hi} * ${PITCH} : 0)`;
        const y0 = `${FLOOR}`, y1 = `(${on} ? ${FLOOR} + ${h} * ${UNIT} + 0.04 : ${FLOOR})`;
        return { id, type: 'animated_polygon', vertices: [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']], color, opacity, thickness };
    };
    /** The rectangle being measured (gold) and the largest so far (teal). */
    const rects = (c: Col, withBest = true): Json[] => [
        ...(withBest ? [area('best-rect', c('bestLo'), c('bestHi'), c('bestH'), TEAL, 0.3, 0.3)] : []),
        area('rect', c('rlo'), c('rhi'), c('rh'), GOLD, 0.45, 0.36),
    ];
    /** A violet cap on top of every bar on the stack (inStack[k] > 0). */
    const stackCaps = (c: Col): Json[] => BARS.map((h, k) => {
        const x = X0 + k * PITCH, on = `arrayAt(${c('inStack')}, ${k}) > 0`;
        const x0 = `(${on} ? ${x - HALF} : ${x})`, x1 = `(${on} ? ${x + HALF} : ${x})`, y0 = `${FLOOR + h * UNIT - 0.2}`, y1 = `${FLOOR + h * UNIT + 0.06}`;
        return { id: `cap-${k}`, type: 'animated_polygon', vertices: [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']], color: VIOLET, opacity: 0.95, thickness: 0.3 };
    });
    const heights = (rest: Json) => (c: Col) => array('heights', 'heights', [X0, 0.4, 0], c('heights'), rest);
    const onStack = (c: Col) => `arrayAt(${c('inStack')}, idx) > 0 ? '${VIOLET}' : ''`;
    const ROW2 = [X0, -1.1, 0], ROW3 = [X0, -2.6, 0], LO = [-4, -5, 0], RO = [3.5, -5, 0];
    const ILL = histogramIllustrations(BARS);
    const kb = best.lo + BARS.slice(best.lo, best.hi + 1).indexOf(best.h);

    const prep: Part = {
        id: 'prep-area', title: 'Prep: the rectangle over a span of bars', description: 'The largest rectangle over bars i..j is as wide as the span and as tall as its lowest bar.',
        source: AREA_SOURCE, file: 'prep/area.py', structure: ILL.prep, trace: areaTrace(BARS, [[best.lo - 1, best.hi], [best.lo, best.hi], [best.lo - 2, best.hi]]),
        prompt: 'A prep step: one decision per call, nothing to search. Make sure the learner sees that a rectangle over bars i..j can be no taller than the lowest of them (it would stick out over that bar), so its area is (j − i + 1) × the lowest bar; and that one low bar inside a span pulls the whole rectangle down. Ask them to predict each call\'s answer first.',
        sections: [section(AREA_SOURCE, 'ar-low', 'The lowest bar caps the height', 'def area(', 'low = min(', 'Any taller and the rectangle would stick out over the lowest bar.'),
            section(AREA_SOURCE, 'ar-out', 'Width times height', 'return (j - i + 1) * low', null, 'The span is j − i + 1 bars wide.')],
        annotations: [doc('area', '`area(heights, i, j)`: the largest rectangle that covers bars i..j, all of their width. One decision; the versions below find the largest over every span.'), HEIGHTS_DOC,
            doc('i', 'The first bar of the span.'), doc('j', 'The last bar of the span.'), doc('low', 'The lowest bar of the span: the rectangle\'s height.'),
            docExpr(AREA_SOURCE, 'return (j - i + 1) * low', '(j - i + 1)', 'The width: bars i to j inclusive, one unit each.')],
        elements: c => [
            ...bars, ...rects(c, false),
            heights({ highlightExpr: `${c('i')} >= 0 and idx >= ${c('i')} and idx <= ${c('j')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`)] })(c),
            label('call', c('callText'), LO), label('low', c('lowText'), LO), label('out', c('outText'), RO),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: every span, its lowest bar from scratch', description: 'For every span of bars i..j, read all of them for the lowest, and keep the largest width × lowest. Nothing is kept between spans.',
        source: BRUTE_SOURCE, file: 'v1_every_span.py', structure: ILL.base, trace: bruteTrace(BARS),
        prompt: 'The base solution: every span i..j, its lowest bar found by reading all of it. It is correct and O(n³). Make sure the learner understands the rule (area = width × the lowest bar of the span) and, from the "read" row, that the middle bars are read many times: each span rereads the span one shorter. Ask them to predict how many times bar 0 is read, and bar 3. Do not name running minima, nearest lower bars or stacks here: the next steps ask the learner to find them.',
        sections: [
            section(BRUTE_SOURCE, 'bf-spans', 'Every span i..j', 'def largest_brute(', 'for j in range(i, n)', 'best starts at 0; every start and every end.'),
            section(BRUTE_SOURCE, 'bf-low', 'Its lowest bar, from scratch', 'low = heights[i]', 'low = min(low, heights[k])', 'Every bar of the span is read again.'),
            section(BRUTE_SOURCE, 'bf-best', 'Keep the largest', 'best = max(best, (j - i + 1) * low)', 'return best', 'Width times the lowest bar.')],
        annotations: [doc('largest_brute', '`largest_brute(heights)`: the largest rectangle, trying every span. O(n³) time, O(1) space.'), HEIGHTS_DOC,
            doc('i', 'The first bar of the span.'), doc('j', 'The last bar of the span.'), doc('k', 'The bar the scan is reading.'), doc('low', 'The lowest bar of i..j found so far in this scan.'), doc('best', 'The largest area so far.'),
            docExpr(BRUTE_SOURCE, 'for k in range(i, j + 1)', 'range(i, j + 1)', 'Every bar from i to j, read again for every j: the scan for j + 1 repeats this one and reads one bar more.')],
        elements: c => [
            ...bars, ...rects(c),
            heights({ highlightExpr: `${c('i')} >= 0 and ${c('j')} >= 0 and idx >= ${c('i')} and idx <= ${c('j')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`)] })(c),
            // How many times each bar was read: pink once it is more than one.
            array('read', 'read', ROW2, c('read'), { color: VIOLET, highlightExpr: `arrayAt(${c('read')}, idx) > 0`, colorExpr: `arrayAt(${c('read')}, idx) > 1 ? '${PINK}' : ''` }),
            label('i', c('iText'), LO), label('rect', c('rectText'), LO), label('best', c('bestText'), RO), label('reads', c('readsText'), RO),
        ],
    };

    const runningMin: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'The lowest bar of i..j + 1 is the lower of the lowest bar of i..j and bar j + 1: carry it in one number as j moves right. O(n²).',
        source: RUNNING_MIN_SOURCE, file: 'v2_running_min.py', structure: ILL.runningMin, trace: runningMinTrace(BARS), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(RUNNING_MIN_SOURCE, 'rm-start', 'Every start i', 'def largest_running_min(', 'for i in range(n)', 'As before.'),
            section(RUNNING_MIN_SOURCE, 'rm-carry', 'Carry the lowest bar as j moves right', 'low = heights[i]', 'low = min(low, heights[j])', 'One read per span, not a scan.'),
            section(RUNNING_MIN_SOURCE, 'rm-best', 'Keep the largest', 'best = max(best, (j - i + 1) * low)', 'return best', 'The same rule as before.')],
        annotations: [doc('largest_running_min', '`largest_running_min(heights)`: every span, its lowest bar carried along. O(n²) time, O(1) space.'), HEIGHTS_DOC,
            doc('i', 'The first bar of the span.'), doc('j', 'The last bar of the span.'), doc('low', 'The lowest bar of i..j: carried from one j to the next.'), doc('best', 'The largest area so far.'),
            docExpr(RUNNING_MIN_SOURCE, 'low = min(low, heights[j])', 'min(low, heights[j])', 'Where the scan read bars i..j again, this reads ONE bar: low already covers i..j − 1.')],
        elements: c => [
            keyLabel(c), ...bars, ...rects(c),
            heights({ highlightExpr: `${c('i')} >= 0 and ${c('j')} >= 0 and idx >= ${c('i')} and idx <= ${c('j')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`)] })(c),
            label('i', c('iText'), LO), label('low', c('lowText'), LO), label('best', c('bestText'), RO), label('steps', c('stepsText'), RO),
        ],
    };

    const byBar: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'The largest rectangle is as tall as its lowest bar and reaches out to that bar\'s nearest lower bars. Measure one rectangle per bar. Still O(n²) in the worst case.',
        source: BY_BAR_SOURCE, file: 'v3_by_bar.py', structure: ILL.byBar, trace: byBarTrace(BARS), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(BY_BAR_SOURCE, 'bb-each', 'Each bar as the lowest', 'def largest_by_bar(', 'for k in range(n)', 'One rectangle per bar.'),
            section(BY_BAR_SOURCE, 'bb-left', 'Walk left to the nearest lower bar', 'left = k - 1', 'left -= 1', 'Past every bar at least as tall as bar k.'),
            section(BY_BAR_SOURCE, 'bb-right', 'Walk right to the nearest lower bar', 'right = k + 1', 'right += 1', 'The same, mirrored.'),
            section(BY_BAR_SOURCE, 'bb-best', 'Measure it', 'best = max(best, heights[k] * (right - left - 1))', 'return best', 'The bars strictly between left and right.')],
        annotations: [doc('largest_by_bar', '`largest_by_bar(heights)`: one rectangle per bar, out to its nearest lower bars. O(n²) time in the worst case, O(1) space.'), HEIGHTS_DOC,
            doc('k', 'The bar whose rectangle is measured: its lowest bar.'), doc('left', 'Walks left from k; stops on the nearest bar lower than k, or −1.'), doc('right', 'Walks right from k; stops on the nearest bar lower than k, or n.'), doc('best', 'The largest area so far.'),
            docExpr(BY_BAR_SOURCE, 'best = max(best, heights[k] * (right - left - 1))', '(right - left - 1)', 'The width: the bars strictly between the two lower bars, all at least as tall as bar k.'),
            docExpr(BY_BAR_SOURCE, 'while left >= 0 and heights[left] >= heights[k]', 'heights[left] >= heights[k]', 'At least as tall: the rectangle can cover it. A lower bar would stick into the rectangle, so the walk stops there.')],
        elements: c => [
            keyLabel(c), ...bars, ...rects(c),
            heights({ highlightExpr: `${c('k')} >= 0 and idx > ${c('left')} and idx <= (${c('right')} >= 0 ? ${c('right')} - 1 : ${c('k')})`,
                markers: [marker('k', c('k'), GOLD, `${c('k')} >= 0`), marker('left', c('left'), PINK, `${c('left')} >= 0`), marker('right', c('right'), TEAL, `${c('right')} >= 0 and ${c('right')} < ${n}`)] })(c),
            array('area', 'area', ROW2, c('area'), { color: VIOLET, highlightExpr: `arrayAt(${c('area')}, idx) >= 0`, colorExpr: `arrayAt(${c('area')}, idx) == ${c('best')} ? '${TEAL}' : ''` }),
            label('k', c('kText'), LO), label('scan', c('scanText'), LO), label('best', c('bestText'), RO), label('steps', c('stepsText'), RO),
        ],
    };

    const twoStacks: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'A bar at least as tall as a later bar is never anyone\'s nearest lower bar again. A rising stack finds every nearest lower bar in one pass; two passes fill left[] and right[]. O(n).',
        source: TWO_STACKS_SOURCE, file: 'v4_two_stacks.py', structure: ILL.twoStacks, trace: twoStacksTrace(BARS), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(TWO_STACKS_SOURCE, 'ts-left', 'Nearest lower bars on the left, by a stack', 'def largest_two_stacks(', 'stack.append(k)', 'Pop what bar k hides; the top that is left is its nearest lower bar.'),
            { id: 'ts-right', title: 'Nearest lower bars on the right, the same from the other end', from: lineOf(TWO_STACKS_SOURCE, 'right = [n] * n'), to: lineOf(TWO_STACKS_SOURCE, 'right[k] = stack[-1]') + 1, hint: 'A fresh stack, from the last bar to the first.' },
            section(TWO_STACKS_SOURCE, 'ts-best', 'Measure every bar, by lookups', 'best = 0', 'return best', 'The same rectangles as before.')],
        annotations: [doc('largest_two_stacks', '`largest_two_stacks(heights)`: nearest lower bars by a monotonic stack, then one rectangle per bar. O(n) time, O(n) space.'), HEIGHTS_DOC,
            doc('left', '`left[k]`: the nearest bar left of k that is lower than k (−1: none).'), doc('right', '`right[k]`: the nearest bar right of k that is lower than k (n: none).'),
            doc('stack', 'Bars that may still be someone\'s nearest lower bar. Their heights rise from bottom to top.'), doc('k', 'The bar being placed.'), doc('best', 'The largest area so far.'),
            docExpr(TWO_STACKS_SOURCE, 'stack.pop()  # never', 'stack.pop()', 'The popped bar is at least as tall as bar k, and bar k is nearer to everything after it: it can never be the nearest lower bar again. Each bar is popped at most once, so the pass is O(n).'),
            docExpr(TWO_STACKS_SOURCE, 'left[k] = stack[-1] if stack else -1', 'stack[-1] if stack else -1', 'What is left on top is lower than k, and every bar between it and k was hidden by a bar at least as tall as k: it is the nearest lower bar.')],
        elements: c => [
            keyLabel(c), ...bars, ...stackCaps(c), ...rects(c),
            heights({ colorExpr: onStack(c), markers: [marker('k', c('k'), GOLD, `${c('k')} >= 0`)] })(c),
            array('left', 'left', ROW2, c('left'), { color: VIOLET, highlightExpr: `idx < ${c('lset')}`, markers: [marker('k', c('k'), GOLD, `${c('phase')} == 0 or ${c('phase')} == 2`)] }),
            array('right', 'right', ROW3, c('right'), { color: VIOLET, highlightExpr: `idx >= ${n} - ${c('rset')}`, markers: [marker('k', c('k'), GOLD, `${c('phase')} >= 1`)] }),
            label('k', c('kText'), LO), label('stack', c('stackText'), LO), label('step', c('stepText'), RO), label('best', c('bestText'), RO), label('ops', c('opsText'), RO),
        ],
    };

    const oneStack: Part = {
        id: 'leap-4', title: `Leap 4: ${plan.leaps[3]!.title.toLowerCase()}`, description: 'When bar i pops bar k, i is k\'s right end and the bar under k is its left end: measure k\'s rectangle at the pop. A 0 at the end empties the stack. One pass, O(n).',
        source: ONE_STACK_SOURCE, file: 'v5_one_stack.py', structure: ILL.oneStack, trace: oneStackTrace(BARS), prompt: leapPrompt(plan.leaps[3]!, 4),
        sections: [
            section(ONE_STACK_SOURCE, 'os-start', 'One stack, rising from bottom to top', 'def largest_one_stack(', 'best = 0', 'Bars whose right end is not found yet.'),
            section(ONE_STACK_SOURCE, 'os-pop', 'Every pop measures a rectangle', 'for i, h in enumerate', 'best = max(best, heights[k] * (i - left - 1))', 'Bar i ends k on the right; the bar under k ends it on the left.'),
            section(ONE_STACK_SOURCE, 'os-push', 'Push the new bar', 'stack.append(i)', 'return best', 'Its right end is not known yet.')],
        annotations: [doc('largest_one_stack', '`largest_one_stack(heights)`: the final version. One pass; each bar measured when it is popped. O(n) time, O(n) space.'), HEIGHTS_DOC,
            doc('stack', 'Bars whose rectangle is not measured yet. Their heights rise from bottom to top.'), doc('i', 'The bar arriving (n: the 0 at the end).'), doc('h', 'Its height.'),
            doc('k', 'The bar just popped: its rectangle is measured now.'), doc('left', 'The bar under k on the stack: k\'s nearest lower bar on the left (−1: none).'), doc('best', 'The largest area so far.'),
            docExpr(ONE_STACK_SOURCE, 'for i, h in enumerate(heights + [0])', 'heights + [0]', 'A bar of height 0 after the last one: lower than every bar, so it pops all that are left, each with right end n.'),
            docExpr(ONE_STACK_SOURCE, 'while stack and heights[stack[-1]] >= h', 'heights[stack[-1]] >= h', 'With equal heights the popped bar\'s rectangle falls short on the right, but the bar that pops it is as tall, and is measured later with the full width.')],
        elements: c => [
            keyLabel(c), ...bars, ...stackCaps(c), ...rects(c),
            heights({ colorExpr: onStack(c), markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0 and ${c('i')} < ${n}`), marker('k', c('k'), PINK, `${c('k')} >= 0`)] })(c),
            array('area', 'area', ROW2, c('area'), { color: VIOLET, highlightExpr: `arrayAt(${c('area')}, idx) >= 0`, colorExpr: `arrayAt(${c('area')}, idx) == ${c('best')} ? '${TEAL}' : ''` }),
            array('stack', 'stack', ROW3, c('stack'), { color: VIOLET }),
            label('i', c('iText'), LO), label('pop', c('popText'), LO), label('best', c('bestText'), RO), label('ops', c('opsText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and the final version on the same bars, and five questions to answer in your own words.',
        source: ONE_STACK_SOURCE, file: 'final.py', structure: ILL.final, trace: histReflectTrace(BARS, tested),
        prompt: 'The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) the lowest bar of i..j + 1 is the lower of the lowest of i..j and bar j + 1, so one read updates it (a running minimum); (2) a rectangle lower than every bar it covers could be raised, and one that stops before a lower bar could be widened, so the largest is some bar k\'s rectangle out to its nearest lower bars: n candidates instead of n(n + 1)/2 spans; (3) the bar that popped it is nearer to everything after it and at least as low, so it hides the popped bar for good; each bar is pushed once and popped at most once, so the pass is O(n); (4) every bar between the popped bar and the popper is taller (or it would have gone sooner), so the popper is its right end, and the bar under it on the rising stack is its left end; without the 0 the bars that never meet a lower bar would never be popped or measured (the whole-width rectangle of the lowest bar among them); (5) the rain-water stack keeps bars waiting for a taller bar on their right, popping a basin floor when a taller bar arrives; this one keeps bars waiting for a lower bar. Both are monotonic stacks of items waiting for a neighbour: next greater element, daily temperatures, stock span, maximal rectangle in a 0/1 matrix (a histogram per row). Ask for a concrete other problem.',
        sections: [section(ONE_STACK_SOURCE, 'os-all', 'The final version', 'def largest_one_stack(', 'return best', 'One rising stack; each bar is measured when a lower bar pops it.')],
        annotations: [doc('largest_one_stack', '`largest_one_stack(heights)`: the final version, reached in four leaps from trying every span.'), HEIGHTS_DOC],
        elements: c => [
            ...bars, ...rects(c, false), heights({ highlightExpr: `idx >= ${c('rlo')} and idx <= ${c('rhi')}` })(c),
            array('area', 'area', ROW2, c('area'), { color: VIOLET, highlightExpr: `arrayAt(${c('area')}, idx) == ${best.area}` }),
            label('base', c('baseText'), LO), label('mid', c('midText'), LO), label('final', c('finalText'), LO), label('ask', c('askText'), RO),
        ],
    };

    return scene(plan, {
        title: `Largest Rectangle in Histogram (${plan.leaps.length} conceptual leaps)`, description: 'heights[i] is the height of bar i, each one unit wide. What is the largest rectangle that fits inside the bars?',
        markdown: `# Largest Rectangle in Histogram

${leapDoc(plan)}

**Problem:** \`heights[i]\` is the height of bar \`i\`; every bar is one unit wide and they stand side by side. What is the area of the **largest rectangle** that fits inside them, its sides along the grid?

**Example:** heights = [${BARS.join(', ')}] → ${best.area}: the rectangle ${best.h} tall over bars ${best.lo}..${best.hi} (${best.hi - best.lo + 1} wide). Bar ${kb} is its lowest bar; bars ${best.lo - 1} and ${best.hi + 1} are lower and stop it.

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | one decision: the rectangle over one span | | |
| Base solution | every span, its lowest bar from scratch | O(n³) | O(1) |
| Leap 1 | every span, a running minimum | O(n²) | O(1) |
| Leap 2 | one rectangle per bar, walking out to its nearest lower bars | O(n²) worst | O(1) |
| Leap 3 | nearest lower bars by a monotonic stack, two passes | O(n) | O(n) |
| Leap 4 | one stack, each bar measured when it is popped | O(n) | O(n) |
| Compare and reflect | base against final | | |

Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

## The rule

A rectangle over bars \`i..j\` can be no taller than the lowest of them, or it would stick out over that bar. So the largest rectangle over that span is

\`(j − i + 1) × min(heights[i..j])\`

and the answer is the largest of these over every span. Every version finds the same rectangle; they differ in how many spans they need to look at, and how they find each span's lowest bar.

**What the base solution costs.** ${c0.pairs} spans and ${c0.reads} bar reads for ${n} bars. The one-stack version makes ${c0.ops} pushes and pops.`,
        prompt: `A Progressive Algorithm Optimization scene on Largest Rectangle in Histogram: ${plan.leaps.length} conceptual leaps from every span with its lowest bar found from scratch (O(n³) time), through a running minimum (O(n²)) and one rectangle per bar out to its nearest lower bars (O(n²) worst case), to a monotonic stack (O(n) time, O(n) space), first in two passes and then in one. The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on these bars from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, runningMin, byBar, twoStacks, oneStack, reflect], recipes: LARGEST_RECTANGLE_RECIPES,
    });
})();
