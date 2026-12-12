import { expect, test } from '@playwright/test';
import {
  isAssessmentList, maxTugRecords, recordTug, startTug, tugChecks, tugInput, tugProblems, type TugRecord,
} from '../src/studio/assessment';

const date = '2026-12-12';
function measured(): TugRecord {
  return {
    ...startTug(), date, outcome: '측정 완료', distance: '3 m', aid: '지팡이', aidAllowed: true,
    checks: Object.keys(tugChecks) as TugRecord['checks'], seconds: '12.50', verified: true,
  };
}

test('TUG · 계획에서 시간을 가져오지 않고 검사일과 직접 잰 초 단위 값만 기록한다', () => {
  const r = measured();
  expect(startTug()).toMatchObject({ outcome: '', seconds: '', checks: [], aid: '', verified: false });
  expect(isAssessmentList([startTug()])).toBe(true);
  for (const seconds of ['', '0', '-1', '0.00', '1분', '10초', '10:03', '1e2', '12.', 'NaN']) {
    expect(() => recordTug([{ ...r, seconds }], date)).toThrow();
  }
  for (const value of ['1,5', '1분30초', '1:05', '3e2', '4'.repeat(40)]) {
    const draft = { ...r, seconds: tugInput(value) };
    expect(isAssessmentList([draft])).toBe(true);
    expect(() => recordTug([draft], date)).toThrow();
  }
  for (const day of ['', '2026-02-29', '2026-12-13']) {
    expect(() => recordTug([{ ...r, date: day }], date)).toThrow();
  }
  expect(() => recordTug([r], '2026-12-11')).toThrow();
  const [result] = recordTug([r], date);
  expect(result).toEqual({ ...r, state: 'recorded' });
  expect(isAssessmentList([result])).toBe(true);
  expect(() => recordTug([result], date)).toThrow();
});

test('TUG · 거리·허용 보조기·관찰자·계시 대조를 하나라도 누락하면 측정 완료 보류', () => {
  const r = measured();
  for (const key of r.checks) {
    expect(tugProblems({ ...r, checks: r.checks.filter(k => k !== key) }, date).length).toBeGreaterThan(0);
  }
  for (const patch of [{ aid: '' }, { aidAllowed: false }, { verified: false }, { distance: '' }] as const) {
    expect(() => recordTug([{ ...r, ...patch }], date)).toThrow();
  }
  const without: TugRecord = { ...r, distance: '10 ft', aid: '사용하지 않음', aidAllowed: false };
  expect(recordTug([without], date)[0].distance).toBe('10 ft');
  expect(() => recordTug([{ ...without, signs: ['보조기 사용이 어려움'] }], date)).toThrow();
});

test('TUG · 중단·미완료는 사유를 남기고 시간을 측정값으로 인정하지 않는다', () => {
  for (const outcome of ['검사 중단', '측정 미완료'] as const) {
    const r: TugRecord = { ...startTug(), outcome, date, verified: true, reason: '현장 판단' };
    expect(() => recordTug([{ ...r, reason: '' }], date)).toThrow();
    expect(() => recordTug([{ ...r, seconds: '5' }], date)).toThrow();
    expect(recordTug([r], date)[0]).toMatchObject({ outcome, seconds: '', reason: '현장 판단' });
  }
});

test('TUG · 정정 후 이전 기록을 유지하고 동시 초안·갈라진 정정 이력·알 수 없는 저장 필드를 거부한다', () => {
  const [first] = recordTug([measured()], date);
  const draft = startTug(first);
  expect(draft).toMatchObject({ state: 'draft', replaces: first.id, verified: false });
  expect(isAssessmentList([first, draft])).toBe(true);
  expect(() => recordTug([first, draft], date)).toThrow();
  const second = recordTug([first, { ...draft, seconds: '13.05', verified: true }], date);
  expect(second.map(r => r.seconds)).toEqual(['12.50', '13.05']);
  expect(isAssessmentList(JSON.parse(JSON.stringify(second)))).toBe(true);
  expect(isAssessmentList([...second, startTug(second[1])])).toBe(true);
  expect(isAssessmentList([...second, startTug(first)])).toBe(false);
  for (const broken of [
    [first, first], [draft], [startTug(), startTug()], [{ ...first, extra: 'x' }],
    [{ ...first, protocol: 'unknown' }], [{ ...first, checks: [...first.checks, 'start'] }],
    [{ ...first, state: 'recorded', seconds: '' }], [{ ...first, date: '2025-11-31' }],
    [{ ...first, verified: false }], [{ ...first, signs: ['unknown'] }],
    Array.from({ length: maxTugRecords + 1 }, () => ({ ...measured(), state: 'recorded' })),
  ]) expect(isAssessmentList(broken)).toBe(false);
});

test('TUG · 원문 검사 결과를 계획과 상담의 걷기 운동으로 사용할 수 없다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const {blankMember,makeExercise,emptyPlan,reviewPlan}=await import('../src/studio/model');
  const {createVisitAction,newVisit,reviewVisit}=await import('../src/studio/visitModel');
  const person=blankMember();
  for(const raw of ['걷기 TUG 13초','걷기 10분\n주의: TUG 검사 금지','걷기 10분; 제한: TUG 12초','Timed Up and Go 3 m','일어나서 걸어가기 검사 10초','의자에서 일어나 걷기 검사 12.5초','일어나서 걷기 검사 12.45초','일어나서 걷고 다시 앉기 12초'])
    expect(()=>readPlanText(raw,person,date,1)).toThrow('TUG 검사');
  const restriction='걷기 10분; 주의: TUG 검사 금지';
  const restricted=readPlanText(restriction,person,date,1).plan;
  expect(restricted.sessions[0].exercises[0].sourceQuote).toBe(restriction);
  expect(reviewPlan(person,restricted).findings.some(i=>i.title==='검사와 운동 구분')).toBe(false);
  const plan=emptyPlan(person,date,1);
  plan.sessions.push({id:'1',date,title:'합성',exercises:[{...makeExercise('walk'),instructions:'TUG 13초'}]});
  for(const patch of [{name:'주의: TUG 검사 금지'},{sourceQuote:'TUG 금지'},{instructions:'TUG 13초'},{intensity:'TUG 12.45초'},{adjustment:'TUG 12초'},
    {sourceQuote:'걷기 TUG 13초'},{sideDose:{gait:'TUG 13초'}}]){
    plan.sessions[0].exercises[0]={...makeExercise('walk'),...patch};
    expect(reviewPlan(person,plan).findings.some(i=>i.blocking && i.title==='검사와 운동 구분')).toBe(true);
  }
  const visit=newVisit(date,{member:person});
  for(const patch of [{title:'TUG 금지'},{method:'TUG 13초'},{intensity:'TUG 12초'},{rest:'TUG 13초'},{adjustment:'TUG 13초'},{sideDose:{gait:'TUG 13초'}}]){
    visit.actions=[{...createVisitAction('exercise'),status:'selected',title:'걷기',...patch}];
    expect(reviewVisit(visit).findings.some(i=>i.blocking && i.detail.includes('TUG 검사'))).toBe(true);
  }
});
