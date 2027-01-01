"""What every function of the lesson's code does, takes and returns: the hover note on its name in the Code panel.

One entry per function, by file id and qualified name (`Codec.serialize.write`): (what it does, its arguments, what it
returns). What it does may be None when the lesson part already has a note under that name: that text stays, and gets the
arguments and the result. A class has just a sentence. attach() refuses to build when a function has no entry, when an
entry names no function, or when the arguments are not exactly the signature's.
"""
import ast
import re

KEY = 'The key looked up or stored.'
CAP = 'How many keys fit before one has to go.'
VALUE = "The key's value, or `-1` when it is not in the cache."
USER = 'Who is asking. Each user is limited apart from the others.'
NOW = 'When the request arrives, in seconds.'
LIMIT = 'The most requests a user may make per window.'
WINDOW = 'How long the limit counts over, in seconds.'
TOKENS = 'The most tokens a bucket holds: the biggest burst.'
RATE = 'Tokens added per second.'
ALLOWED = '`True` to let the request through, `False` to refuse it.'
COURSES = 'How many courses there are, numbered `0` to `n - 1`.'
PAIRS = 'Pairs `(course, pre)`: `pre` must come before `course`.'
ORDER = 'A list of all n courses in an order that works, or `[]` when there is a cycle.'
BEGIN, END = 'The word the ladder starts from. It need not be in the list.', 'The word to reach. It must be in the list.'
WORD_LIST = 'The words the ladder may use, all of the same length.'
LADDER = 'How many words the shortest ladder has, both ends counted, or `0` when there is none.'
ROOT, DATA = "The tree's root, or `None` for an empty tree.", 'The string `serialize` made.'
TEXT, TREE = 'The tree as one string, its tokens joined by commas.', 'The root of the rebuilt tree, or `None` when it was empty.'
INTERVALS, MEETINGS = 'Intervals `[start, end]`, in any order.', 'Pairs `(start, end)`, in any order. One may start the moment another ends.'
ROOMS = 'The number of rooms: the most meetings running at the same moment, `0` when there are none.'
NUMBERS, TARGET, COUNTED = 'Whole numbers. They may be negative or zero.', 'The sum to look for.', 'How many subarrays sum to `k`, `0` when there are none.'
HEIGHTS, TRAPPED = 'The heights of the bars, each one unit wide, `0` or more.', 'How many units of water stay between the bars.'
HEADS, MERGED_HEAD = 'The heads of the lists. A list may be empty (`None`).', 'The head of the one sorted list, made of the same nodes, or `None` when there are none.'
LIST_NODE = 'A node of a singly linked list: a value and the node after it.'
LIST_NODE_INIT = ('Makes a node, the last of its list unless a next one is given.', {'val': 'The value it holds.', 'next': 'The node after it, or `None`.'}, None)
MERGE_TWO = (None, {'a': 'The head of a sorted list, or `None`.', 'b': 'The head of another, or `None`.'}, 'The head of the merged list, or `None` when both are empty.')
NODE_INIT = ('Makes a node, a leaf unless children are given.',
             {'val': "The node's value.", 'left': 'Its left child, or `None`.', 'right': 'Its right child, or `None`.'}, None)
S, WORDS = 'The string to split.', 'The dictionary. A word may be used any number of times.'
SPLITS = '`True` if `s` can be cut into words of the dictionary with nothing left over, else `False`.'
GRID, ISLANDS = "Rows of `'1'` (land) and `'0'` (water).", 'How many islands there are.'
ROW, COL = "The cell's row.", "The cell's column."

NOTES = {
    'lru-brute': {
        'LRUCache.__init__': ('Starts an empty cache.', {'capacity': CAP}, None),
        'LRUCache._touch': (None, {'key': 'The key just used.'}, 'Nothing: it changes `order`.'),
        'LRUCache.get': (None, {'key': KEY}, VALUE),
        'LRUCache.put': (None, {'key': KEY, 'val': 'The value to keep for it.'}, 'Nothing: it changes the cache.'),
        'LRUCache': 'An LRU cache on a dict and a list in order of use. Every use searches the list: $O(n)$ a call.',
    },
    'lru-cache': {
        'Node': 'One entry of the doubly linked list. It keeps its key too, so an evicted node says which map entry to delete.',
        'Node.__init__': ('Makes a node linked to nothing yet.',
                          {'key': "The entry's key. The default is for the two sentinels.", 'val': "The entry's value."}, None),
        'LRUCache.__init__': ('Starts an empty cache: a map, and a list that is just its two sentinels.', {'capacity': CAP}, None),
        'LRUCache._remove': (None, {'node': 'The node to unlink. It must be in the list.'}, 'Nothing: it changes the list.'),
        'LRUCache._add_front': (None, {'node': 'The node to link in, now the most recently used.'}, 'Nothing: it changes the list.'),
        'LRUCache.get': (None, {'key': KEY}, VALUE),
        'LRUCache.put': (None, {'key': KEY, 'val': 'The value to keep for it.'}, 'Nothing: it changes the cache.'),
        'LRUCache': 'An LRU cache on a map and a doubly linked list: every call is $O(1)$.',
    },
    'lru-locked': {
        'ThreadSafeLRUCache': 'The $O(1)$ LRU cache with each call under one lock, so threads can share it.',
        'ThreadSafeLRUCache.__init__': ('Starts an empty cache and its lock.', {'capacity': CAP}, None),
        'ThreadSafeLRUCache.get': ("The plain cache's `get`, under the lock. Reading needs it too: a hit moves a node.", {'key': KEY}, VALUE),
        'ThreadSafeLRUCache.put': ("The plain cache's `put`, under the lock: no thread sees it half done.",
                                   {'key': KEY, 'val': 'The value to keep for it.'}, 'Nothing: it changes the cache.'),
    },
    'threads-lru': {
        'get': ('Looks a key up and marks it as just used, holding the lock from the read of the map to the write of the list.', {'key': KEY}, VALUE),
        'put': ('Adds a key as the most recent, first evicting the least recent when the cache is full, all under one lock. It takes the key to be new.',
                {'key': 'The key to add.', 'value': 'The value to keep for it.'}, 'Nothing: it changes the cache.'),
    },
    'lfu-cache': {
        'LFUCache': 'A cache that evicts the least frequently used key, and among equals the least recent. Every call is $O(1)$.',
        'LFUCache.__init__': ('Starts an empty cache: no keys, no counts, no groups.', {'capacity': CAP}, None),
        'LFUCache._touch': (None, {'key': 'The key just used. It must be in the cache.'}, 'Nothing: it changes the counts and groups.'),
        'LFUCache.get': (None, {'key': KEY}, VALUE),
        'LFUCache.put': (None, {'key': KEY, 'value': 'The value to keep for it.'}, 'Nothing: it changes the cache.'),
    },
    'lfu-remove': {
        'LFUCache': 'The LFU cache as before, with one more method: `remove`.',
        'LFUCache.remove': (None, {'key': 'The key to delete. One that is not there changes nothing.'}, 'Nothing: it changes the cache.'),
    },
    'course-schedule': {
        'find_order': (None, {'n': COURSES, 'prerequisites': PAIRS}, ORDER),
        'can_finish': (None, {'n': COURSES, 'prerequisites': PAIRS}, '`True` if every course can be taken, `False` when there is a cycle.'),
    },
    'course-schedule-brute': {'find_order_brute': (None, {'n': COURSES, 'prerequisites': PAIRS}, ORDER)},
    'course-schedule-simple': {'find_order_simple': (None, {'n': COURSES, 'prerequisites': PAIRS}, ORDER)},
    'course-schedule-dfs': {
        'find_order_dfs': (None, {'n': COURSES, 'prerequisites': PAIRS}, ORDER),
        'find_order_dfs.dfs': (None, {'u': 'The course to finish. It has not been seen yet.'}, '`True` once `u` is finished, `False` on a cycle.'),
    },
    'course-levels': {
        'build_levels': (None, {'n': COURSES, 'prerequisites': PAIRS},
                         'A list of rounds, each a list of courses that can be taken together, or `None` when there is a cycle.'),
    },
    'service-affected': {
        'affected': (None, {'n': 'How many services there are, numbered `0` to `n - 1`.',
                            'dependencies': 'Pairs `(service, needs)`: `service` breaks when `needs` does.', 'failed': 'The service that went down.'},
                     'The set of services that break with it, `failed` itself left out.'),
    },
    'rl-fixed': {
        'FixedWindow': 'A limiter that counts requests per window of the clock. The simplest, but it lets up to twice the limit through around a boundary.',
        'FixedWindow.__init__': ('Starts a limiter with no requests counted.', {'limit': LIMIT, 'window': WINDOW}, None),
        'FixedWindow.allow': ("Decides one request: counts it in the user's current window unless that window is full. $O(1)$.", {'user': USER, 'now': NOW}, ALLOWED),
    },
    'rl-log': {
        'SlidingLog': 'A limiter that keeps the time of every request it let through. Exact, at the price of up to `limit` times per user.',
        'SlidingLog.__init__': ('Starts a limiter with an empty log for every user.', {'limit': LIMIT, 'window': WINDOW}, None),
        'SlidingLog.allow': ('Decides one request: drops the times older than the window, then lets it through if fewer than `limit` are left. '
                             'Each time is added and dropped once, so $O(1)$ on average.', {'user': USER, 'now': NOW}, ALLOWED),
    },
    'rl-bucket': {
        'TokenBucket': 'A limiter where each request costs a token and tokens come back at a steady rate: bursts up to `capacity`, `rate` on average.',
        'TokenBucket.__init__': ('Starts a limiter. A user has no bucket until their first request, and then a full one.', {'capacity': TOKENS, 'rate': RATE}, None),
        'TokenBucket.allow': ("Decides one request: refills the user's bucket for the time that passed, then spends a token if there is a whole one. $O(1)$.",
                              {'user': USER, 'now': NOW}, ALLOWED),
    },
    'rl-bucket-pseudo': {
        'Create-Token-Bucket': ('Sets up the limiter, with no user known yet.', {'capacity': TOKENS, 'rate': RATE}, 'Nothing: it sets up `buckets`.'),
        'Allow-Request': ("Decides one request: refills the user's bucket for the time that passed, then spends a token if there is a whole one. $O(1)$.",
                          {'user': USER, 'now': NOW}, 'Whether the request goes through.'),
    },
    'rl-gcra': {
        'GCRA': 'The token bucket kept as a single time per user: when their next request is due.',
        'GCRA.__init__': ('Turns the limit into a time per request and a tolerance for bursts.', {'limit': LIMIT, 'window': WINDOW}, None),
        'GCRA.allow': ('Decides one request: refused when the user is already due too far ahead of the clock, else their due time moves on by one interval. $O(1)$.',
                       {'user': USER, 'now': NOW}, ALLOWED),
    },
    'rl-counter': {
        'SlidingCounter': 'A limiter that estimates a sliding window from two counts. Close to the log, with the memory of the fixed window.',
        'SlidingCounter.__init__': ('Starts a limiter with no requests counted.', {'limit': LIMIT, 'window': WINDOW}, None),
        'SlidingCounter.allow': ('Decides one request: estimates how many the last `window` seconds held from this window and part of the one before, and compares with the limit. $O(1)$.',
                                 {'user': USER, 'now': NOW}, ALLOWED),
    },
    'rl-race': {
        'TokenBucket': 'The token bucket with no lock: right for one thread, wrong when several share it.',
        'TokenBucket.__init__': ('Starts a limiter whose buckets every thread shares.', {'capacity': TOKENS, 'rate': RATE}, None),
        'TokenBucket.allow': ('Decides one request by reading the bucket, deciding, then writing it back. Two threads can read the same token and both spend it.',
                              {'user': USER, 'now': NOW}, ALLOWED),
    },
    'rl-locked': {
        'SafeTokenBucket': 'The token bucket with one lock around each decision, so threads can share it.',
        'SafeTokenBucket.__init__': ('Starts a limiter and the lock that guards its buckets.', {'capacity': TOKENS, 'rate': RATE}, None),
        'SafeTokenBucket.allow': ('Decides one request with the read, the decision and the write under one lock: a token is spent once.',
                                  {'user': USER, 'now': NOW}, ALLOWED),
    },
    'rl-redis': {
        'RedisTokenBucket': 'The token bucket kept in Redis, so every server shares the same buckets.',
        'RedisTokenBucket.__init__': ('Registers the Lua script that makes each decision inside Redis.',
                                      {'client': 'A Redis client, with a short timeout so a slow Redis cannot hold requests up.', 'capacity': TOKENS, 'rate': RATE}, None),
        'RedisTokenBucket.allow': ('Decides one request with a single call to Redis, whose clock is used by every server.', {'user': USER},
                                   '`True` to let the request through, `False` to refuse it. `True` as well when Redis fails: it fails open.'),
    },
    'word-ladder': {'ladder_length': (None, {'begin': BEGIN, 'end': END, 'word_list': WORD_LIST}, LADDER)},
    'word-ladder-brute': {
        'one_apart': (None, {'a': 'A word.', 'b': 'Another word of the same length.'}, '`True` when exactly one letter differs, else `False`.'),
        'ladder_length_brute': (None, {'begin': BEGIN, 'end': END, 'word_list': WORD_LIST}, LADDER),
    },
    'word-ladder-bidir': {'ladder_length_bidir': (None, {'begin': BEGIN, 'end': END, 'word_list': WORD_LIST}, LADDER)},
    'sz': {
        'TreeNode': 'One node of a binary tree.',
        'TreeNode.__init__': NODE_INIT,
        'Codec': 'Turns a binary tree into a string and back, with `#` for each missing child.',
        'Codec.serialize': ('Writes the tree in preorder, missing children included, so the string alone is enough to rebuild it. $O(n)$.', {'root': ROOT}, TEXT),
        'Codec.serialize.write': (None, {'node': 'The root of the subtree to write, or `None` for a missing child.'}, 'Nothing: it adds tokens to `out`.'),
        'Codec.deserialize': ('Rebuilds the tree by reading the tokens in the order they were written. $O(n)$.', {'data': DATA}, TREE),
        'Codec.deserialize.read': (None, {}, "The subtree's root, or `None` for `#`."),
    },
    'sz-two': {
        'TreeNode': 'One node of a binary tree.',
        'TreeNode.__init__': NODE_INIT,
        'TwoOrderCodec': 'Turns a tree into its preorder and inorder and back. It works only when no value repeats.',
        'TwoOrderCodec.serialize': ('Writes the values twice, in preorder and in inorder, with no marker for missing children. $O(n)$.', {'root': ROOT},
                                    'The preorder, a `|`, then the inorder, each joined by commas.'),
        'TwoOrderCodec.serialize.walk': ('Visits a subtree once, adding each value to both orders.', {'node': "The subtree's root, or `None`."},
                                         'Nothing: it adds to `pre` and `ino`.'),
        'TwoOrderCodec.deserialize': ('Rebuilds the tree from its two orders. $O(n^2)$ at worst: each root is searched for in the inorder.', {'data': DATA}, TREE),
        'TwoOrderCodec.deserialize.build': ('Builds one subtree: the first value of its preorder is the root, and its place in the inorder splits left from right.',
                                            {'pre': "The subtree's values in preorder.", 'ino': 'The same values in inorder.'},
                                            "The subtree's root, or `None` when there are no values."),
    },
    'sz-level': {
        'TreeNode': 'One node of a binary tree.',
        'TreeNode.__init__': NODE_INIT,
        'LevelCodec': 'Turns a binary tree into a string and back, level by level, with a queue instead of recursion.',
        'LevelCodec.serialize': ('Writes the tree level by level, `#` for each missing child. $O(n)$.', {'root': ROOT}, TEXT),
        'LevelCodec.deserialize': ('Rebuilds the tree level by level: each node taken from the queue gets the next two tokens as its children. $O(n)$.', {'data': DATA}, TREE),
        'LevelCodec.deserialize.make': (None, {}, 'A new node, or `None` for `#`.'),
    },
    'sz-bst': {
        'TreeNode': 'One node of a binary tree.',
        'TreeNode.__init__': NODE_INIT,
        'BSTCodec': 'Turns a binary search tree into a string and back. The order of its values says where each belongs, so no `#` is needed.',
        'BSTCodec.serialize': ('Writes the values in preorder, nothing for missing children. $O(n)$.', {'root': ROOT}, TEXT),
        'BSTCodec.serialize.write': ('Writes the subtree at `node`: itself, its left side, its right side.', {'node': "The subtree's root, or `None`."},
                                     'Nothing: it adds values to `out`.'),
        'BSTCodec.deserialize': ('Rebuilds the tree from its preorder alone, using each value once. $O(n)$.', {'data': DATA}, TREE),
        'BSTCodec.deserialize.read': ('Builds the subtree that comes next, and stops at the first value too large to belong to it.',
                                      {'high': 'The largest value this subtree may hold.'}, "The subtree's root, or `None` when the next value belongs further up."),
    },
    'sz-nary': {
        'Node': 'One node of a tree with any number of children.',
        'Node.__init__': ('Makes a node, a leaf unless children are given.', {'val': "The node's value.", 'children': 'A list of its children, or `None` for none.'}, None),
        'NaryCodec': 'Turns a tree with any number of children per node into a string and back.',
        'NaryCodec.serialize': ('Writes the tree in preorder, each value followed by how many children it has. $O(n)$.', {'root': ROOT}, TEXT + ' Empty for an empty tree.'),
        'NaryCodec.serialize.write': ('Writes the subtree at `node`: its value, its number of children, then each child.', {'node': "The subtree's root."},
                                      'Nothing: it adds tokens to `out`.'),
        'NaryCodec.deserialize': ('Rebuilds the tree: the count after each value says how many children to read. $O(n)$.', {'data': DATA}, TREE),
        'NaryCodec.deserialize.read': ('Reads one whole subtree and leaves `tokens` just after it.', {}, "The subtree's root."),
    },
    'wb': {'word_break': ('Can the string be cut into dictionary words? It answers for every prefix, shortest first, each from the shorter ones. '
                          'Up to $n^2/2$ slices.', {'s': S, 'words': WORDS}, SPLITS)},
    'wb-brute': {
        'word_break_brute': ('Tries every way to cut the string, working the same rests out again and again: up to $O(2^n)$ calls.', {'s': S, 'words': WORDS}, SPLITS),
        'word_break_brute.splits': (None, {'i': 'Where the rest starts: `s[:i]` is already cut into words.'}, '`True` if the rest can be split, else `False`.'),
    },
    'wb-memo': {
        'word_break_memo': ('The brute force with each rest worked out once and remembered: at most $n + 1$ different calls.', {'s': S, 'words': WORDS}, SPLITS),
        'word_break_memo.splits': (None, {'i': 'Where the rest starts: `s[:i]` is already cut into words.'}, '`True` if the rest can be split, else `False`.'),
    },
    'wb-longest': {'word_break_longest': ('Word Break that looks back only as far as the longest word reaches: about $n \\cdot L$ slices instead of $n^2/2$.',
                                          {'s': S, 'words': WORDS}, SPLITS)},
    'wb-trie': {'word_break_trie': ('Word Break that walks a trie from each place a split reaches, and stops as soon as no word goes on. No slices are made.',
                                    {'s': S, 'words': WORDS}, SPLITS)},
    'wb-all': {
        'word_break_all': ('Word Break II: every way to split the string, not just whether there is one. There can be about $2^n$ of them.', {'s': S, 'words': WORDS},
                           'A list of sentences, the words of each joined by spaces. Empty when there is none.'),
        'word_break_all.sentences': (None, {'i': 'Where the rest starts.'}, "A list of sentences for the rest. At the end of the string it is `['']`: one way, with nothing left."),
    },
    'mw': {'min_window': ('The shortest piece of `s` that holds every letter of `t`, copies counted: grow a window on the right, shrink it on the left while it still covers `t`. '
                          '$O(|s| + |t|)$.', {'s': 'The string to search in.', 't': 'The letters needed, in any order. A repeated letter is needed that many times.'},
                          "The shortest window, as a string, or `''` when none covers `t`.")},
    'mw-single': {'min_window_single': ('The shortest piece of `s` that holds every letter of `t`, copies counted, with one move a turn: a letter in on the right while something is missing, '
                                        'else a letter out on the left. $O(|s| + |t|)$.',
                                        {'s': 'The string to search in.', 't': 'The letters needed, in any order. A repeated letter is needed that many times.'},
                                        "The shortest window, as a string, or `''` when none covers `t`.")},
    'mw-brute': {
        'covers': ('Does the window hold every letter of `t`, copies counted? $O(|\\text{window}| + |t|)$ each time it is asked.',
                   {'window': 'The piece of `s` being tried.', 't': 'The letters needed.'}, '`True` when nothing of `t` is missing, else `False`.'),
        'min_window_brute': ('The shortest piece of `s` that holds every letter of `t`, by trying each start with longer and longer ends: about $n^2/2$ windows, $O(n^3)$ at worst.',
                             {'s': 'The string to search in.', 't': 'The letters needed, in any order. A repeated letter is needed that many times.'},
                             "The shortest window, as a string, or `''` when none covers `t`."),
    },
    'mw-longest': {'longest_unique': ('The longest piece of `s` with no letter twice: grow a window on the right, shrink it on the left while a letter repeats. $O(n)$.',
                                      {'s': 'The string to search in.'}, 'Its length, `0` for an empty string.')},
    'mw-fixed': {'find_anagrams': ("Every place in `s` where some ordering of `p` starts: slide a window of `p`'s length and watch what it still lacks. $O(|s| + |p|)$.",
                                   {'s': 'The string to search in.', 'p': 'The word whose letters are looked for, in any order.'},
                                   'A list of start indices, in order. Empty when there is none.')},
    'mw-matched': {'find_anagrams_matched': ("Every place in `s` where some ordering of `p` starts: slide a window of `p`'s length and count how many of its letters `p` asks for. $O(|s| + |p|)$.",
                                     {'s': 'The string to search in.', 'p': 'The word whose letters are looked for, in any order.'},
                                     'A list of start indices, in order. Empty when there is none.')},
    'mw-distinct': {'longest_k_distinct': ('The longest piece of `s` with at most `k` different letters: grow a window on the right, shrink it on the left while it has too many. $O(n)$.',
                                           {'s': 'The string to search in.', 'k': 'How many different letters are allowed.'}, 'Its length, `0` when `s` is empty or `k` is 0.')},
    'mw-distinct-counted': {'longest_k_distinct_counted': ('The longest piece of `s` with at most `k` different letters: the same window, with the number of different letters kept beside the counts. $O(n)$.',
                                           {'s': 'The string to search in.', 'k': 'How many different letters are allowed.'}, 'Its length, `0` when `s` is empty or `k` is 0.')},
    'iv': {'merge': ('Joins every group of overlapping intervals into one: sort by start, then extend the last merged one or start a new one. $O(n \\log n)$.',
                     {'intervals': INTERVALS + ' It is not changed.'}, 'The merged intervals as `[start, end]` lists, sorted and without overlaps.')},
    'iv-brute': {
        'overlapping_pair': ('Looks for two intervals that overlap, trying every pair: up to $n^2/2$ tests.', {'intervals': INTERVALS}, 'The indices `(i, j)` of the first such pair, or `None` when no two overlap.'),
        'merge_brute': ('Joins every group of overlapping intervals into one by merging any two that overlap until none do. $O(n^3)$ at worst.', {'intervals': INTERVALS + ' It is not changed.'},
                        'The merged intervals, sorted and without overlaps.'),
    },
    'iv-gaps': {'free_times': ('The stretches that no interval covers, from `opens` to `closes`. $O(n \\log n)$.',
                               {'busy': 'The busy intervals, in any order, all between `opens` and `closes`. They may overlap.', 'opens': 'Where the time looked at begins.', 'closes': 'Where it ends.'},
                               'The free stretches as `[start, end]` lists, in order. Empty when everything is busy.')},
    'iv-insert': {'insert': ('Puts one more interval into a sorted list, joining it with all it overlaps. One pass, no sort: $O(n)$.',
                             {'intervals': 'Intervals sorted by start, none overlapping another.', 'new': 'The interval to put in, as `[start, end]`.'}, 'A new list, again sorted and without overlaps.')},
    'iv-both': {'intersections': ('The stretches that are in both lists. A pointer on each list, moving past the interval that ends first: $O(n + m)$.',
                                  {'a': 'Intervals sorted by start, none overlapping another.', 'b': 'A second such list.'}, 'The shared stretches as `[start, end]` lists, in order. One point in common gives `[x, x]`.')},
    'iv-keep': {'erase_overlaps': ('The fewest intervals to remove so that no two overlap: sort by end and keep each one that still fits. $O(n \\log n)$.',
                                   {'intervals': INTERVALS + ' Two that only touch do not overlap here.'}, 'How many have to go. It does not say which.')},
    'iv-rooms': {'min_rooms': ('How many rooms the meetings need: take them by start, and keep in a min-heap when each room is free again. $O(n \\log n)$.', {'meetings': MEETINGS}, ROOMS)},
    'iv-sweep': {'min_rooms_sweep': ('How many rooms the meetings need: count +1 at each start and -1 at each end in time order, and take the highest count. $O(n \\log n)$.', {'meetings': MEETINGS}, ROOMS)},
    'iv-daily': {'servers_daily': ('How many servers jobs need that run every day at the same hours, past midnight too. $O(n \\log n)$.',
                                   {'jobs': 'Pairs `(start, end)` within one day. An end at or before the start means the next morning.', 'day': 'How long a day is, in the same unit.'},
                                   'The most jobs running at the same moment.')},
    'mk': {'ListNode.__init__': LIST_NODE_INIT, 'ListNode': LIST_NODE,
           'merge_k_lists': ('Merges k sorted linked lists into one: keep the head of each in a min-heap, pop the smallest, push the node behind it. $O(N \\log k)$ for $N$ nodes in all.', {'lists': HEADS}, MERGED_HEAD)},
    'mk-brute': {'ListNode.__init__': LIST_NODE_INIT, 'ListNode': LIST_NODE,
                 'merge_k_brute': ('Merges k sorted linked lists by collecting all values, sorting them and building a new list. $O(N \\log N)$.', {'lists': HEADS + ' They are only read.'},
                                   'The head of a new sorted list, or `None` when there are no nodes.')},
    'mk-chain': {'ListNode.__init__': LIST_NODE_INIT, 'ListNode': LIST_NODE, 'merge_two': MERGE_TWO,
                 'merge_one_by_one': ('Merges k sorted linked lists by merging each in turn into the result so far. $O(N \\cdot k)$ for $N$ nodes in all.', {'lists': HEADS}, MERGED_HEAD)},
    'mk-pairs': {'ListNode.__init__': LIST_NODE_INIT, 'ListNode': LIST_NODE, 'merge_two': MERGE_TWO,
                 'merge_pairs': ('Merges k sorted linked lists two at a time, in rounds, until one is left. $O(N \\log k)$ for $N$ nodes in all.', {'lists': HEADS}, MERGED_HEAD)},
    'mk-runs': {
        'read_blocks': (None, {'run': 'A sorted run: a file, or anything that gives its values in order.', 'size': 'How many values to read at a time.'}, 'A generator of the values of the run, one at a time.'),
        'merge_runs': (None, {'runs': 'The sorted runs.', 'size': 'How many values of a run to read at a time.'}, 'A generator of all values in sorted order.'),
    },
    'ss': {'subarray_sum': ('How many subarrays sum to exactly `k`: one pass, with a map of how often each prefix sum came up. $O(n)$.', {'nums': NUMBERS, 'k': TARGET}, COUNTED)},
    'ss-brute': {'subarray_sum_brute': ('How many subarrays sum to exactly `k`, from every start to every end with a running sum. $O(n^2)$.', {'nums': NUMBERS, 'k': TARGET}, COUNTED)},
    'ss-window': {'subarray_sum_window': ('How many subarrays sum to exactly `k`, with one window, when all numbers are positive. $O(n)$.',
                                          {'nums': 'Positive whole numbers. With a zero or a negative number the answer can be wrong.', 'k': 'The sum to look for, at least 1.'}, 'How many subarrays sum to `k`.')},
    'ss-pairs': {'subarray_sum_pairs': ('How many subarrays sum to exactly `k`, by subtracting every two prefix sums. $O(n^2)$.', {'nums': NUMBERS, 'k': TARGET}, COUNTED)},
    'ss-longest': {'longest_sum_k': ('The longest subarray that sums to exactly `k`: one pass, with a map of where each prefix sum first came up. $O(n)$.', {'nums': NUMBERS, 'k': TARGET}, 'Its length, `0` when there is none.')},
    'ss-divisible': {'subarrays_div_by_k': ('How many subarrays have a sum that `k` divides: one pass, with a count of each remainder of the prefix sums. $O(n)$.',
                                            {'nums': NUMBERS, 'k': 'What the sum has to divide by, at least 1.'}, 'How many such subarrays there are.')},
    'tr': {'trap': ('The water that stays between bars after rain: two pointers that close in from the lower side. $O(n)$ time, $O(1)$ space.', {'height': HEIGHTS}, TRAPPED)},
    'tr-brute': {'trap_brute': ('The water that stays between bars after rain, scanning to both sides from every bar. $O(n^2)$.', {'height': HEIGHTS}, TRAPPED)},
    'tr-maxima': {'trap_maxima': ('The water that stays between bars after rain, with the tallest bar on each side written down first. $O(n)$ time and space.', {'height': HEIGHTS}, TRAPPED)},
    'tr-stack': {'trap_stack': ('The water that stays between bars after rain, filled layer by layer with a stack. $O(n)$ time and space.', {'height': HEIGHTS}, TRAPPED)},
    'tr-grid': {'trap_grid': ('The water that stays on a grid of heights after rain, filled from the border inwards over the lowest wall. $O(mn \\log(mn))$.',
                              {'heights': 'A grid (list of rows) of heights, `0` or more, with at least one cell.'}, 'How many units of water stay on the grid.')},
    'islands': {
        'num_islands': (None, {'grid': GRID + ' It is changed: every island is sunk.'}, ISLANDS),
        'num_islands.sink': (None, {'r': ROW, 'c': COL + ' Off the grid or water, it does nothing.'}, 'Nothing: it changes `grid`.'),
    },
    'islands-brute': {
        'num_islands_brute': (None, {'grid': GRID + ' It is only read.'}, ISLANDS),
        'num_islands_brute.island_of': (None, {'r': "A land cell's row.", 'c': "The land cell's column."}, 'The set of its cells, as `(row, column)` pairs.'),
    },
    'islands-bfs': {'num_islands_bfs': (None, {'grid': GRID + ' It is changed: every island is sunk.'}, ISLANDS)},
    'islands-union': {
        'num_islands2': (None, {'rows': "The grid's height.", 'cols': "The grid's width.", 'positions': 'The cells `(r, c)` that turn to land, in order. One may appear twice.'},
                         'A list with the number of islands after each position.'),
        'num_islands2.find': (None, {'x': 'A land cell `(r, c)`.'}, "The root cell of its island's tree. Two cells are on the same island when their roots are the same."),
    },
}


def definitions(source, language):
    """Every function and class: (qualified name, line, its parameters, or None for a class)."""
    if language == 'pseudocode':
        return [(m[1], source[:m.start()].count('\n') + 1, [p.strip() for p in m[2].split(',') if p.strip()])
                for m in re.finditer(r'^Function ([\w-]+)\((.*?)\):', source, re.M)]
    out = []

    def go(node, outer):
        for c in ast.iter_child_nodes(node):
            if isinstance(c, ast.ClassDef):
                out.append((outer + c.name, c.lineno, None))
            elif isinstance(c, ast.FunctionDef):
                assert not (c.args.vararg or c.args.kwarg or c.args.kwonlyargs or c.args.posonlyargs), c.name
                out.append((outer + c.name, c.lineno, [a.arg for a in c.args.args if a.arg not in ('self', 'cls')]))
            go(c, outer + c.name + '.' if isinstance(c, (ast.ClassDef, ast.FunctionDef)) else outer)
    go(ast.parse(source), '')
    return out


def noted(f):
    """The file with a full note on every function: what it does, its arguments, what it returns."""
    if f.get('language', 'python') not in ('python', 'pseudocode'):
        return f
    defs = definitions(f['source'], f.get('language', 'python'))
    notes, entries = NOTES.get(f['id'], {}), [dict(a) for a in f.get('annotations', [])]
    missing = {q for q, _, _ in defs} - set(notes)
    assert not missing, f"{f['id']}: no note in function_notes.py for {sorted(missing)}"
    assert set(notes) <= {q for q, _, _ in defs}, f"{f['id']}: notes on nothing: {sorted(set(notes) - {q for q, _, _ in defs})}"
    plain = [q.split('.')[-1] for q, _, params in defs if params is not None]
    for q, line, params in defs:
        name = q.split('.')[-1]
        if params is None:      # a class name has no hover of its own: its note is its line's
            if not any(a.get('line') == line and 'name' not in a and 'col' not in a for a in entries):
                entries.append({'line': line, 'text': notes[q]})
            continue
        text, args, returns = notes[q]
        assert list(args) == params, f"{f['id']}: {q} takes {params}, its note says {list(args)}"
        assert returns or name == '__init__', f"{f['id']}: {q}: what does it return?"
        more = {**({'args': args} if args else {}), **({'returns': returns} if returns else {})}
        own = [a for a in entries if a.get('name') in (name, f'self.{name}') and 'line' not in a]
        assert bool(own) != bool(text), f"{f['id']}: {q} " + ('has a note already: say None' if own else 'has no note yet')
        for a in own:
            a.update(more)
        if not own:             # a name several classes define is each one's own, on its line
            entries.append({'name': name, **({'line': line} if plain.count(name) > 1 else {}), 'text': text, **more})
    return {**f, 'annotations': entries}


def attach(code_files):
    return [noted(f) for f in code_files]
