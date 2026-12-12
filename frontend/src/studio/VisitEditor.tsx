import { AssessmentEditor } from './AssessmentEditor';
import { checkExecution } from './sideDose';
import { SideFields } from './SideFields';
import { detachHandTool, handChange, replaceHandTool, updateSetup } from './sideMovement';
import { everyday } from './everyday';
import { AllocationFields, PlaceSelect } from './InventoryEditor';
import { placeAt, spec, perUnit, requirement, loan } from './inventory';
import { visitLoan, visitPlaceId } from './visitEquipment';
import { sessionEnvironment } from './sessionEquipment';
import { seoulDate } from './model';
import { useRef, useState } from 'react';
import { BodyInput, type BodyMeasurement } from './BodyInput';
import { Field, FactEditor, EquipmentEditor } from './MemberEditor';
import { setupLabel, toolKeys } from './tools';
import { CARDS, type Member } from './model';
import {
  applyVisitAlternative, createVisitAction, editVisit, proposeVisitAlternatives, suggestVisitActions, visitAerobicLimit,
  setVisitCheckType, VISIT_CHECK_TEMPLATES, type VisitAction, type VisitCheckType, type VisitDraft,
} from './visitModel';
import './visit.css';

type Pane = 'question' | 'facts' | 'actions' | 'review';
const panes: Array<[Pane, string]> = [['question', '오늘 질문'], ['facts', '정보·측정'], ['actions', '행동 선택'], ['review', '검토 준비']];
const statusNames: Record<VisitAction['status'], string> = { candidate: '논의할 후보', selected: '함께 선택', held: '보류', declined: '미선택' };
const metricNames: Record<string, string> = { height: '키', weight: '체중', skeletalMuscle: '골격근량', fatMass: '체지방량', fatPercent: '체지방률' };
const statuses = { confirmed: '확인됨', not_applicable: '해당 없음', unknown: '미확인', conflict: '자료 간 상충' };

type Change = (next: (draft: VisitDraft) => void) => void;

function Note({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <label className="studio-field"><span>{label}</span><textarea aria-label={label} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={2} /></label>;
}
function ActionForm({ action, index, onChange: commit, draft, onApply }: {
  action: VisitAction; index: number; onChange: (change: Partial<VisitAction>) => void; draft: VisitDraft; onApply: (next: VisitDraft) => void;
}) {
  const [objective, setObjective] = useState<'time' | 'equipment' | 'preference'>('time');
  const [targetMinutes, setTargetMinutes] = useState('');
  const [targetEquipment, setTargetEquipment] = useState('');
  const [targetCard, setTargetCard] = useState('');
  const [options, setOptions] = useState<ReturnType<typeof proposeVisitAlternatives> | null>(null);
  const [notice, setNotice] = useState('');
  const [comparedRevision, setComparedRevision] = useState(-1);
  const reset = () => { setOptions(null); setNotice(''); };
  const exercise = action.kind === 'exercise';
  const book = draft.member.inventory;
  const location = visitPlaceId(draft,action);
  const site = book && placeAt(book,location);
  const [from,setFrom]=useState(''), [until,setUntil]=useState('');
  const env = sessionEnvironment(draft.member,{date:from || action.useFrom || seoulDate(),placeId:location});
  const movement = everyday(action.cardId,action.title);
  const choices = CARDS.filter(c=>!everyday(c.id) || (!draft.member.rehab && draft.member.goal!=='rehab'));
  const timedCard = exercise && CARDS.find(card => card.id === action.cardId)?.kind === 'aerobic';
  const aerobic = visitAerobicLimit(draft, action);
  const onChange = (patch: Partial<VisitAction>) => {
    if ('cardId' in patch || 'title' in patch && movement?.sideType) patch.sideDose=undefined;
    if ('equipment' in patch || 'cardId' in patch) patch.allocation=undefined;
    if ('cardId' in patch && patch.cardId!==action.cardId && (movement || everyday(patch.cardId ?? ''))) {
      Object.assign(patch,{alternative:'',backup:undefined,adjustment:'',holdReason:'',useFrom:undefined,useUntil:undefined});
    }
    const change=handChange(movement?.sideType,action,patch);
    if (change && !patch.cardId) {
      if (change==='detach') {
        if (!window.confirm(detachHandTool)) return;
        patch.allocation=undefined;
      }
      if (change==='equipment' && !window.confirm(replaceHandTool)) return;
      const mode=change==='side' ? patch.sideDose?.mode : action.sideDose?.mode;
      Object.assign(patch,{sideDose:change==='detach' ? undefined : {mode},method:'',intensity:'',adjustment:'',alternative:'',backup:undefined});
    }
    if (book && 'alternative' in patch) patch.backup=undefined;
    if (book && 'allocation' in patch && !('placeId' in patch) && location) patch.placeId=location;
    if (('allocation' in patch || 'backup' in patch) && !visitLoan(draft,{...action,...patch})) {
      patch.useFrom=undefined; patch.useUntil=undefined;
    }
    const fields = Object.keys(patch);
    if (action.status === 'selected' && !patch.status && fields.some(key => !['fieldCheck', 'holdReason', 'rationale'].includes(key))) patch.status = 'candidate';
    if (exercise && fields.some(key => ['title', 'cardId', 'sideDose', 'where', 'allocation','backup','placeId','useFrom','useUntil','recurrence','alternative', 'method', 'amount', 'minutes', 'equipment', 'intensity', 'rest', 'adjustment'].includes(key))) patch.fieldCheck = '';
    commit(patch);
  };
  const compare = () => {
    reset();
    try {
      const request = objective === 'time' ? { objective, targetMinutes: Number(targetMinutes) } :
        objective === 'equipment' ? { objective, equipment: targetEquipment } : { objective, cardId: targetCard };
      setOptions(proposeVisitAlternatives(draft, action.id, {...request,useFrom:from,useUntil:until})); setComparedRevision(draft.revision);
    } catch (error) { setNotice(error instanceof Error ? error.message : '입력한 조건을 확인하세요.'); }
  };
  if (!exercise) return <article className="visit-action" aria-label={`행동 ${index + 1} 편집`}>
    <header><span className="visit-action-tag">비운동 확인 행동</span><strong>{index + 1}. {action.title || '확인할 행동'}</strong></header>
    <p className="visit-hint">운동 실행 지시가 아닌 한 번의 확인입니다. 안내 유형을 고르면 아래의 문구가 사용됩니다. 자유 기록은 후보·보류로만 남습니다.</p>
    <label className="studio-field"><span>안내 유형</span><select aria-label="안내 유형" value={action.checkType ?? ''} onChange={e => commit(e.target.value ? setVisitCheckType(action, e.target.value as VisitCheckType) : { ...createVisitAction('check'), id: action.id, checkType: undefined, rationale: action.rationale })}><option value="">자유 기록 · 선정 불가</option>{Object.entries(VISIT_CHECK_TEMPLATES).map(([type, t]) => <option key={type} value={type}>{t.title}</option>)}</select></label>
    {action.checkType ? <div><p><b>목적</b> {action.purpose}</p><p>{action.when} · {action.where}</p><p>{action.method}</p><p><b>어려울 때</b> {action.alternative}</p><p><b>재확인</b> {action.adjustment}</p></div> : <Field label="행동 이름" value={action.title} onChange={title => onChange({ title })} />}
    <Note label="이 행동을 논의하는 이유" value={action.rationale} onChange={rationale => onChange({ rationale })} />
    <label className="studio-field"><span>선택 상태</span><select aria-label="선택 상태" value={action.status} onChange={e => onChange({ status: e.target.value as VisitAction['status'] })}>{Object.entries(statusNames).map(([key, label]) => <option key={key} value={key} disabled={key === 'selected' && !action.checkType}>{label}</option>)}</select></label>
    {action.status === 'held' && <Note label="보류 이유와 필요한 확인" value={action.holdReason} onChange={holdReason => onChange({ holdReason })} />}
  </article>;
  const intensityField=<Field label="강도와 척도" value={action.intensity} onChange={intensity => onChange({ intensity })} />;
  return <article className="visit-action" aria-label={`행동 ${index + 1} 편집`}>
    <header><span className="visit-action-tag">{exercise ? '운동 행동' : '비운동 확인 행동'}</span><strong>{index + 1}. {action.title || '직접 작성할 행동'}</strong></header>
    <p className="visit-hint">{exercise ? '할 수 있는 동작·실행량·강도·제한을 상담자가 확인한 경우에만 실행 행동으로 선택하세요.' : '측정 조건 확인·담당자에게 질문 등 운동 실행 지시가 아닌 행동입니다. 운동을 제안하려면 운동 행동을 추가하세요.'}</p>
    <p className="visit-hint">선택한 행동의 실행 내용을 바꾸면 후보로 돌아갑니다. 새 내용을 확인한 뒤 다시 선택하세요.</p>
    <label className="studio-field"><span>선택 상태</span><select aria-label="선택 상태" value={action.status} onChange={e => onChange({ status: e.target.value as VisitAction['status'] })}>{Object.entries(statusNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    {action.status === 'held' && <Note label="보류 이유와 필요한 확인" value={action.holdReason} onChange={holdReason => onChange({ holdReason })} placeholder="어떤 정보가 없어 무엇을 확인할지" />}
    <Field label="행동 이름" value={action.title} onChange={title => onChange({ title, ...(exercise && action.cardId ? { cardId: '', fieldCheck: '', status: 'candidate' as const } : {}) })} />
    <Field label="행동 목적" value={action.purpose} onChange={purpose => onChange({ purpose })} />
    <Note label="이 행동을 논의하는 이유" value={action.rationale} onChange={rationale => onChange({ rationale })} placeholder="오늘의 질문·방문자가 확인한 여건과 연결" />
    {exercise ? <label className="studio-field"><span>실행 방식</span><select aria-label="실행 방식" value={action.recurrence} onChange={e => onChange({ recurrence: e.target.value as VisitAction['recurrence'] })}><option value="once">한 번 확인·실행</option><option value="repeat">반복 실천</option></select></label> : <p className="visit-hint">실행 방식: 한 번 확인</p>}
    <div className="visit-pair"><Field label="언제 시작할지" value={action.when} onChange={when => onChange({ when })} /><Field label={book?'장소 안의 세부 위치 (선택)':'어디서 할지'} value={action.where} onChange={where => onChange({ where })} /></div>
    <Note label="구체적인 시작 방법" value={action.method} onChange={method => onChange({ method })} />
    {exercise && <fieldset><legend>운동 실행 조건</legend>
      <p className="visit-hint">운동 카드는 논의할 동작을 식별합니다. 기입한 운동량·강도·방법을 현장에서 확인하세요.</p>
      <label className="studio-field"><span>비교할 운동 카드</span><select aria-label="비교할 운동 카드" value={action.cardId} onChange={e => { const card = CARDS.find(c => c.id === e.target.value); onChange({ cardId: card?.id ?? '', title: card?.name ?? action.title, purpose: card?.purpose ?? action.purpose, equipment: card?.equipment ?? '', amount: '', minutes: null, intensity: '', rest: '', method: card && everyday(card.id) ? card.instructions : '', fieldCheck: '', status: 'candidate' }); }}><option value="">직접 작성 / 카드 미지정</option>{choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <div className="visit-pair"><Field label="필요 장비" value={action.equipment} onChange={equipment => onChange({ equipment })} />{!movement?.sideType && <Field label="행동에 드는 시간 (분)" type="number" min={0.1} step="any" value={action.minutes} onChange={v => onChange({ minutes: v === '' ? null : Number(v), ...(timedCard ? { amount: v === '' ? '' : `휴식 포함 총 ${v}분` } : {}) })} />}</div>
      {aerobic && <p className="visit-hint" role="status">{aerobic.problem?.detail ?? aerobic.hint}</p>}
      {movement && !book && <p className="visit-hint">정보·측정에서 장소별 장비 관리를 시작하고 장소를 확인하세요. 도구를 쓰면 규격과 수량도 등록하세요.</p>}
      {book && <PlaceSelect book={book} label="실천 장비 장소" value={location} onChange={placeId=>onChange({placeId,where:'',allocation:undefined,backup:undefined})}/>}
      {movement?.sideType && <SideFields type={movement.sideType} dose={action.sideDose} onChange={sideDose=>onChange({
        sideDose,amount:'',minutes:null,rest:'',
        ...(movement.sideType==='ankle' && action.sideDose?.mode && action.sideDose.mode!==sideDose.mode ? {method:''} : {}),
        allocation:updateSetup(movement.sideType!,action.sideDose,sideDose,action.allocation),
      })}/>}
      {checkExecution(movement?.sideType) && intensityField}
      {site && <AllocationFields sideDose={action.sideDose} place={site} date={action.useFrom || seoulDate()} until={action.recurrence==='repeat'?action.useUntil:undefined}
        equipment={action.equipment} cardId={movement?.id ?? action.cardId} value={action.allocation} onChange={allocation=>onChange({allocation})}/>}
      {visitLoan(draft,action) && <>
        <div className="visit-pair">
          <Field label="실천 시작일" type="date" value={action.useFrom ?? ''} onChange={useFrom=>onChange({useFrom})}/>
          {action.recurrence==='repeat' && <Field label="마지막 실천일" type="date" value={action.useUntil ?? ''} onChange={useUntil=>onChange({useUntil})}/>}
        </div>
        <p className="visit-hint">대여 기한 안에서만 정하세요. 여건이 안 될 때의 대안에 반납 후 확인 방법도 기록하세요.</p>
      </>}
      {!book && toolKeys(action.equipment).length > 0 && <p className="visit-hint">{setupLabel(action.equipment, draft.member.tools) || '정보·측정에서 장비 설정을 확인하세요.'}</p>}
      {movement?.sideType ? null : timedCard ? <p className="visit-hint" aria-live="polite">확인한 실행량: {action.amount || '소요 시간 확인 필요'}. 유산소 카드에는 직접 입력한 분량을 휴식 포함 총시간으로 기록합니다.</p> : <Field label="확인한 실행량" value={action.amount} onChange={amount => onChange({ amount })} />}
      {!checkExecution(movement?.sideType) && intensityField}
      {!movement?.sideType && <Field label="휴식 방법" value={action.rest} onChange={rest => onChange({ rest })} />}
      <Note label="현장 수행 확인" value={action.fieldCheck} onChange={fieldCheck => onChange({ fieldCheck })} placeholder="직접 확인한 동작·방법·반응" />
    </fieldset>}
    <Note label="여건이 어려울 때의 대안" value={action.alternative} onChange={alternative => onChange({ alternative })} />
    {site && <>
      <label className="studio-field"><span>여건별 대안에 필요한 장비</span>
        <select aria-label="여건별 대안에 필요한 장비" value={action.backup===null?'none':action.backup?.itemId ?? ''}
          onChange={e=>{const item=site.items.find(i=>i.id===e.target.value);onChange({backup:item?requirement(item):e.target.value==='none'?null:undefined});}}>
          <option value="">대안 장비 확인…</option><option value="none">장비 필요 없음</option>
          {site.items.map((i,n)=><option value={i.id} key={i.id}>{n+1}. {i.equipment} {spec(i)}</option>)}
        </select>
      </label>
      {action.backup && <>
        <button type="button" onClick={()=>onChange({backup:undefined})}>대안 장비 다시 선택</button>
        {perUnit(action.backup.equipment) && <Field type="number" min={1} label="대안 사용 수량 (개)" value={action.backup.quantity}
          onChange={v=>onChange({backup:{...action.backup!,quantity:v===''?null:Number(v)}})} />}
      </>}
    </>}
    <Note label={exercise ? '조절·중단·재확인 조건' : '다시 확인할 조건'} value={action.adjustment} onChange={adjustment => onChange({ adjustment })} />
    {exercise && <details className="visit-alternatives"><summary>여건을 바꿔 대안 비교</summary>
      <label className="studio-field"><span>변경 이유</span><select aria-label="변경 이유" value={objective} onChange={e => { setObjective(e.target.value as typeof objective); reset(); }}><option value="time">시간 줄이기</option><option value="equipment">사용할 장비 바꾸기</option><option value="preference">선호하는 운동으로 바꾸기</option></select></label>
      {objective === 'time' && <Field label="목표 시간 (분)" value={targetMinutes} type="number" min={0.1} step="any" onChange={v => { setTargetMinutes(v); reset(); }} />}
      {objective!=='time' && site?.items.some(loan) && <div className="visit-pair">
        <Field type="date" label="대여 대안 시작일" value={from || action.useFrom || ''} onChange={v=>{setFrom(v);reset();}} />
        {action.recurrence==='repeat' && <Field type="date" label="대여 대안 마지막 실천일" value={until || action.useUntil || ''} onChange={v=>{setUntil(v);reset();}} />}
      </div>}
      {objective === 'equipment' && <label className="studio-field"><span>대안에서 사용할 장비</span><select aria-label="대안에서 사용할 장비" value={targetEquipment} onChange={e => { setTargetEquipment(e.target.value); reset(); }}><option value="">선택하세요</option>{['맨몸', ...env.equipment.filter(x => x !== '맨몸')].map(v => <option key={v}>{v}</option>)}</select></label>}
      {objective === 'preference' && <label className="studio-field"><span>선호하는 운동</span><select aria-label="선호하는 운동" value={targetCard} onChange={e => { setTargetCard(e.target.value); reset(); }}><option value="">선택하세요</option>{choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      <button type="button" onClick={compare} disabled={objective === 'time' ? !(Number(targetMinutes) > 0) : objective === 'equipment' ? !targetEquipment : !targetCard}>조건에 맞는 대안 찾기</button>
      {notice && <p role="alert">{notice}</p>}
      {options !== null && comparedRevision !== draft.revision ? <p role="status">상담 내용이 바뀌었습니다. 현재 조건으로 대안을 다시 찾으세요.</p> : options?.length === 0 ? <p role="status">현재 조건을 충족하는 대안이 없습니다. 조건을 다시 확인하거나 행동을 직접 수정·보류하세요.</p> : options?.map(alt => <div className="visit-alternative" key={`${alt.actionId}-${alt.action.cardId}-${alt.title}`}>
        <strong>{alt.title}</strong><p>바뀌는 점: {alt.changed}</p><p>유지하는 점: {alt.preserved}</p><p>추가 확인: {alt.check}</p><button type="button" onClick={() => { try { onApply(applyVisitAlternative(draft, alt)); reset(); } catch (error) { setNotice(error instanceof Error ? error.message : '현재 조건으로 다시 비교하세요.'); } }}>이 대안 적용</button>
      </div>)}
    </details>}
  </article>;
}

export function VisitEditor({ draft, onChange, onBodyDraftChange, onReview }: {
  draft: VisitDraft; onChange: (next: VisitDraft) => void; onBodyDraftChange: (dirty: boolean) => void; onReview: () => void;
}) {
  const [pane, setPane] = useState<Pane>('question');
  const [candidateMessage, setCandidateMessage] = useState('');
  const sectionRefs = useRef<Partial<Record<Pane, HTMLElement>>>({});
  const update: Change = mutator => onChange(editVisit(draft, mutator));
  const field = (key: 'date' | 'reason' | 'question' | 'summary' | 'nextCheck' | 'teachBack' | 'professional' | 'organization' | 'place' | 'preference' | 'publicFacts', value: string) => update(v => {
    v[key] = value;
    if (key === 'place' || key === 'preference') { v.member.information.status = 'unknown'; v.member.revision++; }
  });
  const member = (patch: Partial<Member>, invalidateInfo = false) => update(v => {
    v.member = { ...v.member, ...patch, revision: v.member.revision + 1 };
    if (invalidateInfo) v.member.information = { ...v.member.information, status: 'unknown' };
  });
  const move = (to: Pane) => { setPane(to); requestAnimationFrame(() => { const el = sectionRefs.current[to]; el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'start' }); }); };
  const attributes = (key: Pane) => ({ 'data-active': pane === key, tabIndex: -1, ref: (el: HTMLElement | null) => { if (el) sectionRefs.current[key] = el; } });
  const changeBody = (body: BodyMeasurement | null) => update(v => { v.body = body; v.bodyRevision += 1; v.selectedMetrics = []; });
  const addAction = (kind: VisitAction['kind']) => update(v => { v.actions.push(createVisitAction(kind)); });
  const propose = () => {
    const newActions = suggestVisitActions(draft).filter(candidate => !draft.actions.some(action => action.kind === candidate.kind && action.title === candidate.title && action.purpose === candidate.purpose));
    if (newActions.length) update(v => { v.actions.push(...newActions); });
    setCandidateMessage(newActions.length ? `${newActions.length}개 후보를 추가했습니다. 방문자와 논의한 행동만 선택하세요.` : '새로 추가할 후보가 없습니다. 질문·확인 정보와 이미 있는 행동을 살피거나 직접 작성하세요.');
  };
  return <div className="visit-editor">
    <nav className="visit-pane-nav" aria-label="상담 입력 이동">{panes.map(([id, label], i) => <button type="button" key={id} aria-label={label} aria-pressed={pane === id} onClick={() => move(id)}><small>0{i + 1}</small>{label}</button>)}</nav>
    <div className="visit-editor-panes">
      <div className="visit-intake-column">
      <section className="visit-pane visit-question" aria-label="오늘의 상담" {...attributes('question')}>
        <span className="eyebrow">01 · TODAY</span><h2>오늘의 상담</h2><p className="visit-hint">이름·연락처나 회원 등록 없이 시작합니다. 오늘 다룰 질문을 한 가지 골라 보세요.</p>
        <Field label="방문 이유" value={draft.reason} onChange={v => field('reason', v)} />
        <div className="visit-reasons" role="group" aria-label="방문 이유 예시">{['측정 결과 이해', '운동 시작', '현재 운동 조절', '생활 속 활동 방법'].map(reason => <button type="button" key={reason} onClick={() => field('reason', reason)}>{reason}</button>)}</div>
        <Note label="오늘 해결할 질문" value={draft.question} onChange={v => field('question', v)} placeholder="예: 출근하는 날에도 할 수 있는 활동은 무엇일까요?" />
        <div className="visit-pair"><Field label="상담일" type="date" value={draft.date} onChange={v => field('date', v)} /><Field label="기관 이름 (선택)" value={draft.organization} onChange={v => field('organization', v)} /></div>
        <button type="button" className="visit-next" onClick={() => move('facts')}>다음: 정보·측정 확인</button>
      </section>
      <section className="visit-pane visit-facts" aria-label="상담 정보와 선택 자료" {...attributes('facts')}>
        <span className="eyebrow">02 · CONTEXT</span><h2>알고 있는 정보 확인</h2><p className="visit-hint">결과 설명만 원한다면 운동량과 장비를 모두 채울 필요가 없습니다. 운동 실행을 논의할 때는 관련 여건·제한을 확인하세요.</p>
        <details><summary>활동·경험·실천 여건</summary>
          <div className="visit-pair"><Field label="나이 (선택)" type="number" value={draft.member.age} min={0} max={120} onChange={v => member({ age: v === '' ? null : Number(v) }, true)} />
            <Field label="가능 시간 (분)" type="number" min={1} value={draft.member.minutes} onChange={v => member({ minutes: v === '' ? null : Number(v) }, true)} /></div>
          <Field label="회당 유산소 시간 상한 (분, 선택)" type="number" min={0.1} max={240} step="any" value={draft.member.trainingProfile?.maxAerobicMinutes ?? null}
            onChange={v => member({ trainingProfile: {
              ...(draft.member.trainingProfile ?? { familiarResistanceIds: [], aerobicCardId: null, maxResistanceSets: null }),
              maxAerobicMinutes: v === '' ? null : Number(v),
            } }, true)} />
          <Field label="현재 활동" value={draft.member.activity} onChange={activity => member({ activity }, true)} />
          <Field label="운동 경험·확인한 기능" value={draft.member.experience} onChange={experience => member({ experience }, true)} />
          <Field label="가능한 장소" value={draft.place} onChange={v => field('place', v)} /><Field label="선호·실천이 어려운 점" value={draft.preference} onChange={v => field('preference', v)} />
          <p className="visit-hint">장비 설정은 선택한 운동의 안내문에 표시됩니다. 설정을 바꾸면 해당 운동의 현장 확인과 선택을 다시 진행하세요.</p>
          <EquipmentEditor visit member={draft.member} onChange={patch => member(patch, true)} />
          <FactEditor label="활동·실천 여건" fact={draft.member.information} onChange={information => member({ information })} />
        </details>
        <AssessmentEditor throughDate={draft.date} value={draft.member.assessments} onChange={assessments=>member({assessments})}/>
        <details><summary>불편·건강 상태와 운동 제한</summary>
          <FactEditor label="불편·건강 상태" fact={draft.member.health} onChange={health => member({ health })} />
          <FactEditor label="담당자 운동 제한" fact={draft.member.restrictions} onChange={restrictions => member({ restrictions })} />
          {draft.member.rehab && <p className="visit-hint">유지한 재활 정보: {draft.member.rehab.protocol || '프로토콜 미확인'} · {statuses[draft.member.rehab.status]} · 단계 {draft.member.rehab.stage || '미확인'} · 허용/금지 {draft.member.rehab.restrictions || '미확인'} · 출처 {draft.member.rehab.source || '미확인'}. 확인되지 않은 허용 범위로 운동을 권하지 않습니다.</p>}
        </details>
        <details><summary>선택 측정 자료 대조·입력</summary><BodyInput value={draft.body} onChange={changeBody} onInvalidate={() => { /* BodyInput removes the confirmed value via onChange(null) in the same event. */ }} onDraftChange={onBodyDraftChange} /></details>
        {draft.body && <fieldset><legend>이번 설명에 사용할 확인 지표</legend><p className="visit-hint">{draft.body.measuredOn} 측정 · 확인자 {draft.body.confirmedBy} · 측정 조건 {draft.body.conditions || '미확인'}. 질문에 관련된 지표만 직접 선택하세요.</p>
          {draft.body.values.map(metric => <label className="visit-check" key={metric.metric}><input type="checkbox" checked={draft.selectedMetrics.includes(metric.metric)} onChange={e => update(v => { v.selectedMetrics = e.target.checked ? [...new Set([...v.selectedMetrics, metric.metric])] : v.selectedMetrics.filter(x => x !== metric.metric); })} />{metricNames[metric.metric] ?? metric.metric} {metric.value} {metric.unit}</label>)}
        </fieldset>}
        <button type="button" className="visit-next" onClick={() => move('actions')}>다음: 행동 함께 고르기</button>
      </section>
      </div>
      <section className="visit-pane visit-actions" aria-label="상담 행동 선택" {...attributes('actions')}>
        <span className="eyebrow">03 · CHOOSE TOGETHER</span><h2>함께 정할 행동</h2><p className="visit-hint">확인한 질문·여건으로 후보를 만들거나 직접 작성하세요. 1~3개가 읽기 편하지만 행동을 선택하지 않고 설명만 마쳐도 됩니다. 후보는 자동 채택되지 않습니다.</p>
        <div className="visit-buttons"><button type="button" onClick={propose}>현재 정보로 후보 제안</button><button type="button" onClick={() => addAction('check')}>비운동 확인 행동 추가</button><button type="button" onClick={() => addAction('exercise')}>운동 행동 직접 추가</button></div>
        {candidateMessage && <p className="visit-hint" role="status">{candidateMessage}</p>}
        {draft.actions.map((action, index) => <ActionForm key={action.id} action={action} index={index} draft={draft} onApply={onChange} onChange={patch => update(v => { const target = v.actions.find(a => a.id === action.id); if (target) Object.assign(target, patch); })} />)}
        <button type="button" className="visit-next" onClick={() => move('review')}>다음: 안내문 검토 준비</button>
      </section>
      <section className="visit-pane visit-review" aria-label="상담 검토 준비" {...attributes('review')}>
        <span className="eyebrow">04 · REVIEW</span><h2>안내문 검토 준비</h2><p className="visit-hint">함께 선택 {draft.actions.filter(a => a.status === 'selected').length}개 · 보류 {draft.actions.filter(a => a.status === 'held').length}개. 선택한 실행 행동이 없으면 설명·추가 확인 안내로 검토합니다.</p>
        <Note label="오늘 상담의 요점" value={draft.summary} onChange={v => field('summary', v)} placeholder="확인한 내용으로 설명할 수 있는 점" />
        <Note label="안내문에 담을 확인 사실·출처 (선택)" value={draft.publicFacts ?? ''} onChange={v => field('publicFacts', v)} placeholder="이번 질문에 필요한 확인 사실과 출처만 적으세요. 전체 병력이나 식별 정보는 옮기지 않습니다." />
        <Note label="먼저 확인하거나 다시 상담할 내용" value={draft.nextCheck} onChange={v => field('nextCheck', v)} />
        <Note label="방문자가 말한 내용·질문 기회 기록" value={draft.teachBack} onChange={v => field('teachBack', v)} placeholder="실제로 나눈 내용만 기록하세요. 확인하지 않았다면 그 사실을 적으세요." />
        <Field label="확인 상담자" value={draft.professional} onChange={v => field('professional', v)} />
        <fieldset className="visit-handoff"><legend>현장 대응·인계</legend><label className="visit-check"><input type="checkbox" checked={draft.handoff.active} onChange={e => update(v => { v.handoff.active = e.target.checked; })} />담당자가 현장 대응 필요를 확인했습니다</label>
          {draft.handoff.active && <><p>일반 안내문 확정·전달 대신 기관 절차를 따릅니다. 이 도구가 증상이나 질환명으로 응급도를 판단하지 않습니다.</p><Field label="기관 절차·출처" value={draft.handoff.procedure} onChange={procedure => update(v => { v.handoff.procedure = procedure; })} /><Note label="중단·인계 기록" value={draft.handoff.record} onChange={record => update(v => { v.handoff.record = record; })} /></>}
        </fieldset>
        <button type="button" className="primary" onClick={onReview}>현재 상담 내용 검토</button>
      </section>
    </div>
  </div>;
}
