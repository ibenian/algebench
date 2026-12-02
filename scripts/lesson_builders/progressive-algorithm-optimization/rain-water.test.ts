import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HEIGHTS,waterOver,WATER_AT_SOURCE,waterAtTrace,BRUTE_SOURCE,bruteTrace,PREFIX_SOURCE,prefixTrace,ONE_ARRAY_SOURCE,oneTableTrace,TWO_POINTER_SOURCE,twoPointerTrace,rainAgreement} from './rain-water.js';
import type {Frame} from './algorithms.js';
import {TRAPPING_RAIN_WATER as plan} from './plan.js';

const lesson=JSON.parse(readFileSync(new URL('../../../scenes/draft/progressive-algorithm-optimization.json',import.meta.url),'utf8'));
const scene=lesson.scenes.find((s:{id:string})=>s.id===plan.id);
const wellFormed=(trace:Frame[],source:string)=>{
 const lines=source.split('\n');
 for(const f of trace)assert.ok(f.line>=1&&f.line<=lines.length&&lines[f.line-1]!.trim());
 assert.equal(trace.filter(f=>f.status==='Done').length,1);assert.equal(trace.at(-1)!.status,'Done');
 const keys=Object.keys(trace[0]!).sort().join();for(const f of trace)assert.equal(Object.keys(f).sort().join(),keys);
};
const LISTS=[HEIGHTS,[0],[1,0,1],[0,1,0,2,1,0,1,3,2,1,2,1],[4,2,0,3,2,5],[5,4,3,2,1],[1,2,3],[2,0,2,0,2]];

test('the committed scene is what the builder makes: a prep, the base, one step per leap, a reflection',()=>{
 assert.ok(scene);
 assert.deepEqual(scene.steps.map((s:{id:string})=>s.id),['prep-water-at','base','leap-1','leap-2','leap-3','compare']);
 assert.deepEqual(scene.data.base,JSON.parse(JSON.stringify(bruteTrace(HEIGHTS))));
 assert.deepEqual(scene.data.leap_3,JSON.parse(JSON.stringify(twoPointerTrace(HEIGHTS))));
 for(const step of scene.steps){
  assert.ok(lesson.codeFiles.find((f:{id:string})=>f.id===step.codeRef.file),step.id);
  assert.equal(scene.data[step.id.replace(/-/g,'_')].length,step.sliders[0].max+1);
 }
 plan.leaps.forEach((leap,k)=>{
  assert.equal(leap.from,plan.versions[k]);assert.equal(leap.to,plan.versions[k+1]);
  assert.ok(scene.markdown.includes(`${k+1}. **${leap.title}.**`),leap.id);
  const frames=scene.data[`leap_${k+1}`] as Frame[];
  assert.ok(frames.some(f=>f.message.includes(leap.question)),`${leap.id} poses its question`);
 });
});
test('every trace is well formed, and every version holds the water the rule gives, bar by bar',()=>{
 wellFormed(waterAtTrace(HEIGHTS,[1,2,6,4]),WATER_AT_SOURCE);
 for(const h of LISTS){
  const want=waterOver(h),total=want.reduce((a,b)=>a+b,0);
  for(const [trace,source] of [[bruteTrace(h),BRUTE_SOURCE],[prefixTrace(h),PREFIX_SOURCE],[oneTableTrace(h),ONE_ARRAY_SOURCE],[twoPointerTrace(h),TWO_POINTER_SOURCE]] as const){
   wellFormed(trace,source);
   assert.equal(trace.at(-1)!.total,total,`${h}`);assert.deepEqual(trace.at(-1)!.water,want,`${h}`);
  }
 }
 assert.equal(waterOver([0,1,0,2,1,0,1,3,2,1,2,1]).reduce((a,b)=>a+b,0),6);
});
test('the four versions agree on every short list of bars',()=>{
 const {arrays,agree}=rainAgreement(5,3);
 assert.equal(agree,arrays);
});
