// Algorithm Recipes for the Longest Increasing Subsequence scene's code files (../recipe.ts draws them).
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

export const LONGEST_INCREASING_SUBSEQUENCE_RECIPES: Record<string, Json> = {
    'prep/can_extend.py': recipe('can_extend: can nums[i] come right after nums[j]?', [
        { do: 'j must come first', how: 'later = j < i' },
        { do: 'And strictly larger', how: 'nums[j] < nums[i]: an equal value does not count', key: true },
        { do: 'Return both together', how: 'later and nums[j] < nums[i]' },
    ], 'Keep the order; each number strictly larger than the one before.'),
    'v1_recursion.py': recipe('ending_at: the longest ending at i, asked again and again', [
        { do: 'nums[i] on its own', how: 'best = 1' },
        { loop: 'each j < i with nums[j] < nums[i]', steps: [
            { do: 'Ask about j: a new call', how: 'best = max(best, ending_at(j) + 1)', key: true }] },
        { do: 'Return best; the answer is the largest over all i', how: 'max(ending_at(i) for every i)' },
    ], 'It ends somewhere: the longest ending at i is one more than the best smaller j before it.'),
    'v2_table.py': recipe('lis_table: the longest ending at each i, in a table', [
        { do: 'Every number alone', how: 'dp = [1] * n' },
        { loop: 'i = 0 … n−1', steps: [
            { loop: 'each j < i with nums[j] < nums[i]', steps: [{ do: 'Look up, don\'t recurse', how: 'best = max(best, dp[j] + 1)', key: true }] },
            { do: 'Store it', how: 'dp[i] = best' }] },
        { do: 'Return max(dp)' },
    ], 'Each cell is one more than the best earlier, smaller cell.'),
    'v3_tails_scan.py': recipe('lis_tails: the smallest end for each length', [
        { do: 'No lengths yet', how: 'tails = []' },
        { loop: 'each x', steps: [
            { do: 'Scan: just after the last tail below x', how: 'k = t + 1 for each tails[t] < x', key: true },
            { test: 'k == len(tails) ?',
                yes: { do: 'A new length', how: 'tails.append(x)' },
                no: { do: 'Keep the smaller end', how: 'tails[k] = min(tails[k], x)', key: true } }] },
        { do: 'Return len(tails)' },
    ], 'Per length, keep only the smallest end: it is never worse.'),
    'v4_binary_search.py': recipe('lis_binary_search: tails is sorted, so search it', [
        { do: 'No lengths yet', how: 'tails = []' },
        { loop: 'each x', steps: [
            { do: 'Binary search: the first tail ≥ x', how: 'k = bisect_left(tails, x)', key: true },
            { test: 'k == len(tails) ?',
                yes: { do: 'A new length', how: 'tails.append(x)' },
                no: { do: 'A smaller end', how: 'tails[k] = x' } }] },
        { do: 'Return len(tails)', how: 'tails itself need not be a subsequence' },
    ], 'Find the first tail ≥ x; replace it, or append x.'),
};
LONGEST_INCREASING_SUBSEQUENCE_RECIPES['final.py'] = LONGEST_INCREASING_SUBSEQUENCE_RECIPES['v4_binary_search.py']!;
