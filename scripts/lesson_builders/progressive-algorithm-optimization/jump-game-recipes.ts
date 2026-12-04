// Algorithm Recipes for the Jump Game scene's code files (../recipe.ts draws them).
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

export const JUMP_GAME_RECIPES: Record<string, Json> = {
    'prep/landings.py': recipe('landings: where one jump from i can land', [
        { do: 'The longest jump, inside the list', how: 'farthest = min(i + nums[i], n − 1)', key: true },
        { do: 'Return every index after i up to farthest', how: 'range(i + 1, farthest + 1)' },
    ], 'nums[i] is the longest jump: every shorter one lands too, and a 0 lands nowhere.'),
    'v1_recursion.py': recipe('can_reach: try every jump, ask again from each landing', [
        { do: 'On the last index?', how: 'if i == n − 1: return True' },
        { do: 'The longest jump', how: 'farthest = min(i + nums[i], n − 1)' },
        { loop: 'each landing k = i + 1 … farthest', steps: [
            { do: 'Ask again from k', how: 'if can_reach(nums, k): return True', key: true }] },
        { do: 'Return False: no landing leads on' },
    ], 'From i, the end can be reached if it can from some landing. Nothing is kept.'),
    'v2_table.py': recipe('can_jump_table: good[i], filled from the right', [
        { do: 'The end is good', how: 'good[n − 1] = True' },
        { loop: 'i = n − 2 … 0', steps: [
            { loop: 'each landing k', steps: [
                { do: 'A good landing makes i good', how: 'if good[k]: good[i] = True; break', key: true }] }] },
        { do: 'Return good[0]' },
    ], 'Each answer once; every landing is to the right, so it is decided first.'),
    'v3_goal.py': recipe('can_jump_goal: keep the leftmost good index', [
        { do: 'Start at the end', how: 'goal = n − 1' },
        { loop: 'i = n − 2 … 0', steps: [
            { do: 'Reaches goal? Then i is the new goal', how: 'if i + nums[i] >= goal: goal = i', key: true }] },
        { do: 'Return goal == 0' },
    ], 'Only the nearest good index matters: if i cannot land on it, it lands on none.'),
    'v4_reach.py': recipe('can_jump_reach: carry the end of the reachable run', [
        { do: 'Start', how: 'reach = 0' },
        { loop: 'i = 0 … n − 1', steps: [
            { do: 'Past the run? Stop', how: 'if i > reach: return False', key: true },
            { do: 'Stretch the run', how: 'reach = max(reach, i + nums[i])' }] },
        { do: 'Return True' },
    ], 'Reachable indices are an unbroken run 0..reach: a gap ends the game.'),
};
JUMP_GAME_RECIPES['final.py'] = JUMP_GAME_RECIPES['v4_reach.py']!;
