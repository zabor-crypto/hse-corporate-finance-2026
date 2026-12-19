import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { Problem } from '../../src/content/types';
import { gradeAttempt } from '../../src/engine/grading/attempt';
import { blankProgress, validProgress, validProblemSnapshot, saveProgress, loadProgress, mergeProgress, reasoningStatus } from '../../src/storage/progress';
import { encodeProgress, decodeProgress } from '../../src/storage/progressCodec';
import { gradeReadyAnswer, readyAnswerComplete, readyObjectiveSummary, toggleFreeReview, freeReviewIndices, type ReadyProblem } from '../../src/exam/ready-answer';
import { Exam } from '../../src/views/Exam';
import { FreeTextEditor, FreeTextFeedback } from '../../src/views/exam/ReadyAnswer';
const p:ReadyProblem={id:'TEST-FREE',version:'1.0.0',topicId:'T4',title:'Explain model choice',prompt:'Give your explanation.',difficulty:'L3',type:'steps',objective:'Explain',inputs:[],assumptions:[],stages:[],formulaIds:[],lessonId:'T4-01',solution:['MODEL_SECRET'],commonErrors:[{code:'SCALE',message:'A scale difference can reverse rankings.'}],sourceRefs:[],reviewStatus:'CONTENT_REVIEW_PENDING',oracleId:'test-only',alternativeMethods:['A valid paraphrase is allowed.'],answerFormat:'free-text',reasoning:{prompt:'PROMPT_SECRET',rubric:['criterion one','criterion two'],sampleAnswer:'MODEL_SECRET'}};
const draft={values:{reasoning:'Different scales require a comparison of incremental value.'},selected:[]};
function numeric():Problem {return {...p,answerFormat:undefined,stages:[{id:'n',label:'Return',expected:12.5,unit:'%',tolerance:.05,weight:1,errorCode:'NUMBER',hint:'hidden',solution:'12.5'}]} as Problem;}
describe('ready answers in the historical progress mechanism',()=>{
 it('reopens a finished historical free answer without displaying its schema carrier as a zero grade',()=>{
  const a=gradeReadyAnswer(p,draft,'exam');a.id='finished:'+p.id;
  const data={...blankProgress(),answers:[a],exam:{id:'finished',problemIds:[p.id],versions:{[p.id]:p.version},startedAt:a.timestamp,finishedAt:a.timestamp}};
  const html=renderToStaticMarkup(createElement(Exam,{data,update:()=>{}}));
  expect(html).toContain('не выставляются за свободный текст');expect(html).toContain('MODEL_SECRET');expect(html).not.toContain('0%');
 });

 it('requires actual text; no keyword or semantic score even for a false answer or paraphrase',()=>{
  expect(readyAnswerComplete(p,undefined)).toBe(false);expect(readyAnswerComplete(p,{values:{reasoning:'  \n'},selected:[]})).toBe(false);
  for(const text of ['IRR always dominates NPV','The scale and dates can reverse the comparison','']){
   const a=gradeReadyAnswer(p,{values:{reasoning:text},selected:[]},'exam');
   expect(a.objectiveScore).toBeUndefined();expect(a.assessedStageIds).toBeUndefined();expect(a.stageResults).toEqual([]);
   expect(readyObjectiveSummary([a]).score).toBeNull();expect(a.userResponse.values.reasoning).toBe(text);
  }
 });
 it('delegates objective grading unchanged including comma/sign/units and exact multi selection',()=>{
  const q=numeric(),d={values:{n:'  +12,50 '},units:{n:'percent'},selected:[]};
  const strip=(a:ReturnType<typeof gradeAttempt>)=>{const {id,timestamp,...rest}=a;return rest;};
  expect(strip(gradeReadyAnswer(q,d,'exam'))).toEqual(strip(gradeAttempt(q,d,'exam')));
  expect(gradeReadyAnswer(q,d,'exam').score).toBe(1);
  expect(gradeReadyAnswer(q,{...d,values:{n:'−12,5'}},'exam').score).toBe(0);
  expect(gradeReadyAnswer(q,{...d,units:{}},'exam').score).toBe(0);
  const multi={...q,type:'multi' as const,stages:[],options:[{id:'a',label:'a'},{id:'b',label:'b'},{id:'c',label:'c'}],correctOptionIds:['a','c']};
  expect(gradeReadyAnswer(multi,{values:{},selected:['c','a']},'exam').score).toBe(1);
  expect(gradeReadyAnswer(multi,{values:{},selected:['a','b','c']},'exam').score).toBe(0);
 });
 it('keeps mixed objective score denominator separate from free selfchecks',()=>{
  const a=gradeReadyAnswer(p,draft,'exam'),n=gradeReadyAnswer(numeric(),{values:{n:'12,5'},units:{n:'percent'},selected:[]},'exam');
  expect(readyObjectiveSummary([a,n])).toEqual({score:1,objectiveCount:1,freeCount:1,submittedFreeCount:1});
  let data={...blankProgress(),answers:[a,n]};data=toggleFreeReview(data,a,0);data=toggleFreeReview(data,a,1);
  expect(reasoningStatus(a,data)).toBe('SELF_REVIEWED');data=toggleFreeReview(data,a,0);
  expect(freeReviewIndices(a,data)).toEqual([1]);expect(reasoningStatus(a,data)).toBe('SUBMITTED_NOT_REVIEWED');
  expect(data.answers).toEqual([a,n]);expect(readyObjectiveSummary(data.answers).score).toBe(1);
 });
 it('roundtrips raw text, historical rubric and partial selfmarks through schema1, snapshot pool, duplicate import and reload',()=>{
  const a=gradeReadyAnswer(p,draft,'exam');let data={...blankProgress(),answers:[a],drafts:{'exam:session:TEST-FREE@1.0.0':draft}};
  data=toggleFreeReview(data,a,1) as typeof data;
  expect(validProgress(data)).toBe(true);expect(decodeProgress(encodeProgress(data))).toEqual(data);
  let raw='';const store={getItem:()=>raw,setItem:(_k:string,v:string)=>{raw=v;}};
  expect(saveProgress(store,data)).toBe(true);const reloaded=loadProgress(store).data;expect(reloaded).toEqual(data);
  const imported=mergeProgress(reloaded,JSON.parse(raw));expect(imported.answers).toEqual(data.answers);expect(freeReviewIndices(a,imported)).toEqual([1]);
  const changed={...p,reasoning:{...p.reasoning!,rubric:['new one','new two']}};expect(changed.reasoning.rubric).not.toEqual((reloaded.answers[0].problemSnapshot as Problem).reasoning!.rubric);
 });
 it('preserves distinct same-millisecond free selfchecks on self-import and ignores older imported reviews',()=>{
  const a=gradeReadyAnswer(p,draft,'exam'),timestamp='2026-12-18T12:00:00.000Z';
  const data={...blankProgress(),answers:[a],reasoningReviews:[{answerId:a.id,timestamp,checkedIndices:[0]},{answerId:a.id,timestamp,checkedIndices:[1]}]};
  const merged=mergeProgress(data,data);expect(merged.reasoningReviews).toHaveLength(2);expect(freeReviewIndices(a,merged)).toEqual([1]);
  const older={...blankProgress(),answers:[a],reasoningReviews:[{answerId:a.id,timestamp:'2026-12-17T12:00:00.000Z',checkedIndices:[0,1]}]};
  const restored=mergeProgress(merged,older);expect(freeReviewIndices(a,restored)).toEqual([1]);expect(reasoningStatus(a,restored)).toBe('SUBMITTED_NOT_REVIEWED');
 });
 it('rejects malformed new free snapshots and forged objective results without changing legacy validation',()=>{
  const a=gradeReadyAnswer(p,draft,'exam');expect(validProgress({...blankProgress(),answers:[a]})).toBe(true);
  for(const bad of [{...p,answerFormat:'unknown'},{...p,stages:numeric().stages},{...p,reasoning:{...p.reasoning!,rubric:['one']}}])expect(validProblemSnapshot(bad)).toBe(false);
  for(const bad of [{...a,objectiveScore:0},{...a,score:1},{...a,assessedStageIds:['n']},{...a,gradingProtocol:'objective-units-v3.0'}])expect(validProgress({...blankProgress(),answers:[bad]})).toBe(false);
  const legacy=gradeAttempt(numeric(),{values:{n:'12.5'},units:{n:'percent'},selected:[]},'exam');expect(validProgress({...blankProgress(),answers:[legacy]})).toBe(true);
 });
 it('does not expose the model/rubric before submission; renders persisted checked state afterward',()=>{
  const editor=renderToStaticMarkup(createElement(FreeTextEditor,{p,draft,onChange:()=>{}}));expect(editor).toContain('Свободный ответ');expect(editor).not.toContain('MODEL_SECRET');expect(editor).not.toContain('criterion one');expect(editor).not.toContain('PROMPT_SECRET');
  const a=gradeReadyAnswer(p,draft,'exam');const data=toggleFreeReview({...blankProgress(),answers:[a]},a,1);
  const result=renderToStaticMarkup(createElement(FreeTextFeedback,{record:a,data,update:()=>{}}));expect(result).toContain('MODEL_SECRET');expect(result).toContain('отмечено 1 из 2');expect(result.match(/checked=""/g)).toHaveLength(1);expect(result).not.toContain('0%');
 });
});
