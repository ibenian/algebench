/** Display-only Python and recorded runs for the progressive-algorithm-optimization lesson: one algorithm version per step. */
export type Value = number | string | number[];
/** One execution snapshot: every key is present in every frame of a trace, so bindings never miss a column. */
export type Frame = Record<string, Value> & { line: number; message: string; status: 'Running' | 'Done' };

/** Records full copies of `vars` (arrays sliced) with the active one-based source line. */
export function recorder<V extends Record<string, Value>>(vars: V) {
    const trace: (V & Frame)[] = [];
    const emit = (line: number, message: string, status: Frame['status'] = 'Running') => {
        const copy = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, Array.isArray(v) ? v.slice() : v]));
        trace.push({ ...copy, line, message, status } as unknown as V & Frame);
    };
    return { trace, emit };
}
/** The 1-based line of source holding text. */
export const lineIn = (source: string) => (text: string): number => {
    const i = source.split('\n').findIndex(l => l.includes(text));
    if (i < 0) throw new Error(`no line holds ${JSON.stringify(text)}`);
    return i + 1;
};

/** The input every Jump Game II step runs on: the last index can be reached, in 3 jumps at the fewest. */
export const NUMS = [2, 3, 1, 1, 2, 1, 4];

// ── Jump Game II. Base solution: pure recursion (no loop, no table), exponential ──

export const RECURSION_SOURCE = `def fewest(nums, i, j):
    if i == 0:
        return 0  # we start on index 0
    if j < 0:
        return len(nums)  # no index left to ask: more than any real answer
    best = fewest(nums, i, j - 1)  # the best last jump from before j
    if j + nums[j] >= i:  # a jump from j can land on i
        best = min(best, fewest(nums, j, j - 1) + 1)
    return best

def min_jumps_recursive(nums):
    n = len(nums)
    return fewest(nums, n - 1, n - 2)

# The same recursion read forward: the fewest jumps from index i to the last index.
# step is the longest first jump still allowed.
def fewest_forward(nums, i, step):
    last = len(nums) - 1
    if i == last:
        return 0  # already on the last index
    if step == 0:
        return len(nums)  # no jump length left to try: more than any real answer
    best = fewest_forward(nums, i, step - 1)  # the best first jump shorter than step
    if i + step <= last:  # a jump of this length stays inside the list
        best = min(best, fewest_forward(nums, i + step, nums[i + step]) + 1)
    return best

def min_jumps_forward(nums):
    return fewest_forward(nums, 0, nums[0])

# The first recursion with a memo: the fewest jumps to each index is worked out once.
def fewest_memo(nums, i, j, memo):
    if i == 0:
        return 0  # we start on index 0
    if j < 0:
        return len(nums)  # no index left to ask: more than any real answer
    best = fewest_memo(nums, i, j - 1, memo)  # the best last jump from before j
    if j + nums[j] >= i:  # a jump from j can land on i
        if j not in memo:
            memo[j] = fewest_memo(nums, j, j - 1, memo)  # the fewest jumps to j, kept
        best = min(best, memo[j] + 1)
    return best

def min_jumps_memo(nums):
    n = len(nums)
    return fewest_memo(nums, n - 1, n - 2, {})`;

/**
 * Pure recursion: fewest(i, j) is the fewest jumps to index i when the last jump leaves from index j or an earlier
 * one. Nothing is remembered. Per frame: nums, asked (how many times "the fewest jumps to index x" was asked), i and
 * j (−1 unset), land (j + nums[j]; −1), hit (1 when j reaches i, 0 not, −1 not asked), calls and depth (calls made;
 * calls in progress), and label texts.
 */
export function recursionTrace(nums: number[]) {
    const L = lineIn(RECURSION_SOURCE), n = nums.length;
    const v = { nums, asked: nums.map(() => 0), i: -1, j: -1, land: -1, hit: -1, calls: 0, depth: 0,
        callText: 'call: —', cmpText: 'j + nums[j] >= i: —', bestText: 'best: —', callsText: 'calls = 0', depthText: 'calls in progress = 0' };
    const { trace, emit } = recorder(v);
    const none = (x: number) => (x === n ? 'none yet' : `${x}`);
    emit(L('def min_jumps_recursive('), `nums[i] is the longest jump allowed from index i, and the last index can be reached. The question: the fewest jumps from index 0 to index ${n - 1}. The plainest correct idea: the last jump to an index i leaves from some earlier index j that can reach i, so the fewest jumps to i is one more than the fewest jumps to the best such j.`);
    emit(L('return fewest(nums, n - 1, n - 2)'), `Ask for the last index: fewest(nums, ${n - 1}, ${n - 2}) means "the fewest jumps to index ${n - 1}, when the last jump leaves from index ${n - 2} or an earlier one".`);
    const fewest = (i: number, j: number, depth: number): number => {
        v.calls++;
        const fresh = i === 0 || j === i - 1;
        if (fresh) v.asked[i]!++;
        const times = v.asked[i]!, again = fresh && times > 1 ? ` This is time ${times} that the fewest jumps to index ${i} is asked for, and it is worked out from scratch again.` : '';
        const here = { i, j, land: -1, hit: -1, depth, callText: `fewest(nums, ${i}, ${j})`, cmpText: 'j + nums[j] >= i: —', bestText: 'best: —', callsText: `calls = ${v.calls}`, depthText: `calls in progress = ${depth}` };
        if (i === 0) {
            Object.assign(v, here, { j: -1 });
            emit(L('return 0'), `The fewest jumps to index 0: we start there, so 0.${again}`);
            return 0;
        }
        if (j < 0) {
            Object.assign(v, here, { bestText: `best = ${n}` });
            emit(L('return len(nums)'), `No index is left to ask about index ${i}: ${n} stands for "no way yet", more than any real answer.`);
            return n;
        }
        if (fresh) {
            Object.assign(v, here);
            emit(L('def fewest('), `A question: the fewest jumps to index ${i}. Each earlier index, from ${i - 1} down to 0, gets one call that asks whether it can make the last jump.${again}`);
        }
        let best = fewest(i, j - 1, depth + 1);
        const land = j + nums[j]!, hit = land >= i, mine = { ...here, land, callsText: `calls = ${v.calls}`, cmpText: `${j} + ${nums[j]} >= ${i}: ${hit ? 'True' : 'False'}` };
        Object.assign(v, mine, { hit: hit ? 1 : 0, bestText: `best = ${best}` });
        emit(L('if j + nums[j] >= i'), hit ? `Index ${j}: a jump from it reaches as far as ${land}, so it can land on ${i}. How few jumps reach ${j}? Ask.` : `Index ${j}: a jump from it reaches only as far as ${land}, not ${i}. best stays ${none(best)}.`);
        if (hit) {
            const sub = fewest(j, j - 1, depth + 1), old = best;
            best = Math.min(old, sub + 1);
            Object.assign(v, mine, { hit: 1, callsText: `calls = ${v.calls}`, bestText: `best = min(${old}, ${sub} + 1) = ${best}` });
            emit(L('best = min(best, fewest('), `Back at index ${i}: index ${j} costs ${sub}, and one more jump lands on ${i}: ${sub + 1}. ${best < old ? `Better than ${none(old)}.` : `No better than ${old}.`}`);
        }
        return best;
    };
    const answer = fewest(n - 1, n - 2, 1);
    Object.assign(v, { i: -1, j: -1, land: -1, hit: -1, depth: 0, callText: 'call: —', cmpText: 'j + nums[j] >= i: —', bestText: `answer = ${answer}`, depthText: 'calls in progress = 0' });
    emit(L('return fewest(nums, n - 1, n - 2)'), `The answer is ${answer}. It took ${v.calls} calls for ${n} ${n === 1 ? 'index' : 'indices'}: the fewest jumps to index 0 alone was asked for ${v.asked[0]} time${v.asked[0] === 1 ? '' : 's'} (the row "asked" counts them). Each index has ONE answer, yet it is worked out again every time it is needed. In the worst case the calls double with every added number: O(2ⁿ) time. The space is O(n), for the calls in progress.`, 'Done');
    return trace;
}

// ── Jump Game II. Leap 1: the table, O(n²) ──

export const DP_SOURCE = `def min_jumps_table(nums):
    n = len(nums)
    dp = [0] * n  # dp[i]: the fewest jumps that reach index i
    for i in range(1, n):
        best = n  # more than any real answer
        for j in range(i):
            if j + nums[j] >= i:  # a jump from j can land on i
                best = min(best, dp[j] + 1)
        dp[i] = best
    return dp[n - 1]`;

/**
 * The O(n²) table: for each index i, every earlier index j is asked whether it can jump to i. Per frame: nums, dp,
 * done (how many dp entries are final), i and j (−1 unset), land (j + nums[j]; −1), hit (1 when j reaches i, 0 not,
 * −1 not asked), best (−1 unset), checks (how many j were asked so far), and label texts.
 */
export function dpTrace(nums: number[]) {
    const L = lineIn(DP_SOURCE), n = nums.length, rec = recursionTrace(nums).at(-1)!, asked0 = (rec.asked as number[])[0]!;
    const v = { nums, dp: nums.map(() => 0), done: 0, i: -1, j: -1, land: -1, hit: -1, best: -1, checks: 0,
        keyText: 'key point: —', iText: 'i: —', jText: 'j: —', cmpText: 'j + nums[j] >= i: —', bestText: 'best: —', checksText: 'checks = 0' };
    const { trace, emit } = recorder(v);
    const top = L('def min_jumps_table(');
    emit(top, `The recursion made ${rec.calls} calls for ${n} ${n === 1 ? 'index' : 'indices'}, and asked for the fewest jumps to index 0 alone ${asked0} time${asked0 === 1 ? '' : 's'}. Before any new code, look at those repeats.`);
    emit(top, 'The question for this leap: The recursion asks for the fewest jumps to the same index again and again. Can the answer ever be different?');
    v.keyText = 'key point: one answer per index';
    emit(top, 'Key point 1: no. fewest(nums, j, j − 1), the fewest jumps to index j, depends on j and nothing else. So there are only n different answers, one per index, however many times each is asked for.');
    v.keyText = 'key point: work it out once, store it';
    emit(top, 'Key point 2: so work each answer out once and store it: dp[j] holds the fewest jumps that reach index j. The call fewest(nums, j, j − 1) becomes the lookup dp[j].');
    v.keyText = 'key point: the calls down j are a loop';
    emit(top, 'Key point 3: the calls that step j down to 0 are a loop over j. And a question about i only needs answers for EARLIER indices, so fill dp from left to right: every answer i needs is already stored. The new code keeps the same test and the same min.');
    emit(L('n = len(nums)'), 'The same rule as the recursion: the fewest jumps to i is one more than the cheapest earlier index that can jump to i.');
    v.done = 1;
    emit(L('dp = [0] * n'), 'dp[i] will hold the fewest jumps that reach index i. dp[0] = 0 is already right: we start there.');
    for (let i = 1; i < n; i++) {
        Object.assign(v, { i, j: -1, land: -1, hit: -1, iText: `i = ${i}`, jText: 'j: —', cmpText: 'j + nums[j] >= i: —' });
        emit(L('for i in range(1, n)'), `Fill dp[${i}]. Every index before ${i} already has its final dp value.`);
        v.best = n; v.bestText = `best = ${n}`;
        emit(L('best = n'), `best starts at ${n}, more than any real answer, so the first index that reaches ${i} replaces it.`);
        for (let j = 0; j < i; j++) {
            const land = j + nums[j]!, hit = land >= i;
            Object.assign(v, { j, land, hit: -1, jText: `j = ${j}`, cmpText: 'j + nums[j] >= i: —' });
            emit(L('for j in range(i)'), `Ask index ${j}: can a jump from it land on ${i}?`);
            v.checks++; v.checksText = `checks = ${v.checks}`;
            v.hit = hit ? 1 : 0; v.cmpText = `${j} + ${nums[j]} >= ${i}: ${hit ? 'True' : 'False'}`;
            emit(L('if j + nums[j] >= i'), hit ? `From ${j} a jump reaches as far as ${land}, so it can land on ${i}.` : `From ${j} a jump reaches only as far as ${land}: not ${i}.`);
            if (hit) {
                const old = v.best; v.best = Math.min(old, v.dp[j]! + 1); v.bestText = `best = min(${old}, ${v.dp[j]} + 1) = ${v.best}`;
                emit(L('best = min(best, dp[j] + 1)'), v.best < old ? `Index ${j} costs dp[${j}] = ${v.dp[j]} jumps, a lookup and not a call, and one more lands on ${i}: ${v.dp[j]! + 1}. Better than ${old}.` : `Through ${j} it would take ${v.dp[j]} + 1 = ${v.dp[j]! + 1} jumps: no better than ${old}.`);
            }
        }
        v.dp[i] = v.best; v.done = i + 1; v.j = -1; v.land = -1; v.hit = -1;
        emit(L('dp[i] = best'), `dp[${i}] = ${v.best}: the fewest jumps to index ${i}. It took ${i} check${i === 1 ? '' : 's'} to find.`);
    }
    v.i = -1; v.keyText = 'key point: O(n²) time, O(n) space';
    emit(L('return dp[n - 1]'), `The answer is dp[${n - 1}] = ${v.dp[n - 1]}, the same as the recursion. Why it is right: it is the recursion's rule, with each answer looked up instead of recomputed. Cost: ${v.checks} checks for ${n} numbers, 1 + 2 + … + ${n - 1} = n(n − 1)/2, where the recursion made ${rec.calls} calls and can double with every added number. That is O(n²) time, and O(n) space for the table.`, 'Done');
    return trace;
}

/** The fewest jumps to every index (breadth-first): what every version must agree with. */
export function distances(nums: number[]): number[] {
    const d = nums.map(() => -1), queue = [0]; d[0] = 0;
    for (const i of queue) for (let k = i + 1; k <= Math.min(nums.length - 1, i + nums[i]!); k++) if (d[k]! < 0) { d[k] = d[i]! + 1; queue.push(k); }
    return d;
}
const span = (a: number, b: number) => (a === b ? `index ${a}` : `indices ${a}..${b}`);

// ── Prep: can a jump from j land on i ──

export const CAN_LAND_SOURCE = `def can_land(nums, j, i):
    far = j + nums[j]  # the farthest index a jump from j lands on
    return j < i <= far  # any index after j, up to far`;

/** One decision per call. Per frame: nums, j, i, far (−1 not worked out), ok (−1 undecided, 0, 1), and label texts. */
export function canLandTrace(nums: number[], calls: [number, number][]) {
    const L = lineIn(CAN_LAND_SOURCE);
    const v = { nums, j: 0, i: 0, far: -1, ok: -1, callText: 'call: —', farText: 'far: —', okText: 'returns: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([j, i], c) => {
        const far = j + nums[j]!, ok = j < i && i <= far, last = c === calls.length - 1;
        Object.assign(v, { j, i, far: -1, ok: -1, callText: `call ${c + 1} of ${calls.length}: can_land(nums, ${j}, ${i})`, farText: 'far: —', okText: 'returns: —' });
        emit(L('def can_land('), c === 0 ? `There is no loop here: the function makes ONE decision, and it is called ${calls.length} times. nums[j] is the LONGEST jump allowed from j; shorter jumps are allowed too. First call: can a jump from ${j} land on ${i}?`
            : `A new call, not the next pass of a loop: can a jump from ${j} land on ${i}?`);
        v.far = far; v.farText = `far = ${j} + ${nums[j]} = ${far}`;
        emit(L('far = j + nums[j]'), `nums[${j}] = ${nums[j]}, so the longest jump from ${j} lands on ${far}. Shorter jumps land on every index in between (lit).`);
        v.ok = ok ? 1 : 0; v.okText = `returns ${j} < ${i} <= ${far}: ${ok ? 'True' : 'False'}`;
        const said = ok ? (i === far ? `${i} is exactly as far as the longest jump goes: yes.` : `${i} is nearer than ${far}, so a shorter jump lands on it: yes.`) : `${i} is past ${far}: no jump from ${j} gets there.`;
        emit(L('return j < i <= far'), last ? `${said} The whole rule: from j you can land on EVERY index after j up to j + nums[j], not only the farthest one. Everything in this scene rests on that.` : said, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Leap 1. Breadth-first search over the jumps ──

export const BFS_SOURCE = `from collections import deque

def min_jumps_bfs(nums):
    n = len(nums)
    dist = [-1] * n  # -1: not reached yet
    dist[0] = 0
    queue = deque([0])
    while queue:
        i = queue.popleft()
        for k in range(i + 1, min(i + nums[i], n - 1) + 1):
            if dist[k] == -1:
                dist[k] = dist[i] + 1
                if k == n - 1:
                    return dist[k]  # the last index: its first arrival is the shortest
                queue.append(k)
    return dist[n - 1]  # reached only when nums has one index`;

/**
 * Per frame: nums, dist (−1 not reached), shade (the layer each index is drawn in; −1 none), queue, i and k (−1 unset),
 * far (the last index a jump from i lands on; −1), looks (edges looked at), and label texts. For the search drawn as a
 * tree: par (the index each was first reached from; −1 none yet), wait (1 while in the queue: the frontier), and tx, ty
 * (where each index stands: one row per distance, in index order; the same in every frame).
 */
export function bfsTrace(nums: number[], dp: number[]) {
    const L = lineIn(BFS_SOURCE), n = nums.length;
    // Where each index stands in the tree: row = its distance, spread in index order about the tree's middle.
    const rows = dp.map(d => dp.filter(x => x === d).length), seen = new Map<number, number>();
    const tx = dp.map((d, k) => { const at = seen.get(d) ?? 0; seen.set(d, at + 1); return (at - (rows[k]! - 1) / 2) * 1.5; }), ty = dp.map(d => -d * 1.5);
    const v = { nums, dist: dp.slice(), shade: nums.map(() => -1), queue: [] as number[], i: -1, k: -1, far: -1, looks: 0,
        par: nums.map(() => -1), wait: nums.map(() => 0), tx, ty,
        keyText: 'key point: —', iText: 'i: —', kText: 'k: —', looksText: 'edges looked at = 0', frontText: 'frontier: —' };
    const { trace, emit } = recorder(v);
    const front = () => { v.wait = nums.map((_, k) => v.queue.includes(k) ? 1 : 0); v.frontText = `frontier (in the queue): ${v.queue.length ? v.queue.join(', ') : '—'}`; };
    const done = (line: number) => {
        Object.assign(v, { i: -1, k: -1, far: -1, iText: 'i: —', kText: 'k: —', keyText: 'key point: same answers as the table' });
        emit(line, `dist = [${v.dist.join(', ')}], the same as dp, and the answer is ${v.dist[n - 1]}. Why it is right: the queue hands out indices in order of distance, so the first time an index is reached is by a shortest path. Cost: it looked at ${v.looks} edges; an array can have about n²/2 of them, so this is still O(n²) time and O(n) space. Nothing is faster yet. What we gained is a picture with structure in it.`, 'Done');
    };
    const top = L('def min_jumps_bfs(');
    emit(top, `The table is full: dp = [${dp.join(', ')}]. Every value is "one more than the cheapest index that can jump here". Before any new code, look at that rule again.`);
    emit(top, 'The question for this leap: Is there another way to interpret the minimum number of jumps? What else is counted one move at a time, taking the fewest moves?');
    v.keyText = 'key point: index = place, jump = one move';
    emit(top, 'Key point 1: treat each index as a place and each allowed jump as one move between two places. Every move costs the same: one jump.');
    v.keyText = 'key point: fewest jumps = shortest path';
    emit(top, 'Key point 2: a way to reach index i in k jumps is a path of k moves from index 0. So "the fewest jumps to i" is the length of the shortest path from 0 to i. The table was computing shortest paths.');
    v.keyText = 'key point: equal costs → breadth-first search';
    emit(top, 'Key point 3: when every move costs the same, breadth-first search finds shortest paths: it reaches everything 1 move away, then everything 2 moves away, and so on. The new code is that search.');
    v.dist = nums.map(() => -1);
    emit(L('dist = [-1] * n'), 'dist[i] plays the part of dp[i]: the fewest jumps to i. −1 means not reached yet.');
    v.dist[0] = 0; v.shade[0] = 0;
    emit(L('dist[0] = 0'), 'We start on index 0: zero jumps.');
    v.queue = [0]; front();
    emit(L('queue = deque([0])'), 'The queue holds indices that are reached but whose jumps have not been followed yet.');
    while (v.queue.length) {
        emit(L('while queue'), `The queue holds ${v.queue.join(', ')}.`);
        const i = v.queue.shift()!, far = Math.min(i + nums[i]!, n - 1);
        front();
        Object.assign(v, { i, k: -1, far, iText: `i = ${i} (dist ${v.dist[i]})`, kText: 'k: —' });
        emit(L('i = queue.popleft()'), `Take index ${i} from the front. It costs ${v.dist[i]} jump${v.dist[i] === 1 ? '' : 's'}; from it a jump lands on ${far > i ? span(i + 1, far) : 'nothing new'}.`);
        for (let k = i + 1; k <= far; k++) {
            v.k = k; v.kText = `k = ${k}`; v.looks++; v.looksText = `edges looked at = ${v.looks}`;
            const fresh = v.dist[k] === -1;
            emit(L('if dist[k] == -1'), fresh ? `Index ${k} has not been reached before.` : `Index ${k} was already reached, in ${v.dist[k]} jump${v.dist[k] === 1 ? '' : 's'}: a later arrival is never shorter.`);
            if (fresh) {
                v.dist[k] = v.dist[i]! + 1; v.shade[k] = v.dist[k]!; v.par[k] = i;
                emit(L('dist[k] = dist[i] + 1'), `dist[${k}] = ${v.dist[i]} + 1 = ${v.dist[k]}: one more jump than index ${i}.`);
                emit(L('if k == n - 1'), k === n - 1 ? `Index ${k} is the last index, reached for the first time: nothing found later can be shorter, so the search stops here.` : `Index ${k} is not the last index: the search goes on.`);
                if (k === n - 1) { done(L('return dist[k]')); return trace; }
                v.queue.push(k); front();
                emit(L('queue.append(k)'), `Index ${k} joins the back of the queue.`);
            }
        }
    }
    done(L('return dist[n - 1]'));
    return trace;
}

// ── Leap 2. Layers are intervals ──

export const INTERVAL_SOURCE = `def min_jumps_layers(nums):
    n = len(nums)
    start, end = 0, 0  # the current layer: indices start..end
    jumps = 0
    while end < n - 1:
        far = end
        for i in range(start, end + 1):
            far = max(far, i + nums[i])
        start, end = end + 1, far  # the next layer
        jumps += 1
    return jumps`;

/** Per frame: nums, shade (layer per index; −1 none), start, end, i and far (−1 unset), jumps, looks, and label texts. */
export function intervalTrace(nums: number[]) {
    const L = lineIn(INTERVAL_SOURCE), n = nums.length, d = distances(nums), top = L('def min_jumps_layers('), layers = Math.max(...d);
    const v = { nums, shade: d.slice(), start: -1, end: -1, i: -1, far: -1, jumps: 0, looks: 0,
        keyText: 'key point: —', layerText: 'layer: —', iText: 'i: —', farText: 'far: —', jumpsText: 'jumps = 0', looksText: 'indices looked at = 0' };
    const { trace, emit } = recorder(v);
    const groups = Array.from({ length: layers + 1 }, (_, k) => d.map((x, i) => (x === k ? i : -1)).filter(i => i >= 0));
    emit(top, `Breadth-first search gave dist = [${d.join(', ')}]. The array is now coloured by distance: ${groups.map((g, k) => `${k} jump${k === 1 ? '' : 's'}: ${g.join(', ')}`).join('; ')}. Look at where each colour sits.`);
    emit(top, 'The question for this leap: Do we really need an explicit queue and individual graph edges? Is there anything special about which indices share a distance?');
    v.keyText = 'key point: each layer is a run of neighbours';
    emit(top, `Key point 1: each layer is an unbroken run of indices: ${groups.map(g => (g.length > 1 ? `${g[0]}..${g.at(-1)}` : `${g[0]}`)).join(', then ')}. No layer has a hole in it, and they come in order.`);
    v.keyText = 'key point: dist(i − 1) <= dist(i)';
    emit(top, 'Key point 2, why this is always so: take a shortest path to index i and make its last jump one shorter. That is allowed (nums is a MAXIMUM), and it lands on i − 1 in the same number of jumps. So an index never costs more than the one after it: distance never goes down as the index grows.');
    v.keyText = 'key point: a layer is two numbers, start and end';
    emit(top, 'Key point 3: distances that never go down split the array into runs, one per layer. A run needs no queue: it is its first and last index. And the next layer is everything past this one, up to the farthest landing of any index in it.');
    v.shade = nums.map(() => -1);
    Object.assign(v, { start: 0, end: 0, layerText: 'layer: 0..0' }); v.shade[0] = 0;
    emit(L('start, end = 0, 0'), 'The first layer is index 0 alone: start = end = 0.');
    emit(L('jumps = 0'), 'It costs 0 jumps.');
    while (v.end < n - 1) {
        emit(L('while end < n - 1'), `The layer ${v.start}..${v.end} does not hold the last index, ${n - 1}, yet.`);
        v.far = v.end; v.farText = `far = ${v.far}`; v.i = -1; v.iText = 'i: —';
        emit(L('far = end'), `far will be the farthest landing from this layer. It starts at the layer's own end, ${v.end}.`);
        for (let i = v.start; i <= v.end; i++) {
            const old = v.far, land = i + nums[i]!;
            v.i = i; v.iText = `i = ${i}`; v.looks++; v.looksText = `indices looked at = ${v.looks}`;
            v.far = Math.max(old, land); v.farText = `far = max(${old}, ${i} + ${nums[i]}) = ${v.far}`;
            emit(L('far = max(far, i + nums[i])'), land > old ? `From ${i} a jump lands as far as ${land}: far grows to ${land}.` : `From ${i} a jump lands as far as ${land}: no farther than ${old}.`);
        }
        const far = Math.min(v.far, n - 1);
        for (let k = v.end + 1; k <= far; k++) v.shade[k] = v.jumps + 1;
        Object.assign(v, { start: v.end + 1, end: far, i: -1, iText: 'i: —', layerText: `layer: ${v.end + 1}..${far}` });
        emit(L('start, end = end + 1, far'), `The next layer is everything after the old one, up to far: ${span(v.start, v.end)}. No edge was followed one by one.`);
        v.jumps++; v.jumpsText = `jumps = ${v.jumps}`;
        emit(L('jumps += 1'), `Getting into it costs one more jump: ${v.jumps}.`);
    }
    v.keyText = 'key point: each index is looked at once';
    emit(L('return jumps'), `The layer ${v.start}..${v.end} holds the last index: ${v.jumps} jumps. Why it is right: it builds the same layers as breadth-first search, as intervals. Cost: every index is looked at once, in one layer: ${v.looks} looks here, O(n) time. The queue and the dist table are gone: O(1) space.`, 'Done');
    return trace;
}

// ── Leap 3. The frontier as two numbers ──

export const FRONTIER_SOURCE = `def min_jumps_frontier(nums):
    n = len(nums)
    jumps = 0
    end = 0  # the last index of the current layer
    reach = 0  # the farthest landing found so far
    i = 0
    while end < n - 1:
        while i <= end:  # the rest of the current layer
            reach = max(reach, i + nums[i])
            i += 1
        end = reach  # the next layer ends here
        jumps += 1
    return jumps`;

/** Per frame: nums, shade, first (where the current layer began, for drawing only), end, reach, i, jumps, texts. */
export function frontierTrace(nums: number[]) {
    const L = lineIn(FRONTIER_SOURCE), n = nums.length, top = L('def min_jumps_frontier(');
    const v = { nums, shade: nums.map(() => -1), first: 0, end: 0, reach: 0, i: -1, jumps: 0,
        keyText: 'key point: —', iText: 'i: —', endText: 'end: —', reachText: 'reach: —', jumpsText: 'jumps = 0' };
    const { trace, emit } = recorder(v);
    emit(top, 'The last version kept a layer as start..end and worked out far from it. Three things: start, end, far. Look at how each one was used.');
    emit(top, 'The question for this leap: What is the minimum information needed to construct the next layer?');
    v.keyText = 'key point: start is where the last scan stopped';
    emit(top, 'Key point 1: start was only ever "end + 1 of the layer before", which is exactly where the scan of that layer stopped. If one index i keeps moving forward and is never reset, it is already standing on start. start is not needed.');
    v.keyText = 'key point: reach = max(reach, i + nums[i])';
    emit(top, 'Key point 2: far was reset to end for every layer. It need not be: a landing found in an earlier layer is never past a later one\'s, so one running maximum over every index scanned so far gives the same value. Call it reach.');
    v.keyText = 'key point: the frontier is end and reach';
    emit(top, 'Key point 3: so the whole frontier is two numbers. end: the last index of the current layer. reach: the farthest landing found so far, which becomes the next end.');
    Object.assign(v, { endText: 'end = 0', reachText: 'reach = 0' }); v.shade[0] = 0;
    emit(L('end = 0'), 'The first layer is index 0: end = 0.');
    emit(L('reach = 0'), 'Nothing scanned yet: reach = 0.');
    v.i = 0; v.iText = 'i = 0';
    emit(L('i = 0'), 'i is the scan position. It only ever moves forward.');
    while (v.end < n - 1) {
        emit(L('while end < n - 1'), `The current layer ends at ${v.end}, before the last index.`);
        while (v.i <= v.end) {
            const old = v.reach, land = v.i + nums[v.i]!;
            v.reach = Math.max(old, land); v.reachText = `reach = max(${old}, ${v.i} + ${nums[v.i]}) = ${v.reach}`;
            emit(L('reach = max(reach, i + nums[i])'), land > old ? `Index ${v.i} lands as far as ${land}: reach grows to ${land}.` : `Index ${v.i} lands as far as ${land}: reach stays ${old}.`);
            v.i++; v.iText = `i = ${v.i}`;
            emit(L('i += 1'), v.i <= v.end ? `On to index ${v.i}, still inside the layer (end = ${v.end}). end has to stay where it is until the whole layer is scanned: it is how we know where the layer stops.` : `i = ${v.i} is past end = ${v.end}: the layer is scanned.`);
        }
        const end = Math.min(v.reach, n - 1);
        for (let k = v.end + 1; k <= end; k++) v.shade[k] = v.jumps + 1;
        v.first = v.end + 1; v.end = v.reach; v.endText = `end = reach = ${v.reach}`;
        emit(L('end = reach'), `The next layer ends at reach = ${v.reach}. It begins at ${v.first}, which is where i already stands.`);
        v.jumps++; v.jumpsText = `jumps = ${v.jumps}`;
        emit(L('jumps += 1'), `One more jump: ${v.jumps}.`);
    }
    v.keyText = 'key point: no queue, no table, no start';
    emit(L('return jumps'), `${v.jumps} jumps, as before. Why it is right: after a layer is scanned, reach is the farthest landing from every index up to end, which is the end of the next layer. The state is three numbers. Still O(n) time, O(1) space; but two loops, one inside the other, for what is one walk along the array.`, 'Done');
    return trace;
}

// ── Leap 4. One pass ──

export const GREEDY_SOURCE = `def min_jumps_one_pass(nums):
    jumps = 0
    end = 0  # the last index the jumps counted so far land on
    reach = 0  # the farthest index one more jump lands on
    for i in range(len(nums) - 1):
        reach = max(reach, i + nums[i])
        if i == end:  # the layer is scanned
            jumps += 1
            end = reach
    return jumps`;

/** Per frame: nums, shade, first, end, reach, i (−1 before the walk), jumps, steps (loop passes), texts. */
export function greedyTrace(nums: number[]) {
    const L = lineIn(GREEDY_SOURCE), n = nums.length, top = L('def min_jumps_one_pass(');
    const v = { nums, shade: nums.map(() => -1), first: 0, end: 0, reach: 0, i: -1, jumps: 0, steps: 0,
        keyText: 'key point: —', iText: 'i: —', endText: 'end = 0', reachText: 'reach = 0', jumpsText: 'jumps = 0', cmpText: 'i == end: —' };
    const { trace, emit } = recorder(v);
    emit(top, 'The last version had two loops, but i never went back: together they walked the array once. Look at what the inner loop was waiting for.');
    emit(top, 'The question for this leap: When have we finished exploring every index in the current layer?');
    v.keyText = 'key point: the layer is done when i == end';
    emit(top, 'Key point 1: the inner loop ran while i <= end, so the last index it handled was i == end. That is the moment the layer is fully scanned, and reach is final for it.');
    v.keyText = 'key point: one loop, with a check';
    emit(top, 'Key point 2: so one loop over i is enough. On every index, push reach. On the index where i == end, do what the outer loop did: count a jump and set end = reach.');
    v.keyText = 'key point: stop before the last index';
    emit(top, 'Key point 3: the outer loop stopped once end held the last index. Here that becomes: do not visit the last index at all. Standing on it needs no further jump, and visiting it could count one too many.');
    v.shade[0] = 0;
    emit(L('jumps = 0'), 'No jumps yet; the first layer is index 0 (end = 0), and reach = 0.');
    for (let i = 0; i < n - 1; i++) {
        Object.assign(v, { i, iText: `i = ${i}`, cmpText: 'i == end: —' }); v.steps++;
        emit(L('for i in range(len(nums) - 1)'), `Index ${i}.`);
        const old = v.reach, land = i + nums[i]!;
        v.reach = Math.max(old, land); v.reachText = `reach = max(${old}, ${i} + ${nums[i]}) = ${v.reach}`;
        emit(L('reach = max(reach, i + nums[i])'), land > old ? `It lands as far as ${land}: reach grows to ${land}.` : `It lands as far as ${land}: reach stays ${old}.`);
        v.cmpText = `i == end: ${i} == ${v.end}: ${i === v.end ? 'True' : 'False'}`;
        emit(L('if i == end'), i === v.end ? `Index ${i} is the last of its layer (${span(v.first, v.end)}): every index in it has been scanned.` : `Index ${i} is not the end of its layer (${v.end}): a later index in it may still push reach, so it is too early to count.`);
        if (i === v.end) {
            v.jumps++; v.jumpsText = `jumps = ${v.jumps}`;
            emit(L('jumps += 1'), `Going past index ${v.end} takes one more jump: ${v.jumps}.`);
            const end = Math.min(v.reach, n - 1);
            for (let k = v.end + 1; k <= end; k++) v.shade[k] = v.jumps;
            v.first = v.end + 1; v.end = v.reach; v.endText = `end = reach = ${v.end}`;
            emit(L('end = reach'), `The next layer is ${span(v.first, end)}.`);
        }
    }
    v.i = -1; v.iText = 'i: —'; v.keyText = 'key point: O(n) time, O(1) space';
    emit(L('return jumps'), `${v.jumps} jumps, in ${v.steps} passes of one loop: O(n) time, O(1) space. The invariant: after index i, every index up to end can be reached in at most \`jumps\` jumps, and reach is the farthest landing from indices up to i. Without the promise that the end can be reached, add one check at the top of the loop: if i > reach, no jump lands on i, so stop and report failure.`, 'Done');
    return trace;
}

// ── Compare and reflect ──

/** Counts the base table's checks and the final version's loop passes. */
export const cost = (nums: number[]) => ({ calls: recursionTrace(nums).at(-1)!.calls as number, table: dpTrace(nums).at(-1)!.checks as number, onePass: greedyTrace(nums).at(-1)!.steps as number });

/** Every array of 1..maxLen numbers from 1..maxValue (all can reach the end): whether all six versions agree on each. */
export function agreement(maxLen: number, maxValue: number) {
    let arrays = 0, agree = 0;
    const walk = (nums: number[]) => {
        if (nums.length) {
            arrays++;
            const want = distances(nums).at(-1)!;
            const got = [Number(String(recursionTrace(nums).at(-1)!.bestText).slice('answer = '.length)), (dpTrace(nums).at(-1)!.dp as number[]).at(-1)!, (bfsTrace(nums, distances(nums)).at(-1)!.dist as number[]).at(-1)!, intervalTrace(nums).at(-1)!.jumps, frontierTrace(nums).at(-1)!.jumps, greedyTrace(nums).at(-1)!.jumps];
            if (got.every(x => x === want)) agree++;
        }
        if (nums.length < maxLen) for (let x = 1; x <= maxValue; x++) walk([...nums, x]);
    };
    walk([]);
    return { arrays, agree };
}

/** Per frame: nums, shade (the layers), dp, and label texts. One frame per point to compare or reflect on. */
export function reflectTrace(nums: number[], tested: { arrays: number; agree: number }) {
    const d = distances(nums), n = nums.length, c = cost(nums);
    const v = { nums, shade: d.slice(), dp: d.slice(), recText: `recursion: ${c.calls} calls, O(2ⁿ) time, O(n) space`, tableText: `table: ${c.table} checks, O(n²) time, O(n) space`, passText: `one pass: ${c.onePass} loop passes, O(n) time, O(1) space`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same array. The recursion answers ${d[n - 1]}; the one-pass version answers ${d[n - 1]}. The recursion made ${c.calls} calls, the table ${c.table} checks, and the one pass ${c.onePass} loop passes.`);
    emit(1, `Not only on this array: all six versions were run on every array of up to 6 numbers from 1 to 3 (${tested.arrays} arrays) when this lesson was built, and they agreed on ${tested.agree === tested.arrays ? 'every one' : `${tested.agree} of them`}.`);
    const asks = ['Why does a table make the recursion fast? What is true of its questions that makes storing the answers enough?',
        'Why was breadth-first search a useful version to pass through, though it was no faster than the table?',
        'Why do the layers form unbroken runs of indices? What about nums makes that true?',
        'Why can two numbers replace the queue?',
        'Why does the one-pass version find the FEWEST jumps, and not just some number of jumps?',
        'Which of these five ideas could you use on another problem? Name one problem and the idea.'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
