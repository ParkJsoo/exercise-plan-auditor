import { CARDS, confirmedTraining, daysBetween, sessionMinutes, sessionTimingReady, totals, type Member, type Plan, type Session } from './model';
import { goals } from './MemberEditor';

// Recompute from the open plan so comparisons stay meaningful after an edit or restore.
export function PlanBasis({member,plan,session}:{member:Member;plan:Plan;session:Session}) {
  if (member.rehab || member.goal==='rehab' || plan.goal==='rehab' || plan.origin!=='generated') return null;
  const profile=member.trainingProfile;
  const verified=confirmedTraining(member);
  const week=Math.floor(daysBetween(plan.startDate,session.date)/7);
  const count=plan.sessions.filter(s=>Math.floor(daysBetween(plan.startDate,s.date)/7)===week).length;
  const ready=sessionTimingReady(session);
  const duration=ready ? sessionMinutes(session) : null;
  const usePreference=member.preferredMinutes!=null && member.minutes!=null && member.preferredMinutes<=member.minutes;
  const budget=usePreference ? member.preferredMinutes : member.minutes;
  const difference=duration!=null && budget!=null ? +(budget-duration).toFixed(2) : null;
  const observed=session.exercises.filter(e=>e.kind==='resistance' && profile?.familiarResistanceIds.includes(e.cardId)
    && CARDS.some(c=>c.id===e.cardId && c.name===e.name && c.equipment===e.equipment));
  const cardio=session.exercises.filter(e=>e.kind==='aerobic');
  const order=session.exercises.map(e=>e.kind==='resistance'?'저항':e.kind==='aerobic'?'유산소':e.name.replace(/^(준비|정리) 움직임$/,'$1')||'이름 미입력')
    .filter((label,i,all)=>i===0 || label!==all[i-1]);
  const amount=totals([session]);
  const agreed=verified && profile?.startAerobicMinutes!=null;
  const strategy={
    strength:'같은 목적에서 확인한 기준 동작이 있으면 우선 반복합니다.',
    hypertrophy:'같은 목적의 확인 동작이 여러 가지면 번갈아 구성합니다.',
    body_composition:profile?.aerobicCardId && verified ? '준비 후 확인한 유산소를 먼저 배치합니다. 시간이 짧으면 유산소 시간을 우선합니다.' : '확인된 유산소 동작이 없어 체력 증진과 같은 순서와 배분을 사용합니다.',
    fitness:'준비 후 저항운동을 먼저 배치합니다.'+(agreed?'':' 시간이 짧으면 저항운동 세트를 우선합니다.'),
  }[plan.goal];
  return <details className="order-note plan-basis" aria-label="회차 구성과 입력 대조">
    <summary>{goals[plan.goal]} · 회차 구성과 입력 대조</summary>
    <p><strong>현재 순서</strong> · {order.join(' → ')||'운동 없음'}</p>
    <p>{member.goal===plan.goal ? '새 초안 기준 · '+strategy : '회원 목표가 바뀌었습니다. 현재 구성을 다시 확인하세요.'}</p>
    <dl>
      {ready && <><dt>저항 {amount.sets}세트</dt><dd>유산소 {Number(amount.aerobicMinutes.toFixed(2))}분</dd></>}
      {week>=0 && week<plan.weeks && <><dt>{week+1}주차 {count}회</dt><dd>{member.preferredDaysPerWeek!=null?'희망 주 '+member.preferredDaysPerWeek+'회':'희망 횟수 미지정'} · 가능 주 {member.daysPerWeek??'?'}회</dd></>}
      <dt>{duration!=null?'예상 '+Number(duration.toFixed(2))+'분':'계산 대기'}</dt>
      <dd>{member.preferredMinutes!=null?'희망 '+member.preferredMinutes+'분 이내 · ':''}가능 {member.minutes??'?'}분</dd>
      {difference!=null && difference!==0 && <><dt>{difference>0?'여유':'초과'} 약 {Math.abs(difference)}분</dt><dd>{usePreference?'희망 시간 기준':'가능 시간 기준'}</dd></>}
    </dl>
    {!verified && <p>기본 정보·환경을 확인하세요. 입력한 동작과 분량의 확인이 필요합니다.</p>}
    {verified && plan.goal==='strength' && !observed.length && <p>이 회차에 수행 확인 목록과 일치하는 저항운동이 없습니다. 실제 수행을 확인하세요.</p>}
    {verified && observed.length>0 && <p>수행 확인 목록과 일치 · {observed.map(e=>e.name).join(', ')}</p>}
    {verified && profile?.startAerobicMinutes!=null &&
      <p>유산소 시작 합의 · {CARDS.find(c=>c.id===profile.aerobicCardId)?.name??'동작 확인 필요'} {profile.startAerobicMinutes}분</p>}
    {cardio.length>0 && <p>현재 유산소 · {cardio.map(e=>e.name).join(', ')} {ready?Number(amount.aerobicMinutes.toFixed(2))+'분':'시간 확인 필요'}</p>}
    <p>수행 반응을 확인한 뒤 분량을 조정하세요.</p>
  </details>;
}
