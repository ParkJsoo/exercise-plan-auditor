import { expect, test } from "@playwright/test";
import { blankMember, emptyPlan, finalizePlan, generatePlan, makeExercise, reviewPlan, type Fact, type Member } from "../src/studio/model";
import { loadWorkspace, MAX_WORKSPACE_BYTES, saveWorkspace, WORKSPACE_STORAGE_KEY, type SavedWorkspace } from "../src/studio/storage";

class MemoryStorage implements Storage {
  records = new Map<string, string>(); writes = 0; error: Error | null = null;
  get length() { return this.records.size; }
  clear() { this.records.clear(); }
  key(index: number) { return [...this.records.keys()][index] ?? null; }
  getItem(key: string) { if (this.error) throw this.error; return this.records.get(key) ?? null; }
  removeItem(key: string) { this.records.delete(key); }
  setItem(key: string, value: string) { if (this.error) throw this.error; this.records.set(key, value); this.writes++; }
}
function blank(): SavedWorkspace {
  const member = blankMember();
  return { version: 1, setup: { mode: "new", source: "", startDate: "2026-12-11", weeks: 4 }, member, plan: emptyPlan(member, "2026-12-11", 4), body: null, bodyRevision: 0, finals: [] };
}
const confirmed = (value: string): Fact => ({ status: "confirmed", value, source: "합성 확인 기록", confirmedAt: "2026-12-11" });
function complete(): SavedWorkspace {
  const member: Member = { ...blankMember(), age: 35, goal: "strength", daysPerWeek: 2, minutes: 30,
    experience: "합성 입문", activity: "주 2회 걷기", information: confirmed("확인됨"),
    health: { ...confirmed(""), status: "not_applicable" }, restrictions: { ...confirmed(""), status: "not_applicable" } };
  const plan = generatePlan(member, "2026-12-11", 1);
  const snapshot = finalizePlan(member, plan, reviewPlan(member, plan, 1), "합성 확인자", 1);
  const body = { measuredOn: "2026-12-10", device: "합성 장비", conditions: "합성 조건", confirmedBy: "합성 확인자", confirmedAt: "2026-12-11T10:00:00Z",
    source: "image" as const, values: [{ metric: "weight", value: 70.2, unit: "kg", page: 1, region: "왼쪽 위" }] };
  return { version: 1, setup: { mode: "new", source: "", startDate: "2026-12-11", weeks: 1 }, member, plan, body, bodyRevision: 1, finals: [{ snapshot, body }] };
}

test("불러오기는 빈 저장소에 쓰지 않고 미완료 초안을 그대로 복원한다", () => {
  const storage = new MemoryStorage();
  expect(loadWorkspace(storage)).toBeNull(); expect(storage.writes).toBe(0);
  const value = blank();
  value.plan!.sessions.push({ id: "incomplete", date: "", title: "", exercises: [{ ...makeExercise(), sets: null, intensity: "" }] });
  value.member.rehab = { status: "unknown", protocol: "", version: "", source: "", stage: "", functionalStatus: "", restrictions: "", progression: "", confirmedBy: "", confirmedAt: "", allowed: [] };
  saveWorkspace(storage, value);
  const loaded = loadWorkspace(storage)!;
  expect(loaded).toEqual(value); expect(storage.writes).toBe(1);
  expect(loaded.member).not.toBe(value.member);
  expect(loaded.plan!.sessions[0].exercises[0].sets).toBeNull();
  expect(loaded.member.information.status).toBe("unknown");
});

test("선택 확인값과 이전 확정본은 보존하고 현재 평가는 저장하지 않는다", () => {
  const storage = new MemoryStorage(), value = complete();
  saveWorkspace(storage, value);
  const loaded = loadWorkspace(storage)!;
  expect(loaded).toEqual(value);
  expect(Object.hasOwn(loaded, "review")).toBe(false);
  expect(Object.isFrozen(loaded.finals[0].snapshot.plan.sessions[0])).toBe(true);
  expect(Object.isFrozen(loaded.finals[0].body)).toBe(true);
  loaded.plan!.sessions[0].title = "새 초안 제목";
  expect(loaded.finals[0].snapshot.plan.sessions[0].title).not.toBe("새 초안 제목");
  expect(storage.getItem(WORKSPACE_STORAGE_KEY)).not.toContain("data:image");
});

test("과거 정책의 확정본을 새 승인으로 바꾸지 않는다", () => {
  const storage = new MemoryStorage(), value = structuredClone(complete());
  value.finals[0].snapshot.review.policyVersion = "historical-policy-v0";
  value.finals[0].snapshot.review.key = "historical-key";
  saveWorkspace(storage, value);
  expect(loadWorkspace(storage)!.finals[0].snapshot.review.policyVersion).toBe("historical-policy-v0");
});

test("저장된 초안의 예전 표준 안내만 현재 운동 유형에 맞게 고친다", () => {
  const db = new MemoryStorage();
  const value = complete(), legacy = makeExercise("squat").load;
  const member: Member = { ...value.member, goal: "fitness", minutes: 40 };
  const plan = generatePlan(member, "2026-12-11", 1);
  plan.sessions[0].exercises.find(exercise => exercise.cardId === "walk")!.load = legacy;
  plan.sessions[0].exercises.find(exercise => exercise.cardId === "warm-up")!.load = legacy;
  plan.sessions[0].exercises.push({ ...makeExercise("custom"), kind: "aerobic", name: "수기 걷기", minutes: 2, purpose: "유산소",
    instructions: "합성 확인 동작", restSeconds: 0 });
  plan.sessions[1].exercises.find(exercise => exercise.cardId === "walk")!.load = "현장에서 확인한 별도 걷기 부하";
  const snapshot = finalizePlan(member, plan, reviewPlan(member, plan), "합성 확인자");
  saveWorkspace(db, { ...value, member, plan, finals: [{ snapshot, body: null }] });
  const loaded = loadWorkspace(db)!;
  expect(loaded.plan!.revision).toBe(plan.revision + 1);
  expect(loaded.plan!.sessions[0].exercises.find(exercise => exercise.cardId === "walk")!.load).toBe(makeExercise("walk").load);
  expect(loaded.plan!.sessions[0].exercises.find(exercise => exercise.cardId === "warm-up")!.load).toBe(makeExercise("warm-up").load);
  expect(loaded.plan!.sessions[0].exercises.find(exercise => exercise.name === "수기 걷기")!.load).toBe(makeExercise("walk").load);
  expect(loaded.plan!.sessions[1].exercises.find(exercise => exercise.cardId === "walk")!.load).toBe("현장에서 확인한 별도 걷기 부하");
  expect(loaded.finals[0].snapshot).toEqual(snapshot);
  expect(db.writes).toBe(1);
});

test("손상 JSON·알 수 없는 버전·잘못된 scalar와 enum을 거부한다", () => {
  const storage = new MemoryStorage();
  for (const raw of ["{", "null", "[]", "true", JSON.stringify({ ...blank(), version: 2 })]) {
    storage.setItem(WORKSPACE_STORAGE_KEY, raw);
    expect(() => loadWorkspace(storage)).toThrow();
  }
  const corruptions: Array<(value: any) => void> = [
    v => { v.setup.mode = "auto"; }, v => { v.setup.source = null; }, v => { v.setup.weeks = "4"; }, v => { delete v.setup; },
    v => { v.member.age = "35"; }, v => { v.member.goal = "diagnosis"; }, v => { v.member.information.status = "approved"; },
    v => { delete v.member.activity; }, v => { v.member.equipment = [null]; }, v => { v.bodyRevision = -1; },
    v => { v.plan.sessions = {}; }, v => { v.plan.sourceConfirmed = 1; }, v => { v.plan.origin = "ai-confirmed"; },
    v => { v.body.source = "remote"; }, v => { v.body.values[0].metric = "strength"; },
    v => { v.finals[0].snapshot.review.findings[0].blocking = "no"; },
  ];
  for (const corrupt of corruptions) {
    const value = structuredClone(complete()); corrupt(value);
    storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(value));
    expect(() => loadWorkspace(storage)).toThrow();
  }
});

test("알려진 키만 저장해 원본·미리보기·현재 평가가 끼어드는 것을 막는다", () => {
  const storage = new MemoryStorage();
  for (const corrupt of [
    (v: any) => { v.preview = "blob:temporary"; },
    (v: any) => { v.body.original = "data:image/png;base64,AAAA"; },
    (v: any) => { v.review = v.finals[0].snapshot.review; },
    (v: any) => { v.member.health.__proto__ = { injected: true }; },
  ]) {
    const value = structuredClone(complete()); corrupt(value);
    expect(() => saveWorkspace(storage, value)).toThrow();
  }
  expect(storage.writes).toBe(0);
});

test("용량·항목 수·문자 수 한도와 비유한 수치를 저장 전에 검사한다", () => {
  const storage = new MemoryStorage(), previous = blank(); saveWorkspace(storage, previous);
  const original = storage.getItem(WORKSPACE_STORAGE_KEY);
  const invalidNumber = blank(); invalidNumber.member.age = Number.NaN;
  expect(() => saveWorkspace(storage, invalidNumber)).toThrow();
  const tooMany = blank(); tooMany.member.equipment = Array(101).fill("장비");
  expect(() => saveWorkspace(storage, tooMany)).toThrow();
  const tooLong = blank(); tooLong.member.activity = "가".repeat(32769);
  expect(() => saveWorkspace(storage, tooLong)).toThrow();
  const huge = complete(); huge.finals = Array.from({ length: 50 }, () => structuredClone(huge.finals[0]));
  for (const final of huge.finals) final.snapshot.review.key = "가".repeat(20000);
  expect(() => saveWorkspace(storage, huge)).toThrow("2 MB");
  expect(storage.getItem(WORKSPACE_STORAGE_KEY)).toBe(original);
  expect(storage.writes).toBe(1);
  storage.records.set(WORKSPACE_STORAGE_KEY, " ".repeat(MAX_WORKSPACE_BYTES + 1));
  expect(() => loadWorkspace(storage)).toThrow("2 MB");
});

test("저장 공간 부족·접근 불가에서도 이전 저장을 부분 덮어쓰지 않는다", () => {
  const storage = new MemoryStorage(); saveWorkspace(storage, blank());
  const original = storage.records.get(WORKSPACE_STORAGE_KEY);
  const quota = new Error("quota"); quota.name = "QuotaExceededError"; storage.error = quota;
  expect(() => saveWorkspace(storage, complete())).toThrow("공간이 부족");
  expect(storage.records.get(WORKSPACE_STORAGE_KEY)).toBe(original); expect(storage.writes).toBe(1);
  storage.error = new Error("denied");
  expect(() => saveWorkspace(storage, complete())).toThrow("사용할 수 없습니다");
  expect(() => loadWorkspace(storage)).toThrow("접근할 수 없습니다");
  expect(storage.records.get(WORKSPACE_STORAGE_KEY)).toBe(original);
});


test("계획 생성 전 원문·선택 경로·날짜·기간도 미완료 상태 그대로 복원한다", () => {
  const storage = new MemoryStorage(), value = blank();
  value.plan = null;
  value.setup = { mode: "import", source: "합성 계획 원문\n걷기 20분", startDate: "", weeks: 0 };
  saveWorkspace(storage, value);
  expect(loadWorkspace(storage)).toEqual(value);
  expect(loadWorkspace(storage)!.plan).toBeNull();
});


test("확인된 체성분의 손상 값은 현재 자료와 이전 확정본에서 모두 거부한다", () => {
  const storage = new MemoryStorage();
  const corruptions: Array<(body: NonNullable<SavedWorkspace["body"]>) => void> = [
    b => { b.measuredOn = "not-a-date"; }, b => { b.measuredOn = "2026-02-30"; },
    b => { b.confirmedBy = " "; }, b => { b.confirmedAt = "2026-12-11"; },
    b => { b.confirmedAt = "2026-02-30T10:00:00Z"; }, b => { b.values = []; },
    b => { b.values[0].value = -70; }, b => { b.values[0].value = 0; },
    b => { b.values[0].metric = "height"; }, b => { b.values[0].unit = "%"; },
    b => { b.values.push({ ...b.values[0] }); },
    b => { b.values[0] = { ...b.values[0], metric: "fatPercent", unit: "%", value: 101 }; },
    b => { b.values[0].page = 0; }, b => { b.values[0].region = ""; },
  ];
  for (const corrupt of corruptions) {
    for (const location of ["current", "final"] as const) {
      const value = structuredClone(complete());
      corrupt(location === "current" ? value.body! : value.finals[0].body!);
      storage.records.set(WORKSPACE_STORAGE_KEY, JSON.stringify(value));
      expect(() => loadWorkspace(storage)).toThrow("형식");
    }
  }
  const valid = complete();
  valid.body = { ...valid.body!, source: "manual", values: [{ metric: "fatPercent", value: 100, unit: "%", page: null, region: "수기 입력" }] };
  saveWorkspace(storage, valid);
  expect(loadWorkspace(storage)!.body).toEqual(valid.body);
});

test("저장 자료 내부 확정본 식별자 중복으로 과거 내용이 소실되지 않는다", () => {
  const storage = new MemoryStorage(), value = structuredClone(complete());
  const duplicate = structuredClone(value.finals[0]);
  duplicate.snapshot.plan.sessions[0].title = "같은 식별자의 다른 내용";
  value.finals.push(duplicate);
  storage.records.set(WORKSPACE_STORAGE_KEY, JSON.stringify(value));
  expect(() => loadWorkspace(storage)).toThrow("형식");
  expect(() => saveWorkspace(storage, value)).toThrow("형식");
  expect(storage.writes).toBe(0);
});

test("확인한 수행 정보와 당시 상한을 저장하고 이전 회원 정보 형식도 읽는다", () => {
  const db = new MemoryStorage();
  const state = complete();
  const previousFinal = structuredClone(state.finals[0]);
  state.member.trainingProfile = { familiarResistanceIds: ["chair-squat"], aerobicCardId: null, maxAerobicMinutes: null, maxResistanceSets: 1 };
  state.plan = generatePlan(state.member, state.setup.startDate, 1);
  const snapshot = finalizePlan(state.member, state.plan, reviewPlan(state.member, state.plan, 1), "새 합성 확인자", 1);
  state.finals.push({ snapshot, body: state.body });
  saveWorkspace(db, state);
  const restored = loadWorkspace(db)!;
  expect(restored.member.trainingProfile).toEqual(state.member.trainingProfile);
  expect(restored.plan).toEqual(state.plan);
  expect(restored.finals[0]).toEqual(previousFinal);
  expect(restored.finals[0].snapshot.member.trainingProfile).toBeUndefined();
  expect(restored.finals[1].snapshot.member.trainingProfile).toEqual(state.member.trainingProfile);
});

test("원본을 수기로 대조한 확인값에서 모르는 쪽을 빈 값으로 보존한다", () => {
  for (const source of ["image", "pdf"] as const) {
    const storage = new MemoryStorage();
    const state = complete();
    const body = {
      ...state.body!, source,
      values: [{ ...state.body!.values[0], page: null, region: "수기 대조한 체중 행" }],
    };
    state.body = body;
    state.finals[0].body = body;
    saveWorkspace(storage, state);
    expect(loadWorkspace(storage)!.body).toEqual(body);
    expect(loadWorkspace(storage)!.finals[0].body).toEqual(body);
  }
});

test("이전 판을 보존하며 소도구별 설정을 복원하고 잘못된 자료형은 거부한다", () => {
  const storage = new MemoryStorage(), value = complete();
  value.member.equipment = ["스텝박스"];
  value.member.tools = { stepCm: 12.5, stepSupport: "난간" };
  value.plan!.sessions[0].exercises.push(makeExercise("step-up", value.member.tools));
  saveWorkspace(storage, value);
  const loaded = loadWorkspace(storage)!;
  expect(loaded).toEqual(value);
  expect(loaded.finals[0].snapshot.member.tools).toBeUndefined();
  Object.assign(value.member.tools!, { stepCm: "12cm" });
  expect(() => saveWorkspace(storage, value)).toThrow();
  expect(loadWorkspace(storage)).toEqual(loaded);
});

test('장소별 장비와 회차 배정을 보존하고 중복 식별자 저장 실패 시 구형 이력을 유지한다', async () => {
  const {startInventory, requirement} = await import('../src/studio/inventory');
  const storage = new MemoryStorage(), value = complete();
  const book = startInventory({equipment:['의자']});
  value.member.inventory = book;
  const place = book.places[0]; book.weekly = [place.id];
  const session = value.plan!.sessions[0]; session.placeId = place.id;
  session.exercises[0].allocation = {support:requirement(place.items[0])};
  saveWorkspace(storage,value);
  place.items.push(place.items[0]);
  expect(()=>saveWorkspace(storage,value)).toThrow();
  const saved = loadWorkspace(storage)!;
  expect(saved.member.inventory!.places[0].items).toHaveLength(1);
  expect(saved.plan!.sessions[0]).toEqual(session);
  expect(saved.finals[0].snapshot.member.inventory).toBeUndefined();
});

test('손 운동 · 기존 장비 목록과 새 손별 설정을 구분해 복원한다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const db=new MemoryStorage(),value=blank();
  const items=[stock('악력기'),stock('악력기',{gripSpan:'4 cm',gripGrade:'1단계'}),
    stock('손가락 운동 고리',{fingerSize:'S',fingerGrade:'약'})];
  value.member.inventory={places:[{id:'1',name:'운동실',items,complete:true}],weekly:[]};
  value.plan!.sessions=[{id:'1',date:'2026-12-11',title:'손 운동',exercises:[
    {...makeExercise('hand-grip',items[1].tools),allocation:{primary:requirement(items[1],1)},sideDose:{mode:'left'}},
    {...makeExercise('finger-spread',items[2].tools),allocation:{primary:requirement(items[2],1)},sideDose:{mode:'right'}},
  ]}];
  saveWorkspace(db,value);
  const loaded=loadWorkspace(db)!;
  expect(loaded.member.inventory).toEqual(value.member.inventory);
  expect(loaded.plan).toEqual(value.plan);
});
