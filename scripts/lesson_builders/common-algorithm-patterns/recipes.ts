// Algorithm Recipes for the lesson's code files, by path (../recipe.ts draws them): each file's procedure as a short
// cheat sheet to rebuild it from memory. A pitfall's recipe is the right procedure with its usual mistake marked (trap).
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

export const RECIPES: Record<string, Json> = {
    // ── Prefix sum ──
    'prep/prefix_indices.py': recipe('prefix_indices: one more entry than nums', [
        { do: 'Room for the empty sum', how: 'prefix = [0] * (n + 1)' },
        { loop: 'm = 1 … n (how many are summed)', steps: [{ do: 'Add the m-th number', how: 'prefix[m] = prefix[m−1] + nums[m−1]', key: true }] },
        { do: 'Return prefix' },
    ], 'prefix[m] is the sum of the first m numbers, so it is one index ahead of nums.'),
    'prep/range_sum_off_by_one.py': recipe('range_sum: through nums[j], not before it', [
        { do: 'Not this: stops before nums[j]', how: 'prefix[j] − prefix[i]', trap: true },
        { do: 'Return the sum through j', how: 'prefix[j + 1] − prefix[i]', key: true },
    ], 'Add one to the right end: prefix is one index ahead.'),
    'patterns/prefix_sum.py': recipe('Prefix sums: build once, answer each range in O(1)', [
        { fn: 'build_prefix', steps: [
            { do: 'Start with the empty sum', how: 'prefix = [0]' },
            { loop: 'each x', steps: [{ do: 'Append the running total', how: 'prefix.append(prefix[−1] + x)', key: true }] },
            { do: 'Return prefix' }] },
        { fn: 'range_sum(i, j)', steps: [{ do: 'Return the difference', how: 'prefix[j + 1] − prefix[i]', key: true }] },
    ], 'Total up to the right end, minus total before the left.'),

    // ── Hash map ──
    'prep/dict_lookup.py': recipe('dict_lookup: keys are what you ask about', [
        { do: 'Store number → index', how: 'seen[num] = i' },
        { do: 'Ask about a number', how: 'num in seen', key: true },
        { do: 'Read its index', how: 'seen[num]' },
        { do: 'Not this: an index is not a key', how: 'index in seen', trap: true },
        { do: 'Return the index' },
    ], 'Look up by what you store as the key; get back its value.'),
    'pitfalls/two_sum_too_early.py': recipe('two_sum: look before you record', [
        { loop: 'each i, num', steps: [
            { do: 'Not first: recording finds num itself', how: 'seen[num] = i', trap: true },
            { do: 'Look for the partner', how: 'other = target − num; other in seen?', key: true },
            { do: 'Then record num', how: 'seen[num] = i' }] },
        { do: 'Return the pair, or []' },
    ], 'Look first, then remember, or a number pairs with itself.'),
    'patterns/hash_map.py': recipe('Hash map: remember what you have seen', [
        { fn: 'two_sum', steps: [
            { loop: 'each i, num', steps: [
                { do: 'Partner seen? return the pair', how: 'other = target − num in seen', key: true },
                { do: 'Remember num', how: 'seen[num] = i' }] },
            { do: 'Return []' }] },
        { fn: 'subarray_sum', steps: [
            { do: 'The empty prefix counts once', how: 'count = {0: 1}' },
            { loop: 'each num', steps: [
                { do: 'Extend the running sum', how: 'running += num' },
                { do: 'Count earlier sums that fit', how: 'found += count[running − target]', key: true },
                { do: 'Remember this sum', how: 'count[running] += 1' }] },
            { do: 'Return found' }] },
    ], 'Ask the map for what would complete you, then add yourself.'),

    // ── Two pointers ──
    'prep/close_in.py': recipe('close_in: each move drops one cell', [
        { do: 'Pointers at both ends', how: 'left = 0, right = n − 1' },
        { loop: 'while left < right', steps: [{ do: 'Move one pointer inward', how: 'left += 1  or  right −= 1', key: true }] },
        { do: 'Return the moves: n − 1' },
    ], 'Two ends close in one cell at a time: n − 1 moves.'),
    'prep/which_side.py': recipe('which_side: move the pointer that can fix the sum', [
        { do: 'Sum the two ends', how: 'total = nums[left] + nums[right]' },
        { test: 'total < goal ?', yes: { do: 'Move left: a bigger number comes in', key: true }, no: { do: 'Move right: a smaller one comes in', key: true } },
        { do: 'Return the side' },
    ], 'Too small? grow from the left. Too big? shrink from the right.'),
    'patterns/two_pointers.py': recipe('two_sum_sorted: close in from both ends', [
        { do: 'Pointers at both ends', how: 'left = 0, right = n − 1' },
        { loop: 'while left < right', steps: [
            { do: 'Sum them; equal? return the pair', how: 'total = nums[left] + nums[right]' },
            { test: 'total < target ?', yes: { do: 'left += 1', key: true }, no: { do: 'right −= 1', key: true } }] },
        { do: 'Return []' },
    ], 'Sorted: too small moves left up, too big moves right down.'),

    // ── Sliding window ──
    'prep/window_edges.py': recipe('window_edges: which index enters and which leaves', [
        { do: 'The first window', how: 'nums[0 … k−1]' },
        { do: 'How many windows fit', how: 'n − k + 1' },
        { loop: 'right = k … n−1', steps: [{ do: 'right enters, right − k leaves', how: 'window = right−k+1 … right', key: true }] },
        { do: 'Return the count' },
    ], 'The index that leaves is exactly k behind the one that enters.'),
    'prep/off_by_one.py': recipe('Slide the window: drop the one that left', [
        { do: 'Sum the first window', how: 'window = sum(nums[:k])' },
        { loop: 'right = k … n−1', steps: [
            { do: 'Not this: still inside the window', how: '− nums[right − k + 1]', trap: true },
            { do: 'Add the new one, drop the one k back', how: 'window += nums[right] − nums[right − k]', key: true }] },
        { do: 'Return window' },
    ], 'In with right, out with right − k.'),
    'patterns/sliding_window.py': recipe('max_window_sum: slide, don\'t re-add', [
        { do: 'Sum the first window', how: 'window = best = sum(nums[:k])' },
        { loop: 'right = k … n−1', steps: [
            { do: 'Slide: one in, one out', how: 'window += nums[right] − nums[right − k]', key: true },
            { do: 'Keep the best', how: 'best = max(best, window)' }] },
        { do: 'Return best' },
    ], 'Each slide is one add and one subtract.'),

    // ── Kadane ──
    'prep/extend_or_restart.py': recipe('extend_or_restart: does the run help x?', [
        { do: 'Extend the run through x', how: 'run + x' },
        { do: 'Or restart at x', how: 'x' },
        { do: 'Return the larger', how: 'max(run + x, x)', key: true },
    ], 'Keep the run only while it helps.'),
    'pitfalls/best_from_zero.py': recipe('max_subarray: start from a real subarray', [
        { do: 'Not this: 0 is no subarray\'s sum', how: 'cur = best = 0', trap: true },
        { do: 'Start at the first number', how: 'cur = best = nums[0]', key: true },
        { loop: 'each later x', steps: [{ do: 'Extend or restart; keep the best', how: 'cur = max(x, cur + x);  best = max(best, cur)' }] },
        { do: 'Return best' },
    ], 'All negative? The answer is still a number from nums, not 0.'),
    'patterns/kadane.py': recipe('max_subarray (Kadane): extend or restart', [
        { do: 'Start at the first number', how: 'cur = best = nums[0]' },
        { loop: 'each later x', steps: [
            { do: 'Extend or restart', how: 'cur = max(x, cur + x)', key: true },
            { do: 'Keep the best', how: 'best = max(best, cur)' }] },
        { do: 'Return best' },
    ], 'Drop the run the moment it drags you down.'),

    // ── Binary search ──
    'prep/which_way.py': recipe('which_way: one look at mid rules out half', [
        { do: 'Look at the middle', how: 'mid = (lo + hi) // 2' },
        { test: 'nums[mid] < target ?', yes: { do: 'Go right: mid and before are too small', key: true }, no: { do: 'Go left (or found when equal)', key: true } },
        { do: 'Return the way' },
    ], 'Sorted: mid tells you which half cannot hold it.'),
    'patterns/binary_search.py': recipe('binary_search: halve lo … hi', [
        { do: 'The whole range, both ends in', how: 'lo = 0, hi = n − 1' },
        { loop: 'while lo ≤ hi', steps: [
            { do: 'Middle; equal? return mid', how: 'mid = (lo + hi) // 2' },
            { test: 'nums[mid] < target ?', yes: { do: 'lo = mid + 1', key: true }, no: { do: 'hi = mid − 1', key: true } }] },
        { do: 'Return −1' },
    ], 'Check mid, then drop it and the half that can\'t hold the target.'),
    'pitfalls/search_stops_early.py': recipe('binary_search: run while one index is left', [
        { do: 'The whole range', how: 'lo = 0, hi = n − 1' },
        { do: 'Not this: misses the last index', how: 'while lo < hi', trap: true },
        { loop: 'while lo ≤ hi', steps: [{ do: 'Check mid; drop the wrong half', how: 'lo = mid + 1  or  hi = mid − 1', key: true }] },
        { do: 'Return −1' },
    ], 'lo == hi is still one index to check: use ≤.'),
    'prep/which_half.py': recipe('which_half: find the sorted half, then ask it', [
        { do: 'Look at the middle', how: 'mid = (lo + hi) // 2' },
        { test: 'nums[lo] ≤ nums[mid] ? (left sorted)',
            yes: { do: 'Target in the left? go left, else right', how: 'nums[lo] ≤ target < nums[mid]', key: true },
            no: { do: 'Target in the right? go right, else left', how: 'nums[mid] < target ≤ nums[hi]', key: true } },
        { do: 'Return the half' },
    ], 'One half is always sorted: test the target against it.'),
    'patterns/rotated_search.py': recipe('search_rotated: binary search on the sorted half', [
        { do: 'The whole range', how: 'lo = 0, hi = n − 1' },
        { loop: 'while lo ≤ hi', steps: [
            { do: 'Middle; equal? return mid', how: 'mid = (lo + hi) // 2' },
            { test: 'nums[lo] ≤ nums[mid] ? (left sorted)',
                yes: { do: 'In the left? hi = mid − 1, else lo = mid + 1', how: 'nums[lo] ≤ target < nums[mid]', key: true },
                no: { do: 'In the right? lo = mid + 1, else hi = mid − 1', how: 'nums[mid] < target ≤ nums[hi]', key: true } }] },
        { do: 'Return −1' },
    ], 'Find the sorted half; if the target fits there go in, else go to the other side.'),

    // ── Intervals and greedy ──
    'prep/merge_or_new.py': recipe('merge_or_new: overlap means one interval', [
        { test: 'nxt starts ≤ last ends ?', yes: { do: 'Merge: keep the later end', how: '[last.start, max(last.end, nxt.end)]', key: true }, no: { do: 'Gap: keep both' } },
        { do: 'Return the result' },
    ], 'Starts before the last one ends? It joins it.'),
    'patterns/merge_intervals.py': recipe('merge: sort by start, then join or append', [
        { do: 'Sort by start', how: 'intervals.sort(key = start)', key: true },
        { loop: 'each start, end', steps: [
            { test: 'start ≤ merged[−1].end ?', yes: { do: 'Stretch the last', how: 'merged[−1].end = max(…, end)', key: true }, no: { do: 'Append a new one', how: 'merged.append([start, end])' } }] },
        { do: 'Return merged' },
    ], 'Sorted by start, only the last merged interval can overlap the next.'),
    'prep/new_reach.py': recipe('new_reach: can i be reached, and how far from it?', [
        { do: 'Past the reach? stuck', how: 'i > reach → None', trap: true },
        { do: 'Farthest landing from i', how: 'i + nums[i]' },
        { do: 'Return the farther', how: 'max(reach, i + nums[i])', key: true },
    ], 'Reach only grows, until an index lies beyond it.'),
    'patterns/greedy.py': recipe('can_jump: track the farthest reach', [
        { do: 'Start', how: 'reach = 0' },
        { loop: 'each i, jump', steps: [
            { do: 'Beyond reach? return False', how: 'i > reach' },
            { do: 'Stretch the reach', how: 'reach = max(reach, i + jump)', key: true }] },
        { do: 'Return True' },
    ], 'Walk while you can still be reached; stretch reach as you go.'),
    'patterns/min_jumps.py': recipe('min_jumps: count a jump each time a range is used up', [
        { do: 'Start', how: 'jumps = end = reach = 0' },
        { loop: 'i = 0 … n−2', steps: [
            { do: 'Stretch reach', how: 'reach = max(reach, i + nums[i])' },
            { do: 'At end: jump, move end', how: 'if i == end: jumps += 1;  end = reach', key: true }] },
        { do: 'Return jumps' },
    ], 'Stretch reach; when i hits end, jump and move end to reach.'),

    // ── Bits ──
    'patterns/single_number.py': recipe('single_number: XOR cancels pairs', [
        { do: 'Start at 0', how: 'result = 0' },
        { loop: 'each x', steps: [{ do: 'XOR it in', how: 'result ^= x', key: true }] },
        { do: 'Return result' },
    ], 'x ^ x = 0: every pair vanishes, the single one stays.'),

    // ── KMP ──
    'prep/longest_border.py': recipe('longest_border: longest prefix that is also a suffix', [
        { loop: 'length = i … 1 (proper only)', steps: [
            { do: 'First length letters = last length? return it', how: 'prefix[:length] == prefix[−length:]', key: true }] },
        { do: 'Return 0' },
    ], 'Try the longest border first; the first match wins.'),
    'prep/keep_on_mismatch.py': recipe('keep_on_mismatch: fall back to a border, not to 0', [
        { loop: 'while k and ch ≠ p[k]', steps: [{ do: 'Keep the longest border', how: 'k = lps[k − 1]', key: true }] },
        { do: 'Match? one more', how: 'if ch == p[k]: k += 1' },
        { do: 'Return k' },
    ], 'On a mismatch keep what still matches: the border.'),
    'patterns/kmp.py': recipe('KMP: never re-read the text', [
        { fn: 'build_lps', steps: [
            { do: 'Start', how: 'lps = [0] * m, k = 0' },
            { loop: 'i = 1 … m−1', steps: [
                { do: 'Mismatch? fall back', how: 'while k and p[i] ≠ p[k]: k = lps[k−1]', key: true },
                { do: 'Match? extend; record', how: 'k += 1 if p[i] == p[k];  lps[i] = k' }] },
            { do: 'Return lps' }] },
        { fn: 'kmp_search', steps: [
            { loop: 'each i, ch of text', steps: [
                { do: 'Mismatch? fall back', how: 'while k and ch ≠ p[k]: k = lps[k−1]', key: true },
                { do: 'Match? extend', how: 'k += 1' },
                { do: 'Whole pattern? record; fall back', how: 'hits.append(i − m + 1);  k = lps[k−1]' }] },
            { do: 'Return hits' }] },
    ], 'Same loop twice: fall back along borders, extend on a match.'),

    // ── Trie ──
    'patterns/trie.py': recipe('Trie: one node per letter, shared prefixes', [
        { fn: 'build', steps: [
            { loop: 'each word, from the root', steps: [
                { loop: 'each ch', steps: [{ do: 'Step down, making the child if new', how: 'node = node.children.setdefault(ch, Node())', key: true }] },
                { do: 'Mark the word\'s end', how: 'node.end = True' }] },
            { do: 'Return root' }] },
        { fn: 'starts_with / search', steps: [
            { loop: 'each ch', steps: [{ do: 'No child? return False; else step down', how: 'node = node.children[ch]', key: true }] },
            { do: 'Return True (prefix) or node.end (word)' }] },
    ], 'Walk the letters down; a word needs its end mark, a prefix doesn\'t.'),

    // ── Stacks and queues ──
    'patterns/monotonic_stack.py': recipe('daily_temperatures: a stack of days still waiting', [
        { do: 'Start', how: 'answer = [0] * n, stack = []' },
        { loop: 'each day i, temperature t', steps: [
            { loop: 'while the top is colder than t', steps: [{ do: 'Pop it: today is its answer', how: 'j = pop();  answer[j] = i − j', key: true }] },
            { do: 'Push today', how: 'stack.append(i)' }] },
        { do: 'Return answer' },
    ], 'A warmer day settles every colder day waiting on the stack.'),
    'patterns/monotonic_queue.py': recipe('max_sliding_window: a deque of falling values', [
        { loop: 'each i, x', steps: [
            { do: 'Drop smaller ones from the back', how: 'while nums[dq[−1]] ≤ x: dq.pop()', key: true },
            { do: 'Add i', how: 'dq.append(i)' },
            { do: 'Drop the front if it left the window', how: 'if dq[0] ≤ i − k: dq.popleft()' },
            { do: 'Window full? its max is the front', how: 'out.append(nums[dq[0]])' }] },
        { do: 'Return out' },
    ], 'Smaller values behind a bigger one can never be the max.'),
    'patterns/top_k.py': recipe('kth_largest: a min-heap of the k largest', [
        { loop: 'each x', steps: [
            { do: 'Push it', how: 'heappush(heap, x)' },
            { do: 'More than k? pop the smallest', how: 'if len(heap) > k: heappop(heap)', key: true }] },
        { do: 'Return the smallest kept', how: 'heap[0]' },
    ], 'Keep k, throw out the smallest: the root is the k-th largest.'),

    // ── Linked lists ──
    'patterns/fast_slow.py': recipe('find_duplicate: a cycle, then its entrance', [
        { do: 'Both at the start', how: 'slow = fast = 0' },
        { loop: 'until they meet', steps: [{ do: 'One step and two steps', how: 'slow = nums[slow];  fast = nums[nums[fast]]', key: true }] },
        { do: 'Restart slow', how: 'slow = 0' },
        { loop: 'until they meet', steps: [{ do: 'Both one step', how: 'slow = nums[slow];  fast = nums[fast]', key: true }] },
        { do: 'Return slow: the entrance' },
    ], 'Meet inside the loop, restart one, meet again at the entrance.'),
    'patterns/reverse_list.py': recipe('reverse: turn each arrow around', [
        { do: 'Start', how: 'prev = None, curr = head' },
        { loop: 'while curr', steps: [
            { do: 'Save next', how: 'nxt = curr.next' },
            { do: 'Point back', how: 'curr.next = prev', key: true },
            { do: 'Step both forward', how: 'prev, curr = curr, nxt' }] },
        { do: 'Return prev' },
    ], 'Save, flip, step.'),

    // ── Trees and graphs ──
    'patterns/tree_traversal.py': recipe('Tree traversals: where the visit goes', [
        { fn: 'pre / in / post order', steps: [
            { do: 'Empty? return' },
            { do: 'Visit, left, right / left, visit, right / left, right, visit', how: 'out.append(node.val) before, between or after', key: true }] },
        { fn: 'level_order', steps: [
            { do: 'Start', how: 'queue = [root]' },
            { loop: 'while queue', steps: [{ do: 'Pop, visit, queue its children', how: 'node = popleft();  out.append(node.val)', key: true }] },
            { do: 'Return out' }] },
    ], 'Pre, in, post: the visit before, between or after the two calls; levels need a queue.'),
    'patterns/num_islands.py': recipe('num_islands: count each island once, then sink it', [
        { loop: 'each cell r, c', steps: [
            { do: 'Land? count it', how: 'count += 1', key: true },
            { fn: 'then sink its island: dfs(r, c)', steps: [
                { do: 'Off the grid or water? return' },
                { do: 'Sink it', how: 'grid[r][c] = 0', key: true },
                { do: 'Visit the four neighbours', how: 'dfs(r ± 1, c), dfs(r, c ± 1)' }] }] },
        { do: 'Return count' },
    ], 'Find land, count one, flood it away.'),
    'patterns/course_order.py': recipe('Course order: a topological sort', [
        { fn: 'find_order_dfs', steps: [
            { do: 'Graph pre → course; all new', how: 'state = [0] * n' },
            { loop: 'each course', steps: [{ do: 'dfs it; a cycle? return []' }] },
            { do: 'dfs(node): on the path? cycle. done? ok', how: 'state 1 = on path, 2 = done' },
            { do: 'Visit all next, then add node when done', how: 'state[node] = 2;  order.append(node)', key: true },
            { do: 'Return order reversed' }] },
        { fn: 'find_order (Kahn)', steps: [
            { do: 'Count prerequisites', how: 'indegree[course] += 1' },
            { do: 'Queue the free courses', how: 'indegree == 0' },
            { loop: 'while queue', steps: [
                { do: 'Take one; free its next courses', how: 'indegree[nxt] −= 1;  0? queue it', key: true }] },
            { do: 'Return order if all n, else []' }] },
    ], 'Take what is free; taking it frees the next. Can\'t take all? A cycle.'),
    'patterns/union_find.py': recipe('count_components: union the roots', [
        { do: 'Everyone is their own root', how: 'parent = [0 … n−1]' },
        { loop: 'each edge a, b', steps: [
            { do: 'Find both roots', how: 'find: follow parent to itself' },
            { do: 'Different? join them, one fewer', how: 'parent[rb] = ra;  n −= 1', key: true }] },
        { do: 'Return n' },
    ], 'Every edge that joins two roots removes one component.'),

    // ── Recursion and backtracking ──
    'patterns/recursion.py': recipe('Recursion: a base case, a smaller call, and a memo', [
        { fn: 'power(x, n)', steps: [
            { do: 'n = 0? return 1' },
            { do: 'Solve half once', how: 'half = power(x, n // 2)', key: true },
            { do: 'Return half², times x if n is odd' }] },
        { fn: 'fib(n)', steps: [
            { do: 'n < 2? return n' },
            { do: 'In the memo? return it', key: true },
            { do: 'Return fib(n−1) + fib(n−2), kept in the memo' }] },
    ], 'Base case first; a memo turns repeated calls into lookups.'),
    'prep/choose_record_undo.py': recipe('choose_record_undo: the backtracking moves', [
        { do: 'Choose', how: 'path.append(x)' },
        { do: 'Record a copy', how: 'out.append(path[:])', key: true },
        { do: 'Not this: the list itself changes later', how: 'out.append(path)', trap: true },
        { do: 'Undo', how: 'path.pop()' },
    ], 'Choose, record a copy, undo.'),
    'patterns/subsets.py': recipe('subsets: choose, recurse, undo', [
        { do: 'Start', how: 'backtrack(0)' },
        { fn: 'backtrack(start)', steps: [
            { do: 'Record a copy', how: 'out.append(path[:])' },
            { loop: 'i = start … n−1', steps: [
                { do: 'Choose nums[i]', how: 'path.append(nums[i])' },
                { do: 'Recurse after it', how: 'backtrack(i + 1)', key: true },
                { do: 'Undo', how: 'path.pop()' }] }] },
        { do: 'Return out' },
    ], 'Every path is a subset: record it, then try each next number.'),
};
