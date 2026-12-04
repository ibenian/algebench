/** Display-only Python and recorded runs for the Trapping Rain Water scene: one algorithm version per step. */
import { recorder, lineIn } from './algorithms.js';

/** The bars every step runs on: both pointers of the final version move, and 10 units of water are held. */
export const HEIGHTS = [3, 0, 2, 0, 4, 1, 0, 2];

/** The water over every bar: the lower of the tallest bars at-or-left and at-or-right, less the bar. */
export function waterOver(height: number[]): number[] {
    return height.map((h, i) => Math.min(Math.max(...height.slice(0, i + 1)), Math.max(...height.slice(i))) - h);
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const unknown = (height: number[]) => height.map(() => -1);

// ── Prep: the water over one bar ──

export const WATER_AT_SOURCE = `def water_at(left_wall, right_wall, h):
    level = min(left_wall, right_wall)  # water rises to the lower wall
    return level - h  # never below 0: both walls count the bar itself`;

/** One decision per call. Per frame: height, water (−1: not worked out), i, lw and rw (the walls' indices; −1), level (−1), and texts. */
export function waterAtTrace(height: number[], at: number[]) {
    const L = lineIn(WATER_AT_SOURCE);
    const v = { height, water: unknown(height), i: -1, lw: -1, rw: -1, level: -1, callText: 'call: —', levelText: 'level: —', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    at.forEach((i, c) => {
        const left = Math.max(...height.slice(0, i + 1)), right = Math.max(...height.slice(i)), last = c === at.length - 1;
        const lw = height.indexOf(left), rw = i + height.slice(i).indexOf(right), h = height[i]!;
        Object.assign(v, { i, lw, rw, level: -1, water: unknown(height), callText: `call ${c + 1} of ${at.length}: water_at(${left}, ${right}, ${h})`, levelText: 'level: —', outText: 'returns: —' });
        emit(L('def water_at('), c === 0 ? `One decision per call, and no loop: how much water stands over ONE bar. Bar ${i} is ${h} tall. The tallest bar at or left of it is ${left} (bar ${lw}); at or right of it, ${right} (bar ${rw}). Those are its walls.`
            : `A new call: bar ${i}, ${h} tall, between walls of ${left} (bar ${lw}) and ${right} (bar ${rw}).`);
        const level = Math.min(left, right);
        v.level = level; v.levelText = `level = min(${left}, ${right}) = ${level}`;
        emit(L('level = min(left_wall, right_wall)'), `Water poured here spills over the LOWER wall, so it stands at ${level}${left === right ? ': both walls are that tall' : `, not ${Math.max(left, right)}`}.`);
        v.water = height.map((_, k) => (k === i ? level - h : -1)); v.outText = `returns ${level} − ${h} = ${level - h}`;
        const said = level === h ? `Bar ${i} is itself as tall as the level: no water over it.` : `${level - h} unit${level - h === 1 ? '' : 's'} of water stand over bar ${i}.`;
        emit(L('return level - h'), last ? `${said} The whole rule: water over a bar = the lower of its two walls, less the bar. Every version in this scene works out those walls; they differ only in how.` : said, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Base solution: for every bar, scan for both walls. O(n²) ──

export const BRUTE_SOURCE = `def trap_brute(height):
    n = len(height)
    total = 0
    for i in range(n):
        left = 0
        for k in range(i + 1):  # the tallest bar at or left of i
            left = max(left, height[k])
        right = 0
        for k in range(i, n):  # the tallest bar at or right of i
            right = max(right, height[k])
        total += min(left, right) - height[i]
    return total`;

/**
 * Per frame: height, water (−1 not worked out), looked (how many times each bar was read), i and k (−1 unset), side
 * (0 left scan, 1 right scan, −1 none), left and right (−1 unset), level (min(left, right) once bar i's water is worked out, else −1), total, looks, and label texts.
 */
export function bruteTrace(height: number[]) {
    const L = lineIn(BRUTE_SOURCE), n = height.length;
    const v = { height, water: unknown(height), looked: height.map(() => 0), i: -1, k: -1, side: -1, left: -1, right: -1, level: -1, total: 0, looks: 0,
        iText: 'i: —', wallText: 'walls: —', totalText: 'total = 0', looksText: 'bars read = 0' };
    const { trace, emit } = recorder(v);
    const top = L('def trap_brute(');
    emit(top, `The bars are ${height.join(', ')} tall. Rain falls on them: how many units of water stay between the bars? The plainest correct idea: take each bar on its own, find its two walls by scanning, and add up the water over it.`);
    emit(L('total = 0'), 'No water counted yet.');
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, k: -1, side: -1, left: -1, right: -1, level: -1, iText: `i = ${i} (height ${height[i]})`, wallText: 'walls: —' });
        emit(L('for i in range(n)'), `Bar ${i}, ${height[i]} tall. Its walls are not known: scan for them, from scratch.`);
        v.left = 0;
        emit(L('left = 0'), 'Scan left first: everything from bar 0 up to bar i.');
        for (let k = 0; k <= i; k++) {
            v.k = k; v.side = 0; v.looked[k]!++; v.looks++; v.looksText = `bars read = ${v.looks}`;
            const old = v.left; v.left = Math.max(old, height[k]!); v.wallText = `left = ${v.left}`;
            emit(L('left = max(left, height[k])'), `Read bar ${k} (${height[k]})${v.looked[k]! > 1 ? `, read ${v.looked[k]} times now` : ''}: left ${v.left > old ? `rises to ${v.left}` : `stays ${old}`}.`);
        }
        v.right = 0; v.k = -1; v.side = -1;
        emit(L('right = 0'), 'Now scan right: everything from bar i to the last bar.');
        for (let k = i; k < n; k++) {
            v.k = k; v.side = 1; v.looked[k]!++; v.looks++; v.looksText = `bars read = ${v.looks}`;
            const old = v.right; v.right = Math.max(old, height[k]!); v.wallText = `left = ${v.left}, right = ${v.right}`;
            emit(L('right = max(right, height[k])'), `Read bar ${k} (${height[k]})${v.looked[k]! > 1 ? `, read ${v.looked[k]} times now` : ''}: right ${v.right > old ? `rises to ${v.right}` : `stays ${old}`}.`);
        }
        const w = Math.min(v.left, v.right) - height[i]!;
        v.water[i] = w; v.total += w; v.k = -1; v.side = -1; v.totalText = `total = ${v.total}`;
        v.level = Math.min(v.left, v.right); v.wallText = `left = ${v.left}, right = ${v.right}, max level = ${v.level}`;
        emit(L('total += min(left, right) - height[i]'), `Water over bar ${i}: min(${v.left}, ${v.right}) − ${height[i]} = ${w}. Total ${v.total}.`);
    }
    Object.assign(v, { i: -1, left: -1, right: -1, level: -1, iText: 'i: —', wallText: 'walls: —' });
    emit(L('return total'), `${v.total} units of water. Why it is right: every bar's water is its rule, worked out exactly. Cost: ${v.looks} bar reads for ${n} bars. Every bar was read ${n + 1} times (the row "read" counts them): the walls of neighbouring bars come from almost the same scans, and each is redone from scratch. That is O(n²) time, and O(1) extra space.`, 'Done');
    return trace;
}

// ── Leap 1: the scans overlap, so keep running maxima. O(n) time, O(n) space ──

export const PREFIX_SOURCE = `def trap_prefix(height):
    n = len(height)
    if n == 0:
        return 0
    left = [0] * n  # left[i]: the tallest bar at or left of i
    left[0] = height[0]
    for i in range(1, n):
        left[i] = max(left[i - 1], height[i])
    right = [0] * n  # right[i]: the tallest bar at or right of i
    right[n - 1] = height[n - 1]
    for i in range(n - 2, -1, -1):
        right[i] = max(right[i + 1], height[i])
    total = 0
    for i in range(n):
        total += min(left[i], right[i]) - height[i]
    return total`;

/** Per frame: height, water, left and right (the tables; −1 not filled), i (−1), phase (0 left, 1 right, 2 water, −1), level (min(left[i], right[i]) while summing, else −1), total, reads, texts. */
export function prefixTrace(height: number[]) {
    const L = lineIn(PREFIX_SOURCE), n = height.length, top = L('def trap_prefix('), base = bruteTrace(height).at(-1)!;
    const v = { height, water: unknown(height), left: unknown(height), right: unknown(height), i: -1, phase: -1, level: -1, total: 0, reads: 0,
        keyText: 'key point: —', iText: 'i: —', stepText: 'step: —', totalText: 'total = 0', readsText: 'bars read = 0' };
    const { trace, emit } = recorder(v);
    emit(top, `The scans read ${base.looks} bars for ${n} bars: each bar ${n + 1} times. Before any new code, look at two neighbouring left scans: for bar 3 the scan reads bars 0..3; for bar 4 it reads bars 0..4.`);
    emit(top, 'The question for this leap: The left scan for bar i + 1 repeats the whole left scan for bar i and reads one bar more. Does it need to start again?');
    v.keyText = 'key point: one scan contains the other';
    emit(top, 'Key point 1: no. The tallest bar at or left of i + 1 is the taller of two things: the tallest at or left of i (already found), and bar i + 1 itself.');
    v.keyText = 'key point: left[i] = max(left[i − 1], height[i])';
    emit(top, 'Key point 2: so keep every answer in a table: left[i] = max(left[i − 1], height[i]), filled from left to right. Each entry costs one read. The right walls are the same idea from the other end: right[i] = max(right[i + 1], height[i]), filled from right to left.');
    v.keyText = 'key point: two tables, then one sum';
    emit(top, 'Key point 3: with both tables filled, the water over bar i is min(left[i], right[i]) − height[i]: a lookup, no scan. The rule is the same as before.');
    v.left[0] = height[0]!; v.phase = 0; v.i = 0; v.reads++; Object.assign(v, { iText: 'i = 0', stepText: `left[0] = ${height[0]}`, readsText: `bars read = ${v.reads}` });
    emit(L('left[0] = height[0]'), `Nothing is left of bar 0, so its left wall is itself: ${height[0]}.`);
    for (let i = 1; i < n; i++) {
        const old = v.left[i - 1]!; v.left[i] = Math.max(old, height[i]!); v.i = i; v.reads++;
        Object.assign(v, { iText: `i = ${i}`, stepText: `left[${i}] = max(${old}, ${height[i]}) = ${v.left[i]}`, readsText: `bars read = ${v.reads}` });
        emit(L('left[i] = max(left[i - 1], height[i])'), height[i]! > old ? `Bar ${i} (${height[i]}) is taller than every bar before it: it is its own left wall.` : `Bar ${i} (${height[i]}) is not taller than ${old}, the left wall before it: left[${i}] = ${old}. One read, not ${i + 1}.`);
    }
    v.right[n - 1] = height[n - 1]!; v.phase = 1; v.i = n - 1; v.reads++; Object.assign(v, { iText: `i = ${n - 1}`, stepText: `right[${n - 1}] = ${height[n - 1]}`, readsText: `bars read = ${v.reads}` });
    emit(L('right[n - 1] = height[n - 1]'), `The same from the other end: the last bar's right wall is itself, ${height[n - 1]}.`);
    for (let i = n - 2; i >= 0; i--) {
        const old = v.right[i + 1]!; v.right[i] = Math.max(old, height[i]!); v.i = i; v.reads++;
        Object.assign(v, { iText: `i = ${i}`, stepText: `right[${i}] = max(${old}, ${height[i]}) = ${v.right[i]}`, readsText: `bars read = ${v.reads}` });
        emit(L('right[i] = max(right[i + 1], height[i])'), height[i]! > old ? `Bar ${i} (${height[i]}) is taller than every bar after it.` : `right[${i}] = ${old}: bar ${i} (${height[i]}) does not change it.`);
    }
    v.phase = 2; v.i = -1; v.stepText = 'step: —';
    emit(L('total = 0'), 'Both tables are full. Now one pass adds up the water.');
    for (let i = 0; i < n; i++) {
        v.level = Math.min(v.left[i]!, v.right[i]!); const w = v.level - height[i]!; v.water[i] = w; v.total += w; v.i = i;
        Object.assign(v, { iText: `i = ${i}`, stepText: `min(${v.left[i]}, ${v.right[i]}) − ${height[i]} = ${w}`, totalText: `total = ${v.total}` });
        emit(L('total += min(left[i], right[i]) - height[i]'), `Bar ${i}: walls ${v.left[i]} and ${v.right[i]}, both looked up. ${w} unit${w === 1 ? '' : 's'} of water; total ${v.total}.`);
    }
    v.i = -1; v.level = -1; v.iText = 'i: —'; v.keyText = 'key point: O(n) time, O(n) space';
    emit(L('return total'), `${v.total} units, the same as the scans. Why it is right: left[i] and right[i] are exactly the walls the scans found, built from the one before. Cost: ${v.reads} bar reads to fill the tables, then one pass: O(n) time, where the scans read ${base.looks}. The price: two tables of n numbers, O(n) space, where the scans needed none.`, 'Done');
    return trace;
}

// ── Leap 2: the left table is read in the order it is written, so one running maximum does for it. ──

export const ONE_ARRAY_SOURCE = `def trap_one_table(height):
    n = len(height)
    if n == 0:
        return 0
    right = [0] * n  # right[i]: the tallest bar at or right of i
    right[n - 1] = height[n - 1]
    for i in range(n - 2, -1, -1):
        right[i] = max(right[i + 1], height[i])
    total = 0
    left = 0  # the tallest bar seen so far, from the left
    for i in range(n):
        left = max(left, height[i])
        total += min(left, right[i]) - height[i]
    return total`;

/** Per frame: height, water, right (−1 not filled), left (the running maximum; −1), i, phase (1 right table, 2 sum, −1), total, texts. */
export function oneTableTrace(height: number[]) {
    const L = lineIn(ONE_ARRAY_SOURCE), n = height.length, top = L('def trap_one_table(');
    // level: the highest the water may stand over bar i, min(left, right[i]), while its water is added (-1 otherwise).
    const v = { height, water: unknown(height), right: unknown(height), left: -1, level: -1, i: -1, phase: -1, total: 0,
        keyText: 'key point: —', iText: 'i: —', leftText: 'left: —', stepText: 'step: —', totalText: 'total = 0' };
    const { trace, emit } = recorder(v);
    emit(top, 'The last version filled two tables of n numbers, then read them in one pass from left to right. Look at when each left[i] was written and when it was read.');
    emit(top, 'The question for this leap: Does the left table need to be kept at all?');
    v.keyText = 'key point: left[] is read in the order it is written';
    emit(top, 'Key point 1: left[i] is written from left to right, and the final pass also goes from left to right and reads each entry once. By the time the pass is at bar i, only left[i] is ever wanted again.');
    v.keyText = 'key point: one running maximum';
    emit(top, 'Key point 2: so compute it as the pass goes: one number, left = max(left, height[i]), the tallest bar seen so far. The left table goes.');
    v.keyText = 'key point: right[] cannot go this way';
    emit(top, 'Key point 3: the right table cannot be dropped the same way: it is built from the right, and the pass reads it from the left. It stays, for now.');
    v.right[n - 1] = height[n - 1]!; v.phase = 1; v.i = n - 1; Object.assign(v, { iText: `i = ${n - 1}`, stepText: `right[${n - 1}] = ${height[n - 1]}` });
    emit(L('right[n - 1] = height[n - 1]'), `As before: the right walls, from the right. right[${n - 1}] = ${height[n - 1]}.`);
    for (let i = n - 2; i >= 0; i--) {
        const old = v.right[i + 1]!; v.right[i] = Math.max(old, height[i]!); v.i = i;
        Object.assign(v, { iText: `i = ${i}`, stepText: `right[${i}] = max(${old}, ${height[i]}) = ${v.right[i]}` });
        emit(L('right[i] = max(right[i + 1], height[i])'), `right[${i}] = ${v.right[i]}.`);
    }
    v.phase = 2; v.i = -1; v.stepText = 'step: —';
    emit(L('total = 0'), 'The right table is full.');
    v.left = 0; v.leftText = 'left = 0';
    emit(L('left = 0'), 'left will be the tallest bar seen so far, from the left. Nothing seen yet.');
    for (let i = 0; i < n; i++) {
        const old = v.left; v.left = Math.max(old, height[i]!); v.i = i; v.level = -1;
        Object.assign(v, { iText: `i = ${i}`, leftText: `left = max(${old}, ${height[i]}) = ${v.left}` });
        emit(L('left = max(left, height[i])'), v.left > old ? `Bar ${i} (${height[i]}) is the tallest so far: left rises to ${v.left}.` : `Bar ${i} (${height[i]}) is not taller: left stays ${old}. That is what left[${i}] held.`);
        v.level = Math.min(v.left, v.right[i]!);
        const w = v.level - height[i]!; v.water[i] = w; v.total += w;
        Object.assign(v, { stepText: `min(${v.left}, ${v.right[i]}) − ${height[i]} = ${w}`, totalText: `total = ${v.total}` });
        emit(L('total += min(left, right[i]) - height[i]'), `${w} unit${w === 1 ? '' : 's'} over bar ${i}; total ${v.total}.`);
    }
    v.i = -1; v.level = -1; v.iText = 'i: —'; v.keyText = 'key point: one table, not two';
    emit(L('return total'), `${v.total} units, as before. Why it is right: at bar i the running maximum equals left[i] of the last version. Cost: O(n) time and still O(n) space, but one table instead of two. One table is left, the one built in the other direction.`, 'Done');
    return trace;
}

// ── Leap 3: only the lower wall matters, so work from both ends. O(n) time, O(1) space ──

export const TWO_POINTER_SOURCE = `def trap_two_pointers(height):
    left, right = 0, len(height) - 1
    left_max = right_max = 0
    total = 0
    while left < right:
        left_max = max(left_max, height[left])
        right_max = max(right_max, height[right])
        if left_max <= right_max:  # the left wall is the lower one
            total += left_max - height[left]
            left += 1
        else:  # the right wall is the lower one
            total += right_max - height[right]
            right -= 1
    return total`;

/** Per frame: height, water, left and right (the pointers; −1), left_max and right_max (−1), side (0 left settled, 1 right, −1), total, moves, texts. */
export function twoPointerTrace(height: number[]) {
    const L = lineIn(TWO_POINTER_SOURCE), n = height.length, top = L('def trap_two_pointers(');
    const v = { height, water: unknown(height), left: -1, right: -1, left_max: -1, right_max: -1, side: -1, total: 0, moves: 0,
        keyText: 'key point: —', ptrText: 'pointers: —', maxText: 'walls: —', cmpText: 'left_max <= right_max: —', totalText: 'total = 0' };
    const { trace, emit } = recorder(v);
    emit(top, 'The last version still keeps right[], the tallest bar at or right of each bar, because the pass walks from the left. Look at what the water over a bar uses: min(left, right[i]).');
    emit(top, 'The question for this leap: To know the water over a bar, do we need BOTH of its walls exactly?');
    v.keyText = 'key point: only the lower wall counts';
    emit(top, 'Key point 1: no, only the lower one. If the left wall of bar i is 2, and SOME bar to its right is at least 2 tall, then the right wall is at least 2 as well, whatever lies between: the water over bar i is 2 − height[i].');
    v.keyText = 'key point: keep a wall on each side';
    emit(top, 'Key point 2: so keep two pointers, one at each end, and the tallest bar each side has passed: left_max and right_max. Whichever is lower is the lower wall of the bar its pointer stands on, because the other side already has something at least that tall.');
    v.keyText = 'key point: settle the lower side, move inward';
    emit(top, 'Key point 3: settle the water over that bar and move that pointer inward. Each step settles one bar, and no table is needed.');
    Object.assign(v, { left: 0, right: n - 1, ptrText: `left = 0, right = ${n - 1}` });
    emit(L('left, right = 0, len(height) - 1'), `One pointer at each end: bars 0 and ${n - 1}.`);
    Object.assign(v, { left_max: 0, right_max: 0, maxText: 'left_max = 0, right_max = 0' });
    emit(L('left_max = right_max = 0'), 'No wall seen yet on either side.');
    while (v.left < v.right) {
        v.side = -1; v.cmpText = 'left_max <= right_max: —'; v.moves++;
        emit(L('while left < right'), `Bars ${v.left + 1 <= v.right - 1 ? `${v.left}..${v.right}` : `${v.left} and ${v.right}`} are not settled yet.`);
        const ol = v.left_max, or = v.right_max;
        v.left_max = Math.max(ol, height[v.left]!); v.right_max = Math.max(or, height[v.right]!); v.maxText = `left_max = ${v.left_max}, right_max = ${v.right_max}`;
        emit(L('right_max = max(right_max, height[right])'), `The tallest bar the left side has passed, counting bar ${v.left}: ${v.left_max}. The right side, counting bar ${v.right}: ${v.right_max}.`);
        const leftLower = v.left_max <= v.right_max;
        v.cmpText = `left_max <= right_max: ${v.left_max} <= ${v.right_max}: ${leftLower ? 'True' : 'False'}`;
        emit(L('if left_max <= right_max'), leftLower ? `The left wall (${v.left_max}) is the lower one. Bar ${v.right} on the right is at least that tall already, so bar ${v.left}'s water is decided by ${v.left_max} alone.` : `The right wall (${v.right_max}) is the lower one. Bar ${v.left} on the left is taller, so bar ${v.right}'s water is decided by ${v.right_max} alone.`);
        if (leftLower) {
            const w = v.left_max - height[v.left]!; v.water[v.left] = w; v.total += w; v.side = 0; v.totalText = `total = ${v.total}`;
            emit(L('total += left_max - height[left]'), `Water over bar ${v.left}: ${v.left_max} − ${height[v.left]} = ${w}. Total ${v.total}.`);
            v.left++; v.ptrText = `left = ${v.left}, right = ${v.right}`;
            emit(L('left += 1'), `Bar ${v.left - 1} is settled: the left pointer moves to ${v.left}.`);
        } else {
            const w = v.right_max - height[v.right]!; v.water[v.right] = w; v.total += w; v.side = 1; v.totalText = `total = ${v.total}`;
            emit(L('total += right_max - height[right]'), `Water over bar ${v.right}: ${v.right_max} − ${height[v.right]} = ${w}. Total ${v.total}.`);
            v.right--; v.ptrText = `left = ${v.left}, right = ${v.right}`;
            emit(L('right -= 1'), `Bar ${v.right + 1} is settled: the right pointer moves to ${v.right}.`);
        }
    }
    if (n > 0) v.water[v.left] = 0;
    v.side = -1; v.cmpText = 'left_max <= right_max: —'; v.keyText = 'key point: O(n) time, O(1) space';
    emit(L('return total'), `The pointers meet on bar ${v.left}, the tallest bar: nothing stands over it. ${v.total} units, as before, in ${v.moves} steps. Why it is right: each bar was settled by its lower wall, and the other side always had a bar at least that tall. Cost: O(n) time, O(1) space: four numbers, no table.`, 'Done');
    return trace;
}

// ── Compare and reflect ──

/** The base solution's bar reads and the final version's steps. */
export const rainCost = (height: number[]) => ({ reads: bruteTrace(height).at(-1)!.looks as number, steps: twoPointerTrace(height).at(-1)!.moves as number });

/** Every list of 0..maxLen bars from 0..maxHeight: whether all four versions agree with the rule on each. */
export function rainAgreement(maxLen: number, maxHeight: number) {
    let arrays = 0, agree = 0;
    const walk = (height: number[]) => {
        arrays++;
        const want = sum(waterOver(height));
        const got = [bruteTrace(height).at(-1)!.total, height.length ? prefixTrace(height).at(-1)!.total : 0, height.length ? oneTableTrace(height).at(-1)!.total : 0, twoPointerTrace(height).at(-1)!.total];
        if (got.every(x => x === want)) agree++;
        if (height.length < maxLen) for (let x = 0; x <= maxHeight; x++) walk([...height, x]);
    };
    walk([]);
    return { arrays, agree };
}

/** Per frame: height, water (all of it), and label texts. One frame per point to compare or reflect on. */
export function rainReflectTrace(height: number[], tested: { arrays: number; agree: number }) {
    const w = waterOver(height), c = rainCost(height), total = sum(w);
    const v = { height, water: w, scanText: `scans: ${c.reads} bar reads, O(n²) time, O(1) space`, tableText: 'two tables: O(n) time, O(n) space', ptrText: `two pointers: ${c.steps} steps, O(n) time, O(1) space`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same bars: the scans and the two pointers both hold ${total} units. The scans read ${c.reads} bars; the two pointers took ${c.steps} steps.`);
    emit(1, `Not only on these bars: all four versions were run on every list of up to 6 bars from 0 to 3 tall (${tested.arrays} lists) when this lesson was built, and they agreed on ${tested.agree === tested.arrays ? 'every one' : `${tested.agree} of them`}.`);
    const asks = ['Why could the left walls be found with one read per bar? What about "the tallest bar at or left of i" made that possible?',
        'The tables made it fast but cost O(n) space, which the scans did not need. When is that trade worth making?',
        'Why could the left table become one number, while the right table could not, in the same pass?',
        'Why is the lower wall enough? Why does the two-pointer version never need the exact taller wall?',
        'Which of these ideas could you use on another problem? Name one problem and the idea.'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
