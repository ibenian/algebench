import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NUMS,distances,RECURSION_SOURCE,recursionTrace,DP_SOURCE,dpTrace,CAN_LAND_SOURCE,canLandTrace,BFS_SOURCE,bfsTrace,INTERVAL_SOURCE,intervalTrace,
 FRONTIER_SOURCE,frontierTrace,GREEDY_SOURCE,greedyTrace,agreement} from './algorithms.js';
import type {Frame} from './algorithms.js';
import {JUMP_GAME_II as plan} from './plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes[0];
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
  // The base solution has no loop.
  assert.ok(!/\b(for|while)\b/.test(RECURSION_SOURCE));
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
 for(const n of [1,2,5,8])assert.equal(recursionTrace(Array.from({length:n},()=>n)).at(-1)!.calls,2**n-1);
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
