import { expect, test } from '@playwright/test';
import {
  MACHINE_EQUIPMENT, applyAlternative, blankMember, generatePlan, makeExercise, proposeAlternatives,
  restorePlan, sessionMinutes, totals, type AlternativeRequest, type Member,
} from '../src/studio/model';

function example() {
  const member: Member = { ...blankMember(), age: 32, goal: 'fitness', daysPerWeek: 3, minutes: 45, equipment: MACHINE_EQUIPMENT };
  const plan = generatePlan(member,'2026-12-14',2);
  const session = plan.sessions[0];
  const options = (patch: Partial<AlternativeRequest> = {}) => proposeAlternatives(member,plan,{
    scope: 'session', sessionId: session.id, reason: '마감 시간', goal: '동작 유지', targetMinutes: 30, ...patch,
  });
  return { member, plan, session, options };
}

test('단축 비교 · 30분 안에서 세트 또는 유산소를 지키는 두 구성의 실제 회차와 주 합계', () => {
  const { member, plan, session, options } = example();
  const snapshot = structuredClone(plan);
  expect(sessionMinutes(session)).toBe(32.9);
  const candidates = options();
  expect(candidates.map(c => c.title)).toEqual(['저항운동 세트 유지','유산소 시간 유지']);
  const [sets, cardio] = candidates;
  expect(totals([sets.plan.sessions[0]])).toMatchObject({minutes:30,sets:6,aerobicMinutes:17.1});
  expect(totals([cardio.plan.sessions[0]])).toMatchObject({minutes:28.7,sets:3,aerobicMinutes:20});
  expect(totals(sets.plan.sessions.slice(0,3))).toMatchObject({sets:18,aerobicMinutes:57.1});
  expect(totals(cardio.plan.sessions.slice(0,3))).toMatchObject({sets:15,aerobicMinutes:60});
  for (const candidate of candidates) {
    const next = applyAlternative(member,plan,candidate);
    expect(next.sessions).toEqual(candidate.plan.sessions);
    expect(next.sessions.slice(1)).toEqual(plan.sessions.slice(1));
    expect(restorePlan(next,plan).sessions).toEqual(plan.sessions);
    next.sessions[0].exercises.forEach((exercise,i) => {
      const {minutes,sets,...same} = session.exercises[i];
      expect(exercise).toMatchObject(same);
    });
  }
  expect(plan).toEqual(snapshot);
});

test('단축 비교 · 선택을 어기지 않고 최소 유산소와 회원 시간 상한을 동시에 지킨다', () => {
  const { member, options } = example();
  expect(options({keepVolume:'sets'}).map(c=>c.title)).toEqual(['저항운동 세트 유지']);
  expect(options({keepVolume:'aerobic'}).map(c=>c.title)).toEqual(['유산소 시간 유지']);
  expect(options({keepVolume:'sets',minAerobicMinutes:18})).toEqual([]);
  expect(options({minAerobicMinutes:18}).map(c=>c.title)).toEqual(['유산소 시간 유지']);
  expect(options({keepVolume:'sets',objective:'extend_aerobic',maxAddedAerobicMinutes:10,targetMinutes:45})).toEqual([]);
  member.minutes = 25;
  expect(options({keepVolume:'aerobic'})).toEqual([]);
  expect(options()).toHaveLength(1);
  expect(sessionMinutes(options()[0].plan.sessions[0])).toBe(25);
});

test('단축 비교 · 한 종류만 줄여 해결되지 않을 때만 양쪽을 조절하고 남은 시간은 보존한다', () => {
  const { options } = example();
  const patch = {targetMinutes:27,minAerobicMinutes:17};
  expect(options({...patch,keepVolume:'sets'})).toEqual([]);
  expect(options({...patch,keepVolume:'aerobic'})).toEqual([]);
  const choices = options(patch);
  expect(choices).toHaveLength(1);
  expect(choices[0].title).toBe('세트와 유산소 함께 조절');
  expect(totals([choices[0].plan.sessions[0]])).toMatchObject({minutes:27,sets:3,aerobicMinutes:18.3});
  expect(options({...patch,minAerobicMinutes:19})).toEqual([]);
});

test('단축 비교 · 앞 운동의 여러 세트를 줄이기 전에 한 세트 조정으로 충분한 동작을 찾는다', () => {
  const { session, options } = example();
  session.exercises = [
    {...makeExercise('squat'),sets:5,reps:4,restSeconds:0},
    {...makeExercise('bridge'),sets:2,reps:10,restSeconds:90},
  ];
  const [option] = options({targetMinutes:3.4});
  expect(option.plan.sessions[0].exercises.map(ex=>ex.sets)).toEqual([5,1]);
  expect(option.preserved).toContain('세트 사이 휴식 간격');
});

test('단축 비교 · 미대조 원문은 보류하고 변경 후 인용을 유지한 채 대조를 다시 요청한다', () => {
  const { plan, session, options } = example();
  plan.origin = 'imported';
  plan.sourceConfirmed = false;
  session.exercises[1].sourceQuote = plan.sourceText = '합성 원문';
  expect(options()).toEqual([]);
  plan.sourceConfirmed = true;
  expect(options()).toHaveLength(2);
  for (const candidate of options()) {
    expect(candidate.plan.sourceConfirmed).toBe(false);
    expect(candidate.plan.sessions[0].exercises[1].sourceQuote).toBe(plan.sourceText);
  }
});

test('단축 비교 · 새로 확인한 유산소 상한과 운동별 세트 상한에 맞춰 유지 가능성을 다시 판단한다', () => {
  const { member, options } = example();
  member.information = {status:'confirmed',source:'합성 면담',value:'합성 여건 확인',confirmedAt:'2026-12-12'};
  member.trainingProfile = {familiarResistanceIds:[],aerobicCardId:'walk',maxAerobicMinutes:15,maxResistanceSets:2};
  expect(options({keepVolume:'aerobic'})).toEqual([]);
  const [first] = options();
  expect(totals([first.plan.sessions[0]])).toMatchObject({sets:6,aerobicMinutes:15});
  member.trainingProfile.maxResistanceSets = 1;
  expect(options({keepVolume:'sets'})).toEqual([]);
  const [second] = options();
  expect(totals([second.plan.sessions[0]])).toMatchObject({sets:3,aerobicMinutes:15});
  expect(options({minAerobicMinutes:16})).toEqual([]);
});

test('단축 비교 · 직접 쓴 운동량이 남는 동작을 자동 감량하지 않는다',()=>{
  const {session,options}=example();
  session.exercises.find(e=>e.kind==='aerobic')!.instructions='평지에서 20분 걷기';
  expect(options().map(o=>o.title)).toEqual(['유산소 시간 유지']);
  session.exercises[1].instructions='반드시 2세트 수행';
  expect(options()).toEqual([]);
  expect(options({targetMinutes:32})[0].plan.sessions[0].exercises[1].sets).toBe(2);
});
