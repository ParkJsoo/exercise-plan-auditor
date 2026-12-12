import { expect, test } from '@playwright/test';
import { stock } from '../src/studio/inventory';
import { readPlanText } from '../src/studio/importer';
import {
  applyAlternative, blankMember, generatePlan, proposeAlternatives, reviewIsCurrent, reviewPlan,
  type Member, type Plan,
} from '../src/studio/model';
import { weekPatterns } from '../src/studio/weekdays';

const monday = '2026-12-14';
function example(days?:number[]|null):Member {
  const fact = {status:'confirmed' as const,source:'합성 기록',confirmedAt:'2026-12-11',value:'대면 확인'};
  return {...blankMember(), age:32, daysPerWeek:3, minutes:45, equipment:['의자'], availableWeekdays:days,
    experience:'합성 동작 확인', activity:'합성 걷기', information:fact,
    health:{...fact,status:'not_applicable'}, restrictions:{...fact,status:'not_applicable',value:''}};
}
const dates = (plan:Plan) => plan.sessions.map(s=>s.date);
const move = (member:Member,plan:Plan,targetFirstDate?:string) =>
  proposeAlternatives(member,plan,{scope:'week',week:0,targetFirstDate,reason:'일정 조정',goal:'회차 유지'});

test('가능 요일 · 다음 주 첫 회차까지의 간격, 편차, 앞선 조합 순으로 선택한다',()=>{
  // Independent bitmask enumeration of all nonempty weekday subsets, starting on Monday.
  const all = Array.from({length:127},(_,i)=>[0,1,2,3,4,5,6].filter(day=>(i+1)&(1<<day)));
  const rank = (row:number[]) => {
    const gaps = row.map((day,i)=> i===0 ? day+7-row.at(-1)! : day-row[i-1]);
    const deviation = gaps.reduce((n,gap)=>n+(gap*row.length-7)**2,0);
    return {min:Math.min(...gaps),deviation};
  };
  for (const available of all) for (let count=1;count<=available.length;count++) {
    const candidates = all.filter(row=>row.length===count && row.every(day=>available.includes(day)));
    candidates.sort((a,b)=>rank(b).min-rank(a).min || rank(a).deviation-rank(b).deviation || a.join('').localeCompare(b.join('')));
    expect(weekPatterns(monday,available.map(day=>day+1).reverse(),count)).toEqual(candidates);
  }
});

test('가능 요일 · 시작일 기준 연도 경계와 미지정한 기존 일정을 구별한다',()=>{
  const user = {...example([1,7,3,5]),preferredDaysPerWeek:2};
  const plan = generatePlan(user,'2026-12-30',2);
  expect(dates(plan)).toEqual(['2026-12-30','2027-01-03','2027-01-06','2027-01-10']);
  for (const days of [null,undefined])
    expect(dates(generatePlan(example(days),monday,1))).toEqual([monday,'2026-12-16','2026-12-18']);
  const two = example([2,6]);
  expect(dates(generatePlan(two,monday,1))).toEqual(['2026-12-15','2026-12-19']);
  expect(reviewPlan(two,generatePlan(two,monday,1)).findings.filter(f=>f.title.includes('활동 횟수 확인'))).toEqual([]);
  expect(()=>generatePlan({...two,preferredDaysPerWeek:3},monday,1)).toThrow('희망 횟수');
});

test('가능 요일 · 빈 선택과 잘못된 값은 생성·확정·일정 이동을 보류한다',()=>{
  const member=example(), plan=generatePlan(member,monday,1), review=reviewPlan(member,plan);
  for (const days of [[],[1,1],[0],[8],[1.5]]) {
    const changed={...member,availableWeekdays:days};
    expect(()=>generatePlan(changed,monday,1)).toThrow('요일');
    expect(reviewIsCurrent(review,changed,plan)).toBe(false);
    expect(reviewPlan(changed,plan).findings.some(f=>f.blocking && f.memberField==='availableWeekdays')).toBe(true);
    expect(move(changed,plan)).toEqual([]);
  }
});

test('가능 요일 · 원문 날짜는 그대로 두고 지정한 날 또는 가능한 이동안 전체를 대조한다',()=>{
  const member=example([3,5,7]);
  const text=monday+'\n걷기 8분; 휴식 0초';
  const {plan}=readPlanText(text,member,monday,1);
  plan.sourceConfirmed=true;
  const id=plan.sessions[0].id;
  expect(reviewPlan(member,plan).findings).toContainEqual(expect.objectContaining({
    sessionId:id,planField:'schedule',status:'conflict',blocking:true,title:'운동 가능 요일 밖',
  }));
  expect(move(member,plan).map(c=>dates(c.plan)[0])).toEqual(['2026-12-16','2026-12-18','2026-12-20']);
  expect(move(member,plan,'2026-12-15')).toEqual([]);
  const choices=move(member,plan,'2026-12-18');
  expect(choices).toHaveLength(1);
  const next=applyAlternative(member,plan,choices[0]);
  expect(dates(next)).toEqual(['2026-12-18']);
  expect(next.sessions[0].exercises).toEqual(plan.sessions[0].exercises);
  expect(next.sourceText).toBe(text);
  expect(next.sourceConfirmed).toBe(false);
  expect(dates(plan)).toEqual([monday]);
  expect(reviewPlan(member,next).findings.some(f=>f.title==='운동 가능 요일 밖')).toBe(false);
});

test('가능 요일 · 장소는 회차 순서대로 두고 대여 기한 안에 맞는 조합을 찾는다',()=>{
  const member={...example([1,2,4,5]),preferredDaysPerWeek:2};
  const chair={...stock('의자'),access:'received' as const,start:'2026-12-15',end:'2026-12-15'};
  member.inventory={weekly:['home','gym'],places:[
    {id:'gym',name:'센터',complete:true,items:[stock('의자')]},
    {id:'home',name:'집',complete:true,items:[chair]},
  ]};
  member.trainingProfile={familiarOnly:true,familiarResistanceIds:['chair-squat'],aerobicCardId:null,maxAerobicMinutes:null,maxResistanceSets:null};
  const plan=generatePlan(member,monday,1);
  expect(dates(plan)).toEqual(['2026-12-15','2026-12-18']);
  expect(plan.sessions.map(s=>s.placeId)).toEqual(['home','gym']);
  expect(move(member,plan,'2026-12-14')).toEqual([]);
  expect(()=>generatePlan(member,monday,2)).toThrow('의자');
  member.availableWeekdays=[1,3];member.preferredDaysPerWeek=1;
  chair.start='2026-12-16';chair.end='2026-12-21';
  const split=generatePlan(member,monday,2);
  expect(dates(split)).toEqual(['2026-12-16','2026-12-21']);
  expect(split.sessions.map(s=>s.title)).toEqual(['1주 · 1회','2주 · 1회']);
});

test('가능 요일 · 재활 지시 횟수와 대상 회차 허용량 위반을 보존 요청으로 넘기지 않는다',()=>{
  const member=example([1,3,5]);
  member.rehab={status:'confirmed',protocol:'합성 지시',version:'1',source:'합성 확인표',stage:'합성 단계',functionalStatus:'동작 확인',
    restrictions:'목록에 한함',progression:'기능과 반응 재확인',confirmedBy:'합성 담당자',confirmedAt:'2026-12-11',
    maxSessionsPerWeek:3,sessionsPerWeek:1,allowed:[{exerciseId:'squat',role:'required',sets:2,reps:6,restSeconds:60,
      intensity:'합성 강도',instructions:'지시 범위만',load:'외부 부하 없음',adjustment:'중단 후 재확인'}]};
  const plan=generatePlan(member,monday,2);
  expect(move(member,plan)).toHaveLength(2);
  plan.sessions[1].exercises[0].sets=3;
  expect(move(member,plan)[0].tradeoff).toContain('대상 밖 기존 충돌');
  plan.sessions[0].exercises[0].sets=3;
  expect(move(member,plan)).toEqual([]);
  member.rehab.sessionsPerWeek=2;
  const duplicated=generatePlan(member,monday,2);
  duplicated.sessions[1].date=duplicated.sessions[0].date;
  expect(reviewPlan(member,duplicated).findings).toContainEqual(expect.objectContaining({
    status:'unsupported',sessionId:duplicated.sessions[1].id,planField:'schedule',
  }));
  expect(move(member,duplicated)).toEqual([]);
  member.rehab.sessionsPerWeek=3;
  member.availableWeekdays=[1,3];
  expect(()=>generatePlan(member,monday,1)).toThrow('재활 지시');
  member.rehab.sessionsPerWeek=null;
  expect(dates(generatePlan(member,monday,1))).toEqual([monday,'2026-12-16']);
});
