import { PeriodComparison } from './PeriodComparison';
import { isoWeekday, weekdayNames } from './weekdays';
import { PlanBasis } from './PlanBasis';
import { CircuitEditor } from './CircuitEditor';
import { facility, facilityLimit } from './facility';
import { OrderComparison, orderName } from './OrderComparison';
import { directed, keyOf, omissions, pendingComparison } from './rehabOrders';
import { allowedExercise, resistanceSelection } from './model';
import { SideFields } from './SideFields';
import { detachHandTool, handChange, replaceHandTool, ambiguousVariant, kneeVariantQuestion, sideInfo, sideOf, updateSetup } from './sideMovement';
import { impactLimit } from './impact';
import { suspension, suspensionLimit } from './suspension';
import { checkExecution, siteRule, secondsLabel } from './sideDose';
import { everyday, manualCards, inventoryHint, timingHint, sideTimingHint } from './everyday';
import { AllocationFields, PlaceSelect } from './InventoryEditor';
import { allocationLabel, placeAt, resetStrapChecks } from './inventory';
import { assignStock, sessionEnvironment } from './sessionEquipment';
import { setupLabel } from './tools';
import { createEntryId } from './entryId';
import type { Member, Exercise, ExerciseField, Plan, Session } from './model';
import { CARDS, EXERCISE_FIELD_LABELS, defaultExerciseLoad, makeExercise, sessionTimeText, filterSessions, totals, validDate, sessionTimingReady } from './model';
import { Field, ToolFields } from './MemberEditor';
import { useEffect, useRef, useState } from 'react';


const exerciseInputId = (exerciseId: string, field: ExerciseField) => `plan-exercise-${exerciseId}-${field}`;
const exerciseInput = (exerciseId: string, field: ExerciseField) => ({
  inputId: exerciseInputId(exerciseId, field), label: EXERCISE_FIELD_LABELS[field],
});
export type PlanFocusTarget = { date?: boolean; circuit?: boolean; sessionId: string; exerciseId?: string; field?: ExerciseField };

export function PlanEditor({ plan, rehab, member, selectedId, onSelect, onEdit, onAlternative, focusTarget, onFocusHandled }: {
  focusTarget?: PlanFocusTarget | null; onFocusHandled?: () => void;
  plan: Plan; rehab: boolean; member: Member; selectedId: string; onSelect: (id: string) => void; onEdit: (fn: (p: Plan) => void) => void;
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
  const protocol=member.rehab;
  const selection = selected && resistanceSelection(member,selected);
  const selectable = (card: typeof CARDS[number]) => !selection || card.kind!=='resistance' ||
    (!selection.problem && selection.available.includes(card));
  const ready=(s:Session)=>sessionTimingReady(s,protocol);
  const timeLabel=(s:Session)=>ready(s)?'약 '+sessionTimeText(s):'시간 계산 대기';
  const book = member.inventory;
  const place = book && placeAt(book,selected?.placeId);
  function newExercise(id:string) {
    if (rehab || !selected) return makeExercise(id);
    return assignStock(member,selected,makeExercise(id,sessionEnvironment(member,selected).tools));
  }
  const changeSession = (patch: Partial<Session>) => {
    if (selected) onSelect(selected.id);
    onEdit(p => { const s = p.sessions.find(s => s.id === selected?.id); if (s) Object.assign(s, patch); });
  };
  const addExercise = (id:string) => {
    if (!selected || !id) return;
    const exercises = [...selected.exercises];
    const order=protocol?.allowed.find(row=>keyOf(row)===id);
    if(protocol && !order) return;
    const item = order ? assignStock(member,selected,allowedExercise(order),true) : newExercise(id);
    const cool = exercises.findIndex(e=>e.cardId==='cool-down');
    if (everyday(id) && cool >= 0) exercises.splice(cool,0,item);
    else exercises.push(item);
    changeSession({exercises});
    if (order || everyday(id)) requestAnimationFrame(()=>{
      const details = editor.current?.querySelector<HTMLDetailsElement>(`[data-exercise-id="${CSS.escape(item.id)}"]`);
      if (details) {
        details.open=true;
        details.focus({preventScroll:true});
        details.scrollIntoView({block:'start'});
      }
    });
  };
  const changeExercise = (id: string, patch: Partial<Exercise>) => {
    const current=selected?.exercises.find(e=>e.id===id);
    const change=current && handChange(sideOf(current),current,patch);
    if (change) {
      if (change==='detach') {
        if (!window.confirm(detachHandTool)) return;
        patch.allocation=undefined;
      }
      if (change==='equipment' && !window.confirm(replaceHandTool)) return;
      const mode=change==='side' ? patch.sideDose?.mode : current.sideDose?.mode;
      Object.assign(patch,{intensity:'',load:'',instructions:'',adjustment:'',
        tools:patch.allocation?.primary?.tools,sideDose:change==='detach' ? undefined : {mode}});
    }
    onEdit(p => {
      const e = p.sessions.flatMap(s => s.exercises).find(e => e.id === id);
      if (!e) return;
      if (checkExecution(sideOf(e)) && e.allocation && ('load' in patch || 'instructions' in patch || 'intensity' in patch))
        e.allocation.conditions=undefined;
      if (everyday(e.cardId,e.name)) {
        if ('sets' in patch || 'reps' in patch || 'restSeconds' in patch || 'kind' in patch || 'equipment' in patch ||
            'tools' in patch || 'name' in patch || ('allocation' in patch && patch.allocation?.conditions===undefined)) e.blockMinutes=null;
        if (e.allocation && ('kind' in patch || 'tools' in patch || 'name' in patch)) e.allocation.conditions='tools' in patch ? resetStrapChecks(e.allocation) : undefined;
      }
      if (patch.name!==undefined && (sideOf(e) || everyday('',patch.name)?.sideType) &&
          everyday(e.cardId,e.name)?.id!==everyday('',patch.name)?.id) {
        Object.assign(e,{sideDose:undefined,sets:null,reps:null,restSeconds:null,minutes:null,allocation:undefined,blockMinutes:null});
      }
      Object.assign(e, patch);
    });
  };
  const executionFields=(exercise:Exercise)=><>
    <Field {...exerciseInput(exercise.id, 'intensity')} value={exercise.intensity} onChange={intensity => changeExercise(exercise.id, { intensity })} />
    <Field {...exerciseInput(exercise.id, 'load')} value={exercise.load} onChange={load => changeExercise(exercise.id, { load })} />
    <Field {...exerciseInput(exercise.id, 'instructions')} value={exercise.instructions} onChange={instructions => changeExercise(exercise.id, { instructions })} />
  </>;
  function changeKind(exercise: Exercise, kind: Exercise['kind']) {
    const usesDefault = !rehab && !exercise.sourceQuote.trim() && exercise.load === defaultExerciseLoad(exercise.kind);
    changeExercise(exercise.id, { kind, load: usesDefault ? defaultExerciseLoad(kind) : exercise.load });
  }
  const summary = totals(sessions);
  useEffect(() => {
    if (!focusTarget || selected?.id !== focusTarget.sessionId) return;
    const { exerciseId, field } = focusTarget;
    const exercise = exerciseId && editor.current?.querySelector<HTMLDetailsElement>(`[data-exercise-id="${CSS.escape(exerciseId)}"]`);
    if (exercise) exercise.open = true;
    const control = focusTarget.date ? editor.current?.querySelector<HTMLInputElement>('.session-editor input[type="date"]') :
      exercise && field && exercise.querySelector<HTMLInputElement>(`#${CSS.escape(exerciseInputId(exerciseId, field))}`);
    const target = (focusTarget.circuit && editor.current?.querySelector<HTMLElement>('.circuit-editor')) || control || exercise || editor.current?.querySelector<HTMLElement>('.session-editor');
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: control ? 'center' : 'start' });
    onFocusHandled?.();
  }, [focusTarget, selected?.id, anchor]);
  return <div ref={editor} className="plan-editor" tabIndex={-1}>
    <div className="section-top"><div><span className="eyebrow">ONE PLAN · v{plan.revision}</span><h2>계획 작업실</h2></div><button onClick={() => onEdit(p => { const s = { id: createEntryId(), date: anchor, title: '새 세션', exercises: [] }; p.sessions.push(s); onSelect(s.id); })}>+ 세션 추가</button></div>
    <div className="view-controls"><div className="segmented" aria-label="계획 기간 보기">{([['day', '일'], ['week', '주'], ['month', '월'], ['period', '기간']] as const).map(([key, text]) => <button key={key} aria-pressed={view === key} onClick={() => { onSelect(''); setView(key); }}>{text}</button>)}</div><Field label="보기 기준일" type="date" value={anchor} onChange={value => { onSelect(''); setAnchor(value); }} /></div>
    <p className="muted">{plan.startDate} 시작 · {plan.weeks}주 · {plan.timezone}. 주 보기는 월~일, 월 보기는 달력 기준입니다. 횟수 제한과 주간 대안은 시작일부터 7일 구간을 사용합니다.</p>
    <div className="plan-metrics"><span><strong>{sessions.length}</strong> 세션</span>{sessions.every(ready) ? <><span>예상 <strong>{sessions.some(s=>s.exercises.some(sideOf))?secondsLabel(Math.round(summary.minutes*60)):Math.ceil(summary.minutes)+"분"}</strong></span><span>저항 <strong>{summary.sets}</strong>세트</span><span>유산소 <strong>{summary.aerobicMinutes}</strong>분</span></> : <span>실행량·휴식 미확인 · 합계 계산 대기</span>}</div>
    <ul className="schedule-list">{sessions.map(s => <li key={s.id}><button aria-pressed={selected?.id === s.id} onClick={() => onSelect(s.id)}><span>{s.date}{validDate(s.date) && ' ('+weekdayNames[isoWeekday(s.date)-1]+')'}</span><strong>{s.title}{book && ' · '+(placeAt(book,s.placeId)?.name || '장소 확인')}</strong><span>{s.exercises.length}개 운동 · {timeLabel(s)}</span></button></li>)}</ul>
    {!sessions.length && <div className="empty-state">이 구간에는 예정된 세션이 없습니다. 휴식 구간으로 두거나 세션을 추가하세요.</div>}
    <PeriodComparison member={member} plan={plan} onSelect={session=>{
      setAnchor(session.date);onSelect(session.id);
      requestAnimationFrame(()=>{
        const section=editor.current?.querySelector<HTMLElement>('.session-editor');
        section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});
      });
    }}/>
    {selected && <section className="session-editor" tabIndex={-1} aria-label="선택 세션 편집"><div className="section-top"><h3>{selected.title}</h3><div className="button-row"><button onClick={() => onAlternative('session', selected)}>세션 대안</button><button onClick={() => onAlternative('week', selected)}>주간 대안</button></div></div>
      <div className="field-pair"><Field label="세션 날짜" type="date" value={selected.date} onChange={date => changeSession({ date })} /><Field label="세션 이름" value={selected.title} onChange={title => changeSession({ title })} /></div>
      {member.availableWeekdays && <p className="muted">가능 요일 · {member.availableWeekdays.map(d=>weekdayNames[d-1]).join('·') || '선택 필요'}
        {validDate(selected.date) && !member.availableWeekdays.includes(isoWeekday(selected.date)) && <strong> · 선택한 날짜는 가능 요일 밖입니다.</strong>}</p>}
      {book && <PlaceSelect book={book} label="회차 운동 장소" value={selected.placeId} onChange={placeId=>changeSession({placeId})} />}
      <p className="muted">{timeLabel(selected)} · {protocol && pendingComparison(protocol,selected) ? '가져온 운동과 지시를 먼저 대조하세요.' : selected.exercises.some(sideOf) ? sideTimingHint : selected.exercises.some(e=>everyday(e.cardId,e.name)) ? timingHint : '저항운동은 반복당 3초 가정, 세트 사이 휴식과 운동 간 전환 30초를 포함합니다.'} 실제 속도는 현장에서 확인하세요.</p>
      <PlanBasis member={member} plan={plan} session={selected}/>
      {selection && <section className="order-note" aria-label="저항운동 선택 기준">
        <strong>확인한 저항운동만 사용</strong>
        {selection.problem ? <p>{selection.problem}</p> : <>
          <p>이 회차의 후보 · {selection.available.map(card=>card.name).join(', ')}</p>
          {selection.missing.length>0 && <p>장비·설정 확인 필요 · {selection.missing.join(', ')}</p>}
          {selection.available.length===1 && <p>후보가 한 가지입니다. 이 구성으로 목표를 충족하는지 확인하세요.</p>}
        </>}
      </section>}
      {protocol && <div className="order-note"><strong>이 회차의 허용 지시</strong>
        {pendingComparison(protocol,selected)?<p>먼저 가져온 각 운동을 허용 지시와 대조하세요. 대조가 끝나면 누락된 지시를 표시합니다.</p>:omissions(protocol,selected,row=>allowedExercise(row).name).map((msg,i)=><p key={i}>{msg}</p>)}
        <p>필수 운동은 각각 한 번, 택일은 묶음마다 하나입니다. 아래에서 선택 운동도 추가할 수 있습니다.</p>
        <label className="studio-field"><span>허용 지시 추가</span><select aria-label="허용 지시 추가" value="" disabled={protocol.status!=='confirmed'}
          onChange={e=>addExercise(e.target.value)}>
          <option value="">이 회차에 추가할 운동…</option>
          {protocol.allowed.map((row,i)=><option key={i} value={keyOf(row)}>{orderName(row)}</option>)}
        </select></label>
        {protocol.status!=='confirmed' && <p>먼저 회원 정보에서 프로토콜을 확인하세요.</p>}
      </div>}
      {selected.exercises.map((exercise, index) => <details className="exercise-card" tabIndex={-1} data-exercise-id={exercise.id} key={exercise.id} open={index === 0}>
        <summary><span className="exercise-index">{index + 1}</span><span><strong>{exercise.name || '운동 이름 확인 필요'}</strong><small>{sideOf(exercise) ? sideInfo(exercise)?.summary.replaceAll('\n',' · ') || '수행 방식 확인' : exercise.kind === 'resistance' ? `${exercise.sets ?? '?'}세트 × ${exercise.reps ?? '?'}회` : `${exercise.minutes ?? '?'}분`} · {exercise.intensity || '강도 확인 필요'}</small>
          {(allocationLabel(exercise.allocation) || setupLabel(exercise.equipment, exercise.tools)) && <small>{allocationLabel(exercise.allocation) || setupLabel(exercise.equipment, exercise.tools)}</small>}</span></summary>
        <div className="exercise-fields">
          {protocol && <OrderComparison rehab={protocol} exercise={exercise} onApply={row=>{
            if (!window.confirm('이 운동의 수행 조건과 장비 배정을 선택한 지시로 바꿀까요? 원문은 유지됩니다.')) return;
            const corrected=assignStock(member,selected,allowedExercise(row),true);
            changeSession({exercises:selected.exercises.map(e=>e.id===exercise.id?
              {...corrected,id:e.id,sourceQuote:e.sourceQuote}:e)});
          }}/>}
          <div className="field-pair"><Field {...exerciseInput(exercise.id, 'name')} value={exercise.name} onChange={name => changeExercise(exercise.id, { name, cardId: 'custom' })} /><label className="studio-field"><span>운동 종류</span><select aria-label="운동 종류" value={exercise.kind} onChange={e => changeKind(exercise, e.target.value as Exercise['kind'])}><option value="resistance">저항운동</option><option value="aerobic">유산소</option><option value="mobility">가동성·준비·정리</option></select></label></div>
          {!rehab && member.goal!=='rehab' && ambiguousVariant(exercise.name) &&
            <div className="scope-note">
              {facilityLimit(ambiguousVariant(exercise.name)) ? <p>{facilityLimit(ambiguousVariant(exercise.name))}</p> : ambiguousVariant(exercise.name)==='unsupported-suspension' ? <p>{suspensionLimit}</p> : ambiguousVariant(exercise.name)==='unsupported-impact' ? <p>{impactLimit}</p> : <p>{exercise.sourceQuote && '원문과 대조해 '}동작을 확인하세요. 다른 동작이면 자세와 지지물이 드러나도록 이름을 수정하세요.</p>}
              {exercise.sourceQuote && <blockquote>{exercise.sourceQuote}</blockquote>}
              {manualCards.filter(c=>c.id===ambiguousVariant(exercise.name) || (exercise.name===kneeVariantQuestion && c.id==='seated-knee')).map(card=>
                <button type="button" key={card.id} onClick={()=>{
                  const limit=siteRule(card.sideType);
                  if (limit && !window.confirm(limit+' 원문과 같은 동작인지 확인했나요? 이 동작의 기본 설명을 넣고 실행량과 조건은 다시 확인합니다.')) return;
                  changeExercise(exercise.id,{cardId:card.id,name:card.name,kind:card.kind,equipment:card.equipment,tools:undefined,
                    ...(limit ? {purpose:card.purpose,instructions:card.instructions,load:'',intensity:'',adjustment:''} : {}),
                    ...(exercise.name===kneeVariantQuestion ? {load:'',instructions:''} : {})});
                }}>{card.id==='seated-knee' ? '추가 중량 없는 앉은 무릎 펴기' : card.name}로 확인</button>)}
            </div>}
          <Field {...exerciseInput(exercise.id, 'purpose')} value={exercise.purpose} onChange={purpose => changeExercise(exercise.id, { purpose })} />
          {sideOf(exercise) ? <SideFields setup={directed(exercise.cardId)?.setup} type={sideOf(exercise)!} dose={exercise.sideDose}
            inputId={key=>exerciseInputId(exercise.id,key)} onChange={sideDose=>changeExercise(exercise.id,{
              sideDose,sets:null,reps:null,restSeconds:null,minutes:null,blockMinutes:null,
              ...(sideOf(exercise)==='ankle' && exercise.sideDose?.mode && exercise.sideDose.mode!==sideDose.mode
                ? {load:'',instructions:''} : {}),
              allocation:updateSetup(sideOf(exercise)!,exercise.sideDose,sideDose,exercise.allocation),
            })}/> : <div className="field-triple">{exercise.kind === 'resistance' ? <><Field {...exerciseInput(exercise.id, 'sets')} type="number" min={1} value={exercise.sets} onChange={v => changeExercise(exercise.id, { sets: v === '' ? null : Number(v) })} /><Field {...exerciseInput(exercise.id, 'reps')} type="number" min={1} value={exercise.reps} onChange={v => changeExercise(exercise.id, { reps: v === '' ? null : Number(v) })} /></> : <Field {...exerciseInput(exercise.id, 'minutes')} type="number" min={0} value={exercise.minutes} onChange={v => changeExercise(exercise.id, { minutes: v === '' ? null : Number(v) })} />}<Field {...exerciseInput(exercise.id, 'restSeconds')} type="number" min={0} value={exercise.restSeconds} onChange={v => changeExercise(exercise.id, { restSeconds: v === '' ? null : Number(v) })} /></div>}
          {everyday(exercise.cardId,exercise.name) && !book && <p className="scope-note">{inventoryHint}</p>}
          <Field {...exerciseInput(exercise.id, 'equipment')} value={exercise.equipment} onChange={equipment => changeExercise(exercise.id, { equipment, tools: undefined, allocation: undefined })} />
          {checkExecution(sideOf(exercise)) && executionFields(exercise)}
          {place && <AllocationFields place={place} date={selected.date} sideDose={exercise.sideDose} equipment={exercise.equipment} value={exercise.allocation}
            cardId={everyday(exercise.cardId,exercise.name)?.id ?? exercise.cardId} inputId={key=>exerciseInputId(exercise.id,key)}
            onChange={(allocation,changed)=>changeExercise(exercise.id,{allocation,
              ...(changed && allocation.primary && !rehab && (!exercise.sourceQuote.trim() || facility(sideOf(exercise)) || suspension(sideOf(exercise))) ? {tools:allocation.primary.tools} : {})})} />}
          {!facility(sideOf(exercise)) && !suspension(sideOf(exercise)) && <ToolFields equipment={exercise.equipment} tools={exercise.tools} idFor={key => exerciseInputId(exercise.id, key)}
            onChange={tools => changeExercise(exercise.id, { tools })} />}
          {everyday(exercise.cardId,exercise.name) && !sideOf(exercise) && <Field {...exerciseInput(exercise.id,'blockMinutes')} type="number" step="any" min={0}
            value={exercise.blockMinutes ?? null} onChange={v=>changeExercise(exercise.id,{blockMinutes:v===''?null:Number(v)})} />}
          {!checkExecution(sideOf(exercise)) && executionFields(exercise)}
          <Field {...exerciseInput(exercise.id, 'adjustment')} value={exercise.adjustment} onChange={adjustment => changeExercise(exercise.id, { adjustment })} />
          {!protocol && exercise.sourceQuote && <blockquote><span>원문</span>{exercise.sourceQuote}</blockquote>}
          <div className="button-row"><button onClick={() => onAlternative('exercise', selected, exercise)}>운동 대안 비교</button><button className="danger-quiet" onClick={() => changeSession({ exercises: selected.exercises.filter(e => e.id !== exercise.id) })}>이 운동 삭제</button></div>
        </div>
      </details>)}
      {!protocol && <label className="studio-field"><span>추가할 운동</span><select aria-label="추가할 운동" defaultValue="" onChange={e => { addExercise(e.target.value); e.target.value = ''; }}><option value="">운동 선택…</option>{CARDS.filter(c=>!everyday(c.id) && selectable(c)).map(c => <option value={c.id} key={c.id}>{c.name}</option>)}{!rehab && member.goal!=='rehab' && <optgroup label="일반·생활 운동 · 장소별 장비 필요">{manualCards.filter(selectable).map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</optgroup>}<option value="custom">직접 작성</option></select></label>}
      {(!rehab || selected.circuit) && <CircuitEditor member={member} session={selected} onChange={circuit=>changeSession({circuit})}/>}
      <button className="danger-quiet" onClick={() => { onEdit(p => { p.sessions = p.sessions.filter(s => s.id !== selected.id); }); onSelect(''); }}>이 세션 삭제 / 휴식으로 변경</button>
    </section>}
    <section className="period-notes" tabIndex={-1}><h3>기간 목표와 재검토</h3>{protocol && protocol.progression!==plan.progression && <div className="order-note"><p>담당자 지시 · {protocol.progression}</p><button onClick={()=>onEdit(p=>{p.progression=protocol.progression;})}>담당자 진행 조건 반영</button></div>}<Field label="다음 확인 시점" type="date" value={plan.checkpoint} onChange={checkpoint => onEdit(p => { p.checkpoint = checkpoint; })} /><Field label="진도 변경 조건" value={plan.progression} onChange={progression => onEdit(p => { p.progression = progression; })} /><p className="muted">시간이 지났다는 이유로 자동 증량하거나 재활 단계를 올리지 않습니다. 이후 주차도 같은 계획에서 직접 편집합니다.</p></section>
  </div>;
}
