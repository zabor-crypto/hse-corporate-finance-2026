import { useSolutionGuide } from "../../components/SolutionExplanation";
import { useEffect, useRef, useState } from 'react';
import type { Problem } from '../../content/types';
import type { AnswerRecord, Draft, Progress } from '../../storage/progress';
import { freeReviewIndices, toggleFreeReview } from '../../exam/ready-answer';
import { freeTextReviewNotes } from '../../exam/free-text-review-notes';
/** Shared by practice and exam; explanation, rubric and model are deliberately absent here. */
export function FreeTextEditor({p,draft,onChange}:{p:Problem;draft:Draft;onChange:(d:Draft)=>void}) {
  return <div className="answer-stage"><label htmlFor={`${p.id}-free-answer`}>Ответ своими словами</label>
    <textarea id={`${p.id}-free-answer`} aria-label="Свободный ответ" rows={6} value={draft.values.reasoning??''}
      onChange={e=>onChange({...draft,values:{...draft.values,reasoning:e.target.value}})}/>
    <small>Сохранится как черновик. После отправки появится рубрика для самопроверки; текст не оценивается автоматически.</small></div>;
}
/** Render only for a submitted record, always using that record's historical rubric. */
export function FreeTextFeedback({record,data,update,saveUpdate}:{record:AnswerRecord;data:Progress;update:(fn:(p:Progress)=>Progress)=>void;saveUpdate?:(fn:(p:Progress)=>Progress)=>Promise<void>}) {
  const p=record.problemSnapshot as Problem,checked=freeReviewIndices(record,data),rubric=p.reasoning;
  const guide = useSolutionGuide(record, p.id === record.problemId && p.version === record.version);
  const note = freeTextReviewNotes[`${record.problemId}@${record.version}`];
  const [saving,setSaving]=useState<'idle'|'writing'|'saved'|'error'|'unconfirmed'>('idle');
  const [saveError,setSaveError]=useState('');
  const generation=useRef(0),statusRecord=useRef(record.id);
  const localSaving=statusRecord.current===record.id?saving:'idle';
  useEffect(()=>()=>{generation.current++;},[record.id]);
  const persist=(fn:(p:Progress)=>Progress)=>{
    const token=++generation.current;
    statusRecord.current=record.id;
    setSaveError('');
    if(!saveUpdate){update(fn);setSaving('unconfirmed');return;}
    setSaving('writing');
    const failed=(error:unknown)=>{if(generation.current===token){setSaving('error');setSaveError(error instanceof Error?error.message:'Запись не завершена.');}};
    try {void saveUpdate(fn).then(()=>{if(generation.current===token)setSaving('saved');},failed);} catch(error){failed(error);}
  };
  return <section className="feedback"><h3>Свободный ответ · самопроверка</h3>
    <p>{record.userResponse.values.reasoning?.trim()?'Ответ записан.':'Ответ не представлен.'} Объективный балл за текст не выставляется.</p>
    <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{record.userResponse.values.reasoning}</p>
    {guide?.kind === "open" && <p>{guide.outline}</p>}
    {rubric&&<><h4>Пример содержательного объяснения</h4><p>{guide?.kind === "open" ? guide.sample : rubric.sampleAnswer}</p>
      <p>Формулировки могут отличаться: сверьте смысл каждого критерия, а не совпадение слов.</p>
      <fieldset><legend>Критерии самопроверки · отмечено {checked.length} из {rubric.rubric.length}</legend>
        {rubric.rubric.map((item,i)=><label className="rubric-item" key={i}><input type="checkbox" checked={checked.includes(i)} onChange={()=>persist(x=>toggleFreeReview(x,record,i))}/>{item}</label>)}
      </fieldset>
      <p role="status" aria-label="Сохранение отметок рубрики">
        {localSaving==='writing'?'Сохранение отметок…':localSaving==='saved'?'Отметки сохранены на устройстве.':localSaving==='error'?'Отметки не сохранены.':localSaving==='unconfirmed'?'Сохранение отметок не подтверждено.':'Самопроверка не меняет объективный балл.'}
      </p>
      <small>Дождитесь подтверждения записи перед перезагрузкой. При ошибке оставьте страницу открытой и экспортируйте прогресс.</small>
      {localSaving==='error'&&<><p role="alert">{saveError}</p><button type="button" onClick={()=>persist(x=>x)}>Повторить запись отметок</button></>}
      </>}
    {note && <><h4>Типичная ошибка</h4><p>{note.mistake}</p></>}
    {note?.alternative && <><h4>Другой способ объяснить</h4><p>{note.alternative}</p></>}
    {(p.commonErrors??[]).length>0&&<><h4>Что легко упустить</h4><ul>{(p.commonErrors??[]).map(e=><li key={e.code}>{e.message}</li>)}</ul></>}
    {(p.alternativeMethods??[]).length>0&&<><h4>Допустимые объяснения</h4><ul>{(p.alternativeMethods??[]).map((s,i)=><li key={i}>{s}</li>)}</ul></>}
  </section>;
}
