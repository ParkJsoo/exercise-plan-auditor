import { sideInfo, sideOf } from './sideMovement';
import { siteRule, handTool, rowLabel, secondsLabel } from './sideDose';
import { timingHint, sideTimingHint } from './everyday';
import { visitLoan, visitPlaceId } from './visitEquipment';
import { allocationLabel, placeAt } from './inventory';
import { setupLabel } from './tools';
import { GOAL_LABELS, addDays, defaultExerciseLoad, sessionMinutes, sessionTimeText, type FinalizedPlan } from './model';
import type { VisitAction, VisitFinal } from './visitModel';
import type { BodyMeasurement } from './BodyInput';

export type HandoutSection = { title: string; lines: string[]; newPage?: boolean; pageLabel?: string; role?: 'action' | 'session' | 'exercise' };
export type MeasurementTable = { date: string; context: string; rows: { name: string; value: string }[] };
export type GuideAction = {duration?:string} & Pick<VisitAction, 'kind'|'title'|'recurrence'|'when'|'where'|'method'|'intensity'|'rest'|'minutes'|'equipment'|'amount'|'alternative'|'adjustment'>;
export type Guide = {
  date: string; actions: GuideAction[]; summary: string; question: string; facts?: string;
  next: string; held: string[]; measurement?: MeasurementTable;
};
export type ExerciseRow = {
  name:string; hand?:string; posture?:string; route?:boolean; site?:string; phase:string; dose:string; rest:string; equipment:string; setup?:string; timing?:string; intensity:string;
  purpose:string; instructions:string; load:string; adjustment:string;
};
export type SessionSheet = { duration?:string; date:string; title:string; minutes:number; rows:ExerciseRow[] };
export type PlanBook = {
  timing?:string; start:string; weeks:number; timezone:string; checkpoint:string; progression:string;
  limits:HandoutSection[]; measurement?:MeasurementTable; sessions:SessionSheet[];
};
export type Handout = { plan?: PlanBook; guide?: Guide; title: string; meta: string; edition?: string; sections: HandoutSection[] };
const metricLabels: Record<string, string> = { height: '키', weight: '체중', skeletalMuscle: '골격근량', fatMass: '체지방량', fatPercent: '체지방률' };
const dateTime = (stamp: string) => new Date(stamp).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false }) + ' (한국시간)';
function measurementTable(body: BodyMeasurement): MeasurementTable {
  return { date: body.measuredOn, context: measured(body)[1], rows: body.values.map(v => ({
    name: metricLabels[v.metric] ?? v.metric, value: v.value + ' ' + v.unit
  })) };
}
function measured(body: BodyMeasurement): string[] {
  return [`${body.measuredOn} 측정 · ${body.values.map(v => `${metricLabels[v.metric] ?? v.metric} ${v.value} ${v.unit}`).join(' · ')}`,
    `측정 조건: ${body.conditions || '미확인 — 비교 전 확인 필요'}${body.device ? ' · ' + body.device : ''}`];
}

// Explicit visitor-facing fields only. No draft/source payloads or model findings are serialized.
export function projectVisit(final: Pick<VisitFinal, 'draft' | 'selected' | 'held' | 'body' | 'kind'> & { confirmedAt?: string }, version: number): Handout {
  const { draft, held, body } = final;
  const selected = final.selected.map((action):VisitAction & {duration?:string} => {
    if (action.kind === 'exercise' && draft.member.inventory) {
      const name = placeAt(draft.member.inventory,visitPlaceId(draft,action))?.name;
      const measured = action.sideDose && sideInfo({...action,name:action.title});
      const stock = allocationLabel(action.allocation);
      const setting = measured?.posture ? [stock,measured.timing].filter(Boolean).join('\n') : measured ? [stock && action.equipment+' '+stock,measured.timing].filter(Boolean).join(' · ') : stock;
      const backup = action.backup && [action.backup.equipment,allocationLabel({primary:action.backup})].filter(Boolean).join(' · ');
      const limit=measured && siteRule(sideOf({...action,name:action.title}));
      return {...action, adjustment:limit ? limit+' '+action.adjustment : action.adjustment, ...(measured ? {amount:measured.summary,rest:measured.rest,
          duration:measured.seconds==null?'계산 대기':secondsLabel(measured.seconds)} : {}), alternative: [action.alternative,backup].filter(Boolean).join(' · '), where:[...new Set([name?.trim(),action.where.trim()].filter(Boolean))].join(' · '),
        when:[action.when,visitLoan(draft, action) && action.useFrom && (action.recurrence==='once' ? action.useFrom : action.useFrom+' ~ '+action.useUntil+'까지만')].filter(Boolean).join(' · '),
        method:[setting,action.method].filter(Boolean).join('\n')};
    }
    const setup = action.kind === 'exercise' && setupLabel(action.equipment, draft.member.tools);
    return setup ? { ...action, method: setup + '\n' + action.method } : action;
  });
  const sections: HandoutSection[] = [{ title: '오늘의 요점', lines: [draft.reason + ' · ' + draft.question, draft.summary] }];
  if (draft.publicFacts) sections.push({ title: '오늘 확인한 내용', lines: [draft.publicFacts] });
  if (body) sections.push({ title: '함께 확인한 측정값', lines: measured(body) });
  const details: HandoutSection[] = [];
  for (const [index, action] of selected.entries()) {
    const deferred = action.method.length > 180 || action.method.split('\n').length > (action.sideDose?.accessPlan || action.sideDose?.gait ? 5 : action.sideDose?.strapMark ? 4 : 3);
    const label = (index + 1) + '. ' + action.title;
    const lines = [`${action.recurrence === 'once' ? '한 번 확인' : '반복 실천'} · ${action.when} · ${action.where}`,
      deferred ? '시작 방법: 뒤쪽의 행동별 상세 설명을 확인하세요.' : action.method];
    if (action.kind === 'exercise') lines.push(`실행량: ${action.amount} · 강도: ${action.intensity} · 휴식: ${action.rest}`, [action.duration ? '소요 시간: '+action.duration : action.minutes == null ? '' : `소요 시간: ${action.minutes}분`, action.equipment && '장비: ' + action.equipment].filter(Boolean).join(' · '));
    lines.push('어려울 때: ' + action.alternative, '조절·재확인: ' + action.adjustment);
    sections.push({ title: label, lines: lines.filter(Boolean), role: 'action' });
    if (deferred) details.push({ title: '행동 상세 · ' + label, lines: [action.method], newPage: !details.length });
  }
  if (!selected.length) sections.push({ title: '실행 행동', lines: ['오늘 합의한 실행 행동은 없습니다. 이 안내는 구체 운동을 시작해도 된다는 승인이 아닙니다.'] });
  if (draft.nextCheck || held.length) sections.push({ title: '먼저 확인할 내용', lines: [draft.nextCheck, ...held.map(a => `실행 보류 · ${a.title} — ${a.holdReason}`)].filter(Boolean) });
  const guide: Guide = {
    date: draft.date, summary: draft.summary, question: sections[0].lines[0], facts: draft.publicFacts,
    next: draft.nextCheck, held: held.map(a => a.title + ' — ' + a.holdReason),
    measurement: body ? measurementTable(body) : undefined,
    actions: selected.map(({kind, title, recurrence, when, where, method, intensity, rest, minutes, equipment, amount, alternative, adjustment, duration}) =>
      ({kind, title, recurrence, when, where, method, intensity, rest, minutes, equipment, amount, alternative, adjustment, duration})),
  };
  return { guide, edition: `상담 안내문 ${version}판`, title: final.kind === 'practice' ? '함께 정한 실천 안내' : '설명·추가 확인 안내',
    meta: [`상담일 ${draft.date}`, `상담자 ${draft.professional}`, draft.organization, final.confirmedAt ? `확정 ${dateTime(final.confirmedAt)}` : '검토 미리보기', `안내문 ${version}판`].filter(Boolean).join(' · '), sections: sections.concat(details) };
}

export function projectPlan(snapshot: FinalizedPlan, body: BodyMeasurement | null, version: number): Handout {
  const p = snapshot.plan, member = snapshot.member;
  const sessions = [...p.sessions].sort((a, b) => a.date.localeCompare(b.date));
  const schedule: string[] = [];
  for (let week = 0; week < p.weeks; week++) {
    const start = addDays(p.startDate, week * 7), end = addDays(start, 6);
    const dates = sessions.filter(s => s.date >= start && s.date <= end).map(s => s.date.slice(5));
    schedule.push(`${week + 1}주 · ${start} ~ ${end} · ${dates.length ? dates.length + '회 (' + dates.join(', ') + ')' : '예정된 회차 없음'}`);
  }
  const sections: HandoutSection[] = [
    { title: '기간과 목표', lines: [`${p.startDate} ~ ${addDays(p.startDate, p.weeks * 7 - 1)} (${p.weeks}주) · ${p.timezone}`, '목표: ' + GOAL_LABELS[p.goal]] },
    { title: '주간 일정', lines: schedule },
    { title: '조절 기준과 다음 확인', lines: [p.progression, '다음 확인: ' + p.checkpoint] },
  ];
  if (member.restrictions.status === 'confirmed') sections.push({ title: '확인한 운동 제한', lines: [member.restrictions.value] });
  const r = member.rehab;
  if (r && r.status === 'confirmed') sections.push({ title: '확인된 재활 범위', lines: [
    `프로토콜 ${r.protocol} · ${r.version} · 단계: ${r.stage}`, '허용 범위·제한: ' + r.restrictions, '진행·보류 기준: ' + r.progression,
    ...(r.sessionsPerWeek!=null ? ['지시한 주당 구성 '+r.sessionsPerWeek+'회'] : []),
    ...(r.maxSessionsPerWeek != null ? [`주당 최대 ${r.maxSessionsPerWeek}회`] : []), `출처: ${r.source} · 확인자: ${r.confirmedBy} · ${r.confirmedAt}`] });
  const plan:PlanBook={start:p.startDate,weeks:p.weeks,timezone:p.timezone,checkpoint:p.checkpoint,
    progression:p.progression,limits:sections.slice(3),measurement:body?measurementTable(body):undefined,sessions:[]};
  if (body) sections.push({ title: '선택한 측정 참고', lines: measured(body) });
  if (sessions.some(s=>s.exercises.some(e=>e.sideDose))) {
    plan.timing=sideTimingHint+(sessions.some(s=>s.exercises.some(e=>!e.sideDose)) ? ' '+timingHint : '');
  }
  for (const [index, s] of sessions.entries()) {
    const rows:ExerciseRow[]=[];
    const title = member.inventory ? s.title + ' · ' + (placeAt(member.inventory,s.placeId)?.name ?? '') : s.title;
    const manual = s.exercises.some(e=>e.blockMinutes!=null);
    const duration=s.exercises.some(e=>e.sideDose) ? sessionTimeText(s) : undefined;
    if (manual && !plan.timing) plan.timing=timingHint;
    plan.sessions.push({title,date:s.date,duration,minutes:Math.ceil(sessionMinutes(s)),rows});
    sections.push({ title: `${index + 1}회차 · ${s.date} · ${title}`, role: 'session', newPage: true, pageLabel: `${index + 1}회차 · ${s.date}`,
      lines: [`예상 약 ${sessionTimeText(s)} · ${duration ? sideTimingHint : manual ? timingHint : '반복당 3초, 세트 사이 휴식, 운동 간 전환 30초를 사용한 추정입니다.'}`] });
    for (const [order,e] of s.exercises.entries()) {
      const measured=e.sideDose && sideInfo(e);
      const instructions=measured?.setup ? measured.setup+' · '+e.instructions : e.instructions;
      const dose = measured ? measured.summary : e.kind === 'resistance' ? `${e.sets ?? '미확인'}세트 × ${e.reps ?? '미확인'}회` : `${e.minutes ?? '미확인'}분`;
      const purpose=e.purpose.trim();
      const phase=['준비','본운동','정리'].includes(purpose) ? purpose :
        e.cardId==='warm-up' ? '준비' : e.cardId==='cool-down' ? '정리' : '본운동';
      const load = e.kind !== 'resistance' && e.load === defaultExerciseLoad(e.kind) && e.load === e.intensity ? '' : e.load;
      const rest = measured ? measured.rest : e.restSeconds==null?'미확인':e.restSeconds+'초';
      const setup = [allocationLabel(e.allocation) || setupLabel(e.equipment, e.tools),
        e.blockMinutes!=null && '준비·전환·휴식 포함 총 '+e.blockMinutes+'분'].filter(Boolean).join(' · ');
      const type=sideOf(e), mode=e.sideDose?.mode;
      const site=measured && siteRule(type);
      const hand=type && handTool(type) && (mode==='left' || mode==='right') ? rowLabel(type,mode) : undefined;
      rows.push({phase,name:e.name,hand,site,route:type==='water'||type==='cane',posture:measured?.posture,dose,rest:measured && e.sideDose?.rest ? e.sideDose.rest+'초' : rest,equipment:e.equipment,
        timing:measured && [measured.clock,e.sideDose?.rest ? '휴식은 '+measured.rest : ''].filter(Boolean).join(' · '),
        intensity:e.intensity,purpose:e.purpose,setup,instructions,load,adjustment:e.adjustment});
      sections.push({ title: `${order + 1}. ${e.name}`, role: 'exercise', lines: [`실행량: ${dose} · 휴식: ${rest} · 장비: ${e.equipment}`,
        '목적: ' + e.purpose, '강도: ' + e.intensity, ...(setup ? ['장비 설정: ' + setup] : []), ...(site ? ['현장 조건: '+site] : []), ...(measured ? ['시간: '+measured.timing] : []), '방법: ' + instructions, ...(load ? ['부하 결정: ' + load] : []), '조절·중단: ' + e.adjustment] });
    }
  }
  return { plan, edition: `기간 계획서 ${version}판`, title: GOAL_LABELS[p.goal] + ' 운동계획', meta: `전문가 확정 · 확인자 ${snapshot.confirmedBy} · 확정 ${dateTime(snapshot.confirmedAt)} · 계획서 ${version}판 · 계획 v${p.revision}`, sections };
}
