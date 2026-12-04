import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {normalizeDiagram} from '/structure/model.js';
import {SUBARRAY_NUMS,bestSubarray,SUBARRAY_SUM_SOURCE,subarraySumTrace,ALL_SUBARRAYS_SOURCE,allSubarraysTrace,RUNNING_SOURCE,runningTrace,LOWEST_PREFIX_SOURCE,lowestPrefixTrace,
 KADANE_SOURCE,kadaneTrace,subarrayAgreement,subarrayCost} from './max-subarray.js';
import {maxSubarrayIllustrations} from './max-subarray-illustrations.js';
import {MAXIMUM_SUBARRAY_RECIPES} from './max-subarray-recipes.js';
import {AGREEMENT} from './max-subarray-scene.js';
import type {Frame} from './algorithms.js';
import {MAXIMUM_SUBARRAY as plan} from './max-subarray-plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id===plan.id);
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
/** An independent reference: Kadane's own textbook form would be circular, so take the max over every slice. */
const reference=(nums:number[])=>{let best=-Infinity;for(let i=0;i<nums.length;i++)for(let j=i+1;j<=nums.length;j++)best=Math.max(best,nums.slice(i,j).reduce((a,b)=>a+b,0));return best;};
// A seeded generator, so the random lists are the same on every run.
const rng=(()=>{let s=12345;return()=>(s=(s*1103515245+12345)%2147483648)/2147483648;})();
const RANDOM=Array.from({length:60},()=>Array.from({length:1+Math.floor(rng()*12)},()=>Math.floor(rng()*21)-10));
const LISTS=[SUBARRAY_NUMS,[5],[-3],[-2,-5,-1,-4],[-2,1,-3,4,-1,2,1,-5,4],[1,2,3],[0,0,0],[2,-1,2,-1,2],[-1,0,-2],[5,-9,6,-2,3],...RANDOM];
const SOURCES:[string,string,(nums:number[])=>Frame[]][]=[['max_subarray_brute',ALL_SUBARRAYS_SOURCE,allSubarraysTrace],['max_subarray_running',RUNNING_SOURCE,runningTrace],
 ['max_subarray_prefix',LOWEST_PREFIX_SOURCE,lowestPrefixTrace],['max_subarray_kadane',KADANE_SOURCE,kadaneTrace]];

test('the committed scene is what the builder makes: a prep, the base, one step per leap, a reflection',()=>{
 assert.ok(scene);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-subarray-sum','base','leap-1','leap-2','leap-3','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(allSubarraysTrace(SUBARRAY_NUMS))));
 assert.deepEqual(scene.data.leap_2,JSON.parse(JSON.stringify(lowestPrefixTrace(SUBARRAY_NUMS))));
 assert.deepEqual(scene.data.leap_3,JSON.parse(JSON.stringify(kadaneTrace(SUBARRAY_NUMS))));
 for(const step of scene.steps){
  assert.ok(lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file),step.id);
  assert.equal(scene.data[step.id.replace(/-/g,'_')].length,step.sliders[0].max+1);
 }
 assert.ok(scene.markdown.includes(`**Conceptual leaps: ${plan.leaps.length}.**`));
 assert.ok(scene.title.includes(`${plan.leaps.length} conceptual leaps`));
});
test('the plan documents every leap, and each leap step poses its question before its key points',()=>{
 assert.equal(plan.leaps.length,3);assert.equal(plan.versions.length,plan.leaps.length+1);
 plan.leaps.forEach((leap,k)=>{
  assert.equal(leap.from,plan.versions[k]);assert.equal(leap.to,plan.versions[k+1]);
  for(const field of ['property','question','insight','validation','visualization','complexity'] as const)assert.ok(leap[field].length>5,`${leap.id}.${field}`);
  assert.ok(leap.prerequisites.length);for(const hint of leap.hints)assert.ok(hint.length>20,leap.id);
  assert.ok(scene.markdown.includes(`${k+1}. **${leap.title}.**`),leap.id);
  const step=scene.steps[k+2],frames=scene.data[`leap_${k+1}`] as Frame[];
  assert.ok(step.title.startsWith(`Leap ${k+1}: `));
  const ask=frames.findIndex(f=>f.message.includes(leap.question)),key=frames.findIndex(f=>f.message.startsWith('Key point 1'));
  assert.ok(ask>=0&&key>ask,leap.id);
  assert.ok(step.prompt.includes(leap.hints[0])&&step.prompt.includes(leap.hints[4]));
 });
});
test('every trace is well formed, and every version finds the largest sum, all-negative lists included',()=>{
 const prep=subarraySumTrace(SUBARRAY_NUMS,[[0,1],[2,4],[5,6]]);wellFormed(prep,SUBARRAY_SUM_SOURCE);
 assert.deepEqual(prep.filter(f=>f.outText!=='returns: —'&&f.line===5).map(f=>f.total),[-1,4,-4]);
 for(const nums of LISTS){
  const want=reference(nums);
  assert.equal(bestSubarray(nums).best,want,`${nums}`);
  for(const [,source,run] of SOURCES){const trace=run(nums);wellFormed(trace,source);assert.equal(trace.at(-1)!.best,want,`${source.split('(')[0]} on ${nums}`);}
 }
 // All negative: the answer is the largest number, never 0.
 for(const nums of [[-3],[-2,-5,-1,-4],[-7,-7]])for(const [,,run] of SOURCES)assert.equal(run(nums).at(-1)!.best,Math.max(...nums));
 assert.equal(reference(SUBARRAY_NUMS),4);
});
test('the costs the scene claims: n(n + 1)(n + 2)/6 additions, then n(n + 1)/2, then n steps',()=>{
 for(const nums of LISTS.slice(0,12)){
  const n=nums.length;
  assert.equal(allSubarraysTrace(nums).at(-1)!.adds,n*(n+1)*(n+2)/6);
  assert.equal(runningTrace(nums).at(-1)!.adds,n*(n+1)/2);
  assert.equal(lowestPrefixTrace(nums).at(-1)!.steps,n);
  assert.deepEqual(subarrayCost(nums),{adds:n*(n+1)*(n+2)/6,steps:n});
 }
});
test('Kadane\'s ending is prefix − lowest at every step, and it starts again exactly at a new lowest prefix',()=>{
 for(const nums of LISTS){
  const frames=kadaneTrace(nums).filter(f=>f.line===6);
  // lowest: the lowest of prefix(0..j); earlier: the lowest of prefix(0..j − 1), to tell whether prefix(j) is a new low.
  let prefix=0,lowest=0,earlier=Infinity;
  nums.forEach((x,j)=>{
   const newLow=prefix<earlier;
   assert.equal(frames[j]!.ending,prefix+x-lowest,`${nums} at ${j}`);
   if(j>0)assert.equal(frames[j]!.restart===1,newLow,`${nums} at ${j}`);
   earlier=lowest;prefix+=x;lowest=Math.min(lowest,prefix);
  });
 }
});
test('the four versions agree on every short list, and the reflection quotes that count',()=>{
 const tested=subarrayAgreement(AGREEMENT.maxLen,AGREEMENT.maxAbs);
 assert.equal(tested.arrays,5+25+125+625+3125);assert.equal(tested.agree,tested.arrays);
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes(`${tested.arrays} lists`)));
});
test('every Python version runs and agrees with the reference',t=>{
 const harness=`
import json, sys
job = json.load(sys.stdin); wrong = []
for s in job['sources']:
    ns = {}; exec(s['code'], ns)
    for nums, want in job['cases']:
        got = ns[s['name']](list(nums)) if s['name'] != 'subarray_sum' else max(ns['subarray_sum'](nums, i, j) for i in range(len(nums)) for j in range(i, len(nums)))
        if got != want: wrong.append([s['name'], nums, got]); break
print(json.dumps(wrong))`;
 const sources=[{name:'subarray_sum',code:SUBARRAY_SUM_SOURCE},...SOURCES.map(([name,code])=>({name,code}))];
 const cases=LISTS.map(a=>[a,reference(a)]);
 const run=spawnSync('python3',['-I','-c',harness],{input:JSON.stringify({sources,cases}),encoding:'utf8'});
 if(run.error){t.skip('python3 is not here');return;}
 assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),[]);
});
test('every Illustration and Recipe draws without problems, one of each per code file',()=>{
 const ill=maxSubarrayIllustrations(SUBARRAY_NUMS);
 for(const [id,d] of [...Object.entries(ill),...Object.entries(MAXIMUM_SUBARRAY_RECIPES)]){
  const {problems}=normalizeDiagram(d as never);assert.deepEqual(problems,[],id);
 }
 const files=lesson.codeFiles.filter((f:{id:string})=>f.id.startsWith(`${plan.id}-`));
 assert.equal(files.length,6);
 for(const f of files){assert.ok(f.structure,f.path);assert.ok(f.recipe,f.path);}
 // A recipe is the procedure, not a run of it: none of the scene's numbers appear.
 assert.ok(!JSON.stringify(MAXIMUM_SUBARRAY_RECIPES).includes(SUBARRAY_NUMS.join(', ')));
});
