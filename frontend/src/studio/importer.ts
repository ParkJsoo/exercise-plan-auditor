import { tugSourceMention, tugNotice } from './assessment';
import { facilityQuestions, facilitySource } from './facility';
import { suspensionVariant, suspensionLimit, suspensionQuestions } from './suspension';
import { impactLimit, impactQuestions, impactVariant } from './impact';
import { handTool } from './sideDose';
import { siteQuestions, ambiguousVariant, kneeVariantQuestion } from './sideMovement';
import { everyday, movementName } from './everyday';
import { createEntryId } from './entryId';
import { CARDS, emptyPlan, makeExercise, type Member, type Plan, type Session } from './model';

// Only the exercise and its setup fields can trigger a supervised movement question.
const questions:Record<string,string>={...facilityQuestions,...siteQuestions,...impactQuestions,...suspensionQuestions};
const fieldBoundary=/[;|]|(?=(?:수행|방법|장비|도구|기구|강도|척도|조절|부하|휴식|주의|제한)\s*[:：])/;
function siteQuestion(heading:string, fields:string[]) {
  const setup=fields.filter(field=>/^\s*(?:수행|방법|장비|도구|기구|부하)\s*[:：]/.test(field));
  const description=[heading,...setup].join(' ');
  const variant=facilitySource(description) ?? suspensionVariant(description) ?? impactVariant(description);
  if (variant) return variant;
  const parts=[heading];
  if (/걷기|서기|보행/.test(movementName(heading))) {
    parts.push(...setup);
  }
  for (const part of parts) {
    const value=part.replace(/(?:패드|[고꼬]깔(?:\s*콘)?|콘)(?:을|를|은|는)?\s*(?:사용\s*)?(?:없이|없음|금지|하지\s*않|불가|제외|미사용)/g,'');
    if (/(?:밸런스|균형|폼)\s*패드|(?:balance|foam)[ -]*pad/i.test(value)) return 'pad';
    if (/(?:표시|마커|라바|삼각|장애물|훈련|안전)\s*콘|고깔|꼬깔|(?:^|[^가-힣])콘(?!텐츠|크리트|센트|디션)|\bcones?\b/i.test(value)) return 'cones';
  }
}

export type ImportResult = { plan: Plan; notices: string[] };
/** Deliberately bounded notation reader. Never fills absent doses from card defaults. */
export function readPlanText(text: string, member: Member, startDate: string, weeks: number): ImportResult {
  if (!text.trim()) throw new Error('기존 계획 원문을 입력하세요.');
  if (text.length > 12000) throw new Error('원문은 12,000자까지 읽을 수 있습니다. 구간을 나누거나 직접 입력하세요.');
  const plan = emptyPlan(member, startDate, weeks);
  plan.origin = 'imported'; plan.sourceText = text; plan.sourceConfirmed = false;
  const notices: string[] = [];
  let session: Session | null = null;
  let date = startDate;
  for (const raw of text.split(/\n/).filter(line => line.trim())) {
    const line = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(line)) { date = line; session = null; continue; }
    if(tugSourceMention(line)) throw new Error(tugNotice+' 원문 입력은 유지됩니다. 검사 기록을 분리하세요. 금지 사항은 해당 운동 줄 끝에 ‘; 주의: TUG 검사 금지’처럼 남겨 주세요.');
    if (!session) { session = { id: createEntryId(), date, title: '가져온 세션', exercises: [] }; plan.sessions.push(session); }
    // Names in a restriction or instruction are not additional exercise prescriptions.
    const [heading,...fields] = line.split(fieldBoundary);
    const normalized=movementName(heading);
    const oneArm = /(한팔|원암)(덤벨)?로우/.test(normalized);
    // A load may be given after the heading. Never map a weighted variant to the unweighted card.
    const kneeVariant=normalized.includes('앉은무릎펴기') &&
      !normalized.includes('발목중량커프앉은무릎펴기') &&
      /커프|모래주머니|중량|추가하중|무게|발목추|발목웨이트|앵클웨이트|ankleweights?|\d(?:kg|킬로|g|그램|lbs?|파운드|oz|온스)/i.test(movementName(line.normalize('NFKC')));
    const site=siteQuestion(heading,fields);
    const card = site || kneeVariant ? undefined : [...CARDS].sort((a, b) => b.name.length - a.name.length).find(c =>
      everyday(c.id)?.sideType ? normalized.includes(movementName(c.name)) : !(oneArm && c.id==='dumbbell-row') && heading.includes(c.name));
    const exercise = makeExercise(card?.id);
    const number = (unit: string, scoped = line) => {
      // A range, negative number, or multiple values is a question, not an upper-bound prescription.
      const hits = [...scoped.matchAll(new RegExp(`(?:^|[\\s;|])([+-]?\\d[\\d.,/eE+~～–—-]*(?:\\s*[~～–—-]\\s*\\d[\\d.,/]*)?)\\s*${unit}(?![\\d.])`, 'g'))];
      if (hits.length !== 1 || [...scoped.matchAll(new RegExp(unit, 'g'))].length !== 1 || !/^\d+(?:\.\d+)?$/.test(hits[0][1])) return null;
      return Number(hits[0][1]);
    };
    exercise.cardId = card?.id ?? 'custom';
    exercise.name = site ? questions[site] : kneeVariant ? kneeVariantQuestion : card?.name ?? line.split(/\s+\d|[,;|]/)[0].replace(/^[-•]\s*/, '');
    exercise.sets = number('세트');
    exercise.reps = number('회(?!\\s*\\/\\s*주)');
    const activeText = line.replace(/휴식\s*-?\d+(?:\.\d+)?(?:\s*[~～–—-]\s*\d+(?:\.\d+)?)?\s*분/g, '').replace(/-?\d+(?:\.\d+)?(?:\s*[~～–—-]\s*\d+(?:\.\d+)?)?\s*분\s*휴식/g, '');
    exercise.minutes = /\d+\s*분\s*\d+\s*초/.test(activeText) ? null : number('분', activeText);
    const restText = line.match(/휴식\s*([^;|]+)/)?.[1] ?? '';
    exercise.restSeconds = restText.includes('분') ? null : number('초', restText);
    if ((line.includes('세트') && exercise.sets === null) || (line.includes('분') && exercise.minutes === null) || /\d\s*[~～–—-]\s*\d/.test(line)) notices.push(`“${line}”: 범위·복수 수치·휴식 표현은 단일 실행량으로 확정하지 않았습니다. 해당 항목을 직접 확인하세요.`);
    exercise.kind = exercise.sets !== null || exercise.reps !== null ? 'resistance' : card?.kind ?? 'aerobic';
    // Card cues are suggestions only; all execution details below come from the source.
    exercise.equipment = card?.equipment ?? '';
    exercise.purpose = '';
    exercise.intensity = line.match(/(?:강도|척도)\s*[:：]\s*([^;|]+)/)?.[1]?.trim() ?? '';
    exercise.load = line.match(/부하\s*[:：]\s*([^;|]+)/)?.[1]?.trim() ?? '';
    exercise.instructions = line.match(/수행\s*[:：]\s*([^;|]+)/)?.[1]?.trim() ?? '';
    exercise.adjustment = line.match(/조절\s*[:：]\s*([^;|]+)/)?.[1]?.trim() ?? '';
    if (handTool(everyday(exercise.cardId)?.sideType)) {
      exercise.load=exercise.instructions=exercise.intensity=exercise.adjustment='';
      notices.push('손 운동은 한 항목에 한 손씩 기록하세요. 저항과 수행 방법, 강도와 조절 조건은 원문과 대조해 입력하세요.');
    }
    if (kneeVariant || exercise.cardId==='ankle-knee') {
      // These source fields may include a side or load that differs from the eventual selection.
      exercise.load=exercise.instructions='';
      notices.push('무릎 펴기의 부하와 수행 설명은 원문에서 착용할 쪽과 무게를 대조한 뒤 입력하세요.');
    }
    if (site) {
      exercise.kind=Object.hasOwn(facilityQuestions,site) || site==='pad' || site==='cones'?'mobility':'resistance';
      exercise.sets=exercise.reps=exercise.restSeconds=exercise.minutes=null;
      exercise.load=exercise.instructions=exercise.intensity=exercise.adjustment='';
      notices.push(site==='suspensionOther' ? suspensionLimit : site==='outside' ? impactLimit : '현장 지도자와 함께하는 동작인지 원문에서 확인하세요. 공간·지지 조건과 실행량은 직접 대조합니다.');
    } else if (everyday(exercise.cardId)?.sideType || ambiguousVariant(exercise.name)) {
      exercise.kind=card?.kind ?? 'resistance';
      exercise.sets=exercise.reps=exercise.restSeconds=exercise.minutes=null;
      notices.push('“'+exercise.name+'”의 좌우·유지 시간과 장비는 원문을 대조하여 직접 입력하세요. 양쪽 합계를 나누지 않았습니다.');
    }
    if(member.rehab && session.exercises.length===0)
      notices.push('재활 지시는 원문으로 추정하지 않습니다. 각 운동에서 허용 지시와 대조하고, 다른 값은 지시대로 수정하세요.');
    exercise.sourceQuote = raw;
    session.exercises.push(exercise);
    if (kneeVariant) notices.push('무릎 펴기의 중량 종류와 착용 여부를 원문에서 확인하고 동작을 고르세요. 개당 무게는 장비에서 별도로 확인합니다.');
    else if (!card && !site) notices.push(`“${exercise.name}”: 지원 운동명으로 식별하지 못했습니다. 운동 종류·장비·수행 내용을 직접 확인하세요.`);
  }
  if (!plan.sessions.length) throw new Error('운동 항목을 읽지 못했습니다. 날짜 아래에 운동을 한 줄씩 입력하거나 직접 작성하세요.');
  if (!/^\d{4}-\d{2}-\d{2}$/m.test(text)) notices.push('원문에 개별 날짜가 없습니다. 시작일의 한 세션으로 임시 배치했습니다. 주당 반복·요일은 추정하지 않으므로 실제 일정을 직접 추가하세요.');
  notices.push('읽힌 세트·반복·시간·휴식과 원문을 대조하세요. 누락값은 비워 두었습니다. 지원하지 않는 표현은 직접 수정해야 합니다.');
  return { plan, notices };
}
