// The Longest Substring Without Repeating Characters scene of Progressive Algorithm Optimization: from checking every
// substring to a window whose left edge jumps by a map of last indices, in three leaps.
import { S, longestOf, ALL_DISTINCT_SOURCE, allDistinctTrace, BRUTE_SOURCE, bruteTrace, GROW_SOURCE, growTrace, WINDOW_SOURCE, windowTrace,
    JUMP_SOURCE, jumpTrace, longestReflectTrace, longestAgreement, longestCost } from './longest-substring.js';
import { longestIllustrations } from './longest-substring-illustrations.js';
import { LONGEST_SUBSTRING } from './longest-substring-plan.js';
import { LONGEST_SUBSTRING_RECIPES } from './longest-substring-recipes.js';
import { GOLD, TEAL, PINK, VIOLET, array, doc, docExpr, label, leapDoc, leapPrompt, marker, scene, section } from './kit.js';
import type { Json, Col, Part } from './kit.js';

export { LONGEST_SUBSTRING };

// ── Longest Substring Without Repeating Characters ──
export const longestSubstring = (() => {
    const plan = LONGEST_SUBSTRING, n = S.length, { best, at } = longestOf(S), c0 = longestCost(S), tested = longestAgreement(6, 3);
    const S_DOC = doc('s', '`s`: the string. `s[i..j]` is the substring from index i to index j, both included.');
    const BEST_DOC = doc('best', 'The length of the longest distinct substring found so far.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    const X0 = -4.5, ROW1 = [X0, 0.4, 0], ROW2 = [X0, -1.1, 0], ROW3 = [X0, -2.6, 0], LO = [-4, -4.3, 0], RO = [3.5, -4.3, 0];
    const GREY = '#7f93aa';
    /** The string, one character per cell: cells in [lo, hi] lit, the earlier copy of a repeat (rep) pink. */
    const str = (c: Col, lo: string, hi: string, markers: Json[], extra: Json = {}) => array('s', 's', ROW1, c('s'), {
        itemType: 'character', highlightExpr: `${lo} >= 0 and idx >= ${lo} and idx <= ${hi}`, colorExpr: `idx == ${c('rep')} ? '${PINK}' : ''`, markers, ...extra });
    /** The set, drawn as its characters in the order they went in. */
    const seenRow = (c: Col) => array('seen', 'seen', ROW2, c('seen'), { itemType: 'character', color: VIOLET, showIndices: false });
    const ILL = longestIllustrations(S);

    const prep: Part = {
        id: 'prep-all-distinct', title: 'Prep: is one substring free of repeats?', description: 'Read the substring from the left into a set. A character already in the set is a repeat; if none is met, the substring is distinct.',
        source: ALL_DISTINCT_SOURCE, file: 'prep/all_distinct.py', structure: ILL.prep, trace: allDistinctTrace(S, [[0, 3], [1, 4], [3, 8]]),
        prompt: 'A prep step: one decision per call, on one substring. Make sure the learner sees that a set of the characters read so far turns "is there a repeat?" into one membership test per character, and that the check can stop at the first repeat. Ask them to predict each call\'s answer first, and, for the False call, which character gives it away.',
        sections: [section(ALL_DISTINCT_SOURCE, 'ad-read', 'Read into a set', 'def all_distinct(', 'seen.add(s[k])', 'Each character is tested against the ones before it, then added.'),
            section(ALL_DISTINCT_SOURCE, 'ad-out', 'No repeat met', 'return True', null, 'Every character went in without being found there first.')],
        annotations: [doc('all_distinct', '`all_distinct(s, i, j)`: whether `s[i..j]` holds no character twice. One decision; the versions below make it for many substrings.'), S_DOC,
            doc('i', 'The first index of the substring.'), doc('j', 'The last index of the substring (included).'), doc('k', 'The character being read.'), doc('seen', 'The characters of `s[i..k − 1]`: those read so far.'),
            docExpr(ALL_DISTINCT_SOURCE, 'if s[k] in seen:', 's[k] in seen', 'Has this character been read before, in this substring? A set answers in O(1).')],
        elements: c => [
            str(c, c('i'), c('j'), [marker('i', c('i'), TEAL, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`), marker('k', c('k'), GOLD, `${c('k')} >= 0`)]),
            seenRow(c),
            label('call', c('callText'), LO), label('set', c('setText'), LO), label('out', c('outText'), RO, { highlightExpr: `${c('ok')} >= 0` }),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: check every substring', description: 'Try every substring s[i..j], check it for a repeat from scratch with a fresh set, and keep the longest that passes.',
        source: BRUTE_SOURCE, file: 'v1_brute.py', structure: ILL.base, trace: bruteTrace(S),
        prompt: 'The base solution: every substring, each checked from an empty set. It is correct and O(n³). Make sure the learner understands why it is right (every candidate is checked), and, from the "read" row, how often each character is read. Ask them to predict how many substrings a string of 9 characters has. Do not name keeping the set, stopping at a repeat, windows or maps here: the next steps ask the learner to find those.',
        sections: [
            section(BRUTE_SOURCE, 'bf-each', 'Every substring', 'def longest_brute(', 'for j in range(i, n)', 'Each start i, and each end j at or after it.'),
            section(BRUTE_SOURCE, 'bf-check', 'Check it from scratch', 'seen = set()', 'seen.add(s[k])', 'The prep step\'s check, written out: a fresh set every time.'),
            section(BRUTE_SOURCE, 'bf-keep', 'Keep the longest', 'if distinct:', 'return best', 'A distinct substring longer than any before is the new best.')],
        annotations: [doc('longest_brute', '`longest_brute(s)`: the length of the longest substring with no repeated character, by checking every substring. O(n³) time, O(n) space.'), S_DOC, BEST_DOC,
            doc('i', 'The start of the substring.'), doc('j', 'The end of the substring (included).'), doc('k', 'The character the check is reading.'),
            doc('seen', 'The characters of `s[i..k − 1]`, in a set made new for every substring.'), doc('distinct', 'Whether the check found no repeat.'),
            docExpr(BRUTE_SOURCE, 'seen = set()  # check s[i..j] from scratch', 'seen = set()', 'A fresh set for every (i, j): the check of `s[i..j]` reads `s[i..j − 1]` again, though the last check just did.')],
        elements: c => [
            str(c, c('i'), c('j'), [marker('i', c('i'), TEAL, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`), marker('k', c('k'), GOLD, `${c('k')} >= 0`)]),
            seenRow(c),
            // How many times each character was read: pink once it is more than one.
            array('read', 'read', ROW3, c('looked'), { color: VIOLET, highlightExpr: `arrayAt(${c('looked')}, idx) > 0`, colorExpr: `arrayAt(${c('looked')}, idx) > 1 ? '${PINK}' : ''` }),
            label('ij', c('ijText'), LO), label('check', c('checkText'), LO), label('best', c('bestText'), RO), label('checks', c('checksText'), RO),
        ],
    };

    const grow: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'Keep the set of s[i..j − 1]: checking s[i..j] is one test. At the first repeat, stop: every longer substring from i holds it. O(n²).',
        source: GROW_SOURCE, file: 'v2_grow.py', structure: ILL.grow, trace: growTrace(S), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(GROW_SOURCE, 'gr-start', 'One set per start', 'def longest_grow(', 'seen = set()', 'The set lives as long as the start, not as long as one check.'),
            section(GROW_SOURCE, 'gr-stop', 'Stop at the first repeat', 'for j in range(i, n)', 'break', 'Past here every substring from i holds the same repeat.'),
            section(GROW_SOURCE, 'gr-grow', 'Grow and keep the longest', 'seen.add(s[j])', 'return best', 'One add and one comparison per character.')],
        annotations: [doc('longest_grow', '`longest_grow(s)`: each start grows one set to the right until its first repeat. O(n²) time, O(n) space.'), S_DOC, BEST_DOC,
            doc('i', 'The start being grown.'), doc('j', 'The end: the character being added.'), doc('seen', 'The characters of `s[i..j − 1]`, kept for the whole start.'),
            docExpr(GROW_SOURCE, 'if s[j] in seen:', 's[j] in seen', 'The whole check of `s[i..j]`: `s[i..j − 1]` is already known distinct, so only `s[j]` can bring a repeat.'),
            docExpr(GROW_SOURCE, 'break  # every longer substring from i holds this repeat too', 'break', 'A repeat never goes away by adding characters, so nothing longer from `i` can win.')],
        elements: c => [
            keyLabel(c),
            str(c, c('i'), `(${c('j')} >= 0 ? ${c('j')} : ${c('i')})`, [marker('i', c('i'), TEAL, `${c('i')} >= 0`), marker('j', c('j'), GOLD, `${c('j')} >= 0`)]),
            seenRow(c),
            array('read', 'read', ROW3, c('looked'), { color: VIOLET, highlightExpr: `arrayAt(${c('looked')}, idx) > 0`, colorExpr: `arrayAt(${c('looked')}, idx) > 1 ? '${PINK}' : ''` }),
            label('ij', c('ijText'), LO), label('set', c('setText'), LO), label('best', c('bestText'), RO), label('reads', c('readsText'), RO),
        ],
    };

    const window: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'One window s[left..j], always distinct. When s[j] is already in it, move left forward until the earlier copy is gone. Neither edge moves back: O(n).',
        source: WINDOW_SOURCE, file: 'v3_window.py', structure: ILL.window, trace: windowTrace(S), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(WINDOW_SOURCE, 'sw-start', 'An empty window', 'def longest_window(', 'best = 0', 'The window s[left..j] and the set of its characters.'),
            section(WINDOW_SOURCE, 'sw-shrink', 'Shrink from the left until s[j] fits', 'for j in range(len(s))', 'left += 1', 'Each pass removes one character; the loop ends when the earlier copy has gone.'),
            section(WINDOW_SOURCE, 'sw-grow', 'Take s[j] in', 'seen.add(s[j])', 'return best', 'The window is distinct again; it is the longest distinct substring ending at j.')],
        annotations: [doc('longest_window', '`longest_window(s)`: a sliding window that is always distinct. O(n) time, O(k) space for k different characters.'), S_DOC, BEST_DOC,
            doc('left', 'The window\'s left edge. It only moves forward.'), doc('j', 'The window\'s right edge: the character being taken in.'), doc('seen', 'The characters of the window `s[left..j − 1]`.'),
            docExpr(WINDOW_SOURCE, 'while s[j] in seen:', 'while s[j] in seen', 'A loop inside a loop, but `left` never moves back: over the whole run it moves at most n times.'),
            docExpr(WINDOW_SOURCE, 'best = max(best, j - left + 1)', 'j - left + 1', 'The window\'s length: the longest distinct substring ending at `j`.')],
        elements: c => [
            keyLabel(c),
            str(c, c('left'), `(${c('j')} >= 0 ? ${c('j')} : ${c('left')} - 1)`, [marker('left', c('left'), TEAL, `${c('left')} >= 0`), marker('j', c('j'), GOLD, `${c('j')} >= 0`)]),
            seenRow(c),
            // Set operations per character: 1 when it went in, 2 once it also came out. Never more.
            array('ops', 'set ops', ROW3, c('ops'), { color: VIOLET, highlightExpr: `arrayAt(${c('ops')}, idx) > 0`, colorExpr: `arrayAt(${c('ops')}, idx) > 1 ? '${GREY}' : ''` }),
            label('win', c('winText'), LO), label('set', c('setText'), LO), label('best', c('bestText'), RO), label('moves', c('movesText'), RO),
        ],
    };

    const jump: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'Keep last[c], where each character was last seen. On a repeat, left = max(left, last[c] + 1): one move, and never back. One step per character.',
        source: JUMP_SOURCE, file: 'v4_jump.py', structure: ILL.jump, trace: jumpTrace(S), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(JUMP_SOURCE, 'lj-start', 'An empty map', 'def longest_jump(', 'best = 0', 'last[c]: the index where c was last seen.'),
            section(JUMP_SOURCE, 'lj-jump', 'Jump past the earlier copy', 'for j in range(len(s))', 'left = max(left, last[s[j]] + 1)', 'One move, where the window crept; the max keeps it from going back.'),
            section(JUMP_SOURCE, 'lj-keep', 'Remember and keep the longest', 'last[s[j]] = j', 'return best', 'Update the map, then measure the window.')],
        annotations: [doc('longest_jump', '`longest_jump(s)`: the final version. O(n) time, one step per character; O(k) space for k different characters.'), S_DOC, BEST_DOC,
            doc('last', '`last[c]`: the index where `c` was last seen. Never cleaned out, so it may point behind the window.'),
            doc('left', 'The window\'s left edge. It only moves forward.'), doc('j', 'The window\'s right edge.'),
            docExpr(JUMP_SOURCE, 'left = max(left, last[s[j]] + 1)', 'max(left, last[s[j]] + 1)', 'If the earlier copy is in the window, jump just past it. If it is behind `left`, the window has already dropped it: the max keeps `left` where it is, instead of moving it back over a repeat.')],
        elements: c => [
            keyLabel(c),
            str(c, c('left'), `(${c('j')} >= 0 ? ${c('j')} : ${c('left')} - 1)`, [marker('left', c('left'), TEAL, `${c('left')} >= 0`), marker('j', c('j'), GOLD, `${c('j')} >= 0`),
                marker('last copy', c('rep'), PINK, `${c('rep')} >= 0`)]),
            // The map as two rows: each character, and its last index (−1: not seen). Grey: a last index behind left.
            array('keys', 'c', ROW2, c('keys'), { itemType: 'character', color: VIOLET, showIndices: false, highlightExpr: `arrayAt(${c('last')}, idx) >= 0` }),
            array('last', 'last[c]', ROW3, c('last'), { color: VIOLET, showIndices: false, highlightExpr: `arrayAt(${c('last')}, idx) >= 0`,
                colorExpr: `arrayAt(${c('last')}, idx) >= 0 and arrayAt(${c('last')}, idx) < ${c('left')} ? '${GREY}' : ''` }),
            label('win', c('winText'), LO), label('jump', c('lastText'), LO, { highlightExpr: `${c('rep')} >= 0` }), label('best', c('bestText'), RO), label('steps', c('stepsText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and the final version on the same string, and five questions to answer in your own words.',
        source: JUMP_SOURCE, file: 'final.py', structure: ILL.final, trace: longestReflectTrace(S, tested),
        prompt: 'The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) a repeat never goes away by adding characters, so once s[i..j] holds one, every longer substring from i holds it too and none can be the answer; (2) any distinct substring ending at j must start after the earlier copy of every character in it, and left is moved exactly past the latest such copy, so s[left..j] is the longest; (3) left only moves forward, so over the whole run the inner loop runs at most n times in all: each character goes into the set once and out at most once (amortised O(1) per character); (4) the map is never cleaned out, so last[c] can point behind the window; without the max, left would move back over a repeat: in "abba", at the second a, last[a] + 1 = 1 but left is already 2; (5) any of: a sliding window whose left edge moves only forward for "longest/shortest substring with property P" problems (Minimum Window Substring, Longest Repeating Character Replacement), a map of last positions to jump instead of creep, stopping early when a property can only get worse. Ask for a concrete other problem.',
        sections: [section(JUMP_SOURCE, 'lj-all', 'The final version', 'def longest_jump(', 'return best', 'A window whose left edge jumps past the last copy of each repeat, never back.')],
        annotations: [doc('longest_jump', '`longest_jump(s)`: the final version, reached in three leaps from checking every substring.'), S_DOC],
        elements: c => [
            array('s', 's', ROW1, c('s'), { itemType: 'character', highlightExpr: `idx >= ${c('bi')} and idx <= ${c('bj')}`, colorExpr: `idx >= ${c('bi')} and idx <= ${c('bj')} ? '${TEAL}' : ''` }),
            label('brute', c('bruteText'), LO), label('grow', c('growText'), LO), label('window', c('windowText'), LO), label('jump', c('jumpText'), LO), label('ask', c('askText'), RO),
        ],
    };

    return scene(plan, {
        title: `Longest Substring Without Repeating Characters (${plan.leaps.length} conceptual leaps)`, description: 'Given a string s, how long is the longest substring (a run of neighbouring characters) in which no character appears twice?',
        markdown: `# Longest Substring Without Repeating Characters

${leapDoc(plan)}

**Problem:** given a string \`s\`, find the length of the longest **substring** (a run of neighbouring characters, not a subsequence) in which no character appears twice.

**Example:** s = "${S}" → ${best}, the substring "${S.slice(at, at + best)}" (indices ${at} to ${at + best - 1}).

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | one decision: is one substring free of repeats? | | |
| Base solution | check every substring from scratch | O(n³) | O(n) |
| Leap 1 | grow each start with one set, stop at the first repeat | O(n²) | O(n) |
| Leap 2 | sliding window: shrink from the left past the earlier copy | O(n) | O(k) |
| Leap 3 | last-index map: jump the left edge, never back | O(n) | O(k) |
| Compare and reflect | base against final | | |

(k is the number of different characters.) Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

## The check

A substring is **distinct** when no character appears in it twice. To check one, read it from the left into a set: a character already in the set is a repeat. Every version asks this question of some substrings; they differ in how much they read again.

The example string is chosen so each leap shows: the repeat of \`c\` at index 4 makes the sliding window creep three characters where the map jumps once, and the \`a\` at index 7 was last seen at index 0, behind the window, where \`max(left, last[c] + 1)\` keeps the left edge from moving back.

**What the base solution costs.** ${n * (n + 1) / 2} substrings, ${c0.reads} characters read for ${n} characters. The last-index version takes ${c0.steps} steps, one per character.`,
        prompt: `A Progressive Algorithm Optimization scene on Longest Substring Without Repeating Characters: ${plan.leaps.length} conceptual leaps from checking every substring (O(n³) time), through growing each start until its first repeat (O(n²)), and a sliding window that shrinks from the left (O(n)), to a window whose left edge jumps by a map of last indices (O(n), one step per character). The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on this string from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, grow, window, jump, reflect], recipes: LONGEST_SUBSTRING_RECIPES,
    });
})();
