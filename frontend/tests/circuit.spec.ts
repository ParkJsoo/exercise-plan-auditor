import { test, expect } from '@playwright/test';
import { circuitIssues, circuitSummary, isCircuit, newCircuit, observationKey, teamFor } from '../src/studio/circuit';
import { stock, requirement, type Stock } from '../src/studio/inventory';
import { blankMember, makeExercise, sessionMinutes } from '../src/studio/model';

function room() {
  const chair={...stock('의자'),count:3};
  const rail:Stock={...stock('난간'),count:3};
  const member={...blankMember(),minutes:5,inventory:{weekly:[],places:[
    {id:'gym',name:'실내 운동실',complete:true,items:[chair,rail]},
    {id:'other',name:'다른 장소',complete:true,items:[{...stock('의자'),count:20}]},
  ]}};
  const squat=makeExercise('chair-squat');
  squat.allocation={primary:requirement(chair,1),support:requirement(rail,1)};
  const step=makeExercise('squat');
  const base={id:'one',title:'순환',date:'2026-12-30',placeId:'gym',exercises:[squat,step]};
  const c=newCircuit(base);
  c.transfer=12;
  c.coverage=2;
  c.zones=[{name:'가',capacity:3},{name:'나',capacity:3}];
  c.teams=[teamFor(base),teamFor(base)];
  c.teams.forEach((t,i)=>{
    t.people=3;
    t.bookings.forEach((b,j)=>{ b.zone=j; b.start=i===j?0:120; });
  });
  const session={...base,circuit:c};
  const observe=()=>{ c.observation='yes'; c.checkedFor=observationKey(member,session,c); };
  observe();
  const issues=()=>circuitIssues(member,session).join('\n');
  return {c,member,session,squat,chair,rail,base,issues,observe};
}

test('그룹 순환 · 여섯 명이 두 구역을 교대하고 개인 운동량은 그대로 유지된다',()=>{
  const {c,member,base,session,issues,observe}=room();
  expect(issues()).toBe('');
  member.minutes=3.8;observe();
  expect(issues()).toBe('');
  expect(sessionMinutes(session)).toBe(sessionMinutes(base));
  expect(circuitSummary(session)).toHaveLength(5);
  expect(circuitSummary(session)[0]).toContain('6명 · 운영 3분 48초 · 동시 최대 2개 구역');
  expect(circuitSummary(session)[0]).toContain('의자 3개');
  expect(c.teams[0].bookings[0].duration).toBe(108);
  expect(circuitIssues(member,base)).toEqual([]);
  expect(circuitSummary(base)).toEqual([]);
});

test('그룹 순환 · 구역과 조가 다르더라도 겹치는 1초 동안 주 장비와 지지물을 합산한다',()=>{
  const {c,session,issues,observe}=room();
  session.exercises.pop();
  c.teams.forEach((t,i)=>{t.bookings.pop();t.bookings[0].zone=i;});
  c.teams[1].bookings[0].start=107;
  observe();
  expect(issues()).toContain('의자 6개가 동시에 필요합니다. 보유 3개');
  expect(issues()).toContain('난간 6개가 동시에 필요합니다. 보유 3개');
  c.teams[1].bookings[0].start=108;
  observe();
  expect(issues()).toBe('');
});

test('그룹 순환 · 셋 이상의 동시 배정 피크를 구분하고 개인별 수량을 반영한다',()=>{
  const {c,session,squat,chair,rail,issues,observe}=room();
  session.exercises.pop();
  chair.count=10;rail.count=6;
  squat.allocation!.primary!.quantity=2;
  c.teams.push(teamFor(session));
  c.zones.push({name:'다',capacity:3});
  c.coverage=3;
  c.teams.forEach((t,i)=>{t.bookings.length=1; t.people=2; t.bookings[0].zone=i;t.bookings[0].start=i*50;});
  observe();
  expect(issues()).toContain('100초');
  expect(issues()).toContain('의자 12개');
  expect(issues()).not.toContain('난간');
  c.teams[2].bookings[0].start=108;
  observe();
  expect(issues()).toBe('');
});

test('그룹 순환 · 이동, 동일 구역과 조의 중복, 참여 인원, 관찰 범위, 운영 종료를 따로 검사한다',()=>{
  const {c,issues,observe}=room();
  c.teams[0].bookings[1].start=119;
  expect(issues()).toContain('최소 12초');
  c.teams[0].bookings[1].start=107;
  expect(issues()).toContain('앞 운동과 시간');
  expect(issues()).toContain('나 구역');
  c.teams[0].bookings[1].start=193;
  expect(issues()).toContain('회당 상한 5분');
  c.teams[0].bookings[1].start=120;
  c.zones[0].capacity=1;
  expect(issues()).toContain('정원 1명');
  c.coverage=1;
  expect(issues()).toContain('동시 운영 2개 구역');
  observe();
  c.observation='no';
  expect(issues()).toContain('현장 관찰 불가');
});

test('그룹 순환 · 날짜, 보유량, 실행량 또는 운동 목록 변경 시 이전 확인으로 진행하지 않는다',()=>{
  const {c,session,squat,chair,issues,observe}=room();
  session.date='2026-12-31';
  expect(issues()).toContain('직접 관찰');
  observe();chair.count=6;
  expect(issues()).toContain('직접 관찰');
  observe();squat.sets=3;
  expect(issues()).toContain('직접 관찰');
  expect(issues()).toContain('192초 이상');
  session.exercises.pop();
  expect(issues()).toContain('운동 목록');
  c.teams=c.teams.map(t=>teamFor(session,t));
  expect(issues()).not.toContain('운동 목록');
  expect(c.teams[0].bookings[0].duration).toBe(108);
});

test('그룹 순환 · 전용 활동에 여러 명을 넣거나 수량이 없는 장비를 배정할 수 없다',()=>{
  const {session,squat,rail,issues}=room();
  session.exercises[1]=Object.assign(makeExercise('jump-stick'),{id:session.exercises[1].id});
  expect(issues()).toContain('한 번에 한 명');
  rail.count=null;
  squat.allocation!.primary!.quantity=null;
  expect(issues()).toContain('의자의 개인 사용 수량');
  expect(issues()).toContain('난간의 개인 사용 수량');
});

test('그룹 순환 · 미완성 초안은 저장하고 형식 오류와 알 수 없는 필드는 거부한다',()=>{
  const {base,c,issues}=room();
  expect(isCircuit(newCircuit(base))).toBe(true);
  expect(isCircuit(JSON.parse(JSON.stringify(c)))).toBe(true);
  expect(isCircuit({...c,extra:'x'})).toBe(false);
  expect(isCircuit({...c,teams:[{people:1,bookings:[{}]}]})).toBe(false);
  expect(isCircuit({...c,zones:[{name:'가',capacity:NaN}]})).toBe(false);
  c.zones[0].name=' 나 ';
  c.teams[0].people=0.5;
  c.teams[1].bookings[0].start=-5;
  expect(issues()).toContain('고유한 이름');
  expect(issues()).toContain('양의 정수');
  expect(issues()).toContain('시작은 0초 이상');
});

test('그룹 순환 · 대여 기한이 지난 장비와 재활 계획을 일반 운영표로 승인하지 않는다',()=>{
  const {member,session,c,issues,observe}=room();
  member.inventory.places[0].items[1].access='received';
  member.inventory.places[0].items[1].start='2026-12-01';
  member.inventory.places[0].items[1].end='2026-12-29';
  observe();
  expect(issues()).toContain('장비 배정');
  member.goal='rehab';
  expect(issues()).toContain('재활');
  session.date='2026-12-29';
  expect(issues()).not.toContain('장비 배정');
  c.transfer=0;
  expect(issues()).toContain('구역이 바뀌면');
});

test('그룹 순환 · 조별 본운동 교대는 허용하고 준비·정리 역전은 차단한다',()=>{
  const {session,issues,observe}=room();
  expect(issues()).toBe('');
  session.exercises[0].purpose='준비';observe();
  expect(issues()).toContain('2조');
  expect(issues()).toContain('준비 → 본운동 → 정리');
  session.exercises[0].purpose='정리';observe();
  expect(issues()).toContain('1조');
  expect(issues()).toContain('준비 → 본운동 → 정리');
});

test('그룹 순환 · 여러 조에 같은 운동을 배정해도 관찰 기록에 운동 식별자를 반복하지 않는다',()=>{
  const {member,session}=room();
  session.exercises=Array.from({length:160},()=>makeExercise('squat'));
  const c=newCircuit(session);
  c.teams=Array.from({length:30},()=>teamFor(session));
  c.checkedFor=observationKey(member,session,c);
  expect(c.checkedFor.split(session.exercises[0].id)).toHaveLength(2);
  expect(isCircuit(c)).toBe(true);
});
