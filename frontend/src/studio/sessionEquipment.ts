import { directed, orderFor } from './rehabOrders';
import { sides } from './sideDose';
import { everyday, inventoryHint } from './everyday';
import type { Exercise, Member, Session } from './model';
import { allocateCard, availability, perUnit, noAnchor, pickStock, placeAt, placeIssue, requirement, stockIssues, type StockIssue } from './inventory';
import { differentSettings, missingSettings, type ToolSettings } from './tools';

type Slot = Pick<Session, 'date' | 'placeId'>;
export function sessionEnvironment(member: Member, slot: Slot): Member {
  if (!member.inventory) {
    if (!noAnchor(member.tools?.bandAnchor)) return member;
    return {...member, equipment: member.equipment.filter(e => e !== '밴드')};
  }
  const place = placeAt(member.inventory, slot.placeId);
  const tools: ToolSettings = {};
  const equipment: string[] = [];
  if (place && !placeIssue(member.inventory, place)) {
    for (const name of new Set(place.items.map(i => i.equipment))) {
      const row = pickStock(place, slot, name, undefined, name === '밴드' ? 'band-row' : '');
      if (row) {
        equipment.push(name);
        Object.assign(tools, row.tools);
      }
    }
  }
  return {...member, equipment, tools};
}
export function assignStock(member: Member, slot: Slot, ex: Exercise, prescribed = false): Exercise {
  if (!member.inventory) return ex;
  const place = placeAt(member.inventory, slot.placeId);
  const task=directed(ex.cardId);
  if (task && place && prescribed) {
    const primary=pickStock(place,slot,task.equipment,ex.tools);
    const support=task.support && pickStock(place,slot,task.support);
    return {...ex,allocation:{primary:primary?requirement(primary,1):undefined,support:support?requirement(support,1):undefined}};
  }
  if (place && everyday(ex.cardId) && !prescribed) {
    const allocation = allocateCard(place,slot,ex.cardId);
    return {...ex, allocation, tools:allocation.primary?.tools};
  }
  if (ex.cardId==='wall-push') {
    const wall = place && pickStock(place,slot,'벽');
    return wall ? {...ex,allocation:{support:requirement(wall)}} : ex;
  }
  if (ex.equipment==='맨몸') return ex;
  if (prescribed && perUnit(ex.equipment)) {
    const row = member.rehab && orderFor(member.rehab,ex);
    const count = row?.units;
    if (!row?.unitKg || !count || !Number.isSafeInteger(count) || count<1) return ex;
    const options = place?.items.filter(i=>i.equipment===ex.equipment && i.kg===row.unitKg && i.count!=null &&
      i.count>=count && !availability(i,slot).length);
    return options?.length===1 ? {...ex,allocation:{primary:requirement(options[0],count)}} : ex;
  }
  const item = place && pickStock(place, slot, ex.equipment, prescribed ? ex.tools : undefined, ex.cardId);
  return item ? {...ex, tools: prescribed ? ex.tools : item.tools && {...item.tools}, allocation: {primary:requirement(item)}} : ex;
}
export const normalizedExerciseName = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ');

export function equipmentIssues(member: Member, slot: Slot, ex: Exercise): StockIssue[] {
  const name = normalizedExerciseName(ex.name);
  const cardId = everyday(ex.cardId,ex.name)?.id ?? (ex.cardId === 'band-row' || name === '밴드 로우' ? 'band-row' : name==='벽 밀기'?'wall-push':ex.cardId);
  if (!member.inventory) {
    if (directed(cardId) || everyday(cardId)) return [{status:'unknown',message:inventoryHint}];
    if (ex.allocation || slot.placeId) return [{status:'unknown', message:'장소별 장비 정보를 다시 확인하세요.'}];
    if (cardId === 'band-row' && (noAnchor(ex.tools?.bandAnchor) || noAnchor(member.tools?.bandAnchor)))
      return [{status:'conflict',message:'밴드 로우에 필요한 고정점이 없습니다.'}];
    return [];
  }
  const place = placeAt(member.inventory, slot.placeId);
  if (!place) return [{status:'unknown',message:'회차의 운동 장소를 다시 선택하세요.'}];
  const issues = stockIssues(place, slot, ex.equipment, ex.allocation, cardId, sides(ex.sideDose).length===2);
  const primary = ex.allocation?.primary;
  if (member.rehab) {
    const allowed = orderFor(member.rehab,ex);
    const support = ex.allocation?.support;
    const task=directed(ex.cardId);
    if(task) {
      if (primary && primary.quantity!==1) issues.push({status:primary.quantity==null?'unknown':'conflict',target:'quantity',message:'지시한 장비 한 개를 배정하세요.'});
      if(task.support && !support) issues.push({status:place.complete && !place.items.some(i=>i.equipment===task.support)?'conflict':'unknown',target:'support',message:'같은 장소의 '+task.support+' 한 개가 필요합니다.'});
      if(support && (support.equipment!==task.support || support.quantity!==1))
        issues.push({status:'conflict',target:'support',message:'지시한 지지물과 수량을 확인하세요.'});
      if(task.equipment==='밴드' && noAnchor(primary?.tools?.bandAnchor))
        issues.push({status:'conflict',message:'몸통 옆 돌림에는 확인된 밴드 고정점이 필요합니다.'});
    } else if (support && !(ex.cardId==='wall-push' && support.equipment==='벽' && (support.quantity??1)===1))
      issues.push({status:'conflict',target:'support',message:'재활 허용표에 없는 추가 장비는 배정할 수 없습니다.'});
    if (primary && (perUnit(ex.equipment) ? !allowed?.unitKg || !allowed.units || primary.kg!==allowed.unitKg ||
        primary.quantity!==allowed.units : (primary.quantity??1)!==1))
      issues.push({status:'conflict',target:'quantity',message:'재활 허용표에 확인한 무게·개수와 다릅니다.'});
  }
  if (primary && !missingSettings(ex.equipment, ex.tools).length && !missingSettings(ex.equipment, primary.tools).length &&
      differentSettings(ex.equipment, ex.tools, primary.tools).length)
    issues.push({status:'conflict',message:'운동에 적힌 설정과 선택한 장비 규격이 다릅니다.'});
  return issues;
}
