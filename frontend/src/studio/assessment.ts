import { validDate } from './dates';
import { createEntryId } from './entryId';

// Separate from planned exercise volume. No risk category or exercise clearance is derived.
export const tugSource = 'https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-TUG-508.pdf';
export const tugProtocol = 'CDC STEADI TUG · 2017';
export const tugOutcomes = ['측정 완료', '검사 중단', '측정 미완료'] as const;
export const tugAids = ['사용하지 않음', '지팡이', '보행기', '목발', '기타 보행 보조기'] as const;
export const tugDistances = ['3 m', '10 ft'] as const;
export const tugReasons = ['참여자 요청', '현장 판단', '환경·보조기 문제', '계시 누락', '검사 방법 불일치', '기록 부족', '기타'] as const;
export const tugChecks = {
  chair: '표준 팔걸이 의자에 등을 기대어 앉은 상태에서 시작',
  shoes: '평소 신는 신발 착용',
  observed: '관찰자가 검사 내내 바로 곁에서 동행',
  course: '평소 걸음으로 바닥 표시선까지 걷고 돌아서 의자로 복귀',
  start: '출발 신호와 동시에 초시계 시작',
  finish: '의자에 다시 앉은 뒤 계시 종료',
};
type TugCheck = keyof typeof tugChecks;
export const tugSigns = ['속도가 느리거나 주저함', '균형을 잃음', '보폭이 좁음', '팔 움직임이 적음', '벽을 짚음', '발을 끎', '몸 전체를 한꺼번에 돌림', '보조기 사용이 어려움'] as const;
type Choice<T extends readonly string[]> = T[number] | '';

export type TugRecord = {
  id: string;
  replaces: string | null;
  state: 'draft' | 'recorded';
  protocol: typeof tugProtocol;
  date: string;
  outcome: Choice<typeof tugOutcomes>;
  distance: Choice<typeof tugDistances>;
  aid: Choice<typeof tugAids>;
  aidAllowed: boolean;
  checks: TugCheck[];
  signs: (typeof tugSigns)[number][];
  seconds: string;
  reason: Choice<typeof tugReasons>;
  verified: boolean;
};

export function startTug(previous?: TugRecord): TugRecord {
  if (previous) {
    return { ...previous, id: createEntryId(), replaces: previous.id, state: 'draft',
      checks: [...previous.checks], signs: [...previous.signs], verified: false };
  }
  return {
    id: createEntryId(), replaces: null, state: 'draft', protocol: tugProtocol, date: '', outcome: '',
    distance: '', aid: '', aidAllowed: false, checks: [], signs: [], seconds: '', reason: '', verified: false,
  };
}

export function tugProblems(record: TugRecord, through?: string): string[] {
  const issues: string[] = [];
  if (!validDate(record.date) || record.date.startsWith('0000')) issues.push('실제 검사일을 입력하세요.');
  else if (through && record.date > through) issues.push(through + '까지 실시한 검사만 기록하세요.');
  if (!record.outcome) issues.push('검사 상태를 선택하세요.');
  if (record.outcome === '측정 완료') {
    if (!record.distance) issues.push('표시선까지의 거리를 확인하세요.');
    if (!record.aid || (record.aid !== '사용하지 않음' && !record.aidAllowed))
      issues.push('검사에 사용한 보조기와 허용 여부를 확인하세요.');
    if (Object.keys(tugChecks).some(key => !record.checks.includes(key as TugCheck)))
      issues.push('실제 수행 조건과 계시 시점을 대조하세요. 다르거나 빠진 경우 미완료로 기록하세요.');
    if (!/^\d+(?:\.\d+)?$/.test(record.seconds) || !(Number(record.seconds) > 0))
      issues.push('초시계로 측정한 시간을 0보다 큰 초 단위 숫자로 입력하세요.');
  } else if (record.outcome && !record.reason) {
    issues.push('중단 또는 미완료 사유를 선택하세요.');
  }
  if (record.signs.includes('보조기 사용이 어려움') && record.aid === '사용하지 않음')
    issues.push('보조기 사용 여부와 보조기 관찰 항목이 다릅니다.');
  if (!record.verified) issues.push('검사 기록을 직접 대조한 뒤 확인해 주세요.');
  return issues;
}

const tugKeys: (keyof TugRecord)[] = [
  'id','replaces','state','protocol','date','outcome','distance','aid','aidAllowed','checks','signs','seconds','reason','verified',
];
const isChoice = (value: unknown, choices: readonly string[]) =>
  typeof value === 'string' && (!value || choices.includes(value));
const uniqueSubset = (value: unknown, choices: readonly string[]) => Array.isArray(value) &&
  value.length <= choices.length && new Set(value).size === value.length && value.every(item => choices.includes(item));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const maxTugRecords = 100;

// Never let a mistyped separator silently turn "1,5" into a valid "5".
// Keep invalid drafts editable, without storing free-form strings in this field.
export const tugInput = (value: string) => value.length > 32 ? '?' : value.replace(/[^0-9.?,:\-]/g, '?');

// Validate history without comparing to a changing device clock. An unfinished form may
// be kept only at the end. A correction must point to one still-current earlier record.
export function isAssessmentList(value: unknown): value is TugRecord[] {
  if (!Array.isArray(value) || value.length > maxTugRecords) return false;
  const seen = new Set<string>(), replaced = new Set<string>();
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(item)) ||
        Object.keys(item).length !== tugKeys.length || !tugKeys.every(k => Object.hasOwn(item, k))) return false;
    const r = item as TugRecord;
    if (typeof r.id !== 'string' || !uuid.test(r.id) || seen.has(r.id) ||
        (r.replaces !== null && (!seen.has(r.replaces) || replaced.has(r.replaces))) ||
        r.protocol !== tugProtocol || typeof r.date !== 'string' || (r.date && !validDate(r.date)) ||
        !isChoice(r.outcome, tugOutcomes) || !isChoice(r.aid, tugAids) ||
        !isChoice(r.distance, tugDistances) || !isChoice(r.reason, tugReasons) ||
        !uniqueSubset(r.checks, Object.keys(tugChecks)) || !uniqueSubset(r.signs, tugSigns) ||
        typeof r.verified !== 'boolean' || typeof r.aidAllowed !== 'boolean' ||
        (r.aidAllowed && (!r.aid || r.aid === '사용하지 않음')) ||
        typeof r.seconds !== 'string' || tugInput(r.seconds) !== r.seconds ||
        (r.outcome === '측정 완료' ? !!r.reason : !!r.seconds || r.checks.length > 0) ||
        (!r.outcome && r.reason)) return false;
    if (r.state === 'recorded') {
      if (tugProblems(r).length) return false;
    } else if (r.state !== 'draft' || index !== value.length - 1) return false;
    seen.add(r.id);
    if (r.replaces) replaced.add(r.replaces);
  }
  return true;
}

export function recordTug(records: TugRecord[], through: string): TugRecord[] {
  const last = records.at(-1);
  if (!last || last.state !== 'draft' || !validDate(through) || !isAssessmentList(records) || tugProblems(last, through).length)
    throw new Error('검사일과 기록 내용을 다시 확인하세요.');
  return [...records.slice(0, -1), { ...last, state: 'recorded' }];
}

// Keep assessment results out of exercise rows, even when a line also names walking.
const testName=/(?:^|[^a-z])t[.\s-]*u[.\s-]*g(?![a-z])|timed[\s-]*up[\s-]*(?:and|&|n)?[\s-]*go|일어나(?:서)?\s*(?:걷기|걸어(?:가기|갔다\s*오기))\s*검사|일어나(?:서)?\s*걷고\s*다시\s*앉기/i;
export const tugMention=(value:string)=>testName.test(value.normalize('NFKC'));

// Only a restriction after an exercise heading can remain in its source quote.
// A standalone prohibition must never become the exercise itself.
export function tugSourceMention(line:string) {
  const [heading,...fields]=line.split(/[;|]/);
  if(!heading.trim() || tugMention(heading)) return tugMention(line);
  return fields.some(part=>tugMention(part) &&
    !/^\s*(?:주의|제한)\s*:\s*tug\s*(?:검사\s*)?(?:금지|불가|제외)\s*\.?\s*$/i.test(part.normalize('NFKC')));
}
export const tugDoseFields=['gait','companion','accessPlan','strapMark','lean','reach','position'] as const;
export const tugNotice='TUG 검사는 운동 항목에서 분리하세요. 실제 검사 기록은 정보 입력의 보행 검사 TUG에 따로 적으세요.';
