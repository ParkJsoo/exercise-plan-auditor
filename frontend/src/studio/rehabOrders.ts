import type { AllowedExercise, Exercise, Rehab, Session } from './model';
import { sideLabels, type SideDose } from './sideDose';
import { unresolved } from './tools';

// No dosage defaults. These variants are only available through the confirmed protocol.
export type OrderRole = 'required' | 'optional' | 'choice';
export const roles = {required:'매 회차 필수',optional:'선택 · 회차당 최대 한 번',choice:'택일 · 묶음에서 하나'};
type Directed = {id:string; name:string; purpose:string; equipment:string; support?:string; setup:string; cue:string};
export const directedCards: Directed[] = [
  ...['안쪽','가쪽'].map((direction,i)=>({
    id:i?'r1-out':'r1-in',name:'몸통 옆 밴드 어깨 '+direction+' 돌림',purpose:'어깨 회전',equipment:'밴드',
    setup:'고정점 방향과 몸통 옆 팔 위치',cue:'팔을 벌려 수행하는 회전은 지원하지 않습니다.'})),
  {id:'r1-slide',name:'탁자 위 수건 앞으로 밀기',purpose:'어깨 굽힘',equipment:'수건',support:'탁자',
    setup:'지지하는 팔과 반대 손 도움 여부',cue:'탁자와 수건을 함께 사용하며 앞으로 미는 동작만 다룹니다.'},
  {id:'r1-stick',name:'서서 봉 보조 어깨 굽힘',purpose:'어깨 굽힘',equipment:'운동봉',
    setup:'서 있는 자세와 봉 잡는 위치',cue:'도움받는 팔을 선택하세요. 반대 팔이 돕는 앞쪽 굽힘만 다룹니다.'},
  {id:'r1-toes',name:'앉아 발가락으로 수건 모으기',purpose:'발가락 굽힘',equipment:'수건',support:'의자',
    setup:'앉은 자세와 바닥의 수건 위치',cue:'수건에 추가 하중을 싣는 변형은 지원하지 않습니다.'},
  {id:'r1-putty',name:'치료용 퍼티 손 전체로 쥐기',purpose:'손 전체 쥐기',equipment:'치료용 퍼티',
    setup:'손과 손목 자세',cue:'갈고리 쥐기와 손가락으로 집기는 별도 동작입니다.'},
];
// Preserve how earlier finalized editions display a product's original grade and anchor.
export function missingOrderGrade(row:AllowedExercise) {
  const equipment=directed(row.exerciseId)?.equipment;
  const grade=equipment==='밴드'?row.tools?.bandGrade:equipment==='치료용 퍼티'?row.tools?.puttyGrade:undefined;
  return !!grade && /^(?:저항|등급|제품)?(?:없음|없다|없습니다|무저항|none|n\/a|0)$/i.test(grade.replace(/\s/g,''));
}
export const directed = (id:string) => directedCards.find(card=>card.id===id);
export const keyOf = (row:AllowedExercise) => row.orderId ?? row.exerciseId;
export function orderFor(rehab:Rehab,ex:Exercise) {
  return rehab.allowed.find(row=>row.exerciseId===ex.cardId && keyOf(row)===(ex.orderId ?? ex.cardId));
}
export function orderLabel(row:AllowedExercise, name:string) {
  const mode=row.sideDose?.mode;
  const side=mode==='left'||mode==='right'?sideLabels[mode]:'';
  return [name,side,row.role==='choice'?'택일 '+(row.group??''):row.role?roles[row.role]:'구분 필요'].filter(Boolean).join(' · ');
}
export function sameDose(a?:SideDose,b?:SideDose) {
  if (!a || !b) return a===b;
  return a.mode===b.mode && a.motion===b.motion && a.rest===b.rest && a.transition===b.transition &&
    a.assistance===b.assistance && a.position===b.position && (['left','right','both'] as const).every(k=>
      a[k]?.sets===b[k]?.sets && a[k]?.reps===b[k]?.reps && a[k]?.hold===b[k]?.hold);
}
export function setupText(id:string,dose?:SideDose) {
  if (!dose?.position) return '';
  const description = dose.position;
  if(id==='r1-stick') return (dose.mode==='left'?'오른팔로 왼팔 보조':'왼팔로 오른팔 보조')+' · '+description;
  return id==='r1-toes'?'추가 하중 없음 · '+description:description;
}
export function orderGroups(rows:AllowedExercise[]) {
  const groups=new Map<string,AllowedExercise[]>();
  for (const row of rows) {
    if (row.role==='optional') continue;
    const key=row.role==='choice'?'choice:'+row.group?.trim():'single:'+keyOf(row);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  return [...groups.values()];
}
export function orderIssues(r:Rehab, purpose:(row:AllowedExercise)=>string) {
  const issues:string[]=[];
  const keys=new Set<string>(), tasks=new Set<string>();
  for (const [i,row] of r.allowed.entries()) {
    const key=keyOf(row), card=directed(row.exerciseId);
    const task=JSON.stringify([row.exerciseId,row.sideDose?.mode]);
    if (!key.trim() || keys.has(key) || tasks.has(task)) issues.push('중복 지시 · 운동과 수행할 쪽을 확인하세요');
    keys.add(key);tasks.add(task);
    if (!row.role || !Object.hasOwn(roles,row.role)) issues.push('운동 '+(i+1)+' 필수·선택·택일 구분');
    if (row.role==='choice' && unresolved(row.group??'')) issues.push('운동 '+(i+1)+' 택일 묶음 이름');
    if (!card && row.sideDose) issues.push('좌우별 지시를 지원하지 않는 운동');
  }
  for (const rows of orderGroups(r.allowed)) {
    const first=rows[0];
    if(first.role!=='choice') continue;
    if(rows.length<2 || rows.some(row=>row.sideDose?.mode!==first.sideDose?.mode || purpose(row)!==purpose(first)))
      issues.push('택일 '+(first.group??'')+' · 같은 목적과 같은 쪽의 허용 지시 두 개 이상 필요');
  }
  if (r.allowed.some(row=>directed(row.exerciseId)) || r.sessionsPerWeek!=null) {
    if (!Number.isSafeInteger(r.sessionsPerWeek) || r.sessionsPerWeek!<1 || r.sessionsPerWeek!>(r.maxSessionsPerWeek??0))
      issues.push('확인한 주당 구성 횟수 · 주당 상한 이내');
  }
  return issues;
}
export function pendingComparison(rehab:Rehab,session:Session) {
  return session.exercises.some(ex=>ex.sourceQuote && !orderFor(rehab,ex));
}
export function omissions(rehab:Rehab,session:Session,name:(row:AllowedExercise)=>string) {
  const present=session.exercises.map(e=>orderFor(rehab,e)).filter(Boolean);
  const errors:string[]=[];
  for (const group of orderGroups(rehab.allowed)) {
    const n=present.filter(row=>row && group.includes(row)).length;
    if (n===1) continue;
    const label=group.map(row=>orderLabel(row,name(row))).join(' / ');
    errors.push(label+' · '+(n?'한 번만 넣으세요.':'이 회차에 추가하세요.'));
  }
  return errors;
}
