"""The code derivations of the LRU Cache scene (docs/code-derivations.md): from the brute-force LRU cache to the O(1)
one (optimize), and from the O(1) LRU cache to the LFU cache (generalize). Type along offers them on the class in hand
and walks the change step by step, each leap's insight folded until the learner asks.

Both ends are whole classes. A step with `code` is the whole class after that step; the last is the target class
exactly, so Code it ends on it (test_interview_questions_lesson.py checks). What the target file adds beside the class
(the Node class, the imports) is said in the steps.
"""
import re

import lfu_cache
import lru_cache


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
    ]
