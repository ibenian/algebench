import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {normalizeDiagram} from '/structure/model.js';
import {BARS,largestReference,bestRect,nearestLower,AREA_SOURCE,areaTrace,BRUTE_SOURCE,bruteTrace,RUNNING_MIN_SOURCE,runningMinTrace,BY_BAR_SOURCE,byBarTrace,
 TWO_STACKS_SOURCE,twoStacksTrace,ONE_STACK_SOURCE,oneStackTrace,histAgreement} from './histogram.js';
import {histogramIllustrations} from './histogram-illustrations.js';
import {LARGEST_RECTANGLE_RECIPES} from './histogram-recipes.js';
import type {Frame} from './algorithms.js';
import {LARGEST_RECTANGLE as plan} from './histogram-plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id===plan.id);
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
const LISTS=[BARS,[],[0],[5],[2,1,5,6,2,3],[2,4],[1,2,3,4,5],[5,4,3,2,1],[3,3,3],[2,1,2],[0,0,1],[4,2,0,3,2,5],[6,2,5,4,5,1,6],[1,1,2,2,1,1]];
const VERSIONS=[[bruteTrace,BRUTE_SOURCE],[runningMinTrace,RUNNING_MIN_SOURCE],[byBarTrace,BY_BAR_SOURCE],[twoStacksTrace,TWO_STACKS_SOURCE],[oneStackTrace,ONE_STACK_SOURCE]] as const;

test('the example: the largest rectangle is 15, height 5 over bars 3..5, checked by hand',()=>{
 assert.deepEqual(BARS,[2,1,3,6,5,6,2,3]);
 assert.equal(largestReference(BARS),15);
 assert.deepEqual(bestRect(BARS),{lo:3,hi:5,h:5,area:15});
 // Bar 6 pops three bars at once in the final version, and the 0 at the end pops three more.
 const pops=oneStackTrace(BARS).filter(f=>f.message.startsWith('Pop bar')).map(f=>f.i);
 assert.equal(pops.filter(i=>i===6).length,3);assert.equal(pops.filter(i=>i===BARS.length).length,3);
});
test('the committed scene is what the builder makes: a prep, the base, one step per leap, a reflection',()=>{
 assert.ok(scene);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-area','base','leap-1','leap-2','leap-3','leap-4','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(bruteTrace(BARS))));
 assert.deepEqual(scene.data.leap_3,JSON.parse(JSON.stringify(twoStacksTrace(BARS))));
 assert.deepEqual(scene.data.leap_4,JSON.parse(JSON.stringify(oneStackTrace(BARS))));
 for(const step of scene.steps){
  assert.ok(lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file),step.id);
  assert.equal(scene.data[step.id.replace(/-/g,'_')].length,step.sliders[0].max+1);
 }
 assert.ok(scene.markdown.includes(`**Conceptual leaps: ${plan.leaps.length}.**`));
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
 // Every code file has its Illustration and its Algorithm Recipe.
 for(const file of lesson.codeFiles.filter((f:{id:string})=>f.id.startsWith(`${plan.id}-`)))assert.ok(file.structure&&file.recipe,file.id);
});
test('every trace is well formed, and every version finds the largest rectangle, on many lists',()=>{
 wellFormed(areaTrace(BARS,[[2,5],[3,5],[1,5]]),AREA_SOURCE);
 for(const h of LISTS){
  const want=largestReference(h);
  for(const [trace,source] of VERSIONS){const t=trace(h);wellFormed(t,source);assert.equal(t.at(-1)!.best,want,`${trace.name} on ${h}`);}
  // The by-bar walks and the stacks find the same nearest lower bars.
  const {left,right}=nearestLower(h);
  if(h.length){const t=twoStacksTrace(h).at(-1)!;assert.deepEqual(t.left,left);assert.deepEqual(t.right,right);}
 }
 // Costs the scene claims: the base reads n(n + 1)(n + 2)/6 bars; the final version pushes n times and pops n times.
 const n=BARS.length,b=bruteTrace(BARS).at(-1)!,f=oneStackTrace(BARS).at(-1)!;
 assert.equal(b.reads,n*(n+1)*(n+2)/6);assert.equal(b.pairs,n*(n+1)/2);assert.equal(f.pushes,n);assert.equal(f.pops,n);
});
test('the five versions agree on every short list of bars',()=>{
 const {arrays,agree}=histAgreement(5,3);
 assert.equal(agree,arrays);
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes(`(${histAgreement(6,3).arrays} lists)`)));
});
test('every Python source runs and agrees with the reference',t=>{
 const sources=[AREA_SOURCE,BRUTE_SOURCE,RUNNING_MIN_SOURCE,BY_BAR_SOURCE,TWO_STACKS_SOURCE,ONE_STACK_SOURCE];
 const harness=`
import json, sys
job = json.load(sys.stdin); wrong = []
for src in job['sources']:
    ns = {}; exec(src, ns); name = src.split('(')[0].split()[-1]
    for heights, want in job['cases']:
        if name == 'area':
            got = max((ns['area'](heights, i, j) for i in range(len(heights)) for j in range(i, len(heights))), default=0)
        else:
            got = ns[name](list(heights))
        if got != want: wrong.append([name, heights, got, want])
print(json.dumps(wrong))`;
 const cases=[...LISTS,[3,1,3,2,2],[0,2,0,2,0]].map(h=>[h,largestReference(h)]);
 const run=spawnSync('python3',['-I','-c',harness],{input:JSON.stringify({sources,cases}),encoding:'utf8'});
 if(run.error){t.skip('python3 is not here');return;}
 assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),[]);
});
test('every Illustration and Recipe draws without problems',()=>{
 for(const [id,d] of Object.entries(histogramIllustrations(BARS)))assert.deepEqual(normalizeDiagram(d).problems,[],`illustration ${id}`);
 for(const [id,d] of Object.entries(LARGEST_RECTANGLE_RECIPES))assert.deepEqual(normalizeDiagram(d).problems,[],`recipe ${id}`);
});
