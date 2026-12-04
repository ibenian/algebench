// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Longest Substring Without Repeating
// Characters scene: one per code file, each a still of the idea that version rests on, drawn on the scene's string.
import { longestOf } from './longest-substring.js';

type Json = Record<string, unknown>;

/** The first repeat met when reading s from index i: its index and its earlier copy's (−1: none). */
function firstRepeat(s: string, i: number): { at: number; copy: number } {
    for (let j = i; j < s.length; j++) { const k = s.indexOf(s[j]!, i); if (k < j) return { at: j, copy: k }; }
    return { at: -1, copy: -1 };
}

export function longestIllustrations(s: string) {
    const n = s.length, { best, at } = longestOf(s);
    const str = (o: Json = {}): Json => ({ kind: 'string', id: 's', label: 's', labelAt: 'left', text: s, ...o });
    // The first repeat from index 0 (the scene's string: c at 4, copy at 2), and a start just before it.
    const r0 = firstRepeat(s, 0), rep = r0.at >= 0 ? r0 : { at: n - 1, copy: n - 1 };
    const pi = Math.max(0, rep.copy - 1), pj = rep.at;
    const seenBefore = [...new Set(s.slice(pi, pj))];

    const prep: Json = {
        title: `all_distinct: s[${pi}..${pj}] = "${s.slice(pi, pj + 1)}" meets ${s[pj]} twice`,
        layout: 'row', gap: 'lg', align: 'center', given: ['s'],
        items: [
            str(),
            { kind: 'set', id: 'seen', label: 'seen', items: seenBefore.map(c => ({ id: c, value: c })), note: `read before index ${pj}` },
        ],
        ranges: [{ id: 'sub', from: `s.${pi}`, to: `s.${pj}`, label: `s[${pi}..${pj}]`, side: 'top', style: 'box', tone: 'accent' }],
        pointers: [{ id: 'k', to: `s.${pj}`, label: 'k', side: 'bottom', tone: 'bad' }, { id: 'copy', to: `s.${rep.copy}`, label: 'earlier copy', side: 'bottom', tone: 'info' }],
        links: [{ id: 'found', from: `s.${pj}`, to: `seen.${s[pj]}`, label: 'already in', tone: 'bad', line: 'dashed' }],
        caption: 'Read the substring left to right into a set. A character already in the set is a repeat: False. None met: True.',
    };

    // The matrix of substrings: row i, column j; a length where s[i..j] is distinct, × where it is not.
    const grid = (grown: boolean) => Array.from({ length: n }, (_, i) => {
        const stop = firstRepeat(s, i).at;
        return Array.from({ length: n }, (__, j) => {
            if (j < i) return '';
            const ok = stop < 0 || j < stop;
            if (grown && stop >= 0 && j > stop) return { value: '·', tone: 'muted' };
            if (!ok) return { value: '×', tone: grown && j === stop ? 'bad' : 'warn' };
            return { value: j - i + 1, ...(i === at && j === at + best - 1 ? { tone: 'good' } : {}) };
        });
    });
    const checked = n * (n + 1) / 2;
    const base: Json = {
        title: 'longest_brute: every substring s[i..j], each checked from scratch',
        layout: 'column', gap: 'md', given: ['s'],
        items: [
            str(),
            { kind: 'matrix', id: 'subs', label: 'length', labelAt: 'left', rows: grid(false), rowLabels: Array.from(s, (_, i) => `i = ${i}`), colLabels: Array.from(s, (_, j) => `j=${j}`),
                note: `${checked} cells, each a fresh check of up to n characters; × holds a repeat` },
        ],
        ranges: [{ id: 'best', from: `s.${at}`, to: `s.${at + best - 1}`, label: `best: ${best}`, side: 'top', style: 'bracket', tone: 'good' },
            { id: 'row-0', from: 'subs.0.0', to: `subs.0.${n - 1}`, label: 'start 0', side: 'right', style: 'box', tone: 'accent' }],
        caption: `Row i holds every substring starting at i. Every cell is its own check from an empty set, × or not.`,
    };

    const grow: Json = {
        title: 'longest_grow: each start grows one set, and stops at its first repeat',
        layout: 'column', gap: 'md', given: ['s'],
        items: [
            str(),
            { kind: 'matrix', id: 'subs', label: 'length', labelAt: 'left', rows: grid(true), rowLabels: Array.from(s, (_, i) => `i = ${i}`), colLabels: Array.from(s, (_, j) => `j=${j}`),
                note: '× : the first repeat, where the start stops; · : never read' },
        ],
        ranges: [{ id: 'row-0', from: 'subs.0.0', to: `subs.0.${Math.max(0, firstRepeat(s, 0).at)}`, label: 'one set', side: 'right', style: 'box', tone: 'accent' }],
        caption: 'Along a row, each cell is the one before it plus one membership test. After the first repeat every cell would hold it too, so the row ends there.',
    };

    // The window at the first repeat: s[0..at − 1] before it, the characters left removes, the window after.
    const wl = rep.copy + 1;
    const window: Json = {
        title: `longest_window: at ${s[rep.at]} (index ${rep.at}) the left edge slides past the earlier copy`,
        layout: 'row', gap: 'lg', align: 'center', given: ['s'],
        items: [
            str(),
            { kind: 'set', id: 'seen', label: 'seen', items: [...new Set(s.slice(wl, rep.at + 1))].map(c => ({ id: c, value: c })), note: 'after the slide' },
        ],
        ranges: [{ id: 'removed', from: 's.0', to: `s.${rep.copy}`, label: `removed one by one: ${rep.copy + 1}`, side: 'bottom', style: 'shade', tone: 'muted' },
            { id: 'window', from: `s.${wl}`, to: `s.${rep.at}`, label: 'window', side: 'top', style: 'box', tone: 'accent' }],
        pointers: [{ id: 'left', to: `s.${wl}`, label: 'left', side: 'bottom', tone: 'accent' }, { id: 'j', to: `s.${rep.at}`, label: 'j', side: 'bottom', tone: 'info' }],
        caption: 'Neither edge ever moves back: each character goes into the set once and comes out at most once. O(n).',
    };

    // The map at the first stale lookup: a character whose last index is behind left.
    const stale = (() => {
        const last: Record<string, number> = {};
        let left = 0;
        for (let j = 0; j < n; j++) {
            const c = s[j]!;
            if (c in last && last[c]! < left) return { j, left, last: { ...last } };
            if (c in last) left = Math.max(left, last[c]! + 1);
            last[c] = j;
        }
        return { j: n - 1, left, last };
    })();
    const sc = s[stale.j]!, sl = stale.last[sc] ?? -1;
    const jump: Json = {
        title: 'longest_jump: last[c] moves the left edge in one step, and max(left, …) keeps it from going back',
        layout: 'column', gap: 'md', given: ['s'],
        items: [
            str(),
            { kind: 'map', id: 'last', label: 'last', dir: 'row', header: ['c', 'index'], entries: Object.entries(stale.last).map(([key, value]) => ({ key, value })) },
            { kind: 'group', id: 'moves', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'jumped', label: `at j = ${rep.at}`, tex: String.raw`\max(0, ${rep.copy} + 1) = ${rep.copy + 1}`, tone: 'accent' },
                { kind: 'value', id: 'kept', label: `at j = ${stale.j}`, tex: String.raw`\max(${stale.left}, ${sl} + 1) = ${Math.max(stale.left, sl + 1)}`, tone: 'good' },
            ] },
        ],
        ranges: [{ id: 'window', from: `s.${stale.left}`, to: `s.${stale.j}`, label: 'window', side: 'top', style: 'box', tone: 'accent' }],
        pointers: [{ id: 'left', to: `s.${stale.left}`, label: 'left', side: 'bottom', tone: 'accent' }, { id: 'j', to: `s.${stale.j}`, label: 'j', side: 'bottom', tone: 'info' }],
        links: [{ id: 'stale', from: `last.${sc}.value`, to: `s.${sl}`, label: 'stale: behind left', tone: 'muted', line: 'dashed' }],
        caption: `last[${sc}] = ${sl} is behind left = ${stale.left}: last[${sc}] + 1 would pull left back over a repeat. The max keeps it at ${stale.left}.`,
    };

    const final: Json = {
        title: `The longest substring without a repeat: "${s.slice(at, at + best)}", length ${best}`,
        layout: 'row', gap: 'lg', align: 'center', given: ['s'],
        items: [str(), { kind: 'value', id: 'best', label: 'best', value: best, tone: 'good' }],
        ranges: [{ id: 'longest', from: `s.${at}`, to: `s.${at + best - 1}`, label: `s[${at}..${at + best - 1}]`, side: 'top', style: 'box', tone: 'good' }],
        caption: 'Every version finds it: by checking every substring, by growing each start, by sliding a window, and by jumping the left edge with a map.',
    };
    return { prep, base, grow, window, jump, final };
}
