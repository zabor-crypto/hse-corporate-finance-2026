import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
const harness=vi.hoisted(()=>({slots:[] as any[],cursor:0,effects:[] as (()=>unknown)[]}));
const backend=vi.hoisted(()=>({open:vi.fn(),ack:vi.fn()}));
vi.mock('react',async importOriginal=>{
 const actual=await importOriginal<typeof import('react')>();
 const same=(a:any[],b:any[])=>a?.length===b?.length&&a.every((x,i)=>Object.is(x,b[i]));
 return {...actual,
  useRef:(value:any)=>{const i=harness.cursor++;return harness.slots[i]??(harness.slots[i]={current:value});},
  useState:(value:any)=>{const i=harness.cursor++;if(!(i in harness.slots))harness.slots[i]=typeof value==='function'?value():value;return [harness.slots[i],(next:any)=>{harness.slots[i]=typeof next==='function'?next(harness.slots[i]):next;}];},
  useCallback:(fn:any,deps:any[])=>{const i=harness.cursor++;if(!harness.slots[i]||!same(harness.slots[i].deps,deps))harness.slots[i]={fn,deps};return harness.slots[i].fn;},
  useEffect:(effect:()=>unknown,deps:any[])=>{const i=harness.cursor++;if(!harness.slots[i]||!same(harness.slots[i].deps,deps)){harness.slots[i]={deps};harness.effects.push(effect);}},
 };
});
vi.mock('../../src/storage/progressRepository',()=>({openProgressRepository:backend.open}));
vi.mock('../../src/storage/draftJournal',()=>({acknowledgeDrafts:backend.ack,getJournalError:()=>'',subscribeJournal:()=>()=>{}}));
import {useProgress} from '../../src/storage/useProgress';
import {blankProgress,type Progress,type AnswerRecord} from '../../src/storage/progress';
import {FreeTextFeedback} from '../../src/views/exam/ReadyAnswer';
function deferred(){let resolve!:()=>void,reject!:(e:Error)=>void;const promise=new Promise<void>((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
async function tick(){for(let i=0;i<8;i++)await Promise.resolve();}
function render<T>(fn:()=>T):T{harness.cursor=0;return fn();}
function effects(){for(const effect of harness.effects.splice(0))effect();}
function nodes(x:any):any[]{return Array.isArray(x)?x.flatMap(nodes):x&&typeof x==='object'?[x,...nodes(x.props?.children)]:[];}
function text(x:any):string{return Array.isArray(x)?x.map(text).join(''):typeof x==='string'||typeof x==='number'?String(x):x&&typeof x==='object'?text(x.props?.children):'';}
function status(tree:any){return text(nodes(tree).find(n=>n.props?.['aria-label']==='Сохранение отметок рубрики'));}
beforeEach(()=>{harness.slots=[];harness.cursor=0;harness.effects=[];vi.clearAllMocks();vi.stubGlobal('localStorage',{getItem:()=>null});vi.stubGlobal('indexedDB',{});});
afterEach(()=>vi.unstubAllGlobals());
describe('durable rubric acknowledgement (unit-controlled backend, no physical-IDB claim)',()=>{
 it('does not acknowledge before the transaction completes',async()=>{
  const gate=deferred();const repo={data:blankProgress(),revision:1,pending:{items:[]},legacyConflict:false,commit:vi.fn(()=>gate.promise),close:vi.fn()};backend.open.mockResolvedValue(repo);
  const hook=render(useProgress);effects();await tick();let done=false;
  const write=hook.updateAndSave(p=>({...p,archives:['rubric-test']})).then(()=>{done=true;});await tick();
  expect(repo.commit).toHaveBeenCalledTimes(1);expect(done).toBe(false);expect(backend.ack).toHaveBeenCalledTimes(1); // initialization only
  gate.resolve();await write;expect(done).toBe(true);expect(backend.ack).toHaveBeenCalledTimes(2);
 });
 it('rejects unavailable persistence although the old idle queue resolves; retains readable in-memory edit',async()=>{
  backend.open.mockRejectedValue(Error('IDB unavailable'));const hook=render(useProgress);effects();await tick();await hook.whenSaved();
  await expect(hook.updateAndSave(p=>({...p,archives:['memory-only']}))).rejects.toThrow('Постоянное хранилище недоступно');
  expect(hook.getCurrent().archives).toEqual(['memory-only']);
 });
 it('propagates failed transaction and allows an explicit retry without claiming success first',async()=>{
  const commit=vi.fn().mockRejectedValueOnce(Error('quota-full')).mockResolvedValueOnce(undefined);
  backend.open.mockResolvedValue({data:blankProgress(),revision:1,pending:{items:[]},legacyConflict:false,commit,close:vi.fn()});
  const hook=render(useProgress);effects();await tick();await expect(hook.updateAndSave(p=>({...p,archives:['retained']}))).rejects.toThrow('quota-full');
  expect(hook.getCurrent().archives).toEqual(['retained']);await expect(hook.updateAndSave(p=>p)).resolves.toBeUndefined();expect(commit).toHaveBeenCalledTimes(2);
 });
 it('rejects rubric mutation during import instead of acknowledging an unscheduled write',async()=>{
  const gate=deferred();backend.open.mockResolvedValue({data:blankProgress(),revision:1,pending:{items:[]},legacyConflict:false,commit:vi.fn(()=>gate.promise),acknowledgeArchivedJournals:()=>true,close:vi.fn()});
  const hook=render(useProgress);effects();await tick();const importing=hook.importData(blankProgress()),mutation=vi.fn(p=>p);
  await expect(hook.updateAndSave(mutation)).rejects.toThrow('Дождитесь завершения импорта');expect(mutation).not.toHaveBeenCalled();
  await tick();gate.resolve();await importing;
 });
});
const record={id:'written-1',problemId:'written',version:'1.0.0',userResponse:{values:{reasoning:'Own answer'},selected:[]},problemSnapshot:{answerFormat:'free-text',reasoning:{rubric:['Criterion one','Criterion two'],sampleAnswer:'Model'},commonErrors:[],alternativeMethods:[]}} as unknown as AnswerRecord;
describe('local rubric status generation guard',()=>{
 it('shows writing, ignores a stale acknowledgement, shows latest failure and retries the same marks',async()=>{
  const first=deferred(),second=deferred(),retry=deferred();let data:Progress=blankProgress();const transactions=[first,second,retry];
  const saveUpdate=vi.fn((fn:(p:Progress)=>Progress)=>{data=fn(data);return transactions[saveUpdate.mock.calls.length-1].promise;});
  const view=()=>render(()=>FreeTextFeedback({record,data,update:()=>{},saveUpdate}));let tree=view();effects();
  nodes(tree).find(n=>n.type==='input').props.onChange();tree=view();expect(status(tree)).toBe('Сохранение отметок…');
  nodes(tree).find(n=>n.type==='input').props.onChange();tree=view();first.resolve();await tick();expect(status(view())).toBe('Сохранение отметок…');
  second.reject(Error('disk-full'));await tick();tree=view();expect(status(tree)).toBe('Отметки не сохранены.');expect(text(tree)).toContain('disk-full');
  const before=JSON.stringify(data);nodes(tree).find(n=>n.type==='button'&&text(n)==='Повторить запись отметок').props.onClick();expect(JSON.stringify(data)).toBe(before);retry.resolve();await tick();expect(status(view())).toBe('Отметки сохранены на устройстве.');
 });
 it('does not carry an old acknowledgement into a different answer record',async()=>{
  const gate=deferred();let current=record;const view=()=>render(()=>FreeTextFeedback({record:current,data:blankProgress(),update:()=>{},saveUpdate:()=>gate.promise}));
  let tree=view();effects();nodes(tree).find(n=>n.type==='input').props.onChange();expect(status(view())).toBe('Сохранение отметок…');
  current={...record,id:'different-answer'};view();gate.resolve();await tick();expect(status(view())).toBe('Самопроверка не меняет объективный балл.');
 });
 it('never claims saved without an acknowledgement callback',()=>{
  let data=blankProgress();const update=(fn:(p:Progress)=>Progress)=>{data=fn(data);};const view=()=>render(()=>FreeTextFeedback({record,data,update}));let tree=view();effects();nodes(tree).find(n=>n.type==='input').props.onChange();tree=view();expect(status(tree)).toBe('Сохранение отметок не подтверждено.');
 });
});
