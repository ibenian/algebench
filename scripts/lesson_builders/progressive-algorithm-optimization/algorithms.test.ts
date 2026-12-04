import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NUMS,distances,RECURSION_SOURCE,recursionTrace,DP_SOURCE,dpTrace,CAN_LAND_SOURCE,canLandTrace,BFS_SOURCE,bfsTrace,INTERVAL_SOURCE,intervalTrace,
 FRONTIER_SOURCE,frontierTrace,GREEDY_SOURCE,greedyTrace,agreement} from './algorithms.js';
import type {Frame} from './algorithms.js';
import {JUMP_GAME_II as plan} from './plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id==='jump-game-ii');
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
const ARRAYS=[NUMS,[0],[1,1],[2,3,1,1,4],[5,1,1,1,1,1],[1,2,1,1,1],[2,1],[3,2,1,1,4,1,1,1]];

test('the committed scene is what the builder makes: a prep, the base, one step per leap, a reflection',()=>{
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-can-land','base','leap-1','leap-2','leap-3','leap-4','leap-5','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(recursionTrace(NUMS))));
 assert.deepEqual(scene.data.leap_1,JSON.parse(JSON.stringify(dpTrace(NUMS))));
 assert.deepEqual(scene.data.leap_5,JSON.parse(JSON.stringify(greedyTrace(NUMS))));
 // Every step plays its own table and its own code file.
 for(const step of scene.steps){
  const file=lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file);
  assert.ok(file,step.id);assert.ok(scene.data[step.id.replace(/-/g,'_')].length===step.sliders[0].max+1);
 }
});
test('the plan documents every leap, and the scene doc states the count and the ordered list',()=>{
 assert.equal(plan.leaps.length,plan.versions.length-1);
 plan.leaps.forEach((leap,k)=>{
  assert.equal(leap.from,plan.versions[k]);assert.equal(leap.to,plan.versions[k+1]);
  for(const field of ['property','question','insight','validation','visualization','complexity'] as const)assert.ok(leap[field].length>5,`${leap.id}.${field}`);
  assert.ok(leap.prerequisites.length);
  for(const hint of leap.hints)assert.ok(hint.length>20,leap.id);
  assert.ok(scene.markdown.includes(`${k+1}. **${leap.title}.**`),leap.id);
  // The leap's step is titled for it, poses its question before its key points, and gives the tutor its hints.
  const step=scene.steps[k+2],frames=scene.data[`leap_${k+1}`] as Frame[];
  assert.ok(step.title.startsWith(`Leap ${k+1}: `));
  const ask=frames.findIndex(f=>f.message.includes(leap.question)),key=frames.findIndex(f=>f.message.startsWith('Key point 1'));
  assert.ok(ask>=0&&key>ask,leap.id);
  assert.ok(step.prompt.includes(leap.hints[0])&&step.prompt.includes(leap.hints[4]));
 });
 assert.ok(scene.markdown.includes(`**Conceptual leaps: ${plan.leaps.length}.**`));
 assert.ok(scene.title.includes(`${plan.leaps.length} conceptual leaps`));
});
test('every version gives the fewest jumps, on these arrays and on every small one',()=>{
 for(const nums of ARRAYS){
  const d=distances(nums),want=d.at(-1)!;
  const rec=recursionTrace(nums);
  assert.equal(rec.at(-1)!.bestText,`answer = ${want}`);wellFormed(rec,RECURSION_SOURCE);
  // The table is the recursion's body with its call made a lookup: the same loop, test and min.
  for(const line of ['for j in range(i):','if j + nums[j] >= i:'])assert.ok(RECURSION_SOURCE.includes(line)&&DP_SOURCE.includes(line),line);
  assert.ok(RECURSION_SOURCE.includes('best = min(best, fewest(nums, j) + 1)')&&DP_SOURCE.includes('best = min(best, dp[j] + 1)'));
  const runs:[Frame[],string,number][]=[
   [dpTrace(nums),DP_SOURCE,(dpTrace(nums).at(-1)!.dp as number[]).at(-1)!],
   [bfsTrace(nums,d),BFS_SOURCE,(bfsTrace(nums,d).at(-1)!.dist as number[]).at(-1)!],
   [intervalTrace(nums),INTERVAL_SOURCE,intervalTrace(nums).at(-1)!.jumps],
   [frontierTrace(nums),FRONTIER_SOURCE,frontierTrace(nums).at(-1)!.jumps],
   [greedyTrace(nums),GREEDY_SOURCE,greedyTrace(nums).at(-1)!.jumps]];
  for(const [trace,source,got] of runs){assert.equal(got,want,`${nums}`);wellFormed(trace,source);}
  assert.deepEqual(dpTrace(nums).at(-1)!.dp,d);assert.deepEqual(bfsTrace(nums,d).at(-1)!.dist,d);
  const n=nums.length;assert.equal(dpTrace(nums).at(-1)!.checks,n*(n-1)/2);
  // The layers each later version draws are the real distances.
  for(const trace of [intervalTrace(nums),frontierTrace(nums),greedyTrace(nums)])assert.deepEqual(trace.at(-1)!.shade,d);
 }
 const tested=agreement(6,3);
 assert.equal(tested.arrays,1092);assert.equal(tested.agree,tested.arrays);
 // The reflection step quotes that count.
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes('1092 arrays')));
});
test('the recursion doubles its calls with each number when every index reaches every later one',()=>{
 for(const n of [1,2,5,8])assert.equal(recursionTrace(Array.from({length:n},()=>n)).at(-1)!.calls,2**(n-1));
});
test('the costs the scene claims: the interval version looks at each index once; one pass makes n - 1 passes',()=>{
 for(const nums of ARRAYS){
  const n=nums.length;
  assert.ok((intervalTrace(nums).at(-1)!.looks as number)<=n);
  assert.equal(greedyTrace(nums).at(-1)!.steps,n-1);
 }
});
test('the prep step: one call for each outcome, each agreeing with the rule',()=>{
 const trace=canLandTrace(NUMS,[[0,2],[1,3],[2,4]]) as Frame[];
 wellFormed(trace,CAN_LAND_SOURCE);
 const done=trace.filter(f=>(f.ok as number)>=0);
 assert.deepEqual(done.map(f=>f.ok),[1,1,0]);
 for(const f of done){const j=f.j as number,i=f.i as number;assert.equal(f.ok,j<i&&i<=j+NUMS[j]!?1:0);}
});

// ── Code derivations (derivations.ts) ──
import {spawnSync} from 'node:child_process';
interface DStep {id:string;title:string;code?:string;leap?:{insight:string;visualization?:{scene:string;step:string}}}
interface Deriv {id:string;intent:string;from:{file:string;function:string};to:{file:string;function:string};steps:DStep[];concepts:string[]}
// Jump Game II's derivations (derivations.ts); the other scenes' own are tested beside them.
const derivations=(lesson.codeDerivations as Deriv[]).filter(d=>d.from.file.startsWith('jump-game-ii-'));
const fnCode=(ref:Deriv['from'])=>{
 const source=(lesson.codeFiles.find((f:{id:string})=>f.id===ref.file)?.source??'') as string;
 const lines=source.split('\n'),from=lines.findIndex(l=>l.startsWith(`def ${ref.function}(`));
 if(from<0)return '';
 let to=from+1;while(to<lines.length&&(!lines[to]!.trim()||/^\s/.test(lines[to]!)))to++;
 return lines.slice(from,to).join('\n').trimEnd();
};
test('one derivation per leap, version to version, and one that leaves the base recursion sideways',()=>{
 const key=(r:Deriv['from'])=>`${r.file}#${r.function}`;
 plan.leaps.forEach((leap,k)=>{
  const d=derivations[k]!;
  const fns=['table','bfs','layers','frontier','one_pass'];
  assert.equal(key(d.from),k?`jump-game-ii-leap-${k}#min_jumps_${fns[k-1]}`:'jump-game-ii-base#fewest');assert.equal(key(d.to),`jump-game-ii-leap-${k+1}#min_jumps_${fns[k]}`);
  assert.equal(d.steps[0]!.leap?.insight,leap.insight,'the first step is the plan\'s leap');
 });
 assert.deepEqual(derivations.slice(plan.leaps.length).map(d=>key(d.to)),['jump-game-ii-base#fewest_memo']);
 const concepts=new Set(lesson.knowledgeGraph.concepts.map((c:{id:string})=>c.id));
 for(const d of derivations){
  assert.ok(fnCode(d.from)&&fnCode(d.to),d.id);
  for(const c of d.concepts)assert.ok(concepts.has(c),`${d.id}: ${c}`);
  // The last step lands on the target itself, so it carries no code of its own; every step before it is a leap or a state.
  assert.equal(d.steps.at(-1)!.code,undefined,d.id);
  for(const s of d.steps.slice(0,-1))assert.ok(s.leap||s.code,`${d.id}.${s.id}`);
  for(const s of d.steps)if(s.leap?.visualization)assert.ok(scene.steps.some((x:{id:string})=>x.id===s.leap!.visualization!.step),`${d.id}.${s.id}`);
 }
});
test('every state a derivation passes through gives the right answers (run in Python)',t=>{
 const states=derivations.flatMap(d=>[...d.steps.filter(s=>s.code).map(s=>({id:`${d.id}.${s.id}`,code:s.code!})),{id:`${d.id}.target`,code:fnCode(d.to)}]);
 const harness=`
import json, sys
from collections import deque
def call(ns, name, nums):
    n = len(nums); f = ns[name]; args = f.__code__.co_varnames[:f.__code__.co_argcount]
    if name.startswith('min_jumps'): return f(nums)
    if name == 'fewest': return f(nums, n - 1)
    return f(nums, n - 1, {})  # fewest_memo
job = json.load(sys.stdin); wrong = []
for s in job['states']:
    ns = {'deque': deque}; exec(s['code'], ns); name = s['code'].split('(')[0].split()[-1]
    for nums, want in job['cases']:
        if call(ns, name, list(nums)) != want: wrong.append([s['id'], nums]); break
print(json.dumps(wrong))`;
 const cases=ARRAYS.map(a=>[a,distances(a)[a.length-1]]);
 const run=spawnSync('python3',['-I','-c',harness],{input:JSON.stringify({states,cases}),encoding:'utf8'});
 if(run.error){t.skip('python3 is not here');return;}
 assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),[]);
 assert.ok(states.length>=12);
});

// ── Algorithm Recipes (recipes.ts) ──
test('every code file has a recipe: steps down to a return, a mnemonic, and no example values', ()=>{
 for(const file of lesson.codeFiles as {path:string;recipe?:{items:{kind:string;title?:string;tone?:string}[];caption?:string}}[]){
  const r=file.recipe;assert.ok(r,file.path);
  const last=r.items.at(-1)!;assert.ok(last.kind==='box'&&/^Return/.test(last.title!)&&last.tone==='good',file.path);
  assert.ok(r.caption&&r.caption.length<=160&&r.caption.endsWith('.'),file.path);
  // The procedure, not a run of it: none of the scene's sample input appears.
  const text=JSON.stringify(r);
  for(const sample of [JSON.stringify(NUMS),NUMS.join(', ')])assert.ok(!text.includes(sample.slice(1,-1)),file.path);
 }
});
