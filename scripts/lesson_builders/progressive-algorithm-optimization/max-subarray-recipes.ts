// Algorithm Recipes for the Maximum Subarray scene's code files (../recipe.ts draws them).
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

export const MAXIMUM_SUBARRAY_RECIPES: Record<string, Json> = {
    'prep/subarray_sum.py': recipe('subarray_sum: add up nums[i..j]', [
        { do: 'Start', how: 'total = 0' },
        { loop: 'k = i … j', steps: [{ do: 'Add it', how: 'total += nums[k]', key: true }] },
        { do: 'Return total' },
    ], 'Both ends included: j − i + 1 numbers.'),
    'v1_all_subarrays.py': recipe('max_subarray_brute: sum every subarray from scratch', [
        { do: 'Never empty: start from a real sum', how: 'best = nums[0]' },
        { loop: 'each start i', steps: [
            { loop: 'each end j ≥ i', steps: [
                { do: 'Add nums[i..j] from 0', how: 'total = nums[i] + … + nums[j]' },
                { do: 'Keep the largest', how: 'best = max(best, total)', key: true }] }] },
        { do: 'Return best' },
    ], 'Try every (i, j); add each one up again.'),
    'v2_running_sums.py': recipe('max_subarray_running: one running total per start', [
        { do: 'Never empty: start from a real sum', how: 'best = nums[0]' },
        { loop: 'each start i', steps: [
            { do: 'New total', how: 'total = 0' },
            { loop: 'each end j ≥ i', steps: [
                { do: 'Extend by one number', how: 'total += nums[j]', key: true },
                { do: 'Keep the largest', how: 'best = max(best, total)' }] }] },
        { do: 'Return best' },
    ], 'The sum of i..j + 1 is the sum of i..j plus one number.'),
    'v3_lowest_prefix.py': recipe('max_subarray_prefix: prefix minus the lowest prefix', [
        { do: 'Start', how: 'best = nums[0];  prefix = lowest = 0' },
        { loop: 'each end j', steps: [
            { do: 'Take in nums[j]', how: 'prefix += nums[j]' },
            { do: 'Best ending at j', how: 'best = max(best, prefix − lowest)', key: true },
            { do: 'Then lower the floor', how: 'lowest = min(lowest, prefix)' }] },
        { do: 'Return best' },
    ], 'sum(i..j) = prefix(j + 1) − prefix(i): subtract the lowest prefix before j.'),
    'v4_kadane.py': recipe('max_subarray_kadane: extend, or start again', [
        { do: 'Start', how: 'best = nums[0];  ending = 0' },
        { loop: 'each j', steps: [
            { do: 'Extend or start again', how: 'ending = max(nums[j], ending + nums[j])', key: true },
            { do: 'Keep the largest', how: 'best = max(best, ending)' }] },
        { do: 'Return best' },
    ], 'A negative running sum never helps: drop it and start at j.'),
};
MAXIMUM_SUBARRAY_RECIPES['final.py'] = MAXIMUM_SUBARRAY_RECIPES['v4_kadane.py']!;
