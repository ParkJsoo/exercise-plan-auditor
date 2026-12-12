import {test,expect} from '@playwright/test';
import {allowedExercise,applyAlternative,blankMember,finalizePlan,generatePlan,proposeAlternatives,reviewPlan,sessionTimeText,
  type AllowedExercise,type Member,type Plan} from '../src/studio/model';
import {readPlanText} from '../src/studio/importer';
import {directedCards} from '../src/studio/rehabOrders';
import {assignStock} from '../src/studio/sessionEquipment';
import {stock} from '../src/studio/inventory';
import {projectPlan} from '../src/studio/handoutDocument';

const date='2026-12-30';
const tools={bandGrade:'합성 A',bandAnchor:'표시된 고리',puttyGrade:'합성 B'};
function order(exerciseId:string,side:'left'|'right'='left',choice=false):AllowedExercise {
  return {exerciseId,orderId:exerciseId+side,role:choice?'choice':'required',group:choice?'전방 도달':undefined,variantConfirmed:true,
    sideDose:{mode:side,[side]:{sets:2,reps:side==='left'?5:3,hold:1},motion:2,transition:10,assistance:0,rest:10,position:'합성 담당자와 확인한 자세'},
    tools,intensity:'노력 0~10 중 2',load:'확인한 부하만',instructions:'표시한 선까지',adjustment:'변화 시 중단'};
}
function scenario(rows:AllowedExercise[]):Member {
  const fact={status:'confirmed' as const,source:'합성',value:'대조 완료',confirmedAt:'2026-12-10'};
  const items=['밴드','수건','탁자','의자','치료용 퍼티','운동봉'].map(name=>({...stock(name,tools),count:1}));
  return {...blankMember(),age:30,goal:'strength',experience:'확인',activity:'합성',health:{...fact},information:{...fact},restrictions:{...fact},daysPerWeek:3,minutes:20,
    inventory:{weekly:[],places:[{name:'센터',id:'a',complete:true,items}]},
    rehab:{...fact,protocol:'합성 지시',version:'A',stage:'확인한 구간',functionalStatus:'현장 확인',restrictions:'허용 지시만',progression:'담당자 재확인',
      confirmedBy:'담당자',maxSessionsPerWeek:3,sessionsPerWeek:2,allowed:rows}};
}
const problems=(m:Member,p:Plan)=>reviewPlan(m,p).findings.filter(f=>f.blocking);
const options=(m:Member,p:Plan,index=0)=>proposeAlternatives(m,p,{scope:'exercise',sessionId:p.sessions[0].id,exerciseId:p.sessions[0].exercises[index].id,reason:'여건',goal:'지시 유지'});

test('R1 지시 · 여섯 동작과 같은 운동의 반대쪽을 보존하고 독립 필수 지시와 주별 누락을 잡는다',()=>{
  const m=scenario([...directedCards.map(c=>order(c.id)),order('r1-in','right')]);
  const p=generatePlan(m,date,2);
  expect(p.sessions).toHaveLength(4);
  expect(p.sessions[0].exercises.map(e=>e.orderId)).toEqual(m.rehab!.allowed.map(row=>row.orderId));
  expect(problems(m,p)).toEqual([]);
  expect(sessionTimeText(p.sessions[0])).toBe('5분 38초');
  expect(options(m,p)).toEqual([]);
  const final=finalizePlan(m,p,reviewPlan(m,p),'합성');
  const text=JSON.stringify(projectPlan(final,null,1));
  for(const word of ['오른팔로 왼팔 보조','추가 하중 없음','오른쪽 2세트 × 3회','함께 사용 탁자','퍼티 저항 합성 B']) expect(text).toContain(word);
  for(const modify of [(q:Plan)=>q.sessions[0].exercises.shift(),(q:Plan)=>q.sessions.splice(2),
    (q:Plan)=>q.sessions[0].exercises[0].sideDose!.left!.hold=2,(q:Plan)=>q.sessions[0].exercises[1].sideDose!.mode='right',
    (q:Plan)=>q.sessions[0].exercises[2].allocation!.support=undefined,(q:Plan)=>q.progression='임의 증량',
    (q:Plan)=>q.sessions[0].exercises.push({...q.sessions[0].exercises[0],id:'copy'})]){
    const q=structuredClone(p);modify(q);
    expect(()=>finalizePlan(m,q,reviewPlan(m,q),"합성"),String(modify)).toThrow();
  }
  m.rehab!.confirmedAt='2099-12-31';
  expect(()=>generatePlan(m,date,1)).toThrow('확인일');
  expect(problems(m,p).length).toBeGreaterThan(0);
  expect(JSON.stringify(projectPlan(final,null,1))).toEqual(text);
});

test('R1 지시 · 택일 묶음만 교체하고 선택은 자동 추가하지 않는다. 옛 지시는 재확인이 필요하다',()=>{
  const optional={...order('r1-toes'),role:'optional' as const};
  const m=scenario([order('r1-stick','left',true),order('r1-slide','left',true),optional]);
  const p=generatePlan(m,date,1), s=p.sessions[0];
  expect(s.exercises).toHaveLength(1);
  s.exercises.push(assignStock(m,s,allowedExercise(optional),true));
  expect(problems(m,p)).toEqual([]);
  expect(options(m,p,1)).toHaveLength(0);
  const [alt]=options(m,p);
  expect(alt.changed).toContain('함께 사용 탁자');
  const next=applyAlternative(m,p,alt);
  expect(problems(m,next)).toEqual([]);
  s.exercises.push({...next.sessions[0].exercises[0],id:'both'});
  expect(problems(m,p).some(f=>f.title.includes('회차별'))).toBe(true);
  m.rehab!.allowed[1]=order('r1-slide','right',true);
  expect(()=>generatePlan(m,date,1)).toThrow('택일');
  expect(()=>applyAlternative(m,p,alt)).toThrow();
  delete m.rehab!.allowed[0].role;
  expect(()=>generatePlan(m,date,1)).toThrow('지시');
});

test('R1 지시 · 같은 장소의 규격·기한·추가 하중 확인과 1초 초과, 누락 시간을 대조한다',()=>{
  const m=scenario([order('r1-in'),order('r1-slide'),order('r1-toes')]);
  m.minutes=2.5;
  const p=generatePlan(m,date,1);
  expect(problems(m,p)).toEqual([]);
  const items=m.inventory!.places[0].items;
  const table=items.find(i=>i.equipment==='탁자')!;
  Object.assign(table,{access:'received',start:date,end:date});
  expect(problems(m,p).map(f=>f.sessionId)).toEqual([p.sessions[1].id]);
  expect(()=>generatePlan(m,date,1)).toThrow();
  table.end='2027-01-05';
  m.rehab!.allowed[0].sideDose!.assistance=1;
  expect(()=>generatePlan(m,date,1)).toThrow('시간');
  m.rehab!.allowed[0].sideDose!.assistance=null;
  expect(()=>generatePlan(m,date,1)).toThrow('보조');
  m.rehab!.allowed[0].sideDose!.assistance=0;
  m.rehab!.allowed[2].variantConfirmed=false;
  expect(()=>generatePlan(m,date,1)).toThrow('조건');
  m.rehab!.allowed[2].variantConfirmed=true;
  items[0].tools!.bandGrade='합성 C';
  expect(()=>generatePlan(m,date,1)).toThrow('합성 C');
});

test('R1 지시 · 원문을 자동 허용하지 않고 교체 후 원문 인용을 유지해 재대조한다',()=>{
  const m=scenario([order('r1-stick','left',true),order('r1-slide','left',true)]);
  m.rehab!.sessionsPerWeek=1;
  const quote='서서 봉 보조 어깨 굽힘 오른쪽 3세트 8회';
  const {plan}=readPlanText(date+'\n'+quote,m,date,1);
  plan.sourceConfirmed=true;
  expect(problems(m,plan)).toEqual([expect.objectContaining({status:'unknown',title:'원문과 재활 지시 대조 필요'})]);
  plan.sessions[0].exercises[0]={...generatePlan(m,date,1).sessions[0].exercises[0],sourceQuote:quote};
  const next=applyAlternative(m,plan,options(m,plan)[0]);
  expect(next.sessions[0].exercises[0].sourceQuote).toBe(quote);
  expect(next.sourceConfirmed).toBe(false);
  expect(problems(m,next).map(f=>f.title)).toEqual(['읽힌 계획 확인 대기']);
});

test('R1 지시 · 미완료 대조와 계산 대기를 명시 충돌이나 0초로 표시하지 않는다',()=>{
  const m=scenario([order('r1-stick','left',true),order('r1-slide','left',true)]);
  m.rehab!.sessionsPerWeek=1;
  const p=generatePlan(m,date,1);
  p.sessions[0].exercises[0].sideDose!.left!.hold=null;
  expect(options(m,p)[0].changed).toContain('계산 대기 → 50초');
  m.minutes=1;
  const text='서서 봉 보조 어깨 굽힘 왼쪽 2세트 5회; 휴식 35초';
  const imported=readPlanText(date+'\n'+text+'\n'+text,m,date,1).plan;
  expect(problems(m,imported).every(f=>f.status==='unknown')).toBe(true);
});
test('R1 지시 · 일반 운동과 섞여도 미확인 값과 저항 누락을 확정하지 않는다',()=>{
  const ordinary:AllowedExercise={exerciseId:'squat',role:'required',sets:1,reps:6,restSeconds:0,
    intensity:'노력 0~10 중 2',instructions:'표시한 선까지',load:'추가 무게 없음',adjustment:'변화 시 중단'};
  const m=scenario([order('r1-out'),ordinary]);
  const plan=generatePlan(m,date,1);
  expect(problems(m,plan)).toEqual([]);
  for(const key of ['intensity','instructions','load','adjustment'] as const){
    const changed=structuredClone(m);
    changed.rehab!.allowed[1][key]='미확인';
    expect(()=>generatePlan(changed,date,1)).toThrow();
    expect(problems(changed,plan).length).toBeGreaterThan(0);
  }
  for(const key of ['health','restrictions'] as const){
    const changed=structuredClone(m);
    changed[key].value='미확인';
    expect(()=>finalizePlan(changed,plan,reviewPlan(changed,plan),'합성')).toThrow();
    changed[key].status='not_applicable';changed[key].value='';
    expect(problems(changed,plan)).toEqual([]);
  }
  const putty=order('r1-putty');putty.tools={puttyGrade:'없음'};
  const noGrade=scenario([putty]);
  noGrade.inventory!.places[0].items.find(i=>i.equipment==='치료용 퍼티')!.tools={puttyGrade:'없음'};
  expect(()=>generatePlan(noGrade,date,1)).toThrow();
});

test('R1 지시 · 기존 밴드 고정점과 등급을 재출력하고 신규 재활 지시의 등급 누락은 차단한다',()=>{
  const m=scenario([order('r1-in')]);
  const plan=generatePlan(m,date,1);
  const old=structuredClone(finalizePlan(m,plan,reviewPlan(m,plan),'합성'));
  const e=old.plan.sessions[0].exercises[0];
  e.cardId='band-row';e.name='밴드 로우';e.tools={bandGrade:'0',bandAnchor:'표시한 고리'};
  delete e.sideDose;delete e.orderId;delete e.allocation;
  old.member.rehab=null;delete old.member.inventory;
  old.review.policyVersion='studio-2026-12-12.10';
  expect(projectPlan(old,null,1).plan?.sessions[0].rows[0].setup).toBe('저항 0 · 고정 표시한 고리');
  m.rehab!.allowed[0].tools={...tools,bandGrade:'0'};
  m.inventory!.places[0].items[0].tools={...tools,bandGrade:'0'};
  expect(()=>generatePlan(m,date,1)).toThrow('설정');
});
