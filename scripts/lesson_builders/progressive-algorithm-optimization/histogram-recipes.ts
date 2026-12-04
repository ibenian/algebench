// Algorithm Recipes for the Largest Rectangle in Histogram scene's code files (../recipe.ts draws them).
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

export const LARGEST_RECTANGLE_RECIPES: Record<string, Json> = {
    'prep/area.py': recipe('area: the largest rectangle over bars i..j', [
        { do: 'Find the lowest bar of the span', how: 'low = min(heights[i … j])', key: true },
        { do: 'Return width times that height', how: '(j − i + 1) × low' },
    ], 'As wide as the span, as tall as its lowest bar.'),
    'v1_every_span.py': recipe('largest_brute: every span, its lowest bar from scratch', [
        { do: 'Start', how: 'best = 0' },
        { loop: 'each span i … j', steps: [
            { do: 'Scan for its lowest bar', how: 'low = min(heights[i … j])' },
            { do: 'Keep the largest area', how: 'best = max(best, (j − i + 1) × low)', key: true }] },
        { do: 'Return best' },
    ], 'Try every span; its rectangle is width times its lowest bar.'),
    'v2_running_min.py': recipe('largest_running_min: carry the lowest bar as j grows', [
        { do: 'Start', how: 'best = 0' },
        { loop: 'each start i', steps: [
            { do: 'Lowest so far is bar i', how: 'low = heights[i]' },
            { loop: 'j = i … n−1', steps: [
                { do: 'One read updates the lowest', how: 'low = min(low, heights[j])', key: true },
                { do: 'Keep the largest area', how: 'best = max(best, (j − i + 1) × low)' }] }] },
        { do: 'Return best' },
    ], 'One span longer is one bar more: a running minimum.'),
    'v3_by_bar.py': recipe('largest_by_bar: each bar as the lowest of its rectangle', [
        { do: 'Start', how: 'best = 0' },
        { loop: 'each bar k', steps: [
            { do: 'Walk left past bars ≥ heights[k]', how: 'left = nearest lower bar on the left (or −1)' },
            { do: 'Walk right past bars ≥ heights[k]', how: 'right = nearest lower bar on the right (or n)' },
            { do: 'Measure its rectangle', how: 'best = max(best, heights[k] × (right − left − 1))', key: true }] },
        { do: 'Return best' },
    ], 'The largest rectangle is as tall as one bar, and as wide as that bar allows.'),
    'v4_two_stacks.py': recipe('largest_two_stacks: nearest lower bars by a rising stack', [
        { loop: 'each bar k, left → right', steps: [
            { do: 'Pop bars not lower than k', how: 'while heights[top] ≥ heights[k]: pop', key: true },
            { do: 'The top is its nearest lower bar', how: 'left[k] = top (or −1); push k' }] },
        { loop: 'each bar k, right → left', steps: [
            { do: 'The same from the other end', how: 'right[k] = top (or n); push k' }] },
        { loop: 'each bar k', steps: [{ do: 'Measure by lookup', how: 'best = max(best, heights[k] × (right[k] − left[k] − 1))' }] },
        { do: 'Return best' },
    ], 'A lower, nearer bar hides the taller ones behind it: pop them.'),
    'v5_one_stack.py': recipe('largest_one_stack: measure each bar when it is popped', [
        { do: 'Start', how: 'stack = [], best = 0' },
        { loop: 'each bar i, then a 0', steps: [
            { loop: 'while heights[top] ≥ heights[i]', steps: [
                { do: 'Pop k; i ends it on the right', how: 'k = pop()' },
                { do: 'The new top ends it on the left', how: 'best = max(best, heights[k] × (i − top − 1))', key: true }] },
            { do: 'Push i', how: 'stack.append(i)' }] },
        { do: 'Return best' },
    ], 'At the pop, both ends are known; a 0 at the end pops the rest.'),
};
LARGEST_RECTANGLE_RECIPES['final.py'] = LARGEST_RECTANGLE_RECIPES['v5_one_stack.py']!;
