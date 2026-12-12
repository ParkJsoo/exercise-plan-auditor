import { cane, caneConflict, pool, dome, facility, facilityChoices, facilityConflict } from './facility';
import { anchor, excludedMount, suspension, suspensionGear, suspensionMention } from './suspension';
import { siteRule } from './sideDose';
import { communityTool } from './communityTools';
import { everyday, supportFor } from './everyday';
import { createEntryId } from './entryId';
import { differentSettings, missingSettings, settingsFor, setupLabel, unresolved, type ToolSettings } from './tools';
import { validDate } from './dates';

export type Stock = {
  id: string; equipment: string; tools?: ToolSettings;
  count: number | null; kg?: number | null; detail?: string;
  access: 'available' | 'pending' | 'received' | 'absent' | 'unknown';
  start?: string; end?: string; preferred?: boolean;
};
export type Place = { id: string; name: string; items: Stock[]; complete: boolean };
export type Inventory = { places: Place[]; weekly: string[] };
// Capture the requested specification independently of later changes to the stock list.
export type Requirement = Pick<Stock, 'equipment' | 'tools' | 'kg' | 'detail'> & { itemId: string; quantity: number | null };
type Check = 'unknown'|'yes'|'no';
export type Allocation = { other?: Requirement; conditions?: {site?:{id:string;name:string;date:string};cardId:string; checks:Check[]; grip?:string}; primary?: Requirement; support?: Requirement };
// Keep an entered grip when completing other fields for the same strap and side.
export function resetStrapChecks(use?:Allocation):Allocation['conditions'] {
  const current=use?.conditions;
  return current?.cardId==='strap-leg' && current.grip ? {...current,checks:[]} : undefined;
}
export type StockIssue = { status: 'unknown' | 'conflict'; message: string; target?: 'other'|'conditions'|'strapGrip'|'grip'|'allocation'|'support'|'quantity'|'supportQuantity' };
type Window = { date: string; until?: string };
export const perUnit = (name: string) => ['무반발 슬램볼', '덤벨', '케틀벨', '물병', '발목 중량 커프', '손목 중량 커프'].includes(name);
export function stock(equipment: string, tools?: ToolSettings): Stock {
  return { id: createEntryId(), equipment, tools: settingsFor(equipment, tools), count: null, access: 'available' };
}
export function startInventory(member: {equipment: string[]; tools?: ToolSettings}): Inventory {
  const items = member.equipment.filter(name => name !== '맨몸').map(name => stock(name, member.tools));
  return { places: [{id: createEntryId(), name: '기본 장소', items, complete: false}], weekly: [] };
}
export function placeAt(book: Inventory, id?: string): Place | undefined {
  return id === undefined ? book.places[0] : book.places.find(p => p.id === id);
}
export function placeIssue(book: Inventory, place?: Place): StockIssue | undefined {
  if (!place || unresolved(place.name)) return unknown('운동 장소를 확인하세요.');
  if (book.places.some(p => p !== place && p.name.trim() === place.name.trim())) return conflict('장소 이름이 겹칩니다. 구분할 이름을 입력하세요.');
}
const unknown = (message: string): StockIssue => ({status: 'unknown', message});
const conflict = (message: string): StockIssue => ({status: 'conflict', message});
export function noAnchor(value?: string) {
  return /^(?:고정(?:점|위치|장치|방법)?|앵커)?(?:없음|없다|불가|사용불가|미사용|무고정|없어요|없습니다|none)$/i.test((value ?? '').replace(/[\s.!]/g, ''));
}
export const loan = (item: Stock) => ['pending','received','absent'].includes(item.access);
const whole = (n: number | null) => n !== null && Number.isSafeInteger(n) && n > 0;
export function availability(item: Stock, period: Window, cardId = ''): StockIssue[] {
  const issues: StockIssue[] = [];
  if (item.access === 'unknown') issues.push(unknown('사용 가능 여부를 확인하세요.'));
  if (item.access === 'pending') issues.push(unknown('대여품 수령 여부를 확인하세요.'));
  if (item.access === 'absent') issues.push(conflict('대여품을 수령하지 않았습니다.'));
  if (loan(item)) {
    const {start, end} = item;
    const first = start && validDate(start) ? start : null;
    const last = end && validDate(end) ? end : null;
    if (!first || !last) issues.push(unknown('사용 시작일과 마지막 사용 가능일을 확인하세요.'));
    if (first && last && first > last) issues.push(conflict('대여 사용 기간이 거꾸로 입력됐습니다.'));
    const dates = [period.date, ...(period.until === undefined ? [] : [period.until])];
    if (!dates.every(validDate)) issues.push(unknown('사용할 날짜를 확인하세요.'));
    else if (period.until && period.until < period.date) issues.push(conflict('사용 종료일이 시작일보다 빠릅니다.'));
    if (dates.some(d => validDate(d) && ((first && d < first) || (last && d > last))))
      issues.push(conflict('사용 가능 기간은 ' + (first || '미확인') + ' ~ ' + (last || '미확인') + '입니다.'));
  }
  if (missingSettings(item.equipment, item.tools).length) issues.push(unknown('보유 장비의 규격과 설정을 확인하세요.'));
  if(item.equipment===cane && (item.count!==1 || loan(item) || noAnchor(item.tools?.caneMark) ||
      facilityConflict('cane',item.tools?.caneMark) || caneConflict('cane',item.tools?.caneHand,[item.detail,item.tools?.caneMark])))
    issues.push((item.count==null?unknown:conflict)('개인에게 맞춘 한점 지팡이 한 개의 표식·높이·사용 측을 확인하세요. 공유·대여는 지원하지 않습니다.'));
  if(item.equipment===pool && (noAnchor(item.tools?.poolLane) || facilityConflict('water',item.tools?.poolLane)))
    issues.push(conflict('전 구간에 난간이 있는 시설 풀의 지정 구간을 확인하세요.'));
  if (item.equipment===dome && (item.tools?.domeModel && item.tools.domeModel!==facilityChoices.domeModel[0] ||
      item.tools?.surface && item.tools.surface!==facilityChoices.surface[0]))
    issues.push(conflict('BOSU Pro의 돔이 위로 향한 경우만 서기를 지원합니다.'));
  if (suspensionGear(item.equipment)) {
    const settings=item.tools;
    const excluded=[item.detail,settings?.trainerModel,settings?.anchorSite,settings?.anchorRecord]
      .some(value=>value && excludedMount(value));
    if (excluded) issues.push(conflict('실내 시설 전용 고정점만 지원합니다. 모델과 규격, 고정점 및 점검 근거를 대조하세요.'));
    if (item.equipment===anchor && (noAnchor(settings?.anchorSite) || noAnchor(settings?.anchorRecord) ||
        /미점검|미설치|점검불가|점검안함|기록없|근거없|점검하지않|점검예정|점검미확인/.test(settings?.anchorRecord?.replace(/\s/g,'')??'')))
      issues.push(conflict('시설 전용 고정점과 설치 점검 근거를 확인하세요. 문·임시 고정은 지원하지 않습니다.'));
    if (item.equipment!==anchor && noAnchor(settings?.trainerModel))
      issues.push(conflict('시설에서 사용할 수 있는 제품 모델이 필요합니다.'));
  }
  if (cardId === 'band-row' && item.equipment === '밴드' && noAnchor(item.tools?.bandAnchor)) issues.push(conflict('밴드 로우에 필요한 고정점이 없습니다.'));
  if (perUnit(item.equipment) && !(Number.isFinite(item.kg) && item.kg! > 0)) issues.push(unknown('개당 무게(kg)를 확인하세요.'));
  if (item.count !== null && !whole(item.count)) issues.push(conflict('보유 수량은 양의 정수여야 합니다.'));
  return issues;
}
export function requirement(item: Stock, quantity: number | null = null): Requirement {
  const {id, equipment, tools, kg, detail} = item;
  return {itemId: id, equipment, tools: settingsFor(equipment, tools), kg, detail, quantity};
}
export function spec(item: Pick<Stock,'equipment'|'kg'|'detail'|'tools'>) {
  return [setupLabel(item.equipment, item.tools), perUnit(item.equipment) && item.kg ? '개당 ' + item.kg + ' kg' : '', item.detail].filter(Boolean).join(' · ');
}
export function allocationLabel(use?: Allocation) {
  const label = [use?.primary, use?.support, use?.other].map((r,i) => r && [
    i===1 ? (r.equipment===anchor ? '전용 고정점' : '함께 사용 ' + r.equipment) : use?.other ? (i===0?'왼팔':'오른팔') : '', spec(r), r.quantity != null ? r.quantity + (r.equipment==='벽' && use?.conditions?.cardId==='front-wall-raise' ? '면' : '개') : '',
  ].filter(Boolean).join(' · ')).filter(Boolean).join(' / ');
  if (use?.conditions?.cardId==='strap-leg' && use.conditions.grip)
    return label+' · 잡는 위치 '+use.conditions.grip;
  const grip = use?.conditions?.cardId==='flat-pull-apart' && use.conditions.grip;
  return grip ? label + ' · 손 간격 ' + grip : label;
}
export function allocateCard(place: Place, period: Window, cardId: string): Allocation {
  const card = everyday(cardId)!;
  if (card.equipment==='맨몸') return {};
  const primary = pickStock(place, period, card.equipment);
  const name = supportFor(cardId);
  const support = name && pickStock(place, period, name);
  return {primary:primary ? requirement(primary,card.units) : undefined, support:support ? requirement(support,1) : undefined};
}
export function siteEquipmentReady(use:Allocation|undefined,cardId:string,place:Place) {
  const card=everyday(cardId);
  if (!suspension(card?.sideType) && !facility(card?.sideType)) return true;
  const assignedItems=card?.support?[use?.primary,use?.support]:[use?.primary];
  return assignedItems.every(assigned=>{
    const item=place.items.find(i=>i.id===assigned?.itemId);
    return item && assigned && item.equipment===assigned.equipment && item.detail===assigned.detail &&
      !differentSettings(item.equipment,assigned.tools,item.tools).length;
  });
}
// A change of venue or session day requires a fresh check of space and supervision.
export function currentChecks(use:Allocation|undefined,cardId:string,place:Place,date:string) {
  const answers=use?.conditions;
  if (answers?.cardId!==cardId) return;
  if (!siteRule(everyday(cardId)?.sideType)) return answers;
  if (!siteEquipmentReady(use,cardId,place)) return;
  const site=answers.site;
  if (site && site.id===place.id && site.name===place.name && site.date===date) return answers;
}
function movementIssues(place: Place, date:string, equipment: string, cardId: string, use?: Allocation): StockIssue[] {
  const card = everyday(cardId);
  if (!card) return [];
  const issues: StockIssue[] = [];
  if (equipment !== card.equipment) issues.push(conflict(card.name + '에 필요한 장비는 ' + card.equipment + '입니다.'));
  if (card.equipment==='맨몸' && use?.primary) issues.push(conflict('맨몸 점프에 주 장비를 배정할 수 없습니다.'));
  if (use?.primary && use.primary.quantity !== card.units)
    issues.push({...((use.primary.quantity == null ? unknown : conflict)(card.name + '에 필요한 수량은 ' + card.units + '개입니다.')),target:'quantity'});
  const support = supportFor(cardId);
  if (support && !use?.support) {
    const unavailable = place.complete && !place.items.some(i=>i.equipment===support);
    issues.push({target:'support',status:unavailable?'conflict':'unknown',message:'같은 장소의 지지물을 선택하세요 · '+support});
  }
  if (use?.support) {
    if (!support || use.support.equipment!==support) issues.push({...conflict('이 동작의 지지물 조건과 다릅니다.'),target:'support'});
    else if (use.support.quantity!==1) issues.push({...conflict(support+' 1개가 필요합니다.'),target:'supportQuantity'});
  }
  if (!siteEquipmentReady(use,cardId,place)) return issues;
  const answers = currentChecks(use,card.id,place,date);
  const missing = card.checks.filter((_,i)=>!answers || !['yes','no'].includes(answers.checks[i]));
  const blocked = card.checks.filter((_,i)=>answers?.checks[i]==='no');
  if (blocked.length) issues.push({...conflict('수행 불가 · '+blocked.join(' / ')),target:'conditions'});
  if (missing.length) issues.push({...unknown('수행 조건 확인 · '+missing.join(' / ')),target:'conditions'});
  if (card.id==='strap-leg' && (unresolved(answers?.grip ?? '') || noAnchor(answers?.grip)))
    issues.push({...unknown('스트랩 양쪽을 잡을 위치를 확인하세요.'),target:'strapGrip'});
  if (card.id==='flat-pull-apart' && unresolved(answers?.grip ?? ''))
    issues.push({...unknown('평밴드를 잡을 양손 간격을 확인하세요.'),target:'grip'});
  return issues;
}
export function stockIssues(place: Place, period: Window, equipment: string, use?: Allocation, cardId = '', twoArms = false): StockIssue[] {
  const issues = movementIssues(place,period.date,equipment,cardId,use);
  const type=everyday(cardId)?.sideType;
  if(type==='cane' && facilityConflict(type,place.name)) issues.push(conflict('실내 직선 통로가 있는 장소를 선택하세요.'));
  if(type==='water' && facilityConflict(type,place.name)) issues.push(conflict('지정된 실내 풀에서만 수중 걷기를 지원합니다. 장소를 다시 확인하세요.'));
  for(const target of ['allocation','support'] as const){
    const row=target==='allocation'?use?.primary:use?.support;
    const problem=facilityConflict(type,row?.equipment) || facilityConflict(type,row?.detail);
    if(problem) issues.push({...conflict(problem),target});
  }
  if (suspension(everyday(cardId)?.sideType)) {
    if (excludedMount(place.name)) issues.push(conflict('서스펜션은 실내 시설 전용 고정점에서만 지원합니다. 운동 장소를 확인하세요.'));
  } else {
    const problem=conflict('서스펜션 장비는 해당 운동 카드에서만 사용할 수 있습니다.');
    if (suspensionMention(equipment) || suspensionMention(use?.primary?.equipment??'') || suspensionMention(use?.primary?.detail??''))
      issues.push({...problem,target:'allocation'});
    if (suspensionMention(use?.support?.equipment??'') || suspensionMention(use?.support?.detail??'')) issues.push({...problem,target:'support'});
  }
  if (cardId==='bench-row' && twoArms) {
    if (!use?.other) issues.push({...unknown('오른팔에 사용할 덤벨을 선택하세요.'),target:'other'});
    else {
      if (use.other.quantity!==1) issues.push({...conflict('오른팔에는 덤벨 1개를 배정하세요.'),target:'other'});
      for (const problem of stockIssues(place,period,'덤벨',{primary:use.other}))
        issues.push({...problem,target:'other',message:'오른팔 · '+problem.message});
    }
  } else if (use?.other) issues.push(conflict('수행 방식과 덤벨 배정이 다릅니다. 수행할 쪽을 다시 선택하세요.'));
  if (equipment !== '맨몸' && !use?.primary) {
    if (!place.items.some(x => x.equipment === equipment) && place.complete) issues.push(conflict('이 장소에서 사용할 수 없는 장비입니다.'));
    else issues.push(unknown('이 장소에서 사용할 장비와 규격을 선택하세요.'));
  }
  if (use?.primary && use.primary.equipment !== equipment) issues.push(conflict('선택한 장비가 필요한 종류와 다릅니다.'));
  if (use?.primary && use.primary.itemId === use.support?.itemId) issues.push({...conflict('같은 항목을 두 번 배정했습니다. 사용 수량을 수정하세요.'),target:'support'});
  for (const r of [use?.primary, use?.support]) {
    if (!r) continue;
    const target = r === use?.primary ? 'allocation' as const : 'support' as const;
    const quantity = r === use?.primary ? 'quantity' as const : 'supportQuantity' as const;
    const item = place.items.find(i => i.id === r.itemId);
    if (!item) { issues.push({...conflict(r.equipment + ' 항목이 이 장소에 없습니다. 다시 선택하세요.'),target}); continue; }
    const problems = availability(item, period, r === use?.primary ? cardId : '');
    const missing = [...missingSettings(r.equipment, r.tools), ...missingSettings(item.equipment, item.tools)];
    const differences = differentSettings(r.equipment, r.tools, item.tools);
    const knownKg = (v: number | null | undefined) => v != null && v > 0 && Number.isFinite(v);
    if (item.equipment !== r.equipment || differences.some(k => !missing.includes(k)) ||
        (r.kg !== item.kg && knownKg(r.kg) && knownKg(item.kg)) ||
        (r.detail !== item.detail && r.detail?.trim() && item.detail?.trim()))
      problems.push(conflict('보유 규격이 바뀌었습니다. 사용할 규격을 다시 선택하세요.'));
    else if (differences.length || r.kg !== item.kg || r.detail !== item.detail)
      problems.push(unknown('사용할 규격을 확인하고 다시 선택하세요.'));
    if (r.quantity !== null || perUnit(r.equipment)) {
      if (!whole(r.quantity) || item.count === null) problems.push({...unknown('사용 수량과 보유 수량을 양의 정수로 확인하세요.'),target:quantity});
      else if (r.quantity! > item.count) problems.push({...conflict('필요한 ' + r.quantity + '개 중 ' + item.count + '개만 있습니다.'),target:quantity});
    }
    issues.push(...problems.map(p => ({target,...p, message: r.equipment + ' · ' + p.message})));
  }
  if (cardId === 'wall-push' && use?.support?.equipment !== '벽') {
    const missing = place.complete && !place.items.some(i=>i.equipment==='벽');
    issues.push({target:'support',status:missing?'conflict':'unknown',message:'벽 밀기에 필요한 벽을 함께 쓰는 지지물로 선택하세요.'});
  }
  return issues;
}
// Only an unambiguous available row or an explicit preference may seed a draft.
export function pickStock(place: Place, period: Window, name: string, prescribed?: ToolSettings, cardId = '') {
  const rows = place.items.filter(item => item.equipment === name);
  const preferred = !communityTool(name) && !prescribed && rows.some(item=>item.preferred);
  const matches = rows.filter(item => (!preferred || item.preferred) &&
    (!prescribed || !differentSettings(name, prescribed, item.tools).length) && !availability(item, period, cardId).length);
  if (matches.length === 1) return matches[0];
  if (communityTool(name)) return undefined;
  const chosen = matches.filter(i => i.preferred);
  return chosen.length === 1 ? chosen[0] : undefined;
}
