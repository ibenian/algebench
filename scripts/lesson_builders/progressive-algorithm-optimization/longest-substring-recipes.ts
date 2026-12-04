// Algorithm Recipes for the Longest Substring Without Repeating Characters scene's code files (../recipe.ts draws them).
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

export const LONGEST_SUBSTRING_RECIPES: Record<string, Json> = {
    'prep/all_distinct.py': recipe('all_distinct: is s[i..j] free of repeats?', [
        { do: 'Start with an empty set', how: 'seen = set()' },
        { loop: 'each k in i … j', steps: [
            { test: 's[k] in seen ?', yes: { do: 'Return False: a repeat', key: true }, no: { do: 'Remember it', how: 'seen.add(s[k])' } }] },
        { do: 'Return True' },
    ], 'Read left to right; a character already in the set is a repeat.'),
    'v1_brute.py': recipe('longest_brute: check every substring from scratch', [
        { do: 'Start', how: 'best = 0' },
        { loop: 'each i, each j ≥ i', steps: [
            { do: 'Check s[i..j] with a fresh set', how: 'all_distinct(s, i, j)', key: true },
            { do: 'If distinct, keep the longer', how: 'best = max(best, j − i + 1)' }] },
        { do: 'Return best' },
    ], 'Every substring, every check from an empty set.'),
    'v2_grow.py': recipe('longest_grow: grow each start until the first repeat', [
        { do: 'Start', how: 'best = 0' },
        { loop: 'each start i', steps: [
            { do: 'One set for this start', how: 'seen = set()' },
            { loop: 'j = i, i+1, …', steps: [
                { test: 's[j] in seen ?', yes: { do: 'Stop this start', how: 'break', key: true }, no: { do: 'Add it; keep the longer', how: 'seen.add(s[j]); best = max(best, j − i + 1)' } }] }] },
        { do: 'Return best' },
    ], 'One set per start; a repeat ends every longer substring from that start.'),
    'v3_window.py': recipe('longest_window: slide a distinct window', [
        { do: 'Empty window', how: 'seen = set(), left = 0, best = 0' },
        { loop: 'each j', steps: [
            { loop: 'while s[j] in seen', steps: [{ do: 'Drop the left character', how: 'seen.remove(s[left]); left += 1', key: true }] },
            { do: 'Take s[j] in', how: 'seen.add(s[j])' },
            { do: 'Keep the longer', how: 'best = max(best, j − left + 1)' }] },
        { do: 'Return best' },
    ], 'Right edge in, left edge out until the repeat is gone; neither goes back.'),
    'v4_jump.py': recipe('longest_jump: jump the left edge past the last copy', [
        { do: 'Empty map', how: 'last = {}, left = 0, best = 0' },
        { loop: 'each j', steps: [
            { do: 'Seen before? Jump, never back', how: 'left = max(left, last[s[j]] + 1)', key: true },
            { do: 'Remember where', how: 'last[s[j]] = j' },
            { do: 'Keep the longer', how: 'best = max(best, j − left + 1)' }] },
        { do: 'Return best' },
    ], 'Jump left past the last copy, but only forward: max(left, last + 1).'),
};
LONGEST_SUBSTRING_RECIPES['final.py'] = LONGEST_SUBSTRING_RECIPES['v4_jump.py']!;
