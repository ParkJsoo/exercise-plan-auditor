import { daysBetween, sessionTimingReady, totals, validDate, type Alternative, type Exercise, type Member, type Plan, type Session } from './model';
import { sideInfo } from './sideMovement';
import { secondsLabel, sides } from './sideDose';
import { allocationLabel } from './inventory';
import { setupLabel } from './tools';
import './alternativeImpact.css';

function briefMinutes(value: number) {
  // Use seconds for recurring decimals. Ignore only floating point timing noise.
  const exact = value * 60;
  const nearest = Math.round(exact);
  if (nearest > 0 && Math.abs(exact - nearest) < 1e-5) return secondsLabel(nearest);
  return '약 ' + secondsLabel(Math.ceil(exact));
}

function shortDecimal(value:number) {
  return Math.abs(value - Number(value.toFixed(2))) < 1e-9 && (value === 0 || value >= 0.01);
}

function measure(before: number | undefined, after: number | undefined, unit: string) {
  const asClock = unit === '분' && [before,after].some(v => v !== undefined && !shortDecimal(v));
  const label = (value?:number) => value === undefined ? '계산 대기'
    : asClock ? briefMinutes(value) : Number(value.toFixed(2)) + unit;
  if (before === undefined || after === undefined)
    return before === after ? '계산 대기' : label(before) + ' → ' + label(after);
  if (before === after) return label(after) + ' 유지';
  if (label(before) === label(after)) return label(after) + (after > before ? ' (1초 미만 증가)' : ' (1초 미만 감소)');
  return <>{asClock ? label(before) : Number(before.toFixed(2))} → <strong>{label(after)}</strong></>;
}

function ImpactScope({title, before, after, member}: {
  title:string; before:Session[]; after:Session[]; member:Member;
}) {
  const sum = (rows: Session[]) => rows.length && rows.every(s => sessionTimingReady(s,member.rehab))
    ? totals(rows) : undefined;
  const original = sum(before), alternative = sum(after);
  return <div className="impact-scope">
    <strong>{title}</strong>
    <dl>
      <dt>예상 시간</dt><dd>{measure(original?.minutes, alternative?.minutes, '분')}</dd>
      <dt>저항운동</dt><dd>{measure(original?.sets, alternative?.sets, '세트')}</dd>
      <dt>유산소</dt><dd>{measure(original?.aerobicMinutes, alternative?.aerobicMinutes, '분')}</dd>
    </dl>
  </div>;
}

function execution(ex: Exercise) {
  const side = sideInfo(ex);
  const dose = side ? side.summary || '수행 방식 확인' : ex.kind === 'resistance'
    ? (ex.sets ?? '?') + '세트 × ' + (ex.reps ?? '?') + '회'
    : ex.minutes === null ? '시간 미확인' : shortDecimal(ex.minutes) ? Number(ex.minutes.toFixed(2)) + '분' : briefMinutes(ex.minutes);
  let rest = ex.restSeconds === null ? '미확인' : ex.restSeconds + '초';
  if (side) {
    const gaps = sides(ex.sideDose).reduce((sum,k) => sum + Math.max(0, (ex.sideDose?.[k]?.sets ?? 0) - 1), 0);
    rest = side.seconds == null ? '확인 필요' : gaps ? ex.sideDose!.rest + '초 × ' + gaps + '회' : '0회';
  } else if (ex.kind === 'resistance' && ex.sets !== null) {
    rest = ex.sets === 1 ? '0회' : rest + ' × ' + (ex.sets - 1) + '회';
  }
  return {
    실행량: dose, 휴식: rest, 강도: ex.intensity, 목적: ex.purpose,
    장비: [ex.equipment, allocationLabel(ex.allocation) || setupLabel(ex.equipment,ex.tools), side?.setup].filter(Boolean).join(' · '),
    부하: ex.load, 수행: ex.instructions, '조절·중단': ex.adjustment,
    '수행 시간': side?.timing || (ex.blockMinutes == null ? '' : '준비·전환·휴식 포함 ' + ex.blockMinutes + '분'),
  };
}

function ExerciseChange({before,after}: {before:Exercise; after:Exercise}) {
  const a = execution(before), b = execution(after);
  function line(key: keyof typeof a) {
    if (key === '수행 시간' && !a[key] && !b[key]) return null;
    return <div key={key}><span>{key}</span> {a[key] || '미확인'}{a[key] !== b[key] && <> → <strong>{b[key] || '미확인'}</strong></>}</div>;
  }
  return <div className="impact-exercise">
    <strong>{before.name}{before.name !== after.name && ' → ' + after.name}</strong>
    {line('실행량')}{line('휴식')}
    <details>
      <summary>수행 조건 비교</summary>
      {line('강도')}{line('목적')}{line('장비')}{line('부하')}{line('수행')}{line('조절·중단')}{line('수행 시간')}
    </details>
  </div>;
}

export function AlternativeImpact({plan,member,option}: {plan:Plan; member:Member; option:Alternative}) {
  // The three operations keep session IDs, exercise IDs and plan week boundaries.
  const originals = new Map(plan.sessions.map(s => [s.id,s]));
  const changes = option.plan.sessions.flatMap(after => {
    const before = originals.get(after.id);
    if (!before) return [];
    const exercises = before.exercises.flatMap((ex,i) => {
      const next = after.exercises[i];
      return next && JSON.stringify(ex) !== JSON.stringify(next) ? [{before:ex,after:next}] : [];
    });
    return exercises.length || before.date !== after.date ? [{before,after,exercises}] : [];
  });
  if (!changes.length) return null;
  const index = (s:Session) => Math.floor(daysBetween(plan.startDate,s.date) / 7);
  const week = index(changes[0].before);
  const knownWeek = validDate(plan.startDate) && plan.sessions.every(s => validDate(s.date)) && week >= 0 && week < plan.weeks;
  const inWeek = (s:Session) => index(s) === week;
  const sessions = changes.map(({before,after}) =>
    <ImpactScope key={before.id} title={before.date + ' 회차'} before={[before]} after={[after]} member={member}/>);
  return <div className="alternative-impact">
    <div className="impact-heading">현재 → 적용 후</div>
    <div className="impact-scopes">
      {option.scope !== 'week' && sessions}
      {knownWeek ? <ImpactScope title={'계획 ' + (week + 1) + '주차 합계'}
        before={plan.sessions.filter(inWeek)} after={option.plan.sessions.filter(inWeek)} member={member}/>
        : <div>운동일을 확인한 뒤 주간 합계를 비교하세요.</div>}
    </div>
    {option.scope === 'week' && <details>
      <summary>이동할 {changes.length}회차 실행량</summary>
      <div className="impact-scopes">{sessions}</div>
    </details>}
    {option.scope !== 'week' && <div className="impact-exercises">
      {changes.flatMap(s => s.exercises.map(pair => <ExerciseChange key={pair.before.id} {...pair}/>))}
    </div>}
  </div>;
}
