// Algorithm Recipes for the Edit Distance scene's code files (../recipe.ts draws them).
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

export const EDIT_DISTANCE_RECIPES: Record<string, Json> = {
    'prep/last_edit.py': recipe('last_edit: what the last letters cost', [
        { test: 'last letters the same?',
            yes: { do: 'Keep them, free', how: 'replace', key: true },
            no: { do: 'One edit, then the cheapest rest', how: '1 + min(delete, insert, replace)', key: true } },
        { do: 'Return that count' },
    ], 'Free on a match; otherwise one edit plus the cheapest of the three smaller problems.'),
    'v1_recursion.py': recipe('edit_distance_recursive: ask about the last letters, recursively', [
        { fn: 'dist(i, j)', steps: [
            { do: 'An empty prefix', how: 'i = 0 → j;  j = 0 → i' },
            { test: 'a[i−1] == b[j−1] ?',
                yes: { do: 'Keep them', how: 'dist(i−1, j−1)' },
                no: { do: 'Try all three edits', how: '1 + min(dist(i−1, j), dist(i, j−1), dist(i−1, j−1))', key: true } },
            { do: 'Return best' }] },
        { do: 'Return dist(m, n)', how: 'the whole words' },
    ], 'Look at the last letters: free on a match, else one edit and three new calls. Nothing is kept.'),
    'v2_memo.py': recipe('edit_distance_memo: the recursion, each pair worked out once', [
        { fn: 'dist(i, j)', steps: [
            { do: 'Seen (i, j) before? read it back', how: 'return memo[(i, j)]', key: true },
            { do: 'Otherwise the same rule', how: 'empty prefix, match, or 1 + min of three' },
            { do: 'Keep it', how: 'memo[(i, j)] = best', key: true },
            { do: 'Return best' }] },
        { do: 'Return dist(m, n)', how: 'memo = {} to start' },
    ], 'Same calls, but every pair is worked out once and read back after that.'),
    'v3_table.py': recipe('edit_distance_table: fill the table row by row', [
        { do: 'Row 0 and column 0', how: 'dist[0][j] = j;  dist[i][0] = i' },
        { loop: 'each row i, each column j, left to right', steps: [
            { test: 'a[i−1] == b[j−1] ?',
                yes: { do: 'Copy up-left', how: 'dist[i−1][j−1]' },
                no: { do: 'One edit + cheapest neighbour', how: '1 + min(up, left, up-left)', key: true } }] },
        { do: 'Return dist[m][n]' },
    ], 'Up, left and up-left are always filled before the cell that reads them.'),
    'v4_two_rows.py': recipe('edit_distance_two_rows: the row above and the row being filled', [
        { do: 'Row 0', how: 'prev = [0, 1, …, n]' },
        { loop: 'each row i', steps: [
            { do: 'Start the new row', how: 'cur[0] = i' },
            { do: 'Fill it left to right', how: 'cur[j] from prev[j], cur[j−1], prev[j−1]', key: true },
            { do: 'It becomes the row above', how: 'prev = cur' }] },
        { do: 'Return prev[n]' },
    ], 'Row i reads only row i − 1: keep two rows.'),
    'v5_one_row.py': recipe('edit_distance_one_row: one row, overwritten in place', [
        { do: 'Row 0', how: 'row = [0, 1, …, n]' },
        { loop: 'each row i', steps: [
            { do: 'Save the old row[0], then set it', how: 'diag = row[0];  row[0] = i' },
            { loop: 'each column j, left to right', steps: [
                { do: 'Save the old value', how: 'up = row[j]', key: true },
                { do: 'Write the cell', how: 'row[j] from up, row[j−1], diag' },
                { do: 'Hand it on as up-left', how: 'diag = up', key: true }] }] },
        { do: 'Return row[n]' },
    ], 'Overwrite left to right; the one value lost, up-left, is kept in diag.'),
};
EDIT_DISTANCE_RECIPES['final.py'] = EDIT_DISTANCE_RECIPES['v5_one_row.py']!;
