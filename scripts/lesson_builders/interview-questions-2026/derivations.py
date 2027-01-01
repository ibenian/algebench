"""The code derivations of the LRU Cache scene (docs/code-derivations.md): from the brute-force LRU cache to the O(1)
one (optimize), and from the O(1) LRU cache to the LFU cache (generalize). Type along offers them on the class in hand
and walks the change step by step, each leap's insight folded until the learner asks.

Both ends are whole classes. A step with `code` is the whole class after that step; the last is the target class
exactly, so Code it ends on it (test_interview_questions_lesson.py checks). What the target file adds beside the class
(the Node class, the imports) is said in the steps.
"""
import re

import course_schedule
import intervals
import lfu_cache
import lru_cache
import merge_lists
import min_window
import number_of_islands
import rate_limiter
import serialize_tree
import subarray_sum
import trapping_water
import word_break
import word_ladder


def class_code(source, name):
    """A top-level class of a file as Type along resolves it: from its `class` line to its last indented line."""
    lines = source.split('\n')
    start = next(i for i, l in enumerate(lines) if re.match(rf'class {re.escape(name)}\b', l))
    end = start
    for i in range(start + 1, len(lines)):
        if lines[i].strip() and not lines[i].startswith((' ', '\t')):
            break
        if lines[i].strip():
            end = i
    return '\n'.join(lines[start:end + 1])


def top_code(source, name):
    """A top-level def or class as Type along resolves it (topLevelFunctions in src/code-alternatives.ts): from its line
    to its last line before the next top-level statement."""
    lines = source.split('\n')
    start = next(i for i, l in enumerate(lines) if re.match(rf'(?:def|class) {re.escape(name)}\b', l))
    end = start
    for i in range(start + 1, len(lines)):
        if lines[i].strip() and not lines[i][0].isspace():
            break
        if lines[i].strip():
            end = i
    return '\n'.join(lines[start:end + 1])


def step(id, title, description, **rest):
    return {'id': id, 'title': title, 'description': description, **rest}


def leap(insight, reasoning, question, verification, focus, step_id, scene='lru-cache'):
    return {'insight': insight, 'reasoning': reasoning,
            'expertPrompt': f'Ask "{question}" and let the learner find it from the scene. Say the idea outright only when they are stuck or ask.',
            'verification': verification, 'visualization': {'focus': focus, 'scene': scene, 'step': step_id}}


# The O(1) LRU cache before eviction is added: the map and the list with their two moves, get, and a put that only
# inserts. A step on the way to the target, so Code it can stop there.
LRU_NO_EVICTION = '''class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.map = {}                          # key -> node
        self.head, self.tail = Node(), Node()  # sentinels: no edge cases
        self.head.next, self.tail.prev = self.tail, self.head

    def _remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def _add_front(self, node):
        node.prev, node.next = self.head, self.head.next
        self.head.next.prev = node
        self.head.next = node

    def get(self, key):
        if key not in self.map:
            return -1
        node = self.map[key]
        self._remove(node)
        self._add_front(node)
        return node.val

    def put(self, key, val):
        if key in self.map:
            self._remove(self.map[key])
        node = Node(key, val)
        self.map[key] = node
        self._add_front(node)'''


def code_derivations():
    lru = class_code(lru_cache.OPTIMAL_SOURCE, 'LRUCache')
    ladder = top_code(word_ladder.SOURCE, 'ladder_length')
    bidir = top_code(word_ladder.BIDIR_SOURCE, 'ladder_length_bidir')
    kahn = top_code(course_schedule.SOURCE, 'find_order')
    sliding_log = top_code(rate_limiter.LOG_SOURCE, 'SlidingLog')
    sliding_counter = top_code(rate_limiter.COUNTER_SOURCE, 'SlidingCounter')
    lfu = class_code(lfu_cache.SOURCE, 'LFUCache')
    islands = top_code(number_of_islands.SOURCE, 'num_islands')
    codec, codec_levels, codec_bst, codec_nary = (top_code(source, name) for source, name in (
        (serialize_tree.SOURCE, 'Codec'), (serialize_tree.LEVEL_SOURCE, 'LevelCodec'),
        (serialize_tree.BST_SOURCE, 'BSTCodec'), (serialize_tree.NARY_SOURCE, 'NaryCodec')))
    wb_memo, wb_table, wb_longest, wb_trie, wb_all = (top_code(source, name) for source, name in (
        (word_break.MEMO_SOURCE, 'word_break_memo'), (word_break.SOURCE, 'word_break'), (word_break.LONGEST_SOURCE, 'word_break_longest'),
        (word_break.TRIE_SOURCE, 'word_break_trie'), (word_break.ALL_SOURCE, 'word_break_all')))
    mw_single, mw, mw_longest, mw_fixed, mw_distinct = (top_code(source, name) for source, name in (
        (min_window.SINGLE_SOURCE, 'min_window_single'), (min_window.SOURCE, 'min_window'), (min_window.LONGEST_SOURCE, 'longest_unique'),
        (min_window.FIXED_SOURCE, 'find_anagrams'), (min_window.DISTINCT_SOURCE, 'longest_k_distinct')))
    iv, iv_gaps, iv_insert, iv_keep, iv_rooms, iv_sweep, iv_daily = (top_code(source, name) for source, name in (
        (intervals.SOURCE, 'merge'), (intervals.GAPS_SOURCE, 'free_times'), (intervals.INSERT_SOURCE, 'insert'), (intervals.KEEP_SOURCE, 'erase_overlaps'),
        (intervals.ROOMS_SOURCE, 'min_rooms'), (intervals.SWEEP_SOURCE, 'min_rooms_sweep'), (intervals.DAILY_SOURCE, 'servers_daily')))
    ss_pairs, ss_map, ss_longest, ss_divisible = (top_code(source, name) for source, name in (
        (subarray_sum.PAIRS_SOURCE, 'subarray_sum_pairs'), (subarray_sum.SOURCE, 'subarray_sum'), (subarray_sum.LONGEST_SOURCE, 'longest_sum_k'), (subarray_sum.DIVISIBLE_SOURCE, 'subarrays_div_by_k')))
    tr_maxima, tr, tr_stack, tr_grid = (top_code(source, name) for source, name in (
        (trapping_water.MAXIMA_SOURCE, 'trap_maxima'), (trapping_water.SOURCE, 'trap'), (trapping_water.STACK_SOURCE, 'trap_stack'), (trapping_water.GRID_SOURCE, 'trap_grid')))
    mk_chain, mk, mk_pairs, mk_runs = (top_code(source, name) for source, name in (
        (merge_lists.CHAIN_SOURCE, 'merge_one_by_one'), (merge_lists.SOURCE, 'merge_k_lists'), (merge_lists.PAIRS_SOURCE, 'merge_pairs'), (merge_lists.RUNS_SOURCE, 'merge_runs')))
    islands_queue = top_code(number_of_islands.BFS_SOURCE, 'num_islands_bfs')
    islands_union = top_code(number_of_islands.UNION_SOURCE, 'num_islands2')
    return [
        {
            'id': 'lru-list-to-linked', 'title': 'Make every LRU call O(1)', 'intent': 'optimize',
            'from': {'file': 'lru-brute', 'function': 'LRUCache'}, 'to': {'file': 'lru-cache', 'function': 'LRUCache'},
            'description': 'The list version is right but O(n): it searches the list for a key and shifts it on eviction. A hash map from key to node finds a node at once, and a doubly linked list unlinks it and relinks it at the front with a few pointer writes. Together every get and put is O(1), at the cost of a node per key and two pointers in each.',
            'concepts': ['dsa.lru-cache', 'dsa.hash-map', 'dsa.doubly-linked-list'],
            'steps': [
                step('find-the-scans', 'Find the O(n) work', 'Which lines walk or shift the whole list on every call?', leap=leap(
                    'order.remove(key) scans the list for the key and pop(0) shifts every key left: each call is O(n).',
                    'A Python list keeps order but finds an item only by searching, and removing from the front moves everything after it. Every use of a key pays for both.',
                    'Which two lines get slower as the cache grows, and why?',
                    'The learner names remove and pop(0) and says what each one costs.',
                    'the list steps counter in the brute-force run', 'brute-force')),
                step('reach-the-node', 'Reach the entry without searching', 'What if the map held, for each key, its place in the order itself, not just its value?', leap=leap(
                    'Map each key to its node in a doubly linked list: the map finds the node in O(1), and the list unlinks or relinks it in O(1).',
                    'A linked-list node can leave or join the list by rewriting its neighbours\' pointers, with no shifting; the map removes the search. It must be doubly linked, since unlinking needs the node before it, and a node keeps its key, so evicting it can delete its map entry.',
                    'If you could jump straight to a key\'s place in the order, what list would let you move it in O(1)?',
                    'The learner explains why the list must be doubly linked and why a node stores its key.',
                    'the map arrows into the list', 'insight')),
                step('sentinels', 'Add a head and a tail that never move', 'A Node class (key, val, prev, next) goes beside the cache. Two sentinel nodes, head and tail, bracket the list, so every real node always has a node before and after it: _remove and _add_front need no checks for an empty list or an end. vals and order become one map from key to node.'),
                step('move-to-front', 'get and put move a node to the front', 'get unlinks the node and relinks it after head; put does the same with a new node (unlinking the old one if the key was cached). Still no eviction.', code=LRU_NO_EVICTION),
                step('evict-tail', 'Evict from just before tail', 'Over capacity, the least recent node is tail.prev: unlink it and delete its key from the map. Every operation is now a few pointer writes and a dict operation: O(1).', code=lru),
            ],
        },
        {
            'id': 'lru-to-lfu', 'title': 'Evict the least used, not the least recent', 'intent': 'generalize',
            'from': {'file': 'lru-cache', 'function': 'LRUCache'}, 'to': {'file': 'lfu-cache', 'function': 'LFUCache'},
            'description': 'LFU evicts the key used the fewest times, the least recent among ties. Keep a use count per key, and a group of keys per count, each group in LRU order: eviction takes the front of the lowest group, named by min_count, so it never searches. Every call stays O(1).',
            'concepts': ['dsa.lfu-cache', 'dsa.lru-cache', 'dsa.cache-eviction'],
            'steps': [
                step('count-uses', 'Count each key\'s uses', 'LRU forgets how often a key was used: a key read a thousand times goes before one read once, just because it was read longer ago. Keep counts[key], the times it was used; a get hit and a put on a cached key each add one.'),
                step('group-by-count', 'Find the least used key without searching', 'Scanning the counts for the smallest is O(n). What could hold the keys so the least used is always at hand?', leap=leap(
                    'Keep a group of keys per count, each group in LRU order (least recent first): the key to evict is the front of the lowest group.',
                    'A use moves a key from group c to the end of group c + 1, an O(1) delete and append; within a group the order is exactly LRU, which breaks ties. An OrderedDict per group does both in O(1), standing in for the hand-made linked list.',
                    'If keys were sorted into rows by use count, which key would you evict, and how would a use move a key?',
                    'The learner says why the front of the lowest group is the right key to evict, and why each group must keep LRU order.',
                    'the rows of self.groups as a key moves up', 'insight', 'lfu-cache')),
                step('min-count', 'Track the lowest group in use', 'Which group is the lowest one with keys, without looking through them all?', leap=leap(
                    'min_count names the lowest non-empty group, and it only changes in two ways: up by one when its group empties on a use, and back to 1 when a new key arrives.',
                    'A use moves a key up exactly one count, so if the lowest group empties, the key that left it is now in min_count + 1: the new lowest. A new key starts at count 1, the lowest possible. Nothing else changes which group is lowest, because get and put are the only calls. A remove(key) would break this: it could empty the lowest group with no key moving up, and the next lowest count would have to be searched for (or the groups kept in a linked list by count, as in LeetCode 432).',
                    'When min_count\'s group empties because its last key was used, where did that key go?',
                    'The learner explains both ways min_count changes and why neither needs a search.',
                    'self.min_count and the gold row', 'run', 'lfu-cache')),
                step('write-it', 'Write it with an OrderedDict per count', 'The map and the linked list become vals, counts and groups (a defaultdict of OrderedDict, imported from collections) and min_count. _touch moves a key up one group; get touches on a hit; put touches a cached key, or evicts groups[min_count]\'s oldest key when full and adds the new key to group 1.', code=lfu),
            ],
        },
        {
            'id': 'wl-pairs-to-neighbours', 'title': 'Make the neighbours, don\'t compare every pair', 'intent': 'optimize',
            'from': {'file': 'word-ladder-brute', 'function': 'ladder_length_brute'}, 'to': {'file': 'word-ladder', 'function': 'ladder_length'},
            'description': 'The brute force compares every pair of words to build the whole graph before searching it: n² · L. A word\'s neighbours can be made instead, by changing one letter at a time and keeping the results that are words (a set answers that in O(L)): 26 · L tries a word, and only for the words the search reaches. Counting levels replaces the distance map.',
            'concepts': ['dsa.word-ladder', 'dsa.implicit-graph', 'dsa.bfs', 'dsa.visited-set'],
            'steps': [
                step('find-the-pairs', 'Find the quadratic work', 'Which line costs the most, and does the search need all of it?', leap=leap(
                    'Building adj compares every word with every other: n² pairs of L letters, before the search takes a step, and most of the graph is never visited.',
                    'BFS only ever asks "what are this word\'s neighbours?", and only for the words it reaches. Building every edge up front pays for all the others.',
                    'Which line runs n² times, and how many of those edges does the search use?',
                    'The learner points at the adj line and says it compares every pair, used or not.',
                    'the pairs counted in the brute-force run', 'brute-force', 'word-ladder')),
                step('make-neighbours', 'Make a word\'s neighbours on the spot', 'How else could you find the words one letter away from hot?', leap=leap(
                    'Change each letter of the word to each of a–z and keep the results that are in a set of the words: 26 · L candidates, each checked in O(L).',
                    'The alphabet is small and fixed, so trying every one-letter change is cheaper than comparing against every word when n is large. The graph is never stored: its edges are made when needed (an implicit graph).',
                    'If you could only change one letter of hot, what words could you try, and how would you know which are real?',
                    'The learner says the 26 · L tries and why the word list must become a set.',
                    'the tries for the word being expanded', 'insight', 'word-ladder')),
                step('visited-by-removal', 'Remove a word when it is reached', 'A word reached is removed from the set, so it is never queued twice: the set is the visited check too, and dist goes. The ladder\'s length is counted level by level: every word in the queue at a level\'s start is one change further than the level before.'),
                step('write-it', 'Write the BFS with levels', 'words becomes a set (checking end first), the queue starts at begin with steps = 1; each level pops the words queued before it, returns steps on end, and queues each neighbour made from it.', code=ladder),
            ],
        },
        {
            'id': 'wl-one-end-to-both', 'title': 'Search from both ends', 'intent': 'optimize',
            'from': {'file': 'word-ladder', 'function': 'ladder_length'}, 'to': {'file': 'word-ladder-bidir', 'function': 'ladder_length_bidir'},
            'description': 'A BFS from begin visits every word nearer than end: with b neighbours a word and a ladder of d changes, about b^d words. Two searches, one from each end, meet in the middle having visited about 2 · b^(d/2). The worst case is the same, O(n · L² · 26); what shrinks is the part of the dictionary visited.',
            'concepts': ['dsa.bidirectional-bfs', 'dsa.bfs', 'dsa.word-ladder'],
            'steps': [
                step('where-the-time-goes', 'See how the frontier grows', 'Each level holds about b times as many words as the one before. How many words has the search touched when it reaches end?', leap=leap(
                    'The frontier grows like b^level, so nearly all the work is in the last levels, far from begin.',
                    'BFS cannot stop before reaching end\'s level, and by then it has expanded every word in every level before. Halving the depth cuts the work far more than in half.',
                    'If every word has 5 neighbours, how many words are 6 levels away, and how many 3?',
                    'The learner says the frontier grows geometrically and the last levels dominate.',
                    'the queue as each level fills it', 'optimal', 'word-ladder')),
                step('meet-in-the-middle', 'Search from end too, and meet', 'What if a second search started from end at the same time?', leap=leap(
                    'Two searches of depth d/2 each, one from begin and one from end, meet when a word made by one is in the other\'s frontier: about 2 · b^(d/2) words, not b^d.',
                    'Both searches go one level at a time, so the first word they share is on a shortest ladder: its length is the levels of both plus one. The frontiers must be sets, since each new word is checked against the other side\'s frontier.',
                    'If both ends search at once, when can they stop, and how long is the ladder then?',
                    'The learner says when the searches meet and why the ladder found is a shortest one.',
                    'front and back growing towards each other', 'bidirectional', 'word-ladder')),
                step('grow-the-smaller', 'Always grow the smaller side', 'Each round expands whichever frontier is smaller (swapping front and back): the cost of a round is the size of the frontier expanded, so the smaller one keeps both searches small. words holds the words neither side has reached; a level is one set, built as nxt.'),
                step('write-it', 'Write the two searches', 'front and back start as {begin} and {end}; each round grows the smaller, returns steps + 1 on meeting the other side, and moves on with nxt.', code=bidir),
            ],
        },
        {
            'id': 'course-scan-to-kahn', 'title': 'Count what each course waits for', 'intent': 'optimize',
            'from': {'file': 'course-schedule-simple', 'function': 'find_order_simple'}, 'to': {'file': 'course-schedule', 'function': 'find_order'},
            'description': 'The simple version is the right idea, take a course that waits for nothing, but each round scans every course for one, and taking it scans every set to discard it: O(n · (n + m)). Keep a count of what each course waits for instead, a list of who needs each course, and a queue of the courses at 0: each course and each prerequisite is handled once, O(n + m).',
            'concepts': ['dsa.topological-sort', 'dsa.kahn', 'dsa.in-degree'],
            'steps': [
                step('find-the-scans', 'Find the scans', 'Which two lines walk over all the courses, on every round?', leap=leap(
                    'next(...) scans every course for one that waits for nothing, and the discard loop visits every course\'s set: each round is O(n + m), and there are n rounds.',
                    'Both scans look for something that changed in only a few places: taking a course frees only the courses that need it.',
                    'When a course is taken, which courses can it change?',
                    'The learner names the two scans and says only the taken course\'s dependents change.',
                    'the waits sets after a course is taken', 'insight', 'topological-sort')),
                step('count-instead', 'A count, and who needs each course', 'What would you keep so that taking a course touches only the courses that need it?', leap=leap(
                    'Keep indeg[c], how many prerequisites c still waits for, and adj[pre], the courses that need pre: taking u lowers indeg of each course in adj[u] by one.',
                    'The sets were only ever asked "are you empty?": a count answers that. The reverse edges let a taken course reach exactly the courses it frees.',
                    'If you only need to know when a course waits for nothing, what is the least you must keep for it?',
                    'The learner says why a count is enough and why the edges must point from prerequisite to course.',
                    'indeg and the arrows out of a taken course', 'optimal', 'topological-sort')),
                step('queue-the-free', 'A queue of the courses at 0', 'Courses whose count reaches 0 go in a queue, so the next free course is always at hand without a scan. A cycle needs no check of its own: its courses never reach 0, so fewer than n come out.'),
                step('write-it', 'Write Kahn\'s algorithm', 'Build adj and indeg from the prerequisites, queue the courses at 0, take from the queue into order, lower each dependent\'s count and queue it at 0; an order shorter than n means a cycle.', code=kahn),
            ],
        },
        {
            'id': 'rl-fixed-to-log', 'title': 'No double burst at a window\'s edge', 'intent': 'fix',
            'from': {'file': 'rl-fixed', 'function': 'FixedWindow'}, 'to': {'file': 'rl-log', 'function': 'SlidingLog'},
            'description': 'A fixed window counts requests per window of the clock, so a user can spend the whole limit at the end of one window and again at the start of the next: twice the limit in a moment. Counting the requests of the last window from now, whatever the clock says, closes that gap: keep the time of each request let through, and drop the ones older than a window.',
            'concepts': ['sysd.fixed-window-counter', 'sysd.sliding-window-log', 'sysd.rate-limiting'],
            'steps': [
                step('find-the-burst', 'Find the burst', 'With a limit of 5 a minute, how many requests can pass between 0:59 and 1:01?', leap=leap(
                    'Ten: five at the end of the first window and five at the start of the next, since each window\'s count starts again at 0.',
                    'The window is fixed to the clock, not to the request: the count forgets everything at each boundary, however recent.',
                    'What does the counter know about a request made one second before the window changed?',
                    'The learner shows the ten requests in two seconds and says why the counter allows them.',
                    'the counts on either side of a window\'s edge', 'fixed-window', 'rate-limiter')),
                step('keep-the-times', 'Keep when each request was let through', 'A deque per user holds the times of the requests let through, oldest first. On each request the times a window old or older are popped from the front; what is left is exactly the last window, from now.'),
                step('write-it', 'Write the sliding log', 'logs maps a user to a deque; allow drops the old times, refuses at the limit, else records now.', code=sliding_log),
            ],
        },
        {
            'id': 'rl-log-to-counter', 'title': 'Two counters instead of every time', 'intent': 'optimize',
            'from': {'file': 'rl-log', 'function': 'SlidingLog'}, 'to': {'file': 'rl-counter', 'function': 'SlidingCounter'},
            'description': 'The log is exact but keeps up to limit times per user, and a limit of thousands across millions of users is a lot of memory. Two fixed-window counters, this window\'s and the last, estimate the sliding window: the last window\'s count weighted by how much of it still overlaps the window ending now. O(1) per user, close to exact.',
            'concepts': ['sysd.sliding-window-counter', 'sysd.sliding-window-log', 'sysd.fixed-window-counter'],
            'steps': [
                step('what-it-keeps', 'See what the log keeps', 'How much does the log hold for one user at a limit of 10,000 an hour, and for a million users?', leap=leap(
                    'Up to limit times per user: memory grows with the limit, not with what the decision needs.',
                    'The decision is one comparison, "fewer than limit in the last window?": a count would do, if the count of a sliding window could be had without the times.',
                    'To decide one request, what single number do you need, and could you get it without every time?',
                    'The learner says the log is O(limit) per user and that only a count is needed.',
                    'a user\'s log as it fills', 'sliding-log', 'rate-limiter')),
                step('weight-the-last', 'Estimate from two windows', 'The window ending now covers the start of this clock window and part of the last one. What if the requests of the last window were spread evenly over it?', leap=leap(
                    'estimate = current + previous × the share of the last window still inside the sliding one (1 − elapsed / window).',
                    'Assuming the last window\'s requests were even, the part of it still in view holds that share of its count. It is exact when they were even and off by at most the uneven part otherwise, with two counters per user.',
                    '40% into this window, how much of the last window is still in the last minute, and so how many of its requests count?',
                    'The learner derives the weight 1 − elapsed / window and says when the estimate is exact.',
                    'the two counters and the weight', 'sliding-counter', 'rate-limiter')),
                step('write-it', 'Write the sliding counter', 'counts maps (user, window number) to a count; allow reads this window\'s and the last, weights the last, refuses when the estimate reaches the limit, else counts the request.', code=sliding_counter),
            ],
        },
        {
            'id': 'sz-two-lists-to-markers', 'title': 'One list, with the gaps marked', 'intent': 'optimize',
            'from': {'file': 'sz-two', 'function': 'TwoOrderCodec'}, 'to': {'file': 'sz', 'function': 'Codec'},
            'description': 'Two lists rebuild the tree only while no value repeats, and each root is searched for: O(n²) on a tree that leans one way. Write a # for every missing child instead. Preorder alone then fixes the tree, repeated values and all, and one pass over the tokens rebuilds it: O(n).',
            'concepts': ['dsa.serialize-tree', 'dsa.preorder', 'dsa.inorder', 'dsa.null-marker'],
            'steps': [
                step('what-inorder-does', 'See what the second list is for', 'Preorder already gives every value. What does build look up in inorder?', leap=leap(
                    'Only where the left side ends. Preorder has the values in order but not the shape.',
                    'k is the number of values on the left of the root; nothing else is taken from inorder. Finding it costs a search, and a repeated value makes the search find the wrong place.',
                    'Once you know the root, what is the one number build still needs?',
                    'The learner says the second list only tells how long the left side is.',
                    'the two trees with the same preorder', 'brute-force', 'serialize-tree')),
                step('mark-the-gaps', 'Let the list say where a side ends', 'What could you add to preorder itself, so that the end of a side shows?', leap=leap(
                    'A marker for every missing child. Each value is then followed by exactly two subtrees, and each # by none.',
                    'A side is over once every value in it has had its two subtrees, so its end needs no number. Nothing depends on the values, so they may repeat.',
                    'If every missing child were written down too, how would the two trees\' lists differ?',
                    'The learner says each value promises two subtrees and # promises none, so the shape is fixed.',
                    'the first place the two strings differ', 'insight', 'serialize-tree')),
                step('one-shared-place', 'Read from one shared place', 'build copied its part of both lists. With markers no part has to be cut out: every call takes the next token from the same iterator, and leaves it just after its own subtree.'),
                step('write-it', 'Write both halves', 'write puts # for None, else the value and its two sides. read takes a token: # is None, a value is a node whose left side, then right side, are read the same way. 2n + 1 tokens, each written and read once.', code=codec),
            ],
        },
        {
            'id': 'sz-depth-to-levels', 'title': 'Do it without recursion', 'intent': 'alternative',
            'from': {'file': 'sz', 'function': 'Codec'}, 'to': {'file': 'sz-level', 'function': 'LevelCodec'},
            'description': 'The recursion goes as deep as the tree, and Python stops at about 1,000 calls while LeetCode allows 10,000 nodes in one chain. Write the tree level by level from a queue instead: the same markers and the same O(n), with nothing to overflow.',
            'concepts': ['dsa.serialize-tree', 'dsa.bfs', 'dsa.queue', 'dsa.null-marker'],
            'steps': [
                step('how-deep', 'See how deep the calls go', 'In a tree where every node has only a left child, how many calls to write are waiting at the bottom?', leap=leap(
                    'One for every node: the depth of the recursion is the height of the tree.',
                    'write(node) returns only after both its sides are written, so a chain of n nodes holds n calls open.',
                    'When does the first call to write return?',
                    'The learner says the calls waiting are the path from the root, and that a chain is the worst case.',
                    'the calls row while 12 is written', 'optimal', 'serialize-tree')),
                step('write-from-a-queue', 'Write from a queue', 'Keep what is still to be written in a queue, missing children included. Take one, write it or #, and queue both children of a node. The tokens are the same ones, level by level.'),
                step('whose-children', 'Find each node\'s children in the string', 'Reading level by level, how do you know whose child a token is?', leap=leap(
                    'Keep the nodes in a queue as they are made. The next two tokens always belong to the node at the front.',
                    'Nodes joined the writer\'s queue in the order they were written, and their children were queued in that same order. The reader\'s queue repeats it, leaving out the missing ones, which have no children.',
                    'After the root, whose children come next in the string? And after those?',
                    'The learner says the front node takes the next two tokens, and why a # is not queued.',
                    'the queue as the string is read back', 'level-order', 'serialize-tree')),
                step('write-it', 'Write it with the queues', 'deque is imported from collections. make turns one token into a node or None; an empty tree leaves the queue empty from the start.', code=codec_levels),
            ],
        },
        {
            'id': 'sz-search-tree', 'title': 'Drop the markers for a search tree', 'intent': 'optimize',
            'from': {'file': 'sz', 'function': 'Codec'}, 'to': {'file': 'sz-bst', 'function': 'BSTCodec'},
            'description': 'If the tree is a binary search tree (LC 449), its values already say where each side ends, so the n + 1 markers can go: n tokens in place of 2n + 1. The reader carries an upper limit and stops a side at the first value over it.',
            'concepts': ['dsa.serialize-tree', 'dsa.binary-search-tree', 'dsa.preorder'],
            'steps': [
                step('what-order-tells', 'Use what a search tree promises', 'In preorder 8, 3, 10, 9, 12 of a search tree, where does the left side of 8 end?', leap=leap(
                    'At the first value over 8. Everything on the left is smaller, everything on the right is larger.',
                    'The marker told the reader that a side was over. Here the next value tells it: 10 cannot be anywhere under the left side of 8.',
                    'Which values of the list can be on the left of 8, and how do you know?',
                    'The learner finds the end of the left side from the values alone.',
                    'the frame where 10 is refused', 'bst', 'serialize-tree')),
                step('carry-a-limit', 'Carry an upper limit', 'What must a call to read know, to decide whether the next value is its own?', leap=leap(
                    'The largest value its subtree may hold: the node\'s value on the left, and the limit it was given on the right.',
                    'No lower limit is needed. The left side is read first and takes every smaller value, so what is left for the right side is larger already.',
                    'If a node was given the limit high, what limits do its two sides get?',
                    'The learner gives both limits and says why no lower one is needed.',
                    'the limit above the tree', 'bst', 'serialize-tree')),
                step('look-before-taking', 'Look before taking', 'A refused value must stay for a caller further up, so the reader looks at the next value without taking it. An iterator cannot do that; a deque can, with values[0] and popleft.'),
                step('write-it', 'Write it', 'write skips missing children. read(high) returns None when nothing is left or the next value is over high, and otherwise takes it and reads its two sides. An empty string is the empty tree.', code=codec_bst),
            ],
        },
        {
            'id': 'sz-binary-to-nary', 'title': 'Allow any number of children', 'intent': 'generalize',
            'from': {'file': 'sz', 'function': 'Codec'}, 'to': {'file': 'sz-nary', 'function': 'NaryCodec'},
            'description': 'A marker works because a binary node has exactly two places for a child. With any number of children (LC 428) there is no fixed number of places, so each node writes how many children it has, and the reader reads that many.',
            'concepts': ['dsa.n-ary-tree', 'dsa.serialize-tree', 'dsa.preorder', 'dsa.recursion'],
            'steps': [
                step('why-markers-fail', 'See why # is not enough', 'A node has three children. How many # should follow them?', leap=leap(
                    'There is no right number: with no fixed places, nothing is missing. The reader needs to know when the children stop.',
                    'In a binary tree each value is followed by exactly two subtrees. Here it is followed by some number of them, and that number is what the string has to say.',
                    'What did the reader of a binary tree know about every node, that it no longer knows?',
                    'The learner says the reader no longer knows how many subtrees follow a value.',
                    'the children of 10 and of 30', 'n-ary', 'serialize-tree')),
                step('write-the-count', 'Write the count before the children', 'Put the number of children right after the value: the reader has it before it needs it, and a leaf writes 0. An end marker after the last child would do as well, with a check before each child.'),
                step('write-it', 'Write it with counts', 'The two fixed calls become a loop over the children, in both halves. The node is now Node, with a list of children. An empty tree has nothing to write a count for, so it is the empty string.', code=codec_nary),
            ],
        },
        {
            'id': 'wb-remember', 'title': 'Ask about each suffix once', 'intent': 'optimize',
            'from': {'file': 'wb-brute', 'function': 'word_break_brute'}, 'to': {'file': 'wb-memo', 'function': 'word_break_memo'},
            'description': 'The brute force asks whether the same suffix can be split over and over, and the calls grow exponentially. There are only n + 1 suffixes. Keep the answer for each, and the same recursion looks up O(n²) slices.',
            'concepts': ['dsa.word-break', 'dsa.memoization', 'dsa.overlapping-subproblems', 'dsa.recursion'],
            'steps': [
                step('count-the-questions', 'Count the different questions', 'For "aaaab" the brute force makes 12 calls. How many different questions do they ask?', leap=leap(
                    'Five: one for each suffix, "aaaab" down to "b".',
                    'A call is described by i alone. Different first words lead to the same i, and all the work below it is done again each time.',
                    'Which boxes of the call tree ask the same thing?',
                    'The learner counts the different suffixes and compares that with the number of calls.',
                    'the red boxes of the call tree', 'brute-force', 'word-break')),
                step('safe-to-keep', 'Check that an answer can be kept', 'Can the answer for a suffix depend on the words taken before it?', leap=leap(
                    'No. splits(i) looks only at s from i on and at the words, and neither changes.',
                    'Words may be used again, so nothing before i limits what may follow. If each word could be used only once, i alone would not be enough.',
                    'Would "ab" have another answer if we had come to it by "aa" rather than by "a", "a"?',
                    'The learner says the answer depends on i alone, and why that makes it safe to keep.',
                    'the boxes answered from the cache', 'memo', 'word-break')),
                step('write-it', 'Write it with a cache', 'One line: @cache over splits, imported from functools. Each i runs once and tries at most n ends.', code=wb_memo),
            ],
        },
        {
            'id': 'wb-recursion-to-table', 'title': 'Fill a table instead of recursing', 'intent': 'alternative',
            'from': {'file': 'wb-memo', 'function': 'word_break_memo'}, 'to': {'file': 'wb', 'function': 'word_break'},
            'description': 'The cache ends up with one answer per position, and each needs only answers nearer one end of the string. So fill them in that order with two loops: the same O(n²) lookups, and no recursion that a long string could overflow.',
            'concepts': ['dsa.word-break', 'dsa.dynamic-programming', 'dsa.memoization'],
            'steps': [
                step('turn-it-round', 'Ask about the front of the string', 'splits(i) asks about what is left. What would the same question be about the letters already covered?', leap=leap(
                    'ok[i]: can the first i letters be split? They can when they end in a word and the letters before that word can be split.',
                    'Taking the last word off a prefix leaves a shorter prefix, just as taking the first word off a suffix left a shorter suffix.',
                    'If the first 7 letters can be split, what do you know about the last word of that split?',
                    'The learner states the rule: some j with ok[j] true and s[j:i] a word.',
                    'the gold bar over "sand"', 'insight', 'word-break')),
                step('order-of-filling', 'Find the order', 'Which entries does ok[i] read?', leap=leap(
                    'Only earlier ones, j < i. Filled from left to right, each is final when it is needed.',
                    'The recursion found this order by itself, by waiting. The loop simply starts at the small end.',
                    'When ok[7] is worked out, which entries must be ready?',
                    'The learner says left to right, and gives ok[0] as the starting point.',
                    'the pink cell, always to the left of i', 'optimal', 'word-break')),
                step('where-it-starts', 'Start from the empty string', 'ok[0] is true, for no letters need no words. With False there, no first word could ever count, and every answer would be False. The table has n + 1 entries.'),
                step('write-it', 'Write the two loops', 'For each i, look at every j before it, and stop at the first that works. ok[j] is tested first, so no slice is made where no split ends.', code=wb_table),
            ],
        },
        {
            'id': 'wb-look-back-less', 'title': 'Look back no further than a word', 'intent': 'optimize',
            'from': {'file': 'wb', 'function': 'word_break'}, 'to': {'file': 'wb-longest', 'function': 'word_break_longest'},
            'description': 'The table looks up slices that are longer than every word in the dictionary. Look back only as far as the longest word: O(n · L) lookups in place of O(n²).',
            'concepts': ['dsa.word-break', 'dsa.dynamic-programming'],
            'steps': [
                step('hopeless-slices', 'Find the slices that cannot be words', 'At i = 9 the table looks up "catsanddo". Did it have to?', leap=leap(
                    'No: the longest word has 4 letters, so no slice of more than 4 can be one.',
                    'The inner loop starts at 0 whatever i is, so the further along we are, the longer the hopeless slices get.',
                    'Without the dictionary at hand, only the length of its longest word: which slices can you rule out?',
                    'The learner rules out every j more than 4 before i.',
                    'the dark cells of ok', 'longest-word', 'word-break')),
                step('write-it', 'Start the inner loop later', 'Work out longest once, and start j at i - longest, or at 0 while i is still small. Nothing else changes.', code=wb_longest),
            ],
        },
        {
            'id': 'wb-set-to-trie', 'title': 'Let the dictionary stop the search', 'intent': 'alternative',
            'from': {'file': 'wb-longest', 'function': 'word_break_longest'}, 'to': {'file': 'wb-trie', 'function': 'word_break_trie'},
            'description': 'The set can only say yes or no to a whole slice, so each slice is copied and hashed. A trie is read a letter at a time: one walk from a position finds every word that starts there, and ends at the first letter no word goes on with.',
            'concepts': ['dsa.trie', 'dsa.word-break', 'dsa.dynamic-programming'],
            'steps': [
                step('what-a-set-hides', 'See what the set cannot say', 'From position 7, "d" is not a word. Is it worth looking at "do"? And after "sa" at position 3, at "san"?', leap=leap(
                    'Only if some word begins that way. The set cannot say; a trie can, for each node is a beginning of some word.',
                    'The words that start alike share their first nodes, so one walk down tests them all together.',
                    'What would you like the dictionary to tell you after each letter?',
                    'The learner says: whether a word ends here, and whether any word goes on.',
                    'the path down the trie', 'trie', 'word-break')),
                step('go-forwards', 'Go forwards from each position', 'A trie is read from the front of a word. How must the loops change?', leap=leap(
                    'Fix where the word starts, j, and mark the positions where words end: ok[i + 1] = True.',
                    'The table looked back from i for a start. Walking forwards, each reached position hands on to those it leads to. When the loop comes to j, every word ending at j has been seen, so ok[j] is final.',
                    'Standing at a reached position, which positions can you mark at once?',
                    'The learner says each reached j marks the ends of the words starting there, and why ok[j] is final by then.',
                    'the ok row while the walk from 0 goes on', 'trie', 'word-break')),
                step('write-it', 'Build the trie and walk it', 'A node is a dict from a letter to the next node, with the key end where a word stops. Skip a j that is not reached; stop a walk when there is no branch; do not stop when a word ends, for a longer one may go on.', code=wb_trie),
            ],
        },
        {
            'id': 'wb-yes-to-sentences', 'title': 'List every sentence', 'intent': 'generalize',
            'from': {'file': 'wb-memo', 'function': 'word_break_memo'}, 'to': {'file': 'wb-all', 'function': 'word_break_all'},
            'description': 'Now return every way to split the string (LC 140). The recursion on suffixes stays; each call returns its list of sentences in place of True or False, and the cache keeps the lists. The answer can be exponential, so no method is fast on every input.',
            'concepts': ['dsa.word-break', 'dsa.memoization', 'dsa.backtracking', 'dsa.recursion'],
            'steps': [
                step('what-to-return', 'Change what a call returns', 'If you had every sentence for "dog", how would you get those for "sanddog"?', leap=leap(
                    'Put "sand" before each of them. A suffix\'s sentences are each first word joined to every sentence of the rest.',
                    'The yes-or-no version stopped at the first word that worked. Now every first word counts, so the loop runs to the end.',
                    'Which words can come first, and what follows each of them?',
                    'The learner builds "sand dog" from the list of position 7.',
                    'the list of position 3 being built', 'all-sentences', 'word-break')),
                step('nothing-left', 'Decide what nothing left returns', 'What list should the end of the string give?', leap=leap(
                    'A list with one empty sentence. An empty list means there is no way, and nothing would ever be built from it.',
                    'True becomes a list with one entry and False an empty list, so a dead end adds nothing without any special test.',
                    'How many ways are there to split a string with no letters?',
                    'The learner tells one empty sentence from no sentences.',
                    'the last row, position 10', 'all-sentences', 'word-break')),
                step('write-it', 'Write it with lists', 'found collects each word joined to each sentence of the rest, with a space only when something follows. The cache still helps: "dog" is worked out once for both sentences.', code=wb_all),
            ],
        },
        {
            'id': 'mw-starts-to-window', 'title': 'Slide one window', 'intent': 'optimize',
            'from': {'file': 'mw-brute', 'function': 'min_window_brute'}, 'to': {'file': 'mw-single', 'function': 'min_window_single'},
            'description': 'The brute force starts again from every start and counts every window from scratch: O(n³) at worst. But the first end that covers t never moves back when the start moves on, and one letter in or out changes one count. So one window slides over the string once: O(n + m).',
            'concepts': ['dsa.minimum-window-substring', 'dsa.sliding-window', 'dsa.frequency-count', 'cs.amortized-analysis'],
            'steps': [
                step('ends-never-back', 'Look at where the windows end', 'From each start, where does the first window that covers t end? Can that end ever move back?', leap=leap(
                    'Never. The ends are 5, 10, 10, …, 12: when the start moves on, the end stays or moves on too.',
                    'If s[left + 1..r] covers t, then s[left..r] does as well, for it has one letter more. So the first end for left is at or before the first end for left + 1.',
                    'When you drop the first letter of a window, could a shorter end be enough?',
                    'The learner says why the right end can stay where it is when left moves on.',
                    'the right ends of the bars', 'insight', 'sliding-window')),
                step('change-one-count', 'Stop counting from scratch', 'Two neighbouring windows differ in one letter. Keep need[c], how many more c the window needs: a letter that comes in lowers it by one, a letter that goes out raises it by one. Below 0 means some to spare.'),
                step('one-number', 'Know at once whether t is covered', 'need has a count per letter. How can you tell that nothing is lacking without going through all of them?', leap=leap(
                    'Keep missing, how many letters of t are lacking in all. It changes only when a letter was needed.',
                    'A letter that comes in helps only if its need is above 0; one that goes out hurts only if its need is above 0 afterwards. All others leave missing as it is.',
                    'When does taking a B bring the window closer to covering t, and when not?',
                    'The learner says missing goes down only while the letter is needed, and gives the second B as one that does not count.',
                    'the second B, at 9', 'single-loop', 'sliding-window')),
                step('record-then-drop', 'Record, then drop', 'When nothing is missing the window counts, so compare its length first and only then drop its left letter. Then ask again: is something missing now? One letter on the right may let many go on the left.'),
                step('write-it', 'Write the one pass', 'Each turn asks one question: something missing, take s[right]; nothing missing, record and drop s[left]. Go on while there is a letter to take or the window still covers t, for the last letter may complete it. Keep only where the best window starts and its size, and cut it out once at the end: slicing each new best could cost O(n²). size starts one above any real length, so it also says when there was no window.', code=mw_single),
            ],
        },
        {
            'id': 'mw-one-loop-to-two', 'title': 'Group the moves by letter', 'intent': 'alternative',
            'from': {'file': 'mw-single', 'function': 'min_window_single'}, 'to': {'file': 'mw', 'function': 'min_window'},
            'description': 'The same moves in the same order, written the way they are seen most often: a for takes the letters, and after each one an inner while shrinks for as long as it can. Nothing gets faster or slower; the form carries over to the other window questions.',
            'concepts': ['dsa.minimum-window-substring', 'dsa.sliding-window', 'cs.amortized-analysis'],
            'steps': [
                step('after-each-letter', 'See the moves in groups', 'Look at the turns of the one loop. What happens between one letter taken and the next?', leap=leap(
                    'Zero or more letters are dropped. So each letter taken is followed by a run of drops.',
                    'A drop happens only while nothing is missing, and the next letter is taken only once something is. So take one, then drop while t is covered.',
                    'After the second A comes in, how many letters go before the next one is taken?',
                    'The learner describes the turns as one letter in, then a run of letters out.',
                    'the turns after the second A', 'single-loop', 'sliding-window')),
                step('no-end-condition', 'Let the for end the loop', 'The for stops when the letters run out, and the inner while has by then dropped all it can. So the condition missing == 0 or right < len(s) is no longer needed.'),
                step('right-is-inside', 'Count the last letter in', 'right is now the letter just taken, inside the window, and not the place after it. So the length is right - left + 1.'),
                step('write-it', 'Write it with a for and a while', 'The branch that grows becomes the body of the for, and the branch that shrinks the inner while. A loop in a loop, but left never steps back, so it is still at most 2n moves.', code=mw),
            ],
        },
        {
            'id': 'mw-shortest-to-longest', 'title': 'From the shortest to the longest', 'intent': 'alternative',
            'from': {'file': 'mw', 'function': 'min_window'}, 'to': {'file': 'mw-longest', 'function': 'longest_unique'},
            'description': 'Now the longest piece with no letter twice (LC 3). The ends still only move forward, but growing is what breaks this window, and shrinking repairs it. So the loop shrinks while the window is not valid, and the answer is recorded after it.',
            'concepts': ['dsa.longest-substring-without-repeats', 'dsa.sliding-window', 'dsa.frequency-count'],
            'steps': [
                step('what-breaks-it', 'See what breaks the window', 'Covering t was reached by growing. What does growing do to a window with no repeats?', leap=leap(
                    'It can only break it. So shrink while the window is not valid, not while it is.',
                    'A piece of a window without repeats has none either, so once left has passed a repeat it never needs to come back.',
                    'Which of the two moves can make a repeat, and which can take one away?',
                    'The learner says when each version shrinks: while it covers t, and while a letter repeats.',
                    'the pink window with m twice', 'longest', 'sliding-window')),
                step('what-to-keep', 'Keep only what the test needs', 'There is no t, so there is nothing to need. Count the letters in the window. Before each step it has no repeat, so only the letter just taken can be there twice: test that one count.'),
                step('where-to-record', 'Move the recording', 'When is the length worth comparing?', leap=leap(
                    'After shrinking. Then the window is valid, and the longest valid one that ends at right.',
                    'For the shortest window every step of the shrinking gives a better one, so it is recorded inside the loop. For the longest, shrinking only costs length: record when it stops.',
                    'Why would recording inside the while be wrong here?',
                    'The learner says that inside the loop the window still has a repeat.',
                    'best after the window is valid again', 'longest', 'sliding-window')),
                step('write-it', 'Write it', 'Take the letter, shrink while it is there twice, compare the length. Only the length is returned, so no start is kept.', code=mw_longest),
            ],
        },
        {
            'id': 'mw-any-to-fixed', 'title': 'Keep the window one size', 'intent': 'simplify',
            'from': {'file': 'mw', 'function': 'min_window'}, 'to': {'file': 'mw-fixed', 'function': 'find_anagrams'},
            'description': 'Find every anagram of p in s (LC 438). An anagram has exactly len(p) letters, so the window has one size and nothing has to be searched for: one letter in, one letter out. need and missing stay as they are.',
            'concepts': ['dsa.find-anagrams', 'dsa.sliding-window', 'dsa.frequency-count'],
            'steps': [
                step('one-size', 'Fix the size', 'How long is a window that is an anagram of p?', leap=leap(
                    'Exactly len(p). So each letter that comes in pushes the oldest one out, and left follows from right.',
                    'A shorter window lacks a letter and a longer one has a letter too many, so no other size can ever count.',
                    'If right is at 8 and p has 3 letters, which letter has to go?',
                    'The learner finds the letter len(p) places behind right.',
                    'the red letter, always three behind', 'fixed-window', 'sliding-window')),
                step('cover-is-equal', 'See what covering means now', 'need and missing only say that no letter of p is lacking. Is that enough for an anagram?', leap=leap(
                    'Yes, at this size. len(p) letters that cover p have no room for any other letter.',
                    'Covering p takes len(p) letters, and the window has no more than that.',
                    'If the window has 3 letters and nothing of "abc" is missing, what else can be in it?',
                    'The learner says there is no place left for an extra letter.',
                    'the window when missing is 0', 'fixed-window', 'sliding-window')),
                step('write-it', 'Write it with an if', 'The while becomes an if, for one letter goes out for each that comes in. Every place where nothing is missing goes into found.', code=mw_fixed),
            ],
        },
        {
            'id': 'mw-unique-to-k', 'title': 'Allow k different letters', 'intent': 'generalize',
            'from': {'file': 'mw-longest', 'function': 'longest_unique'}, 'to': {'file': 'mw-distinct', 'function': 'longest_k_distinct'},
            'description': 'Now letters may repeat, but at most k different ones may be in the window (LC 340). The loop stays; only the test for a valid window changes.',
            'concepts': ['dsa.longest-k-distinct', 'dsa.sliding-window', 'dsa.hash-map'],
            'steps': [
                step('another-test', 'Change the test', 'What does the dict of counts already know about how many different letters there are?', leap=leap(
                    'Its number of keys, as long as it holds only letters that are in the window.',
                    'Taking a letter can add at most one key. Dropping one can remove a key, but only when its last copy goes.',
                    'With e twice and c once in the window, how many different letters are there, and where do you read it?',
                    'The learner reads len(count), and sees that a key at 0 would make it wrong.',
                    'the count row as c leaves', 'k-distinct', 'sliding-window')),
                step('delete-at-zero', 'Delete a key at 0', 'A Counter keeps a key whose count has dropped to 0, and it would still be counted. So delete it. A plain dict with get(ch, 0) makes that visible.'),
                step('write-it', 'Write it', 'Shrink while there are more than k keys, then record. With k = 0 the window is emptied each time, and the answer is 0.', code=mw_distinct),
            ],
        },
        {
            'id': 'iv-pairs-to-sorted', 'title': 'Sort first, compare once', 'intent': 'optimize',
            'from': {'file': 'iv-brute', 'function': 'merge_brute'}, 'to': {'file': 'iv', 'function': 'merge'},
            'description': 'The brute force searches all pairs, and starts over after every merge: O(n³) at worst. Sorted by start, the intervals that belong together are neighbours, and each needs one comparison, with the last merged one. The sort is then the only thing that costs more than one pass: O(n log n).',
            'concepts': ['dsa.merge-intervals', 'dsa.interval-merging', 'cs.time-complexity'],
            'steps': [
                step('where-is-the-partner', 'Find what the search is for', 'Which order would put an interval right beside the ones it overlaps?', leap=leap(
                    'Sorted by start. A group of overlapping intervals then stands together, with no stranger in between.',
                    'Between the first and the last start of a group there is no gap, so an interval that starts in between touches the group and belongs to it.',
                    'If you may put the intervals in any order you like, in which one is the partner always next to you?',
                    'The learner says sort by start, and that overlapping ones become neighbours.',
                    'the three colours of the staircase', 'insight', 'intervals')),
                step('only-the-last', 'Compare with the last one only', 'Several intervals are merged already. Which of them can the next one still overlap?', leap=leap(
                    'Only the last. If the next one starts after that has ended, everything merged so far is final.',
                    'A new merged interval was started because there was a gap before it, and later intervals start later still. So nothing can reach back over that gap.',
                    'After a gap, could an interval that comes later in the order still reach the one before the gap?',
                    'The learner says no, because it starts later still, and so one comparison is enough.',
                    '1–7 once 8–10 has started', 'optimal', 'intervals')),
                step('extend-with-max', 'Extend with the later end', 'When they overlap, the start is right already, for the order gave it. The end becomes the later of the two, because the new one may lie wholly inside: 2–4 inside 1–5.'),
                step('write-it', 'Write the one pass', 'merged is empty only for the first, so test that before looking at its last. Append a new list [start, end], which can be extended later without touching the input.', code=iv),
            ],
        },
        {
            'id': 'iv-covered-to-free', 'title': 'Keep the gaps instead', 'intent': 'alternative',
            'from': {'file': 'iv', 'function': 'merge'}, 'to': {'file': 'iv-gaps', 'function': 'free_times'},
            'description': 'Now the question is what no interval covers, between opens and closes. The pass stays the same; a gap is found exactly where merge starts a new interval.',
            'concepts': ['dsa.free-time', 'dsa.interval-merging'],
            'steps': [
                step('where-gaps-show', 'See where the gaps come up', 'At which line does merge know that there is a gap?', leap=leap(
                    'In the else: the next one starts after the last merged one has ended. The gap runs from that end to this start.',
                    'All that came before ends by merged[-1][1], and all that comes later starts at start or after. So nothing covers what lies between.',
                    'When merge starts a new interval, what does that say about the stretch before it?',
                    'The learner points at the else and names both ends of the gap.',
                    'the first gold interval that starts after the line', 'gaps', 'intervals')),
                step('one-number', 'Keep one number', 'Only the end of the last merged interval is ever read. So keep that alone, as until, and drop merged. It moves on with max, as the end did.'),
                step('both-ends', 'Mind the two ends of the day', 'Start with until = opens, and the gap before the first interval comes out of the same test. After the last interval no other comes, so the gap up to closes needs a line of its own.'),
                step('write-it', 'Write it', 'Test for a gap, then move until, in that order. The test is start > until, for a gap of no length is none.', code=iv_gaps),
            ],
        },
        {
            'id': 'iv-merge-to-insert', 'title': 'Insert without sorting', 'intent': 'optimize',
            'from': {'file': 'iv', 'function': 'merge'}, 'to': {'file': 'iv-insert', 'function': 'insert'},
            'description': 'One new interval goes into a list that is sorted and has no overlaps (LC 57). Appending it and calling merge works, but sorts what is sorted already. One pass over the list is enough: O(n).',
            'concepts': ['dsa.insert-interval', 'dsa.interval-merging', 'cs.time-complexity'],
            'steps': [
                step('three-parts', 'Cut the list in three', 'How does each interval in the list stand to the new one?', leap=leap(
                    'First come those that end before it, then those that overlap it, then those that start after it. In that order.',
                    'The list is sorted and has no overlaps, so its starts and its ends both go up. Once one is no longer before the new one, no later one is.',
                    'Go through the list from the left: which intervals does the new one leave as they are?',
                    'The learner names the three parts and says why they come one after the other.',
                    'the bars before, over and after the pink one', 'insert', 'intervals')),
                step('grow-the-new-one', 'Let the new one grow', 'In the middle part, take each interval into the new one: the earlier start, the later end. The start needs a min this time, because the new one was not put in its place by a sort.'),
                step('stop-early', 'Copy the rest unread', 'The first interval that starts after the new one ends the work: put the new one down, and append everything from here on. If none does, the new one goes last.'),
                step('write-it', 'Write the three cases', 'e < start is before; otherwise s <= end is an overlap; otherwise it is after.', code=iv_insert),
            ],
        },
        {
            'id': 'iv-start-to-end', 'title': 'Choose in place of join', 'intent': 'alternative',
            'from': {'file': 'iv', 'function': 'merge'}, 'to': {'file': 'iv-keep', 'function': 'erase_overlaps'},
            'description': 'Now overlapping intervals are not joined: one of them has to go, and as few as possible should (LC 435). The pass and the test stay; the order changes, from start to end.',
            'concepts': ['dsa.non-overlapping-intervals', 'dsa.greedy'],
            'steps': [
                step('turn-it-round', 'Count the ones that stay', 'Removing the fewest is the same as keeping the most. So the question at each interval is: does it fit after the last one kept?'),
                step('sort-by-end', 'Pick the order', 'Which interval is always a good one to keep first?', leap=leap(
                    'The one that ends first. It leaves the most room for all the others, so sort by end.',
                    'Take any best choice and swap its first interval for the one that ends first of all. Nothing after it is disturbed, and as many are kept. So there is a best choice that begins with it, and the same holds for what is left.',
                    'Sorted by start, 1–10 comes first. What happens if you keep it?',
                    'The learner says a long early interval blocks many, and that ending first is what matters.',
                    'the red bar 1–10', 'keep-most', 'intervals')),
                step('touching', 'Settle what touching means', 'In LC 435, 2–4 and 4–7 do not overlap. So an interval fits when start >= until, where merge had start <= end for an overlap.'),
                step('write-it', 'Write it', 'until begins at minus infinity, so the first one always fits. One that does not fit is counted and forgotten: the one kept ends no later.', code=iv_keep),
            ],
        },
        {
            'id': 'iv-one-end-to-many', 'title': 'From one end to one for each room', 'intent': 'generalize',
            'from': {'file': 'iv', 'function': 'merge'}, 'to': {'file': 'iv-rooms', 'function': 'min_rooms'},
            'description': 'merge asks whether the next interval starts before the last one ends. For rooms (LC 253) several meetings may run at once, so there is an end for each room, and the question is whether any of them has passed.',
            'concepts': ['dsa.meeting-rooms', 'dsa.min-heap', 'dsa.interval-merging'],
            'steps': [
                step('an-end-per-room', 'Keep an end for each room', 'Take the meetings by start, as before. A new one needs a room that is free by then: one whose last meeting has ended.'),
                step('ask-one-room', 'Ask only one room', 'There may be many rooms. Which one tells you whether any is free?', leap=leap(
                    'The one that empties first. If that is still taken, all are.',
                    'A room is free when its end is at or before start. If the smallest end is after start, so is every other.',
                    'You may ask a single room whether it is free. Which one do you ask?',
                    'The learner picks the smallest end, and names a min-heap to have it at hand.',
                    'the pink room, free first', 'meeting-rooms', 'intervals')),
                step('replace-or-push', 'Reuse, or open one more', 'If it is free, the meeting takes it: the old end goes out and the new one comes in (heapreplace). If not, push a new end. A room once opened stays in the heap.'),
                step('write-it', 'Read the answer off the heap', 'The heap never shrinks, so its size at the end is the number of rooms that were ever needed.', code=iv_rooms),
            ],
        },
        {
            'id': 'iv-heap-to-sweep', 'title': 'Count, without the rooms', 'intent': 'alternative',
            'from': {'file': 'iv-rooms', 'function': 'min_rooms'}, 'to': {'file': 'iv-sweep', 'function': 'min_rooms_sweep'},
            'description': 'The heap knows which room is free when, but the question asks only how many. So count how many meetings are running: one more at each start, one fewer at each end. The highest count is the answer: O(n log n) again, with no heap.',
            'concepts': ['dsa.sweep-line', 'dsa.meeting-rooms'],
            'steps': [
                step('what-is-needed', 'Ask for less', 'What do you have to know at a moment in time to say how many rooms are in use?', leap=leap(
                    'Only how many meetings have started and not yet ended. Not which ones, and not in which room.',
                    'Every running meeting takes one room, whichever it is. So the number of rooms needed is the largest number running at once.',
                    'You stand in the corridor and see people go in and come out. What do you count?',
                    'The learner says plus one for a start, minus one for an end, and keeps the highest.',
                    'the count bars at the bottom', 'rooms-sweep', 'intervals')),
                step('events', 'Make events', 'Each meeting gives two pairs: (start, +1) and (end, -1). Sort them all by time.'),
                step('ties', 'Mind equal times', 'At 12 one meeting ends and another starts. Which must be counted first?', leap=leap(
                    'The end. Then the room is given back before the next one takes it. Sorting the pairs does it by itself: -1 comes before +1.',
                    'Counting the start first would show both running at 12, one room too many. Pairs with equal times are ordered by their second part.',
                    'What does the count show at 12 if the start is counted first?',
                    'The learner gets one too many, and sees that the order of -1 and 1 settles it.',
                    'the two events at 12', 'rooms-sweep', 'intervals')),
                step('write-it', 'Write the sweep', 'Add each change to busy and keep the highest value.', code=iv_sweep),
            ],
        },
        {
            'id': 'iv-day-to-daily', 'title': 'Let them run past midnight', 'intent': 'generalize',
            'from': {'file': 'iv-sweep', 'function': 'min_rooms_sweep'}, 'to': {'file': 'iv-daily', 'function': 'servers_daily'},
            'description': 'The jobs now repeat every day, and one may run from 22 to 4. Its end comes before its start, and the sweep would count it wrongly. Cut in two at midnight, it is a case the sweep already handles.',
            'concepts': ['dsa.sweep-line', 'dsa.meeting-rooms'],
            'steps': [
                step('see-it-fail', 'See what goes wrong', 'Put the job 22–4 into the sweep as it is. Its -1 at 4 comes long before its +1 at 22, so from 0 to 4 it is not counted at all.'),
                step('cut-it', 'Bring it back to one day', 'How can the job be written with intervals that do not wrap?', leap=leap(
                    'As two: 22 to 24, and 0 to 4. At every moment exactly as many are running as before.',
                    'The jobs repeat, so the morning part of last night\'s job is running today as well. The two pieces never overlap, so the job is never counted twice.',
                    'Look at one day only, from 0 to 24. At which hours is this job running?',
                    'The learner names the two stretches, evening and early morning.',
                    'the bar 22–4 in two pieces', 'wrap-around', 'intervals')),
                step('write-it', 'Write the cut, keep the sweep', 'start < end is a job within the day: one piece. Otherwise two. Each piece gives its two events, and the rest is unchanged.', code=iv_daily),
            ],
        },
        {
            'id': 'mk-sort-to-merge', 'title': 'Use that the lists are sorted', 'intent': 'alternative',
            'from': {'file': 'mk-brute', 'function': 'merge_k_brute'}, 'to': {'file': 'mk-chain', 'function': 'merge_one_by_one'},
            'description': 'The brute force throws all values together and sorts. But each list is sorted, and two sorted lists merge in one pass by comparing their heads. Doing that list after list needs no sort and no new nodes. It is not faster yet for many lists: O(N · k).',
            'concepts': ['dsa.merge-two-lists', 'dsa.linked-list', 'dsa.two-pointers'],
            'steps': [
                step('two-lists', 'Start with two lists', 'Two sorted lists. Where can the smallest value be?', leap=leap(
                    'At the front of one of them. So compare the two heads, take the smaller, and ask again.',
                    'Everything behind a head is no smaller than it. After one is taken, the same is true of what is left.',
                    'You see only the front of each list. Is that enough to name the smallest?',
                    'The learner says the smaller of the two heads, and why nothing behind them can be smaller.',
                    'the two nodes compared', 'one-by-one', 'merge-k-lists')),
                step('relink', 'Link the nodes that are there', 'No copying: point tail.next at the node taken and move on in its list. A dummy node in front saves the special case of the first one. When a list runs out, link the rest of the other in one go. This is merge_two, a function beside this one.'),
                step('write-it', 'Take the lists in turn', 'Begin with no list at all, None, and merge each one in.', code=mk_chain),
            ],
        },
        {
            'id': 'mk-two-heads-to-k', 'title': 'Look at all the heads at once', 'intent': 'optimize',
            'from': {'file': 'mk-chain', 'function': 'merge_one_by_one'}, 'to': {'file': 'mk', 'function': 'merge_k_lists'},
            'description': 'One by one, a node of the first list goes through every later merge: O(N · k). Merge all k lists in a single pass instead: the next node is the smallest of the k heads, and a min-heap finds it in O(log k). O(N log k) in all.',
            'concepts': ['dsa.merge-k-sorted-lists', 'dsa.min-heap', 'dsa.linked-list'],
            'steps': [
                step('passed-again', 'Find the repeated work', 'How often is a node of the first list compared and linked again?', leap=leap(
                    'Once for every list that comes after it, up to k - 1 times. It was in the right order all along.',
                    'Each merge starts at the front of the merged list, which holds all the nodes so far.',
                    'Follow the first node down the rows. How many times is it linked?',
                    'The learner counts the rows, and says what that means for a thousand lists.',
                    'the nodes of list 0, one row down at each merge', 'one-by-one', 'merge-k-lists')),
                step('k-heads', 'Compare k heads in place of two', 'The argument for two lists holds for k: the smallest node left is one of the heads. After it is taken, how many of the candidates change?', leap=leap(
                    'One. The node behind it takes its place. So keep the heads in a min-heap: pop one, push one.',
                    'The other heads have not moved. Looking at all k again would cost k for each node; a heap repairs itself in log k.',
                    'After you take the smallest head, which candidates do you have to look at anew?',
                    'The learner says only the next node of that list, and asks for a structure that keeps the smallest on top.',
                    'the gold heads', 'insight', 'merge-k-lists')),
                step('ties', 'Give Python something to compare', 'Entries are tuples, compared from the left. On equal values Python would go on to compare the nodes, and fail. So put the number of the list between them: (value, i, node).'),
                step('write-it', 'Write the one pass', 'Push the head of each list that has one. Then pop, link the node behind the answer, and push the node after it, if there is one.', code=mk),
            ],
        },
        {
            'id': 'mk-chain-to-pairs', 'title': 'Merge in pairs', 'intent': 'optimize',
            'from': {'file': 'mk-chain', 'function': 'merge_one_by_one'}, 'to': {'file': 'mk-pairs', 'function': 'merge_pairs'},
            'description': 'merge_two is fine; the order it is used in is not. Merging lists of about the same length, two at a time, passes each node once a round, and there are only log₂ k rounds: O(N log k), with no heap.',
            'concepts': ['dsa.divide-and-conquer', 'dsa.merge-two-lists', 'dsa.merge-k-sorted-lists'],
            'steps': [
                step('another-order', 'Change the order of the merges', 'The merges have to happen anyway. In what order does each node go through as few as possible?', leap=leap(
                    'In pairs, as in a knockout tournament: every node is in one merge a round, and each round halves the lists.',
                    'One after another makes one long list that is walked k - 1 times. In pairs no list is walked more often than any other, and k lists are down to one after log₂ k rounds.',
                    'With 8 lists, how can you make sure that no node goes through more than 3 merges?',
                    'The learner pairs the lists, then the results, and counts log₂ k rounds.',
                    'two rows down in place of up to four', 'divide-conquer', 'merge-k-lists')),
                step('odd-one', 'Mind an odd one', 'With an odd number of lists the last has no partner. It goes into the next round as it is.'),
                step('write-it', 'Write the rounds', 'Build the lists of the next round in paired, until at most one is left. With no lists at all, return None.', code=mk_pairs),
            ],
        },
        {
            'id': 'mk-lists-to-runs', 'title': 'Merge what does not fit in memory', 'intent': 'generalize',
            'from': {'file': 'mk', 'function': 'merge_k_lists'}, 'to': {'file': 'mk-runs', 'function': 'merge_runs'},
            'description': 'The lists are now sorted runs on disk. The heap only ever needed the head of each, so nothing in the method asks for whole lists: read a little of each run, and give the answer out as it comes.',
            'concepts': ['dsa.external-merge', 'dsa.min-heap'],
            'steps': [
                step('what-must-be-there', 'See what has to be in memory', 'Which nodes does merge_k_lists look at, at any one time?', leap=leap(
                    'The k heads, and the one that follows the head just taken. The rest could be anywhere, on a disk for instance.',
                    'A node is first read when it becomes a head. Until then it is only reached through next.',
                    'If all lists were on disk, which values would you have to load before you can name the smallest?',
                    'The learner says the first of each, and then one more for each one given out.',
                    'the gold cells', 'external', 'merge-k-lists')),
                step('read-in-blocks', 'Read a block at a time', 'One read per value would be slow. read_blocks, a function beside this one, reads a block of each run and hands it out value by value; it reads again only when the block is used up. next(reader, None) takes the place of node.next.'),
                step('give-it-out', 'Give the answer out, too', 'The answer is as big as all the runs together, so it cannot be collected either. yield hands out each value as soon as it is known.'),
                step('write-it', 'Write it as a generator', 'There are no nodes to carry, so an entry is (value, run). Memory holds one block of each run and the heap: k · size values.', code=mk_runs),
            ],
        },
        {
            'id': 'ss-sums-to-pairs', 'title': 'Add up once, then subtract', 'intent': 'alternative',
            'from': {'file': 'ss-brute', 'function': 'subarray_sum_brute'}, 'to': {'file': 'ss-pairs', 'function': 'subarray_sum_pairs'},
            'description': 'The brute force adds the same numbers again for every start. Add them up once from the left, and any subarray is the difference of two of these prefix sums. It is still O(n²), but the question is now about pairs of values in a list.',
            'concepts': ['dsa.prefix-sum', 'dsa.subarray-sum-k'],
            'steps': [
                step('same-numbers', 'Find the repeated work', 'Which additions does start 1 do that start 0 has done already?', leap=leap(
                    'All of them. Start 0 added every number once; each later start adds most of them again.',
                    'The sums from start 1 are the sums from start 0, each smaller by nums[0].',
                    'Write the sums from start 0 and from start 1 under each other. How do they differ?',
                    'The learner sees that the two rows differ by nums[0] everywhere.',
                    'the sums of the first two starts', 'brute-force', 'subarray-sum-k')),
                step('difference', 'Get a sum by subtracting', 'You know the sum of the first 5 numbers and of the first 1. What is the sum of the ones between?', leap=leap(
                    'The difference. What lies before the start is in both sums and cancels.',
                    'So with the sums of the first 0, 1, 2, ... n numbers, every subarray is one subtraction: prefix[j] - prefix[i] is the sum of nums[i:j].',
                    'How do you get the distance between two towns from their distances to your home, all on one road?',
                    'The learner says subtract, and points at the numbers that cancel.',
                    'the two gold prefix sums and the numbers between', 'insight', 'subarray-sum-k')),
                step('the-zero', 'Put the 0 in front', 'A subarray that starts at index 0 has nothing before it. So the list needs the sum of no numbers, 0, as its first entry.'),
                step('write-it', 'Compare every pair', 'Build prefix, then test prefix[j] - prefix[i] for every i before j.', code=ss_pairs),
            ],
        },
        {
            'id': 'ss-pairs-to-map', 'title': 'Look it up, do not search', 'intent': 'optimize',
            'from': {'file': 'ss-pairs', 'function': 'subarray_sum_pairs'}, 'to': {'file': 'ss', 'function': 'subarray_sum'},
            'description': 'For a given j the inner loop looks for one known value, prefix[j] - k, among the earlier prefix sums, and counts how often it is there. A map from value to count answers that in one step: O(n) in all.',
            'concepts': ['dsa.subarray-sum-k', 'dsa.hash-map-lookup', 'dsa.prefix-sum'],
            'steps': [
                step('known-value', 'Say what the inner loop looks for', 'prefix[j] and k are known before the inner loop starts. Solve prefix[j] - prefix[i] == k for prefix[i].', leap=leap(
                    'prefix[i] has to be prefix[j] - k. The loop searches a list for a value it already knows.',
                    'Only one thing in the test changes inside the loop. Bring it to one side alone, and the other side is a fixed number.',
                    'You stand at prefix sum 4 and k is 3. Which earlier value do you need?',
                    'The learner says 1, and then prefix[j] - k.',
                    'the gold cell and the teal ones', 'pairs', 'subarray-sum-k')),
                step('how-often', 'Keep counts by value', 'The places i do not matter for the answer. What is enough to know about the earlier prefix sums?', leap=leap(
                    'How often each value came up. So keep a map from prefix sum to count, and add the count of prefix - k.',
                    'Every earlier place with that value starts another subarray. A set would say only that there is one; with negative numbers the same prefix sum can come up several times.',
                    'At the fourth number the value 0 is there twice. How much must count go up?',
                    'The learner says by 2, and that a set would lose one.',
                    'the entry for 0 in seen', 'optimal', 'subarray-sum-k')),
                step('one-pass', 'Fill it on the way', 'Only earlier places count, and those are the ones already passed. So the map can be filled in the same pass, and of the prefix list only the last value is needed.'),
                step('order', 'Look first, then write', 'With k = 0 the value looked for is prefix itself. Written down before the look-up, it would find itself and count an empty subarray.'),
                step('write-it', 'Write the one pass', 'The 0 in front of the list becomes the first entry of the map: {0: 1}.', code=ss_map),
            ],
        },
        {
            'id': 'ss-count-to-longest', 'title': 'From how often to where', 'intent': 'alternative',
            'from': {'file': 'ss', 'function': 'subarray_sum'}, 'to': {'file': 'ss-longest', 'function': 'longest_sum_k'},
            'description': 'The longest subarray with sum k, not how many there are. The pass and the look-up stay the same; what changes is what the map keeps for each prefix sum: the first place where it came up.',
            'concepts': ['dsa.longest-subarray-sum-k', 'dsa.hash-map-lookup'],
            'steps': [
                step('what-to-keep', 'Change what the map keeps', 'A length needs a start. Which start, when a prefix sum came up at several places?', leap=leap(
                    'The first. The end is fixed, so the earliest start gives the longest subarray, and every later one can be forgotten.',
                    'For a fixed end n the length is n minus the start. Two starts with the same prefix sum give the same sum, so only the length tells them apart.',
                    '0 came up after no numbers and again after three. From which would you start?',
                    'The learner picks the first and says why no later one can win, for this end or any other.',
                    'the entry for 0 in first', 'longest', 'subarray-sum-k')),
                step('write-once', 'Write an entry only once', 'setdefault leaves an entry that is there already. The sum of no numbers came up after 0 numbers, so the map starts as {0: 0}.'),
                step('write-it', 'Write it', 'Count the numbers read from 1, and keep the largest n - first[prefix - k].', code=ss_longest),
            ],
        },
        {
            'id': 'ss-sum-to-remainder', 'title': 'Any multiple of k', 'intent': 'generalize',
            'from': {'file': 'ss', 'function': 'subarray_sum'}, 'to': {'file': 'ss-divisible', 'function': 'subarrays_div_by_k'},
            'description': 'The sum no longer has to be k itself, but any multiple of it. There are many values to look for, yet all of them leave the same remainder: count remainders in place of sums.',
            'concepts': ['dsa.subarray-sum-divisible-k', 'dsa.equal-remainders', 'dsa.prefix-sum'],
            'steps': [
                step('many-values', 'See what has to be looked up', 'With prefix sum 9 and k = 5, which earlier values would do? 9, 4, -1, 14, ... What do they have in common?', leap=leap(
                    'They all leave remainder 4, the same as 9. So two prefix sums fit exactly when their remainders are equal.',
                    'Write both as a multiple of k and a remainder. In the difference the multiples stay multiples of k, so what is left is the difference of the remainders, and that is a multiple of k only when it is 0.',
                    'Divide 9, 4, 14 and -1 by 5. What is left each time?',
                    'The learner says 4 every time, and that the size of the number does not matter.',
                    'the teal cells with the same number', 'divisible', 'subarray-sum-k')),
                step('new-key', 'Use the remainder as the key', 'seen now counts remainders. Nothing is subtracted for the look-up: the value looked for is the remainder itself.'),
                step('keep-it-small', 'Keep only the remainder', 'The remainder after the next number depends only on the remainder so far, so the prefix sum need not be kept. The map has at most k entries.'),
                step('write-it', 'Write it', 'The sum of no numbers leaves remainder 0, so the map starts as {0: 1}, as before.', code=ss_divisible),
            ],
        },
        {
            'id': 'tr-scan-to-maxima', 'title': 'Scan once, write it down', 'intent': 'optimize',
            'from': {'file': 'tr-brute', 'function': 'trap_brute'}, 'to': {'file': 'tr-maxima', 'function': 'trap_maxima'},
            'description': 'Every bar scans the whole row for its two walls, and neighbours scan almost the same bars. The tallest so far can be carried along in place of a new scan: O(n) time, at the price of two lists.',
            'concepts': ['dsa.running-extreme', 'dsa.trapping-rain-water'],
            'steps': [
                step('same-scan', 'Find the repeated work', 'Which bars does the scan to the left look at for bar 3? And for bar 4?', leap=leap(
                    'The same ones, and one more. The tallest up to bar 4 is the tallest up to bar 3, or bar 4 itself.',
                    'So a maximum over the bars 0 to i follows from the one over 0 to i - 1 with a single comparison.',
                    'You know the tallest of the first four bars. What do you need to look at to know it for the first five?',
                    'The learner says only the fifth bar.',
                    'the tallest bar on the left, for two bars in a row', 'brute-force', 'trapping-rain-water')),
                step('both-sides', 'Do the same from the right', 'The tallest from bar i on follows from the one from bar i + 1 on. So this list is filled from the far end.'),
                step('write-it', 'Three passes', 'Left maxima, right maxima, then min(left[i], right[i]) - height[i] for every bar.', code=tr_maxima),
            ],
        },
        {
            'id': 'tr-maxima-to-pointers', 'title': 'Drop the lists', 'intent': 'optimize',
            'from': {'file': 'tr-maxima', 'function': 'trap_maxima'}, 'to': {'file': 'tr', 'function': 'trap'},
            'description': 'The left list is read in the order it is written, so one number could replace it. The right list is not. But only the lower wall matters, and which side is lower can be told from the two ends: work inwards from both, and no list is needed.',
            'concepts': ['dsa.two-pointers', 'dsa.running-extreme', 'dsa.trapping-rain-water'],
            'steps': [
                step('one-number', 'Look at how each list is read', 'The last pass goes from left to right. Which of the two lists could be replaced by one number kept up to date?', leap=leap(
                    'The left one: left[i] is needed just when it has been worked out. right[i] is written from the other end, so it is not at hand.',
                    'A list that is written and read in the same order holds only one value that matters at a time.',
                    'In which order is left written, and in which order is it read? And right?',
                    'The learner says left can go, and that right runs the other way.',
                    'the two lists while the water is added up', 'maxima', 'trapping-rain-water')),
                step('lower-wall', 'Ask which wall is needed', 'The tallest met from the left is 3, and from the right 4, with bars between that nobody has looked at. How high does water stand over the bar at left?', leap=leap(
                    'At 3. The wall on the right is at least 4, whatever lies between, and only the lower wall counts.',
                    'min(a, b) is a as soon as b is known to be at least a. The exact b is not needed.',
                    'Could a bar in between change the water over this one? Try a very tall one, then a very low one.',
                    'The learner says no for both, and states that the lower side can settle its bar.',
                    'the two walls and the dark bars between them', 'insight', 'trapping-rain-water')),
                step('move-lower', 'Move the lower side', 'Settle the bar on the side with the lower maximum and move that pointer in. Then ask again: a maximum may have grown, and the other side may be the lower one now.'),
                step('write-it', 'Write the one pass', 'Update both maxima with the bars at the pointers, then settle one of the two.', code=tr),
            ],
        },
        {
            'id': 'tr-columns-to-layers', 'title': 'From columns to layers', 'intent': 'alternative',
            'from': {'file': 'tr-maxima', 'function': 'trap_maxima'}, 'to': {'file': 'tr-stack', 'function': 'trap_stack'},
            'description': 'All versions so far add the water over one bar at a time. It can also be cut into flat layers, each between two walls. Then one pass from the left is enough, with the bars that still wait for a right wall on a stack.',
            'concepts': ['dsa.monotonic-stack', 'dsa.trapping-rain-water'],
            'steps': [
                step('layers', 'Cut it the other way', 'Look at the water between bar 0 and bar 4 as flat layers. What does a layer need?', leap=leap(
                    'A floor, a wall on its left and a wall on its right. Its height is the lower wall minus the floor, its width the distance between the walls.',
                    'The layer is complete at the moment its right wall comes. Until then the bars on its left have to wait.',
                    'Walking from left to right, when do you know for sure how much a dip holds?',
                    'The learner says when a higher bar comes.',
                    'the layer three bars wide', 'stack', 'trapping-rain-water')),
                step('who-waits', 'Keep only the bars that matter', 'When a bar comes, which earlier ones can still be a wall or a floor later?', leap=leap(
                    'Only those higher than it. A lower or equal one is now behind a wall: it is a floor that has just been closed.',
                    'So the waiting bars get lower and lower, and the ones to remove are always the last to have come: a stack.',
                    'Bars 0, 2 and 3 are waiting, with heights 3, 2 and 1. Bar 4 is 4 high. Which are finished?',
                    'The learner says all of them, the lowest first.',
                    'the waiting bars when bar 4 arrives', 'stack', 'trapping-rain-water')),
                step('no-left-wall', 'Mind the last pop', 'If the stack is empty after a pop, there is no wall on the left and nothing is held.'),
                step('write-it', 'Write it', 'Keep places and not heights on the stack: the width needs them.', code=tr_stack),
            ],
        },
        {
            'id': 'tr-row-to-grid', 'title': 'From two ends to a border', 'intent': 'generalize',
            'from': {'file': 'tr', 'function': 'trap'}, 'to': {'file': 'tr-grid', 'function': 'trap_grid'},
            'description': 'On a grid the cells not reached yet are closed in by a whole ring of walls, not by two. The rule stays: the lowest wall decides. A min-heap finds it.',
            'concepts': ['dsa.trapping-rain-water-ii', 'dsa.min-heap', 'dsa.flood-fill'],
            'steps': [
                step('ring', 'Find the two ends of a grid', 'In a row, water leaves at two ends. Where does it leave a grid?', leap=leap(
                    'Over the border, all the way round. So the border cells are the first wall.',
                    'The two pointers enclosed the bars not settled yet. Here a closed ring encloses the cells not reached yet, and it moves inwards.',
                    'Which cells can never hold water?',
                    'The learner says the border cells, and that they close in all the others.',
                    'the pink border cells', 'grid', 'trapping-rain-water')),
                step('lowest', 'Go in over the lowest wall', 'Which cell of the ring can be used to settle its neighbour for sure?', leap=leap(
                    'The lowest. Every way out from the cells inside crosses the ring, so it goes at least that high.',
                    'With two walls the lower one was found by one comparison. With many, a min-heap gives it.',
                    'If you start at a wall of 4, and the ring has a gap of height 1 elsewhere, how high does water stand behind the 4?',
                    'The learner sees that the water could leave through the gap, so the lowest wall has to come first.',
                    'the gold cell', 'grid', 'trapping-rain-water')),
                step('new-wall', 'Move the ring inwards', 'The neighbour joins the ring. Filled up to the level, it is a wall of that level; if it is higher, of its own height: max(level, height).'),
                step('write-it', 'Write it', 'A heap of (level, row, column), and a set of the cells that are or were in the ring.', code=tr_grid),
            ],
        },
        {
            'id': 'ni-search-to-sink', 'title': 'Sink each island once', 'intent': 'optimize',
            'from': {'file': 'islands-brute', 'function': 'num_islands_brute'}, 'to': {'file': 'islands', 'function': 'num_islands'},
            'description': 'The brute force searches an island of k cells k times, because each search forgets what it saw. Mark the cells in the grid itself instead: sink the whole island the first time it is touched. Each cell is then sunk at most once, and any land the scan still meets is a new island: O(R · C).',
            'concepts': ['dsa.number-of-islands', 'dsa.flood-fill', 'dsa.visited-set', 'dsa.dfs'],
            'steps': [
                step('find-the-repeats', 'Find the repeated work', 'How many times is each cell of a three-cell island visited?', leap=leap(
                    'Every cell of an island starts a search of the whole island, so k cells cost k² visits.',
                    'seen belongs to one call of island_of and is thrown away when it returns. The next cell of the same island starts with an empty set and finds the same cells again.',
                    'What does one search learn that the next one has to find again?',
                    'The learner says an island of k cells is searched k times, because seen is forgotten.',
                    'the visits written in each cell', 'brute-force', 'number-of-islands')),
                step('leave-a-mark', 'Leave a mark that stays', 'What could the first search leave behind, so that the scan passes over the rest of the island?', leap=leap(
                    'Turn every cell of the island to water as it is found. The scan then meets the island only once, at its first cell.',
                    'The scan reaches the first cell of each island before any other, and sinks the rest at that moment. So a 1 the scan meets belongs to no island counted so far, and counting those cells counts the islands: the min(...) test is no longer needed.',
                    'If the whole island were gone after the first visit, what would a 1 further on mean?',
                    'The learner says each 1 the scan meets is a new island, and why none is counted twice.',
                    'the gold cells, the first of each island', 'insight', 'number-of-islands')),
                step('sink-by-recursion', 'Let the calls be the stack', 'island_of kept its own stack and seen set. Now the grid is the seen set, and a recursive sink(r, c) needs no stack: it returns on water or off the grid, else sinks the cell and calls itself on the four neighbours.'),
                step('write-it', 'Write the scan and the sink', 'For each cell still land: add one to count, then sink its island. Each cell is sunk once and looked at from at most four sides: O(R · C).', code=islands),
            ],
        },
        {
            'id': 'ni-recursion-to-queue', 'title': 'Sink without recursion', 'intent': 'alternative',
            'from': {'file': 'islands', 'function': 'num_islands'}, 'to': {'file': 'islands-bfs', 'function': 'num_islands_bfs'},
            'description': 'On a large island the recursion goes one call deeper for nearly every cell, and Python stops at about 1,000. A queue of cells still to spread from does the same work without the calls: the same O(R · C), and nothing to overflow.',
            'concepts': ['dsa.number-of-islands', 'dsa.flood-fill', 'dsa.bfs', 'dsa.queue'],
            'steps': [
                step('how-deep', 'See how deep the calls go', 'How many calls can be waiting at once on a grid that is all land?', leap=leap(
                    'Up to one per cell: on an all-land 300 × 300 grid, as many as 90,000, far past Python\'s limit of about 1,000.',
                    'sink goes down first, then sideways, so one path can wind through the whole island before any call returns.',
                    'In a grid of all land, when does the first call to sink return?',
                    'The learner says the depth can reach the number of land cells, and what Python does then.',
                    'the calls row as an island is sunk', 'optimal', 'number-of-islands')),
                step('queue-the-cells', 'Keep the cells to spread from in a queue', 'The waiting calls only remember which cells still have neighbours to look at. Keep those cells in a deque: take one, look at its four neighbours, and add the ones that are land. The order changes from deepest first to nearest first; the island sunk is the same.'),
                step('mark-when-queued', 'Sink a cell when it is queued', 'When should a cell be turned to water: when it joins the queue, or when it is taken from it?', leap=leap(
                    'When it joins. Otherwise a cell with two queued neighbours is still land when the second one looks, and is queued twice.',
                    'Between joining and being taken a cell waits, and other cells look at it meanwhile. The mark must already be there.',
                    'In a 2 × 2 block of land, how often would the far corner be queued if cells were sunk only when taken?',
                    'The learner finds the far corner is queued twice, once from each side.',
                    'the far corner of a block of land', 'optimal', 'number-of-islands')),
                step('write-it', 'Write it with the queue', 'deque is imported from collections. Water is skipped with continue; each new island is counted, its first cell sunk and queued, and the loop spreads until the queue is empty.', code=islands_queue),
            ],
        },
        {
            'id': 'ni-fixed-to-growing', 'title': 'Count while land keeps appearing', 'intent': 'generalize',
            'from': {'file': 'islands', 'function': 'num_islands'}, 'to': {'file': 'islands-union', 'function': 'num_islands2'},
            'description': 'Now the cells turn to land one at a time and the count is wanted after each (LC 305). Scanning again every time is O(R · C) per cell. Keep the islands instead, as trees of cells with one root each: a new cell adds an island, and every neighbour under a different root joins two into one.',
            'concepts': ['dsa.union-find', 'dsa.number-of-islands'],
            'steps': [
                step('what-changes', 'See how little one cell changes', 'One cell turns to land. Which islands can that affect?', leap=leap(
                    'Only the ones beside it: at most four. Everything else in the grid stays as it was.',
                    'The count goes up by one for the new cell, and down by one for each different island it touches. Scanning the whole grid again finds out what was already known.',
                    'When one cell turns to land, by how much can the count go up, and by how much down?',
                    'The learner says up by one, then down by one for each different island beside it.',
                    'count as (1, 2) is added', 'union-find', 'number-of-islands')),
                step('one-root-each', 'Give each island one name', 'Two neighbours of the new cell may be in the same island or in two. How can you tell without searching?', leap=leap(
                    'Let each cell point to a parent, up to one root per island: the same root means the same island.',
                    'Joining two islands is then a single change: point one root at the other. No cell has to be relabelled, and find follows the parents to see the result.',
                    'If every island had one cell that speaks for it, how would you join two islands?',
                    'The learner says the roots are compared, and that joining points one root at the other.',
                    'the arrows from each cell to its parent', 'union-find', 'number-of-islands')),
                step('shorten-the-path', 'Keep the paths short', 'find points each cell it passes at its grandparent, so the next find from there is about half as long. Over many calls a find costs O(log(R · C)) on average.'),
                step('write-it', 'Write the union-find', 'parent holds only land, so a cell already in it is skipped. A new cell is its own root and adds one; each land neighbour with a different root is joined and takes one away; the count is recorded after each position.', code=islands_union),
            ],
        },
    ]
