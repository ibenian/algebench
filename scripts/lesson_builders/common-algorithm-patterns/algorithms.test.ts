import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as mathjs from 'mathjs';
import {create,all} from 'mathjs';
import {arrayAt,arrayCount} from '../../../src/array-operations.js';
import {execTree} from '../../../src/exec-tree.ts';
import {
    prefixSumTrace,twoPointersTrace,slidingWindowTrace,fastSlowTrace,fastSlowProofTrace,rhoShape,monotonicStackTrace,rotatedSearchTrace,mergeIntervalsTrace,intervalLanes,houseRobberTrace,kadaneTrace,lcsTrace,topKTrace,trieTrace,trieSearchTrace,linkedListTrace,treeTraversalTrace,islandsTrace,powerTrace,fibTrace,powerMemoTrace,fibMemoTrace,subsetsTrace,topoTrace,topoDfsTrace,twoSumTrace,subarraySumTrace,
    monotonicQueueTrace,greedyTrace,bitsTrace,unionFindTrace,kmpTrace,
    MONOTONIC_QUEUE_SOURCE,GREEDY_SOURCE,BITS_SOURCE,UNION_FIND_SOURCE,KMP_SOURCE,
    PREFIX_SOURCE,TWO_POINTERS_SOURCE,SLIDING_WINDOW_SOURCE,FAST_SLOW_SOURCE,MONOTONIC_STACK_SOURCE,ROTATED_SEARCH_SOURCE,MERGE_INTERVALS_SOURCE,HOUSE_ROBBER_SOURCE,KADANE_SOURCE,LCS_SOURCE,TOP_K_SOURCE,TRIE_SOURCE,LINKED_LIST_SOURCE,TREE_TRAVERSAL_SOURCE,ISLANDS_SOURCE,RECURSION_SOURCE,SUBSETS_SOURCE,TOPO_SOURCE,HASH_MAP_SOURCE,
} from './algorithms.js';
import type {Frame} from './algorithms.js';
import {PATTERN_INPUTS as IN} from './inputs.js';

// expr.ts reads the browser's math.js global at import time.
const g=globalThis as unknown as {math:typeof mathjs;window:typeof globalThis};
g.math=mathjs;g.window??=globalThis;
const {_JS_ONLY_RE,_normalizeSingleQuotes}=await import('/expr.js') as {_JS_ONLY_RE:RegExp;_normalizeSingleQuotes:(s:string)=>string};
const last=(trace:Frame[])=>trace.at(-1)!;

test('prefix sums answer each range query',()=>{
 const trace=prefixSumTrace(IN.prefix.nums,IN.prefix.queries);
 assert.deepEqual(last(trace).prefix,[0,3,4,8,9,14,23,25,31]);
 assert.deepEqual(trace.filter(f=>f.line===8).map(f=>f.answer),IN.prefix.queries.map(([i,j])=>IN.prefix.nums.slice(i,j+1).reduce((s,x)=>s+x,0)));
});
test('two pointers: total always equals the pair it was computed from, even after a pointer moves',()=>{
 const {nums,target}=IN.twoPointers;
 for(const f of twoPointersTrace(nums,target))if(f.hasTotal)assert.equal(f.total,nums[f.sumL as number]!+nums[f.sumR as number]!);
 assert.ok(twoPointersTrace(nums,target).some(f=>f.hasTotal&&(f.sumL!==f.left||f.sumR!==f.right)),'the example has steps where a pointer moved after the sum');
});
test('two pointers find the pair and report a miss',()=>{
 const hit=last(twoPointersTrace(IN.twoPointers.nums,IN.twoPointers.target));
 assert.equal(hit.found,1);assert.equal(IN.twoPointers.nums[hit.left as number]!+IN.twoPointers.nums[hit.right as number]!,IN.twoPointers.target);
 const miss=last(twoPointersTrace([1,2,4],100));assert.equal(miss.found,0);assert.equal(miss.line,11);
});
test('sliding window tracks the best fixed-size window',()=>{
 const {nums,k}=IN.slidingWindow,done=last(slidingWindowTrace(nums,k));
 const sums=nums.slice(0,nums.length-k+1).map((_,i)=>nums.slice(i,i+k).reduce((s,x)=>s+x,0));
 assert.equal(done.best,Math.max(...sums));assert.equal(done.left,sums.indexOf(Math.max(...sums)));
});
test('sliding window: the line-6 comparison uses best before the update',()=>{
 const {nums,k}=IN.slidingWindow,trace=slidingWindowTrace(nums,k);
 for(const f of trace.filter(f=>f.line===6)){
  assert.equal(f.improved,(f.window as number)>(f.prevBest as number)?1:0);
  assert.equal(f.best,Math.max(f.prevBest as number,f.window as number));
 }
 assert.ok(trace.every(f=>f.line===6||(f.prevBest===-1&&f.improved===0)));
 assert.ok(trace.some(f=>f.line===6&&f.improved)&&trace.some(f=>f.line===6&&!f.improved),'the example shows both outcomes');
});
test('sliding window: the recorded update always reproduces the shown window',()=>{
 const {nums,k}=IN.slidingWindow;
 for(const f of slidingWindowTrace(nums,k)){
  if((f.wOld as number)<0){if(f.line<=3)assert.equal(f.window,nums.slice(0,k).reduce((a,b)=>a+b,0));continue;}
  const r=f.wRight as number;
  assert.equal(f.wIn,nums[r]);assert.equal(f.wOut,nums[r-k]);
  assert.equal(f.window,(f.wOld as number)+(f.wIn as number)-(f.wOut as number));
 }
});
test('Floyd finds the duplicate',()=>{
 assert.equal(last(fastSlowTrace(IN.fastSlow.nums)).slow,1);
 assert.equal(last(fastSlowTrace([1,3,4,2,2])).slow,2);
 assert.equal(last(fastSlowTrace([3,1,3,4,2])).slow,3);
});
test('monotonic stack gives days until warmer',()=>{
 assert.deepEqual(last(monotonicStackTrace(IN.monotonic.temps)).answer,[1,1,4,2,1,1,0,0]);
 for(const f of monotonicStackTrace(IN.monotonic.temps)){
  const temps=(f.stack as number[]).map(i=>IN.monotonic.temps[i]!);
  assert.ok(temps.every((t,i)=>i===0||temps[i-1]!>=t),'stack temperatures never increase bottom to top');
 }
});
test('rotated search finds every element and rejects absent targets',()=>{
 const {nums}=IN.rotated;
 nums.forEach((x,i)=>assert.equal(last(rotatedSearchTrace(nums,x)).found,i));
 assert.equal(last(rotatedSearchTrace(nums,4)).found,-1);
 const used=new Set(rotatedSearchTrace(nums,IN.rotated.target).map(f=>f.line));
 assert.ok(used.has(13)&&used.has(8),'the example exercises both sorted-half branches');
});
test('merge intervals',()=>{
 const done=last(mergeIntervalsTrace(IN.intervals.input));
 assert.deepEqual([done.mStarts,done.mEnds],[[1,8,15],[6,12,18]]);
 const touching=last(mergeIntervalsTrace([[1,4],[4,5]]));assert.deepEqual([touching.mStarts,touching.mEnds],[[1],[5]]);
});
test('each interval keeps one lane through the sort, and lane-mates never overlap',()=>{
 const input=IN.intervals.input,lanes=intervalLanes(input);
 for(let a=0;a<input.length;a++)for(let b=a+1;b<input.length;b++)
  if(lanes[a]===lanes[b])assert.ok(input[a]![1]<input[b]![0]||input[b]![1]<input[a]![0],`lane ${lanes[a]} holds overlapping ${input[a]} and ${input[b]}`);
 const laneOf=new Map(input.map((iv,i)=>[iv.join(','),lanes[i]]));
 for(const f of mergeIntervalsTrace(input)){
  const starts=f.starts as number[],ends=f.ends as number[],fl=f.lanes as number[];
  starts.forEach((s,i)=>assert.equal(fl[i],laneOf.get(`${s},${ends[i]}`),'an interval keeps its lane in every step'));
 }
});
test('merge intervals: the overlap check compares start with the last end before extending it',()=>{
 const trace=mergeIntervalsTrace(IN.intervals.input);
 for(const f of trace.filter(f=>f.line===5)){
  const k=f.k as number,start=(f.starts as number[])[k]!;
  assert.equal(f.cmpStart,start);
  if(f.cmp===-1)assert.equal(f.m,0);
  else assert.equal(f.cmp,start<=(f.cmpEnd as number)?1:0);
 }
 assert.deepEqual([...new Set(trace.filter(f=>f.line===5).map(f=>f.cmp))].sort(),[-1,0,1],'the example shows empty, overlap and no overlap');
});
test('house robber',()=>{
 assert.equal((last(houseRobberTrace(IN.dp.houses)).dp as number[]).at(-1),15);
 assert.equal((last(houseRobberTrace([2,1,1,2])).dp as number[]).at(-1),4);
});
test('kadane finds the maximum subarray sum and its range',()=>{
 const brute=(a:number[])=>{let m=-Infinity;for(let i=0;i<a.length;i++)for(let j=i;j<a.length;j++)m=Math.max(m,a.slice(i,j+1).reduce((x,y)=>x+y,0));return m;};
 for(const nums of [IN.kadane.nums,[-3,-1,-2],[5],[2,-1,2,-1,2],[1,-5,3]]){
  const f=last(kadaneTrace(nums));
  assert.equal(f.best,brute(nums));
  assert.equal(nums.slice(f.bs as number,(f.be as number)+1).reduce((x,y)=>x+y,0),f.best);
 }
 assert.equal(last(kadaneTrace(IN.kadane.nums)).best,6);
});
test('LCS fills the table and finds the longest common subsequence length',()=>{
 const brute=(a:string,b:string):number=>!a||!b?0:a[0]===b[0]?1+brute(a.slice(1),b.slice(1)):Math.max(brute(a.slice(1),b),brute(a,b.slice(1)));
 for(const [a,b] of [[IN.lcs.a,IN.lcs.b],['abcde','ace'],['abc','def'],['aaaa','aa']] as [string,string][]){
  const f=last(lcsTrace(a,b));
  assert.equal((f[`r${b.length}`] as number[])[a.length],brute(a,b));
  for(let i=0;i<=b.length;i++)for(let j=0;j<=a.length;j++)assert.equal((f[`r${i}`] as number[])[j],brute(a.slice(0,j),b.slice(0,i)));
 }
});
test('top-k keeps a valid min-heap of the k largest and answers the k-th largest',()=>{
 const isHeap=(h:number[])=>h.every((x,i)=>i===0||h[(i-1)>>1]!<=x);
 for(const [nums,k] of [[IN.topK.nums,IN.topK.k],[[3,2,1,5,6,4],2],[[3,2,3,1,2,4,5,5,6],4],[[1],1]] as [number[],number][]){
  const trace=topKTrace(nums,k),f=last(trace);
  assert.equal((f.heap as number[])[0],[...nums].sort((x,y)=>y-x)[k-1]);
  assert.deepEqual([...(f.heap as number[])].sort((x,y)=>x-y),[...nums].sort((x,y)=>y-x).slice(0,k).sort((x,y)=>x-y));
  // Between sifts (no slots under comparison) the heap rule holds and the heap never exceeds k after line 8.
  for(const fr of trace){if(fr.a===-1)assert.ok(isHeap(fr.heap as number[]),`heap rule at line ${fr.line}`);if(fr.line===5)assert.ok((fr.heap as number[]).length<=k);}
  assert.ok((f.dropped as number[]).every(d=>d<=(f.heap as number[])[0]!));
 }
});
test('trie shares prefixes, marks word ends, and answers starts_with',()=>{
 const {words,queries}=IN.trie,{trace,nodes}=trieTrace(words,queries),f=last(trace);
 // One node per distinct prefix, plus the root.
 assert.equal(nodes.length,new Set(words.flatMap(w=>[...w].map((_,i)=>w.slice(0,i+1)))).size+1);
 const spell=(i:number):string=>i<=0?'':spell(nodes[i]!.parent)+nodes[i]!.ch;
 assert.deepEqual(new Set((f.ends as number[]).flatMap((e,i)=>e?[spell(i)]:[])),new Set(words));
 // Each query's answer is recorded on its return line, and matches a direct check.
 const answers=trace.filter(fr=>fr.line===21||(fr.line===23&&fr.status==='Running')).map(fr=>fr.result);
 assert.deepEqual(answers,queries.map(q=>words.some(w=>w.startsWith(q))?'True':'False'));
 // Nodes appear in index order, and the walk is always a root path.
 for(const fr of trace){
  assert.ok((fr.count as number)>=1&&(fr.cur as number)<(fr.count as number));
  const on=(fr.onPath as number[]).flatMap((x,i)=>x?[i]:[]);
  for(const i of on)assert.ok(i===0||on.includes(nodes[i]!.parent));
 }
});
test('linked list reversal flips every next pointer and returns the old tail',()=>{
 for(const values of [IN.linkedList.values,[7],[4,9]]){
  const trace=linkedListTrace(values),f=last(trace),n=values.length;
  assert.equal(f.head,n-1,'the old tail is the new head');
  assert.deepEqual(f.next,values.map((_,i)=>i-1),'each node points at the one before it');
  assert.equal(f.fromPrev,[...values].reverse().concat([]).map(String).join(' → ')+' → None');
  // Between steps (not mid-flip, where curr already points into the reversed part) the two lists split the nodes.
  for(const fr of trace)if([8,9,10,13].includes(fr.line as number)||fr.status==='Done'){
   const count=(s:string)=>s==='None'?0:s.split(' → ').length-1;
   assert.equal(count(fr.fromPrev as string)+count(fr.fromCurr as string),n,`frame at line ${fr.line}`);
  }
 }
});
test('tree traversals visit every node once, in the textbook orders',()=>{
 const {values,parents,sides}=IN.tree;
 const out=(o:'preorder'|'inorder'|'postorder'|'level')=>last(treeTraversalTrace(o,values,parents,sides)).out;
 assert.deepEqual(out('preorder'),[8,4,2,1,3,6,12,10,14]);
 assert.deepEqual(out('inorder'),[1,2,3,4,6,8,10,12,14],'inorder reads a BST sorted');
 assert.deepEqual(out('postorder'),[1,3,2,6,4,10,14,12,8]);
 assert.deepEqual(out('level'),[8,4,12,2,6,10,14,1,3]);
 // The execution tree reads the recursion off calls: one call per node, each under its parent, at every order.
 for(const o of ['preorder','inorder','postorder'] as const){
  const run=treeTraversalTrace(o,values,parents,sides),tree=execTree(TREE_TRAVERSAL_SOURCE,run as never,run.length-1);
  assert.equal(tree.calls,values.length,o);
  for(const f of run)assert.equal((f.calls as number[]).length,Math.max(0,(f.stack as number[]).length-1),o);
 }
 for(const o of ['preorder','inorder','postorder'] as const)for(const f of treeTraversalTrace(o,values,parents,sides)){
  // The call stack is always a root-to-node path.
  const st=f.stack as number[];
  st.forEach((i,k)=>assert.equal(k===0?parents[i]:st[k-1],parents[i]));
  if((f.cur as number)>=0&&f.status==='Running')assert.equal(st.at(-1),f.cur,`${o}: the node the code is at tops the stack`);
 }
});
test('islands: counts the groups and labels every land cell with its group',()=>{
 const grid=IN.islands.grid,cols=grid[0]!.length,trace=islandsTrace(grid),f=last(trace);
 assert.equal(f.count,5);
 // Every land cell is visited exactly once, into an island whose cells are all joined; water never is.
 const land=grid.flat().map((x,i)=>x===1?i:-1).filter(i=>i>=0),isl=f.island as number[];
 assert.ok(land.every(i=>isl[i]!>0)&&grid.flat().every((x,i)=>x===1||isl[i]===0));
 for(const i of land){const p=(f.from as number[])[i]!;if(p>=0){assert.equal(isl[p],isl[i]);assert.equal(Math.abs(Math.floor(p/cols)-Math.floor(i/cols))+Math.abs(p%cols-i%cols),1,'reached from a neighbour');}}
 assert.equal(new Set(land.map(i=>isl[i])).size,5);
 assert.ok((f.cells as number[]).every(x=>x===0),'dfs marks all land visited by overwriting it');
 assert.deepEqual(f.grid,grid.map(r=>r.map(()=>0)),'grid is the 2D grid the code indexes, grid[r][c]');
 // A 1×1 island and an all-water grid.
 assert.equal(last(islandsTrace([[1]])).count,1);assert.equal(last(islandsTrace([[0,0],[0,0]])).count,0);
});
test('backtracking: the call stack holds each waiting call\'s start',()=>{
 const {trace}=subsetsTrace([1,2,3]);
 assert.deepEqual(trace[0]!.frames,[],'before the first call');
 assert.deepEqual(trace[1]!.frames,[0],'backtrack(0)');
 assert.equal(Math.max(...trace.map(fr=>(fr.frames as number[]).length)),4,'one call per number, and the first');
 assert.ok(trace.some(fr=>(fr.frames as number[]).join()==='0,1,2,3'),'going deepest');
 assert.deepEqual(last(trace).frames,[],'all returned');
 for(const fr of trace)assert.equal((fr.frames as number[]).length,(fr.stack as number[]).reduce((a,b)=>a+b,0),'as many as are waiting');
});

test('recursion: a memo saves nothing on a chain, and a subtree on a branching tree',()=>{
 const plain=powerTrace(2,13),p=powerMemoTrace(2,13);
 assert.equal(p.hits,0,'no n comes twice');
 assert.deepEqual(p.parents,plain.parents,'the same calls');
 assert.equal((last(p.trace).text as string[])[0],'power(2, 13) = 8192');
 assert.equal(last(p.trace).memo,'{1: 2, 3: 8, 6: 64, 13: 8192}');
 const f=fibMemoTrace(4),g=last(f.trace),texts=g.text as string[];
 assert.equal(f.parents.length,7,'against 9 without');
 assert.equal(f.hits,1);
 assert.equal(texts[0],'fib(4) = 3');
 assert.deepEqual(texts.filter(t=>t.includes('(memo)')),['fib(2) = 1 (memo)'],'the second fib(2) ends at the memo');
 assert.equal((g.hit as number[]).reduce((a,b)=>a+b,0),1);
 assert.equal(fibMemoTrace(10).parents.length,19);assert.equal(fibTrace(10).parents.length,177);
 // Each line it stops on is in the function it means.
 const lines=RECURSION_SOURCE.split('\n');
 assert.ok(p.trace.every(fr=>fr.line>=10&&fr.line<=19));
 assert.ok(f.trace.every(fr=>fr.line>=27&&fr.line<=32));
 assert.ok(lines[30]!.includes('memo[n] = fib_memo('));assert.ok(fibTrace(4).trace.every(fr=>lines[fr.line-1]!.startsWith('    ')&&fr.line>=22&&fr.line<=24));
 for(const run of [p,f])for(const fr of run.trace){
  const on=(fr.stack as number[]).flatMap((x,i)=>x?[i]:[]);
  on.forEach((i,k)=>assert.equal(k===0?-1:on[k-1],run.parents[i]));
 }
});

test('recursion: fast power halves n each call; naive fib branches and repeats work',()=>{
 const p=powerTrace(2,13),f=last(p.trace);
 assert.equal(p.parents.length,5,'13, 6, 3, 1, 0');
 assert.deepEqual(p.parents,[-1,0,1,2,3],'a chain: each call makes one smaller call');
 assert.equal((f.text as string[])[0],'power(2, 13) = 8192');
 assert.ok((f.done as number[]).every(d=>d===1));
 // The deepest moment: four recursive calls wait on line 4 (the first call came from outside the code).
 assert.equal(Math.max(...p.trace.map(fr=>(fr.calls as number[]).length)),4);
 assert.ok(p.trace.every(fr=>(fr.calls as number[]).every(l=>l===4)));assert.deepEqual(f.calls,[]);
 const q=fibTrace(4),g=last(q.trace),texts=g.text as string[];
 assert.equal(texts[0],'fib(4) = 3');
 assert.equal(q.parents.length,9,'fib(4) makes 9 calls');
 assert.equal(texts.filter(t=>t.startsWith('fib(2)')).length,2,'fib(2) is solved twice');
 // While running, the waiting calls are a path from the first call.
 for(const run of [p,q])for(const fr of run.trace){
  const on=(fr.stack as number[]).flatMap((x,i)=>x?[i]:[]);
  on.forEach((i,k)=>assert.equal(k===0?-1:on[k-1],run.parents[i]));
 }
});
test('backtracking records every subset once, and the path is undone after each choice',()=>{
 const {trace,parents}=subsetsTrace([1,2,3]),f=last(trace),texts=f.text as string[];
 assert.equal(f.out,8);assert.equal(parents.length,8,'one call per subset');
 assert.deepEqual([...texts].sort(),['[1, 2, 3]','[1, 2]','[1, 3]','[1]','[2, 3]','[2]','[3]','[]']);
 assert.deepEqual(f.path,[],'every choice was undone');
 // Each frame's waiting calls: the first made from line 11, every deeper one from line 8, one per waiting call.
 for(const fr of trace){const c=fr.calls as number[],w=(fr.stack as number[]).reduce((a,b)=>a+b,0);assert.equal(c.length,w);c.forEach((l,k)=>assert.equal(l,k===0?11:8));}
 assert.deepEqual(f.calls,[],'every call has returned');
 assert.deepEqual(f.outText,texts,'out holds each call\'s subset, in call order');
 // Each child's path is its parent's path plus one larger number.
 parents.forEach((p,k)=>{if(p<0)return;const a=JSON.parse(texts[p]!),b=JSON.parse(texts[k]!);assert.deepEqual(b.slice(0,-1),a);assert.ok(a.length===0||b.at(-1)>a.at(-1));});
 assert.equal(subsetsTrace([]).trace.at(-1)!.out,1,'the empty list has one subset');
});
test('topological sort orders every course after its prerequisites, and a cycle returns nothing',()=>{
 const pre:[number,number][]=[[1,0],[2,0],[3,1],[3,2],[4,2],[5,3],[5,4]];
 const {trace,graph}=topoTrace(6,pre),f=last(trace),order=f.order as number[];
 assert.equal(order.length,6);assert.equal(f.result,JSON.stringify(order).replace(/,/g,', '));
 for(const [c,p] of pre)assert.ok(order.indexOf(p)<order.indexOf(c),`${p} before ${c}`);
 assert.deepEqual(f.indeg,[0,0,0,0,0,0]);assert.deepEqual(f.queue,[]);
 assert.deepEqual(f.seen,graph.map(g=>g.length),'every edge relaxed once');
 // A course in the queue has nothing left to wait for.
 for(const fr of trace)for(const q of fr.queue as number[])assert.equal((fr.indeg as number[])[q],0);
 const cyc=last(topoTrace(3,[[1,0],[2,1],[1,2]]).trace);
 assert.equal(cyc.result,'[]');assert.deepEqual(cyc.order,[0],'1 and 2 wait on each other');
});
test('topological sort by DFS reverses the post-order, with no in-degrees, and finds a cycle on the path',()=>{
 const pre:[number,number][]=[[1,0],[2,0],[3,1],[3,2],[4,2],[5,3],[5,4]];
 const {trace}=topoDfsTrace(6,pre),f=last(trace),order=JSON.parse(f.result as string) as number[];
 assert.equal(order.length,6);
 for(const [c,p] of pre)assert.ok(order.indexOf(p)<order.indexOf(c),`${p} before ${c}`);
 assert.deepEqual([...(f.order as number[])].reverse(),order);assert.deepEqual(f.state,[2,2,2,2,2,2]);
 assert.deepEqual(f.calls,[],'every dfs call returned');
 // The call stack holds one course per waiting call, with the running course on top.
 for(const t of trace){const stack=t.stack as number[];assert.equal(stack.length,(t.calls as number[]).length);assert.equal(stack.at(-1)??-1,t.node);}
 // A course is appended only after everything that depends on it.
 for(const [c,p] of pre)assert.ok((f.order as number[]).indexOf(c)<(f.order as number[]).indexOf(p));
 // The waiting calls match the courses on the path (state 1), one each.
 for(const fr of trace)assert.ok((fr.calls as number[]).length>=(fr.state as number[]).filter(x=>x===1).length);
 assert.equal(last(topoDfsTrace(3,[[1,0],[2,1],[1,2]]).trace).result,'[]');
});
test('two sum with a dict finds the pair in one pass; subarray sum counts by earlier prefixes',()=>{
 const t=twoSumTrace([4,11,7,2,15,5],9),f=last(t);
 assert.equal(f.result,'[2, 3]');assert.deepEqual(f.keys,[4,11,7],'the hit returns before 2 is stored');
 // Brute force agrees on every small case, and each number is looked up once.
 const brute=(a:number[],t:number)=>{for(let j=0;j<a.length;j++)for(let i=0;i<j;i++)if(a[i]!+a[j]! === t)return `[${i}, ${j}]`;return '[]';};
 for(const [a,tg] of [[[3,3],6],[[1,2,3],7],[[5,1,4,2],6],[[2,7,11,15],9]] as [number[],number][])assert.equal(last(twoSumTrace(a,tg)).result,brute(a,tg));
 const s=subarraySumTrace([1,2,-2,2,1],3),g=last(s);
 assert.equal(g.subarrayCount,4);assert.deepEqual(g.keys,[0,1,3,4]);assert.deepEqual(g.vals,[1,2,2,1],'a negative number brings a running sum back, so its count passes 1');
 const count=(a:number[],k:number)=>{let c=0;for(let i=0;i<a.length;i++){let x=0;for(let j=i;j<a.length;j++){x+=a[j]!;if(x===k)c++;}}return c;};
 for(const [a,k] of [[[1,1,1],2],[[1,-1,0],0],[[3,4,7,2,-3,1,4,2],7]] as [number[],number][])assert.equal(last(subarraySumTrace(a,k)).subarrayCount,count(a,k));
});
test('monotonic queue gives every window maximum and keeps the deque decreasing',()=>{
 const {nums,k}=IN.monoQueue,trace=monotonicQueueTrace(nums,k);
 assert.deepEqual(last(trace).out,nums.slice(0,nums.length-k+1).map((_,i)=>Math.max(...nums.slice(i,i+k))));
 for(const f of trace){const vals=(f.dq as number[]).map(i=>nums[i]!);assert.ok(vals.every((x,i)=>i===0||vals[i-1]!>x));}
 assert.equal(trace[0]!.front,-1);
});
test('monotonic queue shows every condition evaluation, with the cells line 6 reads',()=>{
 const {nums,k}=IN.monoQueue,trace=monotonicQueueTrace(nums,k);
 const rows={6:'cond_w',9:'cond_e',11:'cond_f'} as Record<number,string>;
 for(const f of trace){
  const row=rows[f.line];
  if(row)assert.match((f as Record<string,unknown>)[row] as string,/→ (True|False)$/);
  if(f.line===6&&(f.back as number)>=0)assert.equal((f.cond_w as string).endsWith('True'),nums[f.back as number]!<=(f.x as number));
  if(f.line!==6)assert.equal(f.back,-1);
 }
 assert.equal(trace.filter(f=>f.line===11).length,nums.length,'the full-window check runs once per index, false ones included');
});
test('greedy jump game',()=>{
 assert.equal(last(greedyTrace(IN.greedy.nums)).ok,0);
 assert.equal(last(greedyTrace([2,3,1,1,4])).ok,1);
});
test('XOR leaves the single number, and bits match the values',()=>{
 const trace=bitsTrace(IN.bits.nums);
 assert.equal(last(trace).result,4);
 for(const f of trace)assert.equal(parseInt((f.rBits as number[]).join(''),2),f.result);
});
test('bits: on each XOR step, result = before XOR x, bit by bit',()=>{
 for(const f of bitsTrace(IN.bits.nums)){
  const b=f.bBits as number[],x=f.xBits as number[],r=f.rBits as number[];
  if(f.line===4)assert.deepEqual(r,b.map((bit,i)=>bit^x[i]!));
  else assert.deepEqual(r,b,'before equals result outside the XOR step');
 }
});
test('KMP shows every while/if evaluation, false ones included, with the cells it compared',()=>{
 const {text,pattern}=IN.kmp,P=[...pattern],Tx=[...text],trace=kmpTrace(text,pattern);
 const rows={4:'cond_bw',6:'cond_bi',14:'cond_sw',16:'cond_si',18:'cond_sm'} as Record<number,string>;
 for(const f of trace){
  const row=rows[f.line];
  if(row)assert.match(f[row] as string,/→ (True|False)$/,`line ${f.line} shows its result`);
  if(f.line===6||f.line===16){
   const left=f.line===6?P[f.cmpA as number]:Tx[f.cmpT as number];
   assert.equal((f[row!] as string).endsWith('True'),left===P[f.cmpB as number]);
  } else if(!row)assert.ok(f.cmpT===-1&&f.cmpA===-1&&f.cmpB===-1,`no cells compared on line ${f.line}`);
 }
 for(const line of [4,14,18])assert.ok(trace.some(f=>f.line===line&&(f[rows[line]!] as string).endsWith('False')),`line ${line} records a False evaluation`);
 assert.deepEqual(last(trace).hits,[0,9,12]);
});
test('union-find counts components',()=>{
 const done=last(unionFindTrace(IN.unionFind.n,IN.unionFind.edges));
 assert.equal(done.count,2);
 const parent=done.parent as number[],root=(x:number):number=>parent[x]===x?x:root(parent[x]!);
 assert.equal(new Set(parent.map((_,i)=>root(i))).size,2);
});
test('KMP finds every occurrence, including overlaps, and builds lps',()=>{
 const naive=(t:string,p:string)=>[...t].map((_,i)=>i).filter(i=>t.startsWith(p,i));
 const {text,pattern}=IN.kmp;
 assert.deepEqual(last(kmpTrace(text,pattern)).hits,naive(text,pattern));
 assert.deepEqual(last(kmpTrace('aaaa','aa')).hits,[0,1,2]);
 assert.deepEqual(last(kmpTrace('abcabd','abcabd')).lps,[0,0,0,1,2,0]);
 for(const f of kmpTrace(text,pattern))if((f.lo as number)>=0)assert.equal(text.slice(f.lo as number,(f.hi as number)+1),pattern.slice(0,(f.hi as number)-(f.lo as number)+1));
});
test('trie search finds whole words only, over the finished trie',()=>{
 const {words,searches}=IN.trie,trace=trieSearchTrace(words,searches),{nodes}=trieTrace(words,[]);
 const answers=trace.filter(fr=>fr.status==='Running'&&(fr.line===29||fr.line===31)).map(fr=>fr.result);
 assert.deepEqual(answers,searches.map(q=>words.includes(q)?'True':'False'));
 // A prefix that is not a word is the case search exists for.
 assert.ok(searches.some(q=>!words.includes(q)&&words.some(w=>w.startsWith(q))));
 for(const fr of trace)assert.equal(fr.count,nodes.length);
});
test('every trace frame has the same keys and ends Done',()=>{
 for(const trace of [prefixSumTrace(IN.prefix.nums,IN.prefix.queries),twoPointersTrace(IN.twoPointers.nums,IN.twoPointers.target),
  slidingWindowTrace(IN.slidingWindow.nums,IN.slidingWindow.k),fastSlowTrace(IN.fastSlow.nums),monotonicStackTrace(IN.monotonic.temps),
  rotatedSearchTrace(IN.rotated.nums,IN.rotated.target),mergeIntervalsTrace(IN.intervals.input),houseRobberTrace(IN.dp.houses),kadaneTrace(IN.kadane.nums),lcsTrace(IN.lcs.a,IN.lcs.b),topKTrace(IN.topK.nums,IN.topK.k),trieTrace(IN.trie.words,IN.trie.queries).trace,trieSearchTrace(IN.trie.words,IN.trie.searches),linkedListTrace(IN.linkedList.values),...(['preorder','inorder','postorder','level'] as const).map(o=>treeTraversalTrace(o,IN.tree.values,IN.tree.parents,IN.tree.sides)),islandsTrace(IN.islands.grid),powerTrace(IN.recursion.x,IN.recursion.n).trace,fibTrace(IN.recursion.fib).trace,subsetsTrace(IN.subsets.nums).trace,topoTrace(IN.topo.n,IN.topo.prerequisites).trace,topoDfsTrace(IN.topo.n,IN.topo.prerequisites).trace,twoSumTrace(IN.hashMap.nums,IN.hashMap.target),subarraySumTrace(IN.hashMap.sums,IN.hashMap.sumTarget),
  monotonicQueueTrace(IN.monoQueue.nums,IN.monoQueue.k),greedyTrace(IN.greedy.nums),bitsTrace(IN.bits.nums),
  unionFindTrace(IN.unionFind.n,IN.unionFind.edges),kmpTrace(IN.kmp.text,IN.kmp.pattern)]){
  const keys=Object.keys(trace[0]!).sort();
  for(const f of trace)assert.deepEqual(Object.keys(f).sort(),keys);
  assert.equal(last(trace).status,'Done');assert.ok(trace.slice(0,-1).every(f=>f.status==='Running'));
 }
});

// The run step's code reference: its own when a prep step opens the scene, else the scene's.
const runRef=(scene:{codeRef:any;steps:{id:string;codeRef?:any}[]})=>scene.steps.find(s=>s.id==='run')?.codeRef??scene.codeRef;

test('draft lesson is in sync with the traces and every bound expression evaluates',()=>{
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const expected:Record<string,[string,Frame[]]>={
  'prefix-sum':[PREFIX_SOURCE,prefixSumTrace(IN.prefix.nums,IN.prefix.queries)],
  'two-pointers':[TWO_POINTERS_SOURCE,twoPointersTrace(IN.twoPointers.nums,IN.twoPointers.target)],
  'sliding-window':[SLIDING_WINDOW_SOURCE,slidingWindowTrace(IN.slidingWindow.nums,IN.slidingWindow.k)],
  'fast-slow':[FAST_SLOW_SOURCE,fastSlowTrace(IN.fastSlow.nums)],
  'monotonic-stack':[MONOTONIC_STACK_SOURCE,monotonicStackTrace(IN.monotonic.temps)],
  'rotated-search':[ROTATED_SEARCH_SOURCE,rotatedSearchTrace(IN.rotated.nums,IN.rotated.target)],
  'merge-intervals':[MERGE_INTERVALS_SOURCE,mergeIntervalsTrace(IN.intervals.input)],
  'dynamic-programming':[HOUSE_ROBBER_SOURCE,houseRobberTrace(IN.dp.houses)],
  'kadane':[KADANE_SOURCE,kadaneTrace(IN.kadane.nums)],
  'dp-2d':[LCS_SOURCE,lcsTrace(IN.lcs.a,IN.lcs.b)],
  'top-k':[TOP_K_SOURCE,topKTrace(IN.topK.nums,IN.topK.k)],
  'trie':[TRIE_SOURCE,trieTrace(IN.trie.words,IN.trie.queries).trace],
  'linked-list-reversal':[LINKED_LIST_SOURCE,linkedListTrace(IN.linkedList.values)],
  'tree-traversal':[TREE_TRAVERSAL_SOURCE,treeTraversalTrace('preorder',IN.tree.values,IN.tree.parents,IN.tree.sides)],
  'matrix-traversal':[ISLANDS_SOURCE,islandsTrace(IN.islands.grid)],
  'recursion':[RECURSION_SOURCE,powerTrace(IN.recursion.x,IN.recursion.n).trace],
  'backtracking':[SUBSETS_SOURCE,subsetsTrace(IN.subsets.nums).trace],
  'topological-sort':[TOPO_SOURCE,topoDfsTrace(IN.topo.n,IN.topo.prerequisites).trace],
  'hash-map':[HASH_MAP_SOURCE,twoSumTrace(IN.hashMap.nums,IN.hashMap.target)],
  'monotonic-queue':[MONOTONIC_QUEUE_SOURCE,monotonicQueueTrace(IN.monoQueue.nums,IN.monoQueue.k)],
  'greedy':[GREEDY_SOURCE,greedyTrace(IN.greedy.nums)],
  'bit-manipulation':[BITS_SOURCE,bitsTrace(IN.bits.nums)],
  'union-find':[UNION_FIND_SOURCE,unionFindTrace(IN.unionFind.n,IN.unionFind.edges)],
  'string-matching':[KMP_SOURCE,kmpTrace(IN.kmp.text,IN.kmp.pattern)],
 };
 const raw=create(all!); // The math.js package supplies its full factory map.
 raw.import({arrayAt,arrayCount,concat:(...v:unknown[])=>v.join('')},{override:true});
 // Evaluate as the app does: single-quoted strings keep their contents literally.
 const math={evaluate:(expr:string,scope:Record<string,unknown>)=>raw.evaluate(_normalizeSingleQuotes(expr),scope)};
 const animated=lesson.scenes.filter((s:{data?:{trace?:unknown}})=>s.data?.trace);
 assert.deepEqual(animated.map((s:{id:string})=>s.id).sort(),Object.keys(expected).sort());
 for(const scene of animated){
  const [source,trace]=expected[scene.id]!,file=lesson.codeFiles.find((f:{id:string})=>f.id===scene.id);
  assert.equal(runRef(scene).file,scene.id);assert.equal(file.source,source);assert.deepEqual(scene.data.trace,trace);
  assert.equal(file.locations.filter((l:{step:string})=>l.step==='run').length,trace.length);
  const lines=source.split('\n').length;
  for(let frame=0;frame<trace.length;frame++){
   const scope:Record<string,unknown>={frame,dataTable:(table:string,row:number,column:string)=>scene.data[table][row][column]};
   const line=math.evaluate(runRef(scene).lineExpr,scope);
   assert.equal(line,trace[frame]!.line);assert.ok(line>=1&&line<=lines);
   for(const el of scene.steps.find((s:{id:string})=>s.id==='run').add){
    // Arrays, stacks and dicts evaluate per cell, with idx (and value) bound.
    const cells=['array','stack','dict'].includes(el.type);
    for(const key of ['textExpr','visibleExpr','highlightExpr','tooltipExpr'])if(el[key]&&!cells)assert.doesNotThrow(()=>math.evaluate(el[key],scope),`${scene.id}/${el.id}.${key}`);
    if(!cells)continue;
    const length=math.evaluate(el.lengthExpr,scope);
    for(let idx=0;idx<length;idx++){
     const value=math.evaluate(el.valueExpr,{...scope,idx});
     if(el.keyExpr)assert.doesNotThrow(()=>math.evaluate(el.keyExpr,{...scope,idx,value}),`${scene.id}/${el.id}.keyExpr`);
     // The array renderer binds each cell's idx and value for highlightExpr.
     if(el.highlightExpr)assert.equal(typeof math.evaluate(el.highlightExpr,{...scope,idx,value}),'boolean',`${scene.id}/${el.id}.highlightExpr`);
    }
    for(const m of el.markers??[]){
     const index=math.evaluate(m.indexExpr,scope);assert.ok(Number.isInteger(index),`${scene.id}/${el.id} marker ${m.indexName}`);
     if(m.visibleExpr)math.evaluate(m.visibleExpr,scope);
    }
   }
  }
 }
});

test('no lesson expression reads as native JavaScript, so the lesson never asks for trust',()=>{
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const flagged:string[]=[];
 const walk=(v:unknown,key:string)=>{
  if(typeof v==='string'){if((key.endsWith('Expr')||key==='content')&&_JS_ONLY_RE.test(v))flagged.push(`${key}: ${v}`);}
  else if(Array.isArray(v))v.forEach(x=>walk(x,key));
  else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))walk(x,k);
 };
 walk(lesson,'');
 assert.deepEqual(flagged,[]);
});

test('every pattern scene states its problem first: as the step-0 caption and at the top of its doc',()=>{
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 for(const scene of lesson.scenes.slice(1)){
  const [heading,,problem]=scene.markdown.split('\n');
  assert.equal(heading,`# ${scene.title}`,scene.id);
  assert.equal(problem,`**Problem:** ${scene.description}`,scene.id);
  if(scene.data)assert.match(scene.markdown,/\n\*\*Example:\*\* /,`${scene.id} has a worked example`);
 }
});

test('every label tooltip reads a recorded tip column of well-formed LaTeX',()=>{
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 let tips=0;
 for(const scene of lesson.scenes.filter((s:{data?:{trace?:unknown}})=>s.data?.trace)){
  for(const el of scene.steps.find((s:{id:string})=>s.id==='run').add.filter((e:{tooltipExpr?:string})=>e.tooltipExpr)){
   const column=/dataTable\('trace', frame, '(tip_\w+)'\)/.exec(el.tooltipExpr)?.[1];
   assert.ok(column,`${scene.id}/${el.id} reads a tip column`);
   for(const frame of scene.data.trace){
    const tex:string=frame[column!];
    assert.equal(typeof tex,'string',`${scene.id}/${el.id}: ${column} exists on every step`);
    let depth=0;for(const ch of tex){depth+=ch==='{'?1:ch==='}'?-1:0;assert.ok(depth>=0);}
    assert.equal(depth,0,`${scene.id}/${el.id}: balanced braces in ${tex}`);
    assert.equal(tex.split('\\lbrack').length,tex.split('\\rbrack').length,`${scene.id}/${el.id}: paired brackets in ${tex}`);
    if(tex)tips++;
   }
  }
 }
 assert.ok(tips>200,'tooltips are present across the lesson');
});

test('label code links resolve to a real line, the one that last assigned the value',()=>{
 const lineMath=create(all!);
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 let links=0;
 for(const scene of lesson.scenes.filter((s:{data?:{trace?:unknown}})=>s.data?.trace)){
  const file=lesson.codeFiles.find((f:{id:string})=>f.id===runRef(scene).file),lines=file.source.split('\n').length;
  for(const el of scene.steps.find((s:{id:string})=>s.id==='run').add.filter((e:{codeRef?:unknown})=>e.codeRef)){
   assert.equal(el.codeRef.file,file.id,`${scene.id}/${el.id} links into the scene's file`);
   for(const frame of scene.data.trace){
    // An ln_<var> column names the line that last assigned the value; any other lineExpr is evaluated.
    const ln=el.codeRef.lineExpr&&/'(ln_\w+)'/.exec(el.codeRef.lineExpr);
    const line=ln?frame[ln[1]!]:el.codeRef.lineExpr?lineMath.evaluate(_normalizeSingleQuotes(el.codeRef.lineExpr),{frame:scene.data.trace.indexOf(frame),dataTable:(t:string,r:number,c:string)=>scene.data[t][r][c]}):el.codeRef.line;
    assert.ok(Number.isInteger(line)&&line>=0&&line<=lines,`${scene.id}/${el.id}: line ${line}`);
    if(line)links++;
   }
  }
 }
 assert.ok(links>300);
 // Binary search assigns lo on lines 2, 11, 14 and hi on 2, 9, 16: the links follow whichever ran last.
 const rs=lesson.scenes.find((s:{id:string})=>s.id==='rotated-search').data.trace;
 const used=(key:'ln_lo'|'ln_hi')=>new Set<number>(rs.map((f:Record<string,number>)=>f[key]));
 for(const line of used('ln_lo'))assert.ok([2,11,14].includes(line),`lo links to line ${line}, which assigns it`);
 for(const line of used('ln_hi'))assert.ok([2,9,16].includes(line),`hi links to line ${line}, which assigns it`);
 assert.ok(used('ln_lo').size>1,'the lo link moves to the line that reassigned it');
});

test('the fast-slow proof step measures A, B and C and plays its own table',()=>{
 const nums=IN.fastSlow.nums;
 assert.deepEqual(rhoShape(nums),{path:[0,2,4,3],cycle:[1,6,5],entrance:1,A:4,C:3});
 const run=fastSlowProofTrace(nums),end=last(run);
 assert.equal(end.meet,5);assert.equal(end.B,2);assert.equal(end.slow,1);assert.equal(end.fast,1);
 const firstMeeting=run.find(f=>f.phase===1&&f.slow===f.fast&&f.t>0)!;
 assert.equal(firstMeeting.t,6,'2t - t = kC: t = 6 = 2·3, and t = A + B + mC: 6 = 4 + 2 + 0·3');
 assert.equal(run.filter(f=>f.phase===2).at(-1)!.phaseSteps,4,'phase 2 meets after A steps');
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='fast-slow'),step=scene.steps.find((s:{id:string})=>s.id==='proof');
 assert.deepEqual(scene.data.proof.map((f:Frame)=>f.message),run.map(f=>f.message));
 assert.equal(step.sliders[0].max,run.length-1);
 const raw=create(all!);raw.import({arrayAt,arrayCount,concat:(...v:unknown[])=>v.join('')},{override:true});
 const lines=FAST_SLOW_SOURCE.split('\n').length;
 for(let frame=0;frame<run.length;frame++){
  const scope:Record<string,unknown>={frame,dataTable:(table:string,row:number,column:string)=>scene.data[table][row][column]};
  const ev=(e:string)=>raw.evaluate(_normalizeSingleQuotes(e),scope);
  const line=ev(step.codeRef.lineExpr);assert.ok(line>=1&&line<=lines);
  assert.equal(typeof ev(step.descriptionExpr),'string');
  for(const el of step.add){
   for(const key of ['textExpr','visibleExpr'])if(el[key])assert.doesNotThrow(()=>ev(el[key]),`proof/${el.id}.${key}`);
   if(el.type!=='graph')continue;
   // The graph: every node has a place, every marker a node, every link a colour and a highlight.
   const count=ev(el.lengthExpr);
   for(let idx=0;idx<count;idx++){
    const value=raw.evaluate(_normalizeSingleQuotes(el.valueExpr),{...scope,idx});
    const at={...scope,idx,value};
    for(const p of el.positionExpr)assert.ok(Number.isFinite(raw.evaluate(_normalizeSingleQuotes(p),at)),`proof/${el.id} node ${idx} position`);
    assert.equal(typeof raw.evaluate(_normalizeSingleQuotes(el.colorExpr),at),'string');
    const to=raw.evaluate(_normalizeSingleQuotes(el.connectTo.indexExpr),at);
    assert.equal(typeof raw.evaluate(_normalizeSingleQuotes(el.connectTo.colorExpr),{...at,to}),'string');
    assert.equal(typeof raw.evaluate(_normalizeSingleQuotes(el.connectTo.highlightExpr),{...at,to}),'boolean');
   }
   for(const m of el.markers)assert.ok(Number.isInteger(ev(m.indexExpr)),`proof marker ${m.indexName}`);
  }
  for(const o of step.info)assert.doesNotThrow(()=>ev(o.visibleExpr),`proof info ${o.id}`);
 }
});

test('union-find: one count_components, with each find under the loop that made it',()=>{
 const trace=unionFindTrace(IN.unionFind.n,IN.unionFind.edges) as unknown as {line:number;calls:number[]}[];
 const {nodes}=execTree(UNION_FIND_SOURCE,trace,trace.length-1);
 assert.equal(nodes.filter(n=>n.parent===null).length,1);
 const finds=nodes.filter(n=>n.kind==='call'&&n.parent!==null);
 assert.equal(finds.length,IN.unionFind.edges.length*2);
 assert.deepEqual(finds.slice(0,2).map(n=>n.label),['find(a)','find(b)']);
});

// ── Prep steps ──
test('the sliding-window prep steps: every window edge, then the off-by-one going wrong',async()=>{
 const {prepWindowTrace,PREP_WINDOW_SOURCE,prepOffByOneTrace,PREP_OFF_BY_ONE_SOURCE}=await import('./prep.js');
 const {nums,k}=IN.slidingWindow,edges=prepWindowTrace(nums,k),wrong=prepOffByOneTrace(nums,k);
 // The second step is two calls, one after the other; each starts its variables afresh.
 const split=wrong.findIndex(f=>f.line>PREP_OFF_BY_ONE_SOURCE.split('\n').findIndex(l=>l.includes('def off_by_one_fixed(')));
 for(const [source,trace] of [[PREP_WINDOW_SOURCE,edges],[PREP_OFF_BY_ONE_SOURCE,wrong.slice(0,split)],[PREP_OFF_BY_ONE_SOURCE,wrong.slice(split)]] as const){
  const lines=source.split('\n');
  for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim(),'every frame is on a line of code');
  // The markers never drop out: once a variable has a value it keeps pointing at an index.
  for(const name of ['left','right','leaves']){const first=trace.findIndex(f=>(f[name] as number)>=0);assert.ok(first>=0&&trace.slice(first).every(f=>(f[name] as number)>=0),`${name} stays set`);}
 }
 // Once an iteration has set all three, left..right is k items and the index that left is one before left.
 const lines=PREP_WINDOW_SOURCE.split('\n'),set=edges.filter(f=>lines[f.line-1]!.includes('leaves = right - k'));
 assert.equal(set.length,nums.length-k);
 for(const f of set){assert.equal((f.right as number)-(f.left as number)+1,k);assert.equal(f.leaves,(f.left as number)-1);}
 // The mistake: truth is what the lit cells add up to, and the mistaken sum is wrong on most slides.
 const sum=(a:number,b:number)=>nums.slice(a,b+1).reduce((s,x)=>s+x,0);
 for(const f of wrong)assert.equal(f.truth,sum(f.left as number,f.right as number));
 assert.ok(wrong.slice(0,split).filter(f=>f.bad===1).length>=3,'the off-by-one is wrong on most slides');
 // The step then runs the fix: after the mistaken run's return, every update leaves the sum equal to the cells.
 const src=PREP_OFF_BY_ONE_SOURCE.split('\n'),fixedAt=src.findIndex(l=>l.includes('def off_by_one_fixed('))+1;
 const fixed=wrong.filter(f=>f.line>fixedAt);
 assert.ok(fixed.length>=nums.length-k&&wrong.findIndex(f=>f.line>fixedAt)===wrong.length-fixed.length,'the fixed run comes after the mistaken one');
 for(const f of fixed){assert.equal(f.bad,0);assert.equal(f.wrong,-1);if(src[f.line-1]!.includes('window +=')||src[f.line-1]!.includes('return'))assert.equal(f.window,f.truth);}
 assert.equal(wrong.filter(f=>f.status==='Done').length,1);assert.equal(wrong[wrong.length-1]!.status,'Done');assert.equal(fixed.length,wrong.length-split);
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='sliding-window');
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-window-edges','prep-off-by-one','run']);
 for(const step of scene.steps.slice(0,2))assert.ok(step.title.startsWith('Prep: '));
 assert.deepEqual(scene.data.prep_window_edges,edges);assert.deepEqual(scene.data.prep_off_by_one,wrong);
 // Each prep step has its own file under prep/, and neither holds the other's function.
 const files=scene.steps.slice(0,2).map((step:{codeRef:{file:string}})=>lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file));
 assert.deepEqual(files.map((f:{path:string})=>f.path),['prep/window_edges.py','prep/off_by_one.py']);
 assert.ok(!files[0].source.includes('off_by_one')&&!files[1].source.includes('window_edges'));
});

test('first-batch prep steps: indices, then the off-by-one and its fix, in three scenes',async()=>{
 const P=await import('./prep.js');
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const sorted=[...IN.rotated.nums].sort((x,y)=>x-y);
 const want:Record<string,[string,string,Frame[]][]>={
  'prefix-sum':[['prefix-indices',P.PREP_PREFIX_SOURCE,P.prepPrefixTrace(IN.prefix.nums)],['range-off-by-one',P.PREP_RANGE_SUM_SOURCE,P.prepRangeSumTrace(IN.prefix.nums,IN.prefix.queries)]],
  'dynamic-programming':[['dp-indices',P.PREP_DP_SOURCE,P.prepDpTrace(IN.dp.houses)],['dp-off-by-one',P.PREP_DP_OFF_SOURCE,P.prepDpOffTrace(IN.dp.houses)]],
  'dp-2d':[['table-indices',P.PREP_TABLE_SOURCE,P.prepTableTrace(IN.lcs.a,IN.lcs.b)],['table-off-by-one',P.PREP_TABLE_OFF_SOURCE,P.prepTableOffTrace(IN.lcs.a,IN.lcs.b)]],
 };
 for(const [sceneId,steps] of Object.entries(want)){
  const scene=lesson.scenes.find((s:{id:string})=>s.id===sceneId);
  assert.deepEqual(scene.steps.slice(0,3).map((s:{id:string})=>s.id),[...steps.map(([id])=>`prep-${id}`),'run'],sceneId);
  for(const [id,source,trace] of steps){
   const step=scene.steps.find((s:{id:string})=>s.id===`prep-${id}`),file=lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file);
   assert.ok(step.title.startsWith('Prep: '));assert.ok(file.path.startsWith('prep/'));assert.equal(file.source,source);
   assert.deepEqual(scene.data[`prep_${id.replace(/-/g,'_')}`],trace);
   const lines=source.split('\n');
   for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim(),`${id}: every frame is on a line of code`);
   // One run, ended once, on its last frame.
   assert.equal(trace.filter(f=>f.status==='Done').length,1,id);assert.equal(trace[trace.length-1]!.status,'Done',id);
  }
  // The second step is the mistake and then its fix: the mistake goes wrong somewhere, the fix never does.
  const off=steps[1]![2],wrong=off.filter(f=>f.fixed===0),fixed=off.filter(f=>f.fixed===1);
  assert.ok(wrong.length&&fixed.length&&off.findIndex(f=>f.fixed===1)===wrong.length,`${sceneId}: the fix follows the mistake`);
  assert.ok(wrong.some(f=>f.bad===1),`${sceneId}: the mistake shows`);assert.ok(fixed.every(f=>f.bad===0),`${sceneId}: the fix holds`);
 }
 // What each mistake does, on these inputs.
 const range=want['prefix-sum']![1]![2];
 for(const f of range.filter(f=>f.hi as number>=0))assert.equal(f.got,(f.fixed?0:-IN.prefix.nums[f.j as number]!)+(f.truth as number));
 // Binary search: a prep step before the run (a plain search that finds its target) and a pitfall step after it
 // (the same search on lo < hi, missing a target that is there).
 const searchScene=lesson.scenes.find((s:{id:string})=>s.id==='rotated-search'),plain=P.prepSearchTrace(sorted,IN.rotated.target),early=P.pitfallSearchTrace(sorted,sorted[6]!);
 assert.deepEqual(searchScene.steps.map((s:{id:string})=>s.id),['prep-which-way','binary-search','prep-which-half','run','pitfall-search-stops-early']);
 assert.equal(lesson.codeFiles.find((f:{id:string})=>f.id===searchScene.steps[1].codeRef.file).path,'patterns/binary_search.py');
 assert.deepEqual(searchScene.steps.map((s:{title:string})=>s.title),['Prep: go left or go right','Binary search on a sorted array','Prep: go left or go right on a rotated array','Binary search on a rotated array','Pitfall: one comparison off']);
 // Go left or go right on the sorted array: three calls, one per outcome, each agreeing with where the target is.
 const way=searchScene.data.prep_which_way as Frame[],n=sorted.length;
 assert.deepEqual(way,P.prepWhichWayTrace(sorted,[[0,n-1,sorted[7]!],[0,n-1,sorted[1]!],[5,n-1,sorted[7]!]]));
 const ways=way.filter(f=>P.PREP_WHICH_WAY_SOURCE.split('\n')[f.line-1]!.includes('return'));
 assert.deepEqual(ways.map(f=>f.pick),[2,1,3]);
 for(const f of ways){const at=sorted.indexOf(f.target as number),mid=f.mid as number;assert.ok(f.pick===1?at<mid:f.pick===2?at>mid:at===mid);}
 assert.equal(way.filter(f=>f.status==='Done').length,1);assert.equal(way[way.length-1]!.status,'Done');
 // Go left or go right on the rotated array: four calls, one for each way it can go, each agreeing with where the target really is.
 const rot=IN.rotated.nums,which=searchScene.data.prep_which_half as Frame[];
 assert.deepEqual(which,P.prepWhichHalfTrace(rot,[[0,rot.length-1,IN.rotated.target],[0,rot.length-1,rot[1]!],[0,4,rot[1]!],[0,4,rot[3]!]]));
 const decided=which.filter(f=>f.pick!==0&&P.PREP_WHICH_HALF_SOURCE.split('\n')[f.line-1]!.includes('return'));
 assert.deepEqual(new Set(decided.map(f=>`${f.half}${f.inside}`)),new Set(['11','10','21','20']));
 for(const f of decided){const at=rot.indexOf(f.target as number);assert.ok(f.pick===1?at<(f.mid as number):at>(f.mid as number),'the half chosen holds the target');}
 assert.equal(which.filter(f=>f.status==='Done').length,1);
 assert.deepEqual(searchScene.data.prep_binary_search,plain);assert.deepEqual(searchScene.data.prep_search_stops_early,early);
 assert.equal(plain.at(-1)!.found,sorted.indexOf(IN.rotated.target));
 assert.equal(early.at(-1)!.found,-1);assert.equal(early.at(-1)!.bad,1);assert.equal(early.at(-1)!.status,'Done');
 assert.equal(early.at(-1)!.lo,early.at(-1)!.hi);assert.equal(sorted[early.at(-1)!.lo as number],sorted[6]);
 const rob=want['dynamic-programming']![1]![2];
 assert.equal(rob.filter(f=>f.fixed===0).at(-1)!.crashed,1);assert.equal((rob.at(-1)!.dp as number[]).at(-1),(last(houseRobberTrace(IN.dp.houses)).dp as number[]).at(-1));
 const table=want['dp-2d']![1]![2],lastRow=`r${IN.lcs.b.length}`;
 assert.notEqual((table.filter(f=>f.fixed===0).at(-1)![lastRow] as number[]).at(-1),(table.at(-1)![lastRow] as number[]).at(-1));
 assert.deepEqual(table.at(-1)![lastRow],last(lcsTrace(IN.lcs.a,IN.lcs.b))[lastRow]);
});

test('hash-map: a prep step before the run (what the dict remembers) and a pitfall step after it',async()=>{
 const P=await import('./prep.js');
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='hash-map'),{nums}=IN.hashMap;
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-dict-lookup','run','pitfall-two-sum-too-early','subarray-sum']);
 assert.equal(scene.steps[1].title,'Find the partner (Two Sum)');assert.ok(scene.steps[2].title.startsWith('Pitfall: '));
 const dict=P.prepDictTrace(nums),early=P.pitfallTwoSumTrace(nums,nums[1]!*2);
 assert.deepEqual(scene.data.prep_dict_lookup,dict);assert.deepEqual(scene.data.prep_two_sum_too_early,early);
 const files=[scene.steps[0],scene.steps[2]].map((step:{codeRef:{file:string}})=>lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file));
 assert.deepEqual(files.map((f:{path:string})=>f.path),['prep/dict_lookup.py','pitfalls/two_sum_too_early.py']);
 for(const [source,trace] of [[P.PREP_DICT_SOURCE,dict],[P.PITFALL_TWO_SUM_SOURCE,early]] as const){
  const lines=source.split('\n');
  for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
  assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 }
 // The dict ends as number → index, and an index asked as a key misses.
 assert.deepEqual(dict.at(-1)!.keys,nums);assert.deepEqual(dict.at(-1)!.vals,nums.map((_,i)=>i));
 assert.ok(dict.some(f=>f.miss===1));
 // Recording first, the number finds itself: one index twice. The main code, on the same target, finds two cells.
 assert.equal(early.at(-1)!.bad,1);assert.equal(early.at(-1)!.resultText,'return [1, 1]');
 const right=twoSumTrace(nums,nums[1]!*2).at(-1)!.result as string,[a,b]=right.match(/\d+/g)!.map(Number);
 assert.ok(a !== b && (nums[a!] as number) + (nums[b!] as number) === (nums[1] as number) * 2);
});

test('two-pointers prep step: two indices close in, one cell dropped a pass, until they meet',async()=>{
 const P=await import('./prep.js');
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='two-pointers'),{nums}=IN.twoPointers,trace=P.prepTwoEndsTrace(nums);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-two-ends','prep-which-side','run']);
 // Which index to move: a goal above the sum of the ends says left (the sum goes up), one below says right.
 const ends=nums[0]!+nums.at(-1)!,which=P.prepWhichSideTrace(nums,[ends+5,ends-7]);
 assert.deepEqual(scene.data.prep_which_side,which);
 for(const f of which){assert.ok(P.PREP_WHICH_SIDE_SOURCE.split('\n')[f.line-1]!.trim());if((f.up as number)>=0)assert.ok((f.up as number)>=(f.total as number));if((f.down as number)>=0)assert.ok((f.down as number)<=(f.total as number));}
 assert.deepEqual(which.filter(f=>f.message.startsWith('For a goal')||f.status==='Done').map(f=>f.side),['left','right']);
 assert.equal(which.filter(f=>f.status==='Done').length,1);
 assert.deepEqual(scene.data.prep_two_ends,trace);
 const lines=P.PREP_TWO_ENDS_SOURCE.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);
 // The range only shrinks, by one cell a move, and the indices never cross.
 for(let k=1;k<trace.length;k++){const a=trace[k-1]!,b=trace[k]!;
  assert.ok((b.left as number)>=(a.left as number)&&(b.right as number)<=(a.right as number)&&(b.left as number)<=(b.right as number));
  assert.ok((b.left as number)-(a.left as number)+(a.right as number)-(b.right as number)<=1);}
 const end=trace.at(-1)!;
 assert.equal(end.left,end.right);assert.equal(end.moves,nums.length-1);
});

test('kadane: a prep step for its one decision and a pitfall step for starting at 0',async()=>{
 const P=await import('./prep.js');
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='kadane'),{nums}=IN.kadane;
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-extend-or-restart','run','pitfall-best-from-zero']);
 const decide=P.prepExtendTrace(nums,[1,4,5]),zero=P.pitfallKadaneTrace([-3,-1,-4,-2]);
 assert.deepEqual(scene.data.prep_extend_or_restart,decide);assert.deepEqual(scene.data.prep_best_from_zero,zero);
 for(const [source,trace] of [[P.PREP_EXTEND_SOURCE,decide],[P.PITFALL_KADANE_SOURCE,zero]] as const){
  const lines=source.split('\n');
  for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
  assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 }
 // Each moment's run is what the real algorithm holds just before that index, and the choice goes by its sign.
 const real=kadaneTrace(nums),curBefore=(i:number)=>real.filter(f=>(f.i as number)===i-1).at(-1)!.cur as number;
 const picks=decide.filter(f=>f.pick!==0);
 assert.ok(picks.some(f=>f.pick===1)&&picks.some(f=>f.pick===2),'both choices are shown');
 for(const f of picks){assert.equal(f.run,curBefore(f.i as number));assert.equal(f.pick,(f.run as number)>0?1:2);assert.equal(f.extend,(f.run as number)+nums[f.i as number]!);}
 assert.ok(picks.some(f=>f.pick===1&&(f.x as number)<0),'extending through a negative number is shown');
 // From 0, an all-negative array gives 0; the real answer is its largest number.
 assert.equal(zero.at(-1)!.best,0);assert.equal(zero.at(-1)!.truth,-1);
});
test('merge intervals has a prep step: merge or start new, one decision per call',async()=>{
 const P=await import('./prep.js');
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='merge-intervals');
 assert.deepEqual(scene.steps.slice(0,2).map((s:{id:string})=>s.id),['prep-merge-or-new','run']);
 assert.equal(scene.steps[0].title,'Prep: merge or start new');
 const trace=scene.data.prep_merge_or_new as Frame[],lines=P.PREP_MERGE_OR_NEW_SOURCE.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 // Every call's result is what the real algorithm makes of that pair.
 const done=trace.filter(f=>lines[f.line-1]!.includes('return'));
 assert.equal(done.length,4);
 for(const f of done){
  const inS=f.inS as number[],inE=f.inE as number[],real=mergeIntervalsTrace([[inS[0]!,inE[0]!],[inS[1]!,inE[1]!]]).at(-1)!;
  assert.deepEqual([f.outS,f.outE],[(real.mStarts as number[]).slice(0,real.m as number),(real.mEnds as number[]).slice(0,real.m as number)]);
  assert.ok(inS[1]!>=inS[0]!,'nxt starts no earlier than last');
 }
 // The four cases: stretched, a gap, touching, one inside the other.
 const kind=(f:Frame)=>{const s=f.inS as number[],e=f.inE as number[];return f.pick===2?'gap':s[1]===e[0]?'touch':e[1]!<=e[0]!?'inside':'stretch';};
 assert.deepEqual(done.map(kind),['stretch','gap','touch','inside']);

});
test('greedy has a prep step: stuck, or a farther reach, one decision per call',async()=>{
 const P=await import('./prep.js');
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='greedy');
 assert.deepEqual(scene.steps.slice(0,2).map((s:{id:string})=>s.id),['prep-new-reach','run']);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-new-reach','run','min-jumps']);
 assert.equal(scene.steps[0].title,'Prep: stuck, or a farther reach');
 const trace=scene.data.prep_new_reach as Frame[],lines=P.PREP_NEW_REACH_SOURCE.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 // One call for each outcome, each agreeing with the rule the main code applies.
 const done=trace.filter(f=>lines[f.line-1]!.includes('return'));
 assert.deepEqual(done.map(f=>f.pick),[1,2,3]);
 for(const f of done){
  const nums=f.nums as number[],reach=f.reach as number,i=f.i as number;
  if(f.pick===3)assert.ok(i>reach);else assert.equal(f.now,Math.max(reach,i+nums[i]!));
 }
 assert.deepEqual(done[0]!.nums,IN.greedy.nums);
});
test('greedy ends with Jump Game II: the fewest jumps, checked against a search of every path',async()=>{
 const P=await import('./prep.js');
 const fewest=(nums:number[])=>{const d=nums.map(()=>Infinity);d[0]=0;
  for(let i=0;i<nums.length;i++)for(let j=i+1;j<=Math.min(nums.length-1,i+nums[i]!);j++)d[j]=Math.min(d[j]!,d[i]!+1);return d.at(-1)!;};
 for(const nums of [IN.greedy.reachable,[0],[1,1],[2,3,1,1,4],[5,1,1,1,1,1],[1,2,1,1,1],[2,1]]){
  const trace=P.minJumpsTrace(nums) as Frame[];
  assert.equal(trace.at(-1)!.jumps,fewest(nums));
  assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 }
 assert.equal(fewest(IN.greedy.reachable),3);
 const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/common-algorithm-patterns.json',import.meta.url),'utf8'));
 const scene=lesson.scenes.find((s:{id:string})=>s.id==='greedy'),step=scene.steps.at(-1);
 assert.equal(step.title,'Fewest jumps (Jump Game II)');
 assert.equal(scene.steps[1].title,'Can you reach the end (Jump Game I)');
 const lines=P.MIN_JUMPS_SOURCE.split('\n');
 for(const f of scene.data.prep_min_jumps as Frame[])assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
});
