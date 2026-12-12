import { impactVariant } from './impact';
import { directed, setupText } from './rehabOrders';
import { everyday, movementName } from './everyday';
import { siteRule, handTool, singleLimb, ranges, togetherOnly, measureDose, secondsLabel, sides, type SideDose, type SideType } from './sideDose';
import { unresolved, differentSettings } from './tools';
import { resetStrapChecks, type Allocation } from './inventory';

export const loopPositions = ['무릎 바로 위','무릎 바로 아래','정강이','발목'];
export function sideMovement(type:SideType, dose:SideDose={}) {
  const info=measureDose(type,dose);
  const rows=sides(dose);
  if (type==='directed') {
    if (rows.length>1) info.issues.push({field:'mode',status:'unsupported',message:'한 지시에는 한쪽만 기록하세요.'});
    if (unresolved(dose.position??'')) info.issues.push({field:'position',status:'unknown',message:'자세·지지·보조 조건을 입력하세요.'});
    if (info.issues.length) info.seconds=null;
  }
  const noGap=rows.length>0 && rows.every(side=>dose[side]?.sets===1);
  if (noGap && dose.rest!=null && dose.rest>0) {
    info.issues.push({field:'rest',status:'conflict',message:togetherOnly(type) || singleLimb(type)?'한 세트라 세트 사이 휴식은 0초입니다.':'각각 한 세트라 세트 사이 휴식은 0초입니다. 좌우를 바꿀 때 쉬는 시간은 전환에 넣으세요.'});
    info.seconds=null;
  }
  const rest=noGap || !dose.rest ? '없음' : (rows.length===2?'같은 쪽 ':'')+'세트 사이 '+dose.rest+'초';
  const position=ranges[type] ?? (type==='steps'?'루프 착용 위치':type==='wall'?'확인한 도달 범위':'');
  if (position && (!ranges[type] || rows.length) && unresolved(dose.position ?? ''))
    info.issues.push({field:'position',status:'unknown',message:position+' 입력이 필요합니다.'});
  else if (type==='steps' && !loopPositions.includes(dose.position!))
    info.issues.push({field:'position',status:'unsupported',message:'지원하는 루프 착용 위치를 선택하세요.'});
  let layout='';
  if (type==='cones') {
    for (const field of ['gapM','courseM'] as const) {
      const length=dose[field];
      if (length==null || !Number.isFinite(length) || length<=0)
        info.issues.push({field,status:length==null?'unknown':'conflict',message:(field==='gapM'?'콘 간격':'사용 가능 길이')+'를 m 단위로 0보다 크게 입력하세요.'});
    }
    if (dose.gapM!=null && dose.courseM!=null && dose.courseM>0 && dose.gapM>=dose.courseM)
      info.issues.push({field:'courseM',status:'conflict',message:'콘 간격이 공간 길이 이상입니다. 양끝에서 돌아설 공간을 남겨 간격과 길이를 다시 확인하세요.'});
    if (dose.gapM && dose.courseM) layout='콘 간격 '+dose.gapM+' m · 사용 공간 길이 '+dose.courseM+' m';
  } else if (dose.gapM!=null || dose.courseM!=null) {
    info.issues.push({field:'mode',status:'conflict',message:'다른 동작의 콘 간격이 남았습니다. 수행 방식을 다시 선택하세요.'});
    info.seconds=null;
  }
  if (ranges[type] && info.issues.length) info.seconds=null;
  const timing=[layout,position && dose.position && position+(ranges[type]?' — ':' ')+dose.position,info.timing,
    info.seconds!=null && '총 '+secondsLabel(info.seconds)].filter(Boolean).join(' · ');
  return {...info,timing,rest};
}
type Item = {cardId:string; name:string; sideDose?:SideDose};
export const sideOf = (item:Item) => directed(item.cardId) ? 'directed' as const : everyday(item.cardId,item.name)?.sideType;
export function sideInfo(item:Item) {
  const type=sideOf(item);
  if (!type) return;
  const result=sideMovement(type,item.sideDose);
  return {...result,setup:type==='directed'?setupText(item.cardId,item.sideDose):''};
}
// Both editors must drop instructions tied to a particular hand or resistance.
// A first selection, a quantity edit or a condition answer is not a replacement.
export function handChange(type:SideType|undefined, previous:{sideDose?:SideDose;allocation?:Allocation},
  patch:{sideDose?:SideDose;allocation?:Allocation;name?:string;title?:string}) {
  if (!handTool(type)) return;
  if ('name' in patch || 'title' in patch) return 'detach';
  if ('sideDose' in patch && previous.sideDose?.mode && previous.sideDose.mode!==patch.sideDose?.mode) return 'side';
  const old=previous.allocation?.primary, current=patch.allocation?.primary;
  if (old && 'allocation' in patch && (old.itemId!==current?.itemId || old.detail!==current.detail ||
      differentSettings(old.equipment,old.tools,current.tools).length)) return 'equipment';
}
export const detachHandTool='이름을 바꾸면 손 운동 카드 연결을 해제하고 손별 장비와 실행량, 강도, 수행 방법, 조절 조건과 상담 대안을 지웁니다. 변경할까요?';
export const replaceHandTool='장비를 바꾸면 이 손의 범위와 실행량, 강도와 수행 방법, 조절 조건과 상담 대안을 다시 입력합니다. 변경할까요?';
export function updateSetup(type:SideType, before:SideDose|undefined, next:SideDose, allocation?:Allocation) {
  if (!allocation) return;
  if (before?.mode!==next.mode && (type==='row' || singleLimb(type) && !!before?.mode)) {
    // Changing sides must not carry a resistance setting over to the other limb.
    return {support:allocation.support};
  }
  if (siteRule(type)) return {...allocation,conditions:undefined};
  if (before?.mode!==next.mode || before?.position!==next.position) {
    const sameSide=!before?.mode || before.mode===next.mode;
    return {...allocation,conditions:sameSide ? resetStrapChecks(allocation) : undefined};
  }
  return allocation;
}
export const siteQuestions={pad:'밸런스 패드 · 수행 조건 확인',cones:'표시 콘 · 동선 확인'};
export const kneeVariantQuestion='앉은 무릎 펴기 · 중량 확인';
export function ambiguousVariant(name:string) {
  const normalized=movementName(name);
  const variant=impactVariant(name);
  if (variant && !everyday('',name)) return variant==='outside'?'unsupported-impact':variant==='jump'?'jump-stick':'floor-slam';
  // Adding a note to a supervised movement must not bypass its site checks.
  for (const [type,id] of [['pad','pad-stand'],['cones','cone-walk']] as const) {
    const exact=movementName(everyday(id)!.name);
    if (normalized.includes(movementName(siteQuestions[type])) ||
        normalized!==exact && normalized.includes(exact)) return id;
  }
  if (normalized===movementName(kneeVariantQuestion)) return 'ankle-knee';
  // Ignore list markers and laterality for matching only. Never infer the selected side.
  const key=normalized
    .replace(/^[([]?(?:왼쪽|오른쪽|왼팔|오른팔|좌우|양쪽|양팔|[좌우양]측|좌|우|left|right|[LR])[\])·:：-]?/i,'');
  if (key!==normalized) {
    const card=everyday('',key);
    if (card?.sideType) return card.id;
  }
  if (/^(월슬라이드|벽슬라이드|wallslides?)/i.test(key)) return 'front-wall-raise';
  if (/^(한팔|원암)(덤벨)?로우/.test(key)) return 'bench-row';
}
