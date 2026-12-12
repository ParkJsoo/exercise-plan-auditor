import { weekdayNames } from './weekdays';
import { AssessmentEditor } from './AssessmentEditor';
import { directed, directedCards, roles, type OrderRole } from './rehabOrders';
import { createEntryId } from './entryId';
import { SideFields } from './SideFields';
import { everyday } from './everyday';
import { toolKeys, setupLabel } from './tools';
import type { AllowedExercise, Fact, Member, Rehab, TrainingProfile } from './model';
import { CARDS, MACHINE_EQUIPMENT } from './model';

export const goals: Record<Member['goal'], string> = {
  fitness: '체력 증진', body_composition: '체성분 관리', strength: '근력', hypertrophy: '근비대', rehab: '확인된 재활 범위',
};
const statuses: Record<Fact['status'], string> = { confirmed: '확인됨', unknown: '미확인', not_applicable: '해당 없음', conflict: '자료 간 상충' };
import { Field, ToolFields } from './EquipmentFields';
export { Field, ToolFields };
import { InventoryEditor } from './InventoryEditor';
import { startInventory } from './inventory';

const groups = [
  ['기본 환경·유산소', '맨몸', '의자', '매트', '자전거'],
  ['소도구', '밴드', '스텝박스', '메디슨볼'],
  ['프리웨이트', '덤벨', '바벨'],
  ['사용 가능한 저항운동 머신', ...MACHINE_EQUIPMENT, '머신'],
];
export function EquipmentEditor({ member, onChange, visit }: { visit?: boolean; member: Member; onChange: (patch: Partial<Member>) => void }) {
  if (member.inventory) return <InventoryEditor book={member.inventory} frequency={visit ? null : member.daysPerWeek}
    names={groups.flatMap(([, ...items]) => items).filter(n => n !== '맨몸')} onChange={inventory => onChange({inventory})} />;
  function toggle(item: string, checked: boolean) {
    const tools = { ...member.tools };
    if (!checked) for (const key of toolKeys(item)) delete tools[key];
    onChange({ tools, equipment: checked ? [...member.equipment, item] : member.equipment.filter(v => v !== item) });
  }
  return <div className="equipment-editor">
    <div className="inventory-intro"><strong>여러 장소나 규격을 사용하시나요?</strong>
      <p>기존 입력을 기본 장소로 옮겨 수량과 대여 기한을 관리합니다. 작성 중인 운동은 사용할 장비를 다시 선택하세요.</p>
      <button type="button" onClick={() => onChange({inventory:startInventory(member), equipment:[], tools:undefined})}>장소별 장비 관리 시작</button>
    </div>
    {groups.map(([title, ...items]) =>
    <fieldset key={title}><legend>{title}</legend>
      <div className="equipment-options">{items.map(item => <label key={item}>
        <input type="checkbox" checked={member.equipment.includes(item)} onChange={e => toggle(item, e.target.checked)} />
        {item === '머신' ? '머신 (종류 미확인)' : item}
      </label>)}</div>
      {items.filter(item => member.equipment.includes(item) && toolKeys(item).length).map(item =>
        <div className="tool-setup" key={item}>
          <strong>{item} · 이번에 사용할 설정</strong>
          <ToolFields equipment={item} tools={member.tools} prefix="사용 가능 · " onChange={tools => onChange({ tools })} />
          {!setupLabel(item, member.tools) && <small>설정을 확인하면 대안에 반영됩니다. 높이·중량은 0보다 크게 입력하세요.</small>}
        </div>)}
    </fieldset>)}</div>;
}
export function FactEditor({ label, fact, onChange }: { label: string; fact: Fact; onChange: (f: Fact) => void }) {
  const restriction=label==='운동 제한' || label==='담당자 운동 제한';
  const options=restriction?{unknown:'미확인',not_applicable:'운동 제한 없음 확인',confirmed:'운동 제한 있음 · 내용 기록',conflict:'자료 간 상충'}:statuses;
  const choose=(status:Fact['status'])=>{
    if (restriction && status==='not_applicable' && fact.status!=='not_applicable' &&
        (fact.value.trim() || fact.source.trim() || fact.confirmedAt || fact.status==='confirmed' || fact.status==='conflict')) {
      if(!window.confirm('이전 제한 기록을 다시 확인했습니까? 기존 내용은 남습니다. 제한이 없음을 확인한 경우에만 내용을 직접 정정하고 출처와 날짜를 다시 기록하세요.')) return;
      onChange({...fact,status,source:'',confirmedAt:''});
    } else onChange({...fact,status});
  };
  return <fieldset className="fact-field"><legend>{label}</legend>
    <label className="studio-field"><span>확인 상태 · {label}</span><select aria-label={`확인 상태 · ${label}`} value={fact.status} onChange={e => choose(e.target.value as Fact['status'])}>{Object.entries(options).map(([v, title]) => <option value={v} key={v}>{title}</option>)}</select></label>
    {restriction && <p className="muted">{fact.status==='not_applicable'
      ? fact.value.trim()?'제한 내용이 남아 있습니다. 기록과 상태를 대조하세요. 제한이 있다면 ‘운동 제한 있음’을 선택하고, 없음이 확인되면 내용 칸을 비운 후 출처와 날짜를 확인하세요.':'제한이 없음을 확인한 출처와 날짜를 기록하세요.'
      :'제한이 없다면 확인 후 ‘운동 제한 없음 확인’을 선택하세요. 문장만으로 제한을 해제하지 않습니다.'}</p>}
    {(!restriction || fact.status!=='not_applicable' || fact.value.trim()) && <Field label={`내용 · ${label}`} value={fact.value} onChange={value => onChange({ ...fact, value })} />}
    <div className="field-pair"><Field label={`출처 · ${label}`} value={fact.source} onChange={source => onChange({ ...fact, source })} />
      <Field label={`확인일 · ${label}`} type="date" value={fact.confirmedAt} onChange={confirmedAt => onChange({ ...fact, confirmedAt })} /></div>
  </fieldset>;
}
export function MemberEditor({ member, onChange }: { member: Member; onChange: (v: Member) => void }) {
  const change = (patch: Partial<Member>) => onChange({ ...member, ...patch, revision: member.revision + 1 });
  const factual = (patch: Partial<Member>) => change({ ...patch, information: { ...member.information, status: 'unknown' } });
  const rehab = member.rehab;
  const emptyRehab = rehab?.status === 'unknown' && rehab.allowed.length === 0 && Object.entries(rehab).every(([key, value]) => key === 'status' || key === 'allowed' || value === '' || value == null);
  const profile = member.trainingProfile ?? { familiarResistanceIds: [], aerobicCardId: null, maxAerobicMinutes: null, maxResistanceSets: null };
  const changeProfile = (patch: Partial<TrainingProfile>) => factual({ trainingProfile: { ...profile, ...patch } });
  const changeRehab = (patch: Partial<Rehab>) => change({ rehab: { ...rehab!, status:rehab!.status==='conflict'?'conflict':'unknown', ...patch } });
  const editOrder=(index:number, patch:Partial<AllowedExercise>)=>changeRehab({
    allowed:rehab!.allowed.map((r,n)=>n===index?{...r,orderId:r.orderId??createEntryId(),...patch}:r)
  });
  function selectAllowed(index: number, exerciseId: string) {
    const current = rehab!.allowed[index];
    if (current.exerciseId === exerciseId) return;
    const populated = Object.entries(current).some(([k,v]) => k !== 'exerciseId' && k!=='orderId' && v != null && v !== '');
    if (populated && !window.confirm('다른 운동으로 바꾸면 이 항목의 기존 허용 조건이 지워집니다. 새 지시를 입력하시겠습니까?')) return;
    changeRehab({ ...(populated ? { status: 'unknown' } : {}),
      allowed: rehab!.allowed.map((r,n) => n === index ? { exerciseId, orderId:createEntryId(), intensity: '', instructions: '' } : r) });
  }
  const limits=(
      <div className="field-pair">
        <Field label="확인한 회당 유산소 시간 상한 (분, 선택)" type="number" min={0.1} max={240} step="any" value={profile.maxAerobicMinutes}
          onChange={value => changeProfile({ maxAerobicMinutes: value === '' ? null : Number(value) })} />
        <Field label="확인한 운동당 세트 상한 (선택)" type="number" min={1} max={20} value={profile.maxResistanceSets}
          onChange={value => changeProfile({ maxResistanceSets: value === '' ? null : Number(value) })} />
      </div>
  );
  return <div className="member-editor">
    <p className="muted">케이스는 질문의 출발점입니다. 회원의 실제 값을 입력하고 출처를 확인하세요. 이름·전화번호는 필요하지 않습니다.</p>
    <label className="studio-field"><span>우선 목표 / 케이스</span><select aria-label="우선 목표 / 케이스" value={member.goal} onChange={e => factual({ goal: e.target.value as Member['goal'] })}>{Object.entries(goals).map(([v, title]) => <option key={v} value={v}>{title}</option>)}</select></label>
    <div className="field-pair"><Field label="실제 나이" type="number" min={0} max={120} value={member.age} onChange={v => factual({ age: v === '' ? null : Number(v) })} />
      <Field label="주당 가능 횟수" type="number" min={1} max={7} value={member.daysPerWeek} onChange={v => factual({ daysPerWeek: v === '' ? null : Number(v) })} /></div>
    <Field label="회당 가능 시간 (분)" type="number" min={1} max={240} value={member.minutes} onChange={v => factual({ minutes: v === '' ? null : Number(v) })} />
    {!rehab && member.goal !== 'rehab' && <details className="fact-field">
      <summary>희망 횟수와 회당 시간 (선택)</summary>
      <p className="muted">앞에서 적은 가능 횟수와 시간은 상한입니다. 비우면 가능한 횟수로 구성합니다. 남는 시간을 채우려고 자동으로 운동량을 늘리지는 않습니다.</p>
      <div className="field-pair">
        <Field label="희망 횟수 (주당)" type="number" min={1} max={member.daysPerWeek ?? 7} value={member.preferredDaysPerWeek ?? null}
          onChange={v=>change({preferredDaysPerWeek:v===''?null:Number(v)})}/>
        <Field label="희망 시간 이내 (회당 분)" type="number" min={1} max={member.minutes ?? 240} value={member.preferredMinutes ?? null}
          onChange={v=>change({preferredMinutes:v===''?null:Number(v)})}/>
      </div>
    </details>}
    <details className="fact-field weekday-editor" tabIndex={-1}>
      <summary>운동 가능 요일 · {member.availableWeekdays==null?'미지정':member.availableWeekdays.map(d=>weekdayNames[d-1]).join('·') || '선택 필요'}</summary>
      <p className="muted">실제로 가능한 요일만 고르세요. 일정은 시작일부터 7일씩 나눠 날짜 간격을 고르게 배치합니다. 직접 작성하거나 가져온 날짜는 검토할 때 대조합니다.</p>
      <div className="available-days">{weekdayNames.map((name,i)=>{
        const selected=member.availableWeekdays?.includes(i+1) ?? false;
        return <button key={name} type="button" aria-label={name+'요일 가능'} aria-pressed={selected}
          onClick={()=>change({availableWeekdays:selected?member.availableWeekdays!.filter(d=>d!==i+1):
            [...member.availableWeekdays??[],i+1].sort((a,b)=>a-b)})}>{name}</button>;
      })}</div>
      {member.availableWeekdays!=null && <>
        {!member.availableWeekdays.length && <p role="alert">가능한 요일을 선택하거나 미지정으로 바꾸세요.</p>}
        <button onClick={()=>change({availableWeekdays:null})} type="button">요일 미지정으로 변경</button>
      </>}
    </details>
    <Field inputId="member-experience" label="운동 경험·수행 가능한 동작" value={member.experience} onChange={experience => factual({ experience })} />
    <p className="muted">최근 어떤 운동을 얼마나 자주, 한 번에 얼마나 했나요? 최근에 운동하지 않았다면 그 사실을 기록하세요.</p>
    <Field inputId="member-activity" label="현재 활동·확인한 기능" value={member.activity} onChange={activity => factual({ activity })} />
    <AssessmentEditor value={member.assessments} onChange={assessments=>change({assessments})}/>
    <EquipmentEditor member={member} onChange={factual} />
    <p className="muted">회차에서 사용할 장비 설정을 확인하세요. 설정은 회원용 출력에 표시됩니다. {rehab || member.goal === 'rehab' ? '재활 운동은 아래 허용표에 담당자가 확인한 설정을 따로 기록하세요.' : '스텝박스·메디슨볼·바벨은 아래에서 수행을 확인한 동작을 선택하고 기본 정보·환경을 확인하면 해당 동작을 구성할 때 우선합니다.'}</p>
    {!rehab && member.goal !== 'rehab' && <details className="fact-field">
      <summary>확인한 동작과 시작 분량 (선택)</summary>
      <p className="muted">확인한 항목만 고르세요. 기본 정보·환경에 출처와 확인일을 기록해 확인하면 일반 계획에 반영됩니다. 자유 문장과 연령만으로 수행량을 추정하지 않습니다.</p>
      <label className="check-line"><input type="checkbox" checked={!!profile.familiarOnly}
        onChange={e=>changeProfile({familiarOnly:e.target.checked})}/>확인한 저항운동만 사용</label>
      <p className="muted">{profile.familiarOnly
        ? '일반 기간 계획에서 회차별로 가능한 동작을 목적별 한 가지씩 최대 세 가지로 구성합니다. 수기·가져오기와 운동 교체에도 같은 목록을 적용합니다.'
        : '기본 설정은 확인한 동작을 우선하고, 다른 운동도 초안과 대안에 포함합니다.'}</p>
      <fieldset className="equipment-options">
        <legend>수행을 확인한 저항운동</legend>
        {CARDS.filter(card => !everyday(card.id) && card.kind === 'resistance').map(card => <label key={card.id}>
          <input type="checkbox" checked={profile.familiarResistanceIds.includes(card.id)}
            onChange={e => changeProfile({ familiarResistanceIds: e.target.checked
              ? [...profile.familiarResistanceIds, card.id] : profile.familiarResistanceIds.filter(id => id !== card.id) })} />
          {card.name}
        </label>)}
      </fieldset>
      <label className="studio-field">
        <span>현재 수행을 확인한 유산소 운동 (선택)</span>
        <select aria-label="현재 수행을 확인한 유산소 운동 (선택)" value={profile.aerobicCardId ?? ''} onChange={e => changeProfile({ startAerobicMinutes:null, aerobicCardId: e.target.value === 'walk' ? 'walk' : e.target.value === 'cycle' ? 'cycle' : null })}>
          <option value="">선택 없음</option>
          <option value="walk">걷기</option>
          <option value="cycle">고정식 자전거</option>
        </select>
      </label>
      <p className="muted">수행을 확인한 유산소 운동은 체력 증진에서는 저항운동 뒤에, 체성분 관리에서는 준비운동 뒤에 넣습니다. 근력·근비대 초안은 시작 시간을 정했을 때만 유산소를 포함합니다.</p>
      {profile.aerobicCardId && <>
        <Field label="합의한 회당 유산소 시작 시간 (분)" type="number" min={0.1} max={profile.maxAerobicMinutes ?? 240} step="any"
          value={profile.startAerobicMinutes ?? null} onChange={v=>changeProfile({startAerobicMinutes:v===''?null:Number(v)})}/>
        <p className="muted">초안에 넣을 실제 분량입니다. 운동을 바꾸면 새로 정하세요. 시간 상한은 아래에서 따로 확인합니다.</p>
      </>}
      {limits}
      <p className="muted">상한은 시작 분량을 줄이는 데 사용합니다. 이미 확인한 상한을 넘긴 계획은 확정 전에 조정하세요.</p>
    </details>}
    {(rehab || member.goal==='rehab') && <section className="order-note" aria-label="재활 지시와 대조할 회원 상한">
      <strong>회원에게 확인한 분량 상한</strong>
      <p>담당자 지시와 함께 적용합니다. 서로 맞지 않으면 두 기록의 출처와 적용 범위를 확인하세요. 값을 바꾸면 기본 정보·환경을 다시 확인해야 합니다.</p>
      {limits}
    </section>}
    <FactEditor label="기본 정보·환경" fact={member.information} onChange={information => change({ information })} />
    <FactEditor label="현재 증상·건강 확인" fact={member.health} onChange={health => change({ health })} />
    <FactEditor label="운동 제한" fact={member.restrictions} onChange={restrictions => change({ restrictions })} />
    {<section className="rehab-editor" tabIndex={-1}><h3>담당자가 확인한 재활 허용 범위</h3>
      <p>재활 제한이 있는 경우에만 입력하세요. 목표를 바꿔도 입력한 허용 범위는 계속 적용합니다. 프로토콜 자동 추천·단계 판정은 지원하지 않습니다. 담당자의 실제 허용 운동과 용량을 옮겨 세션을 구성합니다.</p>
      {emptyRehab && <button onClick={() => factual({ rehab: null })}>작성 전 허용 범위 입력 취소</button>}
      {!rehab ? <button onClick={() => change({ rehab: { status: 'unknown', protocol: '', version: '', source: '', stage: '', functionalStatus: '', restrictions: '', progression: '', confirmedBy: '', confirmedAt: '', allowed: [] } })}>재활 허용 범위 입력</button> : <>

        {([['protocol', '프로토콜·수술/상태'], ['version', '프로토콜 버전'], ['source', '담당자 지시 출처'], ['stage', '확인한 현재 단계'], ['functionalStatus', '확인한 기능·동반 처치'], ['restrictions', '금지·허용 범위와 중단 조건'], ['progression', '다음 검토·진행 조건'], ['confirmedBy', '허용 범위 확인자'], ['confirmedAt', '허용 범위 확인일']] as const).map(([key, label]) => <Field key={key} label={label} type={key === 'confirmedAt' ? 'date' : 'text'} value={rehab[key]} onChange={v => changeRehab({ [key]: v })} />)}
        <Field label="담당자가 허용한 주당 세션 상한" type="number" min={1} max={7} value={rehab.maxSessionsPerWeek ?? null} onChange={v => changeRehab({ maxSessionsPerWeek: v === '' ? null : Number(v) })} />
        <Field label="지시한 주당 구성 횟수" type="number" min={1} max={7} value={rehab.sessionsPerWeek??null}
          onChange={v=>changeRehab({sessionsPerWeek:v===''?null:Number(v)})}/>
        <p className="muted">좌우를 구분하는 운동은 주당 구성 횟수와 장소별 장비가 필요합니다. 양쪽 지시는 두 행에 따로 기록하세요. 선택 운동은 자동으로 넣지 않습니다.</p>
        {rehab.allowed.map((row, i) => {
          const task=directed(row.exerciseId);
          const card=task??CARDS.find(c=>c.id===row.exerciseId);
          return <fieldset className="order-fields" key={i}><legend>허용 운동 {i + 1}</legend>
          <label className="studio-field"><span>운동 {i + 1}</span><select aria-label={`운동 ${i + 1}`} value={row.exerciseId} onChange={e => selectAllowed(i, e.target.value)}>
            <option value="" disabled>지시한 운동 선택…</option>
            <optgroup label="좌우 구분 · 담당자 지시 전용">{directedCards.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</optgroup>
            <optgroup label="기존 운동">{CARDS.filter(c=>!everyday(c.id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          </select></label>
          <label className="studio-field"><span>지시 구분 {i+1}</span><select aria-label={'지시 구분 '+(i+1)} value={row.role??''}
            onChange={e=>editOrder(i,{role:e.target.value as OrderRole,group:undefined})}>
            <option value="" disabled>필수·선택·택일 확인…</option>{Object.entries(roles).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select></label>
          {row.role==='choice' && <><Field label={'택일 묶음 이름 '+(i+1)} value={row.group??''} onChange={group=>editOrder(i,{group})}/>
            <p>서로 교체하도록 허용된 같은 쪽·같은 목적의 운동에만 같은 이름을 적으세요.</p></>}
          {task && <>
            <div className="order-note"><strong>{task.name}</strong><p>{[task.equipment,task.support].filter(Boolean).join(' + ')} · {task.cue}</p>
              {!member.inventory && <p>기본 환경에서 장소별 장비 관리를 시작하세요.</p>}</div>
            <SideFields type="directed" setup={task.setup} dose={row.sideDose} onChange={sideDose=>editOrder(i,{sideDose,variantConfirmed:false})}/>
            <label className="check-line"><input type="checkbox" checked={!!row.variantConfirmed} onChange={e=>editOrder(i,{variantConfirmed:e.target.checked})}/>
              {task.id==='r1-toes'?'수건에 추가 하중이 없음': '표시한 동작과 수행 조건이 지시와 일치함'}</label>
          </>}
          {member.inventory && CARDS.find(c=>c.id===row.exerciseId)?.equipment==='덤벨' && <div className="tool-setup">
            <strong>담당자가 허용한 덤벨 설정</strong>
            {(['unitKg','units'] as const).map(k=><Field key={k} type="number" label={(k==='unitKg'?'허용 개당 무게 (kg) ':'허용 사용 수량 ')+(i+1)}
              value={row[k]??null} step={k==='unitKg'?'any':1} onChange={v=>changeRehab({status:'unknown',allowed:rehab.allowed.map((r,n)=>n===i?{...r,[k]:v===''?null:Number(v)}:r)})}/>)}
          </div>}
          {toolKeys(card?.equipment ?? '').length > 0 && <div className="tool-setup">
            <strong>담당자가 허용한 설정</strong>
            <ToolFields equipment={card!.equipment} tools={row.tools} prefix={`허용 ${i + 1} · `}
              onChange={tools => changeRehab({ status: 'unknown', allowed: rehab.allowed.map((r,n) => n === i ? { ...r, tools } : r) })} />
            <p>실제 허용표의 부하·중단 조건까지 입력하고 프로토콜 확인 상태를 다시 지정하세요.</p>
            {row.exerciseId === 'step-up' && <p>수행 지시에 방향·디딜 발·횟수 기준을, 부하에 체중부하 조건을 적으세요.</p>}
            {row.exerciseId === 'ball-squat' && <p>공을 가슴 앞에 들고 하는 동작만 다룹니다. 던지기는 포함하지 않습니다.</p>}
          </div>}
          {([['sets', '확인 세트'], ['reps', '확인 반복'], ['minutes', '확인 시간 (분)'], ['restSeconds', '확인 휴식 (초)'], ['maxSets', '허용 세트 상한 (선택)'], ['maxReps', '허용 반복 상한 (선택)'], ['maxMinutes', '허용 시간 상한 (선택)'], ['intensity', '허용 강도·척도'], ['instructions', '허용 범위·수행 지시'], ['load', '확인 부하·결정 방법'], ['adjustment', '확인 조절·중단 조건']] as const).filter(([key])=>!task || ['intensity','instructions','load','adjustment'].includes(key)).map(([key, label]) => { const numeric = ['sets', 'reps', 'minutes', 'restSeconds', 'maxSets', 'maxReps', 'maxMinutes'].includes(key); return <Field key={key} label={`${label} ${i + 1}`} type={numeric ? 'number' : 'text'} value={row[key] ?? null} onChange={v => changeRehab({ allowed: rehab.allowed.map((r, n) => n === i ? { ...r, [key]: numeric ? (v === '' ? null : Number(v)) : v } : r) })} />; })}
          <button onClick={() => changeRehab({ allowed: rehab.allowed.filter((_, n) => n !== i) })}>허용 운동 {i + 1} 삭제</button>
        </fieldset>;})}
        <button onClick={() => changeRehab({ allowed: [...rehab.allowed, { exerciseId: '', orderId:createEntryId(), intensity: '', instructions: '' }] })}>허용 운동 추가</button>
        <p className="muted">지시나 허용표를 수정하면 확인 상태가 갱신됩니다. 전체 내용을 출처와 대조한 뒤 확인하세요.</p>
        <label className="studio-field"><span>프로토콜 확인 상태</span><select aria-label="프로토콜 확인 상태" value={rehab.status} onChange={e => changeRehab({ status: e.target.value as Fact['status'] })}>{Object.entries(statuses).map(([v, label]) => <option value={v} key={v}>{label}</option>)}</select></label>
      </>}
    </section>}
  </div>;
}
