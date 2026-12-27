import { useEffect } from "react";
import { Link } from "../components/Common";
import { MathFormula } from "../components/Math";
import { examTopics } from "../exam/coverage";
import { studySheets } from "../exam/study-sheet-data";
import "../app/styles/study-sheets.css";

export function StudySheets({ anchor }: { anchor?: string }) {
  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView();
  }, [anchor]);
  return <div className="study-sheets formula-sheets">
    <header className="sheets-controls">
      <Link to="home/FINAL">К учебнику</Link>
      <h1>Рабочие листы A4</h1>
      <p>Расширенный авторский справочник для повторения · три страницы.</p>
      <p><a className="button" href={`${import.meta.env.BASE_URL}print/cflos-a4-v2.pdf`} target="_blank" rel="noopener">Формулы для печати · один лист A4, две стороны</a></p>
      <p><small>Авторский лист CFLOS · лицензия <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Формат экзамена основан на сведениях студента.</small></p>
      <p><small>Уточнение к формулам дефолта в блоке 06: под F понимается весь обещанный платёж. Для погашаемой купонной облигации подставьте сумму номинала и последнего купона.</small></p>
      <button className="button outline" onClick={() => window.print()}>Печать или сохранение PDF</button>
      <nav aria-label="Выбрать рабочий лист" className="sheet-picker">{studySheets.map(s=><Link key={s.id} to={`sheets/FINAL/sheet-${s.id}`}>Лист {s.id} · {s.title}</Link>)}</nav>
    </header>
    {studySheets.map(sheet=><article className="study-sheet panel" id={`sheet-${sheet.id}`} key={sheet.id}>
      <header className="sheet-heading"><div><p>CF · Learning OS / справочник перед экзаменом</p><h2>{sheet.title}</h2></div><span className="sheet-number">{sheet.id} / 3</span></header>
      <p className="sheet-convention">Ставки в формулах — доли: 12% = 0,12. Даты, валюту и масштаб денег согласуйте до расчёта.</p>
      <div className="sheet-formula-grid">{sheet.groups.map(group=><section className="sheet-formula-group" key={group.title} data-formula-sources={group.canonicalIds.join(" ")}>
        <h3>{group.title}</h3>
        <div className="sheet-equations">{group.latex.map((latex,i)=><MathFormula key={i} latex={latex}/>)}</div>
        <p className="sheet-symbols">{group.symbols}</p>
        <p><b>Единицы.</b> {group.units}</p>
        <p className="sheet-boundary"><b>Условие.</b> {group.condition}</p>
      </section>)}</div>
      <p className="sheet-footnote">Авторский комплект для повторения · не норматив экзамена · лист {sheet.id} из 3</p>
      <details className="sheet-web-navigation"><summary>Открыть объяснение и практику по этому листу</summary>
        {examTopics.filter(topic=>topic.skills.some(skill=>skill.sheet===sheet.id)).map(topic=><section key={topic.id}><h3>{topic.title}</h3><ul>{topic.skills.map(skill=><li key={skill.id}><Link to={`learn/${skill.reference}`}>{skill.title}</Link></li>)}</ul></section>)}
      </details>
    </article>)}
  </div>;
}
