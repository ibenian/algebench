import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {normalizeDiagram} from '/structure/model.js';
import {WORD_A,WORD_B,distTable,editsBySearch,LAST_EDIT_SOURCE,lastEditTrace,RECURSION_SOURCE,recursionTrace,MEMO_SOURCE,memoTrace,TABLE_SOURCE,tableTrace,
 TWO_ROWS_SOURCE,twoRowsTrace,ONE_ROW_SOURCE,oneRowTrace,editAgreement,editReflectTrace} from './edit-distance.js';
import {editIllustrations} from './edit-distance-illustrations.js';
import type {Frame} from './algorithms.js';
import {EDIT_DISTANCE as plan} from './edit-distance-plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id===plan.id);
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
const PAIRS:[string,string][]=[[WORD_A,WORD_B],['',''],['','abc'],['abc',''],['kitten','sitting'],['intention','execution'],['flaw','lawn'],['abc','abc'],['sunday','saturday'],['a','b'],['ab','ba']];
// The well-known answers for the longer pairs (the search over single edits is only quick on short words).
const KNOWN:Record<string,number>={'kitten/sitting':3,'intention/execution':5,'sunday/saturday':3,'flaw/lawn':2};
const reference=(a:string,b:string)=>KNOWN[`${a}/${b}`]??editsBySearch(a,b);
const VERSIONS=[[recursionTrace,RECURSION_SOURCE],[memoTrace,MEMO_SOURCE],[tableTrace,TABLE_SOURCE],[twoRowsTrace,TWO_ROWS_SOURCE],[oneRowTrace,ONE_ROW_SOURCE]] as const;

test('the committed scene is what the builder makes: a prep, the base, one step per leap, a reflection',()=>{
 assert.ok(scene);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-last-edit','base','leap-1','leap-2','leap-3','leap-4','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(recursionTrace(WORD_A,WORD_B))));
 assert.deepEqual(scene.data.leap_1,JSON.parse(JSON.stringify(memoTrace(WORD_A,WORD_B))));
 assert.deepEqual(scene.data.leap_4,JSON.parse(JSON.stringify(oneRowTrace(WORD_A,WORD_B))));
 for(const step of scene.steps){
  assert.ok(lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file),step.id);
  assert.equal(scene.data[step.id.replace(/-/g,'_')].length,step.sliders[0].max+1);
 }
 assert.ok(scene.markdown.includes(`**Conceptual leaps: ${plan.leaps.length}.**`));
 assert.ok(scene.title.includes(`${plan.leaps.length} conceptual leaps`));
});
test('the plan documents every leap, and each leap step poses its question before its key points',()=>{
 assert.equal(plan.leaps.length,plan.versions.length-1);
 plan.leaps.forEach((leap,k)=>{
  assert.equal(leap.from,plan.versions[k]);assert.equal(leap.to,plan.versions[k+1]);
  for(const field of ['property','question','insight','validation','visualization','complexity'] as const)assert.ok(leap[field].length>5,`${leap.id}.${field}`);
  assert.ok(leap.prerequisites.length);
  for(const hint of leap.hints)assert.ok(hint.length>20,leap.id);
  assert.ok(scene.markdown.includes(`${k+1}. **${leap.title}.**`),leap.id);
  const step=scene.steps[k+2],frames=scene.data[`leap_${k+1}`] as Frame[];
  assert.ok(step.title.startsWith(`Leap ${k+1}: `));
  const ask=frames.findIndex(f=>f.message.includes(leap.question)),key=frames.findIndex(f=>f.message.startsWith('Key point 1'));
  assert.ok(ask>=0&&key>ask,leap.id);
  assert.ok(step.prompt.includes(leap.hints[0])&&step.prompt.includes(leap.hints[4]));
 });
});
test('the example, checked by hand: "horse" into "ros" takes 3 edits, and the table is the one worked out on paper',()=>{
 assert.deepEqual(distTable('horse','ros'),[[0,1,2,3],[1,1,2,3],[2,2,1,2],[3,2,2,2],[4,3,3,2],[5,4,4,3]]);
 assert.equal(editsBySearch('horse','ros'),3);
 const rec=recursionTrace(WORD_A,WORD_B).at(-1)!,memo=memoTrace(WORD_A,WORD_B).at(-1)!;
 assert.equal(rec.calls,77);assert.equal(memo.calls,28);
 // The recursion's call counts add up to its calls; the memo works out each pair it meets once.
 assert.equal((rec.asked as number[]).reduce((x,y)=>x+y,0),77);
 assert.equal((memo.memo as number[]).filter(x=>x>=0).length,18);assert.ok((memo.asked as number[]).every(x=>x<=3));
});
test('every trace is well formed, and every version gives the edit distance on many pairs of words',()=>{
 wellFormed(lastEditTrace(WORD_A,WORD_B,[[1,1],[2,2],[5,3]]),LAST_EDIT_SOURCE);
 for(const [a,b] of PAIRS){
  const want=reference(a,b);
  assert.equal(distTable(a,b)[a.length]![b.length],want,`${a}/${b}`);
  for(const [trace,source] of VERSIONS){
   if(trace===recursionTrace&&a.length+b.length>12)continue;  // exponential: the longer pairs are covered by the others
   const t=trace(a,b);wellFormed(t,source);assert.equal(t.at(-1)!.answer,want,`${a}/${b}`);
  }
  // The table version leaves the whole table; the row versions leave its last row.
  assert.deepEqual(tableTrace(a,b).at(-1)!.table,distTable(a,b).flat());
  assert.deepEqual(oneRowTrace(a,b).at(-1)!.row,distTable(a,b)[a.length]);
 }
});
test('the five versions agree with a search over single edits on every pair of short words',()=>{
 const ab=editAgreement(4,'ab');assert.equal(ab.pairs,961);assert.equal(ab.agree,ab.pairs);
 const abc=editAgreement(2,'abc');assert.equal(abc.agree,abc.pairs);
 // The reflection step quotes the count.
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes('961 pairs')));
 wellFormed(editReflectTrace(WORD_A,WORD_B,{...ab,maxLen:4,letters:'ab'}),ONE_ROW_SOURCE);
});
test('the prep step: one call for each outcome, each agreeing with the rule',()=>{
 const trace=lastEditTrace(WORD_A,WORD_B,[[1,1],[2,2],[5,3]]) as Frame[];
 const d=distTable(WORD_A,WORD_B);
 const done=trace.filter(f=>(f.same as number)>=0);
 assert.deepEqual(done.map(f=>f.same),[0,1,0]);
 for(const f of done){const i=f.i as number,j=f.j as number;assert.ok((f.outText as string).endsWith(String(d[i]![j])),f.outText as string);}
});
test('every Python source runs and gives the edit distance (python3)',t=>{
 const harness=`
import json, sys
job = json.load(sys.stdin); wrong = []
for src in job['sources']:
    ns = {}; exec(src, ns); name = src.split('(')[0].split()[-1]
    for a, b, want in job['cases']:
        if name == 'last_edit':
            continue
        if ns[name](a, b) != want: wrong.append([name, a, b])
# The prep function on its own: free on a match, else one more than the cheapest.
ns = {}; exec(job['sources'][0], ns)
if ns['last_edit'](True, 4, 4, 1) != 1 or ns['last_edit'](False, 2, 4, 3) != 3: wrong.append(['last_edit'])
print(json.dumps(wrong))`;
 const cases=PAIRS.map(([a,b])=>[a,b,reference(a,b)]);
 const sources=[LAST_EDIT_SOURCE,RECURSION_SOURCE,MEMO_SOURCE,TABLE_SOURCE,TWO_ROWS_SOURCE,ONE_ROW_SOURCE];
 const run=spawnSync('python3',['-I','-c',harness],{input:JSON.stringify({sources,cases}),encoding:'utf8'});
 if(run.error){t.skip('python3 is not here');return;}
 assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),[]);
});
test('every Illustration draws without problems',()=>{
 for(const [id,d] of Object.entries(editIllustrations(WORD_A,WORD_B)))assert.deepEqual(normalizeDiagram(d).problems,[],id);
 const files=lesson.codeFiles.filter((f:{id:string})=>f.id.startsWith(`${plan.id}-`));
 assert.equal(files.length,7);
 for(const f of files)assert.ok(f.structure&&f.recipe,f.id);
});
