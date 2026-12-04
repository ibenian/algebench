import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {normalizeDiagram} from '/structure/model.js';
import {S,longestOf,ALL_DISTINCT_SOURCE,allDistinctTrace,BRUTE_SOURCE,bruteTrace,GROW_SOURCE,growTrace,WINDOW_SOURCE,windowTrace,JUMP_SOURCE,jumpTrace,longestAgreement} from './longest-substring.js';
import {longestIllustrations} from './longest-substring-illustrations.js';
import type {Frame} from './algorithms.js';
import {LONGEST_SUBSTRING as plan} from './longest-substring-plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id===plan.id);
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
const STRINGS=[S,'a','abcabcbb','bbbbb','pwwkew','abba','dvdf','tmmzuxt','abcdefg','aab',' a b'];
// An independent reference: the longest window ending at each index, from the last index of every character.
const reference=(s:string)=>{let best=0;for(let j=0;j<s.length;j++){let i=j;while(i>0&&!s.slice(i,j+1).includes(s[i-1]!))i--;best=Math.max(best,j-i+1);}return best;};

test('the committed scene is what the builder makes: a prep, the base, one step per leap, a reflection',()=>{
 assert.ok(scene);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-all-distinct','base','leap-1','leap-2','leap-3','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(bruteTrace(S))));
 assert.deepEqual(scene.data.leap_3,JSON.parse(JSON.stringify(jumpTrace(S))));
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
 assert.ok(scene.markdown.includes(`**Conceptual leaps: ${plan.leaps.length}.**`));
});
test('the example makes every leap show: the window creeps, the map jumps, and the max guard is used',()=>{
 assert.equal(longestOf(S).best,6);
 const creeps=windowTrace(S).filter(f=>f.message.includes('One step of creeping')).length;
 assert.ok(creeps>=2,'the sliding window creeps more than once');
 const jumps=jumpTrace(S);
 assert.ok(jumps.some(f=>f.message.includes('past 3 characters at once')));
 assert.ok(jumps.some(f=>f.stale===1),'a stale last index behind left');
});
test('every trace is well formed, and every version finds the longest distinct substring',()=>{
 wellFormed(allDistinctTrace(S,[[0,3],[1,4],[3,8]]),ALL_DISTINCT_SOURCE);
 for(const s of STRINGS){
  const want=reference(s);
  assert.equal(longestOf(s).best,want,s);
  for(const [trace,source] of [[bruteTrace(s),BRUTE_SOURCE],[growTrace(s),GROW_SOURCE],[windowTrace(s),WINDOW_SOURCE],[jumpTrace(s),JUMP_SOURCE]] as const){
   wellFormed(trace,source);assert.equal(trace.at(-1)!.best,want,s);
  }
  const n=s.length;assert.equal(jumpTrace(s).at(-1)!.steps,n);assert.ok((windowTrace(s).at(-1)!.moves as number)<=2*n);
  assert.ok((windowTrace(s).at(-1)!.ops as number[]).every(x=>x>=1&&x<=2));
 }
 for(const [s,want] of [['abcabcbb',3],['bbbbb',1],['pwwkew',3],['abba',2],['dvdf',3]] as const)assert.equal(reference(s),want);
});
test('the prep: one call for each outcome, each agreeing with the rule',()=>{
 const trace=allDistinctTrace(S,[[0,3],[1,4],[3,8]]);
 const outs=trace.filter(f=>f.message.startsWith('Every character')||f.message.includes('A repeat, so')).map(f=>f.ok);
 assert.deepEqual(outs,[1,0,1]);
});
test('the four versions agree on every short string',()=>{
 const {strings,agree}=longestAgreement(6,3);
 assert.equal(strings,1093);assert.equal(agree,strings);
 assert.ok((scene.data.compare as Frame[]).some(f=>f.message.includes('1093 strings')));
});
test('every Python source runs and agrees with the reference',t=>{
 const harness=`
import json, sys
job = json.load(sys.stdin); wrong = []
for name, code in job['sources']:
    ns = {}; exec(code, ns)
    for s, want in job['cases']:
        if name == 'all_distinct':
            for i in range(len(s)):
                for j in range(i, len(s)):
                    if ns[name](s, i, j) != (len(set(s[i:j + 1])) == j - i + 1): wrong.append([name, s, i, j])
        elif ns[name](s) != want: wrong.append([name, s])
print(json.dumps(wrong))`;
 const sources=[['all_distinct',ALL_DISTINCT_SOURCE],['longest_brute',BRUTE_SOURCE],['longest_grow',GROW_SOURCE],['longest_window',WINDOW_SOURCE],['longest_jump',JUMP_SOURCE]];
 const cases=[...STRINGS,''].map(s=>[s,reference(s)]);
 const run=spawnSync('python3',['-I','-c',harness],{input:JSON.stringify({sources,cases}),encoding:'utf8'});
 if(run.error){t.skip('python3 is not here');return;}
 assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout),[]);
});
test('every Illustration draws without problems',()=>{
 for(const [id,d] of Object.entries(longestIllustrations(S))){
  const {problems}=normalizeDiagram(d);
  assert.deepEqual(problems,[],id);
 }
 for(const file of lesson.codeFiles.filter((f:{id:string})=>f.id.startsWith(`${plan.id}-`)))assert.ok(file.structure&&file.recipe,file.id);
});
