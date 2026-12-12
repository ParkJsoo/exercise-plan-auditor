import type { VisitDraft, VisitFinal } from './visitModel';

const metricNames: Record<string, string> = { height: '키', weight: '체중', skeletalMuscle: '골격근량', fatMass: '체지방량', fatPercent: '체지방률' };

/** Visitor-facing projection: internal notes, unselected candidates and unselected measurements stay private. */
type Contents = Pick<VisitFinal,'draft'|'kind'|'selected'|'held'|'body'>;
export function previewGuide(draft:VisitDraft):Contents {
  const selected=draft.actions.filter(a=>a.status==='selected');
  return {draft,kind:selected.length?'practice':'explanation',selected,held:draft.actions.filter(a=>a.status==='held'),
    body:draft.body && draft.selectedMetrics.length ? {...draft.body,values:draft.body.values.filter(v=>draft.selectedMetrics.includes(v.metric))}:null};
}
export function VisitGuide({ final, version, preview=false }: { final: Contents; version: number; preview?:boolean }) {
  const { draft, selected, held, body } = final;
  return <article className="visit-guide" aria-label={preview ? '방문자용 안내문 미리보기' : '방문자용 확정 안내문'}>
    <header><span className="eyebrow">{preview ? '안내문 미리보기 · 미확정 초안' : '오늘의 상담 안내문'}</span><h1>{final.kind === 'practice' ? '함께 정한 실천 안내' : '설명·추가 확인 안내'}</h1><p>{draft.date} · 상담자 {draft.professional} · 안내문 {version}판{draft.organization && ` · ${draft.organization}`}</p></header>
    <section><h2>오늘의 요점</h2><p className="guide-question">{draft.reason} · {draft.question}</p><p>{draft.summary}</p></section>
    {draft.publicFacts && <section><h2>오늘 확인한 내용</h2><p>{draft.publicFacts}</p></section>}
    {body && <section><h2>함께 확인한 측정값</h2><p>{body.measuredOn} 측정 · {body.values.map(v => `${metricNames[v.metric] ?? v.metric} ${v.value} ${v.unit}`).join(' · ')}</p><p>측정 조건: {body.conditions || '미확인 — 비교 전 확인 필요'}{body.device && ` · ${body.device}`}</p></section>}
    {selected.length > 0 ? <section><h2>함께 정한 행동</h2>{selected.map((action, i) => <div key={action.id} className="guide-action"><h3>{i + 1}. {action.title}</h3><p>{action.recurrence === 'once' ? '한 번 확인' : '반복 실천'} · {action.when} · {action.where}</p><p>{action.method}</p>{action.kind === 'exercise' && <p>실행량: {action.amount} · 강도: {action.intensity} · 휴식: {action.rest}{action.minutes != null && ` · ${action.minutes}분`}{action.equipment && ` · ${action.equipment}`}</p>}<p><b>어려울 때</b> {action.alternative}</p>{action.adjustment && <p><b>조절·중단 조건</b> {action.adjustment}</p>}</div>)}</section> : <p className="guide-note">오늘 합의한 실행 행동은 없습니다. 이 안내는 구체 운동을 시작해도 된다는 승인이 아닙니다.</p>}
    {(draft.nextCheck || held.length > 0) && <section><h2>먼저 확인할 내용</h2>{draft.nextCheck && <p>{draft.nextCheck}</p>}{held.map(action => <p key={action.id}><b>실행 보류 · {action.title}</b> — {action.holdReason}</p>)}</section>}
    <footer>상담일 {draft.date} · 확인자 {draft.professional} · 안내문 {version}판</footer>
  </article>;
}
