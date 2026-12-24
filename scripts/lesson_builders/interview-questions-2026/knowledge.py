"""The lesson's glossary and Knowledge Graph: the patterns, structures and design ideas the questions turn on.

A concept is identified by its id alone, so the ones other lessons already teach (dsa.*, sysd.*, cs.*) keep their id,
label and category here, and this lesson only adds its own places (refs) to them; tests check the labels still agree.
Each question names its main concept and what it uses (QUESTION_CONCEPTS); the graph gets a `uses` edge for each, a
`part-of` edge to the study plan, and a `prerequisite-of` edge for each question it builds on.
"""

PLAN = 'iq.interview-study-2026'

# id: (label, category, glossary key). The first block is shared with other lessons: same id, same label.
CONCEPTS = {
    # ── Shared with other AlgeBench lessons ──
    'dsa.hash-map': ('Hash Map', 'data-structure', 'hash map'),
    'dsa.linked-list': ('Linked List', 'data-structure', 'linked list'),
    'dsa.sentinel': ('Sentinel Value', 'technique', 'sentinel'),
    'dsa.course-schedule': ('Course Schedule', 'problem', 'course schedule'),
    'dsa.topological-sort': ('Topological Sort', 'technique', 'topological sort'),
    'dsa.kahn': ("Kahn's Algorithm", 'technique', "Kahn's algorithm"),
    'dsa.in-degree': ('In-Degree', 'concept', 'in-degree'),
    'dsa.graph-cycle-detection': ('Cycle Detection in a Graph', 'technique', 'cycle detection'),
    'dsa.dag': ('Directed Acyclic Graph', 'data-structure', 'DAG'),
    'dsa.three-state-dfs': ('Three-State DFS', 'technique', 'three-colour DFS'),
    'dsa.dfs-finish-order': ('DFS Finish Order', 'technique', 'finish order'),
    'dsa.deque': ('Deque', 'data-structure', 'deque'),
    'cs.critical-section': ('Critical Section', 'concept', 'critical section'),
    'dsa.back-edge': ('Back Edge', 'concept', 'back edge'),
    'sysd.rate-limiting': ('Rate Limiting', 'problem', 'rate limiter'),
    'sysd.sliding-window-log': ('Sliding Window Log', 'technique', 'sliding window log'),
    'sysd.fixed-window-counter': ('Fixed Window Counter', 'technique', 'fixed window'),
    'sysd.token-bucket': ('Token Bucket', 'technique', 'token bucket'),
    'sysd.gcra': ('GCRA (One Timestamp)', 'technique', 'GCRA'),
    'sysd.tat': ('Theoretical Arrival Time (TAT)', 'concept', 'TAT'),
    'sysd.sliding-window-counter': ('Sliding Window Counter', 'technique', 'sliding window counter'),
    'sysd.atomic-operation': ('Atomic Operation', 'invariant', 'atomic'),
    'sysd.race-condition': ('Race Condition (Read, Decide, Write)', 'problem', 'race condition'),
    'sysd.redis': ('Redis', 'system', 'Redis'),
    'sysd.server-side-script': ('Server-Side Script', 'technique', 'Lua script'),
    'dsa.bfs': ('Breadth-First Search', 'technique', 'BFS'),
    'dsa.implicit-graph': ('Implicit Graph (State Space)', 'concept', 'implicit graph'),
    'dsa.preorder': ('Preorder', 'technique', 'preorder'),
    'dsa.binary-tree': ('Binary Tree', 'data-structure', 'binary tree'),
    'dsa.recursion': ('Recursion', 'technique', 'recursion'),
    'dsa.dynamic-programming': ('Dynamic Programming', 'technique', 'dynamic programming'),
    'dsa.memoization': ('Memoization', 'technique', 'memoization'),
    'dsa.longest-substring-without-repeats': ('Longest Substring Without Repeating Characters', 'problem', None),
    'dsa.sliding-window': ('Sliding Window', 'technique', 'sliding window'),
    'dsa.merge-intervals': ('Merge Intervals', 'problem', 'merge intervals'),
    'dsa.min-heap': ('Min-Heap', 'data-structure', 'min-heap'),
    'dsa.subarray-sum-k': ('Subarray Sum Equals K', 'problem', None),
    'dsa.prefix-sum': ('Prefix Sum', 'technique', 'prefix sum'),
    'dsa.trapping-rain-water': ('Trapping Rain Water', 'problem', None),
    'dsa.two-pointers': ('Two Pointers', 'technique', 'two pointers'),
    'dsa.number-of-islands': ('Number of Islands', 'problem', None),
    'dsa.flood-fill': ('Flood Fill', 'technique', 'flood fill'),
    'dsa.dfs': ('Depth-First Search', 'technique', 'DFS'),
    'dsa.union-find': ('Union-Find', 'data-structure', 'union-find'),
    'dsa.binary-search': ('Binary Search', 'technique', 'binary search'),
    'dsa.trie': ('Trie', 'data-structure', 'trie'),
    'dsa.dijkstra': ("Dijkstra's Algorithm", 'technique', "Dijkstra's algorithm"),
    'dsa.visited-set': ('Visited Set', 'invariant', 'visited set'),
    'dsa.stack': ('Stack', 'data-structure', 'stack'),
    'dsa.balanced-brackets': ('Balanced Brackets', 'problem', None),
    'cs.time-complexity': ('Time Complexity', 'analysis', 'O(1)'),
    'cs.deadlock': ('Deadlock', 'problem', 'deadlock'),
    'cs.backoff': ('Backoff', 'technique', 'backoff'),
    'sysd.burst': ('Burst', 'concept', 'burst'),
    'sysd.key-expiry': ('Key Expiry (TTL)', 'technique', 'expiry'),
    'dsa.backtracking': ('Backtracking', 'technique', 'backtracking'),
    'dsa.greedy': ('Greedy', 'technique', 'greedy'),
    'dsa.bitmask': ('Bitmask', 'concept', 'bitmask'),
    'dsa.monotonic-stack': ('Monotonic Stack', 'technique', 'monotonic stack'),
    # ── New in this lesson ──
    PLAN: ('Big-Tech Interview Study Plan (2026)', 'concept', 'study plan'),
    'dsa.lru-cache': ('LRU Cache', 'problem', 'LRU cache'),
    'dsa.critical-path': ('Longest Chain (Critical Path)', 'concept', 'longest chain'),
    'dsa.doubly-linked-list': ('Doubly Linked List', 'data-structure', 'doubly linked list'),
    'dsa.cache-eviction': ('Cache Eviction Policy', 'concept', 'eviction'),
    'dsa.lfu-cache': ('LFU Cache', 'problem', 'LFU cache'),
    'cs.mutex': ('Lock (Mutex)', 'concept', 'lock'),
    'dsa.word-ladder': ('Word Ladder', 'problem', None),
    'dsa.bidirectional-bfs': ('Bidirectional BFS', 'technique', 'bidirectional BFS'),
    'dsa.serialize-tree': ('Serialize and Deserialize a Binary Tree', 'problem', 'serialize'),
    'dsa.null-marker': ('Null Marker', 'technique', 'null marker'),
    'dsa.inorder': ('Inorder', 'technique', 'inorder'),
    'dsa.binary-search-tree': ('Binary Search Tree', 'data-structure', 'binary search tree'),
    'dsa.n-ary-tree': ('N-ary Tree', 'data-structure', 'N-ary tree'),
    'dsa.word-break': ('Word Break', 'problem', 'word break'),
    'dsa.overlapping-subproblems': ('Overlapping Subproblems', 'concept', 'overlapping subproblems'),
    'dsa.minimum-window-substring': ('Minimum Window Substring', 'problem', None),
    'dsa.meeting-rooms': ('Meeting Rooms', 'problem', 'meeting rooms'),
    'dsa.sweep-line': ('Sweep Line', 'technique', 'sweep line'),
    'dsa.merge-k-sorted-lists': ('Merge k Sorted Lists', 'problem', None),
    'dsa.divide-and-conquer': ('Divide and Conquer', 'technique', 'divide and conquer'),
    'dsa.split-array-largest-sum': ('Split Array Largest Sum', 'problem', None),
    'dsa.binary-search-on-answer': ('Binary Search on the Answer', 'technique', 'binary search on the answer'),
    'dsa.in-memory-file-system': ('In-Memory File System', 'problem', None),
    'dsa.dijkstra-with-state': ('Dijkstra With Extra State', 'technique', 'state-augmented Dijkstra'),
    'dsa.web-crawler': ('Web Crawler', 'problem', 'web crawler'),
    'cs.worker-pool': ('Worker Pool', 'technique', 'worker pool'),
    'dsa.basic-calculator': ('Basic Calculator', 'problem', None),
    'dsa.accounts-merge': ('Accounts Merge', 'problem', None),
    'dsa.product-except-self': ('Product of Array Except Self', 'problem', None),
    'iq.ai-assisted-coding': ('AI-Assisted Coding Round', 'concept', 'AI-assisted coding round'),
    'sysd.distributed-cache': ('Distributed Cache', 'system', 'distributed cache'),
    'sysd.consistent-hashing': ('Consistent Hashing', 'technique', 'consistent hashing'),
    'sysd.replication': ('Replication', 'technique', 'replication'),
    'sysd.ticket-booking': ('Ticket Booking System', 'system', None),
    'sysd.reservation-hold': ('Reservation Hold', 'technique', 'seat hold'),
    'sysd.idempotency': ('Idempotency', 'invariant', 'idempotency'),
    'sysd.news-feed': ('News Feed and Notifications', 'system', 'news feed'),
    'sysd.fan-out': ('Fan-Out on Write vs Read', 'technique', 'fan-out'),
    'sysd.message-queue': ('Message Queue', 'system', 'message queue'),
    'sysd.chat-system': ('Chat System', 'system', None),
    'sysd.websocket': ('WebSocket', 'system', 'WebSocket'),
    'sysd.message-ordering': ('Per-Conversation Ordering', 'invariant', 'sequence number'),
    'sysd.presence': ('Presence', 'technique', 'presence'),
    'sysd.typeahead': ('Typeahead and Search', 'system', 'typeahead'),
    'sysd.inverted-index': ('Inverted Index', 'data-structure', 'inverted index'),
    'sysd.bm25': ('BM25 Ranking', 'technique', 'BM25'),
    'sysd.sharding': ('Sharding', 'technique', 'sharding'),
    'sysd.rag': ('Retrieval-Augmented Generation', 'system', 'RAG'),
    'sysd.vector-search': ('Vector Search', 'technique', 'vector search'),
    'sysd.hybrid-search': ('Hybrid Search', 'technique', 'hybrid search'),
    'cs.thread': ('Thread', 'concept', 'thread'),
    'cs.thread-safety': ('Thread Safety', 'invariant', 'thread-safe'),
    'dsa.queue': ('Queue', 'data-structure', 'queue'),
    'sysd.lazy-refill': ('Lazy Refill', 'technique', 'refill'),
    'sysd.fail-open': ('Fail Open vs Fail Closed', 'technique', 'fail open'),
    'sysd.retry': ('Retry', 'technique', 'retry'),
    'dsa.top-k': ('Top K', 'technique', 'top K'),
    'sysd.write-policy': ('Write-Through vs Write-Back', 'technique', 'write-through'),
    'sysd.hot-key': ('Hot Key', 'problem', 'hot key'),
}

# key: (aliases, definition in markdown). Matched automatically in the lesson's text (first use per paragraph).
GLOSSARY = {
    'study plan': (['study order'], 'The order to learn these questions in: the ones asked at several companies first (each anchors a pattern that recurs), then the ones asked at one or two, then system design, then what to skim.'),
    'hash map': (['hash maps', 'hash table', 'dict'], 'A table from keys to values with $O(1)$ average lookup, insert and delete (a Python `dict`). It turns "where is key $k$?" from a search into one step.'),
    'linked list': (['linked lists'], 'Nodes in a chain, each pointing at the next. Inserting or removing a node you already hold is $O(1)$; finding one means walking the chain.'),
    'doubly linked list': (['doubly linked', 'recency list'], 'A linked list whose nodes also point back at the previous node, so a node you hold can be unlinked in $O(1)$ without searching for the one before it.'),
    'sentinel': (['sentinels', 'dummy node', 'head and tail'], 'A dummy node at an end of a list (`head`, `tail`) that is never removed. Every real node then has two neighbours, so insert and remove need no empty-list or end-of-list special cases.'),
    'LRU cache': (['LRU', 'least recently used'], 'A fixed-capacity cache that, when full, evicts the entry used least recently. A `get` counts as a use. The $O(1)$ version pairs a hash map (key → node) with a doubly linked list kept in recency order.'),
    'eviction': (['evict', 'evicts', 'evicted', 'eviction policy'], 'Choosing which entry leaves a full cache: least recently used (LRU), least frequently used (LFU), oldest first (FIFO), or by expiry (TTL).'),
    'LFU cache': (['LFU', 'least frequently used'], 'A cache that evicts the entry used least often, breaking ties by least recent. $O(1)$ needs a list of nodes per use count and the minimum count. The minimum needs no search only because the calls are `get` and `put` (a use raises it by one, a new key resets it to 1); a `remove` would need the groups kept in a linked list by count.'),
    'lock': (['locks', 'mutex', 'threading.Lock'], 'Lets one thread at a time run a block of code (`with lock:`). It makes a read-then-write sequence atomic, at the cost of threads waiting for each other.'),
    'critical section': (['critical sections'], 'Code that touches shared state and must run in one thread at a time.'),
    'race condition': (['data race'], 'A bug where the result depends on how threads or servers interleave: two of them read the same state, both decide, and one write silently overwrites the other.'),
    'atomic': (['atomically', 'atomicity'], 'Done as one indivisible step: no other thread or client sees it half done, or acts between its read and its write.'),
    'O(1)': (['constant time'], 'Constant time: the cost does not grow with the input size $n$. $O(n)$ grows in step with $n$; $O(\\log n)$ grows by one step each time $n$ doubles.'),
    'deque': (['deques'], 'A double-ended queue: push and pop at both ends in $O(1)$ (Python `collections.deque`). BFS and Kahn\'s algorithm use it as a plain queue: in at the back, out at the front. A list\'s `pop(0)` would be $O(n)$.'),
    'permutation': (['permutations'], 'One way to order all the items. $n$ items have $n!$ permutations, so trying each one is hopeless past about 10 items.'),
    'course schedule': ([], 'Given courses and prerequisite pairs, can you take them all (no cycle), and in what order? The classic topological-sort question.'),
    'topological sort': (['topological order', 'topo sort'], 'An order of a directed graph\'s nodes in which every edge points forward. It exists exactly when the graph has no cycle.'),
    "Kahn's algorithm": (['Kahn'], 'Topological sort by repeatedly taking a node with in-degree 0 (nothing left before it) and lowering its successors\' in-degrees. Nodes never taken are on a cycle.'),
    'in-degree': (['in-degrees', 'indegree'], 'How many edges point into a node: how many things must come before it.'),
    'cycle detection': (['detect a cycle'], 'Finding whether a directed graph loops back on itself: a DFS that meets a node still on its stack, or Kahn\'s algorithm finishing with nodes left over.'),
    'three-colour DFS': (['three-color DFS', 'three-state DFS'], 'A DFS that marks each node WHITE (not seen), GREY (entered, still on the current path) or BLACK (finished). Meeting a GREY node means a cycle; a BLACK one is safe, since all it leads to is finished.'),
    'finish order': (['DFS finish order'], 'The order in which a DFS finishes its nodes. A node finishes only after everything its arrows lead to, so in a graph with no cycle the reversed finish order is a topological order.'),
    'back edge': (['back edges'], 'In a DFS, an edge to a node still on the current path (a GREY one). A directed graph has a cycle exactly when a DFS of it finds one.'),
    'longest chain': (['critical path'], 'The longest run of steps that must happen one after another. However many workers there are, the work takes at least that many rounds.'),
    'DAG': (['directed acyclic graph'], 'A directed graph with no cycles: dependencies, build steps, course prerequisites. Exactly the graphs that have a topological order.'),
    'rate limiter': (['rate limiting', 'rate limit'], 'Caps how many requests a client may make in a period, answering 429 Too Many Requests past the cap.'),
    'fixed window': (['fixed windows'], 'A rate limiter with one counter per user per stretch of the clock (seconds 0 to 9, 10 to 19, ...). Cheap, but up to twice the limit can pass around the edge between two stretches.'),
    'sliding window log': (['sliding log'], 'A rate limiter that keeps the timestamp of every request in the window: exact, but memory grows with the limit.'),
    'token bucket': ([], 'A rate limiter whose bucket refills at a steady rate up to a capacity; each request spends a token. It allows bursts up to the capacity.'),
    'GCRA': (['generic cell rate algorithm'], 'The Generic Cell Rate Algorithm: a token bucket kept as one number per user, the time the next request is due (TAT). A request is refused when the TAT is more than a tolerance ahead of now; one let through moves the TAT on by window ÷ limit.'),
    'TAT': (['theoretical arrival time', 'TATs'], 'Theoretical arrival time: GCRA\'s one number per user, the time the next request is due if requests came exactly at the allowed rate. Each request let through moves it on by window ÷ limit; how far it is ahead of now is the burst used so far, and past the tolerance a request is refused.'),
    'sliding window counter': (['window counter'], 'A rate limiter that estimates the rolling count from the current and previous fixed windows, weighting the previous one by how much of it is still in the window. Two counters per key.'),
    'Redis': ([], 'An in-memory key-value store shared by many servers; its single-threaded commands (and Lua scripts) run atomically.'),
    'Lua script': (['Lua'], 'Code run inside Redis as one atomic step, so read, decide and write cannot interleave with another client.'),
    'BFS': (['breadth-first search', 'breadth-first'], 'Explores a graph in rings of distance from the start, with a queue. In an unweighted graph the first time it reaches a node is along a shortest path.'),
    'bidirectional BFS': (['two-ended BFS'], 'BFS from the start and the goal at once, expanding the smaller frontier, stopping when they meet. It visits roughly $2b^{d/2}$ nodes instead of $b^d$.'),
    'implicit graph': (['state space'], 'A graph that is never stored: the nodes are states (words, board positions) and each state\'s neighbours are generated when needed.'),
    'preorder': (['pre-order'], 'Visiting a tree node before its children. With a marker for each missing child, a preorder list rebuilds the tree uniquely.'),
    'binary tree': (['binary trees'], 'A tree in which each node has at most a left and a right child.'),
    'null marker': (['null markers'], 'A token, such as `#`, written where a node has no child. With it a preorder or level-order list of values fixes the shape of the tree too.'),
    'inorder': (['in-order'], 'Visiting a tree node after its left side and before its right side. On a binary search tree it lists the values in sorted order.'),
    'binary search tree': (['BST', 'search tree'], 'A binary tree in which every value on a node\'s left is smaller than the node\'s, and every value on its right is larger.'),
    'N-ary tree': (['n-ary'], 'A tree whose nodes may have any number of children, kept in order in a list.'),
    'serialize': (['serialization', 'deserialize', 'serialise'], 'Turning a structure into a string that can be stored or sent, and rebuilding the same structure from it.'),
    'recursion': (['recursive'], 'A function that solves a problem by calling itself on smaller parts, down to a base case.'),
    'dynamic programming': (['DP'], 'Solving a problem from the answers to its overlapping subproblems, each computed once and stored: bottom-up in a table, or top-down with memoization.'),
    'word break': (['word segmentation'], 'Cutting a string into words of a dictionary with no letter left over. Whether the first $i$ letters can be cut depends only on shorter prefixes, so one pass over the positions answers it.'),
    'overlapping subproblems': (['overlapping subproblem', 'repeated subproblems'], 'The same smaller question asked many times by a recursion, as Fibonacci asks for $F(2)$. When there are few different questions, answering each once and keeping it makes an exponential recursion polynomial.'),
    'memoization': (['memoized'], 'Caching a recursive function\'s result per argument so each subproblem is solved once.'),
    'sliding window': (['sliding windows'], 'A range `[left, right]` over an array or string that grows on the right and shrinks on the left, keeping a summary (counts, a sum) up to date, so each element enters and leaves once: $O(n)$.'),
    'merge intervals': (['merging intervals'], 'Sort intervals by start; each next one either overlaps the last merged interval (extend it) or starts a new one.'),
    'meeting rooms': (['Meeting Rooms II'], 'How many rooms do these meetings need? The most that overlap at any moment: sort by start and keep a min-heap of end times, or sweep the starts and ends.'),
    'sweep line': (['sweep-line'], 'Turning intervals into events (+1 at a start, −1 at an end), sorting them, and scanning once while keeping a running count.'),
    'min-heap': (['heap', 'priority queue', 'heapq'], 'A tree kept in an array whose root is always the smallest item: push and pop in $O(\\log n)$, peek in $O(1)$.'),
    'divide and conquer': (['divide-and-conquer'], 'Split the problem in halves, solve each, combine: merging $k$ lists pairwise takes $\\log k$ rounds of $O(N)$ work.'),
    'prefix sum': (['prefix sums', 'running total'], 'Running totals $P[i]$ = sum of the first $i$ items, so any range sum is $P[b+1] - P[a]$. With a hash map of earlier totals, "a subarray summing to $k$" becomes "an earlier total equal to $P - k$".'),
    'two pointers': (['two-pointer'], 'Two indices that move toward each other or in the same direction, each step discarding what can no longer matter, for $O(n)$ instead of $O(n^2)$.'),
    'flood fill': (['floodfill'], 'From one cell, visit every connected cell of the same kind (DFS or BFS), marking them so each is visited once.'),
    'DFS': (['depth-first search', 'depth-first'], 'Explores a graph by going as deep as possible before backing up, with recursion or a stack.'),
    'union-find': (['disjoint set', 'DSU', 'union find'], 'Keeps a partition into groups: `find` gives a group\'s representative and `union` merges two groups, both nearly $O(1)$ with path compression and union by rank.'),
    'binary search': ([], 'Halving a sorted range each step to find a value, or the boundary where a yes/no test switches: $O(\\log n)$.'),
    'binary search on the answer': (['binary search the answer'], 'When "can it be done with limit $x$?" is monotone in $x$, binary search $x$ and check each guess greedily.'),
    'trie': (['tries', 'prefix tree'], 'A tree of characters where each path from the root spells a prefix: lookup by prefix costs the prefix length, whatever the number of words.'),
    "Dijkstra's algorithm": (['Dijkstra'], 'Shortest paths with non-negative weights: repeatedly settle the closest unsettled node from a min-heap and relax its edges. $O((V + E)\\log V)$.'),
    'state-augmented Dijkstra': (['modified Dijkstra'], 'Dijkstra on (node, extra) states, such as stops used or fuel left, when the best route depends on more than where you are.'),
    'visited set': (['seen set'], 'The nodes already reached, so a search never processes one twice and never loops.'),
    'web crawler': (['crawler'], 'BFS over links from a start URL, deduplicated with a visited set, kept to one host; the follow-up runs fetches in parallel.'),
    'worker pool': (['thread pool'], 'A fixed number of threads taking jobs from a shared queue, so slow work (network fetches) overlaps.'),
    'stack': (['stacks', 'LIFO'], 'Last in, first out: push and pop at one end. Parsers use it for what is still open (brackets, pending operators).'),
    'AI-assisted coding round': (['AI round', 'AI-assisted coding'], 'Meta\'s 2025–2026 round: extend and debug a small codebase in stages with an AI assistant. It tests reading code, judging the assistant\'s output, and testing.'),
    'distributed cache': (['distributed caching'], 'A cache spread over many servers (like Memcached or Redis Cluster): keys are placed by consistent hashing and copied for availability.'),
    'consistent hashing': (['hash ring'], 'Placing keys and servers on a ring so adding or removing a server moves only about $1/n$ of the keys; virtual nodes even out the load.'),
    'replication': (['replica', 'replicas'], 'Keeping copies of data on several servers, so reads scale and a failure loses nothing.'),
    'seat hold': (['seat holds'], 'A temporary claim on a seat with an expiry: the seat is held while the buyer pays and released if the hold expires.'),
    'idempotency': (['idempotent', 'idempotency key'], 'Doing a request twice has the same effect as once. A client sends a unique key with a payment, so a retry after a timeout never charges twice.'),
    'news feed': (['news feeds'], 'The posts or alerts each user sees, built from the people and topics they follow.'),
    'fan-out': (['fan-out on write', 'fan-out on read', 'fanout'], 'Delivering one post to many followers: on write (push it to each follower\'s feed when posted) or on read (gather it when the feed is opened). Big accounts use read.'),
    'message queue': (['message queues', 'Kafka'], 'A buffer between services: producers append, consumers take at their own pace, and messages survive a crash until acknowledged.'),
    'WebSocket': (['WebSockets'], 'A long-lived two-way connection between a client and a server, so the server can push messages the moment they arrive.'),
    'sequence number': (['sequence numbers'], 'A number per conversation, increasing with each message, so clients show messages in order and notice gaps after a reconnect.'),
    'presence': (['online status', 'last seen'], 'Whether a user is online, kept by heartbeats and spread to their contacts lazily, since it changes often and matters little.'),
    'typeahead': (['autocomplete', 'search autocomplete'], 'Suggestions shown as the user types: a trie of past queries with the top K stored at each prefix, behind a cache.'),
    'inverted index': (['posting list', 'posting lists', 'postings'], 'A map from each term to the sorted list of documents that contain it. A query with several words intersects those lists, then ranks the matches.'),
    'BM25': (['TF-IDF'], 'A relevance score: a term counts more the more often it is in the document and the rarer it is overall, with diminishing returns and a correction for document length.'),
    'sharding': (['sharded'], 'Splitting data over servers by a key (or by document, for a search index) so each holds and serves a part; a query may fan out to all and merge.'),
    'RAG': (['retrieval-augmented generation'], 'Answering with an LLM given passages retrieved for the question from your own documents, with citations: retrieval quality decides answer quality.'),
    'vector search': (['embedding', 'embeddings', 'vector index'], 'Finding the passages whose embeddings are nearest the query\'s, by meaning rather than shared words, with an approximate nearest-neighbour index.'),
    'hybrid search': ([], 'Keyword search (an inverted index with BM25) and vector search run together and their results merged, so exact terms and meaning both count.'),
    'thread': (['threads'], 'One line of execution inside a program. Threads of one process share its memory, so two can read and write the same data at once.'),
    'thread-safe': (['thread safety', 'thread safe'], 'Correct however threads interleave: shared state is only changed under a lock, or by atomic operations, so no update is lost.'),
    'deadlock': (['deadlocks', 'deadlocked'], 'Threads waiting on each other forever: each holds a lock the other needs. Taking locks in one fixed order everywhere prevents it.'),
    'queue': (['queues', 'FIFO'], 'First in, first out: add at the back, take from the front, both $O(1)$ (a `deque` in Python). BFS and a worker pool take their work from one.'),
    'burst': (['bursts', 'bursty'], 'Many requests in a short moment. A token bucket allows a burst up to its capacity on purpose; a fixed window lets up to twice the limit through at a window edge by accident.'),
    'refill': (['lazy refill', 'refills'], 'Adding the tokens earned since the last request, worked out from the time passed when a request comes, instead of by a timer: `tokens = min(capacity, tokens + elapsed * rate)`.'),
    'fail open': (['fail-open', 'fail closed', 'fail-closed'], 'What a limiter does when its store (Redis) is down: fail open lets requests through (the service stays up, unprotected for a while); fail closed refuses them (protected, but down).'),
    'expiry': (['TTL', 'EXPIRE', 'expires', 'time to live'], 'A time after which a key deletes itself (Redis `EXPIRE`, a TTL). Idle users\' buckets, cache entries and seat holds clean themselves up without a sweep.'),
    'backoff': (['exponential backoff', 'jitter'], 'Waiting longer after each failed try (1 s, 2 s, 4 s, ...), with some randomness (jitter), so retries do not all hit a struggling service at once.'),
    'retry': (['retries', 'retried', 'retrying'], 'Sending a failed request again. Safe only when the request is idempotent; spaced out with backoff so retries do not pile on.'),
    'top K': (['top-k'], 'The $K$ best items by a score: a min-heap of size $K$ over $n$ items in $O(n \\log K)$, or the answers kept precomputed at each trie prefix for typeahead.'),
    'backtracking': (['backtrack'], 'Trying choices one at a time and undoing each that leads nowhere: a DFS over partial solutions, pruned as early as possible.'),
    'greedy': (['greedily'], 'Taking the choice that looks best now at each step, never revisiting it. It is right only when a proof (or an exchange argument) shows no later choice can do better.'),
    'bitmask': (['bitmasks', 'bit mask'], 'A set of up to about 30 small items kept as the bits of one integer: add, remove and test in $O(1)$, and the set itself usable as a dictionary key or DP state.'),
    'monotonic stack': ([], 'A stack kept sorted as items are pushed: anything that can no longer matter is popped first, so each item is pushed and popped once, $O(n)$ in all.'),
    'write-through': (['write-back', 'write through', 'write back', 'write-behind'], 'When a cache writes to the database: write-through on every write (consistent, slower writes); write-back later, in batches (fast, but a crash can lose the unflushed writes).'),
    'hot key': (['hot keys', 'hot spot'], 'A key read far more than others (a celebrity\'s profile): its one shard is overloaded. Fixes: replicate it, cache it locally, or split it across several keys.'),
    'latency': (['latencies', 'p99'], 'How long one request takes, end to end. Systems are held to a percentile (p99: 99 in 100 requests faster than this), not the average.'),
    '429': (['Too Many Requests', 'HTTP 429'], 'The HTTP status a rate limiter answers with past the limit, often with a `Retry-After` header saying when to try again.'),
    'INCR': (['INCRBY'], 'Redis\'s atomic increment: it reads, adds and writes a counter in one step, so a fixed window needs no script. Anything that reads, decides and then writes needs a Lua script.'),
    'virtual nodes': (['virtual node', 'vnodes'], 'Each server placed at many points on the hash ring, so keys spread evenly and a lost server\'s keys scatter over all the others.'),
    'chunking': (['chunk', 'chunks'], 'Splitting documents into passages of a few hundred tokens, with some overlap, before indexing them for retrieval.'),
    'reranking': (['rerank', 're-ranking', 'reranker'], 'A second, slower model that scores the top retrieved passages against the question and reorders them, before the best few go to the LLM.'),
    'LLM': (['LLMs', 'large language model'], 'A large language model: it writes text from a prompt. In RAG it answers from the passages it is given, and cites them.'),
    'heartbeat': (['heartbeats'], 'A small message a client sends every few seconds to say it is still there; missing a few marks it offline.'),
    'row lock': (['row locks', 'SELECT ... FOR UPDATE'], 'A database lock on one row, held to the end of a transaction, so two buyers cannot both claim the same seat.'),
}

# question id: (main concept, concepts it uses). Order matters: the main concept is the scene's focus.
QUESTION_CONCEPTS = {
    'lfu-cache': ('dsa.lfu-cache', ['dsa.lru-cache', 'dsa.hash-map', 'dsa.doubly-linked-list', 'dsa.cache-eviction']),
    'lru-cache': ('dsa.lru-cache', ['dsa.hash-map', 'dsa.doubly-linked-list', 'dsa.sentinel', 'dsa.cache-eviction', 'cs.mutex', 'cs.thread', 'cs.thread-safety', 'cs.critical-section', 'cs.time-complexity']),
    'topological-sort': ('dsa.course-schedule', ['dsa.topological-sort', 'dsa.kahn', 'dsa.in-degree', 'dsa.graph-cycle-detection', 'dsa.dag',
                                               'dsa.dfs', 'dsa.three-state-dfs', 'dsa.dfs-finish-order', 'dsa.back-edge', 'dsa.bfs', 'dsa.queue', 'dsa.deque', 'dsa.critical-path']),
    'rate-limiter': ('sysd.rate-limiting', ['sysd.fixed-window-counter', 'sysd.sliding-window-log', 'sysd.token-bucket', 'sysd.gcra', 'sysd.tat', 'sysd.sliding-window-counter', 'sysd.race-condition', 'cs.mutex',
                                            'cs.critical-section', 'sysd.atomic-operation', 'sysd.redis', 'sysd.server-side-script', 'dsa.deque',
                                            'sysd.burst', 'sysd.lazy-refill', 'cs.thread', 'cs.thread-safety']),
    'word-ladder': ('dsa.word-ladder', ['dsa.bfs', 'dsa.implicit-graph', 'dsa.bidirectional-bfs', 'dsa.visited-set']),
    'serialize-tree': ('dsa.serialize-tree', ['dsa.preorder', 'dsa.null-marker', 'dsa.binary-tree', 'dsa.recursion', 'dsa.inorder', 'dsa.bfs', 'dsa.queue', 'dsa.binary-search-tree', 'dsa.n-ary-tree']),
    'word-break': ('dsa.word-break', ['dsa.dynamic-programming', 'dsa.memoization', 'dsa.overlapping-subproblems', 'dsa.recursion', 'dsa.trie', 'dsa.backtracking']),
    'sliding-window': ('dsa.minimum-window-substring', ['dsa.longest-substring-without-repeats', 'dsa.sliding-window', 'dsa.hash-map']),
    'intervals': ('dsa.merge-intervals', ['dsa.meeting-rooms', 'dsa.sweep-line', 'dsa.min-heap']),
    'merge-k-lists': ('dsa.merge-k-sorted-lists', ['dsa.min-heap', 'dsa.linked-list', 'dsa.divide-and-conquer']),
    'subarray-sum-k': ('dsa.subarray-sum-k', ['dsa.prefix-sum', 'dsa.hash-map']),
    'trapping-rain-water': ('dsa.trapping-rain-water', ['dsa.two-pointers', 'dsa.prefix-sum', 'dsa.monotonic-stack']),
    'number-of-islands': ('dsa.number-of-islands', ['dsa.flood-fill', 'dsa.dfs', 'dsa.bfs', 'dsa.queue', 'dsa.union-find', 'dsa.visited-set']),
    'split-array': ('dsa.split-array-largest-sum', ['dsa.binary-search-on-answer', 'dsa.binary-search', 'dsa.greedy', 'dsa.dynamic-programming']),
    'file-system': ('dsa.in-memory-file-system', ['dsa.trie', 'dsa.hash-map', 'cs.mutex', 'cs.deadlock']),
    'dijkstra-route': ('dsa.dijkstra-with-state', ['dsa.dijkstra', 'dsa.min-heap']),
    'web-crawler': ('dsa.web-crawler', ['dsa.bfs', 'dsa.queue', 'dsa.visited-set', 'cs.worker-pool', 'cs.thread', 'cs.thread-safety', 'cs.mutex']),
    'meta-stack-parsing': ('dsa.basic-calculator', ['dsa.stack', 'dsa.balanced-brackets', 'dsa.two-pointers']),
    'union-find-prefix': ('dsa.accounts-merge', ['dsa.union-find', 'dsa.product-except-self', 'dsa.prefix-sum']),
    'meta-ai-round': ('iq.ai-assisted-coding', ['dsa.backtracking', 'dsa.bitmask']),
    'sd-distributed-cache': ('sysd.distributed-cache', ['sysd.consistent-hashing', 'sysd.replication', 'dsa.cache-eviction', 'dsa.lru-cache', 'sysd.sharding',
                                                         'sysd.key-expiry', 'sysd.write-policy', 'sysd.hot-key']),
    'sd-ticket-booking': ('sysd.ticket-booking', ['sysd.reservation-hold', 'sysd.idempotency', 'sysd.race-condition', 'sysd.atomic-operation', 'sysd.key-expiry', 'sysd.retry']),
    'sd-news-feed': ('sysd.news-feed', ['sysd.fan-out', 'sysd.message-queue', 'sysd.idempotency', 'sysd.retry', 'cs.backoff']),
    'sd-chat': ('sysd.chat-system', ['sysd.websocket', 'sysd.message-ordering', 'sysd.presence', 'sysd.message-queue']),
    'sd-typeahead': ('sysd.typeahead', ['dsa.trie', 'dsa.top-k', 'sysd.inverted-index', 'sysd.bm25', 'sysd.sharding']),
    'sd-rate-limiter': ('sysd.rate-limiting', ['sysd.token-bucket', 'sysd.atomic-operation', 'sysd.redis', 'sysd.server-side-script', 'sysd.fail-open']),
    'sd-rag-assistant': ('sysd.rag', ['sysd.vector-search', 'sysd.hybrid-search', 'sysd.inverted-index', 'sysd.bm25']),
}

# Where a concept is taught by a particular step: (question id, step id, concept ids).
STEP_CONCEPTS = [
    ('lru-cache', 'brute-force', ['cs.time-complexity']),
    ('lru-cache', 'insight', ['dsa.hash-map', 'dsa.doubly-linked-list']),
    ('lru-cache', 'optimal', ['dsa.lru-cache', 'dsa.sentinel', 'dsa.cache-eviction']),
    ('lru-cache', 'thread-safe', ['cs.mutex', 'cs.critical-section', 'sysd.race-condition']),
    ('lfu-cache', 'insight', ['dsa.lfu-cache', 'dsa.cache-eviction']),
    ('lfu-cache', 'run', ['dsa.lfu-cache']),
    ('lfu-cache', 'remove', ['dsa.lfu-cache', 'dsa.cache-eviction']),
    ('lru-cache', 'practice', ['dsa.lfu-cache']),
    ('topological-sort', 'brute-force', ['cs.time-complexity']),
    ('topological-sort', 'optimal', ['dsa.kahn', 'dsa.in-degree', 'dsa.deque']),
    ('topological-sort', 'insight', ['dsa.in-degree', 'dsa.graph-cycle-detection', 'dsa.dag']),
    ('topological-sort', 'levels', ['dsa.kahn', 'dsa.critical-path']),
    ('topological-sort', 'affected', ['dsa.bfs', 'dsa.visited-set', 'dsa.deque']),
    ('topological-sort', 'dfs', ['dsa.dfs', 'dsa.three-state-dfs', 'dsa.dfs-finish-order', 'dsa.topological-sort']),
    ('topological-sort', 'dfs-cycle', ['dsa.back-edge', 'dsa.graph-cycle-detection', 'dsa.three-state-dfs', 'dsa.dfs']),
    ('rate-limiter', 'fixed-window', ['sysd.fixed-window-counter']),
    ('rate-limiter', 'sliding-log', ['sysd.sliding-window-log', 'dsa.deque']),
    ('rate-limiter', 'token-bucket', ['sysd.token-bucket']),
    ('rate-limiter', 'gcra', ['sysd.gcra', 'sysd.tat', 'sysd.token-bucket']),
    ('rate-limiter', 'sliding-counter', ['sysd.sliding-window-counter']),
    ('rate-limiter', 'race', ['sysd.race-condition']),
    ('rate-limiter', 'concurrency', ['cs.mutex', 'cs.critical-section']),
    ('rate-limiter', 'distributed', ['sysd.atomic-operation', 'sysd.server-side-script', 'sysd.redis', 'sysd.token-bucket']),
    ('word-ladder', 'bidirectional', ['dsa.bidirectional-bfs']),
    ('serialize-tree', 'brute-force', ['dsa.preorder', 'dsa.inorder']),
    ('serialize-tree', 'insight', ['dsa.null-marker']),
    ('serialize-tree', 'optimal', ['dsa.serialize-tree', 'dsa.preorder', 'dsa.recursion']),
    ('serialize-tree', 'read-back', ['dsa.serialize-tree', 'dsa.recursion', 'dsa.null-marker']),
    ('serialize-tree', 'level-order', ['dsa.bfs', 'dsa.queue']),
    ('serialize-tree', 'bst', ['dsa.binary-search-tree', 'dsa.deque']),
    ('serialize-tree', 'n-ary', ['dsa.n-ary-tree']),
    ('word-break', 'brute-force', ['dsa.recursion', 'dsa.overlapping-subproblems']),
    ('word-break', 'memo', ['dsa.memoization', 'dsa.overlapping-subproblems']),
    ('word-break', 'insight', ['dsa.dynamic-programming']),
    ('word-break', 'optimal', ['dsa.word-break', 'dsa.dynamic-programming']),
    ('word-break', 'longest-word', ['dsa.word-break']),
    ('word-break', 'trie', ['dsa.trie']),
    ('word-break', 'all-sentences', ['dsa.memoization', 'dsa.backtracking']),
    ('intervals', 'meeting-rooms', ['dsa.meeting-rooms', 'dsa.sweep-line']),
    ('merge-k-lists', 'divide-conquer', ['dsa.divide-and-conquer']),
    ('number-of-islands', 'union-find', ['dsa.union-find']),
    ('split-array', 'insight', ['dsa.binary-search-on-answer']),
    ('web-crawler', 'multithreaded', ['cs.worker-pool']),
    ('union-find-prefix', 'product', ['dsa.product-except-self']),
    ('sd-distributed-cache', 'consistent-hashing', ['sysd.consistent-hashing']),
    ('sd-ticket-booking', 'holds', ['sysd.reservation-hold']),
    ('sd-ticket-booking', 'idempotency', ['sysd.idempotency']),
    ('sd-news-feed', 'fan-out', ['sysd.fan-out']),
    ('sd-chat', 'ordering', ['sysd.message-ordering']),
    ('sd-chat', 'presence', ['sysd.presence']),
    ('sd-typeahead', 'inverted-index', ['sysd.inverted-index', 'sysd.bm25', 'sysd.sharding']),
    ('sd-rag-assistant', 'retrieval', ['sysd.hybrid-search', 'sysd.vector-search']),
    ('lru-cache', 'thread-safe', ['cs.thread-safety', 'cs.thread']),
    ('rate-limiter', 'token-bucket', ['sysd.burst', 'sysd.lazy-refill']),
    ('rate-limiter', 'concurrency-problem', ['cs.thread', 'cs.thread-safety']),
    ('web-crawler', 'multithreaded', ['cs.thread', 'cs.thread-safety', 'dsa.queue']),
    ('topological-sort', 'optimal', ['dsa.queue']),
    ('file-system', 'locking', ['cs.deadlock']),
    ('split-array', 'insight', ['dsa.greedy']),
    ('meta-ai-round', 'optimize', ['dsa.backtracking', 'dsa.bitmask']),
    ('sd-distributed-cache', 'eviction', ['sysd.key-expiry']),
    ('sd-ticket-booking', 'holds', ['sysd.key-expiry']),
    ('sd-ticket-booking', 'idempotency', ['sysd.retry']),
    ('sd-news-feed', 'delivery', ['sysd.retry', 'cs.backoff']),
    ('sd-typeahead', 'trie-top-k', ['dsa.top-k']),
]

# Relations beyond "question uses concept": how the ideas themselves connect.
RELATIONS = [
    ('dsa.doubly-linked-list', 'specializes', 'dsa.linked-list'),
    ('dsa.lfu-cache', 'related-to', 'dsa.lru-cache'),
    ('dsa.preorder', 'specializes', 'dsa.dfs'),   # these two as in the common-algorithm-patterns lesson
    ('dsa.inorder', 'specializes', 'dsa.dfs'),
    ('dsa.binary-search-tree', 'specializes', 'dsa.binary-tree'),
    ('dsa.binary-tree', 'specializes', 'dsa.n-ary-tree'),
    ('dsa.lru-cache', 'maintains', 'dsa.cache-eviction'),
    ('dsa.kahn', 'specializes', 'dsa.topological-sort'),
    ('dsa.topological-sort', 'uses', 'dsa.dag'),
    # as in the graph-algorithms lesson
    ('dsa.three-state-dfs', 'specializes', 'dsa.dfs'),
    ('dsa.three-state-dfs', 'solves', 'dsa.graph-cycle-detection'),
    ('dsa.three-state-dfs', 'uses', 'dsa.back-edge'),
    ('dsa.dfs-finish-order', 'specializes', 'dsa.topological-sort'),
    ('dsa.dfs-finish-order', 'uses', 'dsa.dfs'),
    ('dsa.critical-path', 'uses', 'dsa.dag'),
    ('dsa.bfs', 'uses', 'dsa.deque'),   # as in the graph-algorithms lesson
    ('dsa.kahn', 'uses', 'dsa.deque'),
    ('dsa.bidirectional-bfs', 'specializes', 'dsa.bfs'),
    ('dsa.memoization', 'part-of', 'dsa.dynamic-programming'),
    ('dsa.dynamic-programming', 'solves', 'dsa.overlapping-subproblems'),
    ('dsa.memoization', 'solves', 'dsa.overlapping-subproblems'),
    ('dsa.memoization', 'uses', 'dsa.recursion'),
    ('dsa.binary-search-on-answer', 'specializes', 'dsa.binary-search'),
    ('dsa.dijkstra-with-state', 'specializes', 'dsa.dijkstra'),
    ('dsa.meeting-rooms', 'related-to', 'dsa.merge-intervals'),
    ('dsa.longest-substring-without-repeats', 'related-to', 'dsa.minimum-window-substring'),
    ('sysd.race-condition', 'related-to', 'cs.mutex'),
    ('cs.mutex', 'solves', 'sysd.race-condition'),
    ('cs.mutex', 'maintains', 'cs.critical-section'),   # these two as in the threads lesson
    ('cs.critical-section', 'solves', 'sysd.race-condition'),
    ('sysd.server-side-script', 'solves', 'sysd.race-condition'),
    # as in the rate-limiter lesson
    ('sysd.fixed-window-counter', 'prerequisite-of', 'sysd.sliding-window-log'),
    ('sysd.fixed-window-counter', 'prerequisite-of', 'sysd.sliding-window-counter'),
    ('sysd.sliding-window-log', 'uses', 'dsa.deque'),
    ('sysd.token-bucket', 'prerequisite-of', 'sysd.gcra'),
    ('sysd.tat', 'part-of', 'sysd.gcra'),
    ('sysd.tat', 'related-to', 'sysd.burst'),
    ('sysd.server-side-script', 'specializes', 'sysd.atomic-operation'),
    ('sysd.server-side-script', 'part-of', 'sysd.redis'),
    ('sysd.consistent-hashing', 'part-of', 'sysd.sharding'),
    ('sysd.bm25', 'uses', 'sysd.inverted-index'),
    ('sysd.hybrid-search', 'uses', 'sysd.inverted-index'),
    ('sysd.hybrid-search', 'uses', 'sysd.vector-search'),
    ('sysd.typeahead', 'related-to', 'sysd.rag'),
    ('cs.mutex', 'maintains', 'cs.thread-safety'),
    ('cs.thread-safety', 'related-to', 'sysd.race-condition'),
    ('cs.deadlock', 'related-to', 'cs.mutex'),
    ('dsa.bfs', 'uses', 'dsa.queue'),
    ('cs.worker-pool', 'uses', 'dsa.queue'),
    ('sysd.token-bucket', 'related-to', 'sysd.burst'),   # as in the rate-limiter lesson
    ('sysd.lazy-refill', 'part-of', 'sysd.token-bucket'),
    ('sysd.fail-open', 'part-of', 'sysd.rate-limiting'),
    ('cs.backoff', 'part-of', 'sysd.retry'),
    ('sysd.retry', 'uses', 'sysd.idempotency'),
    ('sysd.reservation-hold', 'uses', 'sysd.key-expiry'),
    ('sysd.write-policy', 'part-of', 'sysd.distributed-cache'),
    ('sysd.hot-key', 'related-to', 'sysd.consistent-hashing'),
    ('dsa.top-k', 'uses', 'dsa.min-heap'),
    ('dsa.backtracking', 'related-to', 'dsa.dfs'),
]


def glossary():
    return {key: ({'aliases': aliases} if aliases else {}) | {'markdown': text} for key, (aliases, text) in GLOSSARY.items()}


def knowledge_graph(questions):
    """The lesson's knowledgeGraph. `questions` are the scenes after the study map (scene 0), in order: the questions
    and their follow-up scenes, each with an id, a title, a short name and its steps."""
    index = {q['id']: k + 1 for k, q in enumerate(questions)}
    refs = {cid: [] for cid in CONCEPTS}
    refs[PLAN].append({'scene': 0, 'label': 'Study map'})
    for q in questions:
        if q['id'] not in QUESTION_CONCEPTS:
            continue
        main, uses = QUESTION_CONCEPTS[q['id']]
        for cid in [main, *uses]:
            refs[cid].append({'scene': index[q['id']], 'label': q['title']})
    for qid, sid, cids in STEP_CONCEPTS:
        q = next(x for x in questions if x['id'] == qid)
        step = [s[0] for s in q['steps']].index(sid)
        for cid in cids:
            refs[cid].append({'scene': index[qid], 'step': step, 'label': f"{q['short']}: {q['steps'][step][1]}"})
    concepts = []
    for cid, (label, category, key) in CONCEPTS.items():
        c = {'id': cid, 'label': label, 'category': category}
        if key:
            c['glossary'] = key
        seen, mine = set(), []
        for r in refs[cid]:
            sig = (r['scene'], r.get('step'))
            if sig not in seen:
                seen.add(sig)
                mine.append(r)
        if mine:
            c['refs'] = mine
        concepts.append(c)
    relations, seen = [], set()

    def rel(source, type_, target, description=None):
        if (source, type_, target) in seen or source == target:
            return
        seen.add((source, type_, target))
        relations.append({'source': source, 'target': target, 'type': type_} | ({'description': description} if description else {}))
    by_main = {}
    for q in questions:
        if q['id'] not in QUESTION_CONCEPTS:
            continue
        main, uses = QUESTION_CONCEPTS[q['id']]
        by_main.setdefault(q['id'], main)
        rel(main, 'part-of', PLAN, f"Scene {index[q['id']]} of the study plan, the follow-up to {q['after']}" if 'after' in q
            else f"Question {index[q['id']]} of the study plan ({q['tier']} tier)")
        for cid in uses:
            rel(main, 'uses', cid)
    for q in questions:
        for b in q.get('builds_on', []):
            if b in by_main and q['id'] in by_main:
                rel(by_main[b], 'prerequisite-of', by_main[q['id']], f"{questions[index[b] - 1]['short']} comes before {q['short']}")
    for s, t, o in RELATIONS:
        rel(s, t, o)
    return {'mainConcept': PLAN, 'concepts': concepts, 'relations': relations}
