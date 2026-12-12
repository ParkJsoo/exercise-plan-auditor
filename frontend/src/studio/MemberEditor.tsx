import type { Fact, Member, Rehab, TrainingProfile } from './model';
import { CARDS, MACHINE_EQUIPMENT } from './model';

export const goals: Record<Member['goal'], string> = {
  fitness: '체력 증진', body_composition: '체성분 관리', strength: '근력', hypertrophy: '근비대', rehab: '확인된 재활 범위',
};
const statuses: Record<Fact['status'], string> = { confirmed: '확인됨', unknown: '미확인', not_applicable: '해당 없음', conflict: '자료 간 상충' };
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export function Field({ label, value, onChange, type = 'text', min, max, step }: {
  label: string; value: string | number | null; onChange: (v: string) => void; type?: string; min?: number; max?: number; step?: number | 'any';
}) {
  return <label className="studio-field"><span>{label}</span><input type={type} inputMode={type === 'number' ? 'decimal' : undefined} value={value ?? ''} min={min} max={max} step={step} onChange={e => onChange(e.target.value)} /></label>;
}
export function FactEditor({ label, fact, onChange }: { label: string; fact: Fact; onChange: (f: Fact) => void }) {
  return <fieldset className="fact-field"><legend>{label}</legend>
    <label className="studio-field"><span>확인 상태 · {label}</span><select aria-label={`확인 상태 · ${label}`} value={fact.status} onChange={e => onChange({ ...fact, status: e.target.value as Fact['status'] })}>{Object.entries(statuses).map(([v, title]) => <option value={v} key={v}>{title}</option>)}</select></label>
    <Field label={`내용 · ${label}`} value={fact.value} onChange={value => onChange({ ...fact, value })} />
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
  const changeRehab = (patch: Partial<Rehab>) => change({ rehab: { ...rehab!, ...patch } });
  const equipmentOption = (item: string, label = item) => <label key={item}>
    <input type="checkbox" checked={member.equipment.includes(item)}
      onChange={event => factual({ equipment: event.target.checked ? [...member.equipment, item] : member.equipment.filter(value => value !== item) })} />
    {label}
  </label>;
  return <div className="member-editor">
    <p className="muted">케이스는 질문의 출발점입니다. 회원의 실제 값을 입력하고 출처를 확인하세요. 이름·전화번호는 필요하지 않습니다.</p>
    <label className="studio-field"><span>우선 목표 / 케이스</span><select aria-label="우선 목표 / 케이스" value={member.goal} onChange={e => factual({ goal: e.target.value as Member['goal'] })}>{Object.entries(goals).map(([v, title]) => <option key={v} value={v}>{title}</option>)}</select></label>
    <div className="field-pair"><Field label="실제 나이" type="number" min={0} max={120} value={member.age} onChange={v => factual({ age: v === '' ? null : Number(v) })} />
      <Field label="주당 가능 횟수" type="number" min={1} max={7} value={member.daysPerWeek} onChange={v => factual({ daysPerWeek: v === '' ? null : Number(v) })} /></div>
    <Field label="회당 가능 시간 (분)" type="number" min={1} max={240} value={member.minutes} onChange={v => factual({ minutes: v === '' ? null : Number(v) })} />
    <Field label="운동 경험·수행 가능한 동작" value={member.experience} onChange={experience => factual({ experience })} />
    <Field label="현재 활동·확인한 기능" value={member.activity} onChange={activity => factual({ activity })} />
    <fieldset className="equipment-options">
      <legend>사용 가능한 도구와 유산소 장비</legend>
      {['맨몸', '의자', '매트', '밴드', '덤벨', '자전거'].map(item => equipmentOption(item))}
    </fieldset>
    <fieldset className="equipment-options">
      <legend>사용 가능한 저항운동 머신</legend>
      {MACHINE_EQUIPMENT.map(item => equipmentOption(item))}
      {equipmentOption('머신', '머신 (종류 미확인)')}
    </fieldset>
    <p className="muted">일반 초안에는 선택한 기종만 반영합니다. 기종을 모르면 확인한 다른 장비로 초안을 만들 수 있습니다.</p>
    {!rehab && member.goal !== 'rehab' && <details className="fact-field">
      <summary>확인한 동작과 시작 분량 (선택)</summary>
      <p className="muted">확인한 항목만 고르세요. 기본 정보·환경에 출처와 확인일을 기록해 확인하면 일반 계획에 반영됩니다. 자유 문장과 연령만으로 수행량을 추정하지 않습니다.</p>
      <fieldset className="equipment-options">
        <legend>수행을 확인한 저항운동</legend>
        {CARDS.filter(card => card.kind === 'resistance').map(card => <label key={card.id}>
          <input type="checkbox" checked={profile.familiarResistanceIds.includes(card.id)}
            onChange={e => changeProfile({ familiarResistanceIds: e.target.checked
              ? [...profile.familiarResistanceIds, card.id] : profile.familiarResistanceIds.filter(id => id !== card.id) })} />
          {card.name}
        </label>)}
      </fieldset>
      <label className="studio-field">
        <span>현재 수행을 확인한 유산소 운동 (선택)</span>
        <select aria-label="현재 수행을 확인한 유산소 운동 (선택)" value={profile.aerobicCardId ?? ''} onChange={e => changeProfile({ aerobicCardId: e.target.value === 'walk' ? 'walk' : e.target.value === 'cycle' ? 'cycle' : null })}>
          <option value="">선택 없음</option>
          <option value="walk">걷기</option>
          <option value="cycle">고정식 자전거</option>
        </select>
      </label>
      <p className="muted">체력·체성분 초안은 선택한 유산소 운동을 사용합니다. 근력·근비대 초안에는 유산소를 새로 추가하지 않습니다.</p>
      <div className="field-pair">
        <Field label="확인한 회당 유산소 시간 상한 (분, 선택)" type="number" min={0.1} max={240} step="any" value={profile.maxAerobicMinutes}
          onChange={value => changeProfile({ maxAerobicMinutes: value === '' ? null : Number(value) })} />
        <Field label="확인한 운동당 세트 상한 (선택)" type="number" min={1} max={20} value={profile.maxResistanceSets}
          onChange={value => changeProfile({ maxResistanceSets: value === '' ? null : Number(value) })} />
      </div>
      <p className="muted">상한은 시작 분량을 줄이는 데 사용합니다. 이미 확인한 상한을 넘긴 계획은 확정 전에 조정하세요.</p>
    </details>}
    <FactEditor label="기본 정보·환경" fact={member.information} onChange={information => change({ information })} />
    <FactEditor label="현재 증상·건강 확인" fact={member.health} onChange={health => change({ health })} />
    <FactEditor label="운동 제한" fact={member.restrictions} onChange={restrictions => change({ restrictions })} />
    {<section className="rehab-editor"><h3>담당자가 확인한 재활 허용 범위</h3>
      <p>재활 제한이 있는 경우에만 입력하세요. 목표를 바꿔도 입력한 허용 범위는 계속 적용합니다. 프로토콜 자동 추천·단계 판정은 지원하지 않습니다. 담당자의 실제 허용 운동과 용량을 옮겨 세션을 구성합니다.</p>
      {emptyRehab && <button onClick={() => factual({ rehab: null })}>작성 전 허용 범위 입력 취소</button>}
      {!rehab ? <button onClick={() => change({ rehab: { status: 'unknown', protocol: '', version: '', source: '', stage: '', functionalStatus: '', restrictions: '', progression: '', confirmedBy: '', confirmedAt: '', allowed: [] } })}>재활 허용 범위 입력</button> : <>
        <label className="studio-field"><span>프로토콜 확인 상태</span><select aria-label="프로토콜 확인 상태" value={rehab.status} onChange={e => changeRehab({ status: e.target.value as Fact['status'] })}>{Object.entries(statuses).map(([v, label]) => <option value={v} key={v}>{label}</option>)}</select></label>
        {([['protocol', '프로토콜·수술/상태'], ['version', '프로토콜 버전'], ['source', '담당자 지시 출처'], ['stage', '확인한 현재 단계'], ['functionalStatus', '확인한 기능·동반 처치'], ['restrictions', '금지·허용 범위와 중단 조건'], ['progression', '다음 검토·진행 조건'], ['confirmedBy', '허용 범위 확인자'], ['confirmedAt', '허용 범위 확인일']] as const).map(([key, label]) => <Field key={key} label={label} type={key === 'confirmedAt' ? 'date' : 'text'} value={rehab[key]} onChange={v => changeRehab({ [key]: v })} />)}
        <Field label="담당자가 허용한 주당 세션 상한" type="number" min={1} max={7} value={rehab.maxSessionsPerWeek ?? null} onChange={v => changeRehab({ maxSessionsPerWeek: v === '' ? null : Number(v) })} />
        {rehab.allowed.map((row, i) => <fieldset key={i}><legend>허용 운동 {i + 1}</legend>
          <label className="studio-field"><span>운동 {i + 1}</span><select aria-label={`운동 ${i + 1}`} value={row.exerciseId} onChange={e => changeRehab({ allowed: rehab.allowed.map((r, n) => n === i ? { ...r, exerciseId: e.target.value } : r) })}>{CARDS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {([['sets', '확인 세트'], ['reps', '확인 반복'], ['minutes', '확인 시간 (분)'], ['restSeconds', '확인 휴식 (초)'], ['maxSets', '허용 세트 상한 (선택)'], ['maxReps', '허용 반복 상한 (선택)'], ['maxMinutes', '허용 시간 상한 (선택)'], ['intensity', '허용 강도·척도'], ['instructions', '허용 범위·수행 지시'], ['load', '확인 부하·결정 방법'], ['adjustment', '확인 조절·중단 조건']] as const).map(([key, label]) => { const numeric = ['sets', 'reps', 'minutes', 'restSeconds', 'maxSets', 'maxReps', 'maxMinutes'].includes(key); return <Field key={key} label={`${label} ${i + 1}`} type={numeric ? 'number' : 'text'} value={row[key] ?? null} onChange={v => changeRehab({ allowed: rehab.allowed.map((r, n) => n === i ? { ...r, [key]: numeric ? (v === '' ? null : Number(v)) : v } : r) })} />; })}
          <button onClick={() => changeRehab({ allowed: rehab.allowed.filter((_, n) => n !== i) })}>허용 운동 {i + 1} 삭제</button>
        </fieldset>)}
        <button onClick={() => changeRehab({ allowed: [...rehab.allowed, { exerciseId: CARDS[0].id, maxSets: null, maxReps: null, maxMinutes: null, intensity: '', instructions: '' }] })}>허용 운동 추가</button>
      </>}
    </section>}
  </div>;
}
