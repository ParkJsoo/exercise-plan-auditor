import { addDays, daysBetween, sessionTimingReady, totals, validDate, type Member, type Plan, type Session } from './model';
import { secondsLabel } from './sideDose';
import { unresolved } from './tools';
import './periodComparison.css';

type Props = {member:Member; plan:Plan; onSelect:(session:Session)=>void};

// Compare the order and actual prescriptions. Dates and row IDs differ across
// weeks even when the same session was copied without changing its exercises.
function composition(sessions:Session[]) {
  return JSON.stringify(sessions.map(s => [s.placeId, s.exercises.map(ex => [
    ex.cardId, ex.orderId, ex.name, ex.kind, ex.purpose, ex.equipment, ex.tools,
    ex.allocation?.primary, ex.allocation?.support, ex.allocation?.other, ex.allocation?.conditions?.grip,
    ex.sideDose, ex.sets, ex.reps, ex.minutes, ex.restSeconds, ex.blockMinutes,
    ex.intensity, ex.load, ex.instructions, ex.adjustment,
  ])]));
}

function duration(minutes:number) {
  const decimal = Number(minutes.toFixed(2));
  if (Math.abs(minutes - decimal) < 1e-9 && (minutes === 0 || decimal > 0)) return decimal + '분';
  const seconds = minutes * 60;
  const nearest = Math.round(seconds);
  return nearest > 0 && Math.abs(seconds - nearest) < 1e-5
    ? secondsLabel(nearest) : '약 ' + secondsLabel(Math.ceil(seconds));
}

function difference(value:number, prior?:number) {
  if (prior === undefined) return '';
  const delta = Number((value - prior).toFixed(9));
  return delta === 0 ? ' 유지' : delta > 0 ? ' 증가' : ' 감소';
}

function Weeks({member, plan, onSelect}: Props) {
  const sorted = [...plan.sessions].sort((a,b) => a.date.localeCompare(b.date));
  if (!validDate(plan.startDate) || !Number.isInteger(plan.weeks) || plan.weeks < 1 || plan.weeks > 8 ||
      sorted.some(s => !validDate(s.date) || daysBetween(plan.startDate,s.date) < 0 ||
        daysBetween(plan.startDate,s.date) >= plan.weeks * 7)) {
    return <div>주차 비교 대기 · 계획 기간과 각 회차의 날짜를 확인하세요.</div>;
  }
  const weeks = Array.from({length:plan.weeks}, (_,index) => {
    const start = addDays(plan.startDate, 7 * index);
    const sessions = sorted.filter(s => Math.floor(daysBetween(plan.startDate,s.date)/7) === index);
    const ready = sessions.every(s => sessionTimingReady(s, member.rehab));
    return {
      start, sessions, sum:ready ? totals(sessions) : undefined,
      composition:ready && sessions.every(s => s.exercises.every(e =>
        ![e.name,e.purpose,e.equipment,e.intensity,e.load,e.instructions,e.adjustment].some(unresolved)))
        ? composition(sessions) : undefined,
      dates:sessions.map(s => daysBetween(start,s.date)).join(','),
    };
  });
  return weeks.map(({start,sessions,sum,composition,dates},i) => {
    const previous = weeks[i-1];
    const first = sessions[0];
    const offset = sorted.indexOf(first);
    const last = sorted[offset-1];
    const days = new Set(sessions.map(s => s.date)).size;
    return <div key={i} className="period-week">
      <div className="period-week-title">
        <strong>{i+1}주차</strong>
        <span>{start} ~ {addDays(start,6)}</span>
        <b>{days}일 · {sessions.length}회{difference(sessions.length,previous?.sessions.length)}</b>
      </div>
      {sessions.length === 0 ? <div>계획된 운동 없음</div> : <>
        {sum ? <div className="period-week-dose">
          <span>저항 {sum.sets}세트{difference(sum.sets,previous?.sum?.sets)}</span>
          <span>유산소 {duration(sum.aerobicMinutes)}{difference(sum.aerobicMinutes,previous?.sum?.aerobicMinutes)}</span>
        </div> : <div>실행량·휴식 또는 지시 확인 후 합계 비교</div>}
        {previous && <div>
          {!composition || !previous.composition ? '운동 구성 비교 대기' : composition === previous.composition ? '운동 구성 유지' : '운동 구성 변경'}
          {dates !== previous.dates && ' · 운동일 변경'}
        </div>}
        {last && <div className="period-week-gap">
          {last.date} → {first.date} · 날짜 간격 {daysBetween(last.date,first.date)}일
        </div>}
        <div className="period-week-links">
          {sessions.map((session,index) => <button key={session.id} type="button"
            aria-label={session.date+' · '+(offset+index+1)+'회차 · '+(session.title || '운동')+' 열기'}
            onClick={() => onSelect(session)}>
            {offset+index+1}회차 · {session.date.slice(5)} ({'일월화수목금토'[new Date(session.date+'T00:00:00Z').getUTCDay()]})
          </button>)}
        </div>
      </>}
    </div>;
  });
}

export function PeriodComparison(props: Props) {
  const {plan} = props;
  return <details className="period-comparison">
    <summary>주차별 구성 비교 · {plan.weeks}주</summary>
    <div className="period-comparison-note">
      계획 시작일부터 7일씩 나눠 직전 주와 비교합니다. 날짜 간격은 앞 회차와의 날짜 차이입니다. 회차를 눌러 수정하세요.
    </div>
    <Weeks {...props}/>
    <div className="period-comparison-review">
      <strong>다음 확인일 · {validDate(plan.checkpoint) ? plan.checkpoint : '입력 필요'}</strong>
      <div>{unresolved(plan.progression) ? '진행 조건을 확인하세요.' : plan.progression}</div>
      {props.member.rehab && props.member.rehab.progression !== plan.progression &&
        <strong>담당자가 확인한 진행 조건과 다릅니다. 기간 목표에서 대조하세요.</strong>}
      <div>실제 수행과 회복 상태에 따라 유지·조정 여부를 다시 확인하세요.</div>
    </div>
  </details>;
}
