/** Display-only Python and recorded runs for the Jump Game scene: one algorithm version per step. */
import { recorder, lineIn } from './algorithms.js';
import { JUMP_GAME } from './jump-game-plan.js';

/**
 * The numbers every step runs on. The last index cannot be reached: indices 0..3 all land no farther than 3, and
 * nums[3] is 0, a trap. Past the trap the end CAN be reached from 4, 6 and 7 (4 jumps over the 0 at 5), so the
 * table of good indices has a gap, and the recursion asks about index 3 four times (1, 1, 2, 4: the doubling).
 */
export const JUMP_NUMS = [3, 2, 1, 0, 3, 0, 1, 1];
/** The same numbers with nums[2] = 2: index 2 jumps over the trap to 4, and the last index can be reached. */
export const JUMP_NUMS_TRUE = [3, 2, 2, 0, 3, 0, 1, 1];

/** The indices one jump from index 0 can reach, marked one by one from the left: the reference every version is checked against. */
export function reachable(nums: number[]): boolean[] {
    const seen = nums.map((_, i) => i === 0);
    nums.forEach((x, i) => { if (seen[i]) for (let k = i + 1; k <= i + x && k < nums.length; k++) seen[k] = true; });
    return seen;
}
/** Whether the end can be reached from each index: good[i]. */
export function goodIndices(nums: number[]): boolean[] {
    const n = nums.length, good = nums.map((_, i) => i === n - 1);
    for (let i = n - 2; i >= 0; i--) for (let k = i + 1; k <= Math.min(i + nums[i]!, n - 1); k++) if (good[k]) { good[i] = true; break; }
    return good;
}
const bool = (b: boolean) => (b ? 'True' : 'False');
const list = (xs: number[]) => `[${xs.join(', ')}]`;
const s = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const farthestOf = (nums: number[], i: number) => Math.min(i + nums[i]!, nums.length - 1);
const span = (i: number, f: number) => (f > i ? (f === i + 1 ? `${f}` : `${i + 1}..${f}`) : 'none');

// ── Prep: the landings of one jump from i ──

export const LANDINGS_SOURCE = `def landings(nums, i):
    n = len(nums)
    farthest = min(i + nums[i], n - 1)  # the longest jump, kept inside the list
    return list(range(i + 1, farthest + 1))  # every shorter jump lands too`;

/** One index per call. Per frame: nums, i and farthest (−1: unset), lands (the list returned so far; empty), and texts. */
export function landingsTrace(nums: number[], calls: number[]) {
    const L = lineIn(LANDINGS_SOURCE), n = nums.length;
    const v = { nums, i: -1, farthest: -1, lands: [] as number[], callText: 'call: —', farText: 'farthest: —', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    calls.forEach((i, c) => {
        const last = c === calls.length - 1, f = farthestOf(nums, i);
        Object.assign(v, { i, farthest: -1, lands: [], callText: `call ${c + 1} of ${calls.length}: landings(nums, ${i})`, farText: 'farthest: —', outText: 'returns: —' });
        emit(L('def landings('), c === 0 ? `No loop and nothing to solve: ONE question per call, asked ${calls.length} times. nums[i] is the LONGEST jump allowed from index i; shorter jumps are allowed too. First call: from index ${i}, where can one jump land?`
            : `A new call: from index ${i}, where can one jump land?`);
        Object.assign(v, { farthest: f, farText: `farthest = min(${i} + ${nums[i]}, ${n - 1}) = ${f}` });
        emit(L('farthest = min('), nums[i] === 0 ? `nums[${i}] is 0: the longest jump from ${i} goes nowhere. farthest is ${i} itself.`
            : `The longest jump from ${i} is ${nums[i]}, to index ${i + nums[i]!}${i + nums[i]! > n - 1 ? `, past the end; min keeps it at the last index, ${n - 1}` : ''}. farthest = ${f}.`);
        Object.assign(v, { lands: Array.from({ length: f - i }, (_, k) => i + 1 + k), outText: `returns ${list(Array.from({ length: f - i }, (_, k) => i + 1 + k))}` });
        const said = nums[i] === 0 ? `Nothing: range(${i + 1}, ${f + 1}) is empty. Standing on ${i}, there is no move at all. A 0 is a trap.`
            : `Every index from ${i + 1} to ${f}: ${s(f - i, 'landing')}, one for each jump length from 1 to ${f - i}.`;
        emit(L('return list(range('), last ? `${said}${f === n - 1 ? ` The last index, ${n - 1}, is one jump from ${i}. But can ${i} itself be reached from index 0?` : ''} The whole problem: start on index 0; can the last index be reached? Every version in this scene gives the same answer; they differ in how much they ask.` : said, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Base solution: recursion, try every jump, no memo. O(2ⁿ) ──

export const RECURSION_SOURCE = `def can_reach(nums, i):
    n = len(nums)
    if i == n - 1:
        return True  # standing on the last index
    farthest = min(i + nums[i], n - 1)  # the longest jump, kept inside the list
    for k in range(i + 1, farthest + 1):  # every landing, shortest jump first
        if can_reach(nums, k):
            return True  # a jump to k, then on from k to the end
    return False  # no landing from i leads on to the end

def can_jump_recursive(nums):
    return can_reach(nums, 0)`;

/**
 * can_reach(i): whether the end can be reached from index i, by trying every landing and asking the same question
 * of it. Nothing is remembered. Per frame: nums, asked (how many times each index was asked about), stack (the
 * indices of the calls in progress, outermost first), i, k and farthest (−1 unset), calls, and label texts.
 */
export function recursionTrace(nums: number[]) {
    const L = lineIn(RECURSION_SOURCE), n = nums.length;
    const v = { nums, asked: nums.map(() => 0), stack: [] as number[], i: -1, k: -1, farthest: -1, calls: 0,
        callText: 'call: —', tryText: 'landing: —', outText: 'returns: —', callsText: 'calls = 0' };
    const { trace, emit } = recorder(v);
    emit(L('def can_jump_recursive('), `nums = ${list(nums)}. Start on index 0; nums[i] is the longest jump from i. Can the last index, ${n - 1}, be reached? The plainest correct idea: from index i, try every jump. If the end can be reached from any landing, it can be reached from i.`);
    emit(L('return can_reach(nums, 0)'), 'Ask about index 0: can_reach(nums, 0) means "can the end be reached from index 0?"');
    const reach = (i: number): boolean => {
        v.calls++; v.asked[i]!++; v.stack.push(i);
        const times = v.asked[i]!, again = times > 1 ? ` This is time ${times} that index ${i} is asked about, and it is worked out from scratch again.` : '';
        const here = { i, k: -1, farthest: -1, callText: `can_reach(nums, ${i})`, tryText: 'landing: —', outText: 'returns: —', callsText: `calls = ${v.calls}` };
        Object.assign(v, here);
        if (i === n - 1) {
            emit(L('if i == n - 1'), `Can the end be reached from ${i}? ${i} IS the last index.${again}`);
            Object.assign(v, { outText: 'returns True' });
            emit(L('standing on the last index'), `True: standing on the end.`);
            v.stack.pop();
            return true;
        }
        emit(L('if i == n - 1'), `Can the end be reached from ${i}? ${i} is not the last index, so try its jumps.${again}`);
        const f = farthestOf(nums, i);
        Object.assign(here, { farthest: f }); Object.assign(v, { farthest: f });
        emit(L('farthest = min('), nums[i] === 0 ? `nums[${i}] is 0: no jump from ${i} at all. The loop has nothing to try.` : `The longest jump from ${i} is ${nums[i]}: it can land on ${span(i, f)}. Try each, shortest jump first.`);
        for (let k = i + 1; k <= f; k++) {
            Object.assign(v, here, { k, tryText: `try the jump ${i} → ${k}`, callsText: `calls = ${v.calls}` });
            emit(L('if can_reach(nums, k)'), `Jump to ${k}. Can the end be reached from ${k}? Ask: a new call.`);
            const got = reach(k);
            Object.assign(v, here, { k, tryText: `can_reach(nums, ${k}) → ${bool(got)}`, callsText: `calls = ${v.calls}` });
            emit(L('if can_reach(nums, k)'), got ? `Back at ${i}: the end can be reached from ${k}. So it can from ${i}.` : `Back at ${i}: not from ${k}.${k < f ? ' Try the next landing.' : ''}`);
            if (got) {
                v.outText = 'returns True';
                emit(L('then on from k to the end'), `True, handed back to the call that asked. It is not kept.`);
                v.stack.pop();
                return true;
            }
        }
        Object.assign(v, here, { tryText: 'landing: —', outText: 'returns False', callsText: `calls = ${v.calls}` });
        emit(L('return False'), nums[i] === 0 ? `Index ${i} is a trap: False. It is handed back and forgotten.` : `No landing from ${i} leads on to the end: False. It is handed back and forgotten.`);
        v.stack.pop();
        return false;
    };
    const answer = reach(0);
    const most = v.asked.indexOf(Math.max(...v.asked));
    Object.assign(v, { i: -1, k: -1, farthest: -1, callText: 'call: —', tryText: 'landing: —', outText: `answer = ${bool(answer)}`, callsText: `calls = ${v.calls}` });
    emit(L('return can_reach(nums, 0)'), `${bool(answer)}. Why it is right: every sequence of jumps from index 0 was tried, landing by landing, until one reached the end${answer ? '' : ', and none did'}. Cost: ${s(v.calls, 'call')} for ${n} indices, and index ${most} alone was asked about ${s(v.asked[most]!, 'time')} (the row "asked"). Each index has ONE answer, yet it is worked out again every time a jump lands on it. When the answer is False every path is tried, and on numbers like these the calls double with each index before the trap: O(2ⁿ) time in the worst case. The space is O(n), for the calls in progress.`, 'Done');
    return trace;
}

// ── Leap 1: the answer from i depends only on i, so keep it in a table filled from the right. O(n²) ──

export const TABLE_SOURCE = `def can_jump_table(nums):
    n = len(nums)
    good = [False] * n  # good[i]: the end can be reached from index i
    good[n - 1] = True  # the last index is the end
    for i in range(n - 2, -1, -1):  # from the right: every landing is decided first
        farthest = min(i + nums[i], n - 1)
        for k in range(i + 1, farthest + 1):
            if good[k]:
                good[i] = True  # a jump to k, then on to the end
                break
    return good[0]`;

/**
 * The table: good[i] (1 True, 0 False), filled from the right. Per frame: nums, good, done (the lowest index whose
 * entry is final; n: none yet), i, k and farthest (−1), hit (1 good[k], 0 not, −1 none yet), checks, and texts.
 */
export function tableTrace(nums: number[]) {
    const L = lineIn(TABLE_SOURCE), n = nums.length, top = L('def can_jump_table('), base = recursionTrace(nums).at(-1)!, leap = JUMP_GAME.leaps[0]!;
    const v = { nums, good: nums.map(() => 0), done: n, i: -1, k: -1, farthest: -1, hit: -1, checks: 0,
        keyText: 'key point: —', iText: 'i: —', cmpText: 'good[k]: —', checksText: 'checks = 0' };
    const { trace, emit } = recorder(v);
    const asked = base.asked as number[], most = asked.indexOf(Math.max(...asked));
    emit(top, `The base solution made ${base.calls} calls for ${n} indices. Before any new code, look at the row "asked": ${list(asked)}. Index ${most} was asked about ${s(asked[most]!, 'time')}, and each time the whole question was worked out again.`);
    emit(top, `The question for this leap: ${leap.question}`);
    v.keyText = 'key point: one answer per index';
    emit(top, `Key point 1: no. nums never changes, so whether the end can be reached from ${most} is the same every time it is asked. There are only ${n} different questions, one per index.`);
    v.keyText = 'key point: fill good from the right';
    emit(top, 'Key point 2: keep each answer in good[i]. The answer for i needs only the answers for its landings, which are all to its right. So fill good from the right: every landing is decided before it is needed.');
    v.keyText = 'key point: a call becomes a lookup';
    emit(top, 'Key point 3: the body of can_reach becomes the body of a loop over i, and the call can_reach(nums, k) becomes the lookup good[k].');
    emit(L('good = [False] * n'), `A table of ${n} entries, all False until shown otherwise.`);
    v.good[n - 1] = 1; v.done = n - 1;
    emit(L('good[n - 1] = True'), `good[${n - 1}] = True: index ${n - 1} is the end.`);
    for (let i = n - 2; i >= 0; i--) {
        const f = farthestOf(nums, i);
        Object.assign(v, { i, k: -1, farthest: f, hit: -1, iText: `i = ${i}, landings ${span(i, f)}`, cmpText: 'good[k]: —' });
        emit(L('farthest = min('), nums[i] === 0 ? `i = ${i}: nums[${i}] is 0, no landings. The inner loop has nothing to look up.` : `i = ${i}: a jump lands on ${span(i, f)}. Their entries are final already.`);
        let found = false;
        for (let k = i + 1; k <= f; k++) {
            const hit = v.good[k] === 1; v.checks++;
            Object.assign(v, { k, hit: hit ? 1 : 0, cmpText: `good[${k}]: ${bool(hit)}`, checksText: `checks = ${v.checks}` });
            emit(L('if good[k]'), hit ? `good[${k}] is True: from ${k} the end can be reached. One lookup, where the recursion made a call.` : `good[${k}] is False.${k < f ? ' Next landing.' : ''}`);
            if (hit) {
                v.good[i] = 1; v.done = i;
                emit(L('good[i] = True'), `good[${i}] = True: a jump to ${k}, then on to the end. break: one good landing is enough.`);
                found = true; break;
            }
        }
        if (!found) {
            v.done = i;
            Object.assign(v, { k: -1, hit: -1, cmpText: 'good[k]: —' });
            emit(L('for k in range(i + 1'), nums[i] === 0 ? `Index ${i} is a trap: good[${i}] stays False.` : `No landing from ${i} is good: good[${i}] stays False.`);
        }
    }
    Object.assign(v, { i: -1, k: -1, farthest: -1, hit: -1, iText: 'i: —', cmpText: `answer = good[0] = ${bool(v.good[0] === 1)}`, keyText: 'key point: O(n²) time, O(n) space' });
    emit(L('return good[0]'), `good[0] is ${bool(v.good[0] === 1)}, as in the base solution. Why it is right: by induction from the right, good[i] is True exactly when some landing of i is good, which is the recursion's own rule. Cost: ${s(v.checks, 'check')}, where the recursion made ${base.calls} calls. Each index looks up at most its nums[i] landings, at most n − 1: O(n²) time in the worst case, and O(n) space for the table. Notice which landing each break stopped at.`, 'Done');
    return trace;
}

// ── Leap 2: only the leftmost good index matters, so one number replaces the table. O(n), O(1) ──

export const GOAL_SOURCE = `def can_jump_goal(nums):
    n = len(nums)
    goal = n - 1  # the leftmost index known to reach the end
    for i in range(n - 2, -1, -1):
        if i + nums[i] >= goal:  # the longest jump from i reaches goal
            goal = i  # so the end can be reached from i, further left
    return goal == 0`;

/**
 * Per frame: nums, good (drawn only, not kept by the code: 1 good, 0 not, for the indices decided), done, i (−1),
 * goal, land (i + nums[i]; −1), hit (1 reaches goal, 0 not, −1), steps, and texts.
 */
export function goalTrace(nums: number[]) {
    const L = lineIn(GOAL_SOURCE), n = nums.length, top = L('def can_jump_goal('), leap = JUMP_GAME.leaps[1]!;
    const table = tableTrace(nums), stops = table.filter(f => f.line === lineIn(TABLE_SOURCE)('good[i] = True')).map(f => `from ${f.i} at ${f.k}`);
    const v = { nums, good: nums.map(() => 0), done: n, i: -1, goal: -1, land: -1, hit: -1, steps: 0,
        keyText: 'key point: —', iText: 'i: —', cmpText: 'i + nums[i] >= goal: —', goalText: 'goal: —' };
    const { trace, emit } = recorder(v);
    emit(top, `The last version made ${table.at(-1)!.checks} checks. Look at where its inner loop stopped: ${stops.length ? `${stops.join(', ')}. Each time at the FIRST good index to the right of i.` : 'it never found a good landing at all.'} The loop looks at the landings from the left, so the first good one it meets is the leftmost good index after i.`);
    emit(top, `The question for this leap: ${leap.question}`);
    v.keyText = 'key point: only the leftmost good index';
    emit(top, 'Key point 1: call the leftmost good index to the right of i goal. If ANY good index is within one jump of i, goal is too: it is no farther away, and a shorter jump lands on it.');
    v.keyText = 'key point: good[i] = i + nums[i] >= goal';
    emit(top, 'Key point 2: so i is good exactly when its longest jump reaches goal: i + nums[i] >= goal. And then i is the new goal, being further left.');
    v.keyText = 'key point: one number for the table';
    emit(top, 'Key point 3: one number replaces the table and the inner loop: no farthest, no break. The good row below is only drawn, not kept.');
    Object.assign(v, { goal: n - 1, goalText: `goal = ${n - 1}` });
    v.good[n - 1] = 1; v.done = n - 1;
    emit(L('goal = n - 1'), `goal starts at the last index, ${n - 1}: the end can be reached from the end.`);
    for (let i = n - 2; i >= 0; i--) {
        const land = i + nums[i]!, hit = land >= v.goal; v.steps++;
        Object.assign(v, { i, land, hit: hit ? 1 : 0, done: i, iText: `i = ${i}`, cmpText: `${i} + ${nums[i]} >= ${v.goal}: ${bool(hit)}` });
        if (hit) v.good[i] = 1;
        emit(L('if i + nums[i] >= goal'), hit ? `${i} + ${nums[i]} = ${land} >= ${v.goal}: the longest jump from ${i} reaches goal, so a jump lands exactly on it.`
            : `${i} + ${nums[i]} = ${land} < ${v.goal}: every landing from ${i} falls short of goal, and every good index is at goal or past it. The end cannot be reached from ${i}.`);
        if (hit) {
            Object.assign(v, { goal: i, goalText: `goal = ${i}` });
            emit(L('goal = i'), `goal = ${i}: the end can be reached from ${i}, and it is the leftmost such index yet.`);
        }
    }
    Object.assign(v, { i: -1, land: -1, hit: -1, iText: 'i: —', cmpText: `goal == 0: ${bool(v.goal === 0)}`, keyText: 'key point: O(n) time, O(1) space' });
    emit(L('return goal == 0'), `goal is ${v.goal}${v.goal === 0 ? ': the end can be reached from index 0. True' : `, not 0: False`}, as before. Why it is right: after each i, goal is the leftmost index from which the end can be reached, among i..${n - 1}; it equals the first True in the last version's table. Cost: ${s(v.steps, 'step')} of one comparison each, where the table made ${table.at(-1)!.checks} checks: O(n) time, and O(1) space. But it read every index from the right, and only the last step could say anything about index 0.`, 'Done');
    return trace;
}

// ── Leap 3: the reachable indices are an unbroken run 0..reach, so carry reach from the left. O(n), O(1) ──

export const REACH_SOURCE = `def can_jump_reach(nums):
    n = len(nums)
    reach = 0  # the farthest index known to be reachable from 0
    for i in range(n):
        if i > reach:
            return False  # no jump lands on i, so none lands past it
        reach = max(reach, i + nums[i])
    return True`;

/** Per frame: nums, i (−1), seen (the last index whose jump reach has taken in; −1), reach, land (i + nums[i]; −1), hit (1: i > reach, 0 not, −1), steps, and texts. */
export function reachTrace(nums: number[]) {
    const L = lineIn(REACH_SOURCE), n = nums.length, top = L('def can_jump_reach('), leap = JUMP_GAME.leaps[2]!, last = goalTrace(nums).at(-1)!;
    const v = { nums, i: -1, seen: -1, reach: 0, land: -1, hit: -1, steps: 0, keyText: 'key point: —', iText: 'i: —', cmpText: 'i > reach: —', reachText: 'reach: —' };
    const { trace, emit } = recorder(v);
    const from0 = reachable(nums), run = from0.lastIndexOf(true);
    if (from0.slice(0, run + 1).some(x => !x)) throw new Error('the reachable indices are not an unbroken run');
    emit(top, `The last version read all ${n} indices from the right, and only its last step was about index 0: goal ended at ${last.goal}. Turn it round. From index 0, which indices can be landed on at all? Here: ${run === 0 ? 'only 0 itself' : `0 to ${run}`}${run < n - 1 ? `, and nothing past ${run}` : ''}.`);
    emit(top, `The question for this leap: ${leap.question}`);
    v.keyText = 'key point: reachable indices are an unbroken run';
    emit(top, 'Key point 1: if index i can be reached, so can every index before it. The last jump onto i left from some j < i, and a shorter jump from j lands on any index between j and i. So the reachable indices are an unbroken run, 0..reach, with no gaps.');
    v.keyText = 'key point: one number, reach';
    emit(top, 'Key point 2: so one number describes them all: reach, the farthest reachable index. Each reachable i stretches it to max(reach, i + nums[i]).');
    v.keyText = 'key point: i > reach ends it';
    emit(top, 'Key point 3: walk i from 0. If i > reach, no jump lands on i, and none lands past it either: stop with False. Jump Game II, the next scene, rests on this same fact: its layers are unbroken runs.');
    v.reachText = 'reach = 0';
    emit(L('reach = 0'), 'Only index 0 is known to be reachable: we start there.');
    for (let i = 0; i < n; i++) {
        const hit = i > v.reach; v.steps++;
        Object.assign(v, { i, land: -1, hit: hit ? 1 : 0, iText: `i = ${i}`, cmpText: `${i} > ${v.reach}: ${bool(hit)}` });
        emit(L('if i > reach'), hit ? `${i} > ${v.reach}: index ${i} is past the run. No jump from 0..${v.reach} lands on it.` : `${i} <= ${v.reach}: index ${i} is in the run, so it can be reached.`);
        if (hit) {
            v.cmpText = 'answer = False';
            emit(L('return False'), `False, as every version found. Index ${i} cannot be reached, and nothing past it can: a jump onto a later index would have to leave from 0..${v.reach}. Why it is right: the run 0..reach holds exactly the reachable indices among those scanned. Cost: it stopped after ${s(v.steps, 'step')} of ${n}, never reading ${i}..${n - 1}: O(n) time at most, O(1) space. And it ends with reach, the farthest the jumps can go.`, 'Done');
            return trace;
        }
        const old = v.reach; v.land = i + nums[i]!; v.reach = Math.max(old, v.land); v.seen = i;
        Object.assign(v, { reachText: `reach = max(${old}, ${i} + ${nums[i]}) = ${v.reach}` });
        emit(L('reach = max('), v.reach > old ? `From ${i} the longest jump lands on ${v.land}: the run grows to 0..${v.reach}.` : nums[i] === 0 ? `nums[${i}] is 0: ${i} adds nothing. The run stays 0..${old}.` : `From ${i} the longest jump lands on ${v.land}, inside the run: it stays 0..${old}.`);
    }
    Object.assign(v, { i: -1, land: -1, hit: -1, iText: 'i: —', cmpText: 'answer = True' });
    emit(L('return True'), `True: every index was in the run, the last one included. Why it is right: the run 0..reach holds exactly the reachable indices. Cost: ${s(v.steps, 'step')}, O(n) time, O(1) space.`, 'Done');
    return trace;
}

// ── Compare and reflect ──

/** The base solution's calls and the final version's steps. */
export const jumpGameCost = (nums: number[]) => ({ calls: recursionTrace(nums).at(-1)!.calls as number, steps: reachTrace(nums).at(-1)!.steps as number });

/** The answers of the four versions on nums. */
export const jumpGameAnswers = (nums: number[]): boolean[] => {
    const t = tableTrace(nums).at(-1)!, g = goalTrace(nums).at(-1)!, r = reachTrace(nums).at(-1)!;
    return [recursionTrace(nums).at(-1)!.outText === 'answer = True', (t.good as number[])[0] === 1, g.goal === 0, r.cmpText === 'answer = True'];
};

/** Every list of 1..maxLen numbers from 0..maxJump: whether all four versions agree with the reference on each, and how many are True. */
export function jumpGameAgreement(maxLen: number, maxJump: number) {
    let arrays = 0, agree = 0, yes = 0;
    const walk = (nums: number[]) => {
        if (nums.length) {
            arrays++;
            const want = reachable(nums).at(-1)!;
            if (want) yes++;
            if (jumpGameAnswers(nums).every(x => x === want)) agree++;
        }
        if (nums.length < maxLen) for (let x = 0; x <= maxJump; x++) walk([...nums, x]);
    };
    walk([]);
    return { arrays, agree, yes };
}

/** The farthest reach on nums after the whole scan (or where it stopped). */
const finalReach = (nums: number[]) => reachTrace(nums).at(-1)!.reach as number;

/** Per frame: nums, reach, other (the changed numbers) and otherReach, changed (the index changed), and label texts. One frame per point to compare or reflect on. */
export function jumpGameReflectTrace(nums: number[], other: number[], tested: { arrays: number; agree: number; yes: number }, maxLen: number, maxJump: number) {
    const c = jumpGameCost(nums), answer = reachable(nums).at(-1)!, otherAnswer = reachable(other).at(-1)!, n = nums.length;
    const changed = nums.findIndex((x, k) => x !== other[k]);
    const reaches: number[] = []; { let r = 0; for (let i = 0; i < other.length && i <= r; i++) { r = Math.max(r, i + other[i]!); reaches.push(r); } }
    const v = { nums, reach: finalReach(nums), other, otherReach: -1, changed: -1,
        baseText: `recursion: ${c.calls} calls, O(2ⁿ) time, O(n) space`, midText: 'table: O(n²); goal: O(n)', finalText: `farthest reach: ${c.steps} steps, O(n) time, O(1) space`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same numbers: the recursion and the farthest reach both answer ${bool(answer)}. The recursion made ${c.calls} calls; the farthest reach took ${c.steps} steps${answer ? '' : `, and stopped at index ${c.steps - 1}`}.`);
    emit(1, `Not only on these numbers: all four versions were run on every list of 1 to ${maxLen} numbers from 0 to ${maxJump} (${tested.arrays} lists, ${tested.yes} of them True) when this lesson was built, and they agreed on ${tested.agree === tested.arrays ? 'every one' : `${tested.agree} of them`}.`);
    Object.assign(v, { otherReach: finalReach(other), changed });
    emit(1, `Change one number: nums[${changed}] = ${other[changed]} instead of ${nums[changed]} (the second row). Now index ${changed} jumps over the 0 at index ${nums.indexOf(0)}, and reach grows ${reaches.join(', ')}: the last index, ${other.length - 1}, is in the run. ${bool(otherAnswer)}, and every version agrees.`);
    const asks = ['Why could the table be filled from the right? What does good[i] need, and where is it?',
        'In the table, each break stopped at the index the goal version keeps. Why is the leftmost good index the only one that matters?',
        'Why are the indices reachable from 0 always an unbroken run? Would that still hold if nums[i] were the ONLY jump allowed from i, not the longest?',
        `The goal version read all ${n} indices; the reach version stopped at the first one it could not reach. Why may it stop there, without looking at the rest?`,
        'Jump Game II, the next scene, asks for the FEWEST jumps to the end. Which fact from the last leap would you expect it to use, and how?'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
