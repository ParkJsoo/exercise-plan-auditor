import { CARDS, seoulDate, type AllowedExercise, type FinalizedPlan, type Member, type Plan, type Rehab } from './model';
import { directed, keyOf, roles } from './rehabOrders';
import { sideFields } from './sideDose';
import { TOOL_LABELS, type ToolKey } from './tools';

type Fields = Record<string, string | number | null | undefined>;
const states = { confirmed:'확인', unknown:'미확인', conflict:'상충', not_applicable:'해당 없음' };
const modes = { left:'왼쪽', right:'오른쪽', leftFirst:'왼쪽 먼저', rightFirst:'오른쪽 먼저', together:'양쪽 동시' };
const kinds = { resistance:'저항운동', aerobic:'유산소', mobility:'가동성' };
const unit = (n:number|null|undefined, suffix:string) => n == null ? undefined : n + suffix;

function protocolFields(r:Rehab|null): Fields {
  if (!r) return { '확인 상태':'지시 기록 없음' };
  return {
    '확인 상태':states[r.status], '프로토콜':r.protocol, '버전':r.version, '지시 출처':r.source,
    '현재 단계':r.stage, '기능·동반 처치':r.functionalStatus, '제한·중단 조건':r.restrictions,
    '검토·진행 조건':r.progression, '주당 지시':unit(r.sessionsPerWeek,'회'),
    '주당 상한':unit(r.maxSessionsPerWeek,'회'), '지시 확인자':r.confirmedBy, '지시 확인일':r.confirmedAt,
  };
}

function orderFields(row?:AllowedExercise): Fields {
  if (!row) return {};
  const card = directed(row.exerciseId) ?? CARDS.find(c=>c.id===row.exerciseId);
  const side = row.sideDose;
  const fields: Fields = {
    '운동':row.name || card?.name || '운동 확인 필요', '목적':row.purpose,
    '유형':row.kind && kinds[row.kind], '구분':row.role && roles[row.role], '택일 묶음':row.group,
    '수행 측':side?.mode && modes[side.mode],
    '동작·수행 조건':row.variantConfirmed == null ? undefined : row.variantConfirmed ? '확인' : '미확인',
    '세트':unit(row.sets,'세트'), '반복':unit(row.reps,'회'), '운동 시간':unit(row.minutes,'분'),
    '세트 하한':unit(row.minSets,'세트'), '세트 상한':unit(row.maxSets,'세트'),
    '반복 하한':unit(row.minReps,'회'), '반복 상한':unit(row.maxReps,'회'),
    '시간 하한':unit(row.minMinutes,'분'), '시간 상한':unit(row.maxMinutes,'분'),
    '세트 사이 휴식':unit(row.restSeconds,'초'),
  };
  for (const key of ['left','right','both'] as const) {
    const dose = side?.[key];
    if (dose) fields[sideFields[key]] = [unit(dose.sets,'세트'), unit(dose.reps,'회'),
      dose.hold == null ? undefined : '유지 '+dose.hold+'초'].filter(Boolean).join(' · ');
  }
  if (side) {
    for (const key of Object.keys(sideFields) as (keyof typeof sideFields)[]) {
      if (key==='mode' || key==='left' || key==='right' || key==='both') continue;
      fields[key==='position' ? '수행 자세·설정' : sideFields[key]] = side[key];
    }
  }
  fields['장비'] = row.equipment || card?.equipment;
  fields['개당 무게'] = unit(row.unitKg,'kg');
  fields['사용 수량'] = unit(row.units,'개');
  for (const key of Object.keys(TOOL_LABELS) as ToolKey[]) {
    if (row.tools?.[key] != null) fields[TOOL_LABELS[key]] = row.tools[key];
  }
  return {...fields, '강도·척도':row.intensity, '부하·결정 방법':row.load,
    '허용 범위·수행 지시':row.instructions, '조절·중단·재확인':row.adjustment};
}

function changes(before:Fields, after:Fields) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(label=>{
    const from = before[label] ?? '';
    const to = after[label] ?? '';
    if (from === to) return [];
    return [<p key={label}><b>{label}</b><br/>{from === '' ? '미기재' : from} → {to === '' ? '미기재' : to}</p>];
  });
}

// An exercise can have distinct orders for each side. Never pair entries by their displayed name.
function orderChanges(before:AllowedExercise[], after:AllowedExercise[]) {
  const pending = [...after];
  const pairs = before.map(old=>{
    const index = pending.findIndex(row=>keyOf(row)===keyOf(old) && row.exerciseId===old.exerciseId);
    return { old, next:index<0 ? undefined : pending.splice(index,1)[0] };
  });
  return [...pairs, ...pending.map(next=>({ old:undefined, next }))].flatMap(({old,next})=>{
    const left = orderFields(old), right = orderFields(next);
    const diff = changes(left,right);
    if (!diff.length) return [];
    const label = [right['운동'] ?? left['운동'], right['수행 측'] ?? left['수행 측']].filter(Boolean).join(' · ');
    return [{ old, next, diff, label }];
  });
}

function sessionList(plan:Plan, row?:AllowedExercise) {
  return [...plan.sessions].sort((a,b)=>a.date.localeCompare(b.date)).flatMap((session,index)=>{
    if (row && !session.exercises.some(ex=>ex.cardId===row.exerciseId && (ex.orderId ?? ex.cardId)===keyOf(row))) return [];
    return [(index+1)+'회차 '+(session.date || '날짜 미확인')];
  }).join(' · ') || '없음';
}

export function RehabChanges({finals,plan,member}:{
  finals:{snapshot:FinalizedPlan}[]; plan:Plan; member:Member;
}) {
  // Merging in-memory and stored editions preserves their display numbers, not time order.
  const previous = finals.reduce<typeof finals[number]|undefined>((latest,entry)=>{
    if (entry.snapshot.plan.id!==plan.id) return latest;
    if (!latest) return entry;
    const timestamp=Date.parse(entry.snapshot.confirmedAt), best=Date.parse(latest.snapshot.confirmedAt);
    return !Number.isFinite(best) || timestamp>=best ? entry : latest;
  },undefined);
  if (!previous) return null;
  const snapshot = previous.snapshot;
  const before = snapshot.member.rehab, after = member.rehab;
  const protocol = changes(protocolFields(before),protocolFields(after));
  const orders = orderChanges(before?.allowed ?? [], after?.allowed ?? []);
  if (!protocol.length && !orders.length) return null;
  const confirmed = new Date(snapshot.confirmedAt);
  return <section className="order-note rehab-changes no-print">
    <h3>재활 지시 변경</h3>
    <p>확정본 {finals.indexOf(previous)+1} · v{snapshot.plan.revision} → 현재 초안 v{plan.revision}</p>
    <p>계획 확정 · {Number.isNaN(confirmed.getTime()) ? '날짜 미확인' : seoulDate(confirmed)} · {snapshot.confirmedBy}</p>
    <p>기존 확정본은 유지됩니다. 변경한 지시와 실제 회차 구성을 다시 대조하세요.</p>
    {protocol}
    {orders.map(({old,next,diff,label},i)=><details key={i} open={orders.length===1}>
      <summary><b>{!old ? '추가' : !next ? '삭제' : '변경'} · {label}</b></summary>
      {diff}
      <details><summary>연결 회차 확인</summary>
        <p>확정 당시 · {old ? sessionList(snapshot.plan,old) : '없음'}</p>
        <p>현재 초안 · {sessionList(plan,next ?? old)}</p>
      </details>
    </details>)}
    <details>
      <summary>전체 회차와 날짜 확인</summary>
      <p>필수·택일 구성과 주당 횟수는 연결된 운동이 없는 회차도 확인하세요.</p>
      <p>확정본 · {sessionList(snapshot.plan)}</p>
      <p>현재 초안 · {sessionList(plan)}</p>
    </details>
  </section>;
}
