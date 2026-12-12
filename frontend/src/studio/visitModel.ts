import { tugDoseFields, tugMention, tugNotice } from './assessment';
import { assistanceConflict, assistanceMessage, caneConflict, facilityAlternative, outsideDepth, facilityConflict, facilityLimit } from './facility';
import { ambiguousVariant, sideMovement } from './sideMovement';
import { impactVariant, impactCorrection, impactLimit, impactMismatch } from './impact';
import { excludedMount, suspension, suspensionLimit, suspensionMismatch, suspensionMention } from './suspension';
import { checkExecution, siteRule, type SideDose } from './sideDose';
import { comparable, everyday, movementName } from './everyday';
import { visitPlaceId, visitDependencies, visitStockIssues } from './visitEquipment';
import { allocateCard, loan, pickStock, placeAt, requirement, allocationLabel } from './inventory';
import { sessionEnvironment } from './sessionEquipment';
import type { Requirement, Allocation } from './inventory';
import { differentSettings, missingSettings, setupLabel, toolKeys, unresolved } from './tools';
import { createEntryId } from './entryId';
import { ambiguousIntensity, blankMember, CARDS, seoulDate, validDate, factReady, type Member } from './model';
import type { BodyMeasurement } from './BodyInput';

export const VISIT_POLICY = 'single-visit-2026-12-13.18';
export type VisitCheckType = 'question' | 'measurement' | 'environment';
export type VisitAction = {
  sideDose?:SideDose;
  backup?: Requirement | null; placeId?: string; allocation?: Allocation; useFrom?: string; useUntil?: string;
  checkType?: VisitCheckType;
  id: string; kind: 'exercise' | 'check'; status: 'candidate' | 'selected' | 'held' | 'declined'; recurrence: 'once' | 'repeat';
  purpose: string; title: string; rationale: string; when: string; where: string; method: string; amount: string; intensity: string;
  rest: string; alternative: string; adjustment: string; fieldCheck: string; holdReason: string; equipment: string; minutes: number | null; cardId: string;
};
export type VisitDraft = {
  id: string; revision: number; date: string; reason: string; question: string; summary: string; nextCheck: string;
  teachBack: string; professional: string; organization: string; member: Member; body: BodyMeasurement | null; bodyRevision: number;
  publicFacts?: string; selectedMetrics: string[]; place: string; preference: string; actions: VisitAction[]; handoff: { active: boolean; procedure: string; record: string };
};
export type VisitFinding = { status: 'unknown' | 'conflict' | 'unsupported' | 'held' | 'clear'; blocking: boolean; title: string; detail: string; actionId?: string };
export type VisitReview = { key: string; policyVersion: string; reviewedAt: string; findings: VisitFinding[] };
export type VisitFinal = {
  id: string; visitId: string; revision: number; kind: 'practice' | 'explanation'; confirmedAt: string; policyVersion: string;
  draft: VisitDraft; review: VisitReview; selected: VisitAction[]; held: VisitAction[]; body: BodyMeasurement | null;
};
export type VisitAlternativeRequest = { useFrom?: string; useUntil?: string; objective: 'time' | 'equipment' | 'preference'; targetMinutes?: number; cardId?: string; equipment?: string };
export type VisitAlternative = { baseKey: string; actionId: string; title: string; changed: string; preserved: string; check: string; action: VisitAction };
const copy = <T>(value: T): T => structuredClone(value);
const nonblank = (value: string) => !!value.trim();
export function newVisit(date: string, context?: { member?: Member; body?: BodyMeasurement | null; bodyRevision?: number }): VisitDraft {
  return { id: createEntryId(), revision: 1, date, reason: '', question: '', summary: '', nextCheck: '', teachBack: '', professional: '', organization: '',
    member: copy(context?.member ?? blankMember()), body: copy(context?.body ?? null), bodyRevision: context?.bodyRevision ?? 0,
    publicFacts: '', selectedMetrics: [], place: '', preference: '', actions: [], handoff: { active: false, procedure: '', record: '' } };
}
export function createVisitAction(kind: VisitAction['kind']): VisitAction {
  return { id: createEntryId(), kind, status: 'candidate', recurrence: kind === 'check' ? 'once' : 'repeat', purpose: '', title: '', rationale: '',
    when: '', where: '', method: '', amount: '', intensity: '', rest: '', alternative: '', adjustment: '', fieldCheck: '', holdReason: '', equipment: '', minutes: null, cardId: '' };
}
type CheckText = Pick<VisitAction, 'title' | 'purpose' | 'when' | 'where' | 'method' | 'alternative' | 'adjustment'>;
/** A selected non-exercise action has a closed, visitor-facing instruction set. Custom notes are draft/held only. */
export const VISIT_CHECK_TEMPLATES: Readonly<Record<VisitCheckType, Readonly<CheckText>>> = Object.freeze({
  question: Object.freeze({ title:'상담 질문을 담당자에게 확인하기', purpose:'질문 확인', when:'상담 중 한 번', where:'상담 현장', method:'궁금한 점을 담당자에게 묻고 알 수 있는 점과 더 확인할 점을 구분합니다.', alternative:'현장에서 답을 확인할 수 없으면 질문을 적어 두고 확인할 담당자를 정합니다.', adjustment:'답을 듣기 전에는 확인하지 않은 운동을 시작하지 않습니다.' }),
  measurement: Object.freeze({ title:'측정 조건을 원본과 대조하기', purpose:'측정 기록 확인', when:'상담 중 한 번', where:'결과지를 대조할 수 있는 곳', method:'기록의 측정일·지표 이름·단위·측정 조건을 확인합니다. 불분명한 값은 사용하지 않습니다.', alternative:'원본이 없다면 추정하지 않고 확인할 항목만 적어 둡니다.', adjustment:'서로 다른 날짜나 조건을 한 번의 측정으로 합치지 않습니다.' }),
  environment: Object.freeze({ title:'사용할 수 있는 장소·장비 확인하기', purpose:'실천 여건 확인', when:'실천을 정하기 전 한 번', where:'상담 현장 또는 이용하려는 시설', method:'이용할 수 있는 장소와 장비, 가능한 시간을 확인해 적어 둡니다. 이 행동은 운동 실행 지시가 아닙니다.', alternative:'직접 확인하기 어렵다면 시설 담당자에게 이용 조건을 문의합니다.', adjustment:'여건을 확인하기 전에는 해당 장비를 사용하는 운동을 정하지 않습니다.' }),
});
export function setVisitCheckType(action: VisitAction, type: VisitCheckType): VisitAction {
  const template = VISIT_CHECK_TEMPLATES[type];
  if (action.kind !== 'check' || !template) throw new Error('단발 확인 행동의 안내 유형을 선택하세요.');
  return { ...createVisitAction('check'), ...template, id: action.id, checkType: type, rationale:action.rationale };
}
export function editVisit(draft: VisitDraft, update: (next: VisitDraft) => void): VisitDraft {
  const next = copy(draft); update(next); next.id = draft.id; next.revision = draft.revision + 1;
  for (const action of next.actions) {
    if (action.kind !== 'exercise') continue;
    const before = draft.actions.find(a=>a.id===action.id);
    const type=everyday(action.cardId,action.title)?.sideType;
    const site=siteRule(type);
    const siteChanged=site && before && (
      checkExecution(type) && (before.intensity!==action.intensity || before.method!==action.method) ||
      before.when!==action.when || before.where!==action.where ||
      before.recurrence!==action.recurrence || before.useFrom!==action.useFrom || before.useUntil!==action.useUntil || draft.date!==next.date);
    if (siteChanged && action.allocation) action.allocation.conditions=undefined;
    const changed = before && (draft.member.inventory || next.member.inventory) &&
      visitDependencies(draft,before)!==visitDependencies(next,action);
    const limitChanged = before && draft.member.trainingProfile?.maxAerobicMinutes !== next.member.trainingProfile?.maxAerobicMinutes &&
      (visitAerobicLimit(draft,before) || visitAerobicLimit(next,action));
    if (limitChanged || siteChanged || changed || differentSettings(action.equipment, draft.member.tools, next.member.tools).length ||
        (draft.member.equipment.includes(action.equipment) && !next.member.equipment.includes(action.equipment))) {
      action.fieldCheck = '';
      if (action.status === 'selected') action.status = 'candidate';
    }
  }
  return next;
}
export const visitKey = (draft: VisitDraft) => JSON.stringify({ policy: VISIT_POLICY, draft });
export const visitReviewCurrent = (review: VisitReview | null, draft: VisitDraft) => review !== null && review.policyVersion === VISIT_POLICY && review.key === visitKey(draft);
type Issue = { status: 'unknown' | 'conflict' | 'unsupported'; detail: string };
const issue = (status: Issue['status'], detail: string): Issue => ({ status, detail });
function exerciseGate(draft: VisitDraft, today=seoulDate()): Issue | null {
  const m = draft.member;
  if (draft.handoff.active) return issue('conflict', '현장 담당자가 인계 상태를 기록했습니다. 일반 운동 실행을 확정하지 않습니다.');
  if (m.rehab?.status === 'conflict') return issue('conflict', '재활 정보가 상충합니다. 담당자 지시를 확인할 행동으로 보류하세요.');
  if (m.rehab !== null || m.goal === 'rehab') return issue('unsupported', '재활 허용표·단계의 적용 판단은 이 상담의 운동 제안 범위 밖입니다. 담당자 지시를 확인할 행동으로 보류하세요.');
  if (!Number.isInteger(m.age) || m.age === null || m.age < 0 || m.age > 120) return issue('unknown', '일반 성인 적용 범위를 확인하세요.');
  if (m.age < 18) return issue('unsupported', '청소년·아동의 구체 운동 행동은 현재 상담 지원 범위 밖입니다.');
  if ([m.information,m.health,m.restrictions].some(f => f.status === 'conflict')) return issue('conflict', '방문자의 출처 간 상충을 확인한 뒤 행동을 다시 검토하세요.');
  if (!factReady(m.information,false,today) || unresolved(m.experience) || unresolved(m.activity)) return issue('unknown', '활동·경험과 출처·확인일을 확인하세요.');
  if (!factReady(m.health,true,today) || !factReady(m.restrictions,true,today)) return issue('unknown', '현재 불편과 제한의 상태, 출처와 오늘까지의 실제 확인일을 확인하세요.');
  if (m.restrictions.status==='not_applicable' && m.restrictions.value.trim())
    return issue('conflict','제한 없음과 기록된 내용이 함께 있습니다. 운동 제한의 내용과 출처를 대조하세요.');
  if (m.restrictions.status === 'confirmed') return issue('unsupported', '서술형 제한을 자동 해석할 수 없습니다. 허용 범위를 확인할 때까지 구체 운동을 보류하세요.');
  return null;
}
function cardSuggestion(draft: VisitDraft, cardId: string, prior?:VisitAction): VisitAction {
  const card = CARDS.find(c => c.id === cardId)!;
  const site = draft.member.inventory && placeAt(draft.member.inventory,visitPlaceId(draft,prior));
  const period = {date:prior?.useFrom || seoulDate(),until:prior?.useUntil};
  const item = site && pickStock(site, period,card.id==='wall-push'?'벽':card.equipment,undefined,card.id);
  const allocation = site && everyday(cardId) ? allocateCard(site,period,cardId) :
    item && (card.id==='wall-push'?{support:requirement(item)}:{primary:requirement(item)});
  const borrowed = site?.items.some(i=>loan(i) && (i.id===allocation?.primary?.itemId || i.id===allocation?.support?.itemId));
  return { ...createVisitAction('exercise'), placeId:visitPlaceId(draft,prior), allocation,
    ...(borrowed?{useFrom:prior?.useFrom,useUntil:prior?.useUntil}:{}), cardId: card.id, title: card.name, purpose: card.purpose, equipment: card.equipment,
    rationale: `방문 이유 ‘${draft.reason}’에 대해 ${site?.name || draft.place || '현장'}의 장비와 여건을 확인할 후보입니다.`, where: draft.member.inventory ? '' : draft.place,
    method: card.instructions, adjustment: '새로운 불편이나 예상과 다른 반응이 있으면 해당 행동을 멈추고 현장 담당자에게 확인합니다.' };
}
export function suggestVisitActions(draft: VisitDraft): VisitAction[] {
  if (draft.handoff.active || !nonblank(draft.reason) || !nonblank(draft.question)) return [];
  const check = setVisitCheckType(createVisitAction('check'), 'question');
  check.rationale = `오늘의 질문을 담당자와 확인할 후보입니다. 방문 이유: ${draft.reason}`;
  if (exerciseGate(draft)) return [check];
  const preferred = draft.member.goal === 'strength' || draft.member.goal === 'hypertrophy' ? 'squat' : 'walk';
  const env = sessionEnvironment(draft.member,{date:seoulDate(),placeId:visitPlaceId(draft)});
  const alternate = preferred === 'walk' ? (env.equipment.includes('자전거') ? 'cycle' : 'squat') : (env.equipment.includes('의자') ? 'chair-squat' : 'wall-push');
  return [check, cardSuggestion(draft, preferred), ...(
    alternate==='wall-push' && draft.member.inventory && !env.equipment.includes('벽') ? [] : [cardSuggestion(draft, alternate)])];
}
function selectedBody(draft: VisitDraft): BodyMeasurement | null {
  if (!draft.body || !draft.selectedMetrics.length) return null;
  const result = copy(draft.body); result.values = result.values.filter(v => draft.selectedMetrics.includes(v.metric)); return result;
}
function selectedBodyValid(body: BodyMeasurement | null, metrics: string[]): boolean {
  if (!metrics.length) return true;
  if (!body || !validDate(body.measuredOn) || !body.confirmedBy.trim() || !Number.isFinite(Date.parse(body.confirmedAt)) ||
    !body.conditions.trim() || new Set(metrics).size !== metrics.length) return false;
  const units: Record<string, string[]> = { height: ['cm','in'], weight: ['kg','lb'], skeletalMuscle: ['kg','lb'], fatMass: ['kg','lb'], fatPercent: ['%'] };
  return metrics.every(metric => {
    const rows = body.values.filter(row => row.metric === metric);
    return rows.length === 1 && !!units[metric]?.includes(rows[0].unit) && Number.isFinite(rows[0].value) && rows[0].value > 0 && (metric !== 'fatPercent' || rows[0].value <= 100);
  });
}
function statedMinutes(text: string): number | null {
  // A single, explicit total only; multiple segments/ranges/other time units need field confirmation.
  if (/(?:\d\s*(?:~|–|—|-|초|시간)|\d\s*(?:에서|부터)\s*\d)/.test(text)) return null;
  const hits = [...text.matchAll(/(\d+(?:\.\d+)?)\s*분/g)];
  return hits.length === 1 ? Number(hits[0][1]) : null;
}
// A visit records elapsed time including breaks. Never subtract an assumed rest interval.
export function visitAerobicLimit(draft: VisitDraft, action: VisitAction): { hint: string; problem?: Issue } | null {
  const limit = draft.member.trainingProfile?.maxAerobicMinutes;
  if (limit == null || action.kind !== 'exercise') return null;
  const card = CARDS.find(c => c.id === action.cardId) ?? CARDS.find(c => movementName(c.name) === movementName(action.title));
  if (card && card.kind !== 'aerobic') return null;
  if (!card && !/걷기|보행|자전거|유산소|조깅|달리기/.test(action.title + action.purpose)) {
    const hint = '회당 유산소 상한이 있습니다. 운동 카드를 연결해 해당 여부를 확인하거나 행동을 보류하세요.';
    return { hint, problem: issue('unknown', hint) };
  }
  if (!factReady(draft.member.information) || draft.member.information.confirmedAt > seoulDate() ||
      !Number.isFinite(limit) || limit <= 0 || limit > 240) {
    const hint = '정보·측정에서 회당 유산소 상한과 활동·실천 여건을 다시 확인하세요.';
    return { hint, problem: issue(draft.member.information.status === 'conflict' ? 'conflict' : 'unknown', hint) };
  }
  const hint = `확인한 회당 유산소 상한 ${limit}분. 상담에서는 휴식 포함 총시간을 상한 이내로 적어 주세요.`;
  const noBreak = /^(?:휴식\s*)?(?:없음|없이|0\s*분|쉬지 않음|무휴식)$/.test(action.rest.trim());
  for (const field of [action.method, action.amount, action.rest]) {
    // A stale interval can remain in the instructions after only the elapsed time was edited.
    for (const match of field.matchAll(/\d+(?:\.\d+)?\s*(?:시간|분|초)(?:\s*\d+(?:\.\d+)?\s*(?:시간|분|초))*/g)) {
      const parts = [...match[0].matchAll(/(\d+(?:\.\d+)?)\s*(시간|분|초)/g)];
      const minutes = parts.reduce((sum,[,value,unit]) =>
        sum + Number(value) * (unit === '시간' ? 3600 : unit === '초' ? 1 : 60), 0) / 60;
      const overTotal = action.minutes != null && minutes > action.minutes;
      if (!overTotal && minutes <= limit) continue;
      if (/금지|않|이상|초과|미만|피하|피해|말고|중단|\d\s*시\s*\d/.test(field))
        return { hint, problem: issue('unknown', `${match[0]}이 실행량인지 제한인지 불명확합니다. 실행할 시간만 적고 제한은 조절·중단 방법에 적어 주세요.`) };
      const continuous = noBreak || /연속(?:으로)?\s*$/.test(field.slice(0,match.index)) ||
        /^\s*(?:간|동안)?\s*연속/.test(field.slice(match.index + match[0].length));
      if (!overTotal && !continuous) continue;
      const boundary = continuous && minutes > limit ? `회당 유산소 상한 ${limit}분` : `총시간 ${action.minutes}분`;
      return { hint, problem: issue('conflict', `안내에 적은 ${match[0]}이 ${boundary}을 넘습니다. 시작 방법·실행량·휴식을 수정하거나 보류하세요.`) };
    }
  }
  if (action.minutes == null || !Number.isFinite(action.minutes) || action.minutes <= 0)
    return { hint, problem: issue('unknown', hint) };
  if (action.minutes > limit) {
    if (noBreak)
      return { hint, problem: issue('conflict', `휴식 없는 ${action.minutes}분이 회당 유산소 상한 ${limit}분을 넘습니다. 소요 시간을 줄이거나 행동을 보류하세요.`) };
    return { hint, problem: issue('unknown', `휴식 포함 총 ${action.minutes}분 중 실제 유산소 시간이 상한 ${limit}분 이내인지 알 수 없습니다. 총시간을 줄이거나 행동을 보류하세요.`) };
  }
  return { hint };
}
function exerciseIssues(draft: VisitDraft, action: VisitAction, today: string): Issue[] {
  const issues: Issue[] = [], gate = exerciseGate(draft,today); if (gate) issues.push(gate);
  const type=everyday(action.cardId,action.title)?.sideType;
  if([action.title,action.purpose,action.when,action.where,action.method,action.amount,action.alternative,
    action.equipment,action.intensity,action.rest,action.adjustment,action.fieldCheck,
    ...tugDoseFields.map(k=>action.sideDose?.[k] ?? '')].some(tugMention))
    issues.push(issue('unsupported',tugNotice));
  const variant=!type && ambiguousVariant(action.title);
  if (variant)
    issues.push(issue('unsupported',facilityLimit(variant) || (variant==='unsupported-suspension'?suspensionLimit:variant==='unsupported-impact'?impactLimit:'동작 구분 필요. 운동 카드를 선택하거나 자세와 지지물이 드러나도록 행동 이름을 수정하세요.')));
  if(type==='cane' && assistanceConflict(action.sideDose,action.method)) issues.push(issue('conflict',assistanceMessage));
  const depthIssue=outsideDepth(type,action.sideDose,action.allocation?.primary?.tools?.depthCm);
  if(depthIssue) issues.push(issue('conflict',depthIssue));
  const values=[type==='water'||type==='cane'?action.where:'',action.method,action.amount,action.equipment,action.sideDose?.position,action.sideDose?.accessPlan,action.sideDose?.gait,action.sideDose?.companion];
  const mismatch=values.map(value=>facilityConflict(type,value)).find(Boolean) || caneConflict(type,action.allocation?.primary?.tools?.caneHand,[...values,action.alternative]);
  if(mismatch) issues.push(issue('unsupported',mismatch));
  if(facilityAlternative(type,action.alternative)) issues.push(issue('unsupported','현장 확인이 필요한 운동은 대안 문구 대신 별도 운동 행동으로 추가하세요.'));
  if (suspension(type) && excludedMount(action.where)) issues.push(issue('unsupported',suspensionLimit));
  if (suspensionMention(action.alternative) || suspensionMention(action.backup?.equipment??''))
    issues.push(issue('unsupported','서스펜션은 별도 운동 행동으로 추가해 장비와 전용 고정점을 확인하세요.'));
  if ([action.method,action.amount,action.equipment,action.sideDose?.position,action.sideDose?.strapMark,action.sideDose?.reach]
      .some(value=>value && suspensionMismatch(type,value))) issues.push(issue('unsupported',suspensionLimit));
  if (impactVariant(action.alternative))
    issues.push(issue('unsupported','여건별 대안에 점프·투척을 넣을 수 없습니다. 지원하는 동작은 별도 운동 행동으로 추가해 현장 조건을 확인하세요.'));
  if ([action.method,action.amount,action.sideDose?.position].some(value=>value && impactMismatch(type,value)))
    issues.push(issue('unsupported',impactCorrection));
  if (type) {
    const info=sideMovement(type,action.sideDose);
    for (const problem of info.issues) issues.push(issue(problem.status,problem.message));
    if (action.minutes!=null || action.amount.trim() || action.rest.trim())
      issues.push(issue('conflict','일반 실행량과 좌우 실행량이 겹칩니다. 동작 카드를 다시 선택하세요.'));
    action={...action,amount:info.summary,rest:info.seconds!=null ? action.sideDose!.rest+'초' : '',
      minutes:info.seconds==null?null:info.seconds/60};
  } else if (action.sideDose) issues.push(issue('conflict','기존 좌우 실행량이 남았습니다. 카드를 다시 선택하세요.'));
  if (!action.equipment.trim()) issues.push(issue('unknown', '사용할 장비를 확인하세요.'));
  else if (!draft.member.inventory && action.equipment !== '맨몸' && !draft.member.equipment.includes(action.equipment)) issues.push(issue('conflict', '필요 장비가 방문자의 확인된 사용 가능 장비에 없습니다.'));
  for (const p of visitStockIssues(draft,action,today)) issues.push(issue(p.status,p.message));
  if (!draft.member.inventory && missingSettings(action.equipment, draft.member.tools).length) issues.push(issue('unknown', '정보·측정에서 ' + action.equipment + ' 설정을 확인하세요.'));
  if (draft.member.inventory && action.backup===undefined) issues.push(issue('unknown','여건이 어려울 때의 대안에 필요한 장비가 있는지 확인하세요.'));
  if (unresolved(action.fieldCheck)) issues.push(issue('unknown', '현장에서 실제 확인한 동작·반응과 부하 결정 결과를 기록하세요.'));
  if ([action.amount,action.intensity,action.rest,action.adjustment,action.method,action.when,...(draft.member.inventory ? [] : [action.where]),action.alternative].some(unresolved)) issues.push(issue('unknown', '실행량·강도와 척도·휴식·조절/중단 방법을 확인하세요.'));
  if (ambiguousIntensity(action.intensity)) issues.push(issue('unknown', 'RPE는 사용한 척도 범위, 백분율은 적용 기준을 명시하세요.'));
  const card = everyday(action.cardId,action.title) ?? CARDS.find(c => c.id === action.cardId) ??
    CARDS.find(c => c.name === action.title.trim() && (draft.member.inventory || toolKeys(c.equipment).length || toolKeys(action.equipment).length));
  if (card && (action.equipment !== card.equipment || movementName(action.title) !== movementName(card.name))) issues.push(issue('conflict', '연결한 운동 카드의 이름·필요 장비와 행동이 다릅니다. 다른 카드를 선택하거나 직접 작성한 변형으로 분리해 다시 확인하세요.'));
  if (card?.kind === 'aerobic' || (!everyday(action.cardId,action.title) && action.cardId === '' && /\d\s*분/.test(action.amount))) {
    const stated = statedMinutes(action.amount);
    if (action.minutes === null || stated === null) issues.push(issue('unknown', '시간 운동의 실행량은 휴식 포함 총시간을 분 단위로 하나만 적고 행동 소요 시간과 일치시켜 주세요.'));
    else if (stated !== action.minutes) issues.push(issue('conflict', '실행량에 적은 총시간이 확인한 행동 소요 시간과 다릅니다.'));
  }
  if (action.minutes !== null && (!Number.isFinite(action.minutes) || action.minutes <= 0)) issues.push(issue('unknown', '확인한 소요 시간은 양수여야 합니다.'));
  const aerobic = visitAerobicLimit(draft, action);
  if (aerobic?.problem) issues.push(aerobic.problem);
  if (draft.member.minutes !== null && (!Number.isFinite(draft.member.minutes) || draft.member.minutes <= 0 || action.minutes === null)) issues.push(issue('unknown', '행동 소요 시간과 방문자가 가능한 시간을 확인하세요.'));
  else if (draft.member.minutes !== null && action.minutes !== null && action.minutes > draft.member.minutes) issues.push(issue('conflict', '행동 소요 시간이 방문자가 가능한 시간을 넘습니다.'));
  return issues;
}
function approvedCheck(action: VisitAction): boolean {
  if (!action.checkType || !Object.hasOwn(VISIT_CHECK_TEMPLATES, action.checkType)) return false;
  const template = VISIT_CHECK_TEMPLATES[action.checkType];
  return (Object.keys(template) as (keyof CheckText)[]).every(field => action[field] === template[field]);
}
export function reviewVisit(draft: VisitDraft, reviewedAt = new Date()): VisitReview {
  const findings: VisitFinding[] = [];
  const add = (status: VisitFinding['status'], blocking: boolean, title: string, detail: string, actionId?: string) => findings.push({status, blocking, title, detail, ...(actionId ? { actionId } : {})});
  if (draft.handoff.active) add('conflict', true, '상담 중단·현장 인계', '기관의 확인된 대응 절차와 기록을 따르세요. 일반 안내 확정·전달을 진행하지 않습니다.');
  const hasValidDate = validDate(draft.date);
  if (!hasValidDate || !draft.professional.trim()) add('unknown', true, '상담일·상담자 확인 필요', '실제 상담일과 확인자를 기록하세요.');
  if (hasValidDate && draft.date > seoulDate(reviewedAt)) add('conflict', true, '상담일이 미래입니다', '상담은 한국시간 기준 오늘 또는 그 이전의 실제 상담일로만 확정할 수 있습니다.');
  if (!draft.reason.trim() || !draft.question.trim() || !draft.summary.trim()) add('unknown', true, '상담 이유·질문·요점 필요', '오늘 방문 이유와 핵심 질문, 실제 설명할 내용을 정리하세요.');
  if (!draft.teachBack.trim()) add('unknown', true, '이해·질문 기회 확인 기록 필요', '방문자의 말이나 질문, 설명 기회를 제공한 결과를 실제 확인한 만큼만 기록하세요.');
  if (!selectedBodyValid(draft.body,draft.selectedMetrics)) add('conflict', true, '선택한 체성분 수치 확인 필요', '날짜·지표·단위·확인자·측정 조건을 확인하거나 해당 지표 선택을 해제하세요.');
  const selected = draft.actions.filter(a => a.status === 'selected');
  const held = draft.actions.filter(a => a.status === 'held');
  if (!selected.length && !draft.nextCheck.trim()) add('unknown', true, '설명·추가 확인 내용 필요', '선택 행동이 없으면 보류 이유 또는 질문·선택 결과와 다음 확인 방법을 기록하세요.');
  if (new Set(draft.actions.map(a => a.id)).size !== draft.actions.length) add('conflict', true, '행동 식별 중복', '서로 다른 행동을 다시 등록하세요.');
  if (selected.length > 3) add('clear', false, '선택 행동 수 확인', '1~3개는 가독성을 위한 제안입니다. 선택한 행동을 혼자 설명·시작할 수 있는지 확인하세요.');
  for (const action of held) {
    if (!action.title.trim() || !action.holdReason.trim()) add('unknown', true, '보류 행동의 이름·사유 필요', '실행 목록과 분리해 무엇을 왜 확인해야 하는지 기록하세요.', action.id);
    else add('held', false, `${action.title} · 확인 전 보류`, action.holdReason, action.id);
  }
  for (const action of selected) {
    const location = action.kind==='exercise' && draft.member.inventory ? placeAt(draft.member.inventory,visitPlaceId(draft,action))?.name ?? '' : action.where;
    if (![action.title,action.purpose,action.method,action.when,location,action.alternative].every(nonblank)) add('unknown', true, '선택 행동의 시작 방법 필요', '목적·행동·언제/어디서·수행 방법·어려울 때 대안을 기록하세요.',action.id);
    if (action.kind === 'exercise') for (const problem of exerciseIssues(draft, action, seoulDate(reviewedAt))) add(problem.status, true, '운동 행동 확인 필요', problem.detail, action.id);
    else if (action.kind !== 'check' || !approvedCheck(action)) add('unsupported', true, '선택할 수 있는 단발 확인 유형 필요', '질문·측정 조건·장소/장비 확인 중 하나의 안내 유형을 선택하세요. 직접 쓴 내용은 후보·보류로 두거나 실제 운동 행동으로 분리합니다.', action.id);
    else if (action.sideDose || action.recurrence !== 'once' || action.cardId !== '' || action.minutes !== null || [action.amount,action.intensity,action.rest,action.fieldCheck,action.equipment].some(nonblank)) add('conflict', true, '단발 확인 행동에 운동 용량이 섞임', '이 종류는 자료·질문을 한 번 확인하는 행동입니다. 운동 실행은 운동 행동으로 구분하세요.', action.id);
  }
  if (!findings.some(f => f.blocking)) add('clear', false, selected.length ? '선택 행동과 확인 상태 검토 완료' : '설명·추가 확인 안내 검토 완료', '사람이 확인한 내용의 범위와 형식을 검토했습니다. 운동 적합성이나 임상 안전성을 승인하지 않습니다.');
  return { key: visitKey(draft), policyVersion: VISIT_POLICY, reviewedAt: reviewedAt.toISOString(), findings };
}
function freeze<T>(value: T): T { if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) freeze(child); } return value; }
export function finalizeVisit(draft: VisitDraft, review: VisitReview | null, confirmedAt = new Date()): VisitFinal {
  if (!visitReviewCurrent(review, draft)) throw new Error('방문자·정보·선택 행동이 바뀌었습니다. 현재 상담을 다시 검토하세요.');
  const verified = reviewVisit(draft, confirmedAt);
  if (verified.findings.some(f => f.blocking)) throw new Error('미확인 또는 인계 상태를 검토하세요. 해결하지 못한 운동은 보류하고 설명 안내로 진행할 수 있습니다.');
  const selected = copy(draft.actions.filter(a => a.status === 'selected'));
  return freeze({ id: createEntryId(), visitId: draft.id, revision: draft.revision, kind: selected.length ? 'practice' : 'explanation',
    confirmedAt: verified.reviewedAt, policyVersion: VISIT_POLICY, draft: copy(draft), review: verified, selected, held: copy(draft.actions.filter(a => a.status === 'held')), body: selectedBody(draft) });
}
export function proposeVisitAlternatives(draft: VisitDraft, actionId: string, request: VisitAlternativeRequest): VisitAlternative[] {
  const old = draft.actions.find(a => a.id === actionId);
  if (!old || old.kind !== 'exercise' || exerciseGate(draft)) return [];
  const base = request.objective==='time' ? old : {...old,useFrom:request.useFrom || old.useFrom,
    useUntil:old.recurrence==='repeat' ? request.useUntil || old.useUntil : undefined};
  const env = sessionEnvironment(draft.member,{date:base.useFrom || seoulDate(), placeId:visitPlaceId(draft,old)});
  const candidates: VisitAlternative[] = [];
  const add = (action: VisitAction, changed: string, preserved: string) => {
    const missing = visitStockIssues(draft,action,seoulDate());
    const movement = everyday(action.cardId);
    if (missing.some(p=>p.status==='conflict' || (movement ? p.target!=='conditions' && p.target!=='grip' : p.target!=='quantity'))) return;
    // Replacing a candidate or an agreed action never carries forward selection or field approval.
    action.status = 'candidate'; action.fieldCheck = ''; action.holdReason = '';
    candidates.push({ baseKey: visitKey(draft), actionId, title: action.title, changed, preserved,
      check: (movement ? '수행 조건 확인 · '+movement.checks.join(' / ')+'. ' : '') + '새 실행량·현장 반응과 방문자 선택을 다시 확인하세요. 이전 선택은 자동 적용되지 않습니다.', action });
  };
  const original = CARDS.find(c => c.id === old.cardId);
  if (original && (old.equipment !== original.equipment || old.title !== original.name)) return [];
  if (request.objective === 'time') {
    const time = request.targetMinutes;
    // Only timed activities can be shortened without inferring sets, repetitions or pauses.
    const card = CARDS.find(c => c.id === old.cardId);
    if (!card || card.kind !== 'aerobic' || old.minutes === null || time === undefined || !Number.isFinite(time) || time <= 0 || time >= old.minutes ||
      draft.member.minutes !== null && time > draft.member.minutes || (old.equipment !== '맨몸' && !env.equipment.includes(old.equipment))) return [];
    const next = copy(old); next.minutes = time; next.amount = `총 ${time}분 이내 (휴식 포함)`;
    // Pace/intervals/rest from the old amount may no longer fit. Do not promise an executable dose before rechecking.
    next.rest = ''; next.intensity = ''; next.method = card.instructions;
    if (visitAerobicLimit(draft, next)?.problem) return [];
    add(next, `휴식 포함 ${old.minutes}분 → ${time}분 이내로 변경합니다. 기존 강도·휴식은 재확인합니다.`, `같은 운동·목적·장비·장소: ${old.title}, ${old.purpose}`);
  } else if (request.objective === 'equipment' || request.objective === 'preference') {
    for (const card of CARDS) {
      if (!comparable(everyday(old.cardId,old.title)?.id ?? old.cardId,card.id) || missingSettings(card.equipment, env.tools).length || card.id === old.cardId || card.purpose !== old.purpose || card.equipment !== '맨몸' && !env.equipment.includes(card.equipment)) continue;
      if (request.objective === 'equipment' && (!request.equipment || card.equipment !== request.equipment)) continue;
      if (request.objective === 'preference' && (!request.cardId || card.id !== request.cardId)) continue;
      const next = cardSuggestion(draft, card.id, base); next.id = old.id; next.when = old.when; next.where = old.where; next.recurrence = old.recurrence;
      const changedPeriod = old.useFrom !== next.useFrom || old.useUntil !== next.useUntil;
      if (changedPeriod) next.when='';
      const schedule = changedPeriod ? ' 실천 기간 변경 · '+[next.useFrom,next.useUntil].filter(Boolean).join(' ~ ')+' 시작 시점을 다시 입력하세요.' : '';
      add(next, `${old.title} (${old.equipment}) → ${card.name} (${[card.equipment, allocationLabel(next.allocation) || setupLabel(card.equipment, env.tools)].filter(Boolean).join(' · ')}). 실행량·부하를 새로 확인합니다.`+schedule, `같은 움직임 목적: ${old.purpose}. ${changedPeriod ? "장소 유지" : "시작 시점·장소 유지"}.`);
    }
  }
  return candidates;
}
export function applyVisitAlternative(draft: VisitDraft, alternative: VisitAlternative): VisitDraft {
  if (alternative.baseKey !== visitKey(draft) || !draft.actions.some(a => a.id === alternative.actionId)) throw new Error('상담 정보·원문·선택이 바뀌었습니다. 현재 행동에서 대안을 다시 비교하세요.');
  return editVisit(draft, next => { next.actions = next.actions.map(a => a.id === alternative.actionId ? copy(alternative.action) : a); });
}
