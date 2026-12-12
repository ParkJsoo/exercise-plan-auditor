import { test, expect } from '@playwright/test';
import {
  blankMember, generatePlan, reviewPlan, alternativeObstacle, totals, proposeAlternatives, reviewIsCurrent,
  type Member, type TrainingProfile,
} from '../src/studio/model';

const day = '2026-12-14';
function example(profile: Partial<TrainingProfile> = {}): Member {
  const fact = {status:'confirmed' as const,source:'합성 기록',confirmedAt:'2026-12-11',value:'대면 확인'};
  return {
    ...blankMember(), goal:'fitness', age:32, daysPerWeek:3, minutes:45, equipment:['의자'],
    experience:'합성 동작 확인', activity:'합성 걷기', information:fact,
    health:{...fact,status:'not_applicable'}, restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{familiarResistanceIds:[],aerobicCardId:'walk',maxAerobicMinutes:null,maxResistanceSets:null,...profile},
  };
}

test('개인화 · 가능한 상한과 희망 횟수·시간을 나누고 합의한 분량을 자동 증량하지 않는다', () => {
  const member = {...example({startAerobicMinutes:8}), preferredDaysPerWeek:2, preferredMinutes:20};
  const plan = generatePlan(member,day,2);
  expect(plan.sessions.map(s=>s.date)).toEqual([day,'2026-12-17','2026-12-21','2026-12-24']);
  for (const s of plan.sessions) {
    expect(totals([s]).minutes).toBeLessThanOrEqual(20);
    expect(totals([s]).aerobicMinutes).toBe(8);
  }
  const review = reviewPlan(member,plan);
  expect(review.findings.filter(f=>f.blocking || f.title.includes('횟수'))).toEqual([]);
  const more = {...member,minutes:90,daysPerWeek:5,trainingProfile:{...member.trainingProfile!,maxAerobicMinutes:40}};
  expect(totals(generatePlan(more,day,2).sessions)).toEqual(totals(plan.sessions));
  expect(reviewIsCurrent(review,{...member,preferredMinutes:19},plan)).toBe(false);
  const change = {...member,preferredMinutes:17,preferredDaysPerWeek:1};
  const findings = reviewPlan(change,plan).findings;
  expect(findings.some(f=>!f.blocking && f.title==='희망 시간 초과')).toBe(true);
  expect(findings.some(f=>!f.blocking && f.title.includes('희망 횟수와 다름'))).toBe(true);
});

test('개인화 · 확인한 유산소가 있는 체성분 목표에서만 짧은 회차의 배분이 달라진다', () => {
  const base = {...example(),preferredMinutes:30};
  const dose = (m:Member)=>totals([generatePlan(m,day,1).sessions[0]]);
  expect(dose(base)).toMatchObject({sets:6,aerobicMinutes:17});
  const body = {...base,goal:'body_composition' as const};
  expect(dose(body)).toMatchObject({sets:3,aerobicMinutes:20});
  expect(dose({...body,trainingProfile:{...body.trainingProfile!,maxAerobicMinutes:10}})).toMatchObject({sets:6,aerobicMinutes:10});
  expect(dose({...body,trainingProfile:undefined})).toEqual(dose(base));
  expect(dose({...body,information:{...body.information,status:'unknown'}})).toEqual(dose(base));
});

test('개인화 · 근력은 같은 목적의 확인 동작 반복, 근비대는 확인된 동작을 순환한다', () => {
  for (const familiarOnly of [false,true]) {
    const base = example({familiarResistanceIds:['chair-squat','squat'],familiarOnly});
    const ids = (goal:Member['goal'])=>generatePlan({...base,goal},day,1).sessions
      .flatMap(s=>s.exercises.filter(e=>e.purpose==='하체 밀기').map(e=>e.cardId));
    expect(ids('strength')).toEqual(familiarOnly?['squat','squat','squat']:['squat','squat']);
    expect(ids('hypertrophy')).toEqual(familiarOnly?['squat','chair-squat','squat']:['squat','chair-squat']);
  }
});

test('개인화 · 근력·근비대에 합의한 유산소를 포함하고 임의로 단축하거나 대체하지 않는다', () => {
  for (const goal of ['strength','hypertrophy'] as const) {
    const m = {...example({aerobicCardId:'cycle',startAerobicMinutes:8.5}),goal};
    expect(()=>generatePlan(m,day,1)).toThrow('자전거');
    m.equipment.push('자전거');
    const plan = generatePlan(m,day,1);
    for (const session of plan.sessions) expect(session.exercises.find(e=>e.cardId==='cycle')?.minutes).toBe(8.5);
    expect(()=>generatePlan({...m,preferredMinutes:13},day,1)).toThrow('합의한 유산소 8.5분');
    const [option] = proposeAlternatives(m,plan,{scope:'session',sessionId:plan.sessions[0].id,reason:'시간',goal:'동작',keepVolume:'sets',targetMinutes:20});
    const findings = reviewPlan(m,option.plan).findings;
    expect(findings.some(f=>f.title.includes('시작 분량과 다름') && !f.blocking)).toBe(true);
    expect(findings.filter(f=>f.blocking)).toEqual([]);
  }
});

test('개인화 · 미확인 시작 요청과 명시 상한 충돌을 구분하고 재활 지시를 우선한다', () => {
  const valid = example({startAerobicMinutes:10});
  const plan = generatePlan(valid,day,1);
  for (const m of [
    {...valid,preferredDaysPerWeek:4},{...valid,preferredDaysPerWeek:1.5},{...valid,preferredMinutes:46},
    {...valid,preferredMinutes:9},example({startAerobicMinutes:10,maxAerobicMinutes:8}),
  ]) {
    expect(()=>generatePlan(m,day,1)).toThrow();
    expect(reviewPlan(m,plan).findings.some(f=>f.status==='conflict' && f.blocking)).toBe(true);
  }
  for(const m of [example({startAerobicMinutes:10,aerobicCardId:null}),
    {...valid,information:{...valid.information,status:'unknown' as const}},
    {...valid,information:{...valid.information,confirmedAt:'2099-01-01'}},
  ]) {
    expect(()=>generatePlan(m,day,1)).toThrow('기본 정보');
    expect(reviewPlan(m,plan).findings.some(f=>f.status==='unknown' && f.blocking)).toBe(true);
  }
  const m = {...valid,preferredDaysPerWeek:1,preferredMinutes:1};
  m.rehab = {status:'confirmed',protocol:'합성 지시',version:'1',source:'합성 확인표',stage:'합성 단계',functionalStatus:'동작 확인',
    restrictions:'목록에 한함',progression:'기능과 반응 재확인',confirmedBy:'합성 담당자',confirmedAt:'2026-12-11',maxSessionsPerWeek:2,
    allowed:[{exerciseId:'squat',role:'required',sets:2,reps:6,restSeconds:60,intensity:'합성 강도',instructions:'지시 범위만',
      load:'외부 부하 없음',adjustment:'중단 후 재확인'}]};
  const rehab = generatePlan(m,day,1);
  expect(rehab.sessions.map(s=>s.exercises.map(e=>e.cardId))).toEqual([['squat'],['squat']]);
  expect(reviewPlan(m,rehab).findings.filter(f=>f.blocking)).toEqual([]);
});

test('개인화 · 일반 회원도 미래 확인일이나 미확인 출처·내용으로 확정할 수 없다', () => {
  const m = example();
  const plan = generatePlan(m,day,1);
  for (const patch of [{activity:'미확인'},{experience:'확인 필요'}])
    expect(reviewPlan({...m,...patch},plan).findings.some(f=>f.memberField===('activity' in patch?'activity':'experience') && f.blocking)).toBe(true);
  for (const key of ['information','health','restrictions'] as const) {
    for (const patch of [{confirmedAt:'2099-01-01'},{source:'미확인'},{status:'confirmed' as const,value:'확인 필요'}]) {
      const pending = {...m,[key]:{...m[key],...patch}};
      const review = reviewPlan(pending,plan);
      expect(review.findings.some(f=>f.memberField===key && f.blocking)).toBe(true);
    }
  }
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toEqual([]);
});

test('주간 대안 · 주 양 끝이나 가능 요일로 이동할 수 없으면 같은 날을 다시 권하지 않는다',()=>{
  const m={...example(),daysPerWeek:2};
  const p=generatePlan(m,day,1);
  const request={scope:'week' as const,objective:'reschedule_week' as const,week:0,reason:'일정',goal:'유지'};
  for (const targetFirstDate of [day,'2026-12-15',undefined]) {
    expect(alternativeObstacle({...m,availableWeekdays:[1,4]},p,{...request,targetFirstDate})).toContain('직접 조정');
  }
  p.sessions[1].date='2026-12-20';
  expect(alternativeObstacle(m,p,request)).toContain('직접 조정');
});

test('개인화 · 확인한 유산소를 우선 배치해도 분량·휴식·준비·정리를 유지한다',()=>{
  for (const startAerobicMinutes of [null,8]) for (const maxResistanceSets of [null,1]) {
    const m=example({startAerobicMinutes,maxResistanceSets});
    const first=(member:Member)=>generatePlan(member,day,1).sessions[0];
    const fit=first(m);
    const body=first({...m,goal:'body_composition'});
    expect(fit.exercises.at(-2)?.kind).toBe('aerobic');
    expect(body.exercises[1].cardId).toBe('walk');
    expect(body.exercises[0].cardId).toBe('warm-up');
    expect(body.exercises.at(-1)?.cardId).toBe('cool-down');
    expect(totals([body])).toEqual(totals([fit]));
    expect(totals([body]).aerobicMinutes).toBe(startAerobicMinutes??20);
    const values=(s:typeof body)=>s.exercises.map(e=>[e.cardId,e.sets,e.reps,e.restSeconds,e.minutes]).sort();
    expect(values(body)).toEqual(values(fit));
  }
  const base={...example(),goal:'body_composition' as const};
  for (const m of [{...base,trainingProfile:undefined},{...base,information:{...base.information,status:'unknown' as const}}])
    expect(generatePlan(m,day,1).sessions[0].exercises[1].kind).toBe('resistance');
});
