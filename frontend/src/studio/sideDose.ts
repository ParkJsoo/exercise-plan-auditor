import { facility, type Facility } from './facility';
import { suspension } from './suspension';

// A row is one uninterrupted series of sets. Both arms together count once.
// Enter switching, positioning, and assistance once for the whole movement.
export type SideType = Facility | 'knee' | 'steps' | 'row' | 'wall' | 'directed' | 'roller' | 'miniBall' | 'reach' | 'yogaRing' | 'block' | 'strap' | 'slider' | 'ankle' | 'wrist' | 'gripper' | 'fingers' | 'pad' | 'cones' | 'slam' | 'jump' | 'suspensionRow' | 'suspensionPress';
export const jointLabels:Partial<Record<SideType,string>>={
  cane:'지팡이 보행',water:'수중 걷기',dome:'양발 서기',
  suspensionRow:'양손 당기기', suspensionPress:'양손 밀기',
  slam:'내리치기', jump:'양발 착지', pad:'양발 서기', cones:'걷기', roller:'양팔 동시', miniBall:'몸통', block:'앉은 자세', wrist:'양어깨 동시',
};
export const impact=(type?:SideType)=>type==='slam' || type==='jump';
export const checkExecution=(type?:SideType)=>impact(type) || suspension(type) || !!facility(type);
export function siteRule(type?:SideType) {
  const supervised=facility(type);
  if (supervised) return supervised.rule;
  if (suspension(type)) return '매회 지도자와 고정·줄 점검 후 한 명씩, 양손으로 잡고 양발은 바닥에 두세요. 손상·흔들림·미끄러짐·통증 시 중단하세요.';
  if (type==='slam') return '지도자 입회 필수 · 한 명씩, 튀는 공은 잡지 마세요.';
  if (type==='jump') return '지도자 입회 필수 · 한 명씩 실시하고 착지 후 바로 다시 뛰지 마세요.';
  if (type==='pad') return '지도자 입회 필수 · 눈을 뜨고 고정 난간을 양손으로 잡으세요.';
  if (type==='cones') return '지도자 입회 필수 · 양끝에 돌아설 공간이 없으면 시작하지 마세요.';
}
export const handTool=(type?:SideType)=>type==='gripper' || type==='fingers';
export const singleLimb=(type?:SideType)=>type==='ankle' || handTool(type);
const handHint='한 번에 한 손만 등록하세요. 다른 손은 운동을 따로 추가해 규격과 저항을 확인하세요.';
export const sideHints:Partial<Record<SideType,string>>={
  slam:'머리 위에서 바닥으로 내리친 뒤 공이 멈추면 회수하는 데까지 1회입니다. 회수 후 자세를 다시 잡는 시간은 따로 적으세요.',
  jump:'맨몸으로 제자리에서 양발을 함께 떼고 착지하면 1회입니다. 착지 후 균형을 잡고 멈추는 시간을 따로 적으세요.',
  cane:'직선 편도를 1회로 셉니다. 출발점으로 다시 이동하는 도움과 시간을 포함하세요. 손과 높이는 전문가가 확인한 값만 사용합니다.',
  water:'표시선까지 한 방향으로 걸으면 1회입니다. 입수·퇴수와 출발점 복귀는 준비·이동에, 정지 시간은 각 편도 끝에 따로 적으세요.',
  dome:'돔에 오르고 내려오는 시간과 서서 유지하는 시간을 분리하세요.',
  pad:'매회 오르내리는 시간과 패드 위에 서 있는 유지 시간을 나누어 적으세요.',
  cones:'출발점으로 돌아와 다시 출발 방향을 보면 1왕복입니다. 양끝에서 도는 시간도 포함하세요. 콘 간격은 실제 보행 거리가 아닙니다.',
  gripper:handHint, fingers:handHint,
  slider:'슬라이더를 옆으로 미는 발을 고르세요. 반대 발로 지지합니다.',
  ankle:'중량을 착용할 다리를 한쪽만 고르세요. 다른 쪽은 별도 운동으로 추가해 무게와 시간을 확인하세요.',
  wrist:'같은 무게의 커프를 손목마다 한 개씩 사용합니다. 양쪽 어깨를 함께 올렸다 내리면 한 번입니다.',
  reach:'뒤로 뻗는 다리를 선택하세요. 반대쪽 발이 바닥을 지지합니다.',
  yogaRing:'머리 뒤로 접을 팔을 선택하세요. 반대 손으로 링을 잡습니다.',
  strap:'스트랩을 걸고 들어 올리는 다리를 선택하세요. 잡는 위치는 장비 선택 후 적으세요.',
  block:'양쪽을 한 자세로 셉니다. 다리를 교차했다가 푸는 시간을 동작 시간에 적으세요.',
};
export const togetherOnly=(type:SideType)=>!!jointLabels[type];
export const needsHold=(type:SideType)=>impact(type) || ['dome','pad','roller','yogaRing','block','strap','ankle'].includes(type);
export const ranges:Partial<Record<SideType,string>>={
  suspensionRow:'발 위치·간격', suspensionPress:'발 위치·간격',
  slam:'낙하·회수 구역', jump:'착지 지점과 확인한 점프 범위',
  cane:'직선 구간과 정지·휴식 위치',
  water:'출발·정지 위치와 복귀 방법',
  dome:'돔 위 두 발 간격',
  pad:'패드 위 두 발 간격', cones:'출발 위치와 회전 동선',
  gripper:'손잡이를 쥘 범위', fingers:'다섯 손가락을 벌릴 범위',
  slider:'발을 옆으로 밀 범위', ankle:'커프를 착용하고 무릎을 펼 범위', wrist:'양쪽 어깨를 올릴 범위',
  block:'다리를 교차하는 방법', strap:'다리를 들어 올릴 범위',
  roller:'양팔을 벌릴 범위', miniBall:'몸통을 굽히고 펼 범위', reach:'다리를 뒤로 뻗을 범위', yogaRing:'팔을 올릴 범위',
};
export type Mode = 'left' | 'right' | 'leftFirst' | 'rightFirst' | 'together';
export type Side = 'left' | 'right' | 'both';
export type SideRow = { sets:number|null; reps:number|null; hold:number|null };
export type SideDose = {
  mode?: Mode; left?:SideRow; right?:SideRow; both?:SideRow;
  motion?:number|null; rest?:number|null; transition?:number|null; assistance?:number|null;
  gait?:string; companion?:string;
  minDepth?:number|null; maxDepth?:number|null; accessPlan?:string; segmentM?:number|null;
  strapMark?:string; lean?:string; angle?:number|null; reach?:string;
  position?:string; gapM?:number|null; courseM?:number|null;
};
export const modes: Record<Mode,Side[]> = {
  left:['left'], right:['right'], leftFirst:['left','right'], rightFirst:['right','left'], together:['both'],
};
export const sideLabels = {left:'왼쪽',right:'오른쪽',both:'양팔 동시'};
export const timeLabels = {
  motion:'1회 동작 시간 (유지 제외, 초)', rest:'같은 쪽 세트 사이 휴식 (초)',
  transition:'준비·이동·좌우 전환 합계 (초)', assistance:'추가 보조 시간 합계 (초)',
};
export const sideFields = {
  mode:'수행 방식', left:'왼쪽 실행량', right:'오른쪽 실행량', both:'동시 실행량',
  gait:'전문가가 확인한 지지·부하와 보행 방법',companion:'동반자 역할과 이동 지원',
  minDepth:'허용 최소 수심 (cm)', maxDepth:'허용 최대 수심 (cm)',accessPlan:'입수·퇴수 방법과 도움',segmentM:'편도 구간 길이 (m)',
  strapMark:'양쪽 줄 길이·표식', lean:'몸의 기울기', angle:'직립 기준 기울기 (°)', reach:'확인한 동작 범위',
  gapM:'콘 중심 사이 간격 (m)', courseM:'양끝 여유 포함 사용 가능 길이 (m)',
  position:'착용 위치·도달 범위', ...timeLabels,
};
type Problem = {field:keyof typeof sideFields; status:'unknown'|'conflict'|'unsupported'; message:string};
export function sides(dose?:SideDose):Side[] {
  return dose?.mode && Object.hasOwn(modes,dose.mode) ? modes[dose.mode] : [];
}
export const secondsLabel = (n:number) => n<60 ? n+'초' :
  Math.floor(n/60)+'분'+(n%60 ? ' '+n%60+'초' : '');
export const unit = (type:SideType) => type==='steps' ? '걸음' : type==='cones' ? '왕복' : '회';
export const rowLabel = (type:SideType,side:Side) => {
  if (jointLabels[type]) return jointLabels[type]!;
  if (handTool(type)) return side==='left'?'왼손':side==='right'?'오른손':'양손';
  if (type==='slider') return sideLabels[side]+' 발';
  if (type==='reach' || type==='strap' || type==='ankle') return sideLabels[side]+' 다리';
  if (type==='yogaRing') return sideLabels[side]+' 팔';
  return sideLabels[side]+(type==='steps'?' 방향':'');
};
export function timeLabel(type:SideType,key:keyof typeof timeLabels) {
  if (key==='motion' && type==='slam') return '1회 내리치고 회수하는 시간 (초)';
  if (key==='motion' && type==='jump') return '1회 점프부터 착지까지 (초)';
  if (key==='motion' && type==='cones') return '1왕복 시간 (회전 포함, 정지 제외, 초)';
  if (key==='motion' && type==='steps') return '1걸음 시간 (유지 제외, 초)';
  if (togetherOnly(type) || singleLimb(type)) {
    if (key==='transition') return '준비·이동 합계 (초)';
    if (key==='rest') return '세트 사이 휴식 (초)';
  }
  return timeLabels[key];
}
const timeKeys = Object.keys(timeLabels) as (keyof typeof timeLabels)[];
const valid = (n:number|null|undefined,min:number):n is number =>
  n!=null && Number.isSafeInteger(n) && n>=min;

export function pauseLabel(type:SideType) {
  return type==='water'||type==='cane'?'매회 정지':type==='slam'?'회수 후 준비':type==='jump'?'착지 후 멈춤':type==='cones'?'매 왕복 후 정지':'매번 유지';
}
export function measureDose(type:SideType, dose:SideDose={}) {
  const issues:Problem[]=[];
  const rows=sides(dose);
  const quantity=unit(type);
  const check=(field:Problem['field'],value:number|null|undefined,label:string,min:number)=>{
    if (!valid(value,min)) issues.push({field,status:value==null?'unknown':'conflict',
      message:label+'에 '+min+' 이상의 정수를 입력하세요.'});
  };
  if (!rows.length) issues.push({field:'mode',status:'unknown',message:togetherOnly(type)?'수행 방식을 확인하세요.':'수행할 쪽과 순서를 선택하세요.'});
  if (handTool(type) && rows.length>1)
    issues.push({field:'mode',status:'unsupported',message:handHint});
  if (type==='ankle' && rows.length>1)
    issues.push({field:'mode',status:'unsupported',message:'발목 중량은 한쪽씩 별도 운동으로 입력하세요.'});
  if (rows.length && togetherOnly(type) && dose.mode!=='together')
    issues.push({field:'mode',status:'unsupported',message:'이 동작은 좌우로 나누지 않고 한 번만 셉니다.'});
  if (dose.mode==='together' && type!=='wall' && !togetherOnly(type))
    issues.push({field:'mode',status:'unsupported',message:'이 동작은 양쪽 동시 수행을 지원하지 않습니다.'});
  for (const side of ['left','right','both'] as const) {
    if (!rows.includes(side) && dose[side])
      issues.push({field:'mode',status:'conflict',message:'선택한 방식과 다른 쪽의 실행량이 남아 있습니다. 방식을 다시 선택하세요.'});
  }
  let sets=0, count=0, hold=0, pauses=0;
  const amounts:string[]=[];
  for (const side of rows) {
    const row=dose[side];
    const name=rowLabel(type,side);
    check(side,row?.sets,name+' 세트',1);
    check(side,row?.reps,name+(type==='steps'?' 걸음 수':type==='cones'?' 왕복 수':' 반복 수'),1);
    check(side,row?.hold,type==='cones' || impact(type)?pauseLabel(type)+' 시간':name+' 매 '+quantity+' 유지 시간',needsHold(type)?1:0);
    const n=(row?.sets??0)*(row?.reps??0);
    count+=n;
    hold+=n*(row?.hold??0);
    sets+=row?.sets??0;
    pauses+=Math.max(0,(row?.sets??0)-1);
    const duration=impact(type) && row?.hold ? ' · 매회 '+pauseLabel(type)+' '+row.hold+'초' :
      (needsHold(type) || handTool(type)) && row?.hold ? ' · 매회 '+row.hold+'초 유지' : '';
    amounts.push(name+' '+(row?.sets??'?')+'세트 × '+(row?.reps??'?')+quantity+duration);
  }
  for (const key of timeKeys) check(key,dose[key],timeLabel(type,key),key==='motion'?1:0);
  if (impact(type) && pauses && dose.rest===0)
    issues.push({field:'rest',status:'conflict',message:'두 세트 이상은 세트 사이 휴식 시간을 0초보다 길게 입력하세요.'});
  const rest=pauses*(dose.rest??0);
  const active=count*(dose.motion??0);
  const total=active+hold+rest+(dose.transition??0)+(dose.assistance??0);
  if (!issues.length && !Number.isSafeInteger(total))
    issues.push({field:'mode',status:'unsupported',message:'시간 계산 범위를 초과했습니다. 실행량과 시간을 확인하세요.'});
  const ready=!issues.length;
  const seconds=ready ? total : null;
  const summary=amounts.join('\n');
  const timing=ready && type==='cane' ?
    '편도 '+dose.motion+'초 · 정지 '+dose.both!.hold+'초 · 준비·이동 '+dose.transition+'초 · 보조 '+dose.assistance+'초'
    : ready && type==='water' ?
    '편도 '+dose.motion+'초 · 정지 '+dose.both!.hold+'초 · 입퇴수·이동 '+dose.transition+'초 · 보조 '+dose.assistance+'초'
    : ready && suspension(type) ?
    '1회 동작 '+dose.motion+'초 · 유지 '+dose.both!.hold+'초 · 준비·이동 '+dose.transition+'초 · 보조 '+dose.assistance+'초'
    : ready ? [
    type==='slam' ? '1회 내리치기·회수 '+dose.motion+'초' : type==='jump' ? '1회 점프·착지 '+dose.motion+'초' : '1'+quantity+' 동작 '+dose.motion+'초',
    ...rows.filter(side=>type!=='cones' && !needsHold(type) && !(handTool(type) && dose[side]?.hold)).map(side=>rowLabel(type,side)+' 1'+quantity+' 유지 '+dose[side]!.hold+'초'),
    type==='cones' && dose.both?.hold ? '매 왕복 후 정지 '+dose.both.hold+'초' : '',
    (handTool(type) || impact(type)?'준비·이동 ':'준비·이동·전환 ')+dose.transition+'초','추가 보조 '+dose.assistance+'초',
  ].filter(Boolean).join(' · ') : '';
  return {issues,seconds,summary,timing,sets:ready?sets:null,count:ready?count:null,
    breakdown:ready ? {active,hold,rest} : null};
}
