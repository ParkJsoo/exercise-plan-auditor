import { expect, test } from "@playwright/test";
import {
  addDays, applyAlternative, blankMember, editPlan, emptyPlan, filterSessions, finalizePlan, generatePlan,
  makeExercise, proposeAlternatives, restorePlan, reviewIsCurrent, reviewPlan, sessionMinutes, totals,
  type AlternativeRequest, type Fact, type Member, type Plan, type Rehab, type Session,
} from "../src/studio/model";

const confirmed = (value: string): Fact => ({ status: "confirmed", value, source: "합성 확인 기록", confirmedAt: "2026-12-11" });
function member(): Member {
  return { ...blankMember(), age: 32, goal: "hypertrophy", experience: "입문", activity: "주 2회 걷기",
    equipment: ["의자", "밴드", "덤벨"], tools: { bandGrade: "A 약", bandAnchor: "가슴 높이 고리" }, daysPerWeek: 3, minutes: 35, information: confirmed("본인과 확인"),
    health: { ...confirmed(""), status: "not_applicable" }, restrictions: { ...confirmed(""), status: "not_applicable" } };
}
function rehabMember(): Member {
  const user = member(); user.goal = "rehab";
  const allowed = (exerciseId: string) => ({ exerciseId, role:"choice" as const, group:"합성 지지 선택", sets: 2, reps: 6, minutes: null, restSeconds: 60,
    intensity: "담당자 확인: 0~10 노력 척도 3", instructions: "확인된 범위에서만 수행", load: "외부 부하 없음", adjustment: "통증이 새로 생기면 중단" });
  user.rehab = { status: "confirmed", protocol: "합성 테스트용 허용표", version: "1", source: "합성 담당자 확인표", stage: "확인된 현 단계",
    functionalStatus: "수행 동작 직접 확인", restrictions: "확인된 목록 밖의 동작 금지", progression: "기능 재확인 후 담당자가 변경", confirmedBy: "합성 확인자", confirmedAt: "2026-12-11", maxSessionsPerWeek: 3, allowed: [allowed("squat"), allowed("chair-squat")] };
  return user;
}
const blockers = (user: Member, plan: Plan) => reviewPlan(user, plan).findings.filter((finding) => finding.blocking);

test("이름이 다른 수기 운동은 중복에서 제외하고 같은 운동의 수기 표기는 중복으로 확인한다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 1);
  const session = plan.sessions[0];
  const custom = (name: string) => ({ ...makeExercise("custom"), name });
  const repeats = () => reviewPlan(user, plan).findings.filter(item => item.title === "세션 안 같은 운동 반복");
  session.exercises.push(custom("레그 프레스"), custom("머신 체스트 프레스"));
  expect(repeats()).toEqual([]);

  const sameCustom = custom("  레그   프레스 ");
  const sameCard = custom("덤벨  고블릿 스쿼트");
  session.exercises.push(sameCustom, sameCard);
  expect(repeats().map(item => item.exerciseId)).toEqual([sameCustom.id, sameCard.id]);
});

test("완전한 성인 입력의 목표별 초안은 확인한 시간·횟수·장비를 지킨다", () => {
  for (const goal of ["fitness", "body_composition", "strength", "hypertrophy"] as const) {
    for (const minutes of [15, 25, 40]) {
      const user = { ...member(), goal, minutes };
      const plan = generatePlan(user, "2026-12-30", 4);
      expect(plan.sessions).toHaveLength(12);
      expect(blockers(user, plan)).toEqual([]);
      expect(plan.sessions.every((session) => sessionMinutes(session) <= minutes)).toBe(true);
      expect(plan.sessions.flatMap((session) => session.exercises).every((ex) => ex.equipment === "맨몸" || user.equipment.includes(ex.equipment))).toBe(true);
    }
  }
  expect(() => generatePlan({ ...member(), minutes: 2 }, "2026-12-11", 1)).toThrow("후보가 없습니다");
});

test("선택한 머신만 같은 운동 목적에 사용하고, 다른 목적은 가용 장비와 확인 동작으로 구성한다", () => {
  const user: Member = { ...member(), equipment: ["머신", "체스트 프레스 머신", "레그 프레스 머신", "덤벨"] };
  const date = "2026-12-11";
  const machinePlan = generatePlan(user, date, 1);
  const ids = (session: Session) => session.exercises.filter(exercise => exercise.kind === "resistance").map(exercise => exercise.cardId);
  expect(ids(machinePlan.sessions[0])).toEqual(["machine-leg-press", "machine-chest-press", "dumbbell-row"]);
  expect(ids(machinePlan.sessions[1])).toEqual(["bridge", "machine-chest-press", "dumbbell-row"]);
  expect(blockers(user, machinePlan)).toEqual([]);

  const legacy = generatePlan({ ...user, equipment: ["머신"] }, date, 1);
  expect(ids(legacy.sessions[0])).toEqual(["squat", "wall-push", "bird-dog"]);
  const familiar = generatePlan({ ...user, trainingProfile: {
    familiarResistanceIds: ["goblet-squat"], aerobicCardId: null, maxAerobicMinutes: null, maxResistanceSets: null,
  } }, date, 1);
  expect(ids(familiar.sessions[0])).toEqual(["goblet-squat", "machine-chest-press", "dumbbell-row"]);
});

test("재활 입력이 있으면 일반 목표에서도 가용 머신을 허용표 밖에 추가하지 않는다", () => {
  const user = { ...rehabMember(), goal: "fitness" as const, equipment: ["레그 프레스 머신", "시티드 로우 머신", "의자"] };
  const plan = generatePlan(user, "2026-12-11", 1);
  expect(plan.sessions.flatMap(session => session.exercises.map(exercise => exercise.cardId))).toEqual(["squat", "chair-squat", "squat"]);
});

test("회원 사실을 케이스의 기본값으로 확인 처리하지 않는다", () => {
  const user = blankMember();
  expect(user.information.status).toBe("unknown");
  expect(() => generatePlan(user, "2026-12-11", 1)).toThrow();
  const manual = emptyPlan(user, "2026-12-11");
  expect(blockers(user, manual).some((finding) => finding.memberField === "information")).toBe(true);
  expect(blockers({ ...member(), information: { ...confirmed("확인"), status: "conflict" } }, generatePlan(member(), "2026-12-11", 1)).some((finding) => finding.status === "conflict")).toBe(true);
});

test("회원·자료·계획·정책 입력 변경은 카운터 실수에도 과거 평가를 무효화한다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 1), review = reviewPlan(user, plan, 2);
  expect(reviewIsCurrent(review, user, plan, 2)).toBe(true);
  expect(reviewIsCurrent(review, { ...user, minutes: 34 }, plan, 2)).toBe(false);
  expect(reviewIsCurrent(review, user, plan, 3)).toBe(false);
  const changed = structuredClone(plan); changed.sessions[0].exercises[1].reps = 9;
  expect(reviewIsCurrent(review, user, changed, 2)).toBe(false);
  expect(reviewIsCurrent({ ...review, policyVersion: "old" }, user, plan, 2)).toBe(false);
  expect(() => finalizePlan(user, changed, review, "확인자", 2)).toThrow("다시 검토");
});

test("확정본은 이후 편집과 원본 참조 변경에도 보존된다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 1);
  const final = finalizePlan(user, plan, reviewPlan(user, plan), "담당 전문가");
  const before = JSON.stringify(final);
  const next = editPlan(plan, (draft) => { draft.sessions[0].exercises[1].reps = 7; });
  user.activity = "변경됨"; plan.sessions[0].title = "다른 제목";
  expect(JSON.stringify(final)).toBe(before);
  expect(next.revision).toBe(2);
  expect(final.plan.revision).toBe(1);
  expect(Object.isFrozen(final.plan.sessions[0].exercises)).toBe(true);
});

test("확인자를 생략하거나 검사 의견을 지워 확정할 수 없다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 1);
  expect(() => finalizePlan(user, plan, reviewPlan(user, plan), " ")).toThrow("확인자");
  const changed = { ...user, minutes: 1 };
  const review = reviewPlan(changed, plan); review.findings = [];
  expect(() => finalizePlan(changed, plan, review, "확인자")).toThrow("해결한 뒤");
});

test("원문 확인 전, 누락된 실행량과 장비, 잘못된 수치는 별개 확인 대상이다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 1);
  const imported = editPlan(plan, (draft) => {
    draft.origin = "imported"; draft.sourceConfirmed = false;
    draft.sessions[0].exercises[1].sets = null;
    draft.sessions[0].exercises[1].restSeconds = Number.NaN;
    draft.sessions[0].exercises[1].equipment = "미확인 장비";
    draft.sessions[0].exercises[1].purpose = "";
    draft.sessions[0].exercises[1].instructions = "";
  });
  const findings = blockers(user, imported);
  expect(findings.some(finding => finding.title === "읽힌 계획 확인 대기")).toBe(true);
  const exercise = imported.sessions[0].exercises[1];
  expect(findings.filter(finding => finding.exerciseId === exercise.id).map(({ title, exerciseFields }) => [title, exerciseFields])).toEqual([
    ["운동 실행 정보 부족", ["purpose", "instructions"]],
    ["실행량 확인 필요", ["sets"]],
    ["휴식 시간 확인 필요", ["restSeconds"]],
    ["확인한 장비와 불일치", ["equipment"]],
  ]);
});

test("일·달력 주·월·기간은 월 경계와 주 중간 시작에도 같은 세션을 사용한다", () => {
  const user = { ...member(), daysPerWeek: 2 }, plan = generatePlan(user, "2026-12-30", 2);
  expect(plan.sessions.map((session) => session.date)).toEqual(["2026-12-30", "2027-01-02", "2027-01-06", "2027-01-09"]);
  expect(filterSessions(plan, "day", "2027-01-02")).toHaveLength(1);
  expect(filterSessions(plan, "week", "2026-12-30")).toHaveLength(2);
  const december = filterSessions(plan, "month", "2026-12-30"), january = filterSessions(plan, "month", "2027-01-01");
  expect(december.length + january.length).toBe(plan.sessions.length);
  expect(totals(december).minutes + totals(january).minutes).toBeCloseTo(totals(plan.sessions).minutes, 6);
  const moved = editPlan(plan, (draft) => { draft.sessions[0].date = "2027-01-01"; });
  expect(filterSessions(moved, "month", "2026-12-01")).toHaveLength(0);
  expect(totals(moved.sessions)).toEqual(totals(plan.sessions));
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  expect(() => addDays("2026-02-30", 1)).toThrow();
});

test("휴식 주와 기간 밖 일정은 구분하고 같은 날짜의 두 세션도 두 회로 계산한다", () => {
  const user = { ...member(), daysPerWeek: 1 }, plan = generatePlan(user, "2026-12-11", 2);
  const rest = editPlan(plan, (draft) => { draft.sessions = [draft.sessions[0]]; });
  expect(reviewPlan(user, rest).findings.some((finding) => finding.title === "2주는 휴식 주" && !finding.blocking)).toBe(true);
  const duplicated = editPlan(plan, (draft) => { draft.sessions[1].date = draft.sessions[0].date; });
  expect(blockers(user, duplicated).some((finding) => finding.title === "1주 횟수 제한 초과")).toBe(true);
  const outside = editPlan(plan, (draft) => { draft.sessions[0].date = "2027-01-01"; });
  expect(blockers(user, outside).some((finding) => finding.title === "일정이 계획 기간 밖")).toBe(true);
});

test("운동 대안은 같은 목적을 보존하고 부하는 다시 결정하며 다른 세션을 바꾸지 않는다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 2), session = plan.sessions[0], exercise = session.exercises[1];
  exercise.load = "기존 중량 30kg";
  const alternatives = proposeAlternatives(user, plan, { scope: "exercise", sessionId: session.id, exerciseId: exercise.id, reason: "장비 선택 변경", goal: "하체 밀기" });
  expect(alternatives.length).toBeGreaterThan(0);
  const changed = applyAlternative(user, plan, alternatives[0]);
  expect(changed.sessions.slice(1)).toEqual(plan.sessions.slice(1));
  const replacement = changed.sessions[0].exercises.find((ex) => ex.id === exercise.id)!;
  expect(replacement.purpose).toBe(exercise.purpose);
  expect(replacement.load).not.toContain("30kg");
  expect(changed.revision).toBe(plan.revision + 1);
  expect(() => applyAlternative({ ...user, activity: "새 확인" }, plan, alternatives[0])).toThrow("다시 비교");
  expect(() => applyAlternative(user, plan, alternatives[0], 1)).toThrow("다시 비교");
});

test("시간 기반 운동과 자전거에서 바꾼 걷기에 운동 유형별 안내를 사용한다", () => {
  const user: Member = { ...member(), goal: "fitness", equipment: ["자전거"], minutes: 40 };
  const plan = generatePlan(user, "2026-12-11", 1);
  const session = plan.sessions[1];
  const bike = session.exercises.find(exercise => exercise.cardId === "cycle")!;
  expect(bike.load).toContain("대화가 가능한 노력");
  expect(makeExercise("warm-up").load).toContain("편안한 범위");
  expect(makeExercise("squat").load).toContain("목표 반복");

  const available = { ...user, equipment: [] };
  const [option] = proposeAlternatives(available, plan, {
    scope: "exercise", sessionId: session.id, exerciseId: bike.id, reason: "자전거를 사용할 수 없음", goal: "같은 유산소 시간",
  });
  const replacement = applyAlternative(available, plan, option).sessions[1].exercises.find(exercise => exercise.id === bike.id)!;
  expect(replacement.cardId).toBe("walk");
  expect(replacement.minutes).toBe(bike.minutes);
  expect(replacement.load).toContain("대화가 가능한 노력");
  expect(replacement.load).not.toContain("목표 반복");
});

test("세션과 주간 대안은 대상 밖을 보존하고 되돌리기는 새 버전이다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 2), session = plan.sessions[0];
  const options = proposeAlternatives(user, plan, { scope: "session", sessionId: session.id, reason: "시간 줄이기", goal: "움직임 종류 유지" });
  expect(options).toHaveLength(1);
  const reduced = applyAlternative(user, plan, options[0]);
  expect(sessionMinutes(reduced.sessions[0])).toBeLessThan(sessionMinutes(session));
  expect(reduced.sessions.slice(1)).toEqual(plan.sessions.slice(1));
  const restored = restorePlan(reduced, plan);
  expect(restored.sessions).toEqual(plan.sessions);
  expect(restored.revision).toBe(reduced.revision + 1);
  const weekOptions = proposeAlternatives(user, plan, { scope: "week", week: 0, reason: "일정 이동", goal: "운동량 유지" });
  expect(weekOptions.length).toBeGreaterThan(0);
  const moved = applyAlternative(user, plan, weekOptions[0]);
  expect(totals(moved.sessions)).toEqual(totals(plan.sessions));
  expect(moved.sessions.slice(3)).toEqual(plan.sessions.slice(3));
});

test("유산소 연장 대안은 상한에 근접하도록 해당 회차의 시간만 바꾸고 미확인 상태를 보존한다", () => {
  const user: Member = { ...member(), goal: "body_composition", minutes: 45, health: blankMember().health, restrictions: blankMember().restrictions };
  const plan = generatePlan(user, "2026-12-11", 1);
  const session = plan.sessions[0];
  const request: AlternativeRequest = { scope: "session", objective: "extend_aerobic", sessionId: session.id,
    reason: "가용 시간 활용", goal: "근력운동과 휴식 유지", targetMinutes: 50, maxAddedAerobicMinutes: 20 };
  const [option] = proposeAlternatives(user, plan, request);
  expect(option.changed).toContain("32.9 → 44.9분");
  const changed = applyAlternative(user, plan, option);
  expect(changed.sessions[0].exercises).toEqual(session.exercises.map(exercise =>
    exercise.cardId === "walk" ? { ...exercise, minutes: 32 } : exercise));
  expect(changed.sessions.slice(1)).toEqual(plan.sessions.slice(1));
  expect(blockers(user, changed).map(finding => finding.memberField)).toEqual(["health", "restrictions"]);
  expect(() => applyAlternative(user, plan, option, 1)).toThrow("다시 비교");
  expect(proposeAlternatives(user, plan, { ...request, maxAddedAerobicMinutes: 3 })[0].changed).toContain("32.9 → 35.9분");
  expect(proposeAlternatives(user, plan, { ...request, targetMinutes: 33.9 })[0].changed).toContain("32.9 → 33.9분");
  expect(proposeAlternatives(user, plan, { ...request, targetMinutes: 33, maxAddedAerobicMinutes: 10 })).toEqual([]);
});

test("유산소 연장 대안은 확인된 활동 상한과 재활·제한·원문·실행량의 보류를 지킨다", () => {
  const profile = { familiarResistanceIds: [], aerobicCardId: null, maxAerobicMinutes: 22, maxResistanceSets: null };
  const user: Member = { ...member(), goal: "fitness", minutes: 45, trainingProfile: profile };
  const plan = generatePlan(user, "2026-12-11", 1);
  const session = plan.sessions[0];
  const request: AlternativeRequest = { scope: "session", objective: "extend_aerobic", sessionId: session.id,
    reason: "가용 시간 활용", goal: "동작 유지", targetMinutes: 45, maxAddedAerobicMinutes: 12 };
  const [limited] = proposeAlternatives(user, plan, request);
  expect(limited.changed).toContain("걷기 20 → 22분");
  expect(proposeAlternatives({ ...user, trainingProfile: { ...profile, maxAerobicMinutes: 20 } }, plan, request)).toEqual([]);
  expect(proposeAlternatives({ ...user, restrictions: confirmed("담당자 유산소 제한") }, plan, request)).toEqual([]);
  for(const status of ['not_applicable','unknown'] as const){
    const restrictions={...confirmed('이전 걷기 제한'),status};
    expect(proposeAlternatives({...user,restrictions},plan,request)).toEqual([]);
  }
  expect(proposeAlternatives({...user, information:{...user.information,status:'unknown'}},plan,request)).toEqual([]);
  expect(proposeAlternatives({ ...user, information: { ...user.information, status: "conflict" } }, plan, request)).toEqual([]);
  expect(proposeAlternatives({ ...user, rehab: rehabMember().rehab }, plan, request)).toEqual([]);
  expect(proposeAlternatives(user, { ...plan, sourceConfirmed: false }, request)).toEqual([]);
  expect(proposeAlternatives(user, { ...plan, sourceText: "회차당 유산소는 20분까지만 합니다." }, request)).toEqual([]);
  expect(proposeAlternatives(user, plan, { ...request, maxAddedAerobicMinutes: undefined })).toEqual([]);
  const withoutAerobic = editPlan(plan, draft => { draft.sessions[0].exercises = session.exercises.filter(exercise => exercise.kind !== "aerobic"); });
  expect(proposeAlternatives(user, withoutAerobic, request)).toEqual([]);
  const twoAerobics = editPlan(plan, draft => { draft.sessions[0].exercises.push(makeExercise("walk")); });
  expect(proposeAlternatives(user, twoAerobics, request)).toEqual([]);
  const withoutRest = editPlan(plan, draft => { draft.sessions[0].exercises[0].restSeconds = null; });
  expect(proposeAlternatives(user, withoutRest, request)).toEqual([]);
  const customProgression = editPlan(plan, draft => { draft.progression = "유산소 총 20분을 넘기지 않습니다."; });
  expect(proposeAlternatives(user, customProgression, request)).toEqual([]);
  for (const field of ["instructions", "adjustment", "sourceQuote"] as const) {
    const customAerobic = editPlan(plan, draft => {
      draft.sessions[0].exercises.find(exercise => exercise.kind === "aerobic")![field] = "20분에 반드시 끝냅니다.";
    });
    expect(proposeAlternatives(user, customAerobic, request)).toEqual([]);
  }
});

test("대안 요청 목적·이유가 없거나 가능한 후보가 없으면 조작된 후보를 반환하지 않는다", () => {
  const user = { ...member(), equipment: [] }, plan = generatePlan(user, "2026-12-11", 1);
  expect(proposeAlternatives(user, plan, { scope: "session", sessionId: plan.sessions[0].id, reason: "", goal: "유지" })).toEqual([]);
  const ex = plan.sessions[0].exercises.find((item) => item.cardId === "squat")!;
  expect(proposeAlternatives(user, plan, { scope: "exercise", sessionId: plan.sessions[0].id, exerciseId: ex.id, reason: "다른 동작", goal: "하체 밀기" })).toEqual([]);
});

test("재활은 확인한 용량으로만 구성하고 준비·정리도 허용 밖에 추가하지 않는다", () => {
  const user = rehabMember(), plan = generatePlan(user, "2026-12-11", 2);
  expect(blockers(user, plan)).toEqual([]);
  expect(plan.sessions.every((session) => session.exercises.length === 1 && session.exercises.every((ex) => ["squat", "chair-squat"].includes(ex.cardId)))).toBe(true);
  expect(plan.sessions[0].exercises.map((ex) => ex.sets)).toEqual([2]);
  const bad = editPlan(plan, (draft) => { draft.sessions[0].exercises[0].reps = 7; });
  expect(blockers(user, bad).some((finding) => finding.title === "확인된 허용 용량·방법과 다름")).toBe(true);
  const added = editPlan(plan, (draft) => { draft.sessions[0].exercises.push(makeExercise("warm-up")); });
  expect(blockers(user, added).some((finding) => finding.title === "확인된 허용 운동 밖")).toBe(true);
  const intensity = editPlan(plan, (draft) => { draft.sessions[0].exercises[0].intensity = "같은 숫자지만 다른 척도"; });
  expect(blockers(user, intensity).some((finding) => finding.title === "확인된 허용 용량·방법과 다름")).toBe(true);
});

test("프로토콜 이름과 경과 날짜만으로 재활 생성·확정은 불가능하다", () => {
  const user = rehabMember();
  user.rehab = { ...user.rehab!, functionalStatus: "", allowed: [] };
  expect(() => generatePlan(user, "2026-12-11", 1)).toThrow("프로토콜");
  const manual = emptyPlan(user, "2026-12-11", 1);
  expect(blockers(user, manual).some((finding) => finding.memberField === "rehab")).toBe(true);
  const fullySpecified = rehabMember();
  fullySpecified.rehab!.allowed[0].sets = null;
  fullySpecified.rehab!.allowed[0].maxSets = 3;
  expect(() => generatePlan(fullySpecified, "2026-12-11", 1)).toThrow("프로토콜");
});

test("체성분 확인값 버전만 바뀌어도 재평가가 필요하지만 운동 처방은 자동 변경되지 않는다", () => {
  const user = { ...member(), goal: "body_composition" as const }, plan = generatePlan(user, "2026-12-11", 1);
  const original = structuredClone(plan), review = reviewPlan(user, plan, 1);
  expect(reviewIsCurrent(review, user, plan, 2)).toBe(false);
  expect(plan).toEqual(original);
  const updated = reviewPlan(user, plan, 2);
  expect(updated.findings.some((finding) => finding.title === "체성분 재확인")).toBe(true);
});


test("재활 허용 운동을 중복하거나 확인된 고정 용량을 줄여 확정할 수 없다", () => {
  const user = rehabMember(), plan = generatePlan(user, "2026-12-11", 1);
  const duplicated = editPlan(plan, (draft) => {
    const original = draft.sessions[0].exercises[0];
    draft.sessions[0].exercises.push({ ...original, id: "another-id" });
  });
  expect(blockers(user, duplicated).some((finding) => finding.title === "세션 안 같은 운동 반복")).toBe(true);
  expect(() => finalizePlan(user, duplicated, reviewPlan(user, duplicated), "담당자")).toThrow();
  const reduced = editPlan(plan, (draft) => { draft.sessions[0].exercises[0].sets = 1; });
  expect(blockers(user, reduced).some((finding) => finding.title === "확인된 허용 용량·방법과 다름")).toBe(true);
  expect(proposeAlternatives(user, plan, { scope: "session", sessionId: plan.sessions[0].id, reason: "시간 줄이기", goal: "회복" })).toEqual([]);
  const bounded = structuredClone(user); bounded.rehab!.allowed[0].minSets = 1;
  expect(blockers(bounded, reduced)).toEqual([]);
});

test("재활 주당 허용 횟수와 보존 요청의 실제 이행을 구분한다", () => {
  const user = rehabMember(), plan = generatePlan(user, "2026-12-11", 1);
  user.rehab!.maxSessionsPerWeek = 2;
  expect(blockers(user, plan).some((finding) => finding.title === "1주 재활 허용 횟수 초과")).toBe(true);
  const general = { ...member(), goal: "fitness" as const, minutes: 45 };
  const generalPlan = generatePlan(general, "2026-12-11", 1);
  const options = proposeAlternatives(general, generalPlan, { scope: "session", sessionId: generalPlan.sessions[0].id, reason: "시간 단축", goal: "유산소 20분 유지" });
  expect(options).toHaveLength(1);
  expect(options[0].requestedGoal).toBe("유산소 20분 유지");
  expect(options[0].preserved).not.toBe(options[0].requestedGoal);
  expect(options[0].tradeoff).toContain("유산소 시간이 줄어");
});


test("다른 세션의 기존 충돌을 유지하면서 한 세션씩 수정할 수 있다", () => {
  const user = { ...member(), goal: "fitness" as const, minutes: 45 };
  const plan = generatePlan(user, "2026-12-11", 1);
  const constrained = { ...user, minutes: 25 };
  const options = proposeAlternatives(constrained, plan, { scope: "session", sessionId: plan.sessions[0].id, reason: "25분 제한 반영", goal: "운동 종류 유지" });
  expect(options).toHaveLength(1);
  expect(options[0].tradeoff).toContain("기존 충돌 2건");
  const next = applyAlternative(constrained, plan, options[0]);
  expect(blockers(constrained, next).filter((finding) => finding.title === "회당 시간 제한 초과")).toHaveLength(2);
});

test("재활 초안의 주당 횟수와 운동 대안은 확인한 허용표를 넘지 않는다", () => {
  const user = rehabMember(); user.rehab!.maxSessionsPerWeek = 2;
  const plan = generatePlan(user, "2026-12-11", 1);
  expect(plan.sessions).toHaveLength(2);
  const session = plan.sessions[0], exercise = session.exercises[0];
  const options = proposeAlternatives(user, plan, { scope: "exercise", sessionId: session.id, exerciseId: exercise.id, reason: "같은 목적 다른 지지", goal: "확인된 허용범위" });
  expect(options).toHaveLength(1);
  const changed = applyAlternative(user, plan, options[0]);
  expect(blockers(user, changed)).toEqual([]);
  expect(changed.sessions[0].exercises[0].cardId).toBe("chair-squat");
});


test("강도 숫자는 확인한 척도 없이 동일한 뜻으로 처리하지 않는다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 1);
  for (const intensity of ["RPE 6", "70%", "6"]) {
    const changed = editPlan(plan, (draft) => { draft.sessions[0].exercises[1].intensity = intensity; });
    expect(blockers(user, changed).some((finding) => finding.title === "강도 척도 확인 필요")).toBe(true);
  }
  for (const intensity of ["RPE 0~10 중 6", "HRmax 70%", "HRR 70%"]) {
    const changed = editPlan(plan, (draft) => { draft.sessions[0].exercises[1].intensity = intensity; });
    expect(blockers(user, changed).some((finding) => finding.title === "강도 척도 확인 필요")).toBe(false);
  }
});


test("확인된 재활 제한은 회원의 우선 목표를 바꿔도 해제되지 않는다", () => {
  for (const goal of ["fitness", "body_composition", "strength", "hypertrophy"] as const) {
    const user = { ...rehabMember(), goal };
    user.rehab!.maxSessionsPerWeek = 2;
    const plan = generatePlan(user, "2026-12-11", 1);
    expect(plan.goal).toBe(goal);
    expect(plan.sessions).toHaveLength(2);
    expect(plan.sessions.every((session) => session.exercises.every((ex) => ["squat", "chair-squat"].includes(ex.cardId)))).toBe(true);
    expect(blockers(user, plan)).toEqual([]);
    const outside = editPlan(plan, (draft) => { draft.sessions[0].exercises.push(makeExercise("walk")); });
    expect(blockers(user, outside).some((finding) => finding.title === "확인된 허용 운동 밖")).toBe(true);
    expect(() => finalizePlan(user, outside, reviewPlan(user, outside), "확인자")).toThrow();
    const session = plan.sessions[0], exercise = session.exercises[0];
    const alternatives = proposeAlternatives(user, plan, { scope: "exercise", objective: "replace_exercise", sessionId: session.id, exerciseId: exercise.id, reason: "허용된 다른 변형", goal: "움직임 목적" });
    expect(alternatives).toHaveLength(1);
    expect(alternatives[0].plan.sessions[0].exercises[0].cardId).toBe("chair-squat");
    expect(blockers(user, alternatives[0].plan)).toEqual([]);
  }
});

test("재활 확인이 미완료인 경우 목표를 변경해도 일반 자동 구성으로 우회할 수 없다", () => {
  const user = { ...rehabMember(), goal: "strength" as const };
  user.rehab!.status = "unknown";
  expect(() => generatePlan(user, "2026-12-11", 1)).toThrow("프로토콜");
  const general = generatePlan({ ...user, rehab: null }, "2026-12-11", 1);
  expect(blockers(user, general).some((finding) => finding.memberField === "rehab")).toBe(true);
  expect(blockers(user, general).some((finding) => finding.title === "확인된 허용 운동 밖")).toBe(true);
  expect(() => finalizePlan(user, general, reviewPlan(user, general), "확인자")).toThrow();
});

test("명시된 세션 단축 목표시간을 충족하는 후보만 제공한다", () => {
  const user = { ...member(), goal: "fitness" as const, minutes: 45 }, plan = generatePlan(user, "2026-12-11", 1), session = plan.sessions[0];
  for (const targetMinutes of [25, 20, 15, 20.1, 20.2, 20.3, 23.7]) {
    const options = proposeAlternatives(user, plan, { scope: "session", objective: "shorten_session", targetMinutes, sessionId: session.id, reason: "수업 시간 조정", goal: "운동 종류·휴식 유지" });
    expect(options).toHaveLength(1);
    const after = options[0].plan.sessions[0];
    expect(sessionMinutes(after)).toBeLessThanOrEqual(targetMinutes);
    expect(after.exercises.map((ex) => [ex.cardId, ex.restSeconds])).toEqual(session.exercises.map((ex) => [ex.cardId, ex.restSeconds]));
    expect(options[0].objective).toBe("shorten_session");
    expect(options[0].targetMinutes).toBe(targetMinutes);
    expect(options[0].plan.sessions.slice(1)).toEqual(plan.sessions.slice(1));
  }
  for (const targetMinutes of [0, -1, Number.NaN, 1, 60]) {
    expect(proposeAlternatives(user, plan, { scope: "session", objective: "shorten_session", targetMinutes, sessionId: session.id, reason: "시간 조정", goal: "운동 종류 유지" })).toEqual([]);
  }
});

test("지원하지 않는 자유 목적과 범위 불일치를 임의 단축으로 처리하지 않는다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-11", 1), session = plan.sessions[0];
  expect(proposeAlternatives(user, plan, { scope: "session", objective: "manual", sessionId: session.id, reason: "시간 늘리기", goal: "운동 종류 유지" })).toEqual([]);
  expect(proposeAlternatives(user, plan, { scope: "session", objective: "replace_exercise", sessionId: session.id, reason: "운동 변경", goal: "운동 종류 유지" })).toEqual([]);
  expect(proposeAlternatives(user, plan, { scope: "week", objective: "reschedule_week", targetMinutes: 20, week: 0, reason: "시간 줄이기", goal: "회복 유지" })).toEqual([]);
});

test("세션 목표시간도 목표와 무관하게 남아 있는 재활 고정 용량을 줄일 수 없다", () => {
  const user = { ...rehabMember(), goal: "strength" as const }, plan = generatePlan(user, "2026-12-11", 1), session = plan.sessions[0];
  const request = { scope: "session" as const, objective: "shorten_session" as const, targetMinutes: 1, sessionId: session.id, reason: "시간 제한", goal: "허용 범위" };
  expect(proposeAlternatives(user, plan, request)).toEqual([]);
  user.rehab!.allowed[0].minSets = 1;
  const permitted = proposeAlternatives(user, plan, request);
  expect(permitted).toHaveLength(1);
  expect(sessionMinutes(permitted[0].plan.sessions[0])).toBeLessThanOrEqual(1);
  expect(blockers(user, permitted[0].plan)).toEqual([]);
});

test("재활과 근력 목표가 함께 있어도 가능한 승인 장비·회당 시간·고정 값을 지킨다", () => {
  const user = { ...rehabMember(), goal: "strength" as const, equipment: ["자전거"], daysPerWeek: 1, minutes: 10 };
  const walk = { role:"choice" as const, group:"유산소", exerciseId: "walk", minutes: 7, restSeconds: 2, intensity: "합성 확인 값",
    instructions: "합성 확인 지시", load: "합성 확인 부하", adjustment: "합성 중단 기준" };
  const cycle = { ...walk, exerciseId: "cycle", minutes: 14 };
  const strength = {...user.rehab!.allowed[0],role:"required" as const,group:undefined};
  user.rehab!.allowed = [cycle, walk, strength];
  const start = "2026-12-28";
  for (const equipment of [["자전거"], []]) {
    const current = { ...user, equipment };
    const plan = generatePlan(current, start, 2);
    expect(blockers(current, plan)).toEqual([]);
    expect(plan.sessions.map(session => session.exercises.map(exercise => exercise.cardId))).toEqual([["walk", "squat"], ["walk", "squat"]]);
    expect(plan.sessions.map(session => session.exercises[0].minutes)).toEqual([7, 7]);
    expect(plan.sessions.map(session => session.exercises[0].restSeconds)).toEqual([2, 2]);
    expect(plan.sessions.every(session => session.exercises[0].intensity === walk.intensity)).toBe(true);
  }
  expect(() => generatePlan({ ...user, minutes: 6 }, start, 1)).toThrow("실행량과 휴식을 담을 수 없습니다");
  user.rehab!.allowed = [{...cycle,role:"required",group:undefined}, strength];
  expect(() => generatePlan({ ...user, equipment: [] }, start, 1)).toThrow(/유산소 활동.*허용 운동이 없습니다/);
});

test("재활 초안이 이전과 같은 합산 순서로 소수 시간 상한을 평가한다", () => {
  const user = { ...rehabMember(), minutes: 1.2, daysPerWeek: 1 };
  const base = { role:"required" as const, intensity: "확인", instructions: "합성 지시", adjustment: "합성 중단 지시" };
  user.rehab!.allowed = [
    { ...base, exerciseId: "warm-up", minutes: 0.1, restSeconds: 0 },
    { ...base, exerciseId: "walk", minutes: 0.4, restSeconds: 12 },
  ];
  const plan = generatePlan(user, "2026-12-28", 1);
  expect(sessionMinutes(plan.sessions[0])).toBe(1.2);
  expect(blockers(user, plan)).toEqual([]);
});

test("교체 장비를 정하면 그 장비의 대안만 찾고 다른 회차는 유지한다", () => {
  const user = { ...member(), goal: "strength" as const }, plan = generatePlan(user, "2026-12-28", 2);
  const session = plan.sessions[0], original = session.exercises.find(exercise => exercise.purpose === "상체 당기기")!;
  Object.assign(original, { cardId: "custom", name: "합성 케이블 로우", equipment: "케이블", load: "30kg", intensity: "합성 현장 확인 강도" });
  const request = { scope: "exercise" as const, sessionId: session.id, exerciseId: original.id, reason: "회차 장비 제약", goal: original.purpose };
  expect(proposeAlternatives(user, plan, request)).toHaveLength(2);
  expect(proposeAlternatives(user, plan, { ...request, targetEquipment: "머신" })).toEqual([]);
  const choices = proposeAlternatives(user, plan, { ...request, targetEquipment: "덤벨" });
  expect(choices).toHaveLength(1);
  expect(choices[0].changed).toContain("강도 합성 현장 확인 강도 → ");
  const next = applyAlternative(user, plan, choices[0]);
  const replacement = next.sessions[0].exercises.find(exercise => exercise.id === original.id)!;
  expect(replacement.equipment).toBe("덤벨");
  expect(replacement.load).not.toContain("30kg");
  expect(next.sessions.slice(1)).toEqual(plan.sessions.slice(1));
});

test("세션을 줄여도 사용자가 지정한 최소 유산소 시간을 유지한다", () => {
  const user = { ...member(), goal: "fitness" as const, minutes: 40 }, plan = generatePlan(user, "2026-12-28", 2);
  const session = plan.sessions[0];
  const request = { scope: "session" as const, sessionId: session.id, reason: "시간 단축", goal: "20분 유지", minAerobicMinutes: 20 };
  const options = proposeAlternatives(user, plan, { ...request, targetMinutes: 31 });
  expect(options).toHaveLength(1);
  const next = options[0].plan.sessions[0];
  expect(totals([next]).aerobicMinutes).toBe(20);
  expect(sessionMinutes(next)).toBeLessThanOrEqual(31);
  expect(next.exercises.map(exercise => exercise.restSeconds)).toEqual(session.exercises.map(exercise => exercise.restSeconds));
  expect(proposeAlternatives(user, plan, { ...request, targetMinutes: 21 })).toEqual([]);
  expect(proposeAlternatives(user, plan, { ...request, targetMinutes: 31, minAerobicMinutes: 21 })).toEqual([]);
});

test("옮길 첫 운동일로 2일 이동하되 7일 구간을 벗어나지 않는다", () => {
  const user = { ...member(), daysPerWeek: 2 }, plan = generatePlan(user, "2026-12-28", 2);
  const request = { scope: "week" as const, week: 0, reason: "장소 예약 변경", goal: "회차 간격 유지" };
  const choices = proposeAlternatives(user, plan, { ...request, targetFirstDate: "2026-12-30" });
  expect(choices).toHaveLength(1);
  expect(choices[0].changed).toContain("2026-12-31 → 2027-01-02");
  const shifted = choices[0].plan.sessions;
  expect(shifted.map(session => session.date)).toEqual(["2026-12-30", "2027-01-02", "2027-01-04", "2027-01-07"]);
  expect(shifted.map(session => session.exercises)).toEqual(plan.sessions.map(session => session.exercises));
  for (const date of ["2026-12-28", "2026-12-27", "2027-01-01", "2027-01-04", "2026-02-30"]) {
    expect(proposeAlternatives(user, plan, { ...request, targetFirstDate: date })).toEqual([]);
  }
});

test("의자만 있는 근비대 초안에서 빠진 상체 당기기는 확인할 선택지로 표시한다", () => {
  const user = { ...member(), equipment: ["의자"], minutes: 13 };
  const plan = generatePlan(user, "2026-12-28", 1);
  const review = reviewPlan(user, plan);
  expect(review.findings).toContainEqual(expect.objectContaining({ status: "option", blocking: false, title: "상체 당기기는 현재 초안에 없음" }));
  const withBand = { ...user, equipment: ["의자", "밴드"] };
  expect(reviewPlan(withBand, generatePlan(withBand, "2026-12-28", 1)).findings.some(finding => finding.title.includes("상체 당기기"))).toBe(false);
});

test("확인되지 않은 시간은 0으로 계산해 단축에 쓰지 않고 목표에 맞는 세트는 남긴다", () => {
  const user = { ...member(), minutes: 45 }, plan = emptyPlan(user, "2026-12-28", 1);
  const exercise = { ...makeExercise("wall-push"), sets: 3, reps: 8, restSeconds: 60 };
  const session: Session = { id: "known", date: plan.startDate, title: "경계 시간", exercises: [exercise] };
  const other = { id: "unknown", date: addDays(plan.startDate, 1), title: "확인 대기",
    exercises: [{ ...makeExercise("warm-up"), minutes: null }] };
  plan.sessions = [session, other];
  const request = { scope: "session" as const, goal: "동작 유지", reason: "시간 단축", targetMinutes: 1.8 };
  expect(proposeAlternatives(user, plan, { ...request, sessionId: other.id })).toEqual([]);
  const options = proposeAlternatives(user, plan, { ...request, sessionId: session.id });
  expect(options).toHaveLength(1);
  expect(options[0].plan.sessions[0].exercises[0].sets).toBe(2);
  expect(options[0].plan.sessions[1]).toEqual(other);
  session.exercises.push({ ...makeExercise("warm-up"), minutes: null });
  expect(proposeAlternatives(user, plan, { ...request, sessionId: session.id })).toEqual([]);
});

test("허용표가 미확인이 되면 자동 교체·시간 단축·주간 이동을 모두 보류한다", () => {
  const user = { ...rehabMember(), goal: "strength" as const, minutes: 20, daysPerWeek: 1 };
  user.rehab!.allowed.push({ role:"required", exerciseId: "walk", minutes: 12, minMinutes: 4, restSeconds: 0, intensity: "합성 강도", instructions: "합성 범위" });
  const plan = generatePlan(user, "2026-12-28", 1);
  const session = plan.sessions[0];
  const requests = [
    { scope: "exercise" as const, sessionId: session.id, exerciseId: session.exercises[0].id },
    { scope: "session" as const, sessionId: session.id, targetMinutes: 10, minAerobicMinutes: 6 },
    { scope: "week" as const, week: 0, targetFirstDate: "2026-12-30" },
  ];
  for (const request of requests) {
    const confirmed = { ...request, reason: "합성 여건 변경", goal: "확인 범위 유지" };
    expect(proposeAlternatives(user, plan, confirmed)).toHaveLength(1);
    const unknown = { ...user, rehab: { ...user.rehab!, status: "unknown" as const } };
    expect(proposeAlternatives(unknown, plan, confirmed)).toEqual([]);
  }
});

test("확인한 동작을 같은 목적에서 우선하고 현재 활동과 시작 분량 상한으로 일반 초안을 조정한다", () => {
  const base = { ...member(), goal: "fitness" as const, equipment: ["의자", "덤벨", "자전거"], daysPerWeek: 2 };
  const profile: NonNullable<Member["trainingProfile"]> = {
    familiarResistanceIds: ["chair-squat", "dumbbell-hinge", "push-up"], aerobicCardId: "cycle",
    maxAerobicMinutes: 6.5, maxResistanceSets: 1,
  };
  const date = "2026-12-21";
  const plain = generatePlan(base, date, 1);
  const tailored = generatePlan({ ...base, trainingProfile: profile }, date, 1);
  expect(plain.sessions[0].exercises[1].cardId).toBe("goblet-squat");
  expect(tailored.sessions[0].exercises[1].cardId).toBe("chair-squat");
  expect(tailored.sessions[1].exercises[1].cardId).toBe("dumbbell-hinge");
  for (const session of tailored.sessions) {
    expect(session.exercises.find(exercise => exercise.kind === "aerobic")).toMatchObject({ cardId: "cycle", minutes: 6.5 });
    expect(session.exercises.filter(exercise => exercise.kind === "resistance").every(exercise => exercise.sets === 1)).toBe(true);
    expect(session.exercises.some(exercise => exercise.cardId === "push-up")).toBe(true);
  }
  const unconfirmed = { ...base, information: { ...base.information, source: "" }, trainingProfile: profile };
  const summary = (plan: Plan) => plan.sessions.map(session => session.exercises.map(exercise => [exercise.cardId, exercise.sets, exercise.reps, exercise.minutes]));
  expect(summary(generatePlan(unconfirmed, date, 1))).toEqual(summary(plain));
  expect(summary(generatePlan({ ...base, experience: "서술형 특이 경험", activity: "서술형 고강도 활동" }, date, 1))).toEqual(summary(plain));
  expect(() => generatePlan({ ...base, equipment: [], trainingProfile: profile }, date, 1)).toThrow("자전거가 필요");
  expect(() => generatePlan({ ...base, trainingProfile: { ...profile, maxResistanceSets: 1.5 } }, date, 1)).toThrow("운동당 세트 상한");
});

test("확인한 활동량 상한으로 최신 평가를 요구하며 수기 및 분할 입력에도 같은 상한을 적용한다", () => {
  const base = { ...member(), goal: "fitness" as const, minutes: 40 };
  const plan = generatePlan(base, "2026-12-21", 1);
  const old = reviewPlan(base, plan);
  const current = { ...base, trainingProfile: { familiarResistanceIds: [], aerobicCardId: null, maxAerobicMinutes: 2, maxResistanceSets: 1 } };
  expect(reviewIsCurrent(old, current, plan)).toBe(false);
  const manual = editPlan(generatePlan(current, "2026-12-21", 1), draft => {
    draft.origin = "manual";
    const session = draft.sessions[0];
    session.exercises.push({ ...makeExercise("walk"), minutes: 1 });
    session.exercises.push({ ...session.exercises[1], cardId: "custom", id: "split", name: "  " + session.exercises[1].name, sets: 1 });
  });
  expect(blockers(current, manual).map(finding => finding.title)).toEqual(expect.arrayContaining([
    "확인한 회당 유산소 시간 상한 초과", "확인한 운동당 세트 상한 초과",
  ]));
  expect(() => finalizePlan(current, manual, reviewPlan(current, manual), "합성 확인자")).toThrow();
  const rehab = { ...rehabMember(), trainingProfile: current.trainingProfile };
  const rehabPlan = generatePlan(rehabMember(), "2026-12-21", 1);
  expect(rehabPlan.sessions[0].exercises[0].sets).toBe(2);
  expect(()=>generatePlan(rehab, "2026-12-21", 1)).toThrow('상한');
  expect(blockers(rehab, rehabPlan).some(f=>f.title.includes('상한'))).toBe(true);
  expect(()=>finalizePlan(rehab,rehabPlan,reviewPlan(rehab,rehabPlan),'합성 확인자')).toThrow();
});

test("관찰한 동작과 실제 사용 설정이 있는 목적별로 소도구를 순환한다", () => {
  const user: Member = { ...member(), equipment: ["밴드", "스텝박스", "메디슨볼", "바벨"],
    tools: { ...member().tools, stepCm: 10, stepSupport: "오른쪽 난간", ballKg: 1.5, barKg: 15 } };
  const ids = () => generatePlan(user, "2026-12-14", 1).sessions.map(s => s.exercises[1].cardId);
  expect(ids()).toEqual(["squat", "bridge", "squat"]);
  user.trainingProfile = { familiarResistanceIds: ["step-up", "ball-squat", "barbell-rdl"], aerobicCardId: null, maxAerobicMinutes: null, maxResistanceSets: 1 };
  expect(ids()).toEqual(["step-up", "barbell-rdl", "ball-squat"]);
  const plan = generatePlan(user, "2026-12-14", 1);
  expect(plan.sessions[0].exercises[1].tools).toEqual({ stepCm: 10, stepSupport: "오른쪽 난간" });
  expect(plan.sessions[0].exercises[3].tools).toEqual(member().tools);
  expect(blockers(user, plan)).toEqual([]);
  const final = finalizePlan(user, plan, reviewPlan(user, plan), "합성");
  user.tools!.stepCm = 15;
  expect(final.plan.sessions[0].exercises[1].tools?.stepCm).toBe(10);
  expect(blockers(user, plan)).toContainEqual(expect.objectContaining({ status: "conflict", exerciseFields: ["stepCm"] }));
  user.tools = { barKg: -1, ballKg: 0, stepCm: 10 };
  expect(ids()).toEqual(["squat", "bridge", "squat"]);
  expect(generatePlan(user, "2026-12-14", 1).sessions[0].exercises[3].cardId).not.toBe("band-row");
});

test("소도구 교체는 다른 운동의 처방량을 이월하지 않고 누락된 칸을 다시 검토한다", () => {
  const user = member(), plan = generatePlan(user, "2026-12-14", 1);
  const s = plan.sessions[0], ex = s.exercises[1];
  const request = { scope: "exercise" as const, sessionId: s.id, exerciseId: ex.id, reason: "환경", goal: ex.purpose, targetEquipment: "스텝박스" };
  user.equipment.push("스텝박스");
  expect(proposeAlternatives(user, plan, request)).toEqual([]);
  user.tools = { ...user.tools, stepCm: 10, stepSupport: "왼쪽 난간" };
  const [option] = proposeAlternatives(user, plan, request);
  expect(option.changed).toContain("높이 10 cm");
  const changed = applyAlternative(user, plan, option);
  const row = changed.sessions[0].exercises[1];
  expect(row).toMatchObject({ cardId: "step-up", sets: null, reps: null, restSeconds: null });
  expect(blockers(user, changed).flatMap(f => f.exerciseFields)).toEqual(["sets", "reps", "restSeconds"]);
  Object.assign(row, { sets: 1, reps: 4, restSeconds: 0 });
  expect(blockers(user, changed)).toEqual([]);
  row.equipment = "맨몸";
  expect(blockers(user, changed).some(f => f.status === "conflict")).toBe(true);
  user.equipment = ["덤벨"];
  expect(proposeAlternatives(user, plan, request)).toEqual([]);
  expect(() => applyAlternative(user, plan, option)).toThrow();
});

test("재활에서 스텝업은 독립 과제이며 높이·지지·담당자 허용을 별도로 대조한다", () => {
  const user = rehabMember(); user.goal = "fitness";
  user.equipment = ["스텝박스", "메디슨볼"];
  const tools = { stepCm: 10, stepSupport: "왼쪽 난간" };
  const allowed = user.rehab!.allowed;
  allowed[0].role="required"; delete allowed[0].group;
  allowed[1] = { ...allowed[0], exerciseId: "step-up", tools, instructions: "앞으로 왼발부터, 전체 6회" };
  user.tools = { ...tools, stepCm: 15, ballKg: 2 };
  const generate = () => generatePlan(user, "2026-12-14", 1);
  expect(generate).toThrow("계단 오르기");
  user.tools.stepCm = 10;
  const plan = generate();
  expect(plan.sessions[0].exercises.map(e => e.cardId)).toEqual(["squat", "step-up"]);
  expect(blockers(user, plan)).toEqual([]);
  expect(proposeAlternatives(user, plan, { scope: "exercise", sessionId: plan.sessions[0].id,
    exerciseId: plan.sessions[0].exercises[0].id, reason: "교체", goal: "하체 밀기" })).toEqual([]);
  user.tools.stepSupport = "무지지";
  plan.sessions[0].exercises[1].tools!.stepSupport = "무지지";
  expect(blockers(user, plan).some(f => f.title.includes("허용 용량"))).toBe(true);
  expect(allowed[1].tools?.stepSupport).toBe("왼쪽 난간");
  allowed[1].load = "";
  expect(generate).toThrow("부하");
});

test("재활 소도구에서 미확인 문구와 장비 우회는 차단하고 회차별 설정을 분리한다", () => {
  const user = rehabMember();
  const allowed = { ...user.rehab!.allowed[0], role:"required" as const,group:undefined, exerciseId: "band-row", tools: { ...user.tools } };
  user.rehab!.allowed = [allowed];
  const plan = generatePlan(user, "2026-12-14", 1);
  const changed = editPlan(plan, p => { p.sessions[0].exercises[0].tools!.bandGrade = "다른 등급"; });
  expect(changed.sessions[1].exercises[0].tools).toEqual(user.tools);
  for (const key of ["load", "intensity", "instructions", "adjustment"] as const) {
    user.rehab!.allowed[0] = { ...allowed, [key]: "미확인" };
    expect(() => generatePlan(user, "2026-12-14", 1)).toThrow();
    expect(blockers(user, plan)).toContainEqual(expect.objectContaining({ memberField: "rehab" }));
  }
  const ordinary = member(), draft = generatePlan(ordinary, "2026-12-14", 1);
  draft.sessions[0].exercises[1] = { ...makeExercise("squat"), equipment: "밴드", tools: ordinary.tools };
  expect(blockers(ordinary, draft)).toContainEqual(expect.objectContaining({ exerciseFields: ["equipment"] }));
});

test('주간 장소별 생성과 대여 만료, 다른 장소로 변경할 때의 배정 및 대안을 대조한다', async()=>{
  const {stock}=await import('../src/studio/inventory');
  const user=member();user.daysPerWeek=2;
  const chair={...stock('의자'), access:'received' as const,start:'2026-12-14', end:'2026-12-14'};
  user.inventory={weekly:['gym','home'], places:[
    {id:'home',name:'집',complete:true,items:[stock('벽'),stock('밴드',user.tools)]},
    {id:'gym',name:'센터',complete:true,items:[stock('벽'),chair,stock('메디슨볼',{ballKg:2})]},
  ]};
  const plan=generatePlan(user,'2026-12-14',2);
  expect(plan.sessions.map(s=>s.placeId)).toEqual(['gym','home','gym','home']);
  expect(plan.sessions.map(s=>s.exercises.some(e=>e.cardId==='band-row'))).toEqual([false,true,false,true]);
  expect(plan.sessions[0].exercises[1].cardId).toBe('chair-squat');
  expect(plan.sessions[2].exercises[1].cardId).toBe('squat');
  expect(blockers(user,plan)).toEqual([]);
  const request = {scope:'exercise' as const, sessionId:plan.sessions[0].id, exerciseId:plan.sessions[0].exercises[1].id,
    reason:'공',goal:'하체',targetEquipment:'메디슨볼'};
  const [alt]=proposeAlternatives(user,plan,request);
  expect(alt.changed).toContain('공 2 kg');
  expect(proposeAlternatives(user,plan,{scope:'week',week:0,reason:'일정',goal:'유지',targetFirstDate:'2026-12-15'})).toEqual([]);
  plan.sessions[0].placeId='home';
  expect(blockers(user,plan).some(b=>b.exerciseFields?.includes('allocation'))).toBeTruthy();
  expect(proposeAlternatives(user,plan,request)).toEqual([]);
  expect(()=>applyAlternative(user,plan,alt)).toThrow();
});
test('재활 허용 설정을 한 보유 행에서 찾아 회차에 고정하고 과거 출력은 보존한다', async()=>{
  const {stock}=await import('../src/studio/inventory');
  const {projectPlan}=await import('../src/studio/handoutDocument');
  const user=rehabMember(), tools={stepCm:10,stepSupport:'난간'};
  user.rehab!.allowed[0].role='required'; delete user.rehab!.allowed[0].group;
  user.rehab!.allowed[1]={...user.rehab!.allowed[0],exerciseId:'step-up',tools,instructions:'확인한 지시'};
  const items=[stock('스텝박스',{stepCm:15,stepSupport:'난간'}),stock('스텝박스',{stepCm:10,stepSupport:'무지지'})];
  user.inventory={weekly:[],places:[{id:'A',name:'센터',items,complete:true}]};
  expect(()=>generatePlan(user,'2026-12-14',1)).toThrow('계단 오르기');
  items.push(stock('스텝박스',tools));
  const plan=generatePlan(user,'2026-12-14',1);
  const review=reviewPlan(user,plan);
  const final=finalizePlan(user,plan,review,'합성 담당자');
  items[2].tools!.stepCm=15;
  expect(blockers(user,plan).some(b=>b.status==='conflict')).toBeTruthy();
  expect(()=>finalizePlan(user,plan,review,'합성 담당자')).toThrow();
  const output=JSON.stringify(projectPlan(final,null,1));
  expect(output).toContain('높이 10 cm');expect(output).not.toContain('15 cm');
  expect(output).toContain('센터');
});
test('밴드 로우 고정점이 없으면 기존 방식에서도 초안·대안·확정에서 제외한다',()=>{
  const m=member(), plan=generatePlan(m,'2026-12-14',1);
  m.tools!.bandAnchor='없음';
  expect(blockers(m,plan).some(b=>b.detail.includes('고정점'))).toBe(true);
  expect(generatePlan(m,'2026-12-14',1).sessions.flatMap(s=>s.exercises).some(e=>e.cardId==='band-row')).toBe(false);
});

test('재활 덤벨은 담당자가 지정한 개당 부하와 개수만 허용하고 별도 중량 추가를 거부한다',async()=>{
  const {stock, requirement}=await import('../src/studio/inventory');
  const user=rehabMember(), heavy={...stock('덤벨'),kg:12,count:2}, light={...stock('덤벨'),kg:2,count:1};
  const row={...user.rehab!.allowed[0],role:'required' as const,group:undefined,exerciseId:'goblet-squat',load:'2 kg 1개',unitKg:2,units:1};
  user.rehab!.allowed=[row];
  const site={id:'gym',name:'센터',items:[heavy],complete:true};
  user.inventory={weekly:[],places:[site]};
  expect(()=>generatePlan(user,'2026-12-14',1)).toThrow();
  site.items.push(light);
  const plan=generatePlan(user,'2026-12-14',1);
  const ex=plan.sessions[0].exercises[0];
  expect(ex.allocation?.primary).toEqual(requirement(light,1));
  expect(blockers(user,plan)).toEqual([]);
  ex.allocation={primary:requirement(heavy,2)};
  expect(blockers(user,plan).some(x=>x.detail.includes('무게·개수'))).toBe(true);
  ex.allocation={primary:requirement(light,1),support:requirement(heavy,1)};
  expect(blockers(user,plan).some(x=>x.detail.includes('추가 장비'))).toBe(true);
  ex.allocation={primary:requirement(light,1)};
  delete user.rehab!.allowed[0].units;
  expect(blockers(user,plan).length).toBeGreaterThan(0);
});
test('벽 지지 누락과 기한이 지난 지지물을 검사하고 세션 변경을 보류한다',async()=>{
  const {stock}=await import('../src/studio/inventory');
  const m=member();m.daysPerWeek=1;m.goal='fitness';m.minutes=45;
  const wall={...stock('벽'),access:'received' as const,start:'2026-12-14',end:'2026-12-14'};
  m.inventory={weekly:[],places:[{id:'home',name:'집',items:[wall],complete:true}]};
  const plan=generatePlan(m,'2026-12-14',1);
  const session=plan.sessions[0];
  const req={scope:'session' as const,sessionId:session.id,reason:'시간 활용',goal:'목표',objective:'extend_aerobic' as const,maxAddedAerobicMinutes:4,targetMinutes:45};
  expect(proposeAlternatives(m,plan,req)).toHaveLength(1);
  session.date='2026-12-15';
  expect(proposeAlternatives(m,plan,req)).toHaveLength(0);
  expect(blockers(m,plan).some(f=>f.exerciseFields?.includes('support'))).toBe(true);
  const ex=session.exercises.find(e=>e.cardId==='wall-push')!;
  ex.allocation=undefined;
  expect(blockers(m,plan).some(f=>f.detail.includes('지지물'))).toBe(true);
  const missing=generatePlan(m,'2026-12-15',1);
  expect(missing.sessions[0].exercises.some(e=>e.cardId==='wall-push')).toBe(false);
  expect(reviewPlan(m,missing).findings.some(f=>f.title==='상체 밀기가 없는 회차')).toBe(true);
  m.trainingProfile={familiarResistanceIds:['wall-push'],maxResistanceSets:null,aerobicCardId:null,maxAerobicMinutes:null};
  m.inventory.places[0].items.push(stock('체스트 프레스 머신'));
  expect(generatePlan(m,'2026-12-15',1).sessions[0].exercises.some(e=>e.cardId==='machine-chest-press')).toBe(true);
});

test('생활 운동 · 일곱 동작은 수동 선택하고 장비와 수행 조건과 총시간을 각각 확인한다', async()=>{
  const {everydayCards}=await import('../src/studio/everyday');
  const {stock}=await import('../src/studio/inventory');
  const {assignStock}=await import('../src/studio/sessionEquipment');
  const {sessionTimingReady}=await import('../src/studio/model');
  const user=member(), plan=emptyPlan(user,'2026-12-30',1);
  const items=['의자','물병','평밴드','튜빙 밴드','케틀벨'].map(equipment=>({
    ...stock(equipment,{flatGrade:'합성 평 A',tubeGrade:'합성 튜빙 B'}),count:equipment==='물병'?2:1,
    kg:equipment==='물병'?0.5:equipment==='케틀벨'?6:undefined}));
  user.inventory={weekly:[],places:[{id:'home',name:'집',items,complete:true}]};
  const s:Session={id:'one',date:plan.startDate,placeId:'home',title:'합성 사례',exercises:[]};
  plan.sessions=[s];
  expect(everydayCards).toHaveLength(7);
  const generated=generatePlan(user,plan.startDate,1);
  for(const c of everydayCards){
    expect(generated.sessions.flatMap(s=>s.exercises).some(e=>e.cardId===c.id)).toBe(false);
    const e=assignStock(user,s,makeExercise(c.id));s.exercises=[e];
    expect([e.sets,e.reps,e.restSeconds,e.blockMinutes]).toEqual([null,null,null,null]);
    expect(sessionTimingReady(s)).toBe(false);
    expect(blockers(user,plan).some(f=>f.exerciseFields?.includes('conditions'))).toBe(true);
    Object.assign(e,{sets:2,reps:5,restSeconds:60,intensity:'노력 0~10 중 3',load:'확인한 규격 유지',blockMinutes:4});
    const allocation=e.allocation!;
    allocation.conditions={cardId:c.id,checks:c.checks.map(()=>'yes')};
    if(c.id==='flat-pull-apart'){
      expect(blockers(user,plan).some(f=>f.exerciseFields?.includes('grip'))).toBe(true);
      allocation.conditions.grip='어깨너비';
    }
    expect(blockers(user,plan),c.name).toEqual([]);
    expect(sessionTimingReady(s)).toBe(true);
    expect(sessionMinutes(s)).toBe(4);
    e.blockMinutes=1;
    expect(sessionTimingReady(s)).toBe(false);
    expect(blockers(user,plan).some(f=>f.status==='conflict')).toBe(true);
    e.blockMinutes=36;
    expect(blockers(user,plan).some(f=>f.title==='회당 시간 제한 초과')).toBe(true);
    e.blockMinutes=4;
    allocation.conditions.checks[0]='no';
    expect(blockers(user,plan).some(f=>f.status==='conflict' && f.detail.includes(c.checks[0]))).toBe(true);
    allocation.conditions.checks[0]='yes';
    allocation.primary!.quantity=c.units===1?2:1;
    expect(blockers(user,plan).some(f=>f.status==='conflict' && f.exerciseFields?.includes('quantity'))).toBe(true);
    allocation.primary!.quantity=c.units;
    if(c.seat){
      delete allocation.support;
      expect(blockers(user,plan).some(f=>f.exerciseFields?.includes('support'))).toBe(true);
    }
    if(c.id==='bottle-curl'){
      items[1].count=1;
      expect(blockers(user,plan).some(f=>f.detail.includes('1개만'))).toBe(true);
      items[1].count=2;items[1].kg=undefined;
      expect(blockers(user,plan).some(f=>f.detail.includes('개당 무게'))).toBe(true);
    }
    const rehab=rehabMember();
    rehab.rehab!.allowed[0].exerciseId=c.id;
    expect(()=>generatePlan(rehab,plan.startDate,1)).toThrow();
  }
});

test('생활 운동 · 컬 대안은 다른 규격의 한 병씩을 합치지 않고 로우와 벌리기를 교환하지 않는다',async()=>{
  const {stock}=await import('../src/studio/inventory');
  const user=member(),plan=emptyPlan(user,'2026-12-30',1);
  const e=makeExercise('tube-curl');
  plan.sessions=[{id:'one',date:plan.startDate,title:'집',exercises:[e]}];
  const bottle={...stock('물병'),count:1,kg:0.5,preferred:true};
  user.inventory={weekly:[],places:[{id:'home',name:'집',items:[bottle,{...stock('물병'),count:1,kg:1},
    {...stock('평밴드',{flatGrade:'A'}),count:1}],complete:true}]};
  const offers=()=>proposeAlternatives(user,plan,{scope:'exercise',sessionId:'one',exerciseId:e.id,reason:'장비 교체',goal:'동일한 목적'});
  expect(offers()).toEqual([]);
  bottle.count=2;
  expect(offers()[0].plan.sessions[0].exercises[0]).toMatchObject({cardId:'bottle-curl',sets:null,load:'',intensity:'',blockMinutes:null});
  Object.assign(e,makeExercise('band-row'),{purpose:'어깨 수평 벌리기'});
  expect(offers()).toEqual([]);
});

test('생활 운동 · 이름의 공백과 장비 미배정으로 확인 절차를 건너뛸 수 없다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const user=member(), plan=emptyPlan(user,'2026-12-30',1);
  const row={...stock('물병'),count:1,kg:0.5};
  user.inventory={weekly:[],places:[{id:'home',name:'집',items:[row],complete:true}]};
  const custom={...makeExercise('custom'),name:'양손  물병 컬'.normalize('NFD'),equipment:'물병',allocation:{primary:requirement(row,1)}};
  const s:Session={id:'one',date:plan.startDate,title:'집',exercises:[custom]};
  plan.sessions=[s];
  const fields=blockers(user,plan).flatMap(f=>f.exerciseFields);
  expect(fields).toEqual(expect.arrayContaining(['conditions','quantity','blockMinutes']));
  const e={...makeExercise('kb-goblet'),sets:3,reps:7,restSeconds:20,blockMinutes:5,intensity:'노력 0~10 중 4',load:'합성 부하'};
  s.exercises=[e];
  const [offer]=proposeAlternatives(user,plan,{scope:'exercise',sessionId:s.id,exerciseId:e.id,reason:'장비 없음',goal:'하체 밀기',targetEquipment:'맨몸'});
  expect(offer.plan.sessions[0].exercises[0]).toMatchObject({cardId:'squat',sets:null,reps:null,restSeconds:null,intensity:'',load:''});
  expect(blockers(user,offer.plan).length).toBeGreaterThan(0);
});

test('좌우 운동 · 다른 장소와 대여 기한, 세트 상한 및 45분의 경계를 재검토한다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const {sessionTimingReady}=await import('../src/studio/model');
  const {projectPlan}=await import('../src/studio/handoutDocument');
  const user=member();user.minutes=45;
  const plan=emptyPlan(user,'2026-12-30',1);
  const left={...stock('덤벨'),count:1,kg:4};
  const right={...stock('덤벨'),count:1,kg:6,access:'received' as const,start:plan.startDate,end:plan.startDate};
  const bench={...stock('벤치'),count:1};
  user.inventory={weekly:[],places:[{id:'home',name:'집',items:[left,right],complete:true},{id:'gym',name:'센터',items:[bench],complete:true}]};
  const e=makeExercise('bench-row');
  e.intensity='노력 0~10 중 4';e.load='지정한 덤벨만 사용';
  e.sideDose={mode:'rightFirst',left:{sets:2,reps:8,hold:1},right:{sets:1,reps:6,hold:0},motion:2,rest:15,transition:20,assistance:5};
  e.allocation={primary:requirement(left,1),other:requirement(right,1),support:requirement(bench,1),
    conditions:{cardId:e.cardId,checks:['yes','yes','yes']}};
  const walk={...makeExercise('walk'),minutes:43};
  const s:Session={id:'1',title:'합성',date:plan.startDate,exercises:[walk,e]};plan.sessions=[s];
  expect(blockers(user,plan).some(f=>f.exerciseFields?.includes('support'))).toBe(true);
  user.inventory.places[1].items=[];user.inventory.places[0].items.push(bench);
  expect(totals([s]).sets).toBe(3);expect(totals([s]).minutes).toBeCloseTo(43+100/60);
  e.sideDose.transition=40;
  expect(blockers(user,plan)).toEqual([]);
  const review=reviewPlan(user,plan);
  const final=finalizePlan(user,plan,review,'합성');
  expect(sessionMinutes(s)).toBe(45);
  e.sideDose.assistance=6;
  expect(reviewIsCurrent(review,user,plan)).toBe(false);
  expect(blockers(user,plan).some(f=>f.detail.includes('45분 1초'))).toBe(true);
  expect(projectPlan(final,null,1).plan?.sessions[0].duration).toBe('45분');
  const [shorter]=proposeAlternatives(user,plan,{scope:'session',sessionId:'1',targetMinutes:45,reason:'단축',goal:'시간 상한'});
  expect(shorter.changed).toContain('45분 1초 → 44분 1초');
  expect(shorter.plan.sessions[0].exercises[0].minutes).toBe(42);
  expect(shorter.plan.sessions[0].exercises[1].sideDose).toEqual(e.sideDose);
  e.sideDose.assistance=0;
  e.sideDose.left!.hold=null;
  expect(sessionTimingReady(s)).toBe(false);
  expect(blockers(user,plan).some(f=>f.status==='unknown' && f.exerciseFields?.includes('left'))).toBe(true);
  e.sideDose.left!.hold=1;
  s.date=addDays(plan.startDate,1);
  expect(blockers(user,plan).some(f=>f.status==='conflict' && f.exerciseFields?.includes('other'))).toBe(true);
  e.allocation.other=requirement(left,1);
  expect(blockers(user,plan)).toEqual([]);
  user.trainingProfile={maxResistanceSets:2,maxAerobicMinutes:null,familiarResistanceIds:[],aerobicCardId:null};
  expect(blockers(user,plan).some(f=>f.title.includes('세트 상한'))).toBe(true);
  expect(proposeAlternatives(user,plan,{scope:'exercise',sessionId:'1',exerciseId:e.id,reason:'장비 변경',goal:'당기기'})).toEqual([]);
});

test('좌우 운동 · 가져온 합계나 모호한 이름을 임의의 양측 용량이나 기존 덤벨 로우로 해석하지 않는다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const user=member();
  const {plan}=readPlanText('2026-12-30\n벤치 지지 한 팔  덤벨 로우 양쪽 합쳐 8회\n한 팔 덤벨 로우 좌우 각 2세트 8회\n벽 슬라이드 양쪽 합쳐 1세트 6회',user,'2026-12-30',1);
  const [a,b,c]=plan.sessions[0].exercises;
  expect([a.cardId,b.cardId,c.cardId]).toEqual(['bench-row','custom','custom']);
  expect(a.reps).toBeNull();expect(a.sideDose).toBeUndefined();
  expect(a.sourceQuote).toContain('양쪽 합쳐');
  expect(blockers(user,plan).filter(f=>f.title==='동작 구분 필요')).toHaveLength(2);
  const rehab=rehabMember();
  for (const id of ['bench-row','loop-steps','seated-knee','front-wall-raise']) {
    rehab.rehab!.allowed[0].exerciseId=id;
    expect(()=>generatePlan(rehab,plan.startDate,1)).toThrow();
  }
});

test('좌우 운동 · 구형 수기 확정판의 시간은 옛 방식대로 유지하고 별칭은 새 검토에서 대조한다',async()=>{
  const {projectPlan}=await import('../src/studio/handoutDocument');
  const user=member(), plan=generatePlan(user,'2026-12-30',1);
  const legacy={...makeExercise('custom'),name:'앉은 무릎 펴기',sets:2,reps:8,restSeconds:60};
  plan.sessions[0].exercises=[legacy];
  const snapshot={id:'legacy',confirmedBy:'합성',confirmedAt:'2026-12-12T01:00:00Z',member:user,plan,bodyRevision:0,review:reviewPlan(user,plan)};
  const doc=projectPlan(snapshot,null,1);
  expect(doc.plan!.sessions[0].minutes).toBe(2);
  expect(doc.sections.some(s=>s.lines[0]?.includes('예상 약 2분'))).toBe(true);
  for(const name of ['앉아 무릎 펴기','정면 벽에 팔 올리기','1. 앉은 무릎 펴기','① 벤치 지지 한 팔 덤벨 로우']){
    legacy.name=name;
    expect(blockers(user,plan).some(f=>f.exerciseFields?.includes('mode'))).toBe(true);
  }
});

test('좌우 운동 · 번호나 측면 표시가 붙은 모호한 이름도 가져오기와 수기 검토에서 구분한다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const user=member();
  for(const name of ['1. 한 팔 덤벨 로우','① 벽 슬라이드','왼쪽 한 팔 덤벨 로우','(2) [우] 원암 로우','좌측 한 팔 덤벨 로우','1) 우측 벽 슬라이드','양측 벽 슬라이드']){
    const line=name+' 2세트 8회; 휴식 60초';
    const {plan}=readPlanText(line,user,'2026-12-30',1);
    const e=plan.sessions[0].exercises[0];
    expect(e).toMatchObject({sourceQuote:line,cardId:'custom',sets:null,reps:null,restSeconds:null});
    for(const source of [line,'']){
      e.sourceQuote=source;
      expect(blockers(user,plan).some(f=>f.title==='동작 구분 필요')).toBe(true);
    }
    e.name='무릎 굽히기 벽 슬라이드';
    expect(blockers(user,plan).some(f=>f.title==='동작 구분 필요')).toBe(false);
  }
});

test('지역 동작 · 지지물·동시 수행·유지·회차 상한과 불가 조건을 대조한다',async()=>{
  const {communityCards,comparable}=await import('../src/studio/everyday');
  const {assignStock}=await import('../src/studio/sessionEquipment');
  const {stock}=await import('../src/studio/inventory');
  const {sideMovement}=await import('../src/studio/sideMovement');
  const {readPlanText}=await import('../src/studio/importer');
  const user=member();user.goal='fitness';user.minutes=1;
  const plan=emptyPlan(user,'2026-12-30',1);
  const s:Session={id:'1',date:plan.startDate,title:'합성',exercises:[]};plan.sessions=[s];
  for(const card of communityCards) {
    const item={...stock(card.equipment,{rollerCm:90,miniBallCm:20,blockCm:8,strapCm:180,sliderSurface:'천 면과 마루',
      padWidth:50,padDepth:40,padThickness:6,gripSpan:'4 cm',gripGrade:'2단계',fingerSize:'S',fingerGrade:'약'}),
      count:card.units,kg:card.equipment.includes('커프')?0.5:undefined};
    const kind=['hand-grip','finger-spread','slider-lunge','ankle-knee','wrist-shrug'].includes(card.id)?'resistance':'mobility';
    const items=[item,...(card.support?[{...stock(card.support),count:1}]:[])];
    user.inventory={weekly:[],places:[{id:'room',name:'운동실',items,complete:true}]};
    const e=assignStock(user,s,makeExercise(card.id));
    expect(e).toMatchObject({kind,minutes:null,sets:null,load:'',intensity:''});
    expect(comparable(card.id,'squat')).toBe(false);
    const row={sets:1,reps:2,hold:10};
    const together=['pad-stand','cone-walk','roller-open','mini-curl','block-seat','wrist-shrug'].includes(card.id);
    e.sideDose={...together?{mode:'together',both:row}:{mode:'left',left:row},motion:5,rest:0,assistance:0,transition:30,position:'합성 확인 범위'};
    if (card.id==='cone-walk') Object.assign(e.sideDose,{gapM:4,courseM:7});
    e.intensity='노력 0~10 중 3';e.load='확인한 범위 유지';
    s.exercises=[e];
    expect(blockers(user,plan).some(p=>p.status==='unknown' && p.exerciseFields?.includes('conditions'))).toBe(true);
    e.allocation!.conditions={cardId:card.id,checks:card.checks.map(()=>'yes'),site:{id:'room',name:'운동실',date:s.date}};
    if(card.id==='strap-leg'){
      expect(blockers(user,plan).some(i=>i.exerciseFields?.includes('strapGrip'))).toBe(true);
      e.allocation!.conditions.grip='표시선';
    }
    expect(blockers(user,plan)).toEqual([]);
    expect(sessionMinutes(s)).toBe(1);
    const before=reviewPlan(user,plan);
    e.sideDose.transition=31;
    expect(reviewIsCurrent(before,user,plan)).toBe(false);
    expect(blockers(user,plan).some(p=>p.title==='회당 시간 제한 초과')).toBe(true);
    e.sideDose.transition=30;
    expect(sideMovement(card.sideType!,{...e.sideDose,mode:together?'left':'together'}).issues.some(i=>i.status==='unsupported')).toBe(true);
    expect(sideMovement(card.sideType!,{...e.sideDose,position:'미확인'}).seconds).toBeNull();
    row.hold=0;
    expect(blockers(user,plan).some(i=>i.status==='conflict')).toBe(['pad-stand','roller-open','yoga-arm','block-seat','strap-leg','ankle-knee'].includes(card.id));
    row.hold=10;
    for(const i of card.checks.keys()){
      e.allocation!.conditions!.checks[i]='no';
      expect(blockers(user,plan).some(p=>p.status==='conflict' && p.exerciseFields?.includes('conditions'))).toBe(true);
      e.allocation!.conditions!.checks[i]='yes';
    }
    if(card.support) {
      e.allocation!.support=undefined;
      expect(blockers(user,plan).some(p=>p.exerciseFields?.includes('support'))).toBe(true);
    }
    const raw=card.name+' 2세트 4회';
    const imported=readPlanText(raw,user,s.date,1).plan.sessions[0].exercises[0];
    const needsSiteCheck=['pad-stand','cone-walk'].includes(card.id);
    expect(imported).toMatchObject({cardId:needsSiteCheck?'custom':card.id,kind,sourceQuote:raw,sets:null,reps:null});
    expect(imported.sideDose).toBeUndefined();
    expect(blockers(rehabMember(),plan).some(i=>i.title==='재활 지원 범위 밖')).toBe(true);
  }
});

test('슬라이더와 커프 · 발목 중량 표시가 있는 무릎 펴기는 원문을 보존하고 변형 선택을 기다린다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const user=member();
  for(const line of ['발목 중량 커프를 착용하고 앉은 무릎 펴기 1세트 2회','앉은 무릎 펴기 2세트 8회; 부하: 발목 중량 1kg',
    '1) 앉아 무릎 펴기 1세트 2회 | 모래주머니','앉은 무릎 펴기 1세트 2회; 부하: 0.5 KG',
    '앉은 무릎 펴기 2세트 8회; 부하: 발목 0.5㎏','앉은 무릎 펴기; 부하: 발목 1 lb','앉은 무릎 펴기; 부하: 1파운드']){
    const {plan}=readPlanText(line,user,'2026-12-30',1);
    expect(plan.sessions[0].exercises[0]).toMatchObject({cardId:'custom',sets:null,reps:null,sourceQuote:line,equipment:''});
    expect(blockers(user,plan).some(i=>i.title==='동작 구분 필요')).toBe(true);
  }
  const raw='발목 중량 커프 앉은 무릎 펴기 왼쪽; 수행: 왼발에 커프 고정; 부하: 0.5 kg';
  expect(readPlanText(raw,user,'2026-12-30',1).plan.sessions[0].exercises[0]).toMatchObject({
    cardId:'ankle-knee',instructions:'',load:'',sourceQuote:raw,
  });
  expect(readPlanText('앉은 무릎 펴기 1세트 2회',user,'2026-12-30',1).plan.sessions[0].exercises[0].cardId).toBe('seated-knee');
});

test('슬라이더와 커프 · 양 손목에 필요한 수량, 단위, 부위와 한쪽 발목 조건을 확인한다',async()=>{
  const {stock,stockIssues,requirement}=await import('../src/studio/inventory');
  const {sideMovement}=await import('../src/studio/sideMovement');
  const wrist={...stock('손목 중량 커프'),kg:0.25,count:1};
  const ankle={...stock('발목 중량 커프'),kg:0.25,count:1};
  const chair={...stock('의자'),count:1};
  const room={id:'1',name:'집',items:[wrist,ankle,chair],complete:true};
  const issues=()=>stockIssues(room,{date:'2026-12-30'},wrist.equipment,{
    primary:requirement(wrist,2),support:requirement(chair,1),
    conditions:{cardId:'wrist-shrug',checks:['yes','yes','yes']},
  },'wrist-shrug');
  expect(issues().some(i=>i.status==='conflict' && i.target==='quantity')).toBe(true);
  wrist.count=2;
  expect(issues()).toEqual([]);
  wrist.kg=0;
  expect(issues().some(i=>i.message.includes('개당 무게'))).toBe(true);
  const row={sets:1,reps:1,hold:3};
  expect(sideMovement('ankle',{mode:'leftFirst',left:row,right:row,position:'개별 확인',motion:3,rest:0,transition:10,assistance:0})
    .issues.some(i=>i.status==='unsupported')).toBe(true);
});

test('손 운동 · 측정·압축 링·부분 벌리기를 구분하고 손별 부하와 반복을 추정하지 않는다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const {sideMovement}=await import('../src/studio/sideMovement');
  const {availability,stock}=await import('../src/studio/inventory');
  const user=member();
  const parse=(text:string)=>readPlanText(text,user,'2026-12-30',1).plan.sessions[0].exercises[0];
  for(const heading of ['악력 측정 25 kg','그립 링 쥐기','운동 고리로 엄지만 벌리기','손가락 운동 고리'])expect(parse(heading).cardId).toBe('custom');
  for(const id of ['hand-grip','finger-spread']){
    const raw=makeExercise(id).name+' 양손 3세트 5회 | 부하: 오른손 3단계 | 수행: 오른손부터';
    expect(parse(raw)).toMatchObject({cardId:id,sourceQuote:raw,sets:null,reps:null,load:'',instructions:''});
  }
  for(const type of ['gripper','fingers'] as const) for(const mode of ['together','rightFirst','leftFirst'] as const)
    expect(sideMovement(type,{mode}).issues.some(i=>i.status==='unsupported')).toBe(true);
  const date='2026-12-30';
  for(const gripGrade of ['미확인','5~30 kg','5㎏–30㎏','1단계-5단계','5 lbs - 30 lbs','5kg〜30kg','5kg부터 30kg까지','5kg에서 10kg']){
    expect(availability(stock('악력기',{gripSpan:'4 cm',gripGrade}),{date})[0].status).toBe('unknown');
  }
  expect(availability(stock('손가락 운동 고리'),{date})[0].status).toBe('unknown');
});

test('손 운동 · 좌우 중복은 구분하고 세트 상한은 합산하며 저항 변경 후 재검토한다',async()=>{
  const {assignStock}=await import('../src/studio/sessionEquipment');
  const {stock}=await import('../src/studio/inventory');
  const user=member();
  const item={...stock('손가락 운동 고리',{fingerSize:'M',fingerGrade:'약'}),count:1};
  user.inventory={weekly:[],places:[{id:'home',name:'집',items:[item],complete:true}]};
  const plan=emptyPlan(user,'2026-12-30',1);
  const s:Session={id:'1',date:plan.startDate,title:'손 운동',exercises:[]};plan.sessions=[s];
  for(const mode of ['left','right'] as const){
    const e=assignStock(user,s,makeExercise('finger-spread'));
    e.sideDose={mode,[mode]:{sets:1,reps:2,hold:0},position:'첫 표시',motion:4,rest:0,transition:10,assistance:0};
    e.intensity='노력 0~10 중 2';e.load='확인한 저항 유지';
    e.allocation!.conditions={cardId:e.cardId,checks:['yes','yes','yes']};
    s.exercises.push(e);
  }
  const repeat=()=>reviewPlan(user,plan).findings.some(i=>i.title==='세션 안 같은 운동 반복');
  expect(blockers(user,plan)).toEqual([]);expect(repeat()).toBe(false);
  const before=reviewPlan(user,plan);
  const {projectPlan}=await import('../src/studio/handoutDocument');
  const final=finalizePlan(user,plan,before,'합성 확인자');
  item.tools!.fingerGrade='중';
  const rows=projectPlan(final,null,1).plan!.sessions[0].rows;
  expect(rows.map(r=>r.hand)).toEqual(['왼손','오른손']);
  expect(rows[0].setup).toContain('저항 등급 약');
  expect(reviewIsCurrent(before,user,plan)).toBe(false);
  expect(blockers(user,plan).filter(p=>p.status==='conflict' && p.detail.includes('보유 규격'))).toHaveLength(2);
  item.tools!.fingerGrade='약';
  user.trainingProfile={maxResistanceSets:1,maxAerobicMinutes:null,familiarResistanceIds:[],aerobicCardId:null};
  expect(blockers(user,plan).some(i=>i.title.includes('세트 상한'))).toBe(true);
  s.exercises[1].sideDose=s.exercises[0].sideDose;
  expect(repeat()).toBe(true);
});

test('현장 균형 · 패드와 콘 원문의 장비·감독 조건을 임의로 부여하거나 일반 걷기로 처리하지 않는다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const {ambiguousVariant}=await import('../src/studio/sideMovement');
  const parse=(line:string)=>readPlanText(line,member(),'2026-12-30',1).plan.sessions[0].exercises[0];
  for(const [raw,target] of [
    ['밸런스 패드 양발 서기 5회; 수행: 눈을 감고 혼자 하기','pad-stand'],
    ['걷기 5분; 장비: 표시 콘 2개; 수행: 왕복','cone-walk'],['삼각콘 사이 걷기 2분','cone-walk'],
    ['걷기 2분 도구：장애물콘','cone-walk'],['걷기 2분; 방법: 콘 돌기','cone-walk'],
    ['양발 서기 3회 | 기구: 균형패드','pad-stand'],
    ['균형패드 한발 서기 10초','pad-stand'],['콘 8자 걷기 5분','cone-walk'],
    ['표시 콘 사이 왕복 걷기 10분; 수행: 무감독','cone-walk'],['걷기 5분 | 수행: 라바콘을 돌아오기','cone-walk'],
  ]){
    const exercise=parse(raw);
    expect(exercise).toMatchObject({cardId:'custom',equipment:'',minutes:null,reps:null,instructions:'',sourceQuote:raw});
    expect(ambiguousVariant(exercise.name)).toBe(target);
  }
  expect(parse('걷기 5분; 조절: 표시 콘 사용 금지').cardId).toBe('walk');
  expect(parse('걷기 5분; 수행: 표시 콘 없이 걷기').cardId).toBe('walk');
  expect(parse('걷기 5분; 수행: 고깔콘 없이 왕복').cardId).toBe('walk');
  expect(parse('걷기 5분 주의: 콘 사용 금지').cardId).toBe('walk');
  const user=member(),plan=generatePlan(user,'2026-12-30',1);
  for (const name of ['표시 콘 사이 왕복 걷기 (오전)','오후 밸런스 패드 양발 서기','표시 콘 · 동선 확인 (센터)']) {
    plan.sessions[0].exercises=[{...makeExercise('custom'),name,kind:'mobility',minutes:3,restSeconds:0}];
    expect(blockers(user,plan).some(f=>f.title==='동작 구분 필요')).toBe(true);
  }
  expect(parse('콘크리트 길 걷기 5분').cardId).toBe('walk');
});

test('현장 균형 · 회전 공간 부족과 입회 미확인을 구분하며 날짜·장소 변경 시 이전 확인을 적용하지 않는다',async()=>{
  const {stock,stockIssues,requirement}=await import('../src/studio/inventory');
  const {sideMovement}=await import('../src/studio/sideMovement');
  const dose={mode:'together' as const,position:'양끝에서 오른쪽으로 회전',motion:18,rest:20,transition:10,assistance:2,
    both:{sets:2,reps:3,hold:1},gapM:5.5,courseM:8};
  expect(sideMovement('cones',dose).seconds).toBe(146);
  for (const [value,status] of [[null,'unknown'],[0,'conflict'],[5,'conflict'],[5.5,'conflict']] as const) {
    const result=sideMovement('cones',{...dose,courseM:value});
    expect(result.seconds).toBeNull();expect(result.issues).toContainEqual(expect.objectContaining({field:'courseM',status}));
  }
  const item={...stock('표시 콘'),count:2};
  const place={id:'1',name:'실내',complete:true,items:[item]},date='2026-12-30';
  const use={primary:requirement(item,2),conditions:{site:{id:place.id,name:place.name,date},cardId:'cone-walk',checks:['yes','yes','yes','yes'] as ('yes'|'no')[]}};
  const issues=(d=date,p=place)=>stockIssues(p,{date:d},'표시 콘',use,'cone-walk');
  expect(issues()).toEqual([]);
  expect(issues('2026-12-31')[0]).toMatchObject({status:'unknown',target:'conditions'});
  expect(issues(date,{...place,name:'다른 실내'})[0]).toMatchObject({status:'unknown',target:'conditions'});
  use.conditions.checks[0]='no';item.count=1;
  expect(issues().filter(i=>i.status==='conflict')).toHaveLength(2);
});

test('투척과 착지 · 내리치기와 양발 점프만 원문 대조 후보로 두고 반동과 다른 변형은 보류한다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const {ambiguousVariant}=await import('../src/studio/sideMovement');
  const parse=(raw:string)=>readPlanText(raw,member(),'2026-12-30',1).plan.sessions[0].exercises[0];
  for(const [raw,variant] of [
    ['메디신볼 슬램 2세트 3회','floor-slam'],['맨몸 스쿼트 점프 3회','jump-stick'],
    ['메디슨볼 스쿼트 후 던지기 2세트','unsupported-impact'],
    ['메디슨볼 스쿼트 2세트 | 수행: 벽으로 던지기','unsupported-impact'],
    ['스텝업 3회; 방법: 박스 점프','unsupported-impact'],['연속 반동 점프','unsupported-impact'],
    ['한발 점프','unsupported-impact'],['Weighted squat jump','unsupported-impact'],
    ['메디슨볼 파트너 던지기','unsupported-impact'],
    ['메디슨볼 스쿼트 5회; 수행: 공을 벽에 던진다','unsupported-impact'],
    ['메디슨볼 스쿼트 5회; 수행: 파트너에게 체스트 패스','unsupported-impact'],
    ['제자리 양발 점프 2세트; 부하: 덤벨 5kg','unsupported-impact'],
  ]) {
    const e=parse(raw);
    expect(e).toMatchObject({cardId:'custom',equipment:'',sets:null,reps:null,minutes:null,instructions:'',sourceQuote:raw});
    expect(ambiguousVariant(e.name)).toBe(variant);
  }
  expect(parse('맨몸 스쿼트 2세트; 조절: 점프 금지').cardId).toBe('squat');
  expect(parse('메디슨볼 스쿼트 3회; 수행: 공을 던지지 않습니다.').cardId).toBe('ball-squat');
});

test('투척과 착지 · 일반 공 배정 차단과 맨몸 장소 재확인, 시간 합계, 규격 변경과 재활 제외',async()=>{
  const {stock}=await import('../src/studio/inventory');
  const {assignStock}=await import('../src/studio/sessionEquipment');
  const {impactCards,comparable}=await import('../src/studio/everyday');
  const user=member(),plan=emptyPlan(user,'2026-12-30',1);
  const s:Session={id:'1',title:'실내',date:plan.startDate,exercises:[]};plan.sessions.push(s);
  const ball={...stock('메디슨볼',{ballKg:2.5}),count:1};
  const slam={...stock('무반발 슬램볼'),kg:2.5,count:1};
  const place={id:'1',name:'실내',complete:true,items:[ball,slam]};
  user.inventory={weekly:[],places:[place]};
  for(const card of impactCards){
    const e=assignStock(user,s,makeExercise(card.id));
    const isJump=card.id==='jump-stick';
    expect(e.allocation?.primary?.itemId).toBe(isJump?undefined:slam.id);
    expect(comparable(card.id,'squat')).toBe(false);
    e.sideDose={mode:'together',position:'바닥 표시 안쪽',both:{sets:2,reps:3,hold:3},motion:5,rest:60,assistance:0,transition:12};
    e.load='확인한 범위 유지';e.intensity='노력 0~10 중 3';
    s.exercises=[e];
    expect(blockers(user,plan).some(i=>i.status==='unknown' && i.exerciseFields?.includes('conditions'))).toBe(true);
    e.allocation!.conditions={cardId:e.cardId,checks:card.checks.map(()=>'yes'),site:{id:'1',name:'실내',date:s.date}};
    expect(blockers(user,plan)).toEqual([]);
    expect(sessionMinutes(s)).toBe(2);
    expect(blockers({...user,rehab:rehabMember().rehab},plan).some(i=>i.status==='unsupported')).toBe(true);
    e.sideDose.rest=0;
    expect(blockers(user,plan).some(i=>i.exerciseFields?.includes('rest'))).toBe(true);
    e.sideDose.rest=60;
    e.sideDose.both!.hold=0;
    expect(blockers(user,plan).some(i=>i.exerciseFields?.includes('both'))).toBe(true);
    e.sideDose.both!.hold=3;
    if(isJump) {
      e.instructions='박스에서 한발 점프를 반복한다';e.load='덤벨 10kg';
      expect(blockers(user,plan).find(i=>i.title==='점프·투척 방식 확인')?.exerciseFields).toEqual(['instructions','load']);
      e.instructions=card.instructions;e.load='추가 중량 없이 실시';
      expect(blockers(user,plan)).toEqual([]);
      place.name='다른 장소';
      expect(blockers(user,plan).some(i=>i.exerciseFields?.includes('conditions'))).toBe(true);
      place.name='실내';
    } else {
      const before=reviewPlan(user,plan);
      slam.kg=4;
      expect(reviewIsCurrent(before,user,plan)).toBe(false);
      expect(blockers(user,plan).some(i=>i.status==='conflict' && i.detail.includes('보유 규격'))).toBe(true);
      place.items=[ball];
      expect(assignStock(user,s,makeExercise(card.id)).allocation?.primary).toBeUndefined();
      expect(blockers(user,plan).some(i=>i.status==='conflict')).toBe(true);
      place.items=[ball,slam];
    }
  }
});

test('투척과 착지 · 스쿼트 수행 설명을 연속 점프로 바꿔도 계획·상담에서 차단한다',async()=>{
  const {createVisitAction,newVisit,reviewVisit}=await import('../src/studio/visitModel');
  const user=member(), plan=emptyPlan(user,'2026-12-30',1),e=makeExercise('squat');
  e.instructions='연속 반동 점프';
  plan.sessions=[{id:'a',title:'실내',date:plan.startDate,exercises:[e]}];
  expect(blockers(user,plan).some(i=>i.title==='점프·투척 방식 확인')).toBe(true);
  const draft=newVisit('2026-12-12',{member:user});
  draft.actions=[{...createVisitAction('exercise'),status:'selected',cardId:e.cardId,title:e.name,method:e.instructions}];
  expect(reviewVisit(draft).findings.some(i=>i.blocking && i.detail.includes('점프·투척'))).toBe(true);
  draft.actions[0].method=makeExercise('squat').instructions;
  draft.actions[0].alternative='연속 반동 점프';
  expect(reviewVisit(draft).findings.some(i=>i.blocking && i.detail.includes('여건별 대안에 점프'))).toBe(true);
  draft.actions[0].alternative='점프 대신 생략';
  expect(reviewVisit(draft).findings.some(i=>i.detail.includes('여건별 대안에 점프'))).toBe(false);
  const {impactMismatch}=await import('../src/studio/impact');
  expect(impactMismatch('jump','최대한 조용히 착지하세요. 중량 추가 없이')).toBe(false);
  expect(impactMismatch('slam','벽에서 떨어진 중앙. 튀는 공 받기 금지')).toBe(false);
  for(const id of ['step-up','ball-squat']){
    plan.sessions[0].exercises=[makeExercise(id)];
    expect(blockers(user,plan).some(i=>i.title==='점프·투척 방식 확인')).toBe(false);
  }
});

for (const name of ['제자리 양발 점프 후 멈추기','서스펜션 양손 로우']) test(name+' · 같은 이름을 쓰던 수기 확정판에 새 동작의 현장 조건을 끼워 넣지 않는다',async()=>{
  const {projectPlan,projectVisit}=await import('../src/studio/handoutDocument');
  const {newVisit,createVisitAction}=await import('../src/studio/visitModel');
  const {startInventory}=await import('../src/studio/inventory');
  const user=member(),plan=generatePlan(user,'2026-12-30',1);
  const old=structuredClone(finalizePlan(user,plan,reviewPlan(user,plan),'합성 확인자'));
  old.plan.sessions[0].exercises=[{...makeExercise('custom'),name,sets:2,reps:3}];
  expect(projectPlan(old,null,1).plan!.sessions[0].rows[0]).toMatchObject({dose:'2세트 × 3회',site:undefined});
  const draft=newVisit('2026-12-12',{member:user});
  draft.member.inventory=startInventory(user);
  const action={...createVisitAction('exercise'),title:name,adjustment:'기존 조건',amount:'2세트'};
  const handout=projectVisit({draft,selected:[action],held:[],kind:'practice',body:null},1);
  expect(handout.guide!.actions[0]).toMatchObject({amount:'2세트',adjustment:'기존 조건'});
});

test('서스펜션 · 모델·고정점과 지도 조건을 대조하고 실행량과 자세를 구분한다',async()=>{
  const {trainer,anchor,mounts}=await import('../src/studio/suspension');
  const {stock,availability,requirement,stockIssues}=await import('../src/studio/inventory');
  const {assignStock}=await import('../src/studio/sessionEquipment');
  const {suspensionCards,comparable}=await import('../src/studio/everyday');
  const {projectPlan}=await import('../src/studio/handoutDocument');
  const user=member(),plan=emptyPlan(user,'2026-12-30',1);
  const s:Session={id:'1',title:'실내',date:plan.startDate,exercises:[]};plan.sessions.push(s);
  const straps={...stock(trainer,{trainerModel:'S1'}),count:1};
  const point={...stock(anchor,{anchorSite:'2번',anchorMount:mounts[0],anchorRecord:'내부 점검표'}),count:1};
  const band={...stock('밴드',{bandAnchor:'2번',bandGrade:'A'}),count:1};
  const place={id:'one',name:'센터',complete:true,items:[straps,band,point]};
  user.inventory={weekly:[],places:[place]};
  expect(availability({...point,detail:'문고정'},s).some(i=>i.status==='conflict')).toBe(true);
  expect(availability({...straps,tools:{trainerModel:'도어 앵커'}},s).length).toBeGreaterThan(0);
  expect(availability({...point,tools:{...point.tools,anchorSite:'Indoor 1'}},s)).toEqual([]);
  for(const settings of [{anchorRecord:'문고정'},{anchorSite:'문'},{anchorSite:'밴드용 고정점'},{anchorRecord:'점검 예정'},{anchorRecord:''},{anchorMount:'임시'}]){
    expect(availability({...point,tools:{...point.tools,...settings}},s).length).toBeGreaterThan(0);
  }
  for(const card of suspensionCards){
    const e=assignStock(user,s,makeExercise(card.id));
    expect(e.allocation?.primary?.itemId).toBe(straps.id);
    expect(e.allocation?.support?.itemId).toBe(point.id);
    expect(comparable(card.id,'band-row')).toBe(false);
    e.sideDose={mode:'together',both:{sets:2,reps:3,hold:1},motion:5,assistance:0,transition:24,rest:60,
      position:'A선, 어깨 너비',strapMark:'길이 3번',lean:'각도 측정',angle:22.5,reach:'확인 범위'};
    e.load='발 위치 유지';e.intensity='노력 0~10 중 2';
    s.exercises=[e];
    expect(blockers(user,plan).some(i=>i.status==='unknown' && i.exerciseFields?.includes('conditions'))).toBe(true);
    e.allocation!.conditions={cardId:e.cardId,checks:card.checks.map(()=>'yes'),site:{id:place.id,name:place.name,date:s.date}};
    expect(blockers(user,plan)).toEqual([]);
    expect(sessionMinutes(s)).toBe(2);
    const review=reviewPlan(user,plan);
    const output=projectPlan(finalizePlan(user,plan,review,'합성 확인자'),null,1);
    expect(JSON.stringify(output)).not.toContain('내부 점검표');
    expect(output.plan!.sessions[0].rows[0].site).toContain('양손으로 잡고 양발은 바닥에');
    expect(output.plan!.sessions[0].rows[0].posture).toContain('직립에서 22.5°');
    expect(output.plan!.sessions[0].rows[0].timing).toContain('총 2분');
    expect(blockers({...user,rehab:rehabMember().rehab},plan).some(i=>i.status==='unsupported')).toBe(true);
    expect(stockIssues(place,s,trainer,{...e.allocation,support:requirement(band,1)},card.id).some(i=>i.target==='support')).toBe(true);
    expect(stockIssues({...place,items:[straps,band]},s,trainer,e.allocation,card.id).some(i=>i.target==='support')).toBe(true);
    expect(stockIssues(place,{date:'2026-12-31'},trainer,e.allocation,card.id).some(i=>i.target==='conditions')).toBe(true);
    for(const angle of [null,-1,0,90,NaN]) {
      e.sideDose.angle=angle;
      expect(blockers(user,plan).some(i=>i.exerciseFields?.includes('angle'))).toBe(true);
    }
    e.sideDose.angle=22.5;
    e.instructions='한 손으로 매달리기';
    expect(blockers(user,plan).some(i=>i.title==='서스펜션 방식 확인')).toBe(true);
    e.instructions=card.instructions;
    point.tools!.anchorRecord+=' 변경';
    expect(reviewIsCurrent(review,user,plan)).toBe(false);
    expect(blockers(user,plan).some(i=>i.exerciseFields?.includes('support'))).toBe(true);
  }
});

test('서스펜션 · 원문에 있는 지지 방식과 제외 문구를 구분하고 각도·부하를 추측하지 않는다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const {ambiguousVariant}=await import('../src/studio/sideMovement');
  const parse=(raw:string)=>readPlanText(raw,member(),'2026-12-30',1).plan.sessions[0].exercises[0];
  for(const [raw,variant] of [
    ['TRX low row 2세트 3회','suspension-row'],['서스펜션 체스트 프레스','suspension-press'],
    ['TRX 한팔 로우','unsupported-suspension'],['밴드 로우; 장비: TRX','unsupported-suspension'],
    ['서스펜션 로우; 방법: 발을 걸고 당기기','unsupported-suspension'],['TRX 문 고정 양손 로우','unsupported-suspension'],
    ['TRX chest press; 부하: 중량 조끼','unsupported-suspension'],['TRX high row','unsupported-suspension'],
  ]) {
    const e=parse(raw);
    expect(e).toMatchObject({cardId:'custom',equipment:'',sets:null,reps:null,load:'',sourceQuote:raw});
    expect(ambiguousVariant(e.name),raw).toBe(variant);
  }
  expect(parse('밴드 로우; 조절: TRX 사용 금지').cardId).toBe('band-row');
});

test('서스펜션 · 직접 입력한 지지물과 상담 대안으로 전용 장비 점검을 건너뛸 수 없다',async()=>{
  const {createVisitAction,newVisit,reviewVisit}=await import('../src/studio/visitModel');
  const {stock,requirement}=await import('../src/studio/inventory');
  const user=member(), plan=emptyPlan(user,'2026-12-30',1), e=makeExercise('squat');
  const support=stock('TRX');
  user.inventory={weekly:[],places:[{id:'one',name:'센터',complete:true,items:[support]}]};
  plan.sessions=[{id:'a',title:'실내',date:plan.startDate,exercises:[e]}];
  e.allocation={support:requirement(support)};
  expect(blockers(user,plan).some(i=>i.exerciseFields?.includes('support'))).toBe(true);
  const draft=newVisit('2026-12-12',{member:user});
  draft.actions=[{...createVisitAction('exercise'),status:'selected',cardId:e.cardId,title:e.name,equipment:e.equipment,
    method:e.instructions,allocation:e.allocation,placeId:'one'}];
  expect(reviewVisit(draft).findings.some(i=>i.blocking && i.detail.includes('서스펜션 장비'))).toBe(true);
  draft.actions[0].allocation=undefined;
  draft.actions[0].alternative='TRX 로우';
  expect(reviewVisit(draft).findings.some(i=>i.blocking && i.detail.includes('서스펜션은 별도'))).toBe(true);
});

test('반구 균형 · 장비와 지지 방식 충돌 및 원문 보류를 구분한다',async()=>{
  const {stock,availability,requirement,stockIssues}=await import('../src/studio/inventory');
  const {dome,facilityChoices,facilityConflict}=await import('../src/studio/facility');
  const {readPlanText}=await import('../src/studio/importer');
  const {ambiguousVariant}=await import('../src/studio/sideMovement');
  const {everyday}=await import('../src/studio/everyday');
  const {assignStock}=await import('../src/studio/sessionEquipment');
  const user=member(),plan=emptyPlan(user,'2026-12-30',1);
  const s:Session={id:'s',title:'균형',date:plan.startDate,exercises:[]};plan.sessions=[s];
  const item={...stock(dome,{domeModel:facilityChoices.domeModel[0],surface:'돔이 위'}),count:1};
  const rail={...stock('난간'),count:1};
  const place={id:'a',name:'균형실',complete:true,items:[rail,item]};
  user.inventory={weekly:[],places:[place]};
  for(const settings of [{domeModel:'기타 모델'},{surface:'평평한 판이 위'},{surface:''}])
    expect(availability({...item,tools:{...item.tools,...settings}},s)).not.toHaveLength(0);
  const e=assignStock(user,s,makeExercise('dome-stand'));s.exercises=[e];
  e.intensity='노력 0~10 중 2';e.load='난간 유지';
  e.sideDose={mode:'together',both:{sets:1,reps:2,hold:8},motion:4,rest:0,transition:15,assistance:0,position:'골반 너비'};
  e.allocation!.conditions={site:{id:'a',name:'균형실',date:s.date},cardId:e.cardId,checks:everyday(e.cardId)!.checks.map(()=>'yes')};
  expect(blockers(user,plan)).toEqual([]);
  expect(blockers({...user,rehab:rehabMember().rehab},plan).some(i=>i.status==='unsupported')).toBe(true);
  expect(stockIssues(place,s,dome,{...e.allocation,support:undefined},e.cardId).some(i=>i.target==='support')).toBe(true);
  expect(stockIssues(place,s,'맨몸',{support:requirement(item,1)},'squat').some(i=>i.target==='support')).toBe(true);
  expect(facilityConflict('dome','확인한 발 간격 유지')).toBeUndefined();
  for(const text of ['돔이 아래로 향하도록','난간을 잡지 않고','지도자 없이 혼자','이동식 난간','BOSU Home','눈을 감고 서기','한발 서기','난간 없이','뒤집어서 서기','폼 패드 위에서 서기'])
    expect(facilityConflict('dome',text)).toBeTruthy();
  const parse=(text:string)=>readPlanText(text,user,s.date,1).plan.sessions[0].exercises[0];
  expect(ambiguousVariant(parse('BOSU 양발 서기 3회').name)).toBe('dome-stand');
  for(const text of ['보수볼 점프','BOSU Home 양발 서기','BOSU 한발 서기','BOSU 플랫폼 위 서기']) {
    const a=parse(text);expect(a.sourceQuote).toBe(text);expect(ambiguousVariant(a.name)).toMatch(/^unsupported/);
  }
  const {newVisit,createVisitAction,reviewVisit}=await import('../src/studio/visitModel');
  const draft=newVisit('2026-12-12',{member:user});
  draft.actions=[{...createVisitAction('exercise'),status:'selected',cardId:e.cardId,title:e.name,method:e.instructions}];
  for(const alternative of ['난간 없이 한발로 서기','평평한 판 위에 섭니다','폼 패드 위에서 서기','BOSU 없이 쉬세요']){
    draft.actions[0].alternative=alternative;
    expect(reviewVisit(draft).findings.some(i=>i.blocking && i.detail.includes('대안 문구'))).toBe(!alternative.startsWith('BOSU 없이'));
  }
  item.tools!.surface='평평한 판이 위';
  expect(blockers(user,plan).length).toBeGreaterThan(0);
});

test('수중 구간 · 지상 걷기와 구분하고 수심과 입퇴수의 누락을 막는다',async()=>{
  const {sideMovement,ambiguousVariant}=await import('../src/studio/sideMovement');
  const {readPlanText}=await import('../src/studio/importer');
  const {facilityAlternative,outsideDepth,facilityConflict}=await import('../src/studio/facility');
  const parse=(s:string)=>readPlanText(s,member(),'2026-12-30',1).plan.sessions[0].exercises[0];
  expect(ambiguousVariant(parse('걷기 10분; 장비: 수중 난간').name)).toBe('pool-walk');
  for(const name of ['물속에서 앞으로 걷기 10분','물 속에서 난간 잡고 걷기','풀에서 앞으로 걷기'])
    expect(ambiguousVariant(parse(name).name)).toBe('pool-walk');
  for(const name of ['수심 130cm에서 시작','난간을 놓고 걷기','난간을 잡지 말고','난간 없음','야외 수영장','실외 풀장','수심이 변하는 구간','바다']) expect(facilityConflict('water',name)).toBeTruthy();
  expect(ambiguousVariant(parse('물속에서 뒤로 걷기').name)).toMatch(/^unsupported/);
  expect(ambiguousVariant(parse('수중 뒤로 걷기').name)).toMatch(/^unsupported/);
  expect(parse('걷기 10분; 제한: 수중 활동 금지').cardId).toBe('walk');
  for(const note of ['수영장 휴무 시 생략','난간 없으면 생략','수중 운동을 건너뜁니다'])
    expect(facilityAlternative('water',note)).toBeUndefined();
  expect(facilityAlternative('water','야외 수영장 뒤로 걷기')).toBeTruthy();
  expect(facilityConflict('cones','수중 보행')).toBeTruthy();
  expect(outsideDepth('water',{minDepth:70,maxDepth:90},90)).toBeUndefined();
  expect(outsideDepth('water',{minDepth:70,maxDepth:90},69)).toBeTruthy();
  for(const field of ['minDepth','maxDepth','accessPlan','segmentM','transition'])
    expect(sideMovement('water',{transition:0}).issues.some(i=>i.field===field)).toBe(true);
  expect(sideMovement('water',{minDepth:100,maxDepth:90}).issues.some(i=>i.field==='maxDepth'&&i.status==='conflict')).toBe(true);
});

test('지팡이 동반 · 맞춤 기구가 없거나 다른 보행 방식이면 자동으로 대체하지 않는다',async()=>{
  const {sideMovement,ambiguousVariant}=await import('../src/studio/sideMovement');
  const {readPlanText}=await import('../src/studio/importer');
  const {assistanceConflict,cane,caneConflict,facilityConflict}=await import('../src/studio/facility');
  const {stock,availability}=await import('../src/studio/inventory');
  const {circuitIssues,newCircuit}=await import('../src/studio/circuit');
  const parse=(s:string)=>readPlanText(s,member(),'2026-12-30',1).plan.sessions[0].exercises[0];
  expect(ambiguousVariant(parse('걷기 10분; 장비: 지팡이').name)).toBe('cane-walk');
  for(const s of ['지팡이 왕복 걷기','네발 지팡이 보행','보행기 걷기','목발로 보행','지팡이 계단 걷기'])
    expect(ambiguousVariant(parse(s).name),s).toMatch(/^unsupported/);
  for(const name of ['워커로 걷기 5분','워커 걷기','4발 지팡이 보행']) expect(ambiguousVariant(parse(name).name)).toMatch(/^unsupported/);
  expect(ambiguousVariant(parse('보행 보조기 없이 표시 콘 사이 왕복 걷기').name)).toBe('cone-walk');
  expect(caneConflict('cane','왼손',['우측 지팡이 사용'])).toBeTruthy();
  expect(facilityConflict('cane','지팡이를 사용하지 않고 걷기')).toBeTruthy();
  expect(facilityConflict('cane','보행 기능 확인, 왼손 지지')).toBeUndefined();
  for(const companion of ['동반자 없음, 추가 보조 없음','동반자 미확인, 추가 보조 없음','부축 불가, 추가 보조 없음'])
    expect(sideMovement('cane',{companion}).issues.some(i=>i.field==='companion')).toBe(true);
  expect(assistanceConflict({gait:'왼손 지팡이, 부축 필수',companion:'곁에서 관찰만 가능'})).toBe(true);
  expect(assistanceConflict({gait:'왼손 지팡이, 부축 필요',companion:'곁에서 부축'})).toBe(false);
  expect(facilityConflict('cones','지팡이로 걷기')).toBeTruthy();
  expect(facilityConflict('cones','보행 보조기 없이 이동')).toBeUndefined();
  expect(caneConflict('cane','왼손',['오른쪽 손으로 잡기'])).toBeTruthy();
  const s={id:'s',title:'걸음',date:'2026-12-30',exercises:[makeExercise('cane-walk')]};
  const item={...stock(cane,{caneMark:'띠',handleCm:81,caneHand:'오른손'}),count:1};
  expect(availability(item,s)).toEqual([]);
  expect(availability({...item,count:2},s)).not.toHaveLength(0);
  expect(availability({...item,access:'received',start:s.date,end:s.date},s)).not.toHaveLength(0);
  for(const field of ['gait','companion','segmentM'])
    expect(sideMovement('cane',{}).issues.some(i=>i.field===field)).toBe(true);
  expect(circuitIssues(member(),{...s,circuit:newCircuit(s)}).join()).toContain('개인 맞춤 지팡이');
});

const observedOnly = (...familiarResistanceIds:string[])=>({
  familiarOnly:true, familiarResistanceIds, aerobicCardId:null, maxAerobicMinutes:6, maxResistanceSets:1,
});

test('확인 목록 · 한 동작만 확인하면 머신이 있어도 복제하거나 증량하지 않는다',()=>{
  const m:Member={...member(),daysPerWeek:1,minutes:45,goal:'strength',equipment:['덤벨','레그 프레스 머신','체스트 프레스 머신'],
    trainingProfile:observedOnly('dumbbell-hinge')};
  const plan=generatePlan(m,'2026-12-21',1);
  const s=plan.sessions[0], ex=s.exercises[1];
  expect(s.exercises.map(e=>e.cardId)).toEqual(['warm-up','dumbbell-hinge','cool-down']);
  expect(ex.sets).toBe(1);
  expect(blockers(m,plan)).toEqual([]);
  expect(proposeAlternatives(m,plan,{scope:'exercise',sessionId:s.id,exerciseId:ex.id,reason:'다른 동작',goal:'목적 유지'})).toEqual([]);
  s.exercises.push({...ex,id:'second'});
  expect(blockers(m,plan).some(f=>f.title.includes('세트 상한'))).toBe(true);
});

test('확인 목록 · 회차별 장소와 대여 기한을 반영하고 만료된 경우 날짜와 장소를 안내한다',async()=>{
  const {stock}=await import('../src/studio/inventory');
  const m=member();m.goal='fitness';m.daysPerWeek=2;
  const loan={...stock('밴드',m.tools),access:'received' as const,start:'2026-12-14',end:'2026-12-17'};
  m.inventory={weekly:['a','b'],places:[
    {id:'a',name:'집',complete:true,items:[stock('의자')]},
    {id:'b',name:'센터',complete:true,items:[loan]},
  ]};
  m.trainingProfile=observedOnly('chair-squat','band-row','wall-push');
  const plan=generatePlan(m,'2026-12-14',1);
  expect(plan.sessions.map(s=>s.exercises.filter(e=>e.kind==='resistance').map(e=>e.cardId))).toEqual([['chair-squat'],['band-row']]);
  expect(plan.sessions.every(s=>totals([s]).aerobicMinutes===6)).toBeTruthy();
  expect(blockers(m,plan)).toEqual([]);
  expect(()=>generatePlan(m,'2026-12-14',2)).toThrow(/2026-12-24.*센터.*밴드/);
  loan.end='2026-12-24';
  expect(generatePlan(m,'2026-12-14',2).sessions).toHaveLength(4);
});

test('확인 목록 · 목적 순환과 교체를 확인한 동작으로 한정하고 미확인 시 일반 구성으로 돌아가지 않는다',()=>{
  const m={...member(),trainingProfile:observedOnly('squat','chair-squat','dead-bug','bridge','wall-push','dumbbell-row')};
  const date='2026-12-21',plan=generatePlan(m,date,2);
  const used=plan.sessions.flatMap(s=>s.exercises.filter(e=>e.kind==='resistance').map(e=>e.cardId));
  expect(new Set(used)).toEqual(new Set(m.trainingProfile.familiarResistanceIds));
  for(const s of plan.sessions) expect(new Set(s.exercises.filter(e=>e.kind==='resistance').map(e=>e.purpose)).size).toBe(3);
  const s=plan.sessions[0], ex=s.exercises.find(e=>e.cardId==='squat')!;
  const request={scope:'exercise' as const,sessionId:s.id,exerciseId:ex.id,reason:'의자로 변경',goal:'하체 밀기'};
  const options=proposeAlternatives(m,plan,request);
  expect(options).toHaveLength(1);
  expect(options[0].title).toContain('의자 앉았다 일어나기');
  expect(proposeAlternatives(m,plan,{...request,targetEquipment:'덤벨'})).toEqual([]);
  const review=reviewPlan(m,plan);
  for(const patch of [{status:'unknown' as const},{confirmedAt:'2099-01-01'},{source:''},{value:'미확인'}]){
    const pending={...m,information:{...m.information,...patch}};
    expect(()=>generatePlan(pending,date,1)).toThrow('기본 정보');
    expect(proposeAlternatives(pending,plan,request)).toEqual([]);
    expect(reviewIsCurrent(review,pending,plan)).toBe(false);
    expect(()=>applyAlternative(pending,plan,options[0])).toThrow();
    expect(blockers(pending,plan).length).toBeGreaterThan(0);
  }
  expect(()=>generatePlan({...m,trainingProfile:observedOnly()},date,1)).toThrow('하나 이상');
  const rehab={...rehabMember(),goal:'strength' as const,trainingProfile:{...observedOnly('dead-bug'),maxResistanceSets:2}};
  expect(generatePlan(rehab,date,1).sessions[0].exercises[0].cardId).toBe('squat');
});

test('확인 목록 · 수기와 가져온 동작은 식별자·이름·종류·장비를 대조한다',async()=>{
  const {readPlanText}=await import('../src/studio/importer');
  const m={...member(),trainingProfile:observedOnly('squat')};
  const plan=generatePlan(m,'2026-12-14',1);
  const ex=plan.sessions[0].exercises[1];
  for(const patch of [{name:'임의 동작'},{kind:'mobility' as const,minutes:1},{equipment:'의자'},{cardId:'bridge'}]){
    const changed=editPlan(plan,d=>{d.origin='manual';Object.assign(d.sessions[0].exercises[1],patch);});
    expect(blockers(m,changed).some(f=>f.exerciseId===ex.id && f.title.includes('저항운동'))).toBeTruthy();
    expect(()=>finalizePlan(m,changed,reviewPlan(m,changed),'합성')).toThrow();
  }
  const imported=readPlanText('의자 앉았다 일어나기 1세트 8회',m,'2026-12-14',1).plan;
  expect(blockers(m,imported).some(f=>f.title==='확인한 저항운동과 불일치')).toBe(true);
});

test('확인 목록 · 수기 이름의 공백과 한글 조합이 달라도 필수 벽과 밴드 고정점을 대조한다',()=>{
  for (const id of ['wall-push','band-row']) {
    const m=member();
    m.trainingProfile=observedOnly(id);
    if (id==='wall-push') m.inventory={weekly:['home'],places:[{id:'home',name:'집',items:[],complete:true}]};
    else m.tools={bandAnchor:'없음',bandGrade:'A 약'};
    const plan=emptyPlan(m,'2026-12-14',1);
    const ex=makeExercise(id,m.tools);
    plan.sessions.push({id:'s',date:plan.startDate,title:'합성',placeId:m.inventory?'home':undefined,
      exercises:[{...ex,cardId:'custom',name:ex.name.replace(' ','  ').normalize('NFD')}]});
    expect(blockers(m,plan).some(f=>f.title==='회차 장비 확인')).toBe(true);
    expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).toThrow();
  }
});

test('확인 목록 · 대상 안의 불일치는 먼저 교체하고 대상 밖의 회차는 별도로 수정할 수 있다',()=>{
  const m={...member(),goal:'strength' as const,daysPerWeek:1,trainingProfile:{...observedOnly('chair-squat'),maxResistanceSets:2}};
  const plan=generatePlan(m,'2026-12-14',2);
  const [s,other]=plan.sessions;
  const request={sessionId:s.id,reason:'합성 여건',goal:'동작 유지'};
  const shorter={...request,scope:'session' as const,targetMinutes:7};
  const later={...request,scope:'week' as const,week:0};
  expect(proposeAlternatives(m,plan,shorter)).toHaveLength(1);
  expect(proposeAlternatives(m,plan,later)).toHaveLength(1);
  for(const ex of [makeExercise('squat'),{...makeExercise('squat'),name:'기타 동작',cardId:'custom'}]){
    s.exercises[1]=ex;
    expect(proposeAlternatives(m,plan,shorter)).toEqual([]);
    expect(proposeAlternatives(m,plan,later)).toEqual([]);
    expect(proposeAlternatives(m,plan,{...shorter,sessionId:other.id})).toHaveLength(1);
    expect(proposeAlternatives(m,plan,{...later,week:1})).toHaveLength(1);
    const [fix]=proposeAlternatives(m,plan,{...request,scope:'exercise',exerciseId:ex.id});
    expect(fix.plan.sessions[0].exercises[1].cardId).toBe('chair-squat');
  }
});

test('확인 목록 · 간편 장비 삭제와 규격 변경 뒤 기존 회차를 유지하는 대안을 보류한다',()=>{
  const m={...member(),daysPerWeek:1,goal:'strength' as const,
    trainingProfile:{...observedOnly('chair-squat','squat','step-up'),maxResistanceSets:2}};
  const plan=generatePlan(m,'2026-12-14',1);
  const s=plan.sessions[0];
  const request={sessionId:s.id,reason:'합성 일정',goal:'동작 유지'};
  const shorter={...request,scope:'session' as const,targetMinutes:7};
  const later={...request,scope:'week' as const,week:0};
  const tools={stepCm:10,stepSupport:'합성 지지대'};
  for(const ex of [makeExercise('chair-squat'),makeExercise('step-up',tools)]){
    s.exercises[1]=ex;
    const before={...m,equipment:[ex.equipment],tools};
    expect(proposeAlternatives(before,plan,shorter)).toHaveLength(1);
    expect(proposeAlternatives(before,plan,later)).toHaveLength(1);
    const after={...before,equipment:ex.cardId==='step-up'?['스텝박스']:[],tools:{...tools,stepCm:15}};
    expect(proposeAlternatives(after,plan,shorter)).toEqual([]);
    expect(proposeAlternatives(after,plan,later)).toEqual([]);
    const [fix]=proposeAlternatives(after,plan,{...request,scope:'exercise',exerciseId:ex.id});
    expect(fix.plan.sessions[0].exercises[1].cardId).toBe('squat');
  }
});
