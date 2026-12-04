import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {normalizeDiagram} from '/structure/model.js';
import {JUMP_NUMS,JUMP_NUMS_TRUE,reachable,goodIndices,LANDINGS_SOURCE,landingsTrace,RECURSION_SOURCE,recursionTrace,TABLE_SOURCE,tableTrace,GOAL_SOURCE,goalTrace,
 REACH_SOURCE,reachTrace,jumpGameAnswers,jumpGameAgreement,jumpGameCost} from './jump-game.js';
import {jumpGameIllustrations} from './jump-game-illustrations.js';
import {JUMP_GAME_RECIPES} from './jump-game-recipes.js';
import {JUMP_GAME_AGREEMENT} from './jump-game-scene.js';
import type {Frame} from './algorithms.js';
import {JUMP_GAME as plan} from './jump-game-plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id===plan.id);
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
/** An independent reference: every sequence of jumps from 0, by a search over (index) states with a stack. */
const reference=(nums:number[])=>{const n=nums.length,seen=new Set([0]),todo=[0];while(todo.length){const i=todo.pop()!;if(i===n-1)return true;for(let s=1;s<=nums[i]!;s++){const k=i+s;if(k<n&&!seen.has(k)){seen.add(k);todo.push(k);}}}return false;};
// A seeded generator, so the random lists are the same on every run.
const rng=(()=>{let s=4242;return()=>(s=(s*1103515245+12345)%2147483648)/2147483648;})();
const RANDOM=Array.from({length:80},()=>Array.from({length:1+Math.floor(rng()*12)},()=>Math.floor(rng()*4)));
const LISTS=[JUMP_NUMS,JUMP_NUMS_TRUE,[0],[5],[2,3,1,1,4],[3,2,1,0,4],[1,0,1],[2,0,0],[0,1],[1,1,1,1],[4,0,0,0,0],[1,0,2,0,1],...RANDOM];
const SOURCES:[string,string,(nums:number[])=>Frame[]][]=[['can_jump_recursive',RECURSION_SOURCE,recursionTrace],['can_jump_table',TABLE_SOURCE,tableTrace],
 ['can_jump_goal',GOAL_SOURCE,goalTrace],['can_jump_reach',REACH_SOURCE,reachTrace]];

test('the committed scene is what the builder makes, first in the lesson: a prep, the base, one step per leap, a reflection',()=>{
 assert.ok(scene);assert.equal(lesson.scenes[0].id,plan.id);assert.equal(lesson.scenes[1].id,'jump-game-ii');
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-landings','base','leap-1','leap-2','leap-3','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(recursionTrace(JUMP_NUMS))));
 assert.deepEqual(scene.data.leap_1,JSON.parse(JSON.stringify(tableTrace(JUMP_NUMS))));
 assert.deepEqual(scene.data.leap_2,JSON.parse(JSON.stringify(goalTrace(JUMP_NUMS))));
 assert.deepEqual(scene.data.leap_3,JSON.parse(JSON.stringify(reachTrace(JUMP_NUMS))));
 for(const step of scene.steps){
  assert.ok(lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file),step.id);
  assert.equal(scene.data[step.id.replace(/-/g,'_')].length,step.sliders[0].max+1);
 }
 assert.ok(scene.markdown.includes(`**Conceptual leaps: ${plan.leaps.length}.**`));
 assert.ok(scene.title.includes(`${plan.leaps.length} conceptual leaps`));
 // The link to Jump Game II, in the doc and in the reflection.
 assert.ok(scene.markdown.includes('Jump Game II'));
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes('Jump Game II')));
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
test('every trace is well formed, and every version gives the right answer, True and False',()=>{
 const prep=landingsTrace(JUMP_NUMS,[0,3,4]);wellFormed(prep,LANDINGS_SOURCE);
 assert.deepEqual(prep.filter(f=>f.line===4).map(f=>f.lands),[[1,2,3],[],[5,6,7]]);
 let yes=0,no=0;
 for(const nums of LISTS){
  const want=reference(nums);want?yes++:no++;
  assert.equal(reachable(nums).at(-1),want,`${nums}`);
  assert.equal(goodIndices(nums)[0],want,`${nums}`);
  for(const [,source,run] of SOURCES)wellFormed(run(nums),source);
  assert.deepEqual(jumpGameAnswers(nums),[want,want,want,want],`${nums}`);
 }
 assert.ok(yes>10&&no>10);
 // The scene's two examples: the trap makes the first False; one changed number makes the second True.
 assert.equal(reference(JUMP_NUMS),false);assert.equal(reference(JUMP_NUMS_TRUE),true);
 assert.deepEqual(jumpGameAnswers(JUMP_NUMS),[false,false,false,false]);assert.deepEqual(jumpGameAnswers(JUMP_NUMS_TRUE),[true,true,true,true]);
});
test('the table holds good[i] for every i, and goal is always its leftmost True to the right',()=>{
 for(const nums of LISTS){
  const good=goodIndices(nums),n=nums.length;
  assert.deepEqual((tableTrace(nums).at(-1)!.good as number[]).map(g=>g===1),good,`${nums}`);
  // At each comparison, goal is the leftmost good index after i; the reach version's run is exactly the reachable indices.
  for(const f of goalTrace(nums).filter(f=>f.line===5))assert.equal(f.goal,good.findIndex((g,k)=>g&&k>(f.i as number)),`${nums} at ${f.i}`);
  const r=reachTrace(nums).at(-1)!,from0=reachable(nums);
  assert.equal(Math.min(r.reach as number,n-1),from0.lastIndexOf(true),`${nums}`);
 }
});
test('the costs the scene claims: the recursion doubles before a trap, the reach scan stops at it',()=>{
 assert.deepEqual(recursionTrace(JUMP_NUMS).at(-1)!.asked,[1,1,2,4,0,0,0,0]);
 assert.deepEqual(jumpGameCost(JUMP_NUMS),{calls:8,steps:5});
 // [k, k − 1, …, 1, 0, 1]: every path fails, and the calls are 2^k.
 for(let k=1;k<=8;k++){const nums=[...Array.from({length:k},(_,s)=>k-s),0,1];assert.equal(recursionTrace(nums).at(-1)!.calls,2**k);}
 for(const nums of LISTS){
  const n=nums.length,t=tableTrace(nums).at(-1)!;
  assert.ok((t.checks as number)<=n*(n-1)/2);assert.equal(goalTrace(nums).at(-1)!.steps,Math.max(n-1,0));
  assert.ok((reachTrace(nums).at(-1)!.steps as number)<=n);
 }
});
test('the four versions agree on every short list, and the reflection quotes that count',()=>{
 const tested=jumpGameAgreement(JUMP_GAME_AGREEMENT.maxLen,JUMP_GAME_AGREEMENT.maxJump);
 assert.equal(tested.arrays,4+16+64+256+1024+4096);assert.equal(tested.agree,tested.arrays);assert.ok(tested.yes>0&&tested.yes<tested.arrays);
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes(`${tested.arrays} lists`)));
});
test('every Python version runs and agrees with the reference',t=>{
 const harness=`
import json, sys
job = json.load(sys.stdin); wrong = []
for s in job['sources']:
    ns = {}; exec(s['code'], ns)
    for nums, want in job['cases']:
        if s['name'] == 'landings':
            got = ns['landings'](nums, 0) == [k for k in range(1, len(nums)) if k <= nums[0]]
            want = True
        else:
            got = ns[s['name']](list(nums))
        if got != want: wrong.append([s['name'], nums, got]); break
print(json.dumps(wrong))`;
 const sources=[{name:'landings',code:LANDINGS_SOURCE},...SOURCES.map(([name,code])=>({name,code}))];
 const cases=LISTS.map(a=>[a,reference(a)]);
 const run=spawnSync('python3',['-I','-c',harness],{input:JSON.stringify({sources,cases}),encoding:'utf8'});
 if(run.error){t.skip('python3 is not here');return;}
 assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),[]);
});
test('every Illustration and Recipe draws without problems, one of each per code file',()=>{
 for(const nums of [JUMP_NUMS,JUMP_NUMS_TRUE]){
  const ill=jumpGameIllustrations(nums);
  for(const [id,d] of [...Object.entries(ill),...Object.entries(JUMP_GAME_RECIPES)]){
   const {problems}=normalizeDiagram(d as never);assert.deepEqual(problems,[],id);
  }
 }
 const files=lesson.codeFiles.filter((f:{id:string})=>f.id.startsWith(`${plan.id}-`)&&!f.id.startsWith('jump-game-ii-'));
 assert.equal(files.length,6);
 for(const f of files){assert.ok(f.structure,f.path);assert.ok(f.recipe,f.path);}
 // A recipe is the procedure, not a run of it: none of the scene's numbers appear.
 assert.ok(!JSON.stringify(JUMP_GAME_RECIPES).includes(JUMP_NUMS.join(', ')));
});
