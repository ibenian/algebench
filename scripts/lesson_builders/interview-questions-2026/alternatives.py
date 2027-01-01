"""The alternatives groups of the interview lesson (Type along's Alternatives view, src/code-alternatives.ts): the
solutions of one problem, set side by side and compared by the tutor. Each group is declared on one file (its first
member's); `file` names the members in other files.
"""

GROUPS = {
    'lru-brute': [{
        'id': 'lru', 'title': 'An LRU cache',
        'prompt': 'Compare what each get and put costs, and why: a list searched and shifted against a map into a doubly '
                  'linked list; what the lock adds when threads share the cache, and what it costs them.',
        'members': [
            {'function': 'LRUCache', 'label': 'A list in use order',
             'approach': 'A dict of values and a list of keys, least recent first: every use searches and moves a key. O(n) a call.',
             'when': 'A first version in an interview, or a cache of a handful of keys.'},
            {'file': 'lru-cache', 'function': 'LRUCache', 'label': 'Map + doubly linked list',
             'approach': 'The map finds a key\'s node; the list unlinks it and relinks it at the front. O(1) a call.',
             'when': 'The answer expected: every call O(1).'},
            {'file': 'lru-locked', 'function': 'ThreadSafeLRUCache', 'label': 'O(1), behind a lock',
             'approach': 'The O(1) cache with every call under one lock, so threads never see a half-moved node.',
             'when': 'When threads share the cache; the lock makes them take turns.'},
        ],
    }],
    'course-schedule-brute': [{
        'id': 'course-order', 'title': 'Order the courses',
        'prompt': 'Compare how each finds an order and how it finds a cycle: trying every order, taking a course that '
                  'waits for nothing, counting what each still waits for, or finishing depth first; and what each costs.',
        'members': [
            {'function': 'find_order_brute', 'label': 'Every order',
             'approach': 'Tries the n! orders until one puts every prerequisite first. O(n! · m).',
             'when': 'Never past a few courses: only to state what is asked.'},
            {'file': 'course-schedule-simple', 'function': 'find_order_simple', 'label': 'Take what waits for nothing',
             'approach': 'Repeatedly takes a course whose set of prerequisites is empty and removes it from the others. O(n · (n + m)).',
             'when': 'To see the idea; it rescans every course each time.'},
            {'file': 'course-schedule', 'function': 'find_order', 'label': 'Kahn: in-degrees and a queue',
             'approach': 'Counts what each course waits for; a queue holds those at 0, and taking one lowers its dependents\' counts. O(n + m).',
             'when': 'The usual answer: also gives the courses level by level.'},
            {'file': 'course-schedule-dfs', 'function': 'find_order_dfs', 'label': 'DFS, reversed finish order',
             'approach': 'Finishes every course after all that need it; a grey course met again is a cycle. O(n + m).',
             'when': 'When recursion is natural, or the cycle itself is wanted.'},
        ],
    }],
    'rl-fixed': [{
        'id': 'rate-limit', 'title': 'Limit requests per user',
        'prompt': 'Compare what each lets through at a window\'s edge and in a burst, what it keeps per user, and what '
                  'each costs a request: a fixed window, a log of times, a weighted counter, a token bucket, GCRA.',
        'members': [
            {'function': 'FixedWindow', 'label': 'Fixed window',
             'approach': 'One counter per user and clock window. O(1) time and memory, but up to twice the limit across a boundary.',
             'when': 'When a burst at the edge does no harm.'},
            {'file': 'rl-log', 'function': 'SlidingLog', 'label': 'Sliding log',
             'approach': 'Keeps the time of every request let through in the last window: exact, but O(limit) memory per user.',
             'when': 'When the limit must be exact and is small.'},
            {'file': 'rl-counter', 'function': 'SlidingCounter', 'label': 'Sliding counter',
             'approach': 'Weights the last window\'s count by how much of it still overlaps: two counters, nearly exact.',
             'when': 'Large limits, many users: memory matters more than exactness.'},
            {'file': 'rl-bucket', 'function': 'TokenBucket', 'label': 'Token bucket',
             'approach': 'Tokens refill at a steady rate up to a capacity; a request takes one. Allows bursts up to the capacity.',
             'when': 'When short bursts are fine but the average rate is not.'},
            {'file': 'rl-gcra', 'function': 'GCRA', 'label': 'GCRA',
             'approach': 'A token bucket kept as one time per user: when the next request is due. O(1), one value.',
             'when': 'A token bucket with the least state: one number per user (Redis).'},
        ],
    }],
    'word-ladder-brute': [{
        'id': 'word-ladder', 'title': 'The shortest word ladder',
        'prompt': 'Compare how each finds a word\'s neighbours and how much of the graph it visits: every pair compared '
                  'first, neighbours made by changing letters, or two searches meeting in the middle; their worst case '
                  'and what each saves in practice.',
        'members': [
            {'function': 'ladder_length_brute', 'label': 'Build the graph, then BFS',
             'approach': 'Compares every pair of words to build the graph, then a BFS. O(n² · L).',
             'when': 'Few, long words: n² pairs cheaper than 26 · L tries per word.'},
            {'file': 'word-ladder', 'function': 'ladder_length', 'label': 'BFS, neighbours made on the spot',
             'approach': 'Makes each word\'s neighbours by trying 26 letters in each place, kept only if they are words. O(n · L² · 26).',
             'when': 'The answer expected in an interview.'},
            {'file': 'word-ladder-bidir', 'function': 'ladder_length_bidir', 'label': 'BFS from both ends',
             'approach': 'Two searches, growing the smaller frontier, stop when they meet: the same worst case, about b^(d/2) words visited, not b^d.',
             'when': 'The follow-up "make it faster": a long ladder in a big dictionary.'},
        ],
    }],
    'sz-two': [{
        'id': 'tree-codec', 'title': 'A binary tree as a string',
        'prompt': 'Compare what tells each reader where a subtree ends: a second list, a marker, the place in a queue, or '
                  'the values themselves; which trees each one works for, how long its string is, and what it costs.',
        'members': [
            {'function': 'TwoOrderCodec', 'label': 'Preorder and inorder',
             'approach': 'Two lists of n values: preorder gives the root, a search for it in inorder splits the rest. O(n²) at worst.',
             'when': 'Only when no value repeats: the first idea to improve on.'},
            {'file': 'sz', 'function': 'Codec', 'label': 'Preorder with markers',
             'approach': 'A # for every missing child, so one list is enough: 2n + 1 tokens, read back by the same recursion. O(n).',
             'when': 'The answer expected: any binary tree, and the shortest to write.'},
            {'file': 'sz-level', 'function': 'LevelCodec', 'label': 'Level order with markers',
             'approach': 'The same 2n + 1 tokens from a queue; reading, each node takes the next two as its children. O(n).',
             'when': 'Very deep trees, where recursion would overflow.'},
            {'file': 'sz-bst', 'function': 'BSTCodec', 'label': 'Search tree, no markers',
             'approach': 'Preorder alone, n tokens: a subtree ends at the first value over its limit. O(n).',
             'when': 'Only a binary search tree with distinct values (LC 449).'},
        ],
    }],
    'wb-brute': [{
        'id': 'word-break', 'title': 'Can the string be split into words?',
        'prompt': 'Compare how often each asks about the same part of the string, and what one look at the dictionary '
                  'costs: plain recursion, recursion with a cache, a table, a table that looks back one word at most, or '
                  'a trie walked letter by letter.',
        'members': [
            {'function': 'word_break_brute', 'label': 'Every first word',
             'approach': 'Takes a word off the front and asks about the rest, with nothing remembered. Exponential at worst.',
             'when': 'To say first in an interview: it names the question the others answer once.'},
            {'file': 'wb-memo', 'function': 'word_break_memo', 'label': 'The same, remembered',
             'approach': 'One answer kept per suffix: n + 1 of them, each trying up to n ends. O(n²) lookups, recursion up to n deep.',
             'when': 'The shortest step from the brute force, and the base for listing the sentences.'},
            {'file': 'wb', 'function': 'word_break', 'label': 'A table over prefixes',
             'approach': 'ok[i] is true when some ok[j] is and s[j:i] is a word, filled from left to right. O(n²) lookups, no recursion.',
             'when': 'The answer expected.'},
            {'file': 'wb-longest', 'function': 'word_break_longest', 'label': 'Look back one word at most',
             'approach': 'The same table, with j no further back than the longest word. O(n · L) lookups.',
             'when': 'Long strings with short words: one more line, always worth it.'},
            {'file': 'wb-trie', 'function': 'word_break_trie', 'label': 'Walk a trie',
             'approach': 'From each reached position, follows letters down a trie and marks where words end. O(n · L) letters, no slices.',
             'when': 'A large dictionary whose words share beginnings, or one asked about many strings.'},
        ],
    }],
    'mw-brute': [{
        'id': 'min-window', 'title': 'The shortest window that covers t',
        'prompt': 'Compare what each does when the window changes by one letter: count it all again, or change one count; '
                  'why the right end never has to go back; what missing saves over comparing the counts; '
                  'and how one loop does the work of the for and the while.',
        'members': [
            {'function': 'min_window_brute', 'label': 'Every start, every end',
             'approach': 'From each start, tries ends until the window covers t, counting every window from scratch. O(n³) at worst.',
             'when': 'To say first in an interview, or to check the fast version on short strings.'},
            {'file': 'mw-single', 'function': 'min_window_single', 'label': 'One window, one loop',
             'approach': 'Keeps what is needed per letter and how many are missing. One question a turn: something missing, take a letter on the right; nothing missing, record and drop one on the left. O(n + m).',
             'when': 'The easiest to follow and to explain; as good an answer as the next one.'},
            {'file': 'mw', 'function': 'min_window', 'label': 'One window, a for and a while',
             'approach': 'The same counts and moves: a for takes the letters, an inner while records and shrinks as long as t is covered. O(n + m).',
             'when': 'The form seen most often, and the one that carries over to the other window questions.'},
        ],
    }],
    'mw-longest': [{
        'id': 'longest-window', 'title': 'The longest valid window',
        'prompt': 'Compare the two loops line by line: what makes the window valid, what is kept to know it, and why '
                  'both record the length after shrinking.',
        'members': [
            {'function': 'longest_unique', 'label': 'No letter twice',
             'approach': 'Shrinks while the letter just taken is inside twice. O(n).',
             'when': 'LC 3, the most asked of these questions.'},
            {'file': 'mw-distinct', 'function': 'longest_k_distinct', 'label': 'At most k different letters',
             'approach': 'Shrinks while the dict of counts has more than k keys; a key goes when its count reaches 0. O(n).',
             'when': 'LC 340 and 904: repeats are fine, variety is limited.'},
        ],
    }],
    'mw-distinct': [{
        'id': 'k-distinct', 'title': 'At most k different letters',
        'prompt': 'The same window in both. Compare how each knows the number of different letters: the keys of the dict, '
                  'or distinct; what each has to do when a count reaches 0; and how many keys each keeps.',
        'members': [
            {'function': 'longest_k_distinct', 'label': 'Read it off the keys',
             'approach': 'One plain dict; a key is deleted when its count reaches 0, so len(count) is the answer. O(n), and never more than k + 1 keys.',
             'when': 'The least to keep: nothing beside the dict, and little memory when s has many different letters.'},
            {'file': 'mw-distinct-counted', 'function': 'longest_k_distinct_counted', 'label': 'Keep the number beside it',
             'approach': 'A Counter, and distinct, up when a count leaves 0 and down when it returns. O(n), with a key for every letter seen.',
             'when': 'When you want the shape of min_window again, with distinct in the place of missing, and no key to delete.'},
        ],
    }],
    'mw-fixed': [{
        'id': 'anagrams', 'title': 'Find every anagram of p in s',
        'prompt': 'The same window of len(p) letters in both. Compare what each counts: what is still missing, down to 0, or what '
                  'is matched, up to len(p); how need is target minus have, and missing is len(p) minus matched; and where each '
                  'tests against where it changes the count, as a letter comes in and as one goes out.',
        'members': [
            {'function': 'find_anagrams', 'label': 'Count what is missing',
             'approach': 'One dict, need, lowered as a letter comes in and raised as one goes out; missing says how many are still lacking, and 0 is an anagram. O(n + m).',
             'when': 'The least to keep, and the same need and missing as in min_window.'},
            {'file': 'mw-matched', 'function': 'find_anagrams_matched', 'label': 'Count what is matched',
             'approach': 'Two dicts: target, fixed, and have, the letters inside; matched says how many of them p asks for, and len(p) is an anagram. O(n + m).',
             'when': 'When counting up reads easier: have is simply what the window holds, with no numbers below 0.'},
        ],
    }],
    'iv-brute': [{
        'id': 'merge-intervals', 'title': 'Merge the overlapping intervals',
        'prompt': 'Compare what each has to ask before it knows that an interval is finished: every pair again after each merge, '
                  'or one comparison with the last merged one; and what the sort buys for its O(n log n).',
        'members': [
            {'function': 'merge_brute', 'label': 'Any two that overlap',
             'approach': 'Searches all pairs for two that overlap, merges them, and searches again from the start. O(n³) at worst.',
             'when': 'To say first in an interview, or to check the fast version on small inputs.'},
            {'file': 'iv', 'function': 'merge', 'label': 'Sort by start, one pass',
             'approach': 'After sorting, compares each interval with the last merged one only: extend it, or start a new one. O(n log n).',
             'when': 'The answer expected; O(n) when the intervals come sorted.'},
        ],
    }],
    'iv-rooms': [{
        'id': 'meeting-rooms', 'title': 'How many rooms do the meetings need?',
        'prompt': 'Compare what each keeps while time passes: an end time for each room, or only how many meetings are running; '
                  'how each lets a meeting start the moment another ends; and what each can and cannot tell at the end.',
        'members': [
            {'function': 'min_rooms', 'label': 'A heap of end times',
             'approach': 'Takes meetings by start and keeps when each room is free. The first to empty is reused if it is free, else a room is opened. O(n log n).',
             'when': 'When it also matters which meeting gets which room: store the room beside its end time.'},
            {'file': 'iv-sweep', 'function': 'min_rooms_sweep', 'label': 'A sweep over events',
             'approach': 'Turns each meeting into +1 at its start and -1 at its end, sorts them, and takes the highest running count. O(n log n).',
             'when': 'When only the number is asked for, or a meeting takes more than one unit (car pooling).'},
        ],
    }],
    'mk-brute': [{
        'id': 'merge-k', 'title': 'Merge k sorted lists',
        'prompt': 'Compare how often each touches a node: once in a big sort, once for every list that comes after it, once in and '
                  'out of a heap of k, or once a round; what each makes of the lists being sorted; and what each keeps in memory.',
        'members': [
            {'function': 'merge_k_brute', 'label': 'Collect and sort',
             'approach': 'Copies every value, sorts them all and builds new nodes. O(N log N) time, O(N) space.',
             'when': 'To say first in an interview; it does not use that the lists are sorted.'},
            {'file': 'mk-chain', 'function': 'merge_one_by_one', 'label': 'One list after another',
             'approach': 'Merges each list into the result so far, which is walked again every time. O(N · k) time, O(1) space.',
             'when': 'A handful of lists, or as the step on the way to the pairs.'},
            {'file': 'mk', 'function': 'merge_k_lists', 'label': 'A heap of the k heads',
             'approach': 'Pops the smallest head, links it, and pushes the node behind it. O(N log k) time, O(k) space.',
             'when': 'The answer expected, and the only one here that also works on streams.'},
            {'file': 'mk-pairs', 'function': 'merge_pairs', 'label': 'Pairs, in rounds',
             'approach': 'Merges lists two at a time until one is left: log₂ k rounds over all nodes. O(N log k) time, no heap.',
             'when': 'When all the lists are in memory; it needs only the merge of two.'},
        ],
    }],
    'ss-brute': [{
        'id': 'subarray-sum', 'title': 'Count the subarrays with sum k',
        'prompt': 'Compare how each finds the starts that fit an end: trying them all, subtracting every earlier prefix sum, '
                  'moving the left end of a window, or looking one value up; what each keeps; and what each takes for granted '
                  'about the numbers.',
        'members': [
            {'function': 'subarray_sum_brute', 'label': 'Every start, every end',
             'approach': 'Keeps a running sum from each start and compares it with k at every end. O(n²) time, O(1) space.',
             'when': 'To say first in an interview; it needs no extra memory.'},
            {'file': 'ss-pairs', 'function': 'subarray_sum_pairs', 'label': 'Pairs of prefix sums',
             'approach': 'Adds up once, then subtracts every earlier prefix sum from each one. O(n²) time, O(n) space.',
             'when': 'As the step to the map: it shows that the inner loop is a search.'},
            {'file': 'ss', 'function': 'subarray_sum', 'label': 'One pass and a map',
             'approach': 'Counts how often each prefix sum came up and adds the count of prefix - k. O(n) time and space.',
             'when': 'The answer expected: right for negative numbers and zeros too.'},
            {'file': 'ss-window', 'function': 'subarray_sum_window', 'label': 'A window, positive numbers only',
             'approach': 'Takes numbers on the right, drops them on the left while the sum is above k. O(n) time, O(1) space.',
             'when': 'Only when every number is positive; then it needs no map.'},
        ],
    }],
    'tr-brute': [{
        'id': 'trap-water', 'title': 'Trap the rain water',
        'prompt': 'Compare how each finds the two walls around a bar: scanning for them, writing them down, keeping only one maximum '
                  'a side, or closing a dip when its right wall comes; whether it adds water column by column or layer by layer; '
                  'and what each keeps in memory.',
        'members': [
            {'function': 'trap_brute', 'label': 'Scan to both sides',
             'approach': 'For every bar, looks for the tallest on each side and adds the water over that bar. O(n²) time.',
             'when': 'To say first in an interview: it states the formula the others rest on.'},
            {'file': 'tr-maxima', 'function': 'trap_maxima', 'label': 'Two lists of maxima',
             'approach': 'One pass from each side writes down the tallest so far; a third pass adds up. O(n) time and space.',
             'when': 'When it must be right at once: the plainest O(n) version.'},
            {'file': 'tr', 'function': 'trap', 'label': 'Two pointers',
             'approach': 'The side with the lower maximum settles its bar and moves in. O(n) time, O(1) space.',
             'when': 'The answer expected.'},
            {'file': 'tr-stack', 'function': 'trap_stack', 'label': 'A stack, layer by layer',
             'approach': 'Bars wait on a stack, lower and lower; a higher one closes a dip and fills a flat layer. O(n) time and space.',
             'when': 'When the bars come one at a time from the left, or as practice for next-greater problems.'},
        ],
    }],
    'islands-brute': [{
        'id': 'islands', 'title': 'Count the islands',
        'prompt': 'Compare how each makes sure an island is counted once: searched again from every cell, sunk by '
                  'recursion, sunk from a queue, or kept as joined sets; what each costs in time and memory, and which '
                  'can take land that is still being added.',
        'members': [
            {'function': 'num_islands_brute', 'label': 'Search from every cell',
             'approach': 'Searches the whole island again from each of its cells and counts it at the first. O((R · C)²) when all is land.',
             'when': 'To say first in an interview; it changes nothing in the grid.'},
            {'file': 'islands', 'function': 'num_islands', 'label': 'Scan and sink, recursive',
             'approach': 'Each land cell the scan meets is a new island, sunk at once by a DFS. O(R · C), recursion up to R · C deep.',
             'when': 'The answer expected: the shortest to write.'},
            {'file': 'islands-bfs', 'function': 'num_islands_bfs', 'label': 'Scan and sink, with a queue',
             'approach': 'The same scan, sinking from a queue instead of by recursion. O(R · C).',
             'when': 'A large grid in Python, where the recursion would go too deep.'},
            {'file': 'islands-union', 'function': 'num_islands2', 'label': 'Union-find',
             'approach': 'Takes the land cells one at a time and joins each to the islands beside it: a few finds a cell. Returns the count after every one.',
             'when': 'Land that appears over time (LC 305); for one fixed grid it is more code for the same cost.'},
        ],
    }],
}


def attach(code_files):
    """Each group on the file that declares it."""
    for f in code_files:
        if f['id'] in GROUPS:
            f['alternatives'] = GROUPS[f['id']]
    return code_files
