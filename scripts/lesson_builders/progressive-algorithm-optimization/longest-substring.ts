/** Display-only Python and recorded runs for the Longest Substring Without Repeating Characters scene: one algorithm version per step. */
import { recorder, lineIn } from './algorithms.js';
import { LONGEST_SUBSTRING } from './longest-substring-plan.js';

const question = (k: number) => LONGEST_SUBSTRING.leaps[k]!.question;

/**
 * The string every step runs on. The repeat of c at index 4 makes the sliding window creep three steps (past a, b
 * and the first c) where the last-index map jumps once; the a at index 7 has a last index (0) behind the window's
 * left edge, so the max(left, …) guard matters. The answer, 6, is "dcefag" at the end.
 */
export const S = 'abcdcefag';

/** The characters of a string as the array cells the 3D view draws (itemType 'character'). The recorder's types
 *  allow number arrays only; a list of 1-character strings is stored and drawn the same way. */
export const chars = (s: string) => [...s] as unknown as number[];

/** The length of the longest substring with no repeated character, and where it starts: checked substring by substring, with no shortcut. */
export function longestOf(s: string): { best: number; at: number } {
    let best = 0, at = -1;
    for (let i = 0; i < s.length; i++) for (let j = i; j < s.length; j++) {
        const sub = s.slice(i, j + 1);
        if (new Set(sub).size === sub.length && sub.length > best) { best = sub.length; at = i; }
    }
    return { best, at };
}
const q = (s: string) => `"${s}"`;

// ── Prep: is one substring free of repeats? ──

export const ALL_DISTINCT_SOURCE = `def all_distinct(s, i, j):
    seen = set()  # the characters of s[i..j] read so far
    for k in range(i, j + 1):
        if s[k] in seen:
            return False  # s[k] appeared earlier in s[i..j]
        seen.add(s[k])
    return True`;

/** A few calls. Per frame: s, i and j (the substring; −1), k (the character read; −1), rep (the earlier copy of a repeat; −1), seen (the set), ok (1 true, 0 false, −1 not yet), texts. */
export function allDistinctTrace(s: string, calls: [number, number][]) {
    const L = lineIn(ALL_DISTINCT_SOURCE);
    const v = { s: chars(s), i: -1, j: -1, k: -1, rep: -1, seen: chars(''), ok: -1, callText: 'call: —', setText: 'seen = {}', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([i, j], c) => {
        const last = c === calls.length - 1, sub = s.slice(i, j + 1);
        Object.assign(v, { i, j, k: -1, rep: -1, seen: chars(''), ok: -1, callText: `call ${c + 1} of ${calls.length}: all_distinct(s, ${i}, ${j}): ${q(sub)}`, setText: 'seen = {}', outText: 'returns: —' });
        emit(L('def all_distinct('), c === 0 ? `One decision per call: does the substring s[${i}..${j}] = ${q(sub)} hold any character twice? Read it from the left, keeping the characters read so far in a set.`
            : `A new call: s[${i}..${j}] = ${q(sub)}, with an empty set.`);
        let ok = 1;
        for (let k = i; k <= j; k++) {
            v.k = k;
            const ch = s[k]!;
            if ((v.seen as unknown as string[]).includes(ch)) {
                v.rep = s.indexOf(ch, i); v.ok = 0; ok = 0; v.outText = 'returns False';
                emit(L('return False'), `${ch} at index ${k} is already in the set: it appeared at index ${v.rep}. A repeat, so the answer is False, and the rest of the substring need not be read.${last ? ' The whole decision: a set of the characters read so far, and a membership test per character.' : ''}`, last ? 'Done' : 'Running');
                break;
            }
            v.seen = chars([...(v.seen as unknown as string[]), ch].join('')); v.setText = `seen = {${(v.seen as unknown as string[]).join(', ')}}`;
            emit(L('seen.add(s[k])'), `${ch} (index ${k}) is not in the set: add it.`);
        }
        if (ok) {
            v.k = -1; v.ok = 1; v.outText = 'returns True';
            emit(L('return True'), `Every character of ${q(sub)} went into the set without a repeat: True.${last ? ' The whole decision: a set of the characters read so far, and a membership test per character. Every version below asks this question; they differ in how much they read again.' : ''}`, last ? 'Done' : 'Running');
        }
    });
    return trace;
}

// ── Base solution: every substring, checked from scratch. O(n³) ──

export const BRUTE_SOURCE = `def longest_brute(s):
    n = len(s)
    best = 0
    for i in range(n):
        for j in range(i, n):
            seen = set()  # check s[i..j] from scratch
            distinct = True
            for k in range(i, j + 1):
                if s[k] in seen:
                    distinct = False
                    break
                seen.add(s[k])
            if distinct:
                best = max(best, j - i + 1)
    return best`;

/** One check of s[i..j] with a fresh set: how many characters it reads, the set it ends with, and the earlier copy of the repeat (−1: none). */
function check(s: string, i: number, j: number) {
    const seen: string[] = [];
    for (let k = i; k <= j; k++) {
        if (seen.includes(s[k]!)) return { reads: k - i + 1, seen, k, rep: s.indexOf(s[k]!, i) };
        seen.push(s[k]!);
    }
    return { reads: j - i + 1, seen, k: j, rep: -1 };
}

/**
 * One frame per substring checked. Per frame: s, i and j (the substring; −1), k (the last character read; −1), rep
 * (the earlier copy of a repeat; −1), seen, looked (how many times each character was read), best, bi and bj (the
 * best substring so far; −1), checks (characters read in all), texts.
 */
export function bruteTrace(s: string) {
    const L = lineIn(BRUTE_SOURCE), n = s.length;
    const v = { s: chars(s), i: -1, j: -1, k: -1, rep: -1, seen: chars(''), looked: Array.from(s, () => 0), best: 0, bi: -1, bj: -1, checks: 0,
        ijText: 's[i..j]: —', checkText: 'check: —', bestText: 'best = 0', checksText: 'characters read = 0' };
    const { trace, emit } = recorder(v);
    emit(L('def longest_brute('), `The string is ${q(s)}, ${n} characters. What is the longest substring (a run of neighbouring characters) with no character twice? The plainest correct idea: try every substring s[i..j], check it from scratch, and keep the longest that passes.`);
    emit(L('best = 0'), 'No substring checked yet.');
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
        const r = check(s, i, j);
        for (let k = i; k <= r.k; k++) v.looked[k]!++;
        v.checks += r.reads;
        const sub = s.slice(i, j + 1), ok = r.rep < 0, better = ok && j - i + 1 > v.best;
        if (better) Object.assign(v, { best: j - i + 1, bi: i, bj: j });
        Object.assign(v, { i, j, k: r.k, rep: r.rep, seen: chars(r.seen.join('')), ijText: `s[${i}..${j}] = ${q(sub)}`,
            checkText: ok ? `check: ${r.reads} read, no repeat` : `check: ${r.reads} read, ${s[r.k]} repeats`, bestText: `best = ${v.best}${v.bi >= 0 ? ` (${q(s.slice(v.bi, v.bj + 1))})` : ''}`, checksText: `characters read = ${v.checks}` });
        emit(ok ? L('best = max(best, j - i + 1)') : L('distinct = False'),
            ok ? `${q(sub)}: ${r.reads} character${r.reads === 1 ? '' : 's'} read into a fresh set, no repeat. Length ${j - i + 1}${better ? `: the best so far.` : `, not longer than ${v.best}.`}`
                : `${q(sub)}: ${s[r.k]} at index ${r.k} repeats index ${r.rep}, found after ${r.reads} reads. Not distinct.${r.k < j ? ` (The check stops there.)` : ''}`);
    }
    Object.assign(v, { i: -1, j: -1, k: -1, rep: -1, seen: chars(''), ijText: 's[i..j]: —', checkText: 'check: —' });
    const pairs = n * (n + 1) / 2;
    emit(L('return best'), `The longest is ${q(s.slice(v.bi, v.bj + 1))}, length ${v.best}. Why it is right: every substring was checked, and the check itself is the prep step's. Cost: ${pairs} substrings and ${v.checks} characters read in all for ${n} characters (the row "read" counts how often each was read). Each check starts again from an empty set, and reads characters the checks before it had already read. That is O(n³) time, O(n) extra space for the set.`, 'Done');
    return trace;
}

// ── Leap 1: grow each start with one set; stop at the first repeat. O(n²) ──

export const GROW_SOURCE = `def longest_grow(s):
    n = len(s)
    best = 0
    for i in range(n):
        seen = set()  # the characters of s[i..j]
        for j in range(i, n):
            if s[j] in seen:
                break  # every longer substring from i holds this repeat too
            seen.add(s[j])
            best = max(best, j - i + 1)
    return best`;

/** Per frame: s, i, j, rep, seen, looked, best, bi, bj, reads, texts (keyText for the key points). */
export function growTrace(s: string) {
    const L = lineIn(GROW_SOURCE), n = s.length, top = L('def longest_grow('), base = bruteTrace(s).at(-1)!;
    const v = { s: chars(s), i: -1, j: -1, rep: -1, seen: chars(''), looked: Array.from(s, () => 0), best: 0, bi: -1, bj: -1, reads: 0,
        keyText: 'key point: —', ijText: 's[i..j]: —', setText: 'seen = {}', bestText: 'best = 0', readsText: 'characters read = 0' };
    const { trace, emit } = recorder(v);
    emit(top, `The checks read ${base.checks} characters for ${n}. Before any new code, look at two checks in a row: s[0..2] = ${q(s.slice(0, 3))} is read into a fresh set; then s[0..3] = ${q(s.slice(0, 4))} is read into another fresh set, from the start again.`);
    emit(top, `The question for this leap: ${question(0)}`);
    v.keyText = 'key point: one set per start';
    emit(top, 'Key point 1: no. s[i..j] is s[i..j − 1] and one more character. If the set of s[i..j − 1] is kept, checking s[i..j] is one membership test: is s[j] in it?');
    v.keyText = 'key point: a repeat ends the start';
    emit(top, 'Key point 2: and once s[i..j] holds a repeat, every longer substring from i holds the same repeat. There is nothing more to find from this start: stop.');
    v.keyText = 'key point: grow i rightwards, stop at the first repeat';
    emit(top, 'Key point 3: so for each start i, grow j rightwards with one set, keep the best length, and break at the first repeat. Each character costs one read per start.');
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, j: -1, rep: -1, seen: chars(''), ijText: `start i = ${i}`, setText: 'seen = {}' });
        emit(L('seen = set()'), `Start ${i}: an empty set, once for the whole start.`);
        for (let j = i; j < n; j++) {
            v.j = j; v.looked[j]!++; v.reads++; v.readsText = `characters read = ${v.reads}`;
            const ch = s[j]!;
            if ((v.seen as unknown as string[]).includes(ch)) {
                v.rep = s.indexOf(ch, i); v.ijText = `s[${i}..${j}] = ${q(s.slice(i, j + 1))}`;
                emit(L('break'), `${ch} at index ${j} is already in the set (index ${v.rep}). Every longer substring from ${i} holds this repeat too: stop growing, and move to start ${i + 1}.`);
                break;
            }
            v.seen = chars([...(v.seen as unknown as string[]), ch].join('')); v.setText = `seen = {${(v.seen as unknown as string[]).join(', ')}}`;
            const better = j - i + 1 > v.best;
            if (better) Object.assign(v, { best: j - i + 1, bi: i, bj: j });
            Object.assign(v, { ijText: `s[${i}..${j}] = ${q(s.slice(i, j + 1))}`, bestText: `best = ${v.best} (${q(s.slice(v.bi, v.bj + 1))})` });
            emit(L('best = max(best, j - i + 1)'), `${ch} is new: one read, not ${j - i + 1}. Length ${j - i + 1}${better ? ', the best so far.' : '.'}`);
        }
    }
    Object.assign(v, { i: -1, j: -1, rep: -1, seen: chars(''), ijText: 's[i..j]: —', setText: 'seen = {}', keyText: 'key point: O(n²) time' });
    emit(L('return best'), `${v.best} again, ${q(s.slice(v.bi, v.bj + 1))}. Why it is right: a substring past the first repeat from i can never be distinct, so nothing skipped could have won. Cost: ${v.reads} characters read, where the checks read ${base.checks}: O(n²) at worst (n reads per start), O(n) space for the set. But look at the "read" row: each start still re-reads characters the start before it had already read.`, 'Done');
    return trace;
}

// ── Leap 2: don't restart: slide the left edge past the earlier copy. O(n) ──

export const WINDOW_SOURCE = `def longest_window(s):
    seen = set()  # the characters of the window s[left..j]
    left = 0
    best = 0
    for j in range(len(s)):
        while s[j] in seen:  # the earlier copy is still in the window
            seen.remove(s[left])
            left += 1
        seen.add(s[j])
        best = max(best, j - left + 1)
    return best`;

/** Per frame: s, left (−1), j (−1), rep (the earlier copy being chased; −1), seen, ops (set additions and removals per character), best, bi, bj, moves (all set operations), texts. */
export function windowTrace(s: string) {
    const L = lineIn(WINDOW_SOURCE), n = s.length, top = L('def longest_window('), grown = growTrace(s).at(-1)!;
    const v = { s: chars(s), left: -1, j: -1, rep: -1, seen: chars(''), ops: Array.from(s, () => 0), best: 0, bi: -1, bj: -1, moves: 0,
        keyText: 'key point: —', winText: 'window: —', setText: 'seen = {}', bestText: 'best = 0', movesText: 'set operations = 0' };
    const { trace, emit } = recorder(v);
    const r = growTrace(s).find(f => (f.rep as number) >= 0);
    if (r) {
        const ri = r.i as number, rj = r.j as number, rr = r.rep as number;
        emit(top, `The last version read ${grown.reads} characters. Look at what happens after its first stop: start ${ri} stopped at index ${rj}, because ${s[rj]} repeats index ${rr}. Then start ${ri + 1} reads ${ri + 1 < rj ? `${q(s.slice(ri + 1, rj))} again, with a new set, and reaches` : 'from a new set and reaches'} the same index again.`);
    } else emit(top, `The last version read ${grown.reads} characters: no character repeats here, but every start still reads the rest of the string again.`);
    emit(top, `The question for this leap: ${question(1)}`);
    v.keyText = 'key point: s[i + 1..j − 1] is already known distinct';
    emit(top, `Key point 1: no. When start i stops at j, s[i..j − 1] is distinct, so every substring inside it is too. The next starts only need to get rid of the earlier copy of s[j].`);
    v.keyText = 'key point: shrink from the left';
    emit(top, 'Key point 2: so keep one window s[left..j] that is always distinct. When s[j] is already in it, move left forward, removing s[left] from the set, until the earlier copy has left the window.');
    v.keyText = 'key point: each character enters once and leaves once';
    emit(top, 'Key point 3: j only moves right and left only moves right. Each character is added to the set once and removed at most once: about 2n set operations in all.');
    v.left = 0; v.winText = 'window: empty, left = 0';
    emit(L('left = 0'), 'An empty window, starting at index 0.');
    for (let j = 0; j < n; j++) {
        const ch = s[j]!; v.j = j;
        while ((v.seen as unknown as string[]).includes(ch)) {
            v.rep = s.indexOf(ch, v.left);
            const out = s[v.left]!;
            v.seen = chars((v.seen as unknown as string[]).filter(x => x !== out).join('')); v.ops[v.left]!++; v.moves++; v.left++;
            Object.assign(v, { winText: `window s[${v.left}..${j - 1}] = ${q(s.slice(v.left, j))}, s[${j}] = ${ch} waiting`, setText: `seen = {${(v.seen as unknown as string[]).join(', ')}}`, movesText: `set operations = ${v.moves}` });
            emit(L('left += 1'), out === ch ? `Remove ${out} (index ${v.left - 1}): that was the earlier copy of ${ch}. The window is free of ${ch} again; left = ${v.left}.`
                : `${ch} is still in the window (index ${v.rep}). Remove ${out} (index ${v.left - 1}) and move left to ${v.left}. One step of creeping.`);
        }
        v.rep = -1;
        v.seen = chars([...(v.seen as unknown as string[]), ch].join('')); v.ops[j]!++; v.moves++;
        const better = j - v.left + 1 > v.best;
        if (better) Object.assign(v, { best: j - v.left + 1, bi: v.left, bj: j });
        Object.assign(v, { winText: `window s[${v.left}..${j}] = ${q(s.slice(v.left, j + 1))}`, setText: `seen = {${(v.seen as unknown as string[]).join(', ')}}`, movesText: `set operations = ${v.moves}`, bestText: `best = ${v.best} (${q(s.slice(v.bi, v.bj + 1))})` });
        emit(L('best = max(best, j - left + 1)'), `Add ${ch} (index ${j}). The window ${q(s.slice(v.left, j + 1))} is distinct, length ${j - v.left + 1}${better ? ': the best so far.' : '.'}`);
    }
    Object.assign(v, { left: -1, j: -1, keyText: 'key point: O(n) time' });
    emit(L('return best'), `${v.best} again, ${q(s.slice(v.bi, v.bj + 1))}. Why it is right: the window s[left..j] is always the longest distinct substring ending at j, since left only passes characters that would bring a repeat. Cost: ${v.moves} set operations for ${n} characters (no character more than 2, see the row "set ops"): O(n) time, O(k) space for k different characters. But when the earlier copy is far back, left still creeps to it one character at a time.`, 'Done');
    return trace;
}

// ── Leap 3: remember each character's last index; jump past it. O(n), one step per character ──

export const JUMP_SOURCE = `def longest_jump(s):
    last = {}  # last[c]: the index where c was last seen
    left = 0
    best = 0
    for j in range(len(s)):
        if s[j] in last:
            left = max(left, last[s[j]] + 1)  # past the earlier copy, never back
        last[s[j]] = j
        best = max(best, j - left + 1)
    return best`;

/** Per frame: s, left, j, rep (the earlier copy; −1), keys (the string's characters in order of first appearance), last (aligned with keys; −1 unseen), stale (1 when last[c] is behind left), best, bi, bj, steps, texts. */
export function jumpTrace(s: string) {
    const L = lineIn(JUMP_SOURCE), n = s.length, top = L('def longest_jump('), keys = [...new Set(s)];
    const creep = windowTrace(s).filter(f => f.line === lineIn(WINDOW_SOURCE)('left += 1')).length;
    const v = { s: chars(s), left: -1, j: -1, rep: -1, keys: chars(keys.join('')), last: keys.map(() => -1), stale: 0, best: 0, bi: -1, bj: -1, steps: 0,
        keyText: 'key point: —', winText: 'window: —', lastText: 'left = max(left, last[c] + 1): —', bestText: 'best = 0', stepsText: 'steps = 0' };
    const { trace, emit } = recorder(v);
    emit(top, `The last version moved left ${creep} times, one character at a time, removing each from the set. Look at where left stopped each time: always one past the earlier copy of s[j].`);
    emit(top, `The question for this leap: ${question(2)}`);
    v.keyText = 'key point: keep each character\'s last index';
    emit(top, 'Key point 1: yes, if we know WHERE the earlier copy is. Keep a map last[c]: the index where character c was last seen. Then left can move straight to last[c] + 1.');
    v.keyText = 'key point: left = max(left, last[c] + 1)';
    emit(top, 'Key point 2: but the map is never cleaned out, so last[c] may be an index the window has already left behind. Moving left back to it would bring back a repeat. So left = max(left, last[c] + 1): it only ever moves forward.');
    v.keyText = 'key point: one step per character';
    emit(top, 'Key point 3: no set, no creeping: each character costs one lookup and one update, whatever the window holds.');
    v.left = 0; v.winText = 'window: empty, left = 0';
    emit(L('left = 0'), 'An empty window and an empty map.');
    for (let j = 0; j < n; j++) {
        const ch = s[j]!, at = keys.indexOf(ch), prev = v.last[at]!;
        Object.assign(v, { j, rep: -1, stale: 0 }); v.steps++; v.stepsText = `steps = ${v.steps}`;
        if (prev >= 0) {
            const old = v.left; v.left = Math.max(old, prev + 1); v.rep = prev; v.stale = prev < old ? 1 : 0;
            v.lastText = `left = max(${old}, ${prev} + 1) = ${v.left}`;
            emit(L('left = max(left, last[s[j]] + 1)'), prev < old ? `${ch} was last seen at index ${prev}, but that is behind left (${old}): the window has already dropped it. last[${ch}] + 1 = ${prev + 1} would move left BACK and bring in a repeat; the max keeps left at ${old}.`
                : `${ch} was last seen at index ${prev}, inside the window. Jump left straight to ${prev + 1}${v.left - old > 1 ? `, past ${v.left - old} characters at once` : ''}.`);
        }
        v.last[at] = j; v.winText = `window s[${v.left}..${j}] = ${q(s.slice(v.left, j + 1))}`;
        emit(L('last[s[j]] = j'), `last[${ch}] = ${j}.`);
        const better = j - v.left + 1 > v.best;
        if (better) Object.assign(v, { best: j - v.left + 1, bi: v.left, bj: j });
        v.bestText = `best = ${v.best} (${q(s.slice(v.bi, v.bj + 1))})`;
        emit(L('best = max(best, j - left + 1)'), `The window ${q(s.slice(v.left, j + 1))}, length ${j - v.left + 1}${better ? ': the best so far.' : '.'}`);
    }
    Object.assign(v, { left: -1, j: -1, rep: -1, stale: 0, keyText: 'key point: O(n) time, one step per character' });
    emit(L('return best'), `${v.best} again, ${q(s.slice(v.bi, v.bj + 1))}, in ${v.steps} steps, one per character. Why it is right: left lands exactly where the sliding window's creeping stopped, one past the earlier copy, and the max ignores copies the window has already left. Cost: O(n) time, O(k) space for k different characters.`, 'Done');
    return trace;
}


// ── Compare and reflect ──

/** The base solution's character reads and the final version's steps. */
export const longestCost = (s: string) => ({ reads: bruteTrace(s).at(-1)!.checks as number, steps: jumpTrace(s).at(-1)!.steps as number });

/** Every string of 0..maxLen characters from the first `letters` letters: whether all four versions agree with the reference on each. */
export function longestAgreement(maxLen: number, letters: number) {
    let strings = 0, agree = 0;
    const walk = (s: string) => {
        strings++;
        const want = longestOf(s).best;
        const got = s.length ? [bruteTrace(s).at(-1)!.best, growTrace(s).at(-1)!.best, windowTrace(s).at(-1)!.best, jumpTrace(s).at(-1)!.best] : [0];
        if (got.every(x => x === want)) agree++;
        if (s.length < maxLen) for (let x = 0; x < letters; x++) walk(s + 'abcdefgh'[x]);
    };
    walk('');
    return { strings, agree };
}

/** Per frame: s, bi and bj (the longest substring), and label texts. One frame per point to compare or reflect on. */
export function longestReflectTrace(s: string, tested: { strings: number; agree: number }) {
    const { best, at } = longestOf(s), c = longestCost(s), g = growTrace(s).at(-1)!.reads as number, w = windowTrace(s).at(-1)!.moves as number;
    const v = { s: chars(s), bi: at, bj: at + best - 1, bruteText: `every substring: ${c.reads} characters read, O(n³)`, growText: `grow each start: ${g} reads, O(n²)`,
        windowText: `sliding window: ${w} set operations, O(n)`, jumpText: `last-index map: ${c.steps} steps, O(n)`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same string: checking every substring and the last-index map both find ${q(s.slice(at, at + best))}, length ${best}. The checks read ${c.reads} characters; the map took ${c.steps} steps.`);
    emit(1, `Not only on this string: all four versions were run on every string of up to 6 characters from a, b and c (${tested.strings} strings) when this lesson was built, and they agreed on ${tested.agree === tested.strings ? 'every one' : `${tested.agree} of them`}.`);
    const asks = ['Why could growing each start stop at the first repeat? What about "every longer substring from i" made that safe?',
        'The window never moves its left edge back. Why is the window s[left..j] always the longest distinct substring ending at j?',
        'Why is the sliding window O(n) even though it has a loop inside a loop?',
        'Why does the last-index version need max(left, last[c] + 1)? Make up a short string where leaving out the max gives a wrong answer.',
        'Which of these ideas could you use on another problem? Name one problem and the idea.'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
