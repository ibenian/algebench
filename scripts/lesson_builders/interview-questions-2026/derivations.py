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
import rate_limiter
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
    ]
