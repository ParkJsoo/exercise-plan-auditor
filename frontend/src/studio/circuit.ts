// One room booking per team and exercise. Times are seconds from session start.
// These bookings describe facility usage, never another member's prescription.
import { sessionMinutes, sessionTimingReady, type Exercise, type Member, type Session } from './model';
import { placeAt, placeIssue, spec, type Stock } from './inventory';
import { equipmentIssues } from './sessionEquipment';
import { secondsLabel, siteRule } from './sideDose';
import { sideOf } from './sideMovement';
import { unresolved } from './tools';

type Amount = number | null;
type Booking = { exerciseId:string; zone:number|null; start:Amount; duration:Amount };
type Team = { people:Amount; bookings:Booking[] };
export type Circuit = {
  zones: { name:string; capacity:Amount }[];
  teams: Team[];
  transfer: Amount;
  coverage: Amount;
  observation: 'unknown'|'yes'|'no';
  checkedFor: string;
};
type OperatingSession = Session & { circuit?: Circuit };
export const circuitLimit = 30;

// Storage accepts unfinished forms. Do not silently drop unknown fields or resolve missing numbers.
const fields=(v:unknown, names:string[]):v is Record<string,unknown> =>
  !!v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===names.length && names.every(k=>Object.hasOwn(v,k));
const amount=(v:unknown)=>v===null || (typeof v==='number' && Number.isFinite(v));
export function isCircuit(value:unknown):value is Circuit {
  return fields(value,['teams','zones','transfer','coverage','observation','checkedFor']) &&
    amount(value.transfer) && amount(value.coverage) && typeof value.checkedFor==='string' && value.checkedFor.length<=2*1024*1024 &&
    (value.observation==='unknown'||value.observation==='yes'||value.observation==='no') &&
    Array.isArray(value.zones) && value.zones.length<=circuitLimit && value.zones.every((z:unknown)=>
      fields(z,['name','capacity']) && typeof z.name==='string' && z.name.length<=80 && amount(z.capacity)) &&
    Array.isArray(value.teams) && value.teams.length<=circuitLimit && value.teams.every((t:unknown)=>
      fields(t,['people','bookings']) && amount(t.people) && Array.isArray(t.bookings) && t.bookings.length<=200 &&
      t.bookings.every((b:unknown)=>fields(b,['exerciseId','zone','start','duration']) &&
        typeof b.exerciseId==='string' && b.exerciseId.length<=4096 && amount(b.zone) && amount(b.start) && amount(b.duration)));
}

const positive=(n:Amount):n is number=>n!=null && Number.isSafeInteger(n) && n>0;
const offset=(n:Amount):n is number=>n===0 || positive(n);
export const soloZone=(ex:Exercise)=>!!siteRule(sideOf(ex));
export function minimumSeconds(session:Session,ex:Exercise) {
  // The group transfer is checked in the gap between bookings. Do not add
  // the personal plan's estimated between-exercise transition here as well.
  const one={...session,exercises:[ex]};
  return sessionTimingReady(one) ? Math.ceil(sessionMinutes(one)*60-1e-7) : null;
}
export function teamFor(session:Session, previous?:Team):Team {
  return {people:previous?.people??null,bookings:session.exercises.map(ex=>
    previous?.bookings.find(b=>b.exerciseId===ex.id) ??
    {exerciseId:ex.id,zone:null,start:null,duration:minimumSeconds(session,ex)})};
}

export function newCircuit(session:Session):Circuit {
  return {zones:[{name:'',capacity:null}],teams:[teamFor(session)],transfer:null,coverage:null,observation:'unknown',checkedFor:''};
}

// Compare only operating details. Do not duplicate health information, free-text notes or inspection records.
export function observationKey(member:Member,session:Session,c:Circuit) {
  const place=member.inventory && placeAt(member.inventory,session.placeId);
  const indices=new Map(session.exercises.map((ex,i)=>[ex.id,i]));
  return JSON.stringify([
    member.revision,member.minutes,session.id,session.date,place?.id,place?.name,c.transfer,c.coverage,
    c.zones.map(z=>[z.name,z.capacity]),
    c.teams.map(t=>[t.people,t.bookings.map(b=>[indices.get(b.exerciseId),b.zone,b.start,b.duration])]),
    session.exercises.map(e=>[e.id,e.cardId,e.name,e.kind,e.equipment,e.sets,e.reps,e.minutes,e.restSeconds,minimumSeconds(session,e),
      [e.allocation?.primary,e.allocation?.support,e.allocation?.other].map(r=>{
        const item=place?.items.find(i=>i.id===r?.itemId);
        return r && [r.itemId,r.quantity,item?.access,item?.count,item?.start,item?.end];
      })]),
  ]);
}

type Slot = { team:number; zone:number; exercise:Exercise; people:number; start:number; end:number };
const order=(a:Slot,b:Slot)=>a.start-b.start || a.team-b.team;
const label=(s:Slot)=>(s.team+1)+'조 '+s.exercise.name;
function validTimes(b:Booking) {
  return offset(b.start) && positive(b.duration) && Number.isSafeInteger(b.start+b.duration);
}
function slotsFor(c:Circuit,session:Session) {
  const exercises=new Map(session.exercises.map(e=>[e.id,e]));
  const slots:Slot[]=[];
  c.teams.forEach(({people,bookings},team)=>{
    if (!positive(people)) return;
    for (const b of bookings) {
      const exercise=exercises.get(b.exerciseId);
      if (exercise && b.zone!=null && c.zones[b.zone] && validTimes(b))
        slots.push({team,zone:b.zone,exercise,people,start:b.start!,end:b.start!+b.duration!});
    }
  });
  return slots.sort(order);
}

// Half-open time intervals allow release and reuse at the same second. A peak is
// calculated from all active bookings, including support and second-hand stock.
type Peak = { at:number; count:number };
function peaks(slots:Slot[]) {
  const events=slots.flatMap(s=>[{at:s.start,sign:1,s},{at:s.end,sign:-1,s}])
    .sort((a,b)=>a.at-b.at || a.sign-b.sign);
  const demand=new Map<string,Peak>();
  const usage=new Map<string,number>();
  const zones=new Map<number,number>();
  let coverage=0;
  for (const {at,sign,s} of events) {
    const busy=(zones.get(s.zone)??0)+sign;
    if (busy) zones.set(s.zone,busy);
    else zones.delete(s.zone);
    coverage=Math.max(coverage,zones.size);
    const a=s.exercise.allocation;
    for (const r of [a?.primary,a?.support,a?.other]) {
      if (!r || !positive(r.quantity)) continue;
      const count=(usage.get(r.itemId)??0)+r.quantity*s.people*sign;
      usage.set(r.itemId,count);
      if ((demand.get(r.itemId)?.count??0)<count) demand.set(r.itemId,{at,count});
    }
  }
  return {demand,coverage};
}

export function circuitIssues(member:Member, session:OperatingSession) {
  return circuitFindings(member,session).map(i=>i.message);
}
export function circuitFindings(member:Member, session:OperatingSession) {
  const c=session.circuit;
  if (!c) return [];
  type Issue = {status:'unknown'|'conflict'|'unsupported';message:string};
  const issues:Issue[]=[];
  const report=(message:string,status:Issue['status']='conflict')=>issues.push({message,status});
  const missing=(message:string)=>report(message,'unknown');
  if (member.rehab || member.goal==='rehab') report('재활 허용표는 그룹 순환을 지원하지 않습니다.','unsupported');
  const place=member.inventory && placeAt(member.inventory,session.placeId);
  if (!member.inventory || placeIssue(member.inventory,place)) missing('장소별 장비 관리에서 이 회차의 운동 장소를 확인하세요.');
  if (member.minutes==null || !Number.isFinite(member.minutes) || member.minutes<=0) missing('회원 정보의 회당 가능 시간을 확인하세요.');
  if (!offset(c.transfer)) (c.transfer==null?missing:report)('최소 이동 시간은 0초 이상의 정수로 입력하세요.');
  if (!positive(c.coverage)) (c.coverage==null?missing:report)('동시에 관찰할 수 있는 구역 수를 확인하세요.');
  if (!c.zones.length || !c.teams.length || !session.exercises.length) missing('운동과 구역, 참여 조가 모두 필요합니다.');
  const names=new Set<string>();
  c.zones.forEach((zone,i)=>{
    const name=zone.name.normalize('NFKC').toLowerCase().replace(/\s/g,'');
    if (unresolved(zone.name) || names.has(name)) (unresolved(zone.name)?missing:report)((i+1)+'번 구역에 고유한 이름을 입력하세요.');
    names.add(name);
    if (!positive(zone.capacity)) (zone.capacity==null?missing:report)((i+1)+'번 구역의 정원을 양의 정수로 입력하세요.');
  });
  const stock=new Map<string,Stock>(place?.items.map(i=>[i.id,i]));
  for (const e of session.exercises) {
    if (sideOf(e)==='cane') report('개인 맞춤 지팡이 보행은 그룹에 배정할 수 없습니다.','unsupported');
    if (place && equipmentIssues(member,session,e).length) missing(e.name+'의 장비 배정과 수행 조건을 운동 입력란에서 확인하세요.');
    const a=e.allocation;
    for (const r of [a?.primary,a?.support,a?.other]) {
      if (r && (!positive(r.quantity) || !positive(stock.get(r.itemId)?.count??null)))
        missing(e.name+' · '+r.equipment+'의 개인 사용 수량과 이 장소의 보유 수량을 모두 확인하세요.');
    }
  }
  const exercises=new Map(session.exercises.map(e=>[e.id,e]));
  c.teams.forEach((t,i)=>{
    if (!positive(t.people)) (t.people==null?missing:report)((i+1)+'조 인원을 양의 정수로 입력하세요.');
    const assigned=new Set(t.bookings.map(b=>b.exerciseId));
    if (assigned.size!==t.bookings.length || exercises.size!==assigned.size || session.exercises.some(e=>!assigned.has(e.id)))
      report((i+1)+'조의 운동 목록이 달라졌습니다. 현재 회차와 맞추세요.');
    for (const b of t.bookings) {
      const e=exercises.get(b.exerciseId);
      if (!e) continue;
      const name=(i+1)+'조 '+e.name;
      const zone=b.zone!=null && c.zones[b.zone];
      if (!zone) missing(name+' · 사용할 구역을 선택하세요.');
      else if (positive(zone.capacity) && positive(t.people) && t.people>zone.capacity)
        report(name+' · '+zone.name+' 정원 '+zone.capacity+'명보다 많은 '+t.people+'명이 배정됐습니다.');
      if (soloZone(e) && positive(t.people) && t.people>1) report(name+' · 현장 지도 동작은 한 번에 한 명만 배정하세요.');
      if (!validTimes(b)) (b.start==null || b.duration==null?missing:report)(name+' · 시작은 0초 이상, 사용 시간은 1초 이상 정수로 입력하세요.');
      else {
        const needed=minimumSeconds(session,e);
        if (needed===null) missing(name+' · 운동 실행량과 시간을 먼저 확인하세요.');
        else if (b.duration!<needed) report(name+' · 개인 운동에 필요한 '+needed+'초 이상을 확보하세요.');
      }
    }
  });

  const slots=slotsFor(c,session);
  const lastTeam=new Map<number,Slot>(),lastZone=new Map<number,Slot>();
  const phase=(e:Exercise)=>{
    const named=['준비','본운동','정리'].indexOf(e.purpose.trim());
    return named>=0?named:e.cardId==='warm-up'?0:e.cardId==='cool-down'?2:1;
  };
  let end=0;
  for (const s of slots) {
    const prev=lastTeam.get(s.team),occupied=lastZone.get(s.zone);
    if (prev && phase(prev.exercise)>phase(s.exercise))
      report(label(s)+' · 조별로 준비 → 본운동 → 정리 순서를 유지하세요.');
    if (prev && prev.end>s.start) report(label(s)+' · 앞 운동과 시간이 겹칩니다.');
    else if (prev && prev.zone!==s.zone && offset(c.transfer) && (c.transfer===0 || s.start-prev.end<c.transfer))
      report(label(s)+' · '+(c.transfer===0?'구역이 바뀌면 최소 이동 시간을 0초보다 크게 입력하세요.':'다른 구역으로 옮길 때 최소 '+c.transfer+'초의 이동 시간을 두세요.'));
    if (occupied && occupied.end>s.start)
      report(c.zones[s.zone].name+' 구역 · '+occupied.start+'초부터 진행 중인 '+label(occupied)+'와 '+label(s)+'의 시간이 겹칩니다.');
    if (!prev || s.end>prev.end) lastTeam.set(s.team,s);
    if (!occupied || s.end>occupied.end) lastZone.set(s.zone,s);
    end=Math.max(end,s.end);
  }
  if (member.minutes!=null && end>member.minutes*60+1e-7)
    report('그룹 운영 '+secondsLabel(end)+'이 회당 상한 '+member.minutes+'분을 초과합니다. 대기와 이동을 포함해 조정하세요.');
  const {coverage,demand}=peaks(slots);
  if (positive(c.coverage) && coverage>c.coverage)
    report('동시 운영 '+coverage+'개 구역 중 '+c.coverage+'개만 관찰할 수 있습니다. 시간이나 배치를 조정하세요.');
  for (const [id,{at,count}] of demand) {
    const item=stock.get(id);
    if (item && positive(item.count) && (!Number.isSafeInteger(count) || count>item.count)) {
      const users=slots.filter(({start,end,exercise:{allocation:a}})=>start<=at && at<end &&
        [a?.primary,a?.support,a?.other].some(r=>r?.itemId===id)).map(label).join(', ');
      report(at+'초 · '+users+'에 '+item.equipment+' '+count+'개가 동시에 필요합니다. 보유 '+item.count+'개입니다.');
    }
  }
  if (c.observation==='unknown' || c.checkedFor!==observationKey(member,session,c))
    missing('현재 배치에서 모든 활동과 이동을 직접 관찰하고 즉시 도울 수 있는지 확인하세요.');
  else if (c.observation==='no') report('현장 관찰 불가입니다. 운영 시간이나 지도자 배치를 조정하세요.');
  return issues;
}

export function circuitSummary(session:OperatingSession):string[] {
  const c=session.circuit;
  if (!c) return [];
  const slots=slotsFor(c,session);
  if (!slots.length) return ['구역과 인원, 시간을 입력하면 시간표가 표시됩니다.'];
  const total=c.teams.reduce((n,t)=>n+(t.people??0),0);
  const end=Math.max(...slots.map(s=>s.end));
  const partial=slots.length!==c.teams.length*session.exercises.length;
  const {demand,coverage}=peaks(slots);
  const names=new Map<string,string>();
  for (const {allocation:a} of session.exercises)
    for (const r of [a?.primary,a?.support,a?.other])
      if (r) names.set(r.itemId,[r.equipment,spec(r)].filter(Boolean).join(' '));
  const supplies=Array.from(demand,([id,{count}])=>names.get(id)+' '+count+'개');
  const heading=(partial?'입력 중 · ':'')+c.teams.length+'개 조 · '+(c.teams.every(t=>positive(t.people))?total+'명':'인원 확인')+' · 운영 '+secondsLabel(end)+' · 동시 최대 '+coverage+'개 구역' +
    (supplies.length?' · 장비별 최대 동시 사용량 '+supplies.join(', '):'');
  return [heading,...slots.map(s=>secondsLabel(s.start)+' – '+secondsLabel(s.end)+' · '+c.zones[s.zone].name+' · '+label(s)+' ('+s.people+'명)')];
}
