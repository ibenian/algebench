"""The code derivations of the LRU Cache scene (docs/code-derivations.md): from the brute-force LRU cache to the O(1)
one (optimize), and from the O(1) LRU cache to the LFU cache (generalize). Type along offers them on the class in hand
and walks the change step by step, each leap's insight folded until the learner asks.

Both ends are whole classes. A step with `code` is the whole class after that step; the last is the target class
exactly, so Code it ends on it (test_interview_questions_lesson.py checks). What the target file adds beside the class
(the Node class, the imports) is said in the steps.
"""
import re

import course_schedule
import lfu_cache
import lru_cache
import min_window
import number_of_islands
import rate_limiter
import serialize_tree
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
