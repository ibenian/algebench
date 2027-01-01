"""Why each algorithm's rule is right: the proof shown with the step that uses the rule. What to sort by, which one to
take next, what may be dropped, when to stop: the steps state these rules, this file proves them.

PROOFS maps (scene id, step id) to that step's proofs; attach(scenes) puts them in. A proof is written as
proof(id, title, technique, hint, goal, prompt, steps...), a step as (type, label, math, justification, explanation).
The token bucket's proofs, which use its numbers, are in rate_limiter.py."""


def proof(id, title, technique, hint, goal, prompt, *steps):
    return {'id': id, 'title': title, 'technique': technique, 'domain': 'algorithms', 'techniqueHint': hint, 'goal': goal, 'prompt': prompt,
            'steps': [{'id': f'{id}-{k + 1}', 'type': kind, 'label': label, 'math': math, 'justification': why, 'explanation': more}
                      for k, (kind, label, math, why, more) in enumerate(steps)]}


INTERVALS = {
    'brute-force': proof(
        'iv-overlap-test', 'When two intervals overlap', 'contrapositive', 'It is easier to say when two intervals are apart; the test is that, turned round.',
        r'$[a_0, a_1]$ and $[b_0, b_1]$ share a point exactly when $a_0 \le b_1$ and $b_0 \le a_1$',
        'Prove the overlap test. Have the learner list the ways two intervals can be apart (only two), then negate. Ask what changes when touching does not count.',
        ('step', 'Apart: one ends before the other starts', r'a_1 < b_0 \;\lor\; b_1 < a_0', 'There are only two ways to be apart: a is wholly on the left, or b is',
         'If neither holds, the later of the two starts comes no later than the earlier of the two ends, and that start is a point of both.'),
        ('step', 'Turn it round', r'\lnot(a_1 < b_0 \lor b_1 < a_0) \iff b_0 \le a_1 \land a_0 \le b_1', 'De Morgan: "not (P or Q)" is "not P and not Q"',
         'This is the test in `overlapping_pair`: each starts before the other ends.'),
        ('conclusion', 'Why the search stops, and with the right answer', r'n \to n - 1 \to \cdots \to 1', 'Each merge leaves one interval fewer, so there are at most $n - 1$ merges',
         'Merging an overlapping pair does not change which points are covered. When no pair overlaps any more, what is left is the answer.')),
    'insight': proof(
        'iv-only-last', 'Only the last merged interval matters', 'direct', 'Sorting by start fixes the order of the starts; everything follows from that one inequality.',
        r'With the intervals sorted by start, the next one $[s, e]$ can overlap no merged interval without overlapping the last one, $[S, E]$',
        'Prove that one comparison is enough after sorting by start. Ask the learner first what sorting guarantees about s and S, then about every later start.',
        ('definition', 'What sorting gives', r's_1 \le s_2 \le \cdots \le s_n', 'Every interval still to come starts at $s$ or later',
         'Nothing is known about the ends: a long interval may come first and outlast many others.'),
        ('step', 'Earlier merged intervals are out of reach', r'E_{\text{earlier}} < S \le s', 'The last merged interval was opened because there was a gap before it, and it starts no later than the next one',
         'So the next interval starts after every earlier merged one has ended. This also means $E$ is the greatest end so far.'),
        ('step', 'A gap is final', r's > E \implies s^\prime \ge s > E', r'For every later start $s^\prime$, by the order',
         'If the next interval does not reach the last merged one, no later interval will. That group is finished.'),
        ('conclusion', 'One comparison is enough', r's \le E', 'If it holds, extend the last one; if not, start a new one',
         'Without the sort this fails. Take 1–2, 5–6, 2–5 in that order: when 2–5 comes, only 5–6 is looked at, and 1–2 is never joined to it.')),
    'optimal': proof(
        'iv-merge-correct', 'The merged list is right at every step', 'invariant', 'Find what is true of merged after every interval; at the end it is the answer.',
        'After each interval, `merged` covers exactly the points of the intervals seen so far, in order, with a gap between any two',
        'Prove the loop invariant of merge. Have the learner state it in their own words, then check the two branches one by one. At the first branch ask why the start needs no min and the end needs a max.',
        ('definition', 'Before the first interval', r'k = 0', 'Nothing seen, nothing merged: the statement holds', 'We now show that each turn of the loop keeps it true.'),
        ('step', 'It starts by the time the last one ends', r'[S, E] \cup [s, e] = [S, \max(E, e)] \quad \text{if } S \le s \le E', r'$S \le s$ comes from the sort, $s \le E$ from the test: the two leave no hole',
         'This is why the start never changes and why the end needs `max`: 2–4 lies inside 1–5, and without `max` the end would fall back to 4.'),
        ('step', 'It starts later', r's > E', 'Nothing merged so far reaches $s$, so a new interval is opened, with a gap before it', 'The insight step proved that no later interval can close this gap.'),
        ('conclusion', 'After the last interval', r'k = n', 'The statement now speaks of all $n$ intervals: `merged` is the answer', 'One pass, plus the sort: $O(n \\log n)$.')),
    'gaps': proof(
        'iv-gaps-correct', 'Every gap is found, and nothing else', 'invariant', 'One number is enough if it always holds the greatest end so far.',
        r'`free_times` reports exactly the stretches between `opens` and `closes` that no busy interval covers',
        'Prove both directions: what is reported is free, and what is free is reported. Assume the busy intervals lie between opens and closes. Ask why until needs a max.',
        ('definition', 'What until holds', r'u = \max(\text{opens}, e_1, \ldots, e_k)', 'The greatest end among the intervals seen so far, kept up by `max(until, end)`', 'The last end would not do: a short interval may lie inside a long one.'),
        ('step', 'What is reported is free', r'e_i \le u < s \le s_j', r'For every interval $i$ seen before and every $j$ from this one on',
         'All the earlier ones have ended by `until`, and all the others start at `start` or later, because the list is sorted by start. Nothing covers the stretch between.'),
        ('step', 'What is free is reported', r'u < t < s', r'Take a free moment $t$, and the first interval that starts after it, at $s$. All before it start before $t$ and do not cover it, so they have ended: $u < t$',
         'So when that interval comes, `start > until` holds and the gap around $t$ is written down.'),
        ('conclusion', 'The last stretch', r'u < \text{closes}', 'If no interval starts after $t$, the test after the loop reports the stretch', 'That is why the code needs one more `if` when the loop is over.')),
    'insert': proof(
        'iv-insert-correct', 'Three parts, and one pass', 'cases', 'Each interval of the list lies before the new one, touches it, or lies after it.',
        'In a sorted list without overlaps, one pass puts the new interval in its place, and the rest can be copied unread',
        'Prove that insert is right without a sort. Ask why growing the new interval to the left can never make it hit something already copied.',
        ('definition', 'What the list gives', r'e_1 < s_2 \le e_2 < s_3 \le \cdots', 'Sorted, and no two overlap: each ends before the next starts', 'Both the starts and the ends go up. This stands in for the sort.'),
        ('step', 'Before: copy it', r'e < \text{start}', 'It ends before the new one starts, so it stays as it is',
         'Could the new one grow to the left later and hit it? No: it only grows to the start of a later interval, and that one starts after this one has ended.'),
        ('step', 'Overlapping: take it in', r'[\min(\text{start}, s), \max(\text{end}, e)]', 'They share a point, so together they are one interval', 'Here the start needs a `min`, unlike in `merge`: the new interval was not sorted in among the others.'),
        ('conclusion', 'After: stop', r's_k > \text{end} \implies s_j > \text{end} \quad (j \ge k)', 'The starts go up, so all the rest lie after the new one too', 'They are copied without looking: $O(n)$, and no sort.')),
    'intersections': proof(
        'iv-advance', 'Why the one that ends first is done', 'cases', 'Whichever ends first, show that nothing still to come in the other list can reach it.',
        'Moving on from the interval that ends first never loses an intersection',
        'Prove the pointer rule of intersections. Ask what is known about the next interval of the other list, then have the learner do the second case alone.',
        ('step', 'What two intervals share', r't \in a \cap b \iff \max(a_0, b_0) \le t \le \min(a_1, b_1)', 'Both have begun, and neither has ended', 'If the later start is after the earlier end, no such $t$ exists and nothing is written down.'),
        ('step', 'a ends first', r'a_1 < b_1 < b_0^{\text{next}}', 'Inside one list the intervals are sorted and apart, so every later one of `b` starts after this one ends',
         'So `a[i]` meets none of the later ones in `b`. It has met this one already: it is done. But `b[j]` may still meet the next one in `a`, so it stays.'),
        ('step', 'b ends first, or both together', r'b_1 \le a_1 < a_0^{\text{next}}', 'The same, with the lists swapped', 'With equal ends both are done. The code moves `j`, and the next turn moves `i`.'),
        ('conclusion', 'Every pair that meets is seen', r'\text{turns} \le n + m - 1', 'An interval is left only when nothing to come can meet it, so no pair is missed', 'Each turn finishes one interval, and the loop ends when either list runs out.')),
    'keep-most': proof(
        'iv-earliest-end', 'Why the one that ends first', 'direct', 'An exchange argument: any best answer can be changed, one swap at a time, into the one the rule gives, and never gets smaller.',
        'Keeping, of all intervals that still fit, the one that **ends first** keeps as many as possible, so it removes as few as possible',
        'Prove the greedy choice by exchange. Ask the learner to suppose that someone has a better answer; look at its first interval and swap it. Let them say why the swap cannot cause an overlap. Then ask where the same argument breaks when sorting by start.',
        ('definition', 'Two answers to compare', r'f_1 \le o_1', r'$f$ is the interval that ends first of all, at $f_1$. $O$ is any best answer, and $o$ the first of its intervals to end, at $o_1$',
         'Fewest removed and most kept are the same thing: removed = $n$ − kept.'),
        ('lemma', 'Swap o for f', r'f_1 \le o_1 \le s \quad \text{for every other } [s, e] \in O', 'The others in $O$ start after $o$ has ended, so they also start after $f$ has ended',
         'So $O$ with $f$ in place of $o$ has no overlap, and as many intervals as before. **Some best answer keeps $f$.** (If $f$ was in $O$ already, there is nothing to swap.)'),
        ('step', 'What is left is the same problem', r's \ge f_1', 'With $f$ kept, only the intervals that start at $f_1$ or later can still be kept: every other one overlaps it',
         'Among those the same argument holds again: keep the one that ends first. The code finds it by going on through the list sorted by end; `until` is $f_1$.'),
        ('conclusion', 'The rule is right', r'\text{kept}_{\text{greedy}} = \text{kept}_{\text{best}}', 'By induction on the number of intervals: the first choice is safe, and so is every one after it',
         'Here it keeps 2–4, 4–7 and 8–10, and removes 3.'),
        ('step', 'Why not sort by start', r'[1, 10],\; [2, 4],\; [4, 7],\; [8, 10]', 'The one that starts first is 1–10. Keeping it leaves room for nothing else: 1 kept, not 3',
         'The swap fails there: an interval that starts first may end last, and then the others of the best answer no longer fit after it.')),
    'meeting-rooms': proof(
        'iv-rooms-optimal', 'Why no fewer rooms will do', 'direct', 'Two bounds that meet: this many rooms are enough, and at one moment this many are needed.',
        '`min_rooms` opens a new room only when every possible schedule needs one more',
        'Prove that the greedy opens no room too many. Ask, at the moment a room is opened, how many meetings are running. Then ask where the order by start was used, and why the smallest end is the only one to look at.',
        ('step', 'The plan works', r'\text{ends}_0 \le \text{start}', 'A room is given out again only when its meeting is over, so no two meetings share a room at the same time',
         'So the number of rooms opened is **enough**. Still to show: fewer would not do.'),
        ('lemma', 'The smallest end speaks for all', r'\text{ends}_0 > \text{start} \implies \text{end}_r > \text{start} \text{ for every room } r', 'The top of the min-heap is the smallest',
         'One look tells whether any room is free. And which free room is taken does not matter: the next step only uses that none was free.'),
        ('step', 'When a room is opened, all are in use', r's_r \le \text{start} < e_r', r'For the meeting in each of the $k$ rooms: it has **started**, because the meetings come sorted by start, and it has not ended, by the lemma',
         'With the new one, $k + 1$ meetings run at the time `start`. They need $k + 1$ rooms in any schedule, however clever.'),
        ('conclusion', 'As few as possible', r'\text{rooms} = \max_t \#\{\text{meetings running at } t\}', 'The last room opened proves that so many are needed, and the plan shows that they are enough',
         'Here the third room is opened at 11, when 9–12, 10–14 and 11–13 all run. The heap never shrinks, so its size is the number of rooms opened.'),
        ('step', 'Why the order matters', r'[5, 6],\; [1, 2]', 'Taken in this order, the second meeting finds a room that is free only at 6, and a second one is opened. One is enough',
         'The room was not in use at 1: its meeting had not started. Sorting by start is what rules this out.')),
    'rooms-sweep': proof(
        'iv-sweep-correct', 'The highest count is the answer', 'invariant', 'Say what busy counts after each event, then look at events at the same time.',
        '`busy` is the number of meetings running, and its highest value is the number of rooms needed',
        'Prove the sweep. Have the learner say what busy counts, then ask what would happen at 12 if the +1 came before the -1.',
        ('definition', 'What busy counts', r'\text{busy}(t) = \#\{s_i \le t\} - \#\{e_i \le t\}', 'After all events up to time $t$: the meetings that have started, less those that have ended', 'That is the number running at $t$. A meeting that ends at $t$ no longer counts.'),
        ('step', 'Between events nothing changes', r'\text{busy}(t) = \text{const}', 'No start and no end, so looking at the events alone misses no higher count', 'Time has no end of moments, but only $2n$ of them matter.'),
        ('lemma', 'At the same time, -1 comes first', r'(t, -1) < (t, +1)', 'Pairs sort by their second part when the first is equal', 'So the count first goes down, then up to its true value: it never shows more than are really running. With +1 first, a room handed over at 12 would count twice.'),
        ('conclusion', 'As many rooms as the highest count', r'\text{rooms} = \max_t \text{busy}(t)', 'Fewer cannot hold the meetings of that moment; and so many are enough, as the step before proved', 'The two versions give the same number for different reasons: the heap builds a schedule, the sweep only counts.')),
    'wrap-around': proof(
        'iv-cut-midnight', 'Cutting at midnight changes nothing', 'equivalence', 'Show that a job and its two pieces run at exactly the same hours.',
        'The highest count over one day, with the jobs past midnight cut in two, is the number of servers needed',
        'Prove that the cut is safe. Ask at which hours a job from 22 to 4 runs, then whether its two pieces can ever count twice. End with the question whether a job must stay on one server.',
        ('step', 'The same hours', r'22 \to 4 \;=\; [22, 24) \cup [0, 4)', 'At any hour of the day, the job runs exactly when one of its pieces does', 'The piece 0–4 is last night\'s run, still going this morning.'),
        ('step', 'Never counted twice', r'\text{end} \le \text{start} \implies [0, \text{end}) \cap [\text{start}, \text{day}) = \varnothing', 'The morning piece ends before the evening one starts', 'So at each hour a job counts once at most, and `busy` is the number of jobs running.'),
        ('step', 'One day is enough', r'\text{busy}(t + \text{day}) = \text{busy}(t)', 'Every day has the same jobs at the same hours', 'The highest count of one day is the highest of all.'),
        ('conclusion', 'So many servers', r'\text{servers} = \max_t \text{busy}(t)', 'Fewer cannot run the jobs of that hour. And they are enough: on the endless time line, give each job in order of its start any free server, as with the rooms',
         'This lets a job run on another server the next day. If each job must **keep** its server, more may be needed: 0–10, 8–18 and 16–2 never run more than two at once, but each overlaps both others, so they need three. A good question to ask the interviewer.')),
}

MERGE_LISTS = {
    'one-by-one': proof(
        'mk-two-heads', 'Why the smaller head comes next', 'invariant', 'Everything still to come is no smaller than one of the two heads.',
        'Always taking the smaller of the two heads gives a sorted list with every node in it',
        'Prove merge_two. Ask which nodes could be the smallest of all that are left, and why only two need to be looked at.',
        ('definition', 'Each list is sorted', r'a \le a_{\text{next}} \le \cdots', 'The head is the smallest of its list; the same for $b$', 'This is all we know, and it is enough.'),
        ('step', 'The smaller head is the smallest left', r'\min(a, b) \le \text{every node left}', 'Each node left stands behind $a$ or behind $b$', 'So it may go next: nothing that comes later is smaller, and the answer stays sorted.'),
        ('conclusion', 'When one list runs out', r'\text{tail} \le b \le b_{\text{next}} \le \cdots', 'The rest of the other list is sorted and no smaller than what has been taken', 'It is linked in one go. Every node was linked exactly once.'),
        ('step', 'What repeating it costs', r'\sum_{i=1}^{k} (k - i + 1)\, m = m \cdot \frac{k(k+1)}{2}', 'With $m$ nodes in each list, at worst: list $i$ is walked in its own merge and in every later one', 'With $N = k m$ nodes in all, that is $O(N \\cdot k)$: right, but slow.')),
    'insight': proof(
        'mk-smallest-is-head', 'The smallest node left is a head', 'direct', 'Follow any node back to the front of its list.',
        'Of all the nodes left, in all $k$ lists, the smallest is one of the heads',
        'Prove that only the heads need to be looked at. Ask the learner to point at any node that is not a head and find a smaller or equal one.',
        ('step', 'Any node is behind a head', r'h_i \le x', 'For a node $x$ of list $i$ with head $h_i$, because the list is sorted', 'Whatever node you pick, the head of its list is no larger.'),
        ('step', 'So the smallest head is the smallest of all', r'\min_i h_i \le h_i \le x', 'For every node $x$ left', '$N$ candidates have become $k$.'),
        ('conclusion', 'Only one candidate changes', r'\{h_1, \ldots, h_i, \ldots, h_k\} \to \{h_1, \ldots, h_i^{\text{next}}, \ldots, h_k\}', 'Taking a head brings the node behind it to the front; the other heads stay', 'So looking at all $k$ again is wasted work. A heap changes one entry in $O(\\log k)$.')),
    'optimal': proof(
        'mk-heap-correct', 'The heap always holds the heads', 'invariant', 'If the heap holds exactly the heads, its top is the smallest node left.',
        'Each pop gives the smallest node left, so the answer is sorted and has all $N$ nodes',
        'Prove the loop invariant: the heap holds the head of every list that is not used up. Ask what would break if the next node were not pushed after a pop.',
        ('definition', 'At the start', r'\text{heap} = \{h_i : \text{list } i \text{ is not empty}\}', 'The first loop pushes exactly these', 'An empty list has no head and puts nothing in.'),
        ('step', 'A turn keeps it so', r'h_i \to h_i^{\text{next}}', 'The head of list $i$ goes out and the node behind it goes in; if there is none, that list is used up', 'The other lists are not touched. The list number in the entry settles ties, so two nodes are never compared.'),
        ('step', 'The answer is sorted', r'x_1 \le x_2 \le \cdots \le x_N', 'The top of the heap is the smallest head, and that is the smallest node left (the insight). What comes out later was still there, so it is no smaller', 'This is where both facts meet: the heap finds the smallest head, and sorted lists make that enough.'),
        ('conclusion', 'All nodes, once each', r'N \cdot O(\log k)', 'The heap is empty only when every list is used up. Each node goes in once and out once, with at most $k$ in the heap', 'So $O(N \\log k)$ time and $O(k)$ space.')),
    'divide-conquer': proof(
        'mk-pairs-rounds', 'Few rounds, and nothing lost', 'induction', 'Show that one round keeps the lists sorted and halves their number; then count the rounds.',
        r'Merging in pairs gives the same sorted list after $\lceil \log_2 k \rceil$ rounds, each passing a node at most once',
        'Prove that the order of the merges does not change the result, only the cost. Ask how many merges one node goes through here and how many one by one.',
        ('step', 'A round keeps what matters', r'\text{sorted lists} \to \text{sorted lists}', '`merge_two` gives a sorted list with exactly the nodes of both, and a list left over is handed on as it is', 'So after every round the lists are sorted and hold the same $N$ nodes together.'),
        ('step', 'A round halves their number', r'k \to \lceil k / 2 \rceil', 'Two lists become one; an odd one waits', 'After $r$ rounds at most $\\lceil k / 2^r \\rceil$ lists are left.'),
        ('step', 'The number of rounds', r'2^r \ge k \iff r \ge \log_2 k', r'One list is left after $\lceil \log_2 k \rceil$ rounds: 2 for 4 lists, 10 for 1,000', 'One by one, a node of the first list goes through as many merges as there are lists.'),
        ('conclusion', 'The cost', r'N \cdot \lceil \log_2 k \rceil', 'In each round a node is in one merge at most', 'The same $O(N \\log k)$ as the heap.')),
    'external': proof(
        'mk-blocks', 'Blocks do not change the answer', 'invariant', 'The heap sees each run through its reader; show that the reader gives the values in order.',
        'With only one block of each run in memory, every value given out is still the smallest one left',
        'Prove that the external merge is right and bound its memory. Ask why no value still on disk can be smaller than the top of the heap.',
        ('step', 'A reader gives its run in order', r'v_1 \le v_2 \le v_3 \le \cdots', 'It gives out one block to its end before it reads the next', 'To the heap it makes no difference whether a value was in memory or came from disk just now.'),
        ('step', 'What is on disk can wait', r'h_i \le x', 'A value $x$ still on disk stands behind the head of its run', 'And the top of the heap is no larger than that head. So it can be given out at once, before the rest has been read.'),
        ('conclusion', 'The memory', r'\text{in memory} \le k \cdot B', 'One block of $B$ values for each of the $k$ runs, those in the heap included', 'It does not depend on $N$. That is the whole point: the file may be of any size.')),
}

SUBARRAY_SUM = {
    'negatives': proof(
        'ss-window-misses', 'The window needs positive numbers', 'counterexample', 'Find what the window takes for granted, then one list in which it is not so.',
        'With a negative number the window can miss subarrays that sum to $k$',
        'Show where the reasoning of the window breaks. Ask what it assumes when it does not move left, then let the learner find two starts that fit the same end.',
        ('step', 'What it takes for granted', r'\text{one start at most for each end}', 'For each end the window tests a single start, `left`', 'With positive numbers a later start always gives a smaller sum, so two starts cannot both give $k$.'),
        ('counterexample', 'Two starts for one end', r'1 + 2 - 3 + 3 = 3 \quad\text{and}\quad 3 = 3', 'The numbers 1, 2, −3 sum to 0, so leaving them out changes nothing', 'Both subarrays end at index 3. The sum is not above $k$, so `left` does not move, and the shorter one is never looked at.'),
        ('conclusion', 'No cleverer rule for left helps', r'\text{sum} > k \;\not\Rightarrow\; \text{drop}, \quad \text{sum} < k \;\not\Rightarrow\; \text{keep}', 'A negative number later on can bring a sum above $k$ back down, and dropping a negative number makes the sum larger',
         'So the sum does not tell which end to move. The start has to be found in another way.')),
    'insight': proof(
        'ss-difference', 'A sum is a difference of two prefix sums', 'direct', 'Write both prefix sums out, and cross out what they share.',
        r'For $i < j$, the numbers from place $i$ to place $j$ sum to $P_j - P_i$, so they sum to $k$ exactly when $P_i = P_j - k$',
        'Prove it by writing the two sums under each other. Ask what the definition gives for P at 0, and why that case is needed.',
        ('definition', 'Prefix sums', r'P_j = a_0 + a_1 + \cdots + a_{j-1}, \quad P_0 = 0', 'The sum of the first $j$ numbers; of no numbers it is 0', 'There are $n + 1$ of them for $n$ numbers.'),
        ('step', 'Subtract', r'P_j - P_i = a_i + a_{i+1} + \cdots + a_{j-1}', r'The first $i$ numbers are in both sums and cancel', 'Nothing is assumed about the signs. With $i = 0$ it gives the subarrays that start at the beginning.'),
        ('conclusion', 'Solve for the earlier one', r'P_j - P_i = k \iff P_i = P_j - k', 'Only $P_i$ is unknown once the end $j$ is fixed', 'A question about a stretch of numbers has become a question about one value.')),
    'pairs': proof(
        'ss-pairs-once', 'Each subarray is one pair', 'direct', 'Match the subarrays with the pairs of places, one to one.',
        'Counting the pairs $i < j$ with $P_j - P_i = k$ counts every subarray with sum $k$ once',
        'Prove that nothing is missed and nothing is counted twice. Ask for the pair of a given subarray, and for the subarray of a given pair.',
        ('step', 'From a subarray to a pair', r'\text{nums}[i:j] \mapsto (i, j), \quad 0 \le i < j \le n', 'A subarray that is not empty has one place before its first number and one after its last', 'Two different subarrays differ in one of these places, even when they hold the same numbers.'),
        ('step', 'And back', r'(i, j) \mapsto \text{nums}[i:j]', 'Each pair with $i < j$ encloses at least one number', r'So there are as many as pairs: $\frac{n(n+1)}{2}$.'),
        ('conclusion', 'The count is right', r'\#\{(i, j) : i < j,\; P_j - P_i = k\}', 'By the insight, the test is true exactly when that subarray sums to $k$', 'The loops go through each pair once.')),
    'optimal': proof(
        'ss-map-correct', 'The map counts every start once', 'invariant', 'Say what the map holds just before each look-up; the rest follows.',
        'After number $j$, `count` is the number of subarrays with sum $k$ that end at or before it',
        'Prove the loop invariant. Have the learner say what seen holds before the look-up, and then why the order of look-up and update matters. Use k = 0 to test the order.',
        ('definition', 'Before number j', r'\text{seen}[v] = \#\{\, i < j : P_i = v \,\}', 'It holds all earlier prefix sums with how often each came up. At the start that is only $P_0 = 0$, once', r'This is why the map starts as `{0: 1}`.'),
        ('step', 'The look-up', r'\text{seen}[P_j - k] = \#\{\, i < j : P_j - P_i = k \,\}', 'By the insight, each of these $i$ starts one subarray that ends at $j$ and sums to $k$, and there are no others', 'If the value came up twice, there are two subarrays. A set would count one.'),
        ('step', 'Then the update', r'\text{seen}[P_j] \to \text{seen}[P_j] + 1', 'Now the map is right for the next number', r'Done first, it would let $i = j$ in. With $k = 0$ that counts an empty subarray at each number.'),
        ('conclusion', 'At the end', r'\text{count} = \sum_{j=1}^{n} \#\{\, i < j : P_j - P_i = k \,\}', 'Every subarray ends at one $j$, so it is counted once', 'One look-up and one update for each number: $O(n)$ on average.')),
    'positives': proof(
        'ss-window-right', 'Why the window is right for positive numbers', 'invariant', 'Show that a start once dropped can never fit again.',
        r'If all numbers are positive and $k \ge 1$, the window finds every subarray with sum $k$',
        'Prove that left never has to go back. Ask what each new number does to all the sums that end there, and how many starts can fit one end.',
        ('step', 'A dropped start is finished', r'a_i + \cdots + a_r > k \implies a_i + \cdots + a_{r^\prime} > k \quad (r^\prime > r)', 'Start $i$ is dropped when its sum is above $k$, and every further number makes that sum larger', 'So no later end fits it. This is the line that a negative number breaks.'),
        ('step', 'One start at most for an end', r'i < i^\prime \implies a_i + \cdots + a_r > a_{i^\prime} + \cdots + a_r', 'A later start leaves out positive numbers, so its sum is smaller', 'With a zero in front the two sums could be equal: that is why zeros break it as well.'),
        ('conclusion', 'So the window tests the right one', r'\text{left} = \min\{\, i : a_i + \cdots + a_r \le k \,\}', 'All starts before `left` are finished, and all after it give less than the sum of the window', r'If the window sums to $k$, it is the only one for this end; if it sums to less, there is none. Each number comes in once and leaves at most once: $O(n)$.')),
    'longest': proof(
        'ss-first-is-enough', 'Why the first time is enough', 'direct', 'Fix the end; compare two starts with the same prefix sum.',
        'For each prefix sum, only the first place where it came up can start a longest subarray',
        'Prove that later places can be forgotten. Ask which of two starts with the same prefix sum is better for one end, and then whether that changes for another end.',
        ('step', 'Two places, one value', r'P_i = P_{i^\prime},\; i < i^\prime \implies P_n - P_i = P_n - P_{i^\prime}', 'For every later end both give the same sum', 'So where one fits, the other fits too.'),
        ('step', 'The earlier one is longer', r'n - i > n - i^\prime', 'The end is the same, and the start is further back', 'This holds for every end, so the later place is never needed.'),
        ('conclusion', 'One entry for each value', r'\text{best} = \max_n \left( n - \text{first}[P_n - k] \right)', 'Each end looks at its best start, and the longest of all is kept', 'When counting, every place mattered; for the longest, only the first. For the shortest it would be the last.')),
    'divisible': proof(
        'ss-equal-remainders', 'Equal remainders, and nothing else', 'equivalence', 'Split each prefix sum into a multiple of k and a remainder.',
        r'$k$ divides $P_j - P_i$ exactly when $P_i$ and $P_j$ leave the same remainder',
        'Prove both directions at once by writing out the division. Ask how far apart two remainders can be, and which multiples of k lie in that range.',
        ('definition', 'Division with remainder', r'P = qk + r, \quad 0 \le r < k', 'Each whole number, negative ones too, has one such $q$ and $r$', r'So $-1 = -1 \cdot 5 + 4$: its remainder by 5 is 4. That is what `%` gives in Python.'),
        ('step', 'Subtract', r'P_j - P_i = (q_j - q_i)\,k + (r_j - r_i)', 'The first part is a multiple of $k$, so the difference is one exactly when $r_j - r_i$ is', 'How large the prefix sums are does not matter.'),
        ('step', 'Only zero is left', r'-k < r_j - r_i < k', 'Both remainders are from 0 to $k - 1$, and the only multiple of $k$ strictly between $-k$ and $k$ is 0', 'So the remainders are equal.'),
        ('conclusion', 'Count equal ones', r'\text{count} = \sum_r \binom{m_r}{2}', 'Each pair of places with the same remainder is one subarray; $m_r$ is how often $r$ came up', r'Here $\binom{4}{2} + \binom{2}{2} + \binom{1}{2} = 6 + 1 + 0 = 7$. The pass adds them up one end at a time.')),
}

TRAPPING_WATER = {
    'brute-force': proof(
        'tr-level', 'How high water stands over a bar', 'direct', 'Show that no more can stay, and then that this much does stay.',
        r'The water over bar $i$ stands at $\min(L_i, R_i)$, so it holds $\min(L_i, R_i) - h_i$ units',
        'Prove the formula in two halves. Ask where water above the lower wall would go, and then why water below it cannot move sideways.',
        ('definition', 'The two walls', r'L_i = \max(h_0, \dots, h_i), \quad R_i = \max(h_i, \dots, h_{n-1})', 'The tallest bar on each side, bar $i$ itself included', 'So both are at least $h_i$, and the result is never negative.'),
        ('step', 'No higher', r'\text{level} \le \min(L_i, R_i)', 'Say the lower wall is on the left: no bar from $i$ to the left end rises above $L_i$', 'Water above $L_i$ meets nothing on its way out to the left, so it runs off.'),
        ('step', 'No lower', r'v < \min(L_i, R_i) \implies \text{a bar above } v \text{ on both sides}', 'The tallest bar on the left and the one on the right both reach higher than $v$', 'So water at this height is shut in between them and stays.'),
        ('conclusion', 'Bar by bar', r'\text{water} = \sum_{i=0}^{n-1} \left( \min(L_i, R_i) - h_i \right)', 'Each bar is one unit wide, so its water is the height of its column', 'Here $0 + 3 + 1 + 2 + 0 + 1 + 0 = 7$.')),
    'maxima': proof(
        'tr-maxima', 'One comparison for each maximum', 'induction', 'Split off the last bar.',
        r'The passes give $\text{left}[i] = L_i$ and $\text{right}[i] = R_i$ for every bar',
        'Prove it by induction along the row. Ask for the first entry, and then what one more bar can change about a maximum.',
        ('base', 'The first bar', r'\text{left}[0] = h_0 = L_0', 'The list starts as a copy of the heights', 'Nothing stands before bar 0.'),
        ('inductive-step', 'One more bar', r'L_i = \max(\max(h_0, \dots, h_{i-1}),\, h_i) = \max(L_{i-1}, h_i)', 'The largest of several numbers is the largest of all but the last, or the last', 'So if `left[i - 1]` is right, `left[i]` is right.'),
        ('conclusion', 'The right side is its mirror image', r'R_i = \max(R_{i+1}, h_i)', 'The same argument, starting from the last bar', 'Two comparisons for each bar in place of two scans: $O(n)$.')),
    'insight': proof(
        'tr-lower-side', 'The lower side can settle its bar', 'direct', 'Bound the wall that is not known yet from below.',
        r'If $l \le r$ and $L_l \le R_r$, the water over bar $l$ stands at $L_l$',
        'Prove that the bars between the two places do not matter. Ask what is known about the true right wall of bar l, and why more is not needed.',
        ('given', 'What has been met', r'L_l = \max(h_0, \dots, h_l), \quad R_r = \max(h_r, \dots, h_{n-1})', 'The tallest bars met from either end', 'The bars strictly between $l$ and $r$ have not been looked at.'),
        ('step', 'The true wall on the right', r'R_l = \max(h_l, \dots, h_{n-1}) \ge R_r', 'It is a maximum over more bars, those from $r$ on included', 'A tall bar between can only raise it. A low one changes nothing.'),
        ('conclusion', 'The minimum is known', r'\min(L_l, R_l) = L_l \quad \text{since } L_l \le R_r \le R_l', 'The formula needs only the lower wall, and that is the one on the left', r'With $R_r \le L_l$ the same holds, mirrored, for bar $r$.')),
    'optimal': proof(
        'tr-pointers-correct', 'Every bar is settled once, and right', 'invariant', 'Say what is true at the top of each round.',
        r'When the pointers have passed each other, `water` is the sum over all bars',
        'Prove the loop invariant. Have the learner say which bars are settled at the start of a round, then why a round keeps that true, then why the loop ends.',
        ('definition', 'At the top of a round', r'\text{water} = \sum_{i < l} w_i + \sum_{i > r} w_i', 'All bars outside the two pointers are settled; $w_i$ is the water over bar $i$', 'At the start there are none, and `water` is 0.'),
        ('step', 'One round', r'H_l = L_l,\; H_r = R_r \implies \text{the lower side adds } w_l \text{ or } w_r', 'Both maxima have just been updated with the bars at the pointers, so the insight applies', 'The settled bar leaves the range between the pointers, so the statement holds again.'),
        ('step', 'It ends', r'r - l + 1 \;\to\; r - l', 'Each round moves one pointer by one', 'After $n$ rounds no bar is left between them.'),
        ('conclusion', 'The total', r'\text{water} = \sum_{i=0}^{n-1} w_i', 'Every bar has been settled exactly once', '$O(n)$ time. Two places, two maxima and a sum: $O(1)$ space.')),
    'stack': proof(
        'tr-layers', 'The layers fill every dip once', 'invariant', 'Look at the three bars that bound a layer, and at what lies between them.',
        'Each unit of water is added by exactly one pop',
        'Prove that layers neither overlap nor leave gaps. Ask how the heights on the stack run, and how high the bars between the wall and the new bar can be.',
        ('definition', 'The waiting bars', r'h_{s_1} > h_{s_2} > \cdots > h_{s_k}', 'A bar is pushed only after all that are lower or equal have been popped', 'And every bar between two neighbours on the stack is no higher than the right one of the two.'),
        ('step', 'A pop', r'\text{floor} = h_{s_k}, \quad \text{wall} = s_{k-1}, \quad h_{\text{wall}} > \text{floor}', 'All bars between `wall` and $i$ are at most `floor` high, and what lies below `floor` there is filled', r'So the units from `floor` to $\min(h_{\text{wall}}, h_i)$ over those $i - \text{wall} - 1$ bars are empty until now, and shut in on both sides.'),
        ('step', 'No unit is missed', r'v < \min(L_j, R_j), \quad v \ge h_j', 'Take the first bar to the right of $j$ that is higher than $v$: when it comes, the nearest bar to the left that is higher than $v$ is still waiting', 'The pops down to that bar fill the dip between the two up to the lower of them, and this unit with it.'),
        ('conclusion', 'Linear time', r'\text{pops} \le \text{pushes} = n', 'Each bar is pushed once and can be popped only once', 'The inner loop is long for some bars, but all its rounds together are at most $n$.')),
    'grid': proof(
        'tr-lowest-first', 'Why the lowest wall comes first', 'direct', 'Follow the water on its way out.',
        'When a new cell is reached from the lowest wall, of height $b$, its water stands at $\\max(b, h)$',
        'Prove both directions: water above that level gets out, and water below it does not. Ask what every way out has to cross.',
        ('definition', 'The wall', r'W = \text{the cells in the heap}', 'Each way from a cell not reached yet to the edge of the grid crosses a cell of $W$', 'At the start $W$ is the whole border. A popped cell is replaced by all its new neighbours, so the ring stays closed.'),
        ('step', 'No lower', r'\text{every way out rises to at least } \min_{w \in W} \text{level}(w) = b', 'It crosses $W$, and the heap gives the lowest of $W$', 'So water up to $b$ cannot leave.'),
        ('step', 'No higher', r'\text{there is a way out that never rises above } \max(b, h)', 'From the cell to the popped wall, and from there the way by which that wall was reached', 'The levels popped never fall, so nothing on that way is higher than $b$.'),
        ('conclusion', 'What to add, and what to push', r'\text{water} \mathrel{+}= \max(0, b - h), \quad \text{push } \max(b, h)', 'The cell now stands in the wall with its water', 'Taken in another order the first step fails: a lower wall elsewhere could let the water out.')),
}

SLIDING_WINDOW = {
    'insight': proof(
        'mw-ends-forward', 'The right end never steps back', 'direct', 'Adding letters to a window cannot uncover t.',
        r'If $r(l)$ is the first right end at which the window from $l$ covers $t$, then $r(l) \le r(l + 1)$',
        'Prove that both ends only move forward. Ask what happens to a window that covers t when a letter is added on its left.',
        ('lemma', 'More letters still cover t', r's[l + 1..r] \text{ covers } t \implies s[l..r] \text{ covers } t', 'It has all the same letters and one more', 'Covering means having enough of each letter. An extra letter takes nothing away.'),
        ('step', 'Use it at the first end for l + 1', r's[l..r(l + 1)] \text{ covers } t', 'The lemma, with $r = r(l + 1)$', 'So the window from $l$ covers $t$ at that end, or even before it.'),
        ('conclusion', 'The first ends go up', r'r(l) \le r(l + 1)', '$r(l)$ is the first end that covers $t$, so it is no later than any other that does', 'When left moves on, right may stay where it is: every end before it would fail. That is what makes one pass enough.')),
    'single-loop': [
        proof(
            'mw-missing', 'missing is 0 exactly when t is covered', 'invariant', 'Say what need and missing mean, and check that each move keeps it true.',
            r'At every turn, $\text{missing} = \sum_c \max(0, \text{need}[c])$, so it is 0 exactly when the window covers $t$',
            'Prove the bookkeeping. Ask what need holds for a letter that is not in t, and why the test comes before the change on the right but after it on the left.',
            ('definition', 'What need holds', r'\text{need}[c] = \#_t(c) - \#_{\text{window}}(c)', 'It goes down when $c$ comes in and up when $c$ goes out', 'Above 0: so many are still missing. Below 0: so many to spare.'),
            ('step', 'A letter comes in', r'\text{need}[c] > 0 \implies \text{missing} \to \text{missing} - 1', 'It helps only if it was still missing. That is seen **before** need goes down', 'If need was 0 or less, the letter is one to spare, and `missing` stays.'),
            ('step', 'A letter goes out', r'\text{need}[c] > 0 \implies \text{missing} \to \text{missing} + 1', 'It hurts only if it is missing now. That is seen **after** need has gone up', 'If need is still 0 or less, there was one to spare.'),
            ('conclusion', 'One number to test', r'\text{missing} = 0 \iff \text{need}[c] \le 0 \text{ for every } c', 'A sum of numbers that are never negative is 0 only if each is', 'So the window has enough of every letter of $t$: it covers $t$.')),
        proof(
            'mw-no-window-missed', 'No shorter window is missed', 'invariant', 'Show that the best window of every start is recorded.',
            'For every start, the shortest window from it that covers $t$ is recorded, so the shortest of all is',
            'Prove that growing when a letter is missing and shrinking when none is can miss nothing. Ask, when left moves on for good, what has been recorded for that start.',
            ('step', 'Something is missing: grow', r'r < r(l)', 'No window from this start covers $t$ yet, so there is nothing to record', 'Dropping a letter now would be no use: it cannot make the window cover $t$.'),
            ('step', 'Nothing is missing: record', r'r = r(l)', r'This is the first end that works for $l$: before it a letter was missing, or, if left has just moved, $r(l)$ is no earlier than the end before it (the insight)', 'Any longer window from this start is worse. So $l$ is done, and left may move on.'),
            ('step', 'When s has run out', r'r = n,\; \text{missing} > 0', 'No window from this start covers $t$, and none from a later start does: they have fewer letters', 'That is why the loop may stop there, but must go on while nothing is missing.'),
            ('conclusion', 'All starts are settled', r'\text{turns} \le 2n', 'Each turn moves one end one place, and neither ever moves back', 'The best of the recorded windows is the shortest of all.'))],
    'optimal': proof(
        'mw-two-loops-linear', 'A loop in a loop, and still O(n)', 'direct', 'Do not multiply the loops: count how often each end moves in the whole run.',
        'The nested loops record the same windows as the single loop, in at most $2n$ moves',
        'Prove the linear cost by counting moves over the whole run. Ask how often left can go up in all, not in one turn.',
        ('step', 'The same moves', r'\text{missing} > 0: r \to r + 1 \qquad \text{missing} = 0: l \to l + 1', 'The `for` takes a letter only once the `while` has stopped, that is, when something is missing', 'So the proof of the step before holds here too: the best window of every start is recorded.'),
        ('step', 'left moves n times at most', r'0 \le l \le r + 1 \le n', 'It only goes up, and never past right: an empty window is missing every letter', 'One turn of the `for` may shrink many times. Then others shrink less.'),
        ('conclusion', 'Add, do not multiply', r'n + n = 2n', '$n$ moves of right and at most $n$ of left, each $O(1)$', 'With the count of $t$ at the start: $O(n + m)$.')),
    'longest': proof(
        'mw-longest-correct', 'The longest window at every end', 'invariant', 'For each right end, show that left stops at the first start that works.',
        'After the inner loop, `s[left..right]` is the longest window ending at `right` with no letter twice',
        'Prove that shrinking only while the window is not valid gives the longest. Ask why left never has to go back, and why only the new letter can be there twice.',
        ('lemma', 'A repeat does not go away', r's[l..r] \text{ has a repeat} \implies s[l..r + 1] \text{ has one}', 'The two equal letters are still inside', 'So a start that failed for one end fails for every later end. Left never has to step back.'),
        ('step', 'Only the new letter can be twice', r'\text{count}[ch] > 1', 'The window was valid before `ch` came in, and only its count went up', 'One test is enough; the other letters need no look.'),
        ('step', 'left stops as soon as it can', r'l = \min\{\, l^\prime : s[l^\prime..r] \text{ has no repeat} \,\}', 'Every start it passed over has a repeat, and the one where it stops has none', 'The smallest start that works gives the longest window for this end.'),
        ('conclusion', 'The best over all ends', r'\text{best} = \max_r\, (r - l_r + 1)', 'The longest window ends somewhere, and it is recorded there', 'Note the turn: the shortest is recorded **while** shrinking, the longest **after** it.')),
    'fixed-window': proof(
        'mw-anagram', 'Nothing missing means an anagram', 'direct', 'The window has as many letters as p; use that to turn "enough" into "exactly".',
        'For a window of `len(p)` letters, `missing == 0` holds exactly when it is an anagram of `p`',
        'Prove that covering is enough when the sizes are equal. Ask where an extra letter could be.',
        ('definition', 'Add up need', r'\sum_c \text{need}[c] = |p| - |\text{window}| = 0', 'need is what $p$ has less what the window has, and both have the same number of letters', 'That is why the oldest letter goes out each time one comes in.'),
        ('step', 'Nothing is missing', r'\text{need}[c] \le 0 \text{ for every } c', '`missing == 0`, as in min_window', 'The window has at least as many of each letter as $p$.'),
        ('conclusion', 'So nothing is to spare', r'\text{need}[c] = 0 \text{ for every } c', 'Numbers that are all 0 or less add up to 0 only if each is 0', 'The same letters, the same number of times: an anagram. And every window of this size is tried, so none is missed.')),
    'matched-window': proof(
        'mw-matched-count', 'matched counts the letters that help', 'invariant', 'Write matched as a sum, and see when a term changes.',
        r'$\text{matched} = \sum_c \min(\text{have}[c], \text{target}[c])$, and it is `len(p)` exactly for an anagram',
        'Prove the counting. Ask when min(have, target) grows as have grows, and link that to the place of the test before or after the change.',
        ('step', 'A letter comes in', r'\min(h + 1, g) = \min(h, g) + 1 \iff h + 1 \le g', 'With $h$ = have and $g$ = target: the term grows only while there are not too many', 'So the test `have <= target` comes **after** have has gone up.'),
        ('step', 'A letter goes out', r'\min(h - 1, g) = \min(h, g) - 1 \iff h \le g', 'The same step, taken back', 'Here the test comes **before** have goes down: it is about the old value.'),
        ('step', 'When all of p is matched', r'\sum_c \min(h_c, g_c) = \sum_c g_c \iff h_c \ge g_c \text{ for every } c', 'No term can be more than its target', 'The window has as many letters as $p$, so enough of each means exactly as many of each: an anagram.'),
        ('conclusion', 'The step before, turned round', r'\text{missing} = |p| - \text{matched}', r'Since $\max(0, g - h) = g - \min(h, g)$', 'Both versions stop at the same places.')),
    'k-distinct': proof(
        'mw-k-distinct-correct', 'The same proof with another test', 'invariant', 'The longest-window proof needs one thing of the test: what fails keeps failing as the window grows.',
        'After shrinking, `s[left..right]` is the longest window ending at `right` with at most $k$ different letters',
        'Prove it by finding the one property the longest-window proof used. Then ask the learner which tests have it and which do not (a sum with negative numbers).',
        ('lemma', 'Too many stays too many', r'D(l, r) > k \implies D(l, r + 1) > k', '$D$ is the number of different letters; adding one never lowers it', 'So a start that failed for one end fails for every later end, and left never has to step back.'),
        ('step', 'len(count) is D', r'c \in \text{count} \iff c \text{ is in the window}', 'A key comes with the first copy of a letter and is deleted with the last', 'Without the `del`, letters that have left would still be counted.'),
        ('conclusion', 'left stops as soon as it can', r'l = \min\{\, l^\prime : D(l^\prime, r) \le k \,\}', 'Every start passed over fails. The first one that works gives the longest window for this end', 'The pattern: whenever a longer window of a failing one also fails, this loop is right.')),
    'k-distinct-counted': proof(
        'mw-distinct-count', 'distinct is right after every move', 'invariant', 'A count changes by one, so it can leave 0 or reach 0 only one way.',
        r'$\text{distinct}$ is always the number of letters with a count above 0',
        'Prove that two tests keep distinct right. Ask why one comes before the change and the other after.',
        ('step', 'A letter comes in', r'\text{count}[c]: 0 \to 1 \implies \text{distinct} + 1', 'A count goes from 0 to above 0 only here. The test is made on the old value, **before** it goes up', 'From 1 to 2 the letter was there already.'),
        ('step', 'A letter goes out', r'\text{count}[c]: 1 \to 0 \implies \text{distinct} - 1', 'It returns to 0 only here. The test is made on the new value, **after** it has gone down', 'The key stays, at 0, and does no harm: `distinct` does not look at keys.'),
        ('conclusion', 'The same window', r'\text{distinct} = D(l, r)', 'So the loop shrinks at the same times as the version before, and its proof holds here too', 'Only the bookkeeping differs.')),
}

TOPOLOGICAL = {
    'dfs': proof(
        'cs-finish-order', 'Why the finish order is reversed', 'cases', 'Look at one arrow u → v at the moment DFS looks at it, for each colour v can have.',
        r'If $v$ needs $u$, then $v$ finishes before $u$. So the finish order, turned round, has every prerequisite first',
        'Prove the reversed finish order. For each colour of v, have the learner say which of the two finishes first.',
        ('step', 'v is white', r'\text{start } u < \text{start } v < \text{finish } v < \text{finish } u', '`dfs(v)` is called from inside `dfs(u)` and returns first', 'u is written down only after all its calls have come back.'),
        ('step', 'v is black', r'\text{finish } v < \text{now} < \text{finish } u', 'v is written down already, and u is not', 'It does not matter from where v was reached.'),
        ('step', 'v is grey', r'v \to \cdots \to u \to v', 'v is on the path that led to u, so this arrow closes a cycle and there is no order at all', 'The next step proves that this finds every cycle.'),
        ('conclusion', 'Turn the list round', r'\text{finish } v < \text{finish } u \implies u \text{ comes before } v', 'True for every arrow, so every prerequisite comes first', 'Every course is started once, so all $n$ are in the list.')),
    'dfs-cycle': proof(
        'cs-grey-cycle', 'Grey means a cycle, and every cycle meets grey', 'equivalence', 'Two directions: a grey hit is a real cycle, and no cycle gets away.',
        'DFS meets a grey course exactly when the courses have a cycle',
        'Prove both directions. For the second, have the learner take the course of the cycle that is reached first and follow the cycle round.',
        ('step', 'A grey hit is a cycle', r'v \to \cdots \to u \to v', 'The grey courses are exactly those on the path from the start to here. v is one of them, and u is the last', 'Black would prove nothing: that course is finished and no longer on the path.'),
        ('step', 'Take any cycle', r'c_0 \to c_1 \to \cdots \to c_m \to c_0', r'Let $c_0$ be the first of its courses that DFS starts; the others are still white', 'Some course has to be the first.'),
        ('step', 'Follow it round', r'\text{start } c_m < \text{finish } c_0', r'DFS does not leave $c_0$ before it has followed everything white that can be reached from it, and $c_m$ is among that', r'Either it finds a grey course on the way, and we are done, or it comes to $c_m$ while $c_0$ is still grey.'),
        ('conclusion', 'The last arrow hits grey', r'c_m \to c_0', r'$c_0$ is grey when this arrow is looked at', 'So `find_order_dfs` returns an empty list exactly when no order exists.')),
    'insight': proof(
        'cs-free-exists', 'Without a cycle, some course is free', 'contradiction', 'Suppose none is free and walk back along the prerequisites.',
        'If there is no cycle, some course waits for nothing, and taking it is always safe',
        'Prove that the method cannot get stuck without a cycle, and that it does not matter which free course is taken. Let the learner walk back along prerequisites until something repeats.',
        ('assumption', 'Suppose every course waits for another', r'c_1 \leftarrow c_2 \leftarrow c_3 \leftarrow \cdots', r'Start anywhere and go to something it waits for, again and again. It never stops', 'Every course has a prerequisite left, so there is always a next one.'),
        ('step', 'With n courses one comes back', r'c_i = c_j \quad (i < j \le n + 1)', r'Among $n + 1$ courses of the walk two must be the same', 'The pigeonhole principle. The part between them is a cycle.'),
        ('conclusion', 'So one is free', r'\text{no cycle} \implies \exists\, c \text{ that waits for nothing}', 'That contradicts "no cycle"', 'Turned round: if none is free, there is a cycle, and `return []` is right.'),
        ('step', 'Taking it is safe', r'\text{no cycle in } G \implies \text{no cycle in } G - c', 'Nothing left has to come before it, and taking a course away makes no new cycle', 'So the same holds for the courses left, and any free one will do. That is why a graph can have many valid orders.')),
    'optimal': proof(
        'cs-kahn-correct', 'The order is valid, and short only with a cycle', 'invariant', 'Say what indeg holds; both claims follow from it.',
        '`find_order` returns every course after its prerequisites, and fewer than $n$ courses come out exactly when there is a cycle',
        'Prove Kahn\'s algorithm. Ask what indeg[v] counts at any moment, and what the courses that never come out have in common.',
        ('definition', 'What indeg holds', r'\text{indeg}[v] = \#\{\text{prerequisites of } v \text{ not taken yet}\}', 'It starts with all of them and goes down by one as each is taken', 'So a course is queued at the moment its last prerequisite has been taken, and only once.'),
        ('step', 'The order is valid', r'\text{indeg}[v] = 0 \implies \text{all prerequisites of } v \text{ are in the order}', 'Only such courses are queued, and they are taken after that', 'This holds for any order of the queue. A stack would do as well.'),
        ('step', 'Fewer than n: a cycle', r'\text{indeg}[v] > 0 \text{ for every } v \text{ left}', 'Each course left waits for another one that is left, so walking back never stops, and something repeats (the insight)', 'And a course on a cycle never comes out: the one before it would have to come first.'),
        ('conclusion', 'So one test is enough', r'\text{len}(\text{order}) = n \iff \text{no cycle}', 'Both directions are shown', 'Each course and each arrow is handled once: $O(n + m)$.')),
    'levels': proof(
        'cs-levels-fewest', 'No plan needs fewer rounds', 'strongInduction', 'Compare each course\'s round with the longest chain that leads to it.',
        'Each course is built in the earliest round possible, so the number of rounds is the longest chain of prerequisites',
        'Prove that the rounds are as few as possible. Ask how early a course could be built in any plan, however many machines there are.',
        ('definition', 'The longest chain to v', r'L(v) = 1 + \max_{u \to v} L(u)', r'And $L(v) = 1$ if $v$ needs nothing', 'The courses of a chain have to be built one after the other, each in a round of its own.'),
        ('step', 'No plan is faster', r'\text{round}(v) \ge L(v)', 'In any plan: the chain that ends at $v$ needs so many rounds', 'More machines do not help. This is the critical path.'),
        ('step', 'This one is as fast', r'\text{round}(v) = L(v)', r'If it is true for everything $v$ needs, the last of them is built in round $\max L(u)$. Then indeg[v] reaches 0, and $v$ is in the next round', 'Induction along the arrows, from the courses that need nothing.'),
        ('conclusion', 'As few rounds as possible', r'\text{rounds} = \max_v L(v)', 'The two bounds meet', 'Finishing `level` before starting `nxt` is what makes a round mean "one more than its latest prerequisite".')),
    'affected': proof(
        'cs-reach', 'Exactly what is downstream', 'equivalence', 'Two directions: what is found is affected, and what is affected is found.',
        'The search finds a service exactly when it needs the failed one, directly or through others',
        'Prove both directions. For the second, suppose one was missed and look at the first missed one on the chain.',
        ('step', 'What is found is affected', r'\text{failed} \to \cdots \to u \to v', 'A service is added only because it needs one found before, and that goes back to the failed one', 'So there is a real chain behind every one in `seen`.'),
        ('assumption', 'Suppose one is missed', r'\text{failed} = x_0 \to x_1 \to \cdots \to x_m', r'A chain to a service that is not found. Let $x_i$ be the first on it that is missing', r'$x_0$ is in `seen` from the start, so $i \ge 1$.'),
        ('conclusion', 'That cannot be', r'x_{i-1} \in \text{seen} \implies x_i \in \text{seen}', r'$x_{i-1}$ was found, so it was queued, and when it came out all that need it were looked at, $x_i$ too', 'Nothing is missed. And `seen` lets each in once, so the search ends even if the services form a cycle.')),
}

WORD_LADDER = {
    'optimal': proof(
        'wl-levels', 'Why the first time is the shortest', 'induction', 'Show level by level that the queue holds exactly the words at that distance.',
        r'When a level begins, the queue holds exactly the words whose shortest ladder has `steps` words',
        'Prove that BFS gives the shortest ladder. Ask what would have to be true for a shorter ladder to exist when end comes out, and why removing a word from the set at once loses nothing.',
        ('definition', 'The first level', r'\text{steps} = 1: \{\text{begin}\}', 'The ladder of one word', 'We show that if a level is right, so is the next.'),
        ('step', 'The next level holds only the right words', r'd(w) = \text{steps} + 1', r'A word added now is one change from a word of this level, so its ladder has at most one word more. It has no shorter one, or it would have been taken in an earlier level', 'Words reached before are gone from `words`, so none comes twice.'),
        ('step', 'And all of them', r'\text{begin} \to \cdots \to p \to w', r'The word $p$ before $w$ on its shortest ladder is on this level, and all its neighbours are tried', 'So $w$ is added now, by $p$ or by another word of this level. That is why it may be removed at once: a second way would be no shorter.'),
        ('conclusion', 'end comes out at its distance', r'\text{return steps} = d(\text{end})', 'It is on the level of its shortest ladder. If the queue runs empty, end cannot be reached', 'A DFS would find *a* ladder first, not the shortest.')),
    'bidirectional': proof(
        'wl-meet', 'Where they meet is the shortest', 'invariant', 'Keep one inequality true: as long as they have not met, the ladder is longer than what both have covered.',
        'The first time the two searches meet, the ladder through that place is a shortest one',
        'Prove that meeting in the middle is right. Ask how long a ladder is when the front has made a changes and the back b, and why a shorter one would have been noticed before. begin and end are different words.',
        ('definition', 'What each side holds', r'\text{steps} = a + b + 1', r'`front` has the words $a$ changes from its own end, `back` those $b$ changes from the other', 'Each side is a BFS, so these are shortest distances. Changing sides only swaps the names.'),
        ('step', 'Not met yet: longer than that', r'D > a + b', r'$D$ is the number of changes in a shortest ladder. At the start $a = b = 0$ and the words differ', 'We show that a round either finds the ladder or keeps this true.'),
        ('step', 'If one more change is enough, it is found', r'D = a + b + 1', r'Then a shortest ladder has a word in `front` whose next word is $b$ changes from the other end: it is in `back`, and the test finds it', 'If it finds nothing, $D > (a + 1) + b$, and the round is over.'),
        ('step', 'Sharing one set of words is safe', r'd_{\text{front}}(w) + d_{\text{back}}(w) \ge D > a + b', r'A word of an older level of the other side ($b^\prime < b$) is never $a + 1$ changes from this one', 'So a word that the other side has removed is not one this side still needs.'),
        ('conclusion', 'So the first meeting is the shortest', r'\text{return steps} + 1 = D + 1', 'A meeting gives a ladder of $a + b + 1$ changes, and none is shorter', 'Growing the smaller side changes only the cost: the proof never asks which side grows.')),
}

SERIALIZE = {
    'brute-force': proof(
        'sz-two-orders', 'Two orders fix the tree', 'strongInduction', 'The first value gives the root, the root cuts the other list, and both parts are smaller trees.',
        'If no value repeats, the preorder and the inorder together belong to exactly one tree',
        'Prove that the two lists determine the tree. Ask where each order puts the root, and what fails when a value comes twice.',
        ('step', 'The root is known', r'\text{root} = \text{pre}[0]', 'Preorder writes the node first', 'An empty list is the empty tree.'),
        ('step', 'It cuts the inorder in two', r'\text{ino} = L \;|\; \text{root} \;|\; R', 'Inorder writes the whole left side, the node, then the whole right side. The value comes only once, so there is one place to cut', 'With a value that comes twice, `index` could cut at the wrong place.'),
        ('step', 'The sizes cut the preorder', r'\text{pre}[1..k] = \text{pre}(L), \quad \text{pre}[k + 1..] = \text{pre}(R)', 'The left side has $k$ nodes in either order', 'So for each side we have both of its lists again.'),
        ('conclusion', 'Both sides are smaller', r'k < n, \quad n - 1 - k < n', 'By induction each side is fixed, and so is the tree', 'Finding the cut costs $O(n)$ for each node: $O(n^2)$ at worst.')),
    'insight': proof(
        'sz-need-markers', 'Values alone are not enough', 'counterexample', 'Two different trees with the same list are all it takes.',
        'Without markers, the preorder does not say which tree it came from',
        'Show it with the smallest example. Ask the learner to draw both trees for 1, 2 and write them with markers.',
        ('counterexample', 'Two trees, one list', r'1 \to \text{left } 2 \qquad 1 \to \text{right } 2', 'Both have the preorder 1, 2', 'A reader that gets 1, 2 cannot know which one it was.'),
        ('conclusion', 'With markers they differ', r'1, 2, \#, \#, \# \;\neq\; 1, \#, 2, \#, \#', 'The `#` says where a child is missing', 'That this is always enough, for every tree, is proved in the read-back step.')),
    'optimal': proof(
        'sz-token-count', 'How long the text is', 'direct', 'Count the places for a child, and see how each is used.',
        r'A tree with $n$ nodes gives $n$ values and $n + 1$ markers: $2n + 1$ tokens',
        'Prove the count. Ask how many child places n nodes have, and how many of them hold a node.',
        ('step', 'Every place is written once', r'\text{places} = 2n + 1', 'Each node has two places for a child, and the root is one more', '`write` is called once for every place, whether it holds a node or not.'),
        ('step', 'n of them hold a node', r'(2n + 1) - n = n + 1', 'The other places are empty and give a `#`', 'An empty tree gives one: a single `#`.'),
        ('conclusion', 'Linear', r'2n + 1 = O(n)', 'Time and text both grow with the number of nodes', 'So the markers about double the number of tokens. That is their price.')),
    'read-back': proof(
        'sz-round-trip', 'What is read is what was written', 'strongInduction', 'Show more than asked: read() takes exactly the tokens of one tree and leaves the rest.',
        r'If the tokens still to come are $w(T)$ followed by anything, `read()` returns $T$ and stops right behind $w(T)$',
        'Prove the round trip by induction on the tree. Ask why it is not enough to say "read returns T", and what the second call relies on.',
        ('definition', 'What write gives', r'w(\varnothing) = \#, \qquad w(T) = v,\, w(L),\, w(R)', 'The value, then the left side, then the right side', '`read` follows the same three parts.'),
        ('step', 'The empty tree', r'\#', '`read` takes one token and returns None', 'It stops right behind it, as claimed.'),
        ('step', 'A node', r'v \;|\; w(L) \;|\; w(R) \;|\; \text{rest}', r'It takes $v$. The first call finds $w(L)$ followed by something, so it returns $L$ and stops behind it. There $w(R)$ begins, and the second call returns $R$', 'This is why the claim has to say **where it stops**: without that, nothing would be known about the second call.'),
        ('conclusion', 'The whole text', r'\text{deserialize}(\text{serialize}(T)) = T', 'The claim, for the root, with nothing behind it', 'No positions are needed: the shared iterator is always in the right place.')),
    'level-order': proof(
        'sz-level-queues', 'Both queues go the same way', 'invariant', 'Compare the queue of the reader with that of the writer, node by node.',
        'The reader gives every node exactly the two children that the writer wrote for it',
        'Prove that writer and reader stay in step. Ask in what order the nodes come out of each queue and what is written next for each.',
        ('step', 'How the writer orders the text', r'\text{root},\; \text{children of } x_1,\; \text{children of } x_2,\; \ldots', r'$x_1, x_2, \ldots$ are the nodes in the order they leave the queue. Each puts its two children, or gaps, at the end', 'First in, first out: so the pairs stand in the same order as their parents.'),
        ('step', 'The reader takes the parents in that order', r'x_1, x_2, \ldots', 'It starts with the root, and queues each child that exists, in the order it reads them. The writer does the same', 'A gap has no children, and neither side writes or reads any for it.'),
        ('conclusion', 'So each pair goes to its parent', r'x_i \leftarrow (\text{tokens } 2i, 2i + 1)', 'Counting the root as token 1: node $i$ gets the $i$-th pair', 'With the right children for every node, the tree is the same.')),
    'bst': proof(
        'sz-bst-bound', 'The bound tells where a side ends', 'strongInduction', 'As for the markers: show that read(high) takes one tree and stops right behind it.',
        r'If all of $T$ is at most `high`, and what follows is empty or begins with something greater, `read(high)` returns $T$ and stops behind it',
        'Prove that a search tree needs no markers. Ask, once the left side is read, why the next value has to be greater than the node.',
        ('step', 'Nothing here', r'\text{next} > \text{high}', 'If $T$ is empty, the next value is too large or there is none: None is right, and nothing is taken', 'It belongs further up.'),
        ('step', 'The left side', r'L \le v < \text{what follows}', r'After $L$ comes $R$, whose values are greater than $v$. If $R$ is empty, then something greater than `high`, and $v \le$ `high`; or nothing', r'So `read(v)` finds what the claim asks for, and returns $L$.'),
        ('step', 'The right side', r'R \le \text{high} < \text{what follows}', 'What comes after $R$ is what comes after $T$', 'So `read(high)` returns $R$ and stops behind it.'),
        ('conclusion', 'The whole tree', r'\text{high} = \infty', 'Every value is allowed, and nothing follows', 'The order of a search tree does the work of the markers. In a tree without that order, this fails.')),
    'n-ary': proof(
        'sz-nary-count', 'The count tells when to stop', 'strongInduction', 'The same claim again: one call takes exactly one tree.',
        r'`read()` returns the tree that was written and stops right behind it',
        'Prove it as for the binary tree. Ask what takes the place of the marker, and what a leaf looks like.',
        ('definition', 'What write gives', r'w(T) = v,\, c,\, w(T_1),\, \ldots,\, w(T_c)', 'The value, the number of children, then each child', 'A leaf is $v, 0$: no marker needed.'),
        ('step', 'One child after the other', r'w(T_1) \;|\; w(T_2) \;|\; \cdots \;|\; \text{rest}', 'Each call returns its child and stops behind it, where the next one begins', 'The children are smaller trees, so the claim holds for them.'),
        ('conclusion', 'After c children', r'2n \text{ tokens}', 'The loop runs $c$ times and stops where $w(T)$ ends', 'Two tokens for each node, however many children it has.')),
}

WORD_BREAK = {
    'brute-force': proof(
        'wb-first-word', 'Trying every first word is enough', 'strongInduction', 'Every split has a first word; what follows it is a shorter problem.',
        r'`splits(i)` is true exactly when `s[i:]` can be cut into words',
        'Prove the recursion. Ask what every split must begin with, and why taking the longest word first would not be enough.',
        ('step', 'Nothing left', r'i = n', 'The empty text needs no word: true', 'The search has come to the end.'),
        ('step', 'If it can be split, a try succeeds', r's[i:] = \underbrace{s[i:j]}_{\text{first word}} + \; s[j:]', r'The split has a first word, ending at some $j$, and the rest can be split. The loop tries every $j$, this one too', 'The rest is shorter, so `splits(j)` is right for it.'),
        ('conclusion', 'If a try succeeds, it can be split', r's[i:j] \in \text{words} \land \text{splits}(j)', 'The word, then the split of the rest, is a split of the whole', 'Taking the longest first word has no such proof. With *cat*, *cats* and *sand*, the longest first word of *catsand* is *cats*, and *and* is left, which is no word. Only *cat* works.')),
    'memo': proof(
        'wb-memo-safe', 'Why an answer may be kept', 'direct', 'Look at what the result of splits(i) depends on.',
        '`splits(i)` gives the same answer whichever way it was reached, so working it out once is enough',
        'Prove that the cache is safe and count the work. Ask whether the words used before i can change what is possible after it.',
        ('step', 'Only i matters', r'\text{splits}(i) = f(s[i:], \text{words})', 'The words used to get to $i$ are not looked at, and `s` and `words` never change', 'If a word could be used only once, this would not be true, and the cache would be wrong.'),
        ('step', 'n + 1 questions', r'i \in \{0, 1, \ldots, n\}', 'Each is worked out once, with at most $n$ tries', 'Without the cache the same suffix is worked out again for every way to reach it: up to $2^{n-1}$ ways.'),
        ('conclusion', 'From exponential to polynomial', r'(n + 1) \cdot n \text{ tries at most}', 'Same answers, each paid for once', 'Each try also cuts a piece of the text, which costs its length.')),
    'optimal': proof(
        'wb-last-word', 'Why the table is right', 'strongInduction', 'Every split has a last word; what comes before it is a shorter prefix, already in the table.',
        r'After its turn, `ok[i]` is true exactly when `s[:i]` can be cut into words',
        'Prove the recurrence of the table by its last word. Ask why the table must be filled from left to right, and why the first j that works is enough.',
        ('step', 'The empty prefix', r'\text{ok}[0] = \text{True}', 'No letters, no words needed', 'With False here, no word could ever be the first.'),
        ('step', 'By the last word', r'\text{ok}[i] = \bigvee_{j < i} \left( \text{ok}[j] \land s[j:i] \in \text{words} \right)', r'A split of `s[:i]` has a last word, starting at some $j$, and `s[:j]` is split before it. The other way, such a $j$ gives a split', 'The loop tries every $j$, so none is missed.'),
        ('step', 'The order of filling', r'j < i', 'Each entry only uses earlier ones, and they are final', 'That is why $i$ goes up. Nothing is read before it is known.'),
        ('conclusion', 'The answer', r'\text{ok}[n]', 'The prefix of all $n$ letters is the whole text', '`break` is safe: the question is whether there is a split, not how many.')),
    'longest-word': proof(
        'wb-skip-long', 'What is skipped could not be a word', 'direct', 'Look at the length of the pieces that are no longer tried.',
        'Starting at `i - longest` leaves every answer as it was',
        'Prove that the pieces left out are too long. Ask how long s[j:i] is for each j that is skipped.',
        ('step', 'How long a skipped piece is', r'j < i - w \implies i - j > w', r'$w$ is the length of the longest word, `longest`', 'The piece `s[j:i]` has $i - j$ letters.'),
        ('step', 'So it is no word', r's[j:i] \notin \text{words}', 'It is longer than every word', 'Its test would have failed in any case.'),
        ('conclusion', 'The same table, less work', r'n \cdot \min(n, w)', 'Only tests that fail were left out, so each `ok[i]` is as before', 'With long texts and short words this saves the most.')),
    'trie': proof(
        'wb-trie-correct', 'Pushing forward gives the same table', 'invariant', 'Show that ok[j] is final when the loop comes to j.',
        r'When the loop comes to $j$, `ok[j]` is final, and the walk marks every end of a word that starts there',
        'Prove that the forward version fills the same table. Ask who could still change ok[j] after the loop has passed it.',
        ('step', 'The walk finds every word', r's[j:i + 1] \in \text{words} \iff \text{the walk reaches an \texttt{end} at } i', 'A path from the root spells the start of a word, and `end` says that a word stops there', 'When there is no way on, no word begins like this, and no longer piece can work either: `break` is safe.'),
        ('step', 'ok[j] is final', r'j^\prime < j', r'Every mark on `ok[j]` comes from an earlier start $j^\prime$, and all of those are done', 'So a false `ok[j]` stays false. No split gets there, and it may be passed over.'),
        ('conclusion', 'The same recurrence', r'\text{ok}[i + 1] \iff \exists\, j \le i : \text{ok}[j] \land s[j:i + 1] \in \text{words}', 'The same condition as before, seen from the start of the last word and not from its end', 'One walk replaces a new piece of text for every length.')),
    'all-sentences': proof(
        'wb-each-once', 'Every sentence, exactly once', 'strongInduction', 'Sort the sentences by their first word.',
        r'`sentences(i)` lists every way to split `s[i:]`, and none twice',
        'Prove that none is missing and none comes twice. Ask how two sentences from different turns of the outer loop differ.',
        ('step', 'Nothing left', r'i = n: [\,\texttt{""}\,]', 'One way: no words. An empty **list** would mean "no way" and lose every sentence', 'This is the point most often got wrong.'),
        ('step', 'None is missing', r'\text{first word } s[i:j] \;+\; \text{a sentence of } s[j:]', r'Every sentence has a first word, and the loop tries its end $j$. What follows is in `sentences(j)`', 'The rest is shorter, so the list for it is complete.'),
        ('step', 'None comes twice', r'j \ne j^\prime \implies \text{different first words}', r'Sentences from different $j$ begin with words of different length; those from the same $j$ differ in the rest', 'The list for the rest has no repeats, so neither has this one.'),
        ('conclusion', 'The cost cannot be small', r'\text{up to } 2^{n-1} \text{ sentences}', 'For *aaa…* with every run of a as a word, each gap between letters is cut or not', 'The cache saves repeated work, but the answer itself can be that long. No algorithm avoids writing it.')),
}

ISLANDS = {
    'brute-force': proof(
        'ni-first-cell', 'Each island is counted once', 'uniqueness', 'Name one special cell in each island and count those.',
        'The cells that are the smallest of their island are as many as the islands',
        'Prove the count. Ask how many smallest cells an island can have.',
        ('step', 'One smallest cell', r'\min(I)', 'Cells are compared by row, then by column, so no two are equal', 'Every island has cells, so it has a smallest one, and only one.'),
        ('conclusion', 'Count those', r'\#\{x : x = \min(I(x))\} = \#\text{islands}', 'Each island gives exactly one', 'Right, but slow: the whole island is searched again from each of its cells.')),
    'optimal': proof(
        'ni-sink-correct', 'One count for each island', 'invariant', 'Show that a sink takes away one whole island and nothing else.',
        'Whenever the loop meets a 1, it belongs to an island not counted yet, and afterwards that island is gone',
        'Prove the count. Ask why sink cannot stop too early, and why it cannot go into another island.',
        ('lemma', 'sink takes the whole island', r'x \to y_1 \to \cdots \to y_m', r'Every cell of the island is joined to $x$ by a path over land. If one were left, take the first left on the path: the cell before it was sunk, and `sink` tried all four of its neighbours', 'So none is left.'),
        ('lemma', 'and nothing else', r'\text{land next to land} \implies \text{same island}', '`sink` only steps from land to land beside it', 'Two islands never touch, or they would be one.'),
        ('step', 'Between the counts', r'\text{grid} = \text{the islands not counted yet}', 'After each count one whole island is gone and the others are untouched', 'So a 1 met later is always a new island.'),
        ('conclusion', 'All are counted', r'\text{count} = \#\text{islands}', 'The loop passes every cell, so no island is passed over', 'A cell is sunk once and tried at most four times more: $O(\\text{rows} \\cdot \\text{cols})$.')),
    'union-find': proof(
        'ni-union-count', 'Why the count goes down by one', 'invariant', 'Keep "one root for each island" true with every new cell.',
        'After each cell, `count` is the number of islands, and two cells are in one island exactly when they have the same root',
        'Prove the count. Ask what a new cell does before its neighbours are looked at, and why the test a != b is needed.',
        ('step', 'A new cell', r'\text{count} + 1', 'It is an island of its own, with itself as the root', 'A cell that comes twice changes nothing: it is passed over.'),
        ('step', 'A neighbour with another root', r'a \ne b \implies \text{count} - 1', 'Two islands touch now and become one. Hanging one root under the other gives all their cells one root', 'The other islands are not touched.'),
        ('step', 'A neighbour with the same root', r'a = b', 'They are one island already, perhaps joined by an earlier neighbour of this same cell', 'Taking away one here would count one join twice.'),
        ('conclusion', 'All joins are seen', r'\text{count} = \#\text{roots} = \#\text{islands}', 'Two islands can only be joined by the new cell, and all four of its neighbours are looked at', 'Halving the path moves cells nearer to their root, but never to another one.')),
}

LRU = {
    'optimal': proof(
        'lru-list-order', 'The one at the back is the right one', 'invariant', 'Show that the list is always in order of last use.',
        'After every call the list holds the keys from the most to the least recently used, so the node before `tail` is the one to evict',
        'Prove the invariant. Ask what a use changes about the order of the other keys (nothing), then why the evicted key can never be the new one.',
        ('step', 'A key is used', r'x_1, \ldots, x_i, \ldots, x_n \;\to\; x_i, x_1, \ldots, x_{i-1}, x_{i+1}, \ldots, x_n', 'It is now the most recent, and it goes to the front. Among the others, nothing about who came last has changed', '`get` and `put` on a key that is there both do this: take it out, put it in front.'),
        ('step', 'A key is new', r'x_{\text{new}}, x_1, \ldots, x_n', 'It has just been used, so the front is its place', 'The order still holds, with one key more.'),
        ('conclusion', 'The back is the least recent', r'\text{evict } x_n', 'The list is in order of last use, so its last node was used longest ago. One key was added, so one eviction is enough', 'With a capacity of at least 1 the new key is at the front, not at the back, and stays.'),
        ('step', 'And it costs O(1)', r'O(1)', 'The dict finds the node; taking it out and putting it in front change a fixed number of links', 'The dict and the list always hold the same keys, since each eviction removes from both.')),
}

LFU = {
    'run': proof(
        'lfu-min-count', 'min_count is never wrong', 'cases', 'Go through everything that can change the lowest count.',
        'Before every eviction, `min_count` is the lowest count in use',
        'Prove that min_count needs no search. Ask, when the lowest group has just emptied, which key is certainly in the group above it.',
        ('step', 'A use, and the group is not empty', r'\text{min} \to \text{min}', 'If keys with the lowest count are left, it is still the lowest. If the key had a higher count, the lowest group was not touched', 'The key itself only went up.'),
        ('step', 'A use that empties the lowest group', r'c \to c + 1', r'All the others have a count of at least $c + 1$. And the key just used has **exactly** $c + 1$', 'So the lowest is $c + 1$, without looking. That is the whole trick: the key went up by one, not by more.'),
        ('step', 'A new key', r'\text{min} = 1', 'It has been used once, and no count is lower', 'An eviction may have emptied the lowest group a moment ago, but the new key sets it right at once.'),
        ('conclusion', 'So the right key goes', r'\text{groups}[\text{min}][0]', 'The first in the lowest group: each group is in the order its keys came into it, so the first was used longest ago', 'A key comes into a group exactly when it is used. That settles ties by LRU.')),
    'remove': proof(
        'lfu-remove-gap', 'Why c + 1 is no longer enough', 'counterexample', 'One small cache in which the old rule gives a wrong count.',
        'After `remove`, the next count in use can be any of them, so it has to be looked for',
        'Show which part of the proof for _touch fails. Ask which key was certain to be at c + 1 before, and where it is now.',
        ('step', 'What the old rule used', r'\text{the key used} \in \text{groups}[c + 1]', 'The key that left group $c$ went into group $c + 1$', 'Now it goes nowhere.'),
        ('counterexample', 'A cache with a gap', r'\text{counts} = \{A: 1, B: 5\}', 'Remove A. The lowest count is now 5, not 2', 'With `min_count = 2` the next eviction would look into a group that does not exist.'),
        ('conclusion', 'So look at the groups', r'\text{min}(\text{groups})', 'Empty groups are deleted, so the keys of `groups` are exactly the counts in use', 'This is right by definition, but it costs as many looks as there are groups.')),
}

RATE_LIMITER = {
    'fixed-window': proof(
        'rl-double-burst', 'Up to twice the limit', 'counterexample', 'Put the requests on both sides of an edge; then show that it cannot get worse.',
        r'In some stretch shorter than $T$, a fixed window of length $T$ lets through $2C$ requests, but never more in any $T$ seconds',
        'Show the weakness and its size. Ask the learner to place the requests so that as many as possible get through in a short time.',
        ('counterexample', 'Around an edge', r'C \text{ just before } T, \quad C \text{ just after}', 'They fall into two windows, and each allows $C$', r'So $2C$ requests get through within a moment, although the rule allows $C$ in any $T$ seconds.'),
        ('step', 'It is never more', r'(t - T, t]', 'A stretch of $T$ seconds touches two windows at most', 'Each window lets through at most $C$.'),
        ('conclusion', 'The bound', r'C \le \text{worst case} = 2C', 'The example reaches it, and nothing goes above it', 'Whether twice the limit is acceptable is a good question for the interviewer.')),
    'sliding-log': proof(
        'rl-log-exact', 'The log is exact', 'invariant', 'Show that the log holds just the requests that count.',
        r'No $T$ seconds ever have more than $C$ requests let through, and none is refused without need',
        'Prove both halves of "exact". Ask why old times may be thrown away for good, and why only the oldest has to be tested.',
        ('step', 'What the log holds', r'\{\, t_i : \text{now} - T < t_i \le \text{now} \,\}', 'The times are in order, so the old ones are all at the front, and the loop stops at the first that still counts', 'A time that is too old now stays too old: the clock only goes forward.'),
        ('step', 'Never too many', r'\#\text{log} < C \implies \#\text{log} + 1 \le C', 'A request gets in only when there is room, so the $T$ seconds up to it hold at most $C$', 'Any stretch of $T$ seconds is checked at the last request in it, so this covers all of them.'),
        ('conclusion', 'Never too strict', r'\#\text{log} = C \implies \text{one more breaks the rule}', 'A request is refused only when $C$ others lie in the same $T$ seconds', 'The price is one number for each request.')),
    'gcra': proof(
        'rl-gcra-is-bucket', 'GCRA is the token bucket', 'equivalence', 'Translate one number into the other and check each line of the code.',
        r'With $I = T / C$, a due time that is $d$ seconds ahead of now stands for a bucket of $\tau = C - d / I$ tokens, and both give the same answers',
        'Prove the two limiters equal. Have the learner work out the tokens for d = 0 and d = T first, then check the test and the update.',
        ('definition', 'The translation', r'\tau = C - \frac{d}{I}, \quad d = \max(\text{tat}, \text{now}) - \text{now}', 'Due now: a full bucket. Each interval ahead is one token spent', 'The bucket is refilled at $1 / I$ tokens a second.'),
        ('step', 'Time passes', r'd \to \max(0, d - \Delta t) \iff \tau \to \min\left(C, \tau + \frac{\Delta t}{I}\right)', 'The clock comes nearer to the due time as tokens drip in. The `max` with now is the cap on the bucket', 'Idle time is not saved up beyond a full bucket.'),
        ('step', 'The test', r'd \le T - I \iff \tau \ge 1', r'Since $T = C I$, $d \le (C - 1) I$ means $C - d / I \ge 1$', 'So one lets a request through exactly when the other does.'),
        ('conclusion', 'A request let through', r'd \to d + I \iff \tau \to \tau - 1', 'One interval more is one token less. A refused request changes neither', 'The same start, the same test, the same changes: the same answers for ever, with one number and not two.')),
    'sliding-counter': proof(
        'rl-estimate', 'How far off the estimate can be', 'direct', 'Only the previous window is estimated; compare the guess with the least and the most it could be.',
        r'The estimate is exact if the requests of the previous window were spread evenly, and it is never off by more than the count $P$ of that window',
        'Prove the size of the error. Ask what is known for sure (the current window) and what is guessed, then have the learner build the worst case.',
        ('definition', 'What is guessed', r'\text{estimate} = N + P w', r'$N$ is the count of the current window and is exact. $w$ is the part of the previous window that still counts, and $P w$ the guess for its requests', 'The true number is $N + X$, where $X$ of the $P$ came in that part.'),
        ('step', 'Spread evenly: exact', r'X = P w', 'A part $w$ of the time then has a part $w$ of the requests', 'With many users and steady traffic this is nearly so.'),
        ('conclusion', 'At worst', r'|P w - X| \le P \max(w, 1 - w) \le P', r'Because $0 \le X \le P$', 'If they all came at the end of the previous window, the guess is too low and lets too many in; if at its start, too high. Two counters cannot know.')),
}

PROOFS = {(scene, step): found if isinstance(found, list) else [found]
          for scene, steps in {'intervals': INTERVALS, 'merge-k-lists': MERGE_LISTS, 'subarray-sum-k': SUBARRAY_SUM, 'trapping-rain-water': TRAPPING_WATER, 'sliding-window': SLIDING_WINDOW, 'topological-sort': TOPOLOGICAL, 'word-ladder': WORD_LADDER,
                               'serialize-tree': SERIALIZE, 'word-break': WORD_BREAK, 'number-of-islands': ISLANDS, 'lru-cache': LRU, 'lfu-cache': LFU, 'rate-limiter': RATE_LIMITER}.items()
          for step, found in steps.items()}


def attach(scenes):
    """The scenes, each step with its proofs. Every proof must find its step, and a step's own proofs are not replaced.
    sceneStep links a proof to its step: going to the step opens its proof, not the first one of the scene."""
    left = dict(PROOFS)
    for scene in scenes:
        for index, step in enumerate(scene['steps']):
            found = left.pop((scene['id'], step.get('id')), None)
            if found:
                assert 'proof' not in step, (scene['id'], step['id'])
                step['proof'] = found
            if 'proof' in step:
                step['proof'] = [{**p, 'sceneStep': index} for p in step['proof']]
    assert not left, f'proofs for steps that do not exist: {list(left)}'
    return scenes
