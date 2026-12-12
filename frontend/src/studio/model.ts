import { isoWeekday, validWeekdays, weekdayNames, weekPatterns } from "./weekdays";
import { tugDoseFields, tugMention, tugNotice, tugSourceMention, type TugRecord } from './assessment';
import { circuitFindings, type Circuit } from './circuit';
import { assistanceConflict, assistanceMessage, caneConflict, outsideDepth, facility, facilityConflict, facilityLimit } from './facility';
import { directed, missingOrderGrade, keyOf, orderFor, orderGroups, orderIssues, omissions, pendingComparison, sameDose, type OrderRole } from './rehabOrders';
import { noAnchor } from './inventory';
import { suspensionLimit, suspensionMismatch, suspension } from './suspension';
import { impactCorrection, impactLimit, impactMismatch } from './impact';
import { siteRule, handTool, sideFields, secondsLabel, type SideDose } from './sideDose';
import { sideInfo, sideOf, ambiguousVariant } from './sideMovement';
import { comparable, everyday, manualCards, movementName, timingHint, sideTimingHint } from './everyday';
import { assignStock, equipmentIssues, normalizedExerciseName, sessionEnvironment } from './sessionEquipment';
import { validDate } from './dates';
export { validDate } from './dates';
import { allocationLabel, placeAt, placeIssue, type Allocation, type Inventory } from './inventory';
import { differentSettings, missingSettings, settingsFor, setupLabel, toolKeys, TOOL_LABELS, unresolved, type ToolSettings } from './tools';
import { createEntryId } from './entryId';
/** Canonical planning model. This policy checks explicit conditions; it is not clinical clearance. */
export const POLICY_VERSION = "studio-2026-12-13.29";
export type FactStatus = "confirmed" | "unknown" | "not_applicable" | "conflict";
export type Fact = { status: FactStatus; value: string; source: string; confirmedAt: string };
export type Goal = "fitness" | "body_composition" | "strength" | "hypertrophy" | "rehab";
export const GOAL_LABELS: Record<Goal, string> = {
  fitness: "체력 증진", body_composition: "체성분 관리", strength: "근력", hypertrophy: "근비대", rehab: "운동 복귀 · 확인된 재활 범위",
};
export type Kind = "resistance" | "aerobic" | "mobility";
export type Exercise = {
  orderId?:string; sideDose?:SideDose;
  blockMinutes?: number | null;
  allocation?: Allocation;
  tools?: ToolSettings;
  id: string; cardId: string; name: string; purpose: string; kind: Kind; equipment: string;
  sets: number | null; reps: number | null; minutes: number | null; restSeconds: number | null;
  intensity: string; load: string; instructions: string; adjustment: string; sourceQuote: string;
};
export type AllowedExercise = {
  orderId?:string; variantConfirmed?:boolean; role?:OrderRole; group?:string; sideDose?:SideDose;
  unitKg?: number | null; units?: number | null;
  tools?: ToolSettings;
  exerciseId: string; name?: string; kind?: Kind; purpose?: string; equipment?: string;
  sets?: number | null; reps?: number | null; minutes?: number | null; restSeconds?: number | null;
  minSets?: number | null; minReps?: number | null; minMinutes?: number | null;
  maxSets?: number | null; maxReps?: number | null; maxMinutes?: number | null;
  intensity: string; instructions: string; load?: string; adjustment?: string;
};
export type Rehab = {
  status: FactStatus; protocol: string; version: string; source: string; stage: string;
  functionalStatus: string; restrictions: string; progression: string; confirmedBy: string;
  confirmedAt: string; sessionsPerWeek?:number|null; maxSessionsPerWeek?: number | null; allowed: AllowedExercise[];
};
export type TrainingProfile = {
  familiarOnly?: boolean;
  familiarResistanceIds: string[];
  aerobicCardId: "walk" | "cycle" | null;
  startAerobicMinutes?: number | null;
  maxAerobicMinutes: number | null;
  maxResistanceSets: number | null;
};
export type Member = {
  assessments?: TugRecord[];
  inventory?: Inventory;
  tools?: ToolSettings;
  revision: number; age: number | null; goal: Goal; experience: string; activity: string;
  availableWeekdays?: number[] | null;
  preferredDaysPerWeek?: number | null; preferredMinutes?: number | null;
  equipment: string[]; daysPerWeek: number | null; minutes: number | null;
  health: Fact; restrictions: Fact; information: Fact; rehab: Rehab | null; trainingProfile?: TrainingProfile;
};
export type Session = { circuit?: Circuit; placeId?: string; id: string; date: string; title: string; exercises: Exercise[] };
export type Plan = {
  id: string; revision: number; startDate: string; weeks: number; timezone: string; goal: Goal;
  sessions: Session[]; checkpoint: string; progression: string; sourceText: string;
  sourceComparedWithOrders?:boolean; sourceConfirmed: boolean; origin: "generated" | "imported" | "manual";
};
export const EXERCISE_FIELD_LABELS = {
  ...sideFields, other:"오른팔 덤벨", conditions:"수행 조건", grip:"양손 간격", strapGrip:"스트랩 잡는 위치", blockMinutes:"준비·전환·휴식 포함 총시간 (분)",
  ...TOOL_LABELS, quantity:"사용 수량", support:"함께 필요한 장비", supportQuantity:"함께 쓰는 수량", allocation: "장소별 장비 선택",
  name: "운동 이름", purpose: "운동 목적", sets: "세트", reps: "세트당 반복", minutes: "운동 시간 (분)",
  restSeconds: "세트 사이 휴식 (초)", equipment: "필요 장비", intensity: "강도·척도",
  load: "부하 또는 현장 부하 결정 방법", instructions: "수행 설명", adjustment: "조절·중단·재확인 조건",
} as const;
export type ExerciseField = keyof typeof EXERCISE_FIELD_LABELS;
export type Finding = {
  id: string; status: "conflict" | "unknown" | "unsupported" | "option" | "clear";
  blocking: boolean; title: string; detail: string; memberField?: string; planField?: "circuit" | "setup" | "source" | "period" | "schedule"; sessionId?: string; exerciseId?: string;
  exerciseFields?: ExerciseField[];
};
export type Review = { key: string; policyVersion: string; reviewedAt: string; findings: Finding[] };
export type AlternativeObjective = "replace_exercise" | "shorten_session" | "extend_aerobic" | "reschedule_week" | "manual";
export type AlternativeRequest = {
  scope: "exercise" | "session" | "week"; sessionId?: string; exerciseId?: string; week?: number;
  reason: string; goal: string; objective?: AlternativeObjective; targetMinutes?: number;
  keepVolume?: "sets" | "aerobic";
  targetEquipment?: string; targetFirstDate?: string; minAerobicMinutes?: number; maxAddedAerobicMinutes?: number;
};
export type Alternative = {
  id: string; baseKey: string; scope: AlternativeRequest["scope"]; title: string; reason: string;
  objective: AlternativeObjective; targetMinutes?: number; requestedGoal: string; preserved: string; changed: string; tradeoff: string; plan: Plan;
};
export type FinalizedPlan = {
  id: string; confirmedAt: string; confirmedBy: string; member: Member; plan: Plan; review: Review; bodyRevision: number;
};
export type Card = { id: string; name: string; purpose: string; kind: Kind; equipment: string; instructions: string };
const machineCards = {
  legPress: { id: "machine-leg-press", name: "머신 레그 프레스", purpose: "하체 밀기", kind: "resistance",
    equipment: "레그 프레스 머신", instructions: "좌석과 발판 위치를 맞추고 등을 지지한 상태에서 담당자가 확인한 범위로 발판을 밀어냅니다." },
  hipThrust: { id: "machine-hip-thrust", name: "머신 힙 쓰러스트", purpose: "엉덩관절 펴기", kind: "resistance",
    equipment: "힙 쓰러스트 머신", instructions: "기구에 맞게 골반 패드와 발 위치를 조절하고 확인한 범위에서 엉덩관절을 펴는 동작을 연습합니다." },
  chestPress: { id: "machine-chest-press", name: "머신 체스트 프레스", purpose: "상체 밀기", kind: "resistance",
    equipment: "체스트 프레스 머신", instructions: "좌석과 손잡이 위치를 맞추고 등을 지지한 상태에서 확인한 범위로 손잡이를 밀어냅니다." },
  seatedRow: { id: "machine-seated-row", name: "머신 시티드 로우", purpose: "상체 당기기", kind: "resistance",
    equipment: "시티드 로우 머신", instructions: "좌석과 몸통 지지 위치를 맞추고 몸통을 유지한 채 확인한 범위로 손잡이를 당깁니다." },
} satisfies Record<string, Card>;
export const MACHINE_EQUIPMENT = Object.values(machineCards).map(card => card.equipment);
export const CARDS: Card[] = [
  { id: "squat", name: "맨몸 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "맨몸", instructions: "발을 안정적으로 지지하고 전문가가 확인한 편안한 범위에서 앉았다 일어납니다." },
  { id: "chair-squat", name: "의자 앉았다 일어나기", purpose: "하체 밀기", kind: "resistance", equipment: "의자", instructions: "움직이지 않는 의자를 사용해 앉았다 일어납니다. 지지와 가동 범위를 현장에서 확인합니다." },
  { id: "goblet-squat", name: "덤벨 고블릿 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "덤벨", instructions: "덤벨을 몸 가까이 유지하고 확인한 가동 범위에서 앉았다 일어납니다." },
  { id: "bridge", name: "힙 브리지", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "맨몸", instructions: "발로 바닥을 지지하고 허리를 과도하게 젖히지 않으며 엉덩이를 들어 올립니다." },
  { id: "dumbbell-hinge", name: "덤벨 힙 힌지", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "덤벨", instructions: "중립을 유지할 수 있는 범위에서 엉덩이를 뒤로 보내고 일어납니다. 동작을 먼저 지도받습니다." },
  { id: "wall-push", name: "벽 밀기", purpose: "상체 밀기", kind: "resistance", equipment: "맨몸", instructions: "안정적인 벽을 짚고 몸통을 유지하며 팔을 굽혔다 폅니다. 발 위치로 난이도를 조절합니다." },
  { id: "push-up", name: "지지 높이 조절 푸시업", purpose: "상체 밀기", kind: "resistance", equipment: "맨몸", instructions: "안정적인 지지면과 높이를 전문가가 선택하고 몸통을 유지하며 팔을 굽혔다 폅니다." },
  { id: "band-row", name: "밴드 로우", purpose: "상체 당기기", kind: "resistance", equipment: "밴드", instructions: "밴드와 고정점의 안전을 확인한 뒤 팔꿈치를 몸 뒤쪽으로 당깁니다." },
  { id: "dumbbell-row", name: "덤벨 로우", purpose: "상체 당기기", kind: "resistance", equipment: "덤벨", instructions: "안정적으로 몸을 지지하고 몸통을 돌리지 않으며 덤벨을 당깁니다." },
  { id: "bird-dog", name: "버드독", purpose: "몸통 조절", kind: "resistance", equipment: "맨몸", instructions: "네발 기기에서 몸통을 유지하며 가능한 범위로 팔 또는 다리를 뻗습니다." },
  { id: "dead-bug", name: "데드버그", purpose: "몸통 조절", kind: "resistance", equipment: "맨몸", instructions: "누운 상태에서 몸통을 유지할 수 있는 범위로 팔 또는 다리를 천천히 움직입니다." },
  { id: "walk", name: "걷기", purpose: "유산소 활동", kind: "aerobic", equipment: "맨몸", instructions: "평탄하고 안전한 공간에서 대화 가능한 속도로 시작하고 반응을 확인합니다." },
  { id: "cycle", name: "고정식 자전거", purpose: "유산소 활동", kind: "aerobic", equipment: "자전거", instructions: "안장 위치를 맞추고 가벼운 저항으로 시작하여 호흡과 불편 여부를 확인합니다." },
  { id: "warm-up", name: "준비 움직임", purpose: "준비", kind: "mobility", equipment: "맨몸", instructions: "본운동 동작을 편안한 범위와 낮은 노력으로 연습합니다." },
  { id: "cool-down", name: "정리 움직임", purpose: "정리", kind: "mobility", equipment: "맨몸", instructions: "활동 속도를 낮추고 호흡과 불편 여부를 확인합니다." },
  { id: "step-up", name: "스텝박스 스텝업", purpose: "하체 밀기", kind: "resistance", equipment: "스텝박스",
    instructions: "앞을 보고 발 전체를 디딘 뒤 올라갔다 돌아오면 1회입니다. 앞발을 번갈아 디디며 좌우를 합산합니다. 점프하지 않습니다." },
  { id: "ball-squat", name: "메디슨볼 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "메디슨볼",
    instructions: "공을 두 손으로 가슴 앞에 고정하고 확인한 범위에서 앉았다 일어납니다. 공을 던지지 않습니다." },
  { id: "barbell-rdl", name: "바벨 루마니안 데드리프트", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "바벨",
    instructions: "무릎을 약간 굽히고 바를 몸 가까이 둡니다. 허리 자세를 유지하며 엉덩이를 뒤로 보냈다가 확인한 범위에서 일어납니다." },
  ...Object.values(machineCards),
  ...manualCards,
];
const clone = <T>(value: T): T => structuredClone(value);
const defaultProgression = "첫 주가 끝나기 전 수행 가능 여부·노력도·회복·불편과 환경 변화를 확인합니다. 이후 주차의 부하는 자동으로 증가하지 않습니다.";
const defaultAerobicIntensity = "대화가 가능한 노력으로 시작, 첫 수행에서 전문가 확인";
const defaultMobilityIntensity = "편안한 범위에서 호흡이 가쁘지 않은 낮은 노력으로 수행";
const defaultLoads: Record<Kind, string> = {
  resistance: "가벼운 부하로 동작을 확인한 뒤 목표 반복을 정확한 형태로 수행할 부하를 전문가가 선택합니다. 첫 세션 반응을 보고 조정합니다.",
  aerobic: defaultAerobicIntensity,
  mobility: defaultMobilityIntensity,
};
export const defaultExerciseLoad = (kind: Kind): string => defaultLoads[kind];
const defaultAdjustment = "새롭거나 악화되는 불편, 예상과 다른 반응이 있으면 해당 운동을 중단하고 담당자와 수행 범위를 재확인합니다.";
export const blankFact = (): Fact => ({ status: "unknown", value: "", source: "", confirmedAt: "" });
export function blankMember(): Member {
  return { revision: 1, age: null, goal: "fitness", experience: "", activity: "", equipment: [], daysPerWeek: null,
    minutes: null, health: blankFact(), restrictions: blankFact(), information: blankFact(), rehab: null };
}
const seoulDayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
export function seoulDate(time = new Date()): string {
  const parts = Object.fromEntries(seoulDayFormatter.formatToParts(time).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function addDays(date: string, days: number): string {
  if (!validDate(date) || !Number.isInteger(days)) throw new Error("유효한 날짜와 일수를 입력하세요.");
  const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export function daysBetween(start: string, end: string): number {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000;
}
export function emptyPlan(member: Member, startDate: string, weeks = 4): Plan {
  if (!validDate(startDate) || !Number.isInteger(weeks) || weeks < 1 || weeks > 8) throw new Error("시작일과 1~8주 기간을 확인하세요.");
  return { id: createEntryId(), revision: 1, startDate, weeks, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul",
    goal: member.goal, sessions: [], checkpoint: addDays(startDate, 6),
    progression: member.rehab?.progression || defaultProgression,
    sourceText: "", sourceConfirmed: true, origin: "manual" };
}
export function makeExercise(cardId = "squat", tools?: ToolSettings): Exercise {
  const card = CARDS.find((candidate) => candidate.id === cardId);
  const kind = card?.kind ?? "resistance";
  return { id: createEntryId(), cardId, tools: settingsFor(card?.equipment ?? "", tools), name: card?.name ?? "직접 입력 운동", purpose: card?.purpose ?? "", kind,
    equipment: card?.equipment ?? "맨몸", sets: kind === "resistance" ? 2 : null,
    reps: kind === "resistance" ? 8 : null, minutes: kind === "resistance" ? null : 5,
    restSeconds: kind === "resistance" ? 60 : 0,
    intensity: kind === "aerobic" ? defaultAerobicIntensity : kind === "mobility" ? defaultMobilityIntensity : "시작 옵션: 자각적 노력 0~10 중 4~6, 첫 수행에서 전문가 확인",
    load: card && toolKeys(card.equipment).length ? "확인한 장비 설정을 유지하고 바꾸기 전에 담당자와 다시 확인합니다." : defaultLoads[kind],
    instructions: card?.instructions ?? "", adjustment: defaultAdjustment, sourceQuote: "",
    ...(everyday(cardId) ? {sets:null, reps:null, minutes:null, restSeconds:null, intensity:"", load:"", blockMinutes:null} : {}) };
}
export function refreshDraftLoadGuidance(plan: Plan, member: Member): Plan {
  if (member.rehab || plan.goal === "rehab" || member.goal === "rehab") return plan;
  // Older cards and manually reclassified exercises inherited the resistance default.
  const legacyDefault = (exercise: Exercise) => exercise.kind !== "resistance" && exercise.load === defaultLoads.resistance &&
    !exercise.sourceQuote.trim();
  if (!plan.sessions.some(session => session.exercises.some(legacyDefault))) return plan;
  return editPlan(plan, draft => {
    for (const exercise of draft.sessions.flatMap(session => session.exercises)) {
      if (legacyDefault(exercise)) exercise.load = defaultLoads[exercise.kind];
    }
  });
}
function canExtendAerobicExercise(exercise: Exercise): boolean {
  if (exercise.kind !== "aerobic" || !["walk", "cycle"].includes(exercise.cardId) || exercise.sourceQuote.trim()) return false;
  const card = CARDS.find(item => item.id === exercise.cardId);
  // Individual instructions can prescribe a maximum duration which the numeric checks do not interpret.
  return !!card && exercise.name === card.name && exercise.purpose === card.purpose && exercise.equipment === card.equipment &&
    exercise.instructions === card.instructions && exercise.intensity === defaultAerobicIntensity &&
    exercise.load === defaultLoads.aerobic && exercise.adjustment === defaultAdjustment;
}
function equipmentAvailable(member: Member, equipment: string): boolean {
  return equipment === "맨몸" || member.equipment.includes(equipment);
}
function setupMatches(member: Member, ex: Exercise): boolean {
  return !missingSettings(ex.equipment, ex.tools).length && !differentSettings(ex.equipment, ex.tools, member.tools).length;
}
export function allowedExercise(allowed: AllowedExercise): Exercise {
  const task=directed(allowed.exerciseId);
  const exercise = makeExercise(allowed.exerciseId, allowed.tools);
  exercise.orderId=keyOf(allowed);
  if (task) return {...exercise, name:task.name, purpose:task.purpose, equipment:task.equipment,
    kind:task.id==='r1-slide'||task.id==='r1-stick'?'mobility':'resistance',
    sets:null,reps:null,minutes:null,restSeconds:null,tools:settingsFor(task.equipment,allowed.tools),
    sideDose:clone(allowed.sideDose??{}),intensity:allowed.intensity,instructions:allowed.instructions,
    load:allowed.load??'',adjustment:allowed.adjustment??''};
  return { ...exercise, name: allowed.name || exercise.name, purpose: allowed.purpose || exercise.purpose, kind: allowed.kind || exercise.kind,
    equipment: allowed.equipment || exercise.equipment, sets: allowed.sets ?? null, reps: allowed.reps ?? null, minutes: allowed.minutes ?? null,
    restSeconds: allowed.restSeconds ?? null, intensity: allowed.intensity, instructions: allowed.instructions,
    load: allowed.load ?? "담당자가 확인한 부하 범위를 그대로 따릅니다. 새로운 중량은 임의로 결정하지 않습니다.",
    adjustment: allowed.adjustment ?? "허용 조건을 벗어나거나 반응이 달라지면 진행을 멈추고 담당자에게 재확인합니다." };
}
function prepareRehabGroups(member: Member, rehab: Rehab, session: Session): Exercise[][] {
  const groups=orderGroups(rehab.allowed);
  if (!groups.length) throw new Error('선택 운동만 있으면 자동 구성하지 않습니다. 직접 작성에서 사용할 지시를 선택하세요.');
  return groups.map(rows=>{
    const options:Exercise[]=[], messages:string[]=[];
    for (const row of rows) {
      const ex=assignStock(member,session,allowedExercise(row),true);
      const issues=equipmentIssues(member,session,ex);
      if (!member.inventory && (!equipmentAvailable(member,ex.equipment) || !setupMatches(member,ex)))
        issues.push({status:'conflict',message:ex.equipment+' 사용 조건 확인'});
      if (!issues.length) { options.push(ex); continue; }
      const actual=member.inventory ? placeAt(member.inventory,session.placeId)?.items.filter(i=>i.equipment===ex.equipment)
        .map(i=>setupLabel(i.equipment,i.tools)).join(', ') : setupLabel(ex.equipment,member.tools);
      const detail=toolKeys(ex.equipment).length ? '허용 설정은 '+setupLabel(ex.equipment,ex.tools)+', 현재 환경은 '+(actual||'사용 불가')+'입니다. ' : '';
      messages.push(ex.name+' · '+detail+issues.map(p=>p.message).join(' '));
    }
    if (!options.length) {
      const purpose=rows[0].exerciseId==='step-up'?'계단 오르기':allowedExercise(rows[0]).purpose;
      throw new Error(session.date+' · '+purpose+'에 확인한 장비로 수행할 수 있는 허용 운동이 없습니다. '+messages.join(' / '));
    }
    return options;
  });
}
function exerciseTiming(ex: Exercise): { active: number; rest: number } {
  const active = ex.kind === "resistance" ? ((ex.sets ?? 0) * (ex.reps ?? 0) * 3 / 60) : (ex.minutes ?? 0);
  const rest = ex.kind === "resistance" ? Math.max(0, (ex.sets ?? 0) - 1) * (ex.restSeconds ?? 0) / 60 : (ex.restSeconds ?? 0) / 60;
  return { active, rest };
}
function exerciseMinutes(exercise: Exercise): number {
  if (sideOf(exercise)) return (sideInfo(exercise)?.seconds??0)/60;
  const { active, rest } = exerciseTiming(exercise);
  return active + rest;
}
function executionSets(ex:Exercise) {
  return sideOf(ex) ? sideInfo(ex)?.sets : ex.sets;
}
export function sessionTimeText(session:Session) {
  return session.exercises.some(e=>e.sideDose) ? secondsLabel(Math.round(sessionMinutes(session)*60)) : Math.ceil(sessionMinutes(session))+'분';
}
export function sessionMinutes(session: Session): number {
  const estimate = session.exercises.reduce((total, exercise, index) => {
    const side=exercise.sideDose && sideInfo(exercise);
    if (side) return total + (side.seconds ?? 0)/60;
    if (everyday(exercise.cardId) || (exercise.blockMinutes !== undefined && !sideOf(exercise) && everyday(exercise.cardId,exercise.name))) return total + (exercise.blockMinutes ?? 0);
    const { active, rest } = exerciseTiming(exercise);
    return total + active + rest + (index ? 0.5 : 0);
  }, 0);
  // Clear calculation noise so an exact whole minute never displays as the next minute.
  return Math.round(estimate * 1e9) / 1e9;
}
export function totals(sessions: Session[]): { sessions: number; minutes: number; sets: number; aerobicMinutes: number } {
  return { sessions: sessions.length, minutes: sessions.reduce((sum, session) => sum + sessionMinutes(session), 0),
    sets: sessions.reduce((sum, session) => sum + session.exercises.reduce((n, ex) => n + (ex.kind === "resistance" ? executionSets(ex) ?? 0 : 0), 0), 0),
    aerobicMinutes: sessions.reduce((sum, session) => sum + session.exercises.reduce((n, ex) => n + (ex.kind === "aerobic" ? ex.minutes ?? 0 : 0), 0), 0) };
}
function trainingProfileIssues(profile: TrainingProfile): string[] {
  const issues: string[] = [];
  if (new Set(profile.familiarResistanceIds).size !== profile.familiarResistanceIds.length ||
      profile.familiarResistanceIds.some(id => !CARDS.some(card => card.id === id && !everyday(id) && card.kind === "resistance"))) {
    issues.push("확인한 저항운동");
  }
  if (profile.aerobicCardId !== null && !["walk", "cycle"].includes(profile.aerobicCardId)) issues.push("현재 유산소 운동");
  return [...issues, ...limitIssues(profile)];
}

function limitIssues(profile: TrainingProfile): string[] {
  const issues: string[] = [];
  if (profile.maxAerobicMinutes !== null && (!finitePositive(profile.maxAerobicMinutes) || profile.maxAerobicMinutes > 240)) {
    issues.push("회당 유산소 시간 상한");
  }
  if (profile.maxResistanceSets !== null && (!wholePositive(profile.maxResistanceSets) || profile.maxResistanceSets > 20)) {
    issues.push("운동당 세트 상한");
  }
  return issues;
}

function rehabLimitProblem(member: Member) {
  const profile = member.trainingProfile;
  if (!member.rehab || !profile || (profile.maxAerobicMinutes == null && profile.maxResistanceSets == null)) return;
  if (!confirmedTraining(member)) return "입력된 운동량 상한의 출처와 확인일을 기본 정보·환경에서 먼저 확인하세요.";
  const invalid = limitIssues(profile);
  if (invalid.length) return invalid.join(" · ") + " 값을 확인하세요.";
}

function resistanceTotals(exercises: Exercise[]) {
  const counts = new Map<string,number>();
  for (const ex of exercises) {
    if (ex.kind !== "resistance") continue;
    const sets = executionSets(ex);
    if (!wholePositive(sets)) continue;
    const id = exerciseIdentity(ex);
    counts.set(id, (counts.get(id) ?? 0) + sets);
  }
  return counts;
}

// Keep every prescribed amount intact. A choice is a whole order, never a partial dose.
// Track only set totals that can still combine with a later order (e.g. left/right).
function boundedOrders(session: Session, groups: Exercise[][], member: Member, profile: TrainingProfile) {
  const cardio = profile.maxAerobicMinutes ?? Infinity;
  const sets = profile.maxResistanceSets ?? Infinity;
  let partial: Exercise[][] = [[]];
  for (const [index, group] of groups.entries()) {
    const future = new Set(groups.slice(index + 1).flat().map(exerciseIdentity));
    const best = new Map<string,{minutes:number; exercises:Exercise[]}>();
    for (const prefix of partial) for (const ex of group) {
      const exercises = [...prefix,ex];
      const slot = {...session, exercises};
      const aerobic = totals([slot]).aerobicMinutes;
      const counts = resistanceTotals(exercises);
      if (aerobic > cardio + 1e-9 || [...counts.values()].some(value => value > sets)) continue;
      const minutes = sessionMinutes(slot);
      if (minutes > member.minutes!) continue;
      const key = JSON.stringify([profile.maxAerobicMinutes == null ? 0 : aerobic,
        profile.maxResistanceSets == null ? [] : [...future].map(id => counts.get(id) ?? 0)]);
      if (!best.has(key) || minutes < best.get(key)!.minutes) best.set(key, {minutes, exercises});
    }
    partial = [...best.values()].map(row => row.exercises);
    if (!partial.length) {
      const caps = [profile.maxAerobicMinutes == null ? "" : "유산소 합계 " + cardio + "분",
        profile.maxResistanceSets == null ? "" : "운동당 " + sets + "세트"].filter(Boolean).join(" · ");
      // Name only mandatory orders that would exceed a limit even without any choice group.
      const required = groups.flat().filter(ex => orderFor(member.rehab!,ex)?.role === "required");
      const excess: string[] = [];
      if (totals([{...session,exercises:required}]).aerobicMinutes > cardio + 1e-9) {
        for (const ex of required) if (ex.kind === "aerobic") excess.push(ex.name + " " + ex.minutes + "분");
      }
      for (const [id,count] of resistanceTotals(required)) {
        if (count > sets) excess.push(required.find(ex=>exerciseIdentity(ex)===id)!.name + " " + count + "세트");
      }
      const conflict = excess.length ? "필수 지시 " + excess.join(", ") + ". " : "";
      throw new Error(session.date + " · " + conflict + "재활 지시의 실행량과 휴식을 유지하면서 확인한 상한(" + caps +
        ", 회당 " + member.minutes + "분)을 지키는 구성이 없습니다. 담당자와 지시 및 상한을 다시 확인하세요.");
    }
  }
  return partial[0];
}

function usableResistance(env: Member, card: Pick<Card,'id'|'equipment'>) {
  return (!env.inventory || card.id !== 'wall-push' || env.equipment.includes('벽')) &&
    equipmentAvailable(env, card.equipment) && !missingSettings(card.equipment, env.tools).length;
}

function resistanceMismatch(ex: Exercise, ids: string[]) {
  const name = normalizedExerciseName(ex.name);
  const named = CARDS.find(card=>normalizedExerciseName(card.name)===name);
  if (ex.kind!=='resistance' && named?.kind!=='resistance' && !CARDS.some(c=>c.id===ex.cardId && c.kind==='resistance')) return;
  if (!named) return 'unknown';
  if (named.kind!=='resistance' || ex.kind!==named.kind || named.equipment!==ex.equipment ||
      (ex.cardId!=='custom' && ex.cardId!==named.id) || !ids.includes(named.id)) return 'conflict';
}

export function confirmedTraining(member: Member) {
  return factReady(member.information);
}

function weekdayProblem(member: Member) {
  const days = member.availableWeekdays;
  if (days == null) return;
  if (!validWeekdays(days)) return "운동 가능한 요일을 중복 없이 하나 이상 선택하세요.";
  const rehab = member.rehab || member.goal === "rehab";
  const requested = rehab ? member.rehab?.sessionsPerWeek : member.preferredDaysPerWeek;
  if (requested != null && requested > days.length)
    return (rehab ? "재활 지시" : "희망") + " 횟수 주 " + requested + "회에 비해 운동 가능 요일이 " + days.length + "일뿐입니다. 요일이나 횟수를 다시 확인하세요.";
}

function draftRequestIssues(member: Member) {
  const issues: {status: "conflict" | "unknown"; detail: string; memberField: string}[] = [];
  if (member.rehab || member.goal === "rehab") return issues;
  const { preferredDaysPerWeek: days, preferredMinutes: minutes, trainingProfile: profile } = member;
  if (days != null && (!wholePositive(days) || days > 7 || days > (member.daysPerWeek ?? 7))) {
    issues.push({status:"conflict", detail:"희망 횟수는 주당 가능 횟수 이내의 1~7회 정수로 입력하세요.", memberField:"daysPerWeek"});
  }
  if (minutes != null && (!finitePositive(minutes) || minutes < 1 || minutes > (member.minutes ?? 240))) {
    issues.push({status:"conflict", detail:"희망 시간은 1분 이상, 회당 가능 시간 이내로 입력하세요.", memberField:"minutes"});
  }
  const start = profile?.startAerobicMinutes;
  if (start != null) {
    if (!profile?.aerobicCardId || !confirmedTraining(member))
      issues.push({status:"unknown", detail:"유산소 시작 시간을 쓰려면 걷기나 자전거를 선택하고 기본 정보·환경의 내용과 출처, 확인일을 확인하세요.", memberField:"information"});
    if (!finitePositive(start) || start < 0.1 || start > 240 || start > (profile?.maxAerobicMinutes ?? 240))
      issues.push({status:"conflict", detail:"유산소 시작 시간은 0.1~240분 사이에서 회당 유산소 상한 이내로 입력하세요.", memberField:"information"});
    else if (start > (member.minutes ?? 240) || start > (minutes ?? 240))
      issues.push({status:"conflict", detail:"유산소 시작 시간이 회당 가능 시간 또는 희망 시간을 넘습니다. 합의한 분량과 일정을 다시 확인하세요.", memberField:"information"});
  }
  return issues;
}

function selectionProblem(member: Member) {
  const profile = member.trainingProfile;
  if (!profile?.familiarOnly || member.rehab || member.goal === 'rehab') return;
  if (!profile.familiarResistanceIds.length) return '회원 정보에서 수행을 확인한 저항운동을 하나 이상 선택하세요.';
  if (!confirmedTraining(member))
    return '회원 정보에서 기본 정보·환경의 내용과 출처, 실제 확인일을 기록하고 다시 확인하세요.';
  if (trainingProfileIssues(profile).length) return '회원 정보에서 확인한 동작과 시작 분량을 다시 확인하세요.';
}

export function resistanceSelection(member: Member, session: Session) {
  const profile = member.trainingProfile;
  if (member.rehab || member.goal === 'rehab' || !profile?.familiarOnly) return;
  const problem = selectionProblem(member);
  const env = sessionEnvironment(member,session);
  const cards = CARDS.filter(card=>profile.familiarResistanceIds.includes(card.id));
  const available = cards.filter(card=>usableResistance(env,card));
  const missing = cards.filter(card=>!available.includes(card)).map(card=>
    card.name+' ('+(card.id==='wall-push' ? '벽' : card.equipment)+')');
  const place = member.inventory && placeAt(member.inventory,session.placeId)?.name;
  return { available, missing, problem: problem || (!available.length
    ? [session.date,place,'사용할 수 있는 확인 동작이 없습니다.',missing.join(', '),
      '장비의 설정과 사용 기간, 회차 장소를 확인하세요.'].filter(Boolean).join(' · ') : undefined) };
}

// One movement per purpose. Count actual selections so a missed loan window
// cannot advance the rotation. Ties follow catalog order.
function rotateResistance(cards: Card[], counts: Map<string, number>, repeat: boolean): string[] {
  const count = (key:string)=>counts.get(key) ?? 0;
  const byPurpose = new Map<string,Card>();
  for (const card of cards) {
    const current = byPurpose.get(card.purpose);
    if (!current || (!repeat && count(card.id)<count(current.id))) byPurpose.set(card.purpose,card);
  }
  return [...byPurpose.values()].sort((a,b)=>count(a.purpose)-count(b.purpose)).slice(0,3).map(card=>{
    for (const key of [card.purpose,card.id]) counts.set(key,count(key)+1);
    return card.id;
  });
}

function familiarResistance(member: Member, fallbackId: string, counts: Map<string, number>, profile?: TrainingProfile): string {
  const purpose = CARDS.find(card => card.id === fallbackId)?.purpose;
  const candidates = CARDS.filter(card => !everyday(card.id) && card.kind === "resistance" && card.purpose === purpose &&
    profile?.familiarResistanceIds.includes(card.id) &&
    usableResistance(member,card));
  if (!candidates.length) return fallbackId;
  const count = (card:Card) => counts.get(card.id) ?? 0;
  if (member.goal !== "strength") candidates.sort((a,b) => count(a) - count(b));
  const selected = candidates[0];
  counts.set(selected.id, count(selected) + 1);
  return selected.id;
}

export function generatePlan(member: Member, startDate: string, weeks = 4): Plan {
  const plan = emptyPlan(member, startDate, weeks); plan.origin = "generated";
  if (!Number.isInteger(member.daysPerWeek) || (member.daysPerWeek ?? 0) < 1 || (member.daysPerWeek ?? 8) > 7 || !Number.isFinite(member.minutes) || (member.minutes ?? 0) <= 0) {
    throw new Error("확인한 주당 횟수(1~7회)와 회당 시간을 입력하세요.");
  }
  if (member.age === null || member.age < 18) throw new Error("현재 자동 초안은 성인 범위입니다. 나이를 확인하거나 직접 계획을 구성하세요.");
  const rehab = member.rehab !== null || member.goal === "rehab";
  if (rehab) {
    const errors=member.rehab ? rehabIssues(member.rehab) : ['허용표 필요'];
    if(errors.length) throw new Error('프로토콜의 출처·현재 단계·기능·허용 운동과 실행량을 확인하세요. '+errors.join(' / '));
    if ((member.rehab!.sessionsPerWeek??0)>member.daysPerWeek!) throw new Error('지시한 주당 구성 횟수가 회원의 가능 횟수를 넘습니다.');
  }
  const problem = selectionProblem(member);
  if (problem) throw new Error(problem);
  const limitProblem = rehabLimitProblem(member);
  if (limitProblem) throw new Error(limitProblem);
  const unavailable = weekdayProblem(member);
  if (unavailable) throw new Error(unavailable);
  const requests = draftRequestIssues(member);
  if (requests.length) throw new Error(requests.map(issue => issue.detail).join(" "));
  const profile = !rehab && confirmedTraining(member) ? member.trainingProfile : undefined;
  if (profile && trainingProfileIssues(profile).length) {
    throw new Error(`초안에 반영할 수행 정보를 확인하세요. ${trainingProfileIssues(profile).join(" · ")}`);
  }
  const requested = rehab ? member.rehab!.sessionsPerWeek ?? member.rehab!.maxSessionsPerWeek! : member.preferredDaysPerWeek ?? member.daysPerWeek!;
  const frequency = Math.min(requested, member.daysPerWeek!, member.availableWeekdays?.length ?? 7);
  const patterns = weekPatterns(startDate, member.availableWeekdays, frequency);
  // A loan window can disqualify the best-spaced pattern. Try each complete
  // pattern with fresh selection counters, preserving each session's place.
  let firstError: Error | undefined;
  for (const offsets of patterns) {
    try {
      return composePattern(member, {...plan, sessions:[]}, offsets, profile);
    } catch (error) {
      if (!member.inventory || !(error instanceof Error)) throw error;
      firstError ??= error;
    }
  }
  // Loan windows may require different weekdays. A failed attempt must not
  // consume movement rotations or leave partly built sessions in the plan.
  if (member.inventory && weeks>1 && patterns.length>1) {
    let counts=new Map<string,number>();
    for (let week=0; week<weeks; week++) {
      let failure: Error | undefined;
      for (const offsets of patterns) {
        const trial=new Map(counts);
        try {
          const part=composePattern(member,{...plan,sessions:[]},offsets,profile,trial,week);
          counts=trial;
          plan.sessions.push(...part.sessions);
          plan.progression=part.progression;
          failure=undefined;
          break;
        } catch (error) {
          if (!(error instanceof Error)) throw error;
          failure ??= error;
        }
      }
      if (failure) throw failure;
    }
    return plan;
  }
  throw firstError ?? new Error("운동 가능 요일과 주당 횟수를 확인하세요.");
}

function composePattern(member: Member, plan: Plan, offsets: number[], profile?: TrainingProfile,
                        occurrences=new Map<string,number>(), onlyWeek?:number) {
  const {startDate, weeks} = plan;
  const rehab = member.rehab !== null;
  const strength = member.goal === "strength" || member.goal === "hypertrophy";
  const owner = member;
  const frequency = offsets.length;
  const limit = member.preferredMinutes ?? member.minutes!;
  const startAerobic = profile?.startAerobicMinutes;
  const includeAerobic = !strength || startAerobic != null;
  for (let week = onlyWeek ?? 0; week < (onlyWeek==null ? weeks : onlyWeek+1); week++) {
    for (let day = 0; day < frequency; day++) {
      const session: Session = { id: createEntryId(), date: addDays(startDate, week * 7 + offsets[day]), title: `${week + 1}주 · ${day + 1}회`, exercises: [] };
      if (owner.inventory) {
        const place = placeAt(owner.inventory, owner.inventory.weekly[day]);
        const problem = placeIssue(owner.inventory, place);
        if (problem) throw new Error(session.date + " · " + problem.message);
        session.placeId = place!.id;
      }
      const member = sessionEnvironment(owner, session);
      if (!rehab && includeAerobic && profile?.aerobicCardId === "cycle" && !equipmentAvailable(member, "자전거"))
        throw new Error(session.date + " · 확인한 유산소 운동에 자전거가 필요합니다. 사용 가능한 장비나 실제로 확인한 활동을 다시 확인하세요.");
      const observedHinge = profile?.familiarResistanceIds.includes("barbell-rdl") &&
        equipmentAvailable(member, "바벨") && !missingSettings("바벨", member.tools).length;
      const rehabGroups = rehab ? prepareRehabGroups(member, member.rehab!, session) : null;
      if (rehabGroups) {
        // Required orders stay separate. Only explicit choice groups can rotate.
        session.exercises = rehabGroups.map(options => options[day % options.length]);
        const limits = member.trainingProfile;
        if (limits && (limits.maxAerobicMinutes != null || limits.maxResistanceSets != null)) {
          const exceeds = totals([session]).aerobicMinutes > (limits.maxAerobicMinutes ?? Infinity) + 1e-9 ||
            [...resistanceTotals(session.exercises).values()].some(count => count > (limits.maxResistanceSets ?? Infinity));
          if (exceeds || sessionMinutes(session) > member.minutes!)
            session.exercises = boundedOrders(session, rehabGroups, member, limits);
        } else if (sessionMinutes(session) > member.minutes!) {
          session.exercises = rehabGroups.map(options => options.reduce((fastest, option) =>
            exerciseMinutes(option) < exerciseMinutes(fastest) ? option : fastest));
        }
        if (sessionMinutes(session) > member.minutes!) {
          throw new Error("회당 가능 시간 안에 확인된 재활 운동의 실행량과 휴식을 담을 수 없습니다. 담당자와 허용 구성 또는 시간을 재확인하세요.");
        }
        session.exercises = session.exercises.map(exercise => ({ ...clone(exercise), id: createEntryId() }));
      } else {
        const squat = member.equipment.includes("덤벨") ? "goblet-squat" : member.equipment.includes("의자") ? "chair-squat" : "squat";
        const pull = member.equipment.includes("밴드") && !missingSettings("밴드", member.tools).length ? "band-row" : member.equipment.includes("덤벨") ? "dumbbell-row" : "bird-dog";
        const main: [Card, string][] = [
          (day % 2 || (frequency === 1 && observedHinge && week % 2)) ? [machineCards.hipThrust, "bridge"] : [machineCards.legPress, squat],
          [machineCards.chestPress, "wall-push"],
          [machineCards.seatedRow, pull],
        ];
        const warm = makeExercise("warm-up"); warm.minutes = 3;
        const cool = makeExercise("cool-down"); cool.minutes = 2;
        const selection = resistanceSelection(owner,session);
        if (selection?.problem) throw new Error(selection.problem);
        const ids = selection ? rotateResistance(selection.available,occurrences,member.goal === "strength") : main.map(([machine, fallbackId]) => {
          const availableId = equipmentAvailable(member, machine.equipment) ? machine.id : fallbackId;
          return familiarResistance(member, availableId, occurrences, profile);
        });
        const resistance = ids.map(id => {
          const exercise = makeExercise(id, member.tools);
          exercise.reps = member.goal === "strength" ? 6 : member.goal === "hypertrophy" ? 10 : 8;
          exercise.sets = Math.min(exercise.sets!, profile?.maxResistanceSets ?? exercise.sets!);
          return assignStock(owner, session, exercise);
        }).filter(ex => !member.inventory || ex.cardId !== "wall-push" || !!ex.allocation?.support);
        session.exercises = [warm, ...resistance, cool];
        const preferAerobic = member.goal === "body_composition" && !!profile?.aerobicCardId;
        if (includeAerobic) {
          const aerobic = makeExercise(profile?.aerobicCardId ?? (member.equipment.includes("자전거") && day % 2 ? "cycle" : "walk"));
          // An upper bound never raises the default. Only an explicit agreement can do so.
          const budget = preferAerobic ? 20 : Math.max(1, Math.floor(limit - sessionMinutes(session) - 0.5));
          aerobic.minutes = startAerobic ?? Math.min(profile?.maxAerobicMinutes ?? 20, 20, budget);
          session.exercises.splice(preferAerobic ? 1 : session.exercises.length - 1, 0, assignStock(owner, session, aerobic));
        }
        // Retain each movement, its rest and any agreed aerobic duration.
        while (sessionMinutes(session) > limit) {
          const aerobic = startAerobic == null && session.exercises.find(ex => ex.kind === "aerobic" && (ex.minutes ?? 0) > 1);
          const resistance = session.exercises.find(ex => ex.kind === "resistance" && (ex.sets ?? 0) > 1);
          if (resistance && (preferAerobic || !aerobic)) resistance.sets!--;
          else if (aerobic) aerobic.minutes = Math.max(1, aerobic.minutes! - 1);
          else break;
        }
        if (sessionMinutes(session) > limit) {
          if (startAerobic != null) throw new Error(session.date + " · 합의한 유산소 " + startAerobic +
            "분과 준비·저항운동·휴식·정리를 " + limit + "분 안에 담을 수 없습니다. 시작 분량과 일정 또는 운동 구성을 다시 확인하세요.");
          throw new Error("현재 시간 안에 준비·본운동·정리를 담는 후보가 없습니다. 시간을 늘리거나 직접 세션을 구성하세요.");
        }
      }
      plan.sessions.push(session);
    }
  }
  if (rehab) plan.progression = member.rehab!.progression;
  return plan;
}
export function editPlan(plan: Plan, update: (draft: Plan) => void): Plan {
  const next = clone(plan); update(next); next.id = plan.id; next.revision = plan.revision + 1;
  for (const s of next.sessions) {
    if (!s.circuit) continue;
    const prior=plan.sessions.find(row=>row.id===s.id);
    if (!prior || prior.date!==s.date || prior.placeId!==s.placeId || JSON.stringify(prior.exercises)!==JSON.stringify(s.exercises)){
      s.circuit.observation='unknown';
      s.circuit.checkedFor='';
    }
  }
  return next;
}
export function reviewKey(member: Member, plan: Plan, bodyRevision = 0): string {
  // Compare the complete input as well as counters: caller mistakes cannot revive stale results.
  return JSON.stringify({ policy: POLICY_VERSION, member, plan, bodyRevision });
}
export function reviewIsCurrent(review: Review | null, member: Member, plan: Plan, bodyRevision = 0): boolean {
  return !!review && review.key === reviewKey(member, plan, bodyRevision) && review.policyVersion === POLICY_VERSION;
}
function finitePositive(value: number | null | undefined): value is number { return typeof value === "number" && Number.isFinite(value) && value > 0; }
function wholePositive(value: number | null | undefined): value is number { return finitePositive(value) && Number.isInteger(value); }
function blockTimeReady(ex: Exercise) {
  return finitePositive(ex.blockMinutes) && ex.blockMinutes * 60 > Math.max(0,(ex.sets ?? 0)-1) * (ex.restSeconds ?? 0);
}
export function sessionTimingReady(session: Session, rehab?:Rehab|null): boolean {
  if (rehab && pendingComparison(rehab,session)) return false;
  return session.exercises.length > 0 && session.exercises.every(exercise =>
    sideOf(exercise) ? sideInfo(exercise)?.seconds != null :
    (!everyday(exercise.cardId,exercise.name) || blockTimeReady(exercise)) &&
    exercise.restSeconds !== null && Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0 &&
    (exercise.kind === "resistance" ? wholePositive(exercise.sets) && wholePositive(exercise.reps) : finitePositive(exercise.minutes)));
}
export function factReady(fact: Fact, allowNA = false, today = seoulDate()): boolean {
  if (unresolved(fact.source) || !validDate(fact.confirmedAt) || fact.confirmedAt > today) return false;
  return (allowNA && fact.status === "not_applicable") || (fact.status === "confirmed" && !unresolved(fact.value));
}
export function ambiguousIntensity(value: string): boolean {
  const range = /(?:0\s*[~–—-]\s*10|6\s*[~–—-]\s*20)/.test(value);
  if (/\d/.test(value) && /RPE|자각적?\s*노력|노력\s*척도/i.test(value) && !range) return true;
  if (/%/.test(value) && !/HRmax|HRR|최대\s*심박|심박\s*예비|1\s*RM|최대\s*반복/i.test(value)) return true;
  return /^\s*\d+(?:\.\d+)?\s*$/.test(value);
}
function rehabIssues(rehab: Rehab): string[] {
  const issues: string[] = [];
  if (rehab.status !== "confirmed") issues.push("프로토콜 확인 상태");
  for (const field of ["protocol", "version", "source", "stage", "functionalStatus", "restrictions", "progression", "confirmedBy"] as const) if (unresolved(rehab[field])) issues.push(({protocol:"프로토콜",version:"버전",source:"출처",stage:"현재 단계",functionalStatus:"기능·동반 처치",restrictions:"제한",progression:"진행 조건",confirmedBy:"확인자"})[field]);
  if (!validDate(rehab.confirmedAt) || rehab.confirmedAt>seoulDate()) issues.push("확인일 · 오늘까지");
  if (!wholePositive(rehab.maxSessionsPerWeek) || rehab.maxSessionsPerWeek > 7) issues.push("허용 주당 횟수");
  if (!rehab.allowed.length) issues.push("허용 운동");
  issues.push(...orderIssues(rehab,row=>row.exerciseId==='step-up'?'계단 오르기':allowedExercise(row).purpose));
  for (const allowed of rehab.allowed) {
    const ex = allowedExercise(allowed);
    const task=directed(allowed.exerciseId);
    if (task) {
      if(!allowed.variantConfirmed) issues.push(task.name+" · 동작과 수행 조건 대조");
      const info=sideInfo(ex)!;
      for(const problem of info.issues) issues.push(task.name+' · '+problem.message);
      if (!allowed.orderId || [ex.intensity,ex.instructions,ex.load,ex.adjustment].some(unresolved) ||
          ambiguousIntensity(ex.intensity) || missingOrderGrade(allowed) || missingSettings(task.equipment,ex.tools).length ||
          (task.equipment==='밴드' && noAnchor(ex.tools?.bandAnchor)))
        issues.push(task.name+' · 설정·고정·강도·범위·부하·중단 조건 확인');
      if ([allowed.sets,allowed.reps,allowed.minutes,allowed.restSeconds,allowed.unitKg,allowed.units,
           allowed.maxMinutes,allowed.maxReps,allowed.maxSets,allowed.minMinutes,allowed.minSets,allowed.minReps].some(x=>x!=null))
        issues.push(task.name+' · 좌우 지시와 일반 실행량을 함께 사용할 수 없습니다.');
      continue;
    }
    const card = CARDS.find(c => c.id === allowed.exerciseId);
    if (!card || everyday(allowed.exerciseId,ex.name)) issues.push("일반·생활 운동은 재활 허용표 지원 범위 밖입니다.");
    if (allowed.unitKg != null || allowed.units != null) {
      if (ex.equipment!=="덤벨" || !finitePositive(allowed.unitKg) || !wholePositive(allowed.units)) issues.push("허용 덤벨 무게와 개수");
    }
    if (card && toolKeys(card.equipment).length) {
      if (card.equipment !== ex.equipment || card.kind !== ex.kind || card.name !== ex.name ||
          missingSettings(card.equipment, allowed.tools).length ||
          [allowed.load, allowed.adjustment, allowed.instructions, allowed.intensity].some(v => unresolved(v ?? "")))
        issues.push(`${card.name}의 장비 설정·부하·중단 조건`);
    }
    if ([ex.name,ex.purpose,ex.intensity,ex.instructions,ex.load,ex.adjustment].some(unresolved) || ambiguousIntensity(ex.intensity)) issues.push(`${ex.name}의 강도·척도·수행 범위`);
    if (ex.kind === "resistance" ? !wholePositive(ex.sets) || !wholePositive(ex.reps) : !finitePositive(ex.minutes)) issues.push(`${ex.name}의 실행량`);
    if (ex.restSeconds === null || !Number.isFinite(ex.restSeconds) || ex.restSeconds < 0) issues.push(`${ex.name}의 휴식`);
    if ((allowed.minSets != null && (!wholePositive(allowed.minSets) || (ex.sets ?? 0) < allowed.minSets)) ||
      (allowed.minReps != null && (!wholePositive(allowed.minReps) || (ex.reps ?? 0) < allowed.minReps)) ||
      (allowed.minMinutes != null && (!finitePositive(allowed.minMinutes) || (ex.minutes ?? 0) < allowed.minMinutes))) issues.push(`${ex.name}의 용량 하한`);
    if ((allowed.maxSets != null && (!wholePositive(allowed.maxSets) || (ex.sets ?? 0) > allowed.maxSets)) ||
      (allowed.maxReps != null && (!wholePositive(allowed.maxReps) || (ex.reps ?? 0) > allowed.maxReps)) ||
      (allowed.maxMinutes != null && (!finitePositive(allowed.maxMinutes) || (ex.minutes ?? 0) > allowed.maxMinutes))) issues.push(`${ex.name}의 용량 상한`);
  }
  return issues;
}
function exerciseIdentity(exercise: Exercise): string {
  if (exercise.cardId && exercise.cardId !== "custom") return exercise.cardId;
  const movement = everyday(exercise.cardId,exercise.name);
  if (movement) return movement.id;
  const name = normalizedExerciseName(exercise.name);
  const recognized = CARDS.find(card => card.kind === exercise.kind && normalizedExerciseName(card.name) === name);
  return recognized?.id ?? `custom:${exercise.kind}:${name}`;
}
const executionTextFields = ["name", "purpose", "instructions", "intensity", "load", "adjustment"] as const;

// Date differences describe the calendar, not elapsed hours or clearance.
function adjacentSessions(plan: Plan) {
  const rows = plan.sessions.filter(s=>validDate(s.date)).sort((a,b)=>a.date.localeCompare(b.date));
  return rows.slice(1).map((right,i)=>{
    const left = rows[i];
    const work = (s:Session)=>s.exercises.filter(e=>!['warm-up','cool-down'].includes(e.cardId));
    const before = work(left);
    const common = new Set<string>();
    for (const ex of work(right)) {
      if (ex.name.trim() && before.some(prev=>exerciseIdentity(prev)===exerciseIdentity(ex)))
        common.add(ex.name.trim());
      else if (ex.purpose.trim() && before.some(prev=>prev.purpose.trim()===ex.purpose.trim()))
        common.add('목적 '+ex.purpose.trim());
    }
    const labels = [...common].slice(0,4).map(s=>s.length>48?s.slice(0,47)+'…':s);
    if (common.size>4) labels.push('외 '+(common.size-4)+'건');
    return { left, right, gap:daysBetween(left.date,right.date), overlap:labels.join(', ') };
  });
}

function changedIntervals(plan:Plan, moved:Map<string,string>) {
  return adjacentSessions(plan).flatMap(({left,right,gap,overlap})=>{
    const a=moved.get(left.id) ?? left.date, b=moved.get(right.id) ?? right.date;
    const next=daysBetween(a,b);
    if (gap===next) return [];
    return [a+' ~ '+b+' · 날짜 간격 '+gap+'일 → '+next+'일'+(overlap?' · 공통 '+overlap:'')];
  });
}

export function reviewPlan(member: Member, plan: Plan, bodyRevision = 0): Review {
  const findings: Finding[] = [];
  const add = (status: Finding["status"], blocking: boolean, title: string, detail: string, location: Partial<Finding> = {}) => {
    findings.push({ id: `finding-${findings.length + 1}`, status, blocking, title, detail, ...location });
  };
  if (!wholePositive(member.age) || member.age! > 120) add("unknown", true, "나이 확인 필요", "실제 나이를 확인하세요.", { memberField: "age" });
  else if (member.age! < 18) add("unsupported", true, "성인 외 자동 추천은 지원 밖", "청소년·아동 경로의 콘텐츠와 절차는 검증 전입니다.", { memberField: "age" });
  for (const field of ["information", "health", "restrictions"] as const) {
    const fact = member[field];
    if (!factReady(fact, field !== "information")) add(fact.status === "conflict" ? "conflict" : "unknown", true,
      `${{ information: "회원 정보", health: "현재 증상·건강 관련 확인", restrictions: "운동 제한" }[field]} 확인 필요`, "확인 내용과 출처, 오늘까지의 실제 확인일을 기록하세요. 미확인과 해당 없음은 다릅니다.", { memberField: field });
  }
  if (unresolved(member.experience)) add("unknown",true,"경험·현재 활동 확인 필요","운동 경험과 수행 가능한 동작을 확인한 뒤 기본 정보·환경을 다시 확인하세요.",{memberField:"experience"});
  if (unresolved(member.activity)) add("unknown",true,unresolved(member.experience)?"최근 활동 확인 필요":"경험·현재 활동 확인 필요",
    "최근 활동 빈도와 시간을 기록한 뒤 기본 정보·환경을 다시 확인하세요.",{memberField:"activity"});
  if (member.restrictions.status==='not_applicable' && member.restrictions.value.trim())
    add("conflict",true,"제한 없음과 기록된 내용이 함께 있음","이전 제한 내용과 출처를 대조하고 상태를 정정하세요.",{memberField:"restrictions"});
  if (!wholePositive(member.daysPerWeek) || member.daysPerWeek! > 7 || !finitePositive(member.minutes)) add("unknown", true, "횟수·시간 확인 필요", "주당 1~7회와 회당 가능한 시간을 입력하세요.", { memberField: "daysPerWeek" });
  if (plan.goal !== member.goal) add("conflict", true, "회원 목표와 계획 목표가 다름", "목표에 맞게 계획을 수정하거나 새 초안을 구성하세요.", { planField: "setup" });
  if (!validDate(plan.startDate) || !Number.isInteger(plan.weeks) || plan.weeks < 1 || plan.weeks > 8) add("unknown", true, "계획 기간 확인 필요", "유효한 시작일과 1~8주 범위를 사용하세요.", { planField: "setup" });
  if (!validDate(plan.checkpoint) || !plan.progression.trim()) add("unknown", true, "재확인 시점·진행 조건 필요", "일정만으로 증량하지 않고 반응과 조건을 확인할 시점을 정하세요.", { planField: "period" });
  if (!plan.sourceConfirmed) add("unknown", true, "읽힌 계획 확인 대기", "원문과 항목·단위·강도를 대조하고 누락을 직접 수정한 뒤 확인하세요.", { planField: "source" });
  if (!plan.sessions.length) add("unknown", true, "실행할 세션이 없음", "세션과 운동 항목을 추가하세요.", { planField: "schedule" });
  const rehab = member.rehab;
  if (rehab !== null || member.goal === "rehab") {
    const errors=rehab ? rehabIssues(rehab) : ['프로토콜과 담당자 허용표를 입력하세요.'];
    if(errors.length) add(rehab?.status==='conflict'?'conflict':'unknown',true,'필수 재활 정보 확인 필요',errors.join(' / '),{memberField:'rehab'});
    if(rehab && plan.progression!==rehab.progression) add('conflict',true,'재활 진행 조건 불일치','기간 목표에서 현재 담당자의 진행 조건을 반영하세요.',{planField:'period'});
    add("option", false, "담당자가 제공한 허용 범위만 검사", "제품이 프로토콜 자체의 타당성이나 재활 단계를 추천하지 않습니다. 허용 범위의 수기 구성과 명시 충돌 검사입니다.");
  }
  const profile = !rehab && member.goal !== "rehab" && factReady(member.information) ? member.trainingProfile : undefined;
  const weekdayIssue = weekdayProblem(member);
  if (weekdayIssue) add("conflict", true, "운동 가능 요일 확인", weekdayIssue, {memberField:"availableWeekdays"});
  const days = validWeekdays(member.availableWeekdays) ? member.availableWeekdays : null;
  const requests = draftRequestIssues(member);
  for (const request of requests) add(request.status, true, "희망 일정·시작 분량 확인", request.detail, {memberField:request.memberField});
  const compareRequest = !rehab && member.goal !== "rehab" && !requests.length;
  const problem = selectionProblem(member);
  if (problem) add('unknown',true,'저항운동 선택 조건 확인',problem,{memberField:'information'});
  const limitProblem = rehabLimitProblem(member);
  if (limitProblem) add("unknown",true,"재활과 함께 적용할 운동량 상한 확인",limitProblem,{memberField:"information"});
  const limits = rehab && !limitProblem && confirmedTraining(member) ? member.trainingProfile : profile;
  const profileIssues = profile ? trainingProfileIssues(profile) : [];
  if (profileIssues.length) add("unknown", true, "수행 정보 확인 필요", profileIssues.join(" · "), { memberField: "information" });
  if (profile?.familiarResistanceIds.length && plan.origin === "generated") {
    const unavailable = CARDS.filter(card => profile.familiarResistanceIds.includes(card.id) &&
      !plan.sessions.some(session => {
        const env = sessionEnvironment(member, session);
        return usableResistance(env,card);
      }));
    if (unavailable.length) add("option", false, "확인한 동작 중 장비 또는 설정이 빠진 항목", `현재 장비로 반영할 수 없는 동작은 ${unavailable.map(card => card.name).join(", ")}입니다. 초안의 다른 동작은 첫 수행에서 확인하세요.`, { memberField: "information" });
  }
  if (member.restrictions.status === "confirmed" && member.restrictions.value.trim() && !rehab) {
    add("unknown", true, "서술형 제한의 적용 범위 확인 필요", "서술형 건강 제한을 자동으로 해석해 해제할 수 없습니다. 담당자가 확인한 허용 운동·용량을 재활 범위에 입력하거나 실제 제한이 없음을 출처와 함께 정정하세요.", { memberField: "restrictions" });
  }
  const sessionIds = new Set<string>(), exerciseIds = new Set<string>();
  for (const session of plan.sessions) {
    const loc = { sessionId: session.id };
    if (days && validDate(session.date) && !days.includes(isoWeekday(session.date))) {
      const label = weekdayNames[isoWeekday(session.date)-1];
      const available = weekdayNames.filter((_,i) => days.includes(i+1)).join("·");
      add("conflict",true,"운동 가능 요일 밖", session.date + " (" + label + ") · 가능한 요일 " + available + ". 회차 날짜를 다시 선택하세요.", {...loc,planField:"schedule"});
    }
    const operation=circuitFindings(member,session);
    if (operation.length) {
      const status=operation.some(i=>i.status==='unsupported')?'unsupported':operation.some(i=>i.status==='conflict')?'conflict':'unknown';
      const messages=operation.filter(i=>i.status===status).map(i=>i.message);
      add(status,true,session.date+' 그룹 순환표 확인',messages.slice(0,3).join(' / ')+
        (operation.length>3?' 외 '+(operation.length-Math.min(messages.length,3))+'건':''),{...loc,planField:'circuit'});
    }
    if (member.inventory) {
      const problem = placeIssue(member.inventory, placeAt(member.inventory, session.placeId));
      if (problem) add(problem.status,true,"회차 장소 확인",problem.message,loc);
    }
    if (member.inventory && !rehab && !profile?.familiarOnly && plan.origin==="generated" && !session.exercises.some(e=>e.purpose==="상체 밀기"))
      add("option",false,"상체 밀기가 없는 회차",session.date+" · 벽이나 해당 머신을 사용할 수 있는지, 이 회차에 해당 동작이 필요한지 확인하세요.",loc);
    if (sessionIds.has(session.id)) add("conflict", true, "세션 식별자 중복", "중복 세션을 다시 추가하세요.", loc); sessionIds.add(session.id);
    if (!validDate(session.date) || !validDate(plan.startDate) || daysBetween(plan.startDate, session.date) < 0 || daysBetween(plan.startDate, session.date) >= plan.weeks * 7) add("conflict", true, "일정이 계획 기간 밖", "세션 날짜를 계획 시작일부터 기간 마지막 날 사이로 옮기세요.", {...loc,planField:"schedule"});
    if (!session.exercises.length) add("unknown", true, "빈 세션", "운동을 추가하거나 휴식일이면 세션을 삭제하세요.", loc);
    if (finitePositive(member.minutes) && sessionTimingReady(session,rehab) && sessionMinutes(session) > member.minutes) add("conflict", true, "회당 시간 제한 초과", `휴식·전환 포함 약 ${session.exercises.some(sideOf) ? sessionTimeText(session) : sessionMinutes(session).toFixed(1)+"분"} / 확인한 상한 ${member.minutes}분. ${session.exercises.some(sideOf) ? sideTimingHint : session.exercises.some(e=>everyday(e.cardId,e.name)) ? timingHint : "반복당 3초, 운동 간 전환 30초의 추정입니다."}`, loc);
    if (compareRequest && member.preferredMinutes != null && sessionTimingReady(session) && sessionMinutes(session) > member.preferredMinutes) {
      add("option", false, "희망 시간 초과", session.date + " · 예상 " + sessionTimeText(session) + " / 희망 " + member.preferredMinutes +
        "분 이내. 조정이 필요한지 확인하세요.", loc);
    }
    if (compareRequest && profile?.startAerobicMinutes != null && sessionTimingReady(session)) {
      const aerobic = session.exercises.filter(ex => ex.kind === "aerobic");
      if (aerobic.some(ex => ex.cardId !== profile.aerobicCardId) || Math.abs(totals([session]).aerobicMinutes - profile.startAerobicMinutes) > 1e-9)
        add("option", false, "합의한 유산소 시작 분량과 다름", session.date + " · 시작 기준 " +
          (profile.aerobicCardId === "walk" ? "걷기" : "고정식 자전거") + " " + profile.startAerobicMinutes +
          "분 / 현재 " + (aerobic.map(ex => ex.name + " " + ex.minutes + "분").join(", ") || "유산소 없음") +
          ". 의도한 변경인지 확인하세요.", loc);
    }
    if (profile?.familiarOnly && !problem && plan.origin==='generated' && !session.exercises.some(ex=>ex.kind==='resistance'))
      add('unknown',true,'확인한 저항운동이 없는 회차',session.date+' · 확인 목록에서 이 장소에 맞는 동작을 추가하세요.',loc);
    if (limits && !profileIssues.length) {
      const action = rehab ? "담당자와 재활 지시 및 상한을 다시 확인하세요." : "활동 시간을 조정하세요.";
      const aerobicMinutes = totals([session]).aerobicMinutes;
      if (limits.maxAerobicMinutes != null && aerobicMinutes > limits.maxAerobicMinutes + 1e-9) {
        add("conflict", true, "확인한 회당 유산소 시간 상한 초과",
          `유산소 ${aerobicMinutes}분 / 확인한 상한 ${limits.maxAerobicMinutes}분. ${action}`, loc);
      }
      if (limits.maxResistanceSets != null) for (const [key,count] of resistanceTotals(session.exercises)) {
        if (count <= limits.maxResistanceSets) continue;
        const exercise = session.exercises.find(ex=>ex.kind==="resistance" && exerciseIdentity(ex)===key)!;
        add("conflict", true, "확인한 운동당 세트 상한 초과",
          `${exercise.name} ${count}세트 / 확인한 상한 ${limits.maxResistanceSets}세트.` + (rehab ? " " + action : ""),
          { ...loc, exerciseId: exercise.id });
      }
    }
    if (rehab && !pendingComparison(rehab,session)) for(const detail of omissions(rehab,session,row=>allowedExercise(row).name))
      add('conflict',true,'회차별 재활 지시 확인',detail,loc);
    const names = new Set<string>();
    for (const ex of session.exercises) {
      const exLoc = { ...loc, exerciseId: ex.id };
      const tests:ExerciseField[] = [
        ...([...executionTextFields,'equipment'] as const).filter(k=>tugMention(ex[k])),
        ...tugDoseFields.filter(k=>tugMention(ex.sideDose?.[k] ?? '')),
      ];
      if(ex.sourceQuote && tugSourceMention(ex.sourceQuote))
        add('unsupported',true,'검사와 운동 구분',tugNotice+' 주의·제한은 유지하고 이 항목을 삭제한 뒤 실제 운동만 다시 입력하세요.',exLoc);
      else if(tests.length) add('unsupported',true,'검사와 운동 구분',tugNotice,{...exLoc,exerciseFields:tests});
      if (exerciseIds.has(ex.id)) add("conflict", true, "운동 식별자 중복", "복사한 항목은 새 식별자로 추가하세요.", exLoc); exerciseIds.add(ex.id);
      if (rehab && ex.sourceQuote && !orderFor(rehab,ex)) {
        add('unknown',true,'원문과 재활 지시 대조 필요',ex.name+' · 수행할 쪽과 실행량을 확인한 뒤 허용 지시와 대조하세요.',exLoc);
        continue;
      }
      const movement = everyday(ex.cardId,ex.name);
      if (!rehab && (directed(ex.cardId) || ex.orderId)) add('unsupported',true,'재활 허용표 필요','현재 지시와 적용할 쪽을 확인하세요.',exLoc);
      const measured=sideInfo(ex);
      const variant=!movement && ambiguousVariant(ex.name);
      if (variant)
        add("unsupported",true,"동작 구분 필요",facilityLimit(variant) || (variant==='unsupported-suspension'?suspensionLimit:variant==='unsupported-impact'?impactLimit:"수행 자세·지지물·운동할 쪽을 확인한 뒤 구체적인 동작 이름을 적으세요."),{...exLoc,exerciseFields:["name"]});
      if(movement?.sideType==='cane' && assistanceConflict(ex.sideDose,ex.instructions,ex.load))
        add('conflict',true,'동반자 지원 범위 확인',assistanceMessage,{...exLoc,exerciseFields:['gait','companion']});
      const depthIssue=outsideDepth(movement?.sideType,ex.sideDose,ex.allocation?.primary?.tools?.depthCm);
      if(depthIssue) add('conflict',true,'수중 구간 재선택',depthIssue,{...exLoc,exerciseFields:['allocation','minDepth','maxDepth']});
      for(const field of ['instructions','load','equipment','position','accessPlan','gait','companion'] as const){
        const value=field==='instructions'||field==='load'||field==='equipment'?ex[field]:ex.sideDose?.[field];
        const problem=facilityConflict(movement?.sideType,value) || caneConflict(movement?.sideType,ex.allocation?.primary?.tools?.caneHand,[value]);
        if(problem) add('unsupported',true,'현장 동작 조건 확인',problem,{...exLoc,exerciseFields:[field]});
      }
      const strapFields=(['instructions','load','equipment','position','strapMark','reach'] as const).filter(field=>{
        const value=field==='position'||field==='strapMark'||field==='reach'?ex.sideDose?.[field]:ex[field];
        return value && suspensionMismatch(movement?.sideType,value);
      });
      if (strapFields.length) add('unsupported',true,'서스펜션 방식 확인',suspensionLimit,{...exLoc,exerciseFields:strapFields});
      const impactFields=(['instructions','load','position'] as const).filter(field=>{
        const value=field==='position' ? ex.sideDose?.position : ex[field];
        return value && impactMismatch(movement?.sideType,value);
      });
      if (impactFields.length) add('unsupported',true,'점프·투척 방식 확인',impactCorrection,{...exLoc,exerciseFields:impactFields});
      if (measured) {
        for (const issue of measured.issues)
          add(issue.status,true,siteRule(movement?.sideType)?"현장 조건과 실행량 확인":"좌우 실행량 확인",issue.message,{...exLoc,exerciseFields:[issue.field]});
        if ([ex.sets,ex.reps,ex.minutes,ex.restSeconds,ex.blockMinutes].some(v=>v!=null))
          add("conflict",true,"기존 실행량과 좌우 입력이 겹칩니다","원문과 대조하고 수행 방식을 다시 선택하세요.",{...exLoc,exerciseFields:["mode"]});
      } else if (ex.sideDose) add("conflict",true,"좌우 실행량이 남아 있습니다","운동 이름과 실행량을 다시 확인하세요.",exLoc);
      if (movement) {
        if (rehab || member.goal==="rehab") add("unsupported",true,"재활 지원 범위 밖","일반·생활 운동은 재활 허용표로 대조할 수 없습니다.",exLoc);
        if (ex.kind!==movement.kind || movementName(ex.name)!==movementName(movement.name))
          add("conflict",true,"동작 구분 확인",movement.name+" · 운동 이름과 종류를 확인하세요. "+(movement.kind==="mobility"?"가동성·준비·정리":"저항운동"),exLoc);
        if (!measured && !blockTimeReady(ex)) add(ex.blockMinutes==null?"unknown":"conflict",true,"동작 총시간 확인",
          "이 운동으로 전환하는 시간과 준비·수행·세트 사이 휴식을 합쳐 입력하세요. 총시간은 휴식 합계보다 길어야 합니다.",{...exLoc,exerciseFields:["blockMinutes"]});
      }
      const missingText = executionTextFields.filter(field => rehab || movement || toolKeys(ex.equipment).length ? unresolved(ex[field]) : !ex[field].trim());
      if (missingText.length) add("unknown", true, "운동 실행 정보 부족", "", { ...exLoc, exerciseFields: missingText });
      if (ambiguousIntensity(ex.intensity)) add("unknown", true, "강도 척도 확인 필요", "RPE는 0~10 또는 6~20 등 사용 척도, 백분율은 HRmax·HRR·1RM 등 기준을 명시하세요. 숫자만으로 다른 척도로 변환하지 않습니다.", { ...exLoc, exerciseFields: ["intensity"] });
      const doseFields = ex.kind === "resistance"
        ? (["sets", "reps"] as const).filter(field => !wholePositive(ex[field]))
        : (["minutes"] as const).filter(field => !finitePositive(ex[field]));
      if (!measured && doseFields.length) add("unknown", true, "실행량 확인 필요", ex.kind === "resistance" ? "세트와 반복은 1 이상의 정수로 입력하세요." : "운동 시간은 0보다 커야 합니다.", { ...exLoc, exerciseFields: doseFields });
      if (!measured && (ex.restSeconds === null || !Number.isFinite(ex.restSeconds) || ex.restSeconds < 0)) add("unknown", true, "휴식 시간 확인 필요", "휴식이 없으면 0, 미확인이면 빈 값으로 구분하세요.", { ...exLoc, exerciseFields: ["restSeconds"] });
      if (!ex.equipment.trim()) add("unknown", true, "장비 확인 필요", "", { ...exLoc, exerciseFields: ["equipment"] });
      else if (!member.inventory && !equipmentAvailable(member, ex.equipment)) add("conflict", true, "확인한 장비와 불일치", `${ex.equipment} 장비를 확인하거나 다른 운동과 비교하세요.`, { ...exLoc, exerciseFields: ["equipment"] });
      if (ex.equipment.trim()) for (const problem of equipmentIssues(member,session,ex))
        add(problem.status, true, "회차 장비 확인", problem.message, {...exLoc, exerciseFields:[member.inventory ? problem.target ?? "allocation" : "equipment"]});
      const card = CARDS.find(c => c.id === ex.cardId) ?? CARDS.find(c => c.name === ex.name.trim());
      if (profile?.familiarOnly && !problem) {
        const mismatch = resistanceMismatch(ex,profile.familiarResistanceIds);
        if (mismatch==='unknown')
          add('unknown',true,'저항운동 이름 대조 필요',ex.name+' · 확인한 동작의 이름과 장비를 대조하세요.',{...exLoc,exerciseFields:['name']});
        if (mismatch==='conflict')
          add('conflict',true,'확인한 저항운동과 불일치',ex.name+' · 회원 정보에서 확인한 동작과 종류·장비가 일치해야 합니다.',exLoc);
      }
      if (card && (member.inventory || toolKeys(card.equipment).length || toolKeys(ex.equipment).length) && ex.equipment !== card.equipment)
        add("conflict", true, "운동 카드의 필요 장비와 다름", `${card.name}에는 ${card.equipment} 장비가 필요합니다.`, { ...exLoc, exerciseFields: ["equipment"] });
      const missing = missingSettings(ex.equipment, ex.tools);
      const mismatch = differentSettings(ex.equipment, ex.tools, member.tools);
      if (missing.length && !facility(movement?.sideType) && !suspension(movement?.sideType)) add("unknown", true, "사용할 장비 설정 확인", "장비 조건은 원문 또는 현장에서 확인하세요. 높이와 중량은 양수로 입력하세요.", { ...exLoc, exerciseFields: missing });
      else if (!member.inventory && mismatch.length && equipmentAvailable(member, ex.equipment)) {
        const current = setupLabel(ex.equipment, member.tools);
        add(current ? "conflict" : "unknown", true, current ? "사용 가능한 설정과 다름" : "회원의 장비 설정 확인 필요",
          current ? `회원 환경은 ${current}입니다. 실제 사용할 설정을 대조하세요.` : "회원 정보에서 사용할 장비의 설정을 입력하고 기본 정보·환경을 확인하세요.",
          current ? { ...exLoc, exerciseFields: mismatch } : { memberField: "equipment" });
      }
      const identity = rehab ? ex.orderId || ex.cardId || ex.name :
        handTool(movement?.sideType) ? movement!.id+':'+ex.sideDose?.mode : exerciseIdentity(ex);
      if (names.has(identity)) add(rehab ? "conflict" : "option", !!rehab, "세션 안 같은 운동 반복", rehab ? "허용 운동을 여러 항목으로 나누면 확인한 세션 용량을 초과할 수 있습니다. 하나의 항목으로 합쳐 확인한 범위에서 구성하세요." : "의도한 구성인지 확인하세요. 중복 자체를 위험이나 오류로 단정하지 않습니다.", exLoc);
      names.add(identity);
      if (rehab) {
        const allowed = orderFor(rehab,ex);
        if (!allowed) add("conflict", true, "확인된 허용 운동 밖", ex.name+" · 운동과 수행할 쪽을 허용 지시와 대조한 뒤 수정하세요.", exLoc);
        else {
          const expected = allowedExercise(allowed);
          if (!sameDose(ex.sideDose,expected.sideDose) || differentSettings(expected.equipment, ex.tools, expected.tools).length || ex.kind !== expected.kind || ex.name !== expected.name || ex.equipment !== expected.equipment || ex.purpose !== expected.purpose ||
            (ex.sets ?? 0) < (allowed.minSets ?? expected.sets ?? 0) || (ex.sets ?? 0) > (allowed.maxSets ?? expected.sets ?? 0) || (ex.reps ?? 0) < (allowed.minReps ?? expected.reps ?? 0) || (ex.reps ?? 0) > (allowed.maxReps ?? expected.reps ?? 0) ||
            (ex.minutes ?? 0) < (allowed.minMinutes ?? expected.minutes ?? 0) || (ex.minutes ?? 0) > (allowed.maxMinutes ?? expected.minutes ?? 0) || ex.intensity !== expected.intensity || ex.instructions !== expected.instructions ||
            ex.load !== expected.load || ex.adjustment !== expected.adjustment || ex.restSeconds !== expected.restSeconds) {
            add("conflict", true, "확인된 허용 용량·방법과 다름", "강도·척도·가동 범위·휴식·부하는 확인값을 유지하고 실행량 상한을 넘지 않아야 합니다. 명시 하한·상한이 없으면 확인한 실행량 그대로 유지합니다. 변경 허용은 담당자에게 다시 확인하세요.", exLoc);
          }
        }
      }
    }
  }
  for (const {left,right,gap,overlap} of adjacentSessions(plan)) {
    if (gap<=1 && overlap) add('option',false,'인접 회차의 반복 구성 확인',
      left.date+' ~ '+right.date+' · 날짜 간격 '+gap+'일 · 공통 '+overlap+
      '. 실제 수행 시각과 회복 상태를 확인하세요.',{sessionId:right.id});
  }
  if (validDate(plan.startDate)) for (let week = 0; week < plan.weeks; week++) {
    const sessions = plan.sessions.filter((session) => { const day = daysBetween(plan.startDate, session.date); return day >= week * 7 && day < (week + 1) * 7; });
    if (wholePositive(member.daysPerWeek) && sessions.length > member.daysPerWeek) add("conflict", true, `${week + 1}주 횟수 제한 초과`, `${sessions.length}회 / 확인한 상한 ${member.daysPerWeek}회. 같은 날 여러 세션도 각각 계산합니다.`, {sessionId:sessions[0]?.id});
    if (rehab && wholePositive(rehab.maxSessionsPerWeek) && sessions.length > rehab.maxSessionsPerWeek) add("conflict", true, `${week + 1}주 재활 허용 횟수 초과`, `${sessions.length}회 / 담당자가 확인한 상한 ${rehab.maxSessionsPerWeek}회.`, {sessionId:sessions[0]?.id});
    if (rehab?.sessionsPerWeek!=null && sessions.length!==rehab.sessionsPerWeek)
      add('conflict',true,(week+1)+'주 재활 지시 횟수 불일치',sessions.length+'회 / 지시 '+rehab.sessionsPerWeek+'회. 누락·중복된 회차를 확인하세요.',{sessionId:sessions[0]?.id,planField:sessions.length?undefined:'schedule'});
    if (rehab?.sessionsPerWeek!=null) {
      const seen=new Set<string>();
      for (const session of sessions) {
        if (seen.has(session.date)) add('unsupported',true,'같은 날 여러 재활 회차',
          session.date+' · 주당 횟수를 지정한 지시는 서로 다른 날에 한 회차씩 구성하세요.',
          {sessionId:session.id,planField:'schedule'});
        seen.add(session.date);
      }
    }
    if (rehab && !sessions.length && rehab.sessionsPerWeek==null) add('unknown',true,(week+1)+'주 재활 일정 확인','빈 주는 자동으로 휴식 주로 처리할 수 없습니다.',{planField:'schedule'});
    if (sessions.length === 0 && !rehab) add("option", false, `${week + 1}주는 휴식 주`, "전체 기간 중 세션이 없는 구간입니다. 의도한 휴식 주인지 확인하세요.");
    if (compareRequest && member.preferredDaysPerWeek != null) {
      if (sessions.length !== member.preferredDaysPerWeek) add("option", false, (week + 1) + "주 희망 횟수와 다름",
        sessions.length + "회 / 희망 " + member.preferredDaysPerWeek + "회. 의도한 변경인지 확인하세요.", {planField:"schedule"});
    } else if (!rehab && member.goal!=='rehab' && sessions.length && sessions.length < Math.min(member.daysPerWeek ?? 0, days?.length ?? 7)) add("option", false, `${week + 1}주 활동 횟수 확인`, "가능한 횟수보다 적게 구성했습니다. 목표와 지속 가능성을 검토하세요.");
  }
  if (!rehab && plan.origin === "generated" && (plan.goal === "strength" || plan.goal === "hypertrophy") &&
    plan.sessions.length > 0 && !plan.sessions.some(session => session.exercises.some(exercise => exercise.purpose === "상체 당기기"))) {
    add("option", false, "상체 당기기는 현재 초안에 없음", "이 계획에 해당 움직임이 필요한지 확인하세요. 추가한다면 사용 가능한 장비, 동작과 남은 시간을 먼저 확인하세요.");
  }
  if (member.goal === "body_composition") add("option", false, "체성분 재확인", "확인된 측정일·조건이 있는 수치만 비교합니다. 체성분만으로 부하·통증 원인·기능·재활 단계를 정하지 않습니다.");
  if (!findings.some((finding) => finding.blocking)) add("clear", false, "확인한 명시 조건에서 충돌 없음", "계산·일정·실행 항목·입력 제한을 검사했습니다. 추천 품질·개별 적합성·임상 안전성 검증이 아닙니다.");
  return { key: reviewKey(member, plan, bodyRevision), policyVersion: POLICY_VERSION, reviewedAt: new Date().toISOString(), findings };
}
export function filterSessions(plan: Plan, view: "day" | "week" | "month" | "period", anchor: string): Session[] {
  if (view !== "period" && !validDate(anchor)) return [];
  let start = anchor, end = anchor;
  if (view === "week") { const weekday = new Date(`${anchor}T00:00:00Z`).getUTCDay(); start = addDays(anchor, -((weekday + 6) % 7)); end = addDays(start, 6); }
  return plan.sessions.filter((session) => view === "period" || view === "month" ? view === "period" || session.date.slice(0, 7) === anchor.slice(0, 7) : session.date >= start && session.date <= end).sort((a, b) => a.date.localeCompare(b.date));
}
// Narrative instructions cannot be rewritten safely when the numeric dose changes.
function writtenDose(ex: Exercise) {
  const text = [ex.name,ex.purpose,ex.instructions,ex.load,ex.intensity,ex.adjustment].join(' ');
  return ex.kind === 'aerobic' ? /\d\s*(?:시간|분|초|hours?|mins?|seconds?)/i.test(text)
    : /\d\s*(?:세트|sets?|[x×*]\s*\d)|(?:세트|sets?)\s*[:：]?\s*\d/i.test(text);
}

// Work on a fresh session per strategy. Directly timed blocks and directional work
// keep their own duration and dose. A mixed option minimizes set loss first.
function shortenSession(session: Session, member: Member, limit: number, floor: number,
                        keep: AlternativeRequest["keepVolume"]) {
  const rehab = member.rehab;
  const profile = confirmedTraining(member) ? member.trainingProfile : undefined;
  const maxAerobic = profile?.maxAerobicMinutes ?? Infinity;
  const discrete = session.exercises.some(sideOf);
  const eligible = session.exercises.filter(ex => !writtenDose(ex) && !ex.sideDose && !sideOf(ex) && !everyday(ex.cardId, ex.name) && ex.blockMinutes == null);
  const reduceAerobic = () => {
    for (const ex of eligible) {
      if (ex.kind !== "aerobic" || !finitePositive(ex.minutes)) continue;
      const allowed = rehab && orderFor(rehab, ex);
      if (rehab && !allowed) continue;
      const minimum = allowed ? allowed.minMinutes ?? allowed.minutes ?? ex.minutes : 1;
      if (!finitePositive(minimum) || ex.minutes <= minimum) continue;
      const aerobic = totals([session]).aerobicMinutes;
      const excess = Math.max(sessionMinutes(session) - limit, aerobic - maxAerobic);
      if (excess <= 0) break;
      const spare = Math.min(ex.minutes - minimum, aerobic - floor);
      if (spare <= 0) continue;
      const reduction = discrete ? Math.min(Math.ceil(excess - 1e-9), Math.floor(spare + 1e-9)) : Math.min(excess, spare);
      if (reduction > 0) ex.minutes = Math.max(minimum, Number((ex.minutes - reduction).toFixed(9)));
    }
  };
  const original = eligible.map(ex => ex.minutes);
  if (keep !== "aerobic") reduceAerobic();
  if (keep === "sets") return;

  // Each extra set costs the same time for one movement. Removing the largest
  // eligible increments first minimizes the number of lost sets.
  const rows = eligible.flatMap(ex => {
    if (ex.kind !== "resistance" || !wholePositive(ex.sets) || !wholePositive(ex.reps) || ex.restSeconds == null) return [];
    const allowed = rehab && orderFor(rehab, ex);
    if (rehab && !allowed) return [];
    const minimum = allowed ? allowed.minSets ?? allowed.sets ?? ex.sets : 1;
    if (!wholePositive(minimum) || ex.sets <= minimum) return [];
    return [{ ex, minimum, cost: (ex.reps * 3 + ex.restSeconds) / 60 }];
  }).sort((a, b) => b.cost - a.cost);
  if (profile?.maxResistanceSets != null) {
    // The same movement may be split across several entries, including fixed blocks.
    const allowance = profile.maxResistanceSets;
    const counts = new Map<string,number>();
    for (const ex of session.exercises.filter(e => e.kind === "resistance")) {
      const key = exerciseIdentity(ex);
      counts.set(key, (counts.get(key) ?? 0) + (executionSets(ex) ?? 0));
    }
    for (const { ex, minimum } of rows) {
      const key = exerciseIdentity(ex);
      const count = counts.get(key)!;
      const lost = Math.min(ex.sets! - minimum, Math.max(0, count - allowance));
      ex.sets! -= lost;
      counts.set(key, count - lost);
    }
  }
  for (const { ex, minimum, cost } of rows) {
    const excess = sessionMinutes(session) - limit;
    if (excess <= 0) break;
    ex.sets = Math.max(minimum, ex.sets! - Math.max(1, Math.ceil((excess - 1e-9) / cost)));
  }
  // Whole sets may save more than required. Keep any recoverable aerobic time.
  if (!keep) {
    eligible.forEach((ex, i) => { ex.minutes = original[i]; });
    reduceAerobic();
  }
}
function shorteningLimit(member:Member, before:number, target?:number) {
  return Math.min(target ?? Number((before * 0.75).toFixed(9)), member.minutes ?? before);
}

function weekForMove(plan:Plan, week:number) {
  const start = addDays(plan.startDate, week * 7);
  const selected = plan.sessions.filter(item => daysBetween(start, item.date) >= 0 && daysBetween(start, item.date) < 7)
    .sort((a, b) => a.date.localeCompare(b.date));
  return {start,selected};
}

// Explain only a demonstrable constraint. No assumption about an exercise's suitability.
export function alternativeObstacle(member: Member, plan: Plan, request: AlternativeRequest): string {
  if (request.objective==='shorten_session') {
    if (!plan.sourceConfirmed) return '원문과 일정·실행량을 먼저 대조하세요.';
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    if (!session || !sessionTimingReady(session,member.rehab)) return '세션 시간과 휴식을 확인하세요.';
    const before=totals([session]);
    const limit=shorteningLimit(member,before.minutes,request.targetMinutes);
    const floor=request.minAerobicMinutes ?? 0;
    if (floor>before.aerobicMinutes+1e-9) return '유지할 최소 '+floor+'분이 현재 유산소 '+before.aerobicMinutes+'분을 넘습니다. 최소 시간을 다시 정하세요.';
    const keep=request.keepVolume==='aerobic'?before.aerobicMinutes:floor;
    if (keep>0 && keep>=limit) return '유산소만 '+keep+'분을 유지하면 목표 상한 '+limit+'분 안에 나머지 시간을 담을 수 없습니다. 목표 시간이나 유지할 분량을 조정하세요.';
    if (limit>=before.minutes) return '단축 목표를 현재 회차 시간보다 짧게 정하세요.';
    return '목표 시간을 늘리거나 유지할 분량과 최소 유산소 시간을 다시 확인하세요.';
  }
  if (request.objective==='reschedule_week') {
    if (!validDate(plan.startDate) || request.week==null || !Number.isInteger(request.week) || request.week<0 || request.week>=plan.weeks)
      return '세션 날짜를 계획 기간 안으로 정한 뒤 다시 비교하세요.';
    const {start,selected}=weekForMove(plan,request.week);
    if (!selected.length) return '이 주에 옮길 회차가 없습니다.';
    const last=addDays(start,6-daysBetween(selected[0].date,selected[selected.length-1].date));
    const days=member.availableWeekdays;
    const possible=Array.from({length:daysBetween(start,last)+1},(_,i)=>addDays(start,i))
      .filter(date=>date!==selected[0].date && (!days || selected.every(s=>days.includes(isoWeekday(addDays(date,daysBetween(selected[0].date,s.date)))))));
    if (!possible.length) return '이번 주에는 간격과 가능 요일을 유지해 옮길 수 없습니다. 회차별 날짜를 직접 조정하세요.';
    const first=request.targetFirstDate;
    if (first && validDate(first)) {
      const shift=daysBetween(selected[0].date,first);
      const dates=' 날짜·요일 기준 첫 운동일 후보는 '+possible.map(date=>date.replaceAll('-','‑')).join(', ')+'입니다.';
      if (!shift) return '기존 첫 운동일과 같습니다.'+dates;
      if (first<start || first>last) return '함께 옮기면 같은 주를 벗어납니다.'+dates;
      const blocked=selected.map(s=>addDays(s.date,shift)).find(date=>member.availableWeekdays && !member.availableWeekdays.includes(isoWeekday(date)));
      if (blocked) return '함께 이동하는 '+blocked+'은 운동 가능 요일이 아닙니다.'+dates;
    }
  }
  return '';
}

export function proposeAlternatives(member: Member, plan: Plan, request: AlternativeRequest, bodyRevision = 0): Alternative[] {
  if (!request.reason.trim() || !request.goal.trim()) return [];
  const expectedObjective: Record<AlternativeRequest["scope"], AlternativeObjective> = { exercise: "replace_exercise", session: "shorten_session", week: "reschedule_week" };
  const objective = request.objective ?? expectedObjective[request.scope];
  const extending = request.scope === "session" && objective === "extend_aerobic";
  if (!extending && objective !== expectedObjective[request.scope]) return [];
  const { targetEquipment, targetFirstDate, minAerobicMinutes, maxAddedAerobicMinutes, targetMinutes: requestedMinutes } = request;
  if (requestedMinutes !== undefined && (request.scope !== "session" || !finitePositive(requestedMinutes))) return [];
  if (!extending && maxAddedAerobicMinutes !== undefined) return [];
  if (request.keepVolume !== undefined && (objective !== "shorten_session" || !["sets", "aerobic"].includes(request.keepVolume))) return [];
  if (minAerobicMinutes !== undefined && (objective !== "shorten_session" || !finitePositive(minAerobicMinutes))) return [];
  if (targetEquipment !== undefined && (objective !== "replace_exercise" || (!member.inventory && !equipmentAvailable(member, targetEquipment)))) return [];
  if (targetFirstDate !== undefined && (objective !== "reschedule_week" || !validDate(targetFirstDate))) return [];
  const restricted = member.rehab !== null || member.goal === "rehab";
  if (restricted && (!member.rehab || rehabIssues(member.rehab).length)) return [];
  if (selectionProblem(member) || rehabLimitProblem(member)) return [];
  const only = !restricted && member.trainingProfile?.familiarOnly ? member.trainingProfile.familiarResistanceIds : undefined;
  const outsideSelection = (slot: Session) => only && (
    slot.exercises.some(ex=>resistanceMismatch(ex,only) ||
      (!member.inventory && (!equipmentAvailable(member,ex.equipment) || !setupMatches(member,ex)))) ||
    (plan.origin==='generated' && !slot.exercises.some(ex=>ex.kind==='resistance')));
  const proposals: Alternative[] = [];
  const moving = new Set<string>();
  const baseKey = reviewKey(member, plan, bodyRevision);
  const push = (title: string, changed: string, tradeoff: string, candidate: Plan) => {
    // Preserve unrelated unresolved findings so users can fix multiple sessions one at a time.
    const signature = (finding: Finding) => JSON.stringify([finding.title, finding.detail, finding.memberField, finding.sessionId, finding.exerciseId]);
    const before = new Set(reviewPlan(member, plan, bodyRevision).findings.filter((finding) => finding.status === "conflict").map(signature));
    const reviewed = reviewPlan(member, candidate, bodyRevision).findings;
    if (reviewed.some(f=>f.status==='unsupported' && f.blocking && f.sessionId && moving.has(f.sessionId))) return;
    const conflicts = reviewed.filter((finding) => finding.status === "conflict");
    if (conflicts.some((finding) => !before.has(signature(finding)) ||
      (finding.sessionId && moving.has(finding.sessionId)) ||
      ((objective === "shorten_session" || (restricted && objective === "replace_exercise")) &&
        finding.sessionId === request.sessionId))) return;
    if (conflicts.length) tradeoff += ` ${conflicts.every(f=>f.sessionId) ? "대상 밖 " : ""}기존 충돌 ${conflicts.length}건이 남아 있으며 확정 전에 해결해야 합니다.`;
    const preserved = extending ? "운동 종류·순서, 저항운동의 세트·횟수, 강도·휴식, 다른 회차"
      : request.scope === "exercise" ? "선택 운동의 움직임 목적과 대상 밖 세션"
      : request.scope === "session" ? "운동 종류·순서, 세트 사이 휴식 간격, 다른 회차" + (minAerobicMinutes === undefined ? "" : ` · 유산소 최소 ${minAerobicMinutes}분`)
      : "운동 종류·실행량·이동한 주 안의 간격과 다른 주 일정";
    proposals.push({ id: createEntryId(), baseKey, scope: request.scope, title, reason: request.reason, objective, ...(request.targetMinutes === undefined ? {} : { targetMinutes: request.targetMinutes }), requestedGoal: request.goal, preserved, changed, tradeoff, plan: candidate });
  };
  const session = plan.sessions.find((item) => item.id === request.sessionId);
  const env = session ? sessionEnvironment(member,session) : member;
  if (request.scope === "session" && session &&
      (outsideSelection(session) || session.exercises.some(ex=>equipmentIssues(member,session,ex).length))) return [];
  if (request.scope === "exercise" && session) {
    const exercise = session.exercises.find((item) => item.id === request.exerciseId);
    if (!exercise) return [];
    const previousMovement = everyday(exercise.cardId,exercise.name);
    const from=restricted ? orderFor(member.rehab!,exercise) : undefined;
    if (restricted && from?.role!=='choice') return [];
    const candidates = restricted ? member.rehab!.allowed.filter(row=>row.role==='choice' &&
      row.group?.trim()===from!.group?.trim() && row.sideDose?.mode===from!.sideDose?.mode).map(allowedExercise)
      : CARDS.filter(card => card.purpose === exercise.purpose && comparable(exerciseIdentity(exercise),card.id)).map(card => ({
        ...makeExercise(card.id, env.tools), sets: exercise.sets, reps: exercise.reps, minutes: exercise.minutes, restSeconds: exercise.restSeconds,
      }));
    for (const raw of candidates) {
      if (only && (raw.kind==='resistance' || exercise.kind==='resistance') &&
          (!only.includes(raw.cardId) || !usableResistance(env,{id:raw.cardId,equipment:raw.equipment}) ||
           session.exercises.some(e=>exerciseIdentity(e)===raw.cardId))) continue;
      const candidate = assignStock(member,session,raw,restricted);
      if (member.inventory ? (candidate.equipment !== "맨몸" && !candidate.allocation?.primary) :
          !equipmentAvailable(env, candidate.equipment) || !setupMatches(env, candidate)) continue;
      const movement = everyday(candidate.cardId);
      // The new movement can be discussed before the person-specific checks, never confirmed.
      if (equipmentIssues(member,session,candidate).some(p=>restricted || p.status==="conflict" ||
          (movement ? p.target!=="conditions" && p.target!=="grip" : p.target!=="quantity"))) continue;
      if (candidate.cardId === exercise.cardId || candidate.purpose !== exercise.purpose ||
          (restricted && [candidate.cardId, exercise.cardId].includes("step-up")) ||
          (targetEquipment !== undefined && candidate.equipment !== targetEquipment)) continue;
      const replacement = { ...candidate, id: exercise.id, sourceQuote:exercise.sourceQuote };
      const toolChange = !!(movement || previousMovement || candidate.allocation || exercise.allocation || toolKeys(candidate.equipment).length || toolKeys(exercise.equipment).length);
      if (!restricted && toolChange) {
        // A step count or load cannot be carried across different movement variants.
        if (movement || previousMovement) {
          replacement.intensity=""; replacement.load=""; replacement.minutes=null;
        }
        replacement.sets = null; replacement.reps = null; replacement.restSeconds = null;
      }
      const next = editPlan(plan, (draft) => { draft.sessions.find((item) => item.id === session.id)!.exercises = session.exercises.map((item) => item.id === exercise.id ? replacement : clone(item)); });
      if(restricted && next.origin==="imported") next.sourceConfirmed=false;
      const tradeoff = restricted
        ? "대안 운동에 대해 담당자가 확인한 실행량·휴식·강도·부하 조건을 따릅니다."
        : movement ? movement.checks.join(" · ") + "\n적용 후 세트·반복·휴식·강도·부하와 총시간을 새로 입력하세요."
        : previousMovement ? "적용 후 세트·반복·휴식·강도와 부하를 새로 입력하세요."
        : toolChange ? "동작과 장비 조건이 달라 세트·반복·휴식을 비웠습니다. 적용 후 실행량과 강도를 다시 확인하세요."
        : "동작 난이도와 부하를 현장에서 다시 정합니다. 기존 중량은 그대로 넘어가지 않습니다.";
      const dose = (item: Exercise) => sideInfo(item)?.summary ?? (item.kind === "resistance"
        ? item.sets===null && item.reps===null ? "세트·반복 미확인" : `${item.sets ?? "?"}세트 × ${item.reps ?? "?"}회` : `${item.minutes ?? "미확인"}분`);
      const rest = (item: Exercise) => sideInfo(item)?.rest ?? (item.restSeconds === null ? "미확인" : `${item.restSeconds}초`);
      if(from) {
        const nextSession=next.sessions.find(s=>s.id===session.id)!;
        const gear=(e:Exercise)=>[e.equipment,allocationLabel(e.allocation)||setupLabel(e.equipment,e.tools)].filter(Boolean).join(' · ');
        const duration=(s:Session)=>sessionTimingReady(s,member.rehab)?sessionTimeText(s):'계산 대기';
        const changed=[
          '택일 묶음  '+from.group,
          '실행량  '+dose(exercise)+' → '+dose(replacement),
          '회차 예상  '+duration(session)+' → '+duration(nextSession),
          '장비  '+gear(exercise)+' → '+gear(replacement),
          '휴식  '+rest(replacement)+' · 강도  '+replacement.intensity,
          sideInfo(replacement)?.timing, sideInfo(replacement)?.setup,
          '수행  '+replacement.instructions,
          '부하  '+replacement.load,
          '중단  '+replacement.adjustment,
        ].filter(Boolean).join('\n');
        push(exercise.name+' → '+replacement.name,changed,tradeoff,next);
        continue;
      }
      const changed = [
        ...(only && replacement.kind==='resistance' ? ['수행 확인 목록 · '+replacement.purpose] : []),
        `장비 ${exercise.equipment} → ${replacement.equipment}`,
        ...(toolChange ? [allocationLabel(replacement.allocation) || setupLabel(replacement.equipment, replacement.tools), replacement.instructions].filter(Boolean) : []),
        ...(dose(exercise) !== dose(replacement) ? [`실행량 ${dose(exercise)} → ${dose(replacement)}`] : []),
        ...(rest(exercise) !== rest(replacement) ? [`휴식 ${rest(exercise)} → ${rest(replacement)}`] : []),
        ...(exercise.blockMinutes!=null ? [`총시간 ${exercise.blockMinutes}분 → 다시 계산 필요`] : []),
        ...(exercise.intensity !== replacement.intensity ? [`강도 ${exercise.intensity || "미확인"} → ${replacement.intensity || "미확인"}`] : []),
      ];
      push(`${exercise.name} → ${replacement.name}`, changed.join(movement || previousMovement ? "\n" : " · "), tradeoff, next);
    }
  } else if (extending && session) {
    if (restricted || !plan.sourceConfirmed || plan.sourceText.trim() || plan.progression !== defaultProgression ||
        !sessionTimingReady(session) || !finitePositive(member.minutes) ||
        !wholePositive(maxAddedAerobicMinutes) || [member.information, member.health, member.restrictions].some(fact => fact.status === "conflict") ||
        member.restrictions.status === "confirmed" || member.restrictions.value.trim() ||
        (member.trainingProfile?.maxAerobicMinutes!=null && !confirmedTraining(member))) return [];
    const aerobicExercises = session.exercises.filter(exercise => exercise.kind === "aerobic");
    const [aerobic] = aerobicExercises;
    if (aerobicExercises.length !== 1 || !canExtendAerobicExercise(aerobic) ||
        !equipmentAvailable(env, aerobic.equipment) || !finitePositive(aerobic.minutes)) return [];
    const limit = Math.min(requestedMinutes ?? member.minutes, member.minutes);
    const before = sessionMinutes(session);
    const aerobicLimit = factReady(member.information) ? member.trainingProfile?.maxAerobicMinutes ?? Infinity : Infinity;
    const added = Math.floor(Math.min(limit - before, aerobicLimit - aerobic.minutes, maxAddedAerobicMinutes) + 1e-9);
    if (!(added >= 1)) return [];
    const minutes = aerobic.minutes + added;
    const next = editPlan(plan, draft => {
      const target = draft.sessions.find(item => item.id === session.id)!;
      target.exercises.find(item => item.id === aerobic.id)!.minutes = minutes;
    });
    const after = sessionMinutes(next.sessions.find(item => item.id === session.id)!);
    if (after <= limit) {
      const precise=session.exercises.some(sideOf);
      const elapsed=(value:number)=>secondsLabel(Math.round(value*60));
      const change=precise ? elapsed(before)+" → "+elapsed(after) : before.toFixed(1)+" → "+after.toFixed(1)+"분";
      push("기존 유산소 시간 늘리기", `${aerobic.name} ${aerobic.minutes} → ${minutes}분 · 회차 예상 ${change} · 상한 ${limit}분까지 약 ${precise ? elapsed(limit-after) : (limit-after).toFixed(1)+"분"} 여유`,
        "추가 시간은 비교용입니다. 현재 활동·건강 조건과 늘린 분량을 실제로 수행할 수 있는지 확인하세요.", next);
    }
  } else if (request.scope === "session" && session) {
    if (!sessionTimingReady(session, member.rehab) || !plan.sourceConfirmed) return [];
    if (!restricted && member.trainingProfile && factReady(member.information) && trainingProfileIssues(member.trainingProfile).length) return [];
    const before = totals([session]);
    const limit = shorteningLimit(member,before.minutes,requestedMinutes);
    const floor = minAerobicMinutes ?? 0;
    if (!finitePositive(limit) || limit >= before.minutes || floor > before.aerobicMinutes + 1e-9) return [];
    const compare = (keep: AlternativeRequest["keepVolume"]) => {
      const next = editPlan(plan, draft => {
        const target = draft.sessions.find(s => s.id === session.id)!;
        shortenSession(target, member, limit, floor, keep);
        if (draft.origin === "imported") draft.sourceConfirmed = false;
      });
      const target = next.sessions.find(s => s.id === session.id)!;
      const after = totals([target]);
      if (after.minutes > limit || after.aerobicMinutes + 1e-9 < floor) return;
      const setsLost = before.sets - after.sets;
      const aerobicLost = before.aerobicMinutes - after.aerobicMinutes;
      if (!keep && (!setsLost || !aerobicLost)) return;
      const title = keep === "sets" ? (before.sets ? "저항운동 세트 유지" : "유산소 시간 줄이기")
        : keep === "aerobic" ? (before.aerobicMinutes ? "유산소 시간 유지" : "저항운동 세트 줄이기")
        : "세트와 유산소 함께 조절";
      const change = session.exercises.some(sideOf) ? sessionTimeText(session) + " → " + sessionTimeText(target)
        : before.minutes.toFixed(1) + " → " + after.minutes.toFixed(1) + "분";
      const losses = [setsLost ? "저항운동 " + setsLost + "세트 감소" : "",
        aerobicLost ? "유산소 시간이 줄어듭니다" : ""].filter(Boolean).join(" · ");
      push(title, `회차 예상 ${change} · 목표 ${limit}분 이하`, losses +
        ". 운동 효과와 추가 요청은 별도로 확인하세요." + (!next.sourceConfirmed ? " 적용 후 원문을 다시 대조하세요." : ""), next);
    };
    if (request.keepVolume) compare(request.keepVolume);
    else {
      compare("sets");
      compare("aerobic");
      if (!proposals.length) compare(undefined);
    }
  } else if (request.scope === "week" && Number.isInteger(request.week) && validDate(plan.startDate)) {
    const week = request.week!;
    if (week < 0 || week >= plan.weeks) return [];
    const {start,selected}=weekForMove(plan,week);
    if (!selected.length || selected.some(outsideSelection) || weekdayProblem(member)) return [];
    selected.forEach(s => moving.add(s.id));
    const days = member.availableWeekdays;
    const shifts = targetFirstDate !== undefined ? [daysBetween(selected[0].date, targetFirstDate)]
      : days == null ? [1, -1] : [1,-1,2,-2,3,-3,4,-4,5,-5,6,-6];
    for (const shift of shifts) {
      if (shift === 0 || Math.abs(shift) > 6) continue;
      const shifted = selected.map((session) => addDays(session.date, shift));
      if (shifted.some(date => daysBetween(start, date) < 0 || daysBetween(start, date) >= 7 ||
        (days && !days.includes(isoWeekday(date))))) continue;
      const next = editPlan(plan, (draft) => { selected.forEach((session, i) => { draft.sessions.find((item) => item.id === session.id)!.date = shifted[i]; }); });
      if (next.origin === "imported") next.sourceConfirmed = false;
      if (next.sessions.some(s => moving.has(s.id) &&
          s.exercises.some(ex => equipmentIssues(member,s,ex).length))) continue;
      const offset = Math.abs(shift) === 1 ? "하루" : `${Math.abs(shift)}일`;
      const dates = selected.map((session, i) => `${session.date} → ${shifted[i]}`).join(" · ");
      const edges=changedIntervals(plan,new Map(selected.map((s,i)=>[s.id,shifted[i]])));
      push(`${week + 1}주 일정 ${offset} ${shift > 0 ? "뒤" : "앞"}로`,
        [dates,...edges].join('\n'), "앞뒤 회차의 실제 시각과 회복 상태를 확인하세요." + (next.origin === "imported" ? " 적용 후 원문과 바뀐 일정을 다시 대조하세요." : ""), next);
    }
  }
  if (restricted && plan.origin==='imported') for (const proposal of proposals) proposal.plan.sourceConfirmed=false;
  return proposals;
}
export function applyAlternative(member: Member, plan: Plan, alternative: Alternative, bodyRevision = 0): Plan {
  if (alternative.baseKey !== reviewKey(member, plan, bodyRevision)) throw new Error("대안 생성 뒤 정보나 계획이 바뀌었습니다. 현재 계획으로 대안을 다시 비교하세요.");
  const next = clone(alternative.plan); next.id = plan.id; next.revision = plan.revision + 1; return next;
}
export function restorePlan(current: Plan, previous: Plan): Plan {
  if (current.id !== previous.id) throw new Error("같은 계획의 이전 초안만 복원할 수 있습니다.");
  const restored = clone(previous); restored.revision = current.revision + 1; return restored;
}
function freeze<T>(value: T): T {
  if (value && typeof value === "object") { Object.freeze(value); for (const item of Object.values(value)) freeze(item); } return value;
}
export function finalizePlan(member: Member, plan: Plan, review: Review | null, confirmedBy: string, bodyRevision = 0): FinalizedPlan {
  if (!confirmedBy.trim()) throw new Error("확인자 이름 또는 식별명을 입력하세요.");
  if (!reviewIsCurrent(review, member, plan, bodyRevision)) throw new Error("회원 정보나 계획이 바뀌었습니다. 현재 버전을 다시 검토하세요.");
  // Recompute blockers so callers cannot remove a finding to bypass finalization.
  const verified = reviewPlan(member, plan, bodyRevision);
  if (verified.findings.some((finding) => finding.blocking)) throw new Error("충돌·필수 정보 부족·지원 밖 항목을 해결한 뒤 확정하세요.");
  return freeze({ id: createEntryId(), confirmedAt: new Date().toISOString(), confirmedBy: confirmedBy.trim(), member: clone(member), plan: clone(plan), review: clone(verified), bodyRevision });
}
