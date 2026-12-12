import { createEntryId } from './entryId';
import type { Exercise, Plan, Session } from './model';
import { CARDS, defaultExerciseLoad, makeExercise, sessionMinutes, filterSessions, totals, validDate, sessionTimingReady } from './model';
import { Field } from './MemberEditor';
import { useEffect, useRef, useState } from 'react';

const timeLabel = (s: Session) => sessionTimingReady(s) ? `약 ${Math.ceil(sessionMinutes(s))}분` : '시간 계산 대기';

export function PlanEditor({ plan, rehab, selectedId, onSelect, onEdit, onAlternative, focusTarget, onFocusHandled }: {
  focusTarget?: { sessionId: string; exerciseId?: string } | null; onFocusHandled?: () => void;
  plan: Plan; rehab: boolean; selectedId: string; onSelect: (id: string) => void; onEdit: (fn: (p: Plan) => void) => void;
  onAlternative: (scope: 'exercise' | 'session' | 'week', session: Session, exercise?: Exercise) => void;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'day' | 'week' | 'month' | 'period'>('week');
  const [anchor, setAnchor] = useState(plan.startDate);
  const selectedDate = plan.sessions.find(s => s.id === selectedId)?.date;
  useEffect(() => {
    if (selectedDate && validDate(selectedDate)) setAnchor(selectedDate);
  }, [selectedId, selectedDate]);
  const sessions = filterSessions(plan, view, anchor);
  const undatedSelection = plan.sessions.find(s => s.id === selectedId && !validDate(s.date));
  const selected = undatedSelection ?? sessions.find(s => s.id === selectedId) ?? sessions[0];
  const changeSession = (patch: Partial<Session>) => {
    if (selected) onSelect(selected.id);
    onEdit(p => { const s = p.sessions.find(s => s.id === selected?.id); if (s) Object.assign(s, patch); });
  };
  const changeExercise = (id: string, patch: Partial<Exercise>) => onEdit(p => { const e = p.sessions.flatMap(s => s.exercises).find(e => e.id === id); if (e) Object.assign(e, patch); });
  function changeKind(exercise: Exercise, kind: Exercise['kind']) {
    const usesDefault = !rehab && !exercise.sourceQuote.trim() && exercise.load === defaultExerciseLoad(exercise.kind);
    changeExercise(exercise.id, { kind, load: usesDefault ? defaultExerciseLoad(kind) : exercise.load });
  }
  const summary = totals(sessions);
  useEffect(() => {
    if (!focusTarget || selected?.id !== focusTarget.sessionId) return;
    const selector = focusTarget.exerciseId ? `[data-exercise-id="${CSS.escape(focusTarget.exerciseId)}"]` : '.session-editor';
    const target = editor.current?.querySelector<HTMLElement>(selector);
    if (!target) return;
    if (target instanceof HTMLDetailsElement) target.open = true;
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
    onFocusHandled?.();
  }, [focusTarget, selected?.id, anchor]);
  return <div ref={editor} className="plan-editor" tabIndex={-1}>
    <div className="section-top"><div><span className="eyebrow">ONE PLAN · v{plan.revision}</span><h2>계획 작업실</h2></div><button onClick={() => onEdit(p => { const s = { id: createEntryId(), date: anchor, title: '새 세션', exercises: [] }; p.sessions.push(s); onSelect(s.id); })}>+ 세션 추가</button></div>
    <div className="view-controls"><div className="segmented" aria-label="계획 기간 보기">{([['day', '일'], ['week', '주'], ['month', '월'], ['period', '기간']] as const).map(([key, text]) => <button key={key} aria-pressed={view === key} onClick={() => { onSelect(''); setView(key); }}>{text}</button>)}</div><Field label="보기 기준일" type="date" value={anchor} onChange={value => { onSelect(''); setAnchor(value); }} /></div>
    <p className="muted">{plan.startDate} 시작 · {plan.weeks}주 · {plan.timezone}. 주 보기는 월~일, 월 보기는 달력 기준입니다. 횟수 제한과 주간 대안은 시작일부터 7일 구간을 사용합니다.</p>
    <div className="plan-metrics"><span><strong>{sessions.length}</strong> 세션</span>{sessions.every(sessionTimingReady) ? <><span>예상 <strong>{Math.ceil(summary.minutes)}</strong>분</span><span>저항 <strong>{summary.sets}</strong>세트</span><span>유산소 <strong>{summary.aerobicMinutes}</strong>분</span></> : <span>실행량·휴식 미확인 · 합계 계산 대기</span>}</div>
    <ul className="schedule-list">{sessions.map(s => <li key={s.id}><button aria-pressed={selected?.id === s.id} onClick={() => onSelect(s.id)}><span>{s.date}</span><strong>{s.title}</strong><span>{s.exercises.length}개 운동 · {timeLabel(s)}</span></button></li>)}</ul>
    {!sessions.length && <div className="empty-state">이 구간에는 예정된 세션이 없습니다. 휴식 구간으로 두거나 세션을 추가하세요.</div>}
    {selected && <section className="session-editor" tabIndex={-1} aria-label="선택 세션 편집"><div className="section-top"><h3>{selected.title}</h3><div className="button-row"><button onClick={() => onAlternative('session', selected)}>세션 대안</button><button onClick={() => onAlternative('week', selected)}>주간 대안</button></div></div>
      <div className="field-pair"><Field label="세션 날짜" type="date" value={selected.date} onChange={date => changeSession({ date })} /><Field label="세션 이름" value={selected.title} onChange={title => changeSession({ title })} /></div>
      <p className="muted">{timeLabel(selected)} · 저항운동은 반복당 3초 가정, 세트 사이 휴식과 운동 간 전환 30초를 포함합니다. 실제 속도는 현장에서 확인하세요.</p>
      {selected.exercises.map((exercise, index) => <details className="exercise-card" tabIndex={-1} data-exercise-id={exercise.id} key={exercise.id} open={index === 0}>
        <summary><span className="exercise-index">{index + 1}</span><span><strong>{exercise.name || '운동 이름 확인 필요'}</strong><small>{exercise.kind === 'resistance' ? `${exercise.sets ?? '?'}세트 × ${exercise.reps ?? '?'}회` : `${exercise.minutes ?? '?'}분`} · {exercise.intensity || '강도 확인 필요'}</small></span></summary>
        <div className="exercise-fields">
          <div className="field-pair"><Field label="운동 이름" value={exercise.name} onChange={name => changeExercise(exercise.id, { name, cardId: 'custom' })} /><label className="studio-field"><span>운동 종류</span><select aria-label="운동 종류" value={exercise.kind} onChange={e => changeKind(exercise, e.target.value as Exercise['kind'])}><option value="resistance">저항운동</option><option value="aerobic">유산소</option><option value="mobility">가동성·준비·정리</option></select></label></div>
          <Field label="운동 목적" value={exercise.purpose} onChange={purpose => changeExercise(exercise.id, { purpose })} />
          <div className="field-triple">{exercise.kind === 'resistance' ? <><Field label="세트" type="number" min={1} value={exercise.sets} onChange={v => changeExercise(exercise.id, { sets: v === '' ? null : Number(v) })} /><Field label="세트당 반복" type="number" min={1} value={exercise.reps} onChange={v => changeExercise(exercise.id, { reps: v === '' ? null : Number(v) })} /></> : <Field label="운동 시간 (분)" type="number" min={0} value={exercise.minutes} onChange={v => changeExercise(exercise.id, { minutes: v === '' ? null : Number(v) })} />}<Field label="세트 사이 휴식 (초)" type="number" min={0} value={exercise.restSeconds} onChange={v => changeExercise(exercise.id, { restSeconds: v === '' ? null : Number(v) })} /></div>
          <Field label="필요 장비" value={exercise.equipment} onChange={equipment => changeExercise(exercise.id, { equipment })} />
          <Field label="강도·척도" value={exercise.intensity} onChange={intensity => changeExercise(exercise.id, { intensity })} />
          <Field label="부하 또는 현장 부하 결정 방법" value={exercise.load} onChange={load => changeExercise(exercise.id, { load })} />
          <Field label="수행 설명" value={exercise.instructions} onChange={instructions => changeExercise(exercise.id, { instructions })} />
          <Field label="조절·중단·재확인 조건" value={exercise.adjustment} onChange={adjustment => changeExercise(exercise.id, { adjustment })} />
          {exercise.sourceQuote && <blockquote><span>원문</span>{exercise.sourceQuote}</blockquote>}
          <div className="button-row"><button onClick={() => onAlternative('exercise', selected, exercise)}>운동 대안 비교</button><button className="danger-quiet" onClick={() => changeSession({ exercises: selected.exercises.filter(e => e.id !== exercise.id) })}>이 운동 삭제</button></div>
        </div>
      </details>)}
      <label className="studio-field"><span>추가할 운동</span><select aria-label="추가할 운동" defaultValue="" onChange={e => { if (e.target.value) changeSession({ exercises: [...selected.exercises, makeExercise(e.target.value)] }); e.target.value = ''; }}><option value="">운동 선택…</option>{CARDS.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}<option value="custom">직접 작성</option></select></label>
      <button className="danger-quiet" onClick={() => { onEdit(p => { p.sessions = p.sessions.filter(s => s.id !== selected.id); }); onSelect(''); }}>이 세션 삭제 / 휴식으로 변경</button>
    </section>}
    <section className="period-notes" tabIndex={-1}><h3>기간 목표와 재검토</h3><Field label="다음 확인 시점" type="date" value={plan.checkpoint} onChange={checkpoint => onEdit(p => { p.checkpoint = checkpoint; })} /><Field label="진도 변경 조건" value={plan.progression} onChange={progression => onEdit(p => { p.progression = progression; })} /><p className="muted">시간이 지났다는 이유로 자동 증량하거나 재활 단계를 올리지 않습니다. 이후 주차도 같은 계획에서 직접 편집합니다.</p></section>
  </div>;
}
