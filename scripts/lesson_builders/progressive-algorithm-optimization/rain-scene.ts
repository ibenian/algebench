// The Trapping Rain Water scene of Progressive Algorithm Optimization: from two scans per bar to two pointers, in three leaps.
import { HEIGHTS, waterOver, WATER_AT_SOURCE, waterAtTrace, BRUTE_SOURCE, bruteTrace, PREFIX_SOURCE, prefixTrace, ONE_ARRAY_SOURCE, oneTableTrace,
    TWO_POINTER_SOURCE, twoPointerTrace, rainReflectTrace, rainAgreement, rainCost } from './rain-water.js';
import { rainIllustrations } from './rain-illustrations.js';
import { TRAPPING_RAIN_WATER } from './plan.js';
import { RAIN_RECIPES } from './recipes.js';
import { GOLD, TEAL, PINK, VIOLET, LAYERS, LEFT, RIGHT, array, codeNames, column, doc, docExpr, label, leapDoc, leapPrompt, lineOf, marker, scene, section, shadeColor, CLEAR } from './kit.js';
import type { Json, Col, Part } from './kit.js';

// ── Trapping Rain Water ──
export const rainWater = (() => {
    const plan = TRAPPING_RAIN_WATER, n = HEIGHTS.length, total = waterOver(HEIGHTS).reduce((a, b) => a + b, 0), c0 = rainCost(HEIGHTS), tested = rainAgreement(6, 3);
    const HEIGHT_DOC = doc('height', '`height[i]`: how tall bar i is. Each bar is one unit wide.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    // The bars, drawn above the height row: one column per index, and the water settled over each so far (water[i] < 0: not yet).
    const X0 = -4.5, PITCH = 1.35, HALF = 0.525, FLOOR = 1.7, DEPTH = 0.22, UNIT = 0.75, WATER = '#3d9bff';
    const rect = (x: number, y0: number | string, y1: number | string) => [[`${x - HALF}`, `${y0}`, '0'], [`${x + HALF}`, `${y0}`, '0'], [`${x + HALF}`, `${y1}`, '0'], [`${x - HALF}`, `${y1}`, '0']];
    // Bars and water built of unit blocks, each with the depth of an array cell, so the water can be counted in units.
    // Water block j over bar k shows once water[k] > j (water[k] < 0: not worked out yet).
    const GAP = 0.07, TOP = Math.max(...HEIGHTS);
    const block = (x: number, u: number, show?: string) => rect(x, `${FLOOR + u * UNIT + GAP / 2}`, show ? `${FLOOR + u * UNIT + GAP / 2} + (${show} ? ${UNIT - GAP} : 0)` : `${FLOOR + (u + 1) * UNIT - GAP / 2}`);
    const bars = (c: Col): Json[] => [
        { id: 'floor', type: 'animated_polygon', vertices: [[`${X0 - HALF}`, `${FLOOR - 0.08}`, '0'], [`${X0 + (n - 1) * PITCH + HALF}`, `${FLOOR - 0.08}`, '0'], [`${X0 + (n - 1) * PITCH + HALF}`, `${FLOOR}`, '0'], [`${X0 - HALF}`, `${FLOOR}`, '0']], color: '#7f93aa', opacity: 0.9, thickness: DEPTH },
        ...HEIGHTS.flatMap((h, k): Json[] => {
            const x = X0 + k * PITCH;
            return [
                ...Array.from({ length: h }, (_, u) => ({ id: `bar-${k}-${u}`, type: 'animated_polygon', vertices: block(x, u), color: '#6b7787', opacity: 0.95, thickness: DEPTH })),
                ...Array.from({ length: TOP - h }, (_, j) => ({ id: `water-${k}-${j}`, type: 'animated_polygon', vertices: block(x, h + j, `arrayAt(${c('water')}, ${k}) > ${j}`), color: WATER, opacity: 0.85, thickness: DEPTH })),
            ];
        }),
    ];
    /** A level line across the bars at height `level` (in units), spanning bars `from`..`to`: hidden while level < 0. */
    const levelLine = (id: string, level: string, from: string, to: string, color: string): Json => {
        const y0 = `(${FLOOR} + ${level} * ${UNIT} - 0.08)`, y1 = `(${FLOOR} + ${level} * ${UNIT} + 0.08)`;
        const x0 = `(${level} >= 0 ? ${X0 - HALF - 0.15} + ${from} * ${PITCH} : 0)`, x1 = `(${level} >= 0 ? ${X0 + HALF + 0.15} + ${to} * ${PITCH} : 0)`;
        return { id, type: 'animated_polygon', vertices: [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']], color, opacity: 0.95, thickness: 0.32 };
    };
    /** Each filled table entry as a level over its own column: `left` on the left half, `right` on the right half. */
    const tableLevels = (c: Col, sides: { left?: boolean } = { left: true }): Json[] => HEIGHTS.flatMap((_, k): Json[] => {
        const x = X0 + k * PITCH;
        const seg = (id: string, level: string, xa: number, xb: number, color: string): Json => {
            const y0 = `(${FLOOR} + ${level} * ${UNIT} - 0.08)`, y1 = `(${FLOOR} + ${level} * ${UNIT} + 0.08)`;
            const x0 = `(${level} >= 0 ? ${xa} : 0)`, x1 = `(${level} >= 0 ? ${xb} : 0)`;
            return { id, type: 'animated_polygon', vertices: [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']], color, opacity: 0.95, thickness: 0.32 };
        };
        return [...(sides.left ? [seg(`left-${k}`, `arrayAt(${c('left')}, ${k})`, x - HALF - 0.1, x, PINK)] : []), seg(`right-${k}`, `arrayAt(${c('right')}, ${k})`, x, x + HALF + 0.1, TEAL)];
    });
    const heights = (rest: Json) => (c: Col) => array('height', 'height', [X0, 0.4, 0], c('height'), rest);
    const ROW2 = [X0, -1.1, 0], ROW3 = [X0, -2.6, 0], LO = [-4, -4.3, 0], RO = [3.5, -4.3, 0];
    const ILL = rainIllustrations(HEIGHTS);
    const settled = (c: Col) => `arrayAt(${c('water')}, idx) >= 0 ? '${TEAL}' : ''`;

    const prep: Part = {
        id: 'prep-water-at', title: 'Prep: the water over one bar', description: 'Water over a bar rises to the LOWER of its two walls: the tallest bar at or left of it, and the tallest at or right of it.',
        source: WATER_AT_SOURCE, file: 'prep/water_at.py', structure: ILL.prep, trace: waterAtTrace(HEIGHTS, [1, 2, 6, 4]),
        prompt: 'A prep step: one decision per call, nothing to scan. Make sure the learner sees that water over a bar stands at the LOWER of its two walls (it would spill over the lower one), and that each wall counts the bar itself, so the answer is never negative. Ask them to predict each call\'s answer first.',
        sections: [section(WATER_AT_SOURCE, 'wa-level', 'The level: the lower wall', 'def water_at(', 'level = min(left_wall, right_wall)', 'Water higher than the lower wall would spill over it.'),
            section(WATER_AT_SOURCE, 'wa-out', 'Less the bar', 'return level - h', null, 'The bar fills the bottom of the column; water fills the rest up to the level.')],
        annotations: [doc('water_at', '`water_at(left_wall, right_wall, h)`: the water over one bar of height `h`, between walls of the given heights. One decision; the versions below make it for every bar.'),
            doc('left_wall', 'The tallest bar at or left of this one.'), doc('right_wall', 'The tallest bar at or right of this one.'), doc('h', 'The height of this bar.'), doc('level', 'How high the water stands over this bar.'),
            docExpr(WATER_AT_SOURCE, 'level = min(left_wall, right_wall)', 'min(left_wall, right_wall)', 'The lower wall: water higher than it would run off over it.')],
        elements: c => [
            ...bars(c),
            heights({ highlightExpr: `idx == ${c('i')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('left wall bar', c('lw'), PINK, `${c('lw')} >= 0`), marker('right wall bar', c('rw'), TEAL, `${c('rw')} >= 0`)] })(c),
            label('call', c('callText'), LO), label('level', c('levelText'), LO), label('out', c('outText'), RO),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: scan for both walls', description: 'For every bar, scan left for the tallest bar and scan right for the tallest bar, then add the water over it. Nothing is kept between bars.',
        source: BRUTE_SOURCE, file: 'v1_scans.py', structure: ILL.base, trace: bruteTrace(HEIGHTS),
        prompt: 'The base solution: for each bar, two scans for its walls. It is correct and O(n²). Make sure the learner understands the rule (water = lower wall − bar, each wall counting the bar itself) and, from the "read" row, that every bar is read n + 1 times: neighbouring bars repeat almost the same scans. Ask them to predict how many times bar 0 will be read in all. Do not name running maxima, tables or two pointers here: the next step asks the learner to find that.',
        sections: [
            section(BRUTE_SOURCE, 'bs-each', 'Every bar on its own', 'def trap_brute(', 'for i in range(n)', 'The total starts at 0; each bar is taken in turn.'),
            section(BRUTE_SOURCE, 'bs-left', 'Scan left for its left wall', 'left = 0', 'left = max(left, height[k])', 'The tallest bar from 0 up to i.'),
            section(BRUTE_SOURCE, 'bs-right', 'Scan right for its right wall', 'right = 0', 'right = max(right, height[k])', 'The tallest bar from i to the end.'),
            section(BRUTE_SOURCE, 'bs-add', 'Add its water', 'total += min(left, right) - height[i]', 'return total', 'The lower wall less the bar.')],
        annotations: [doc('trap_brute', '`trap_brute(height)`: the water held, bar by bar, with two scans per bar. O(n²) time, O(1) space.'), HEIGHT_DOC,
            doc('left', 'The tallest bar at or left of `i` found so far in this scan.'), doc('right', 'The tallest bar at or right of `i` found so far in this scan.'), doc('total', 'The water counted so far.'),
            doc('i', 'The bar whose water is being worked out.'), doc('k', 'The bar a scan is reading.'),
            docExpr(BRUTE_SOURCE, 'for k in range(i + 1)', 'range(i + 1)', 'Every bar from 0 to `i`, read again for every `i`: the scan for `i + 1` repeats this one and reads one bar more.'),
            docExpr(BRUTE_SOURCE, 'total += min(left, right) - height[i]', 'min(left, right) - height[i]', 'The rule from the prep step. Never negative: both walls count bar `i` itself.')],
        elements: c => [
            ...bars(c),
            // The walls as levels: left over the bars its scan has covered (0..k, then 0..i), right over i..k (then to the
            // end); once both are in, the highest the water may stand over bar i, min(left, right), across that column.
            levelLine('left-max', c('left'), '0', `(${c('side')} == 0 ? ${c('k')} : ${c('i')})`, PINK),
            levelLine('right-max', c('right'), c('i'), `(${c('side')} == 1 ? ${c('k')} : ${n - 1})`, TEAL),
            levelLine('max-level', c('level'), c('i'), c('i'), GOLD),
            heights({ highlightExpr: `(${c('side')} == 0 and idx <= ${c('k')}) or (${c('side')} == 1 and idx >= ${c('i')} and idx <= ${c('k')})`,
                markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('k', c('k'), PINK, `${c('k')} >= 0`)] })(c),
            // How many times each bar was read: pink once it is more than one.
            array('read', 'read', ROW2, c('looked'), { color: VIOLET, highlightExpr: `arrayAt(${c('looked')}, idx) > 0`, colorExpr: `arrayAt(${c('looked')}, idx) > 1 ? '${PINK}' : ''` }),
            label('i', c('iText'), LO), label('wall', c('wallText'), LO), label('total', c('totalText'), RO), label('looks', c('looksText'), RO),
        ],
    };

    const tables: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'The tallest bar at or left of i + 1 is the taller of the answer for i and bar i + 1: fill a table of left walls from the left and one of right walls from the right. O(n).',
        source: PREFIX_SOURCE, file: 'v2_two_tables.py', structure: ILL.tables, trace: prefixTrace(HEIGHTS), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(PREFIX_SOURCE, 'pf-empty', 'No bars, no water', 'def trap_prefix(', 'return 0', 'The tables below need at least one bar.'),
            section(PREFIX_SOURCE, 'pf-left', 'Left walls, from the left', 'left = [0] * n', 'left[i] = max(left[i - 1], height[i])', 'Each entry is the one before it or the bar itself, whichever is taller.'),
            section(PREFIX_SOURCE, 'pf-right', 'Right walls, from the right', 'right = [0] * n', 'right[i] = max(right[i + 1], height[i])', 'The same, mirrored.'),
            section(PREFIX_SOURCE, 'pf-sum', 'Add the water, by lookups', 'total = 0', 'return total', 'The same rule as the scans, with both walls read from the tables.')],
        annotations: [doc('trap_prefix', '`trap_prefix(height)`: the walls kept as running maxima in two tables. O(n) time, O(n) space.'), HEIGHT_DOC,
            doc('left', '`left[i]`: the tallest bar at or left of i.'), doc('right', '`right[i]`: the tallest bar at or right of i.'), doc('total', 'The water counted so far.'), doc('i', 'The bar being filled in or summed.'),
            docExpr(PREFIX_SOURCE, 'left[i] = max(left[i - 1], height[i])', 'max(left[i - 1], height[i])', 'Where the scan read bars 0..i again, this reads ONE bar: the answer for `i − 1` already covers the rest.'),
            docExpr(PREFIX_SOURCE, 'for i in range(n - 2, -1, -1)', 'range(n - 2, -1, -1)', 'From the second-last bar down to 0: each right wall needs the one to its right first.')],
        elements: c => [
            keyLabel(c), ...bars(c),
            // The tables drawn as levels: left[k] (pink) and right[k] (teal) over column k once filled; while summing,
            // the highest the water may stand over bar i, min(left[i], right[i]) (gold).
            ...tableLevels(c), levelLine('max-level', c('level'), c('i'), c('i'), GOLD),
            heights({ markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] })(c),
            array('left', 'left', ROW2, c('left'), { color: VIOLET, highlightExpr: `arrayAt(${c('left')}, idx) >= 0`, markers: [marker('i', c('i'), GOLD, `${c('phase')} == 0 or ${c('phase')} == 2`)] }),
            array('right', 'right', ROW3, c('right'), { color: VIOLET, highlightExpr: `arrayAt(${c('right')}, idx) >= 0`, markers: [marker('i', c('i'), GOLD, `${c('phase')} >= 1`)] }),
            label('i', c('iText'), LO), label('step', c('stepText'), LO), label('total', c('totalText'), RO), label('reads', c('readsText'), RO),
        ],
    };

    const oneTable: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'The final pass reads left[] in the order it was written, so one running maximum does for it. One table is left.',
        source: ONE_ARRAY_SOURCE, file: 'v3_one_table.py', structure: ILL.oneTable, trace: oneTableTrace(HEIGHTS), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(ONE_ARRAY_SOURCE, 'ot-right', 'Right walls, from the right', 'def trap_one_table(', 'right[i] = max(right[i + 1], height[i])', 'As before.'),
            section(ONE_ARRAY_SOURCE, 'ot-pass', 'One pass, carrying the left wall', 'total = 0', 'total += min(left, right[i]) - height[i]', 'left is the tallest bar seen so far: exactly left[i] of the last version.'),
            section(ONE_ARRAY_SOURCE, 'ot-answer', 'The answer', 'return total', null, 'The water counted.')],
        annotations: [doc('trap_one_table', '`trap_one_table(height)`: the right walls in a table, the left wall as a running maximum. O(n) time, O(n) space.'), HEIGHT_DOC,
            doc('right', '`right[i]`: the tallest bar at or right of i.'), doc('left', 'The tallest bar seen so far, from the left: one number, not a table.'), doc('total', 'The water counted so far.'), doc('i', 'The bar being summed.'),
            docExpr(ONE_ARRAY_SOURCE, 'left = max(left, height[i])', 'max(left, height[i])', 'The same update as `left[i] = max(left[i − 1], height[i])`, kept in one number because only the latest value is ever read.')],
        elements: c => [
            keyLabel(c), ...bars(c),
            // The right table as levels, right[k] (teal) on the right half of column k once filled; the left wall, now one
            // running number, as a level over the bars the pass has covered (pink); and while summing, the highest the
            // water may stand over bar i, min(left, right[i]) (gold).
            ...tableLevels(c, { left: false }), levelLine('left-max', c('left'), '0', c('i'), PINK), levelLine('max-level', c('level'), c('i'), c('i'), GOLD),
            heights({ highlightExpr: `${c('phase')} == 2 and idx <= ${c('i')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] })(c),
            array('right', 'right', ROW2, c('right'), { color: VIOLET, highlightExpr: `arrayAt(${c('right')}, idx) >= 0`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            label('i', c('iText'), LO), label('left', c('leftText'), LO), label('step', c('stepText'), RO), label('total', c('totalText'), RO),
        ],
    };

    const pointers: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'Only the lower wall decides the water. Walk in from both ends; the side with the lower wall settles its bar. O(n) time, O(1) space.',
        source: TWO_POINTER_SOURCE, file: 'v4_two_pointers.py', structure: ILL.pointers, trace: twoPointerTrace(HEIGHTS), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(TWO_POINTER_SOURCE, 'tp-start', 'One pointer at each end', 'def trap_two_pointers(', 'total = 0', 'No wall seen yet on either side.'),
            section(TWO_POINTER_SOURCE, 'tp-walls', 'Push both walls', 'while left < right', 'right_max = max(right_max, height[right])', 'The tallest bar each side has passed, counting the bar its pointer is on.'),
            section(TWO_POINTER_SOURCE, 'tp-left', 'The left wall is lower: settle the left bar', 'if left_max <= right_max', 'left += 1', 'The right side already has a bar at least left_max tall.'),
            section(TWO_POINTER_SOURCE, 'tp-right', 'Otherwise settle the right bar', 'else:', 'right -= 1', 'The mirror image.'),
            section(TWO_POINTER_SOURCE, 'tp-answer', 'The answer', 'return total', null, 'The pointers meet on a tallest bar, which holds no water.')],
        annotations: [doc('trap_two_pointers', '`trap_two_pointers(height)`: the final version. O(n) time, O(1) space.'), HEIGHT_DOC,
            doc('left', 'The left pointer: bars before it are settled.'), doc('right', 'The right pointer: bars after it are settled.'),
            doc('left_max', 'The tallest bar at or left of the left pointer: the exact left wall of that bar.'), doc('right_max', 'The tallest bar at or right of the right pointer.'), doc('total', 'The water counted so far.'),
            docExpr(TWO_POINTER_SOURCE, 'if left_max <= right_max', 'left_max <= right_max', 'The left wall is the lower one. `right_max` is the height of a real bar further right, so the true right wall of bar `left` is at least as tall: the water is `left_max − height[left]`.'),
            docExpr(TWO_POINTER_SOURCE, 'while left < right', 'left < right', 'The bar where the pointers meet is a tallest bar (the taller side never moves past one), so it holds no water and is not visited.')],
        elements: c => [
            keyLabel(c), ...bars(c),
            // The tallest bar each side has passed, drawn as a level over the bars that side has covered.
            levelLine('left-max', c('left_max'), '0', c('left'), PINK), levelLine('right-max', c('right_max'), c('right'), String(n - 1), TEAL),
            heights({ colorExpr: settled(c), highlightExpr: `${c('left')} >= 0 and idx >= ${c('left')} and idx <= ${c('right')}`,
                markers: [marker('left', c('left'), PINK, `${c('left')} >= 0`), marker('right', c('right'), TEAL, `${c('right')} >= 0`)] })(c),
            label('ptr', c('ptrText'), LO), label('max', c('maxText'), LO), label('cmp', c('cmpText'), RO, { highlightExpr: `${c('side')} >= 0` }), label('total', c('totalText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and the final version on the same bars, and five questions to answer in your own words.',
        source: TWO_POINTER_SOURCE, file: 'final.py', structure: ILL.final, trace: rainReflectTrace(HEIGHTS, tested),
        prompt: 'The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) the tallest bar at or left of i + 1 is the taller of the answer for i and bar i + 1, so each answer is built from the last with one read (a running maximum); (2) when the time saved is worth n extra numbers, and when a later step can often take the space back, as here; (3) the pass that reads left[] runs in the same direction it was written, so only its latest value is ever needed; right[] runs the other way; (4) water is decided by the lower wall, and once the other side has a bar at least that tall the taller wall\'s exact height cannot change the answer; (5) any of: running maxima or prefix sums for repeated range questions, dropping a table read in the order it was written, two pointers that settle the side known to be limiting (Container With Most Water is close). Ask for a concrete other problem.',
        sections: [section(TWO_POINTER_SOURCE, 'tp-all', 'The final version', 'def trap_two_pointers(', 'return total', 'Two pointers; the side with the lower wall settles its bar and moves inward.')],
        annotations: [doc('trap_two_pointers', '`trap_two_pointers(height)`: the final version, reached in three leaps from the scans.'), HEIGHT_DOC],
        elements: c => [
            ...bars(c), heights({})(c),
            array('water', 'water', ROW2, c('water'), { color: WATER, highlightExpr: `arrayAt(${c('water')}, idx) > 0` }),
            label('scan', c('scanText'), LO), label('table', c('tableText'), LO), label('ptr', c('ptrText'), LO), label('ask', c('askText'), RO),
        ],
    };

    return scene(plan, {
        title: `Trapping Rain Water (${plan.leaps.length} conceptual leaps)`, description: 'height[i] is the height of bar i, each one unit wide. After rain, how many units of water stay between the bars?',
        markdown: `# Trapping Rain Water

${leapDoc(plan)}

**Problem:** \`height[i]\` is the height of bar \`i\`; every bar is one unit wide. Rain fills the dips between bars. How many **units of water** stay?

**Example:** height = [${HEIGHTS.join(', ')}] → ${total} units.

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | one decision: the water over one bar | | |
| Base solution | scan for both walls of every bar | O(n²) | O(1) |
| Leap 1 | running maxima in two tables | O(n) | O(n) |
| Leap 2 | one table and one running maximum | O(n) | O(n) |
| Leap 3 | two pointers | O(n) | O(1) |
| Compare and reflect | base against final | | |

Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

## The rule

The water over bar \`i\` rises to the lower of its two walls and spills over it: the tallest bar at or left of \`i\`, and the tallest bar at or right of \`i\`. So the water over bar \`i\` is

\`min(tallest at or left of i, tallest at or right of i) − height[i]\`

It is never negative, because both walls count bar \`i\` itself. Every version works out the same walls; they differ in how.

**What the base solution costs.** Two scans per bar: ${c0.reads} bar reads for ${n} bars. The two-pointer version takes ${c0.steps} steps.`,
        prompt: `A Progressive Algorithm Optimization scene on Trapping Rain Water: ${plan.leaps.length} conceptual leaps from two scans per bar (O(n²) time, O(1) space), through running-maximum tables (O(n) time, O(n) space), to two pointers (O(n) time, O(1) space). The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on these bars from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, tables, oneTable, pointers, reflect], recipes: RAIN_RECIPES,
    });
})();
