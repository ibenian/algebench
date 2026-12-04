import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {normalizeDiagram} from '/structure/model.js';
import {NUMS,endingAt,tailsAfter,firstMixed,CAN_EXTEND_SOURCE,canExtendTrace,RECURSION_SOURCE,recursionTrace,DP_SOURCE,dpTrace,SCAN_SOURCE,scanTrace,BINARY_SOURCE,binaryTrace,lisBrute,lisAgreement,answers} from './lis.js';
import {lisIllustrations} from './lis-illustrations.js';
import type {Frame} from './algorithms.js';
import {LONGEST_INCREASING_SUBSEQUENCE as plan} from './lis-plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id===plan.id);
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
// Repeats (strictly increasing: equal values never chain), falling, rising, single and empty lists.
const LISTS=[NUMS,[],[7],[2,2,2,2],[5,4,3,2,1],[1,2,3,4,5],[1,3,3,2,4],[10,9,2,5,3,7,101,18],[0,1,0,3,2,3],[3,1,8,2,5,9,4,6,0,7]];

test('the committed scene is what the builder makes: a prep, the base, one step per leap, a reflection',()=>{
 assert.ok(scene);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-can-extend','base','leap-1','leap-2','leap-3','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(recursionTrace(NUMS))));
 assert.deepEqual(scene.data.leap_3,JSON.parse(JSON.stringify(binaryTrace(NUMS))));
 for(const step of scene.steps){
  assert.ok(lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file),step.id);
  assert.equal(scene.data[step.id.replace(/-/g,'_')].length,step.sliders[0].max+1);
 }
 assert.equal(plan.leaps.length,plan.versions.length-1);
 plan.leaps.forEach((leap,k)=>{
  assert.equal(leap.from,plan.versions[k]);assert.equal(leap.to,plan.versions[k+1]);
  for(const field of ['property','question','insight','validation','visualization','complexity'] as const)assert.ok(leap[field].length>5,`${leap.id}.${field}`);
  assert.ok(leap.prerequisites.length);for(const hint of leap.hints)assert.ok(hint.length>20,leap.id);
  assert.ok(scene.markdown.includes(`${k+1}. **${leap.title}.**`),leap.id);
  const step=scene.steps[k+2],frames=scene.data[`leap_${k+1}`] as Frame[];
  assert.ok(step.title.startsWith(`Leap ${k+1}: `));
  const ask=frames.findIndex(f=>f.message.includes(leap.question)),key=frames.findIndex(f=>f.message.startsWith('Key point 1'));
  assert.ok(ask>=0&&key>ask,`${leap.id} poses its question before its key points`);
  assert.ok(step.prompt.includes(leap.hints[0])&&step.prompt.includes(leap.hints[4]));
 });
 assert.ok(scene.title.includes(`${plan.leaps.length} conceptual leaps`));
 // Every code file of the scene has an Illustration and a recipe.
 for(const step of scene.steps){const f=lesson.codeFiles.find((x:{id:string})=>x.id===step.codeRef.file);assert.ok(f.structure&&f.recipe,step.id);}
});
test('the example: 4, tails replaced four times, and once not a subsequence',()=>{
 assert.equal(lisBrute(NUMS),4);
 assert.deepEqual(tailsAfter(NUMS).at(-1),[1,2,4,6]);
 assert.deepEqual(tailsAfter(NUMS)[firstMixed(NUMS)],[1,2,4,9]);
 assert.equal(NUMS.filter((x,i)=>i>0&&tailsAfter(NUMS)[i]!.length===tailsAfter(NUMS)[i-1]!.length).length,4);
});
test('every trace is well formed, and every version gives the reference answer',()=>{
 wellFormed(canExtendTrace(NUMS,[[1,3],[2,4],[4,2]]),CAN_EXTEND_SOURCE);
 for(const nums of LISTS){
  const want=lisBrute(nums);
  for(const [trace,source] of [[recursionTrace(nums),RECURSION_SOURCE],[dpTrace(nums),DP_SOURCE],[scanTrace(nums),SCAN_SOURCE],[binaryTrace(nums),BINARY_SOURCE]] as const)wellFormed(trace,source);
  assert.deepEqual(answers(nums),[want,want,want,want],`${nums}`);
  assert.deepEqual(dpTrace(nums).at(-1)!.dp,endingAt(nums));
  // tails is strictly increasing after every number, and both tails versions build the same list.
  for(const ts of tailsAfter(nums))for(let k=1;k<ts.length;k++)assert.ok(ts[k-1]!<ts[k]!,`${nums}`);
  assert.deepEqual(scanTrace(nums).at(-1)!.tails,binaryTrace(nums).at(-1)!.tails);
  const n=nums.length;assert.equal(dpTrace(nums).at(-1)!.checks,n?n*(n-1)/2:0);
 }
 assert.equal(lisBrute([2,2,2,2]),1);assert.equal(lisBrute([]),0);
});
test('the recursion doubles its calls with each number on a rising list',()=>{
 for(const n of [1,2,5,8])assert.equal(recursionTrace(Array.from({length:n},(_,i)=>i)).at(-1)!.calls,2**n-1);
});
test('the four versions agree with every subsequence checked, on every short list',()=>{
 const {arrays,agree}=lisAgreement(5,3);
 assert.equal(agree,arrays);
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes('5461 lists')));
});
test('every Python source runs and agrees with the reference',t=>{
 const harness=`
import json, sys
job = json.load(sys.stdin); wrong = []
for name, code, fn in job['sources']:
    ns = {}; exec(code, ns)
    for nums, want in job['cases']:
        if ns[fn](list(nums)) != want: wrong.append([name, nums])
ns = {}; exec(job['prep'], ns)
for nums, j, i, want in job['prepCases']:
    if ns['can_extend'](nums, j, i) != want: wrong.append(['prep', nums, j, i])
print(json.dumps(wrong))`;
 const cases=[...LISTS,[5,5,6],[4,10,4,3,8,9],[1,1,2,2,3,3]].map(a=>[a,lisBrute(a)]);
 const sources=[['base',RECURSION_SOURCE,'lis_recursive'],['leap-1',DP_SOURCE,'lis_table'],['leap-2',SCAN_SOURCE,'lis_tails'],['leap-3',BINARY_SOURCE,'lis_binary_search']];
 const prepCases=[[NUMS,1,3,true],[NUMS,2,4,false],[NUMS,4,2,false],[[2,2],0,1,false]];
 const run=spawnSync('python3',['-I','-c',harness],{input:JSON.stringify({sources,cases,prep:CAN_EXTEND_SOURCE,prepCases}),encoding:'utf8'});
 if(run.error){t.skip('python3 is not here');return;}
 assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),[]);
});
test('every Illustration draws without problems',()=>{
 for(const [id,d] of Object.entries(lisIllustrations(NUMS))){
  const {problems}=normalizeDiagram(d);
  assert.deepEqual(problems,[],id);
 }
 for(const f of lesson.codeFiles.filter((x:{id:string})=>x.id.startsWith(`${plan.id}-`)))assert.deepEqual(normalizeDiagram(f.recipe).problems,[],f.id);
});
