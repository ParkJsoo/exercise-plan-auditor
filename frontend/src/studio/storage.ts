import { isAssessmentList } from './assessment';
import { isCircuit } from './circuit';
import type { BodyMeasurement } from "./BodyInput";
import { EXERCISE_FIELD_LABELS, refreshDraftLoadGuidance, validDate, type FinalizedPlan, type Member, type Plan } from "./model";

/** Explicitly invoked browser storage only. No originals, previews, or current review are stored. */
export const WORKSPACE_STORAGE_KEY = "exercise-plan-studio.workspace.v1";
export const MAX_WORKSPACE_BYTES = 2 * 1024 * 1024;
export type SavedWorkspace = {
  version: 1;
  setup: { mode: "new" | "import"; source: string; startDate: string; weeks: number };
  member: Member;
  plan: Plan | null;
  body: BodyMeasurement | null;
  bodyRevision: number;
  finals: Array<{ snapshot: FinalizedPlan; body: BodyMeasurement | null }>;
};

type Budget = { bytes: number };
type Rule = (value: unknown, budget: Budget) => unknown;
const tooLarge = () => new Error("저장 자료가 2 MB 한도를 넘었습니다. 현재 작업과 이전 저장 자료는 유지됩니다.");
function consume(budget: Budget, bytes: number): void {
  budget.bytes -= bytes;
  if (budget.bytes < 0) throw tooLarge();
}
const malformed = () => new Error("저장 자료의 형식이 올바르지 않습니다. 현재 작업은 그대로 유지됩니다.");
const string = (limit = 32768): Rule => (value, budget) => {
  if (typeof value !== "string" || value.length > limit) throw malformed();
  consume(budget, new TextEncoder().encode(value).byteLength + 2);
  return value;
};
const number: Rule = (value, budget) => {
  if (typeof value !== "number" || !Number.isFinite(value)) throw malformed();
  consume(budget, String(value).length);
  return value;
};
const counter: Rule = (value, budget) => {
  number(value, budget);
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw malformed();
  return value;
};
const boolean: Rule = (value, budget) => {
  if (typeof value !== "boolean") throw malformed();
  consume(budget, 5);
  return value;
};
const enumeration = (...choices: unknown[]): Rule => (value, budget) => {
  if (!choices.includes(value)) throw malformed();
  consume(budget, String(value).length + 2);
  return value;
};
const nullable = (rule: Rule): Rule => (value, budget) => { if (value === null) { consume(budget, 4); return null; } return rule(value, budget); };
const optional = (rule: Rule): Rule => (value, budget) => value === undefined ? undefined : rule(value, budget);
const array = (rule: Rule, limit: number): Rule => (value, budget) => {
  if (!Array.isArray(value) || value.length > limit) throw malformed();
  consume(budget, value.length + 2);
  return Array.from(value, (item) => rule(item, budget));
};
const object = (fields: Record<string, Rule>): Rule => (value, budget) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw malformed();
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw malformed();
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !Object.hasOwn(fields, key))) throw malformed();
  consume(budget, 2);
  const decoded: Record<string, unknown> = {};
  for (const [key, rule] of Object.entries(fields)) {
    const result = rule(Object.hasOwn(record, key) ? record[key] : undefined, budget);
    if (result !== undefined) { consume(budget, key.length + 4); decoded[key] = result; }
  }
  return decoded;
};
const text = string();
const short = string(4096);
const amount = nullable(number);
const status = enumeration("confirmed", "unknown", "not_applicable", "conflict");
const goal = enumeration("fitness", "body_composition", "strength", "hypertrophy", "rehab");
const kind = enumeration("resistance", "aerobic", "mobility");
const fact = object({ status, value: text, source: text, confirmedAt: short });
const toolSettings = optional(object({
  caneMark:optional(short),caneHand:optional(short),handleCm:optional(amount),
  poolLane:optional(short),depthCm:optional(amount),
  domeModel:optional(short),surface:optional(short),
  trainerModel:optional(short),anchorSite:optional(short),anchorMount:optional(short),anchorRecord:optional(short),
  padWidth: optional(amount), padDepth: optional(amount), padThickness: optional(amount),
  gripSpan: optional(short), gripGrade: optional(short), fingerSize: optional(short), fingerGrade: optional(short),
  sliderSurface: optional(short),
  blockCm: optional(amount), strapCm: optional(amount),
  rollerCm: optional(amount), miniBallCm: optional(amount),
  puttyGrade: optional(short), loopGrade: optional(short), flatGrade: optional(short), tubeGrade: optional(short),
  bandGrade: optional(short), bandAnchor: optional(short), stepCm: optional(amount),
  stepSupport: optional(short), ballKg: optional(amount), barKg: optional(amount),
}));
const sideRow = optional(object({sets:amount,reps:amount,hold:amount}));
const sideDose = optional(object({
  mode:optional(enumeration('left','right','leftFirst','rightFirst','together')), left:sideRow,right:sideRow,both:sideRow,
  gait:optional(short),companion:optional(short),
  minDepth:optional(amount),maxDepth:optional(amount),accessPlan:optional(short),segmentM:optional(amount),
  strapMark:optional(short),lean:optional(short),angle:optional(amount),reach:optional(short),
  gapM:optional(amount), courseM:optional(amount),
  motion:optional(amount), rest:optional(amount), transition:optional(amount), assistance:optional(amount), position:optional(short),
}));
const allowed = object({
  orderId:optional(short), variantConfirmed:optional(boolean), role:optional(enumeration('required','optional','choice')), group:optional(short), sideDose,
  unitKg: optional(amount), units: optional(amount),
  tools: toolSettings,
  exerciseId: short, name: optional(short), kind: optional(kind), purpose: optional(text), equipment: optional(short),
  sets: optional(amount), reps: optional(amount), minutes: optional(amount), restSeconds: optional(amount),
  minSets: optional(amount), minReps: optional(amount), minMinutes: optional(amount),
  maxSets: optional(amount), maxReps: optional(amount), maxMinutes: optional(amount),
  intensity: text, instructions: text, load: optional(text), adjustment: optional(text),
});
const rehab = object({
  status, protocol: text, version: short, source: text, stage: text, functionalStatus: text,
  restrictions: text, progression: text, confirmedBy: short, confirmedAt: short,
  sessionsPerWeek:optional(amount), maxSessionsPerWeek: optional(amount), allowed: array(allowed, 200),
});
const trainingProfile = object({
  startAerobicMinutes: optional(amount),
  familiarOnly: optional(boolean),
  familiarResistanceIds: array(short, 30),
  aerobicCardId: nullable(enumeration("walk", "cycle")),
  maxAerobicMinutes: amount,
  maxResistanceSets: amount,
});
const specification = { equipment: short, tools: toolSettings, kg: optional(amount), detail: optional(short) };
const requirement = object({ ...specification, itemId: short, quantity: amount });
const conditions = optional(object({cardId:short,
  site:optional(object({id:short,name:short,date:short})), checks:array(enumeration('unknown','yes','no'), 10), grip:optional(short)}));
const allocation = optional(object({conditions, other:optional(requirement), primary: optional(requirement), support: optional(requirement)}));
const item = object({ ...specification, id: short, count: amount, preferred: optional(boolean),
  access: enumeration("available","received","pending","absent","unknown"), start: optional(short), end: optional(short) });
const book = object({ places: array(object({id: short, name: short, complete: boolean, items: array(item, 200)}), 30), weekly: array(short, 7) });
const inventory: Rule = (value, budget) => {
  const decoded = book(value, budget) as NonNullable<Member["inventory"]>;
  const ids = decoded.places.flatMap(p => [p.id, ...p.items.map(i => i.id)]);
  if (!ids.length || ids.some(id => !id.trim()) || new Set(ids).size !== ids.length) throw malformed();
  return decoded;
};
const member = object({
  assessments:optional(structuredField(isAssessmentList)),
  inventory: optional(inventory),
  tools: toolSettings,
  revision: counter, age: amount, goal, experience: text, activity: text, equipment: array(short, 100),
  availableWeekdays: optional(nullable(array(number,7))),
  preferredDaysPerWeek: optional(amount), preferredMinutes: optional(amount),
  daysPerWeek: amount, minutes: amount, health: fact, restrictions: fact, information: fact, rehab: nullable(rehab), trainingProfile: optional(trainingProfile),
});
const exercise = object({
  orderId:optional(short), sideDose,
  blockMinutes: optional(amount), allocation,
  tools: toolSettings,
  id: short, cardId: short, name: short, purpose: text, kind, equipment: short,
  sets: amount, reps: amount, minutes: amount, restSeconds: amount,
  intensity: text, load: text, instructions: text, adjustment: text, sourceQuote: text,
});
function structuredField(valid:(v:unknown)=>boolean):Rule {
  return (value,budget)=>{
    if(!valid(value)) throw malformed();
    consume(budget,new TextEncoder().encode(JSON.stringify(value)).byteLength);
    return structuredClone(value);
  };
}
const session = object({ circuit:optional(structuredField(isCircuit)), placeId: optional(short), id: short, date: short, title: text, exercises: array(exercise, 200) });
const plan = object({
  id: short, revision: counter, startDate: short, weeks: number, timezone: short, goal,
  sessions: array(session, 1000), checkpoint: short, progression: text, sourceText: text,
  sourceComparedWithOrders: optional(boolean), sourceConfirmed: boolean, origin: enumeration("generated", "imported", "manual"),
});
const exerciseFields = Object.keys(EXERCISE_FIELD_LABELS);
const finding = object({
  id: short, status: enumeration("conflict", "unknown", "unsupported", "option", "clear"),
  blocking: boolean, title: text, detail: text, memberField: optional(short), planField: optional(enumeration("circuit", "setup", "source", "period", "schedule")), sessionId: optional(short), exerciseId: optional(short),
  exerciseFields: optional(array(enumeration(...exerciseFields), exerciseFields.length)),
});
const review = object({ key: string(MAX_WORKSPACE_BYTES), policyVersion: short, reviewedAt: short, findings: array(finding, 5000) });
const final = object({
  id: short, confirmedAt: short, confirmedBy: short, member, plan, review, bodyRevision: counter,
});
const metric = object({
  metric: enumeration("height", "weight", "skeletalMuscle", "fatMass", "fatPercent"),
  value: number, unit: enumeration("cm", "in", "kg", "lb", "%"), page: nullable(counter), region: text,
});
const body = object({
  measuredOn: short, device: text, conditions: text, confirmedBy: short, confirmedAt: short,
  source: enumeration("manual", "image", "pdf"), values: array(metric, 5),
});
const workspace = object({
  version: enumeration(1), setup: object({ mode: enumeration("new", "import"), source: text, startDate: short, weeks: number }), member, plan: nullable(plan), body: nullable(body), bodyRevision: counter,
  finals: array(object({ snapshot: final, body: nullable(body) }), 50),
});
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
function confirmedMeasurement(value: BodyMeasurement | null): void {
  if (value === null) return;
  const timestamp = value.confirmedAt;
  const validTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(timestamp) &&
    Number.isFinite(Date.parse(timestamp)) && new Date(timestamp).toISOString().slice(0, 19) === timestamp.slice(0, 19);
  if (!validDate(value.measuredOn) || !value.confirmedBy.trim() || !validTimestamp || !value.values.length) throw malformed();
  const units: Record<string, string[]> = { height: ["cm", "in"], weight: ["kg", "lb"], skeletalMuscle: ["kg", "lb"], fatMass: ["kg", "lb"], fatPercent: ["%"] };
  const seen = new Set<string>();
  for (const metric of value.values) {
    if (seen.has(metric.metric) || !units[metric.metric]?.includes(metric.unit) || metric.value <= 0 ||
      (metric.metric === "fatPercent" && metric.value > 100)) throw malformed();
    // Side-by-side manual comparison can verify a location without identifying a page number.
    if (value.source !== "manual" && (!metric.region.trim() || (metric.page !== null && metric.page < 1))) throw malformed();
    if (value.source === "manual" && metric.page !== null) throw malformed();
    seen.add(metric.metric);
  }
}
function decode(value: unknown): SavedWorkspace {
  if (value && typeof value === "object" && "version" in value && value.version !== 1) {
    throw new Error("지원하지 않는 저장 버전입니다. 현재 작업은 그대로 유지됩니다.");
  }
  const result = workspace(value, { bytes: MAX_WORKSPACE_BYTES }) as SavedWorkspace;
  // Confirmed measurements have a fixed input contract, unlike incomplete planning drafts.
  confirmedMeasurement(result.body);
  const finalIds = new Set<string>();
  // Historical approvals remain historical. They are never re-approved against today's policy.
  for (const entry of result.finals) {
    if (!entry.snapshot.id.trim() || finalIds.has(entry.snapshot.id)) throw malformed();
    finalIds.add(entry.snapshot.id);
    confirmedMeasurement(entry.body);
    deepFreeze(entry);
  }
  return result;
}
function enforceSize(serialized: string): void {
  if (serialized.length > MAX_WORKSPACE_BYTES || new TextEncoder().encode(serialized).byteLength > MAX_WORKSPACE_BYTES) {
    throw tooLarge();
  }
}
export function saveWorkspace(storage: Storage, value: SavedWorkspace): void {
  // Validate and serialize before writing. Web Storage setItem is atomic if quota or access fails.
  const serialized = JSON.stringify(decode(value));
  enforceSize(serialized);
  try {
    storage.setItem(WORKSPACE_STORAGE_KEY, serialized);
  } catch (error) {
    if (error instanceof Error && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      throw new Error("브라우저 저장 공간이 부족합니다. 현재 작업과 이전 저장 자료는 유지됩니다.");
    }
    throw new Error("이 브라우저에서 로컬 저장을 사용할 수 없습니다. 현재 작업과 이전 저장 자료는 유지됩니다.");
  }
}
export function loadWorkspace(storage: Storage): SavedWorkspace | null {
  let serialized: string | null;
  try { serialized = storage.getItem(WORKSPACE_STORAGE_KEY); }
  catch { throw new Error("이 브라우저에서 저장 자료에 접근할 수 없습니다. 현재 작업은 그대로 유지됩니다."); }
  if (serialized === null) return null;
  enforceSize(serialized);
  let value: unknown;
  try { value = JSON.parse(serialized); }
  catch { throw malformed(); }
  const loaded = decode(value);
  if (loaded.plan) loaded.plan = refreshDraftLoadGuidance(loaded.plan, loaded.member);
  return loaded;
}

// Consultation records use a separate key and schema but share the same bounded value decoders.
export const storageSchema = { sideDose, requirement, allocation, object, array, optional, nullable, enumeration, counter, number, boolean, text, short, string, member, body, confirmedMeasurement, deepFreeze, enforceSize };
