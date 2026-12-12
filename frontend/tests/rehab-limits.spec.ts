import { stock } from '../src/studio/inventory';
import { expect, test } from '@playwright/test';
import {
  blankMember, finalizePlan, generatePlan, proposeAlternatives, reviewPlan, reviewIsCurrent,
  type AllowedExercise, type Member, type TrainingProfile,
} from '../src/studio/model';

const start = '2026-12-14';
const base = {role:'required' as const, restSeconds:0, intensity:'합성 확인 강도', instructions:'지시 범위만',
  load:'합성 부하', adjustment:'불편 시 중단'};
const walk = {...base,exerciseId:'walk',minutes:8,minMinutes:1};
const squat = {...base,exerciseId:'squat',sets:2,minSets:1,reps:6};
function member(allowed:AllowedExercise[], limits:Partial<TrainingProfile>={}):Member {
  const fact = {status:'confirmed' as const,source:'합성 기록',confirmedAt:'2026-12-11',value:'대면 확인'};
  return {...blankMember(), age:32, daysPerWeek:2, minutes:35, equipment:['의자','자전거'], goal:'strength',
    experience:'합성 동작 확인', activity:'합성 걷기', information:fact,
    health:{...fact,status:'not_applicable'}, restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{familiarResistanceIds:['dead-bug'],familiarOnly:true,aerobicCardId:'cycle',startAerobicMinutes:30,
      maxAerobicMinutes:null,maxResistanceSets:null,...limits},
    preferredMinutes:1, preferredDaysPerWeek:1,
    rehab:{status:'confirmed',protocol:'합성 지시',version:'1',source:'합성 확인표',stage:'합성 단계',functionalStatus:'동작 확인',
      restrictions:'목록에 한함',progression:'기능과 반응 재확인',confirmedBy:'합성 담당자',confirmedAt:'2026-12-11',
      maxSessionsPerWeek:2,sessionsPerWeek:2,allowed}};
}

test('재활 상한 · 필수량을 임의 단축하지 않고 일반 선호와 별개로 회원 상한을 적용한다',()=>{
  const m = member([walk,squat],{maxAerobicMinutes:8,maxResistanceSets:2});
  const p = generatePlan(m,start,1);
  expect(p.sessions).toHaveLength(2);
  expect(p.sessions[0].exercises.map(e=>[e.cardId,e.minutes,e.sets])).toEqual([['walk',8,null],['squat',null,2]]);
  const before = reviewPlan(m,p);
  expect(before.findings.filter(f=>f.blocking)).toEqual([]);
  const saved = finalizePlan(m,p,before,'합성 확인');
  for (const goal of ['strength','rehab','fitness','body_composition','hypertrophy'] as const) {
    const changed = {...member([walk,squat],{maxAerobicMinutes:5,maxResistanceSets:1}),goal};
    expect(()=>generatePlan(changed,start,1)).toThrow(/필수 지시 걷기 8분.*맨몸 스쿼트 2세트.*유산소 합계 5분.*운동당 1세트/);
    const review = reviewPlan(changed,p);
    expect(reviewIsCurrent(before,changed,p)).toBe(false);
    const issues = review.findings.filter(f=>f.blocking && f.sessionId===p.sessions[0].id);
    expect(issues.map(f=>f.title)).toEqual(expect.arrayContaining(['확인한 운동당 세트 상한 초과','확인한 회당 유산소 시간 상한 초과']));
    expect(()=>finalizePlan(changed,p,review,'합성 확인')).toThrow();
    expect(proposeAlternatives(changed,p,{scope:'week',week:0,reason:'이동',goal:'유지'})).toEqual([]);
  }
  expect(saved.plan.sessions[0].exercises[0].minutes).toBe(8);
});

test('재활 상한 · 여러 유산소 지시를 합하고 입력된 상한이 미확인이면 확인 요청한다',()=>{
  const m=member([walk,{...walk,exerciseId:'cycle',minutes:3}],{maxAerobicMinutes:11});
  const p=generatePlan(m,start,1);
  m.trainingProfile!.maxAerobicMinutes=10;
  expect(()=>generatePlan(m,start,1)).toThrow('유산소 합계 10분');
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.detail.includes('유산소 11분'))).toBe(true);
  m.information.status='unknown';
  expect(()=>generatePlan(m,start,1)).toThrow('기본 정보');
  expect(proposeAlternatives(m,p,{scope:'week',week:0,reason:'이동',goal:'유지'})).toEqual([]);
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.title.includes('운동량 상한 확인'))).toBe(true);
  expect(reviewPlan(m,p).findings.some(f=>f.title.includes('유산소 시간 상한 초과'))).toBe(false);
});

test('재활 상한 · 택일별 실행량·휴식을 유지하면서 가능한 구성만 제시한다',()=>{
  const a={...squat,role:'choice' as const,group:'하체'};
  const b={...walk,role:'choice' as const,group:'활동'};
  const m=member([a,{...a,exerciseId:'chair-squat',sets:1},b,{...b,exerciseId:'cycle',minutes:5,restSeconds:60}],
    {maxResistanceSets:1,maxAerobicMinutes:5});
  const p=generatePlan(m,start,1);
  for (const s of p.sessions) {
    expect(s.exercises.map(e=>e.cardId)).toEqual(['chair-squat','cycle']);
    expect(s.exercises[1].restSeconds).toBe(60);
    for (const ex of s.exercises) expect(proposeAlternatives(m,p,{scope:'exercise',sessionId:s.id,exerciseId:ex.id,reason:'변경',goal:'유지'})).toEqual([]);
  }
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  m.minutes=6;
  expect(()=>generatePlan(m,start,1)).toThrow('회당 6분');
  expect(()=>generatePlan(m,start,1)).not.toThrow('필수 지시');
});

test('재활 상한 · 같은 저항운동의 왼쪽과 오른쪽 지시를 합산한다',()=>{
  const rows = (['left','right'] as const).map(mode=>({...base,restSeconds:null,exerciseId:'r1-in',orderId:mode,variantConfirmed:true,
    tools:{bandGrade:'합성 A',bandAnchor:'합성 고리'},
    sideDose:{mode,[mode]:{sets:2,reps:5,hold:1},motion:2,transition:10,assistance:0,rest:10,position:'합성 자세'}}));
  const m=member(rows,{maxResistanceSets:4});
  m.inventory={weekly:[],places:[{name:'센터',id:'a',complete:true,items:[{...stock('밴드',rows[0].tools),count:1}]}]};
  const p=generatePlan(m,start,1);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  m.trainingProfile!.maxResistanceSets=3;
  expect(()=>generatePlan(m,start,1)).toThrow('운동당 3세트');
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.detail.includes('4세트'))).toBe(true);
});

test('재활 상한 · 요청한 단축은 담당자 하한과 회원 상한을 함께 적용한다',()=>{
  const m=member([walk],{maxAerobicMinutes:8});
  const p=generatePlan(m,start,1);
  m.trainingProfile!.maxAerobicMinutes=5;
  const request={scope:'session' as const,sessionId:p.sessions[0].id,reason:'시간 단축',goal:'허용 범위'};
  for(const targetMinutes of [7,6,5,4]) {
    const [candidate]=proposeAlternatives(m,p,{...request,targetMinutes});
    expect(candidate.plan.sessions[0].exercises[0].minutes).toBe(Math.min(targetMinutes,5));
  }
  expect(proposeAlternatives(m,p,{...request,targetMinutes:6,keepVolume:'aerobic'})).toEqual([]);
  m.rehab!.allowed[0]={...walk,minMinutes:6};
  expect(proposeAlternatives(m,p,{...request,targetMinutes:6})).toEqual([]);
});

test('재활 지시 변경 · 주당 지시를 다 채운 경우 회원 가능 횟수까지 추가하도록 유도하지 않는다',()=>{
  const m=member([walk],{});
  m.daysPerWeek=4;
  const plan=generatePlan(m,start,2);
  expect(reviewPlan(m,plan).findings.some(f=>f.detail.includes('가능한 횟수보다 적게'))).toBe(false);
  plan.sessions.shift();
  expect(reviewPlan(m,plan).findings.some(f=>f.blocking && f.title.includes('지시 횟수 불일치'))).toBe(true);
});
