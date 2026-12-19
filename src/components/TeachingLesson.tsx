import { getProblemLabel } from "../pedagogy/problem-labels";
import {useEffect,useState,useRef} from "react";
import type {Lesson} from "../content/types";
import type {Progress} from "../storage/progress";
import type {TeachingPath} from "../pedagogy/types";
import {resolveTeachingExample} from "../pedagogy/selectors";
import {getActivePack} from "../runtime";
import {Link,Sources,publishedProblemContent} from "./Common";
import {MathFormula} from "./Math";
import {WorkedExample} from "./StepByStep";
import {LessonSections} from "./LessonSections";

export function TeachingLesson({lesson:l,path,anchor,data,update}:{lesson:Lesson;path:TeachingPath;anchor?:string;data:Progress;update:(fn:(p:Progress)=>Progress)=>void}){
 const pack=getActivePack();const problems=publishedProblemContent();
 const targetsReference=!!anchor&&(anchor===`reference-${l.id}`||path.referenceSectionIds.includes(anchor)
   ||l.sections.some(section=>section.id===anchor || section.formulaIds?.includes(anchor)));
 const [referenceOpen,setReferenceOpen]=useState(targetsReference);
 const referenceRef=useRef<HTMLDetailsElement>(null);
 const pendingAnchor=useRef<string|undefined>(anchor);
 const [referenceNavigation,setReferenceNavigation]=useState(0);
 // A button requests reference navigation after the expanded DOM is committed.
 const openReference=()=>{pendingAnchor.current=undefined;setReferenceOpen(true);setReferenceNavigation(n=>n+1);};
 useEffect(() => {
   pendingAnchor.current = anchor;
   // A jump within the short lesson keeps a manually opened reference available.
   if (targetsReference || !anchor) setReferenceOpen(targetsReference);
 }, [anchor, targetsReference]);
 const waitsForCashDiagram = l.id === "T3-01" && anchor === "ratios-map";
 useEffect(() => {
   if (!anchor || pendingAnchor.current !== anchor) return;
   const reference = referenceRef.current;
   const scrollToTarget = () => {
     if (pendingAnchor.current !== anchor) return;
     const target = document.getElementById(anchor);
     // The cash diagram is lazy and expands the page above the ratio map.
     if (!target || (waitsForCashDiagram && !reference?.querySelector(".causal-diagram"))) return;
     target.scrollIntoView({ behavior:"instant" });
     pendingAnchor.current = undefined;
     observer?.disconnect();
   };
   const observer = waitsForCashDiagram ? new MutationObserver(scrollToTarget) : undefined;
   if (reference) observer?.observe(reference, { childList:true, subtree:true });
   const frame = requestAnimationFrame(scrollToTarget);
   return () => {
     cancelAnimationFrame(frame);
     observer?.disconnect();
   };
 }, [anchor, referenceOpen, waitsForCashDiagram]);
 useEffect(()=>{if(!referenceNavigation||!referenceOpen)return;const frame=requestAnimationFrame(()=>{referenceRef.current?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});referenceRef.current?.querySelector("summary")?.focus({preventScroll:true});});return()=>cancelAnimationFrame(frame);},[referenceNavigation]);
 const enhancements=pack.config.lessonEnhancements?.[l.id];
 const guidedIds = new Set(path.units.flatMap(unit => unit.practiceIds));
 const referencePractice = (l.practiceIds ?? []).flatMap(id => {
   const problem = !guidedIds.has(id) ? problems.find(item => item.id === id) : undefined;
   return problem ? [problem] : [];
 });
 return <>
 <div className="eyebrow">УЧЕБНИК / {l.id} · ОСНОВНОЙ МАРШРУТ</div><div className="page-heading compact"><div><h1>{l.title}</h1><p>{path.question}</p></div></div>
 <details className="mobile-toc"><summary>Основной маршрут · {path.units.length} частей</summary>{path.units.map(u=><Link key={u.id} to={`learn/${l.id}/path-${u.id}`}>{u.title}</Link>)}<button aria-expanded={referenceOpen} aria-controls={`reference-${l.id}`} onClick={openReference}>Открыть полный справочник</button></details>
 <div className="reading-layout"><article className="lesson-body">
 {path.units.map((unit,i)=>{const example=unit.exampleRef?resolveTeachingExample(unit.exampleRef,pack.content.lessons):undefined;return <section id={`path-${unit.id}`} className="lesson-section" key={unit.id}>
 <div className="section-index">{String(i+1).padStart(2,"0")}</div><h2>{unit.title}</h2><div className="business-scenario"><b>Экономический вопрос.</b> {unit.question}</div>
 {unit.mechanism.map((text,j)=><p key={j}>{text}</p>)}
 {unit.formulaIds.filter(id => l.id !== "T3-09" || id !== "gordon-next-dividend").map(id=>{const f=pack.content.formulas.find(f=>f.id===id);return f?<div className="panel" key={id}><h3>{f.title}</h3><MathFormula latex={f.latex}/><p>{f.framing}</p><small>Единицы: {f.units}</small><details><summary>Обозначения и границы применения</summary><ul>{f.symbols.map((s,j)=><li key={j}>{s.symbol}: {s.meaning} ({s.unit})</li>)}</ul>{f.domain.map((s,j)=><p key={j}>{s}</p>)}<Link continuesReference to={`formulas/${id}`}>Полная карточка формулы</Link></details></div>:null;})}
 {example && (!referenceOpen || unit.exampleRef?.lessonId !== l.id) && <WorkedExample example={example}/>}
 {l.id === "T3-09" && unit.formulaIds.includes("gordon-next-dividend") && (
   <p><Link continuesReference to="learn/T2-02/T2-F-DDM">Модель Гордона: предпосылки и формула</Link></p>
 )}
 {unit.recall&&<div className="recall"><p>{unit.recall.question}</p><details><summary>Сверить рассуждение</summary><p>{unit.recall.answer}</p></details></div>}
 <div className="panel"><h3>Теперь измените условия</h3>{unit.practiceIds.filter(id=>problems.some(p=>p.id===id)).map(id=><p key={id}><Link to={`practice/${id}`}>{getProblemLabel(problems.find(p=>p.id===id) ?? {id, title:id})}</Link></p>)}</div>
 </section>;})}
 <details ref={referenceRef} id={`reference-${l.id}`} style={{scrollMarginTop:100}} className="lesson-reference" open={referenceOpen} onToggle={e=>setReferenceOpen(e.currentTarget.open)}><summary>Полный разбор и справочник · все прежние разделы и примеры</summary>{referenceOpen&&<><p>Здесь сохранены подробные объяснения, дополнительные случаи и прежние адреса разделов. Это углубление основного маршрута.</p><p>{l.summary}</p><div className="mental-model"><span className="eyebrow">ПЕРВОНАЧАЛЬНАЯ ГЛАВНАЯ ИДЕЯ</span><p>{l.mentalModel}</p></div><nav aria-label="Разделы полного справочника">{l.sections.map(section=><p key={section.id}><Link to={`learn/${l.id}/${section.id}`}>{section.title}</Link></p>)}</nav><h2>Возможности полного раздела</h2><ul>{l.outcomes.map(x=><li key={x}>{x}</li>)}</ul>{enhancements?.beforeSections}<LessonSections sections={l.sections} showInitialScenario/>{enhancements?.afterSections}
 {referencePractice.length > 0 && <section aria-label="Задачи полного разбора"><h2>Самостоятельная практика по уроку</h2>
   <ul>{referencePractice.map(problem => <li key={problem.id}><Link to={`practice/${problem.id}`}>{getProblemLabel(problem)}</Link></li>)}</ul>
 </section>}</>}</details>
 <Sources refs={l.sourceRefs}/>{Object.keys(data.lessons).some(k=>k.startsWith(`${l.id}@`)&&k!==`${l.id}@${l.version}`)&&<p>Сохранена отметка чтения предыдущей версии; она остаётся в истории.</p>}<p>Отметка чтения относится к знакомству с уроком; она не устанавливает освоение и не заменяет решение новой задачи.</p><div className="row"><button className="button" onClick={()=>update(p=>({...p,lessons:{...p.lessons,[`${l.id}@${l.version}`]:new Date().toISOString()}}))}>{data.lessons[`${l.id}@${l.version}`]?"Прочитано · текущая версия":"Отметить прочитанным"}</button>{path.nextLessonId&&<Link className="button outline" to={`learn/${path.nextLessonId}`}>Следующий механизм →</Link>}</div>
 </article><aside className="toc"><span className="eyebrow">ОСНОВНОЙ МАРШРУТ</span>{path.units.map((unit,i)=><Link key={unit.id} to={`learn/${l.id}/path-${unit.id}`}><span>{i+1}</span>{unit.title}</Link>)}<button className="text-link" aria-expanded={referenceOpen} aria-controls={`reference-${l.id}`} onClick={openReference}>Открыть полный справочник</button><Link to="curriculum">Карта программы</Link></aside></div>
 </>;
}
