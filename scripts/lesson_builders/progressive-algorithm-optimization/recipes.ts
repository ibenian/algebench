// Algorithm Recipes: each code file's procedure as a short, ordered cheat sheet (the file's `recipe`, a structure
// diagram drawn first on the Illustration tab). A recipe says what to do, not what happens on an example: no inputs,
// no values, no trace. Steps run top to bottom; a framed group (↻) repeats; a branch splits in two and joins again.

type Json = Record<string, unknown>;

/** A step: what to do, and the formula worth remembering. `key` marks the step the version turns on. */
interface Do { do: string; how?: string; key?: boolean }
/** Steps repeated while the condition holds. */
interface Loop { loop: string; steps: Step[] }
/** A test, then one of two steps. */
interface Branch { test: string; yes: Do; no: Do }
type Step = Do | Loop | Branch;

/** Draws a recipe: steps down a column joined by arrows, ending on its return, with the mnemonic as the caption. */
export function recipe(title: string, steps: Step[], mnemonic: string): Json {
    let n = 0;
    const links: Json[] = [];
    // Each drawn step gives the shape ids an arrow enters it by and leaves it from.
    const draw = (s: Step): { item: Json; enter: string[]; leave: string[] } => {
        if ('loop' in s) {
            const inner = chain(s.steps);
            return { item: { kind: 'group', id: `loop${n++}`, layout: 'column', gap: 'sm', frame: true, title: `↻ ${s.loop}`, items: inner.items },
                enter: inner.enter, leave: inner.leave };
        }
        if ('test' in s) {
            const id = `s${n++}`, yes = box(s.yes), no = box(s.no);
            links.push({ from: id, to: yes.id, label: 'yes' }, { from: id, to: no.id, label: 'no' });
            return { item: { kind: 'group', id: `branch${n++}`, layout: 'column', gap: 'sm', align: 'center', items: [
                { kind: 'box', id, title: s.test, shape: 'pill', tone: 'warn' },
                { kind: 'group', id: `split${n++}`, layout: 'row', gap: 'lg', items: [yes, no] }] },
                enter: [id], leave: [yes.id as string, no.id as string] };
        }
        const b = box(s);
        return { item: b, enter: [b.id as string], leave: [b.id as string] };
    };
    const box = (s: Do): Json => ({ kind: 'box', id: `s${n++}`, title: s.do, ...(s.how ? { text: s.how } : {}), shape: 'rect', ...(s.key ? { tone: 'accent' } : {}) });
    const chain = (list: Step[]) => {
        const drawn = list.map(draw);
        drawn.slice(1).forEach((d, k) => links.push({ from: drawn[k]!.leave, to: d.enter }));
        return { items: drawn.map(d => d.item), enter: drawn[0]!.enter, leave: drawn.at(-1)!.leave };
    };
    const all = chain(steps);
    // The return is the recipe's last step: its answer.
    const last = all.items.at(-1)!;
    if (last.kind === 'box') last.tone = 'good';
    return { title, layout: 'column', gap: 'md', align: 'center', items: all.items, links, caption: mnemonic };
}

export const JUMP_RECIPES: Record<string, Json> = {
    'prep/can_land.py': recipe('can_land: can a jump from j land on i?', [
        { do: 'Farthest landing from j', how: 'far = j + nums[j]', key: true },
        { do: 'Return: i is after j, within far', how: 'j < i ≤ far' },
    ], 'A jump can be any length up to nums[j]: everything up to far is in reach.'),
    'v1_recursion.py': recipe('fewest: ask every j that can jump to i', [
        { do: 'At index 0: no jumps', how: 'i = 0 → 0' },
        { do: 'Start too high', how: 'best = n' },
        { loop: 'each j < i', steps: [
            { do: 'If j reaches i, ask about j', how: 'best = min(best, fewest(j) + 1)', key: true }] },
        { do: 'Return best' },
    ], 'The fewest jumps to i is one more than the best j that can jump to i (a memo stops repeat questions).'),
    'v2_table.py': recipe('min_jumps_table: answers in a table, left to right', [
        { do: 'Index 0 costs nothing', how: 'dp[0] = 0' },
        { loop: 'i = 1 … n−1', steps: [
            { do: 'Start too high', how: 'best = n' },
            { loop: 'each j < i that reaches i', steps: [{ do: 'Look up, don\'t recurse', how: 'best = min(best, dp[j] + 1)', key: true }] },
            { do: 'Store it', how: 'dp[i] = best' }] },
        { do: 'Return dp[n−1]' },
    ], 'Each cell is one more than the best earlier cell that can jump to it.'),
    'v3_bfs.py': recipe('min_jumps_bfs: breadth-first from index 0', [
        { do: 'Start at 0', how: 'dist[0] = 0, queue = [0]' },
        { loop: 'while the queue has indices', steps: [
            { do: 'Take the next index', how: 'i = queue.popleft()' },
            { loop: 'each k in i+1 … i+nums[i], not yet reached', steps: [
                { do: 'One jump more; queue it', how: 'dist[k] = dist[i] + 1', key: true },
                { do: 'At the last index? return dist[k]' }] }] },
        { do: 'Return dist[n−1]' },
    ], 'Equal-cost jumps are a shortest path: the first arrival at the end is the fewest.'),
    'v4_layers.py': recipe('min_jumps_layers: one layer of indices per jump', [
        { do: 'Layer 0 is index 0', how: 'start = end = 0, jumps = 0' },
        { loop: 'while end < n−1', steps: [
            { do: 'Farthest landing from this layer', how: 'far = max(i + nums[i]), i in start … end', key: true },
            { do: 'Next layer; one more jump', how: 'start, end = end + 1, far;  jumps += 1' }] },
        { do: 'Return jumps' },
    ], 'Each layer is a range; the next one ends as far as this one reaches.'),
    'v5_frontier.py': recipe('min_jumps_frontier: the layers as two numbers', [
        { do: 'Start', how: 'jumps = end = reach = i = 0' },
        { loop: 'while end < n−1', steps: [
            { do: 'Scan the rest of the layer', how: 'reach = max(reach, i + nums[i]) while i ≤ end', key: true },
            { do: 'Jump to the next layer', how: 'end = reach;  jumps += 1' }] },
        { do: 'Return jumps' },
    ], 'i never goes back: reach is the next end.'),
    'v6_one_pass.py': recipe('min_jumps_one_pass: one loop, two numbers', [
        { do: 'Start', how: 'jumps = end = reach = 0' },
        { loop: 'i = 0 … n−2', steps: [
            { do: 'Stretch reach', how: 'reach = max(reach, i + nums[i])' },
            { do: 'At end of the layer: jump', how: 'if i == end: jumps += 1;  end = reach', key: true }] },
        { do: 'Return jumps' },
    ], 'Stretch reach; when i hits end, jump and move end to reach.'),
};
JUMP_RECIPES['final.py'] = JUMP_RECIPES['v6_one_pass.py']!;

export const RAIN_RECIPES: Record<string, Json> = {
    'prep/water_at.py': recipe('water_at: the water over one bar', [
        { do: 'Water rises to the lower wall', how: 'level = min(left_wall, right_wall)', key: true },
        { do: 'Return the water above the bar', how: 'level − h' },
    ], 'Water spills over the lower wall.'),
    'v1_scans.py': recipe('trap_brute: scan both ways for every bar', [
        { do: 'Start', how: 'total = 0' },
        { loop: 'each bar i', steps: [
            { do: 'Scan left for the tallest', how: 'left = max(height[0 … i])' },
            { do: 'Scan right for the tallest', how: 'right = max(height[i … n−1])' },
            { do: 'Add its water', how: 'total += min(left, right) − height[i]', key: true }] },
        { do: 'Return total' },
    ], 'For each bar: find both walls, keep the lower, subtract the bar.'),
    'v2_two_tables.py': recipe('trap_prefix: both walls from two tables', [
        { do: 'Left maxima, left → right', how: 'left[i] = max(left[i−1], height[i])', key: true },
        { do: 'Right maxima, right → left', how: 'right[i] = max(right[i+1], height[i])', key: true },
        { loop: 'each bar i', steps: [{ do: 'Add its water', how: 'total += min(left[i], right[i]) − height[i]' }] },
        { do: 'Return total' },
    ], 'Two running maxima, one from each end; water is the lower one minus the bar.'),
    'v3_one_table.py': recipe('trap_one_table: right walls in a table, left wall carried', [
        { do: 'Right maxima, right → left', how: 'right[i] = max(right[i+1], height[i])' },
        { loop: 'each bar i, left → right', steps: [
            { do: 'Carry the left wall', how: 'left = max(left, height[i])', key: true },
            { do: 'Add its water', how: 'total += min(left, right[i]) − height[i]' }] },
        { do: 'Return total' },
    ], 'Precompute the right walls; carry the left wall as you go.'),
    'v4_two_pointers.py': recipe('trap_two_pointers: settle the side with the lower wall', [
        { do: 'Pointers at both ends', how: 'left = 0, right = n−1' },
        { loop: 'while left < right', steps: [
            { do: 'Raise both walls', how: 'left_max, right_max = running maxima' },
            { test: 'left_max ≤ right_max ?',
                yes: { do: 'Settle left; move in', how: 'total += left_max − h[left]; left++', key: true },
                no: { do: 'Settle right; move in', how: 'total += right_max − h[right]; right−−', key: true } }] },
        { do: 'Return total' },
    ], 'Move the side with the lower wall: its water is already decided.'),
};
RAIN_RECIPES['final.py'] = RAIN_RECIPES['v4_two_pointers.py']!;
