import { expect, test } from "@playwright/test";
import type { Audit, TextAuditRequest } from "../src/api";

test("fixture audit shows source evidence and retains reproducible API results", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?legacy=1");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 초과" });
  const response = page.waitForResponse((result) => result.url().endsWith("/api/v1/audits"));
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toBeVisible();
  await expect(page.getByRole("button", { name: /다운로드/ })).toHaveCount(0);
  await expect(page.getByText(/JSON|구조화 값 수정|원문 편집/)).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "검사 요약" })).toContainText("30분");
  const firstFinding = page.locator(".finding-button").first();
  await expect(firstFinding).toContainText("TIME-02");
  const facts = page.locator("#finding-TIME-02 .facts");
  await expect(facts).toContainText("세션 가용 시간20분");
  await expect(facts).toContainText("계산한 세션 시간30분");
  await expect(page.locator("mark").filter({ hasText: "20분까지" })).toBeVisible();
  const condition = page.getByRole("button", { name: "조건 원문 20분까지" });
  await condition.click();
  await expect(page.locator("mark").filter({ hasText: "20분까지" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "판정으로 돌아가기" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(condition).toBeFocused();
  const workout = page.getByRole("button", { name: "계획 원문 본운동 20분", exact: true });
  await workout.click();
  const planMark = page.locator(".source-block").nth(1).locator("mark");
  await expect(planMark).toHaveText("본운동 20분");
  await expect(planMark).toBeFocused();
  await page.getByRole("button", { name: "판정으로 돌아가기" }).click();
  await expect(workout).toBeFocused();
  await page.getByRole("button", { name: /TIME-01/ }).click();
  await page.getByRole("button", { name: "계획 원문 세션 전체 30분", exact: true }).click();
  await expect(page.locator("mark").filter({ hasText: "세션 전체 30분" })).toBeFocused();
  await expect(page.getByRole("button", { name: "위반 1" })).toBeVisible();

  const body: Audit = await (await response).json();
  expect(body.synthetic).toBe(true);
  expect(body.pipeline_status).toBe("completed");
  expect(body.extracted_snapshot?.input_sha256).toBe(body.input_sha256);
  expect(body.result?.findings).toHaveLength(10);
  expect(body.result?.findings.find((finding) => finding.rule_id === "TIME-02")?.facts)
    .toEqual({ max_session_elapsed_ms: 1200000, session_elapsed_ms: 1800000 });
});

test("distinguishes normal, missing information, rest applicability, and extraction failure", async ({ page }) => {
  await page.goto("/?legacy=1");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 충족" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "RPE 척도 미기재" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "정보 부족 3" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toContainText("위반 0건 · 정보 부족 3건");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "휴식 주 · 최소 횟수 제약" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "해당 없음 6" })).toBeVisible();
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "추출 응답 중단" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("alert")).toContainText("중간에 끝난");
  await expect(page.getByRole("status").filter({ hasText: "추출 실패" })).toContainText("판정 미실행");
  await expect(page.getByRole("button", { name: /TIME-02/ })).toHaveCount(0);
});

test("shows the size of a filtered list and offers a direct route back to all findings", async ({ page }) => {
  await page.goto("/?legacy=1");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption("demo-time-cap-01");
  await page.getByRole("button", { name: "검사 실행" }).click();
  const filters = page.getByRole("group", { name: "판정 상태 필터" });
  await expect(filters.getByRole("button", { name: "정보 부족 0" })).toBeDisabled();
  await filters.getByRole("button", { name: "위반 1" }).click();
  await expect(page.getByRole("status").filter({ hasText: "전체 10개 중 1개 표시" })).toBeVisible();
  await expect(page.locator(".finding-button")).toHaveCount(1);
  const all = filters.getByRole("button", { name: "전체 10" });
  await all.click();
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").filter({ hasText: "전체 10개 표시" })).toBeVisible();
  await expect(page.locator(".finding-button")).toHaveCount(10);
});

test("cancels an in-flight audit and a late response does not replace the new result", async ({ page }) => {
  let release!: () => void;
  let awaiting!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  const started = new Promise<void>((resolve) => { awaiting = resolve; });
  await page.route("**/api/v1/audits", async (route) => {
    if (route.request().postDataJSON().case_id !== "demo-time-cap-01") {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    awaiting();
    await delayed;
    await route.fulfill({ response }).catch(() => {});
  });
  await page.goto("/?legacy=1");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 초과" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await started;
  await page.getByRole("button", { name: "검사 취소", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 취소됨" })).toBeVisible();
  await expect(page.getByRole("region", { name: "규칙 판정" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 충족" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  release();
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
});

test("keeps selection, execution, and results in keyboard and mobile reading order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?legacy=1");
  const example = page.getByRole("combobox", { name: "예제 선택" });
  const run = page.getByRole("button", { name: "검사 실행" });
  const results = page.getByRole("region", { name: "규칙 판정" });
  const source = page.getByRole("region", { name: "원문", exact: true });
  await expect(example).toBeEnabled();
  await expect(results).toHaveCount(0);
  await expect(page.getByRole("region", { name: "검사 요약" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "가상 사례" })).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "예제로 검사" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(example).toBeFocused();
  await example.selectOption("demo-time-cap-01");
  await expect(example).toBeFocused();
  await expect(example).toHaveValue("demo-time-cap-01");
  await expect(source).toContainText("세션 전체 30분");
  await expect(results).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(run).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toContainText("위반 1건 · 정보 부족 0건");
  await expect(run).toBeFocused();

  expect(await results.evaluate((element) => Boolean(
    element.compareDocumentPosition(document.getElementById("source-heading")!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ))).toBe(true);
  expect((await results.boundingBox())!.y).toBeLessThan((await source.boundingBox())!.y);

  const finding = page.getByRole("button", { name: /TIME-02/ });
  await expect(finding).toHaveAttribute("aria-expanded", "true");
  await finding.focus();
  await page.keyboard.press("Enter");
  await expect(finding).toHaveAttribute("aria-expanded", "false");
  for (const width of [320, 390, 889]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect((await page.getByRole("heading", { level: 1 }).boundingBox())!.y).toBeLessThan(65);
  }
});

const textAudit: Audit = {
  run_id: "live-ui-test",
  case_id: "live",
  synthetic: false,
  scope: "adult_nonclinical_aerobic_v1",
  input_sha256: "test-input",
  schema_version: "1.0.0",
  parser_mode: "live",
  ruleset_version: "0.1.0",
  pipeline_status: "completed",
  plan_text: "🏃 주 3회 걷기. 본운동 20분.",
  constraint_text: "",
  result: {
    session_elapsed_ms: { status: "known", value: 1200000, calculation: "20분", field_paths: [] },
    weekly_elapsed_ms: { status: "known", value: 3600000, calculation: "20분 × 3", field_paths: [] },
    findings: [{
      rule_id: "INT-01", status: "insufficient", severity: "needs_information",
      basis: "input_contract", field_paths: [], facts: {}, message: "운동 강도가 명시되지 않았습니다.",
      evidence: [{ source_id: "plan_text", quote: "본운동 20분", start: 11, end: 18, source_sha256: "test-source" }],
    }],
  },
};

test("checks typed text, shows original evidence, and distinguishes an unavailable local parser", async ({ page }) => {
  const requests: TextAuditRequest[] = [];
  await page.route("**/api/v1/audits/text", async (route) => {
    const request: TextAuditRequest = route.request().postDataJSON();
    requests.push(request);
    const result: Audit = requests.length === 1 ? textAudit : {
      ...textAudit,
      pipeline_status: "parser_disabled",
      plan_text: request.plan_text,
      constraint_text: request.constraint_text,
      result: null,
      detail: "이 기기의 운동계획 해석 모델을 사용할 수 없습니다.",
    };
    await route.fulfill({ json: result });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?legacy=1");
  const example = page.getByRole("radio", { name: "예제로 검사" });
  const ownPlan = page.getByRole("radio", { name: "내 계획 검사" });
  const plan = page.getByRole("textbox", { name: "운동계획 (필수)" });
  const conditions = page.getByRole("textbox", { name: "이용 조건 (선택)" });
  const run = page.getByRole("button", { name: "검사 실행" });
  await expect(example).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(example).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(ownPlan).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(plan).toBeFocused();
  await expect(run).toBeDisabled();
  await plan.fill("   ");
  await expect(run).toBeDisabled();
  await plan.fill("🏃".repeat(3500));
  await expect(plan).toHaveAttribute("aria-invalid", "false");
  await expect(run).toBeEnabled();
  await plan.fill("🏃".repeat(3501));
  await expect(plan).toHaveAttribute("aria-invalid", "true");
  await expect(run).toBeDisabled();
  const originalPlan = textAudit.plan_text!;
  await plan.fill(originalPlan);
  await conditions.fill("가".repeat(1501));
  await expect(conditions).toHaveAttribute("aria-invalid", "true");
  await expect(run).toBeDisabled();
  await conditions.clear();
  await run.press("Enter");
  await expect(page.getByRole("heading", { name: "규칙 판정" })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toContainText("정보 부족 1건");
  expect(requests).toEqual([{ plan_text: originalPlan, constraint_text: "" }]);
  await expect(page.getByRole("region", { name: "구조화 입력" })).toHaveCount(0);
  await expect(page.getByText("JSON 직접 입력", { exact: true })).toHaveCount(0);

  const evidence = page.getByRole("button", { name: "계획 원문 본운동 20분" });
  await evidence.click();
  await expect(page.locator("mark").filter({ hasText: "본운동 20분" })).toBeFocused();
  await page.getByRole("button", { name: "판정으로 돌아가기" }).click();
  await expect(evidence).toBeFocused();

  const changedPlan = "주 1회 실내 자전거";
  await plan.fill(changedPlan);
  const changedConditions = " \n ";
  await conditions.fill(changedConditions);
  await expect(page.getByText("아래는 이전 검사 결과입니다")).toBeVisible();
  const source = page.getByRole("region", { name: "원문", exact: true });
  await expect(source).toContainText("본운동 20분");
  await expect(source).not.toContainText(changedPlan);
  await run.click();
  await expect(page.getByRole("alert")).toContainText("이 기기의 운동계획 해석 모델을 사용할 수 없습니다");
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "판정 미실행" })).toBeVisible();
  await expect(page.getByRole("region", { name: "규칙 판정" })).toHaveCount(0);
  expect(requests[1]).toEqual({ plan_text: changedPlan, constraint_text: changedConditions });

  await example.check();
  await expect(page.getByRole("combobox", { name: "예제 선택" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await ownPlan.check();
  await expect(plan).toHaveValue(changedPlan);
  await expect(conditions).toHaveValue(changedConditions);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("cancels a typed-plan request without applying a late result", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/v1/audits/text", async (route) => {
    await pending;
    await route.fulfill({ json: textAudit }).catch(() => {});
  });
  try {
    await page.goto("/?legacy=1");
    await page.getByRole("radio", { name: "내 계획 검사" }).check();
    const plan = page.getByRole("textbox", { name: "운동계획 (필수)" });
    await plan.fill(textAudit.plan_text!);
    const sent = page.waitForRequest((request) => request.url().endsWith("/api/v1/audits/text"));
    await page.getByRole("button", { name: "검사 실행" }).click();
    await sent;
    await page.getByRole("button", { name: "결과 기다리기 중단" }).click();
    await expect(page.getByRole("status").filter({ hasText: "결과 대기 중단됨" })).toBeVisible();
    await expect(page.getByText("로컬 모델이 처리 중이면 작업이 끝난 뒤 다시 검사할 수 있습니다.")).toBeVisible();
    await expect(page.getByRole("button", { name: "검사 실행" })).toBeFocused();
    await expect(plan).toHaveValue(textAudit.plan_text!);
  } finally {
    release();
  }
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.getByRole("region", { name: "규칙 판정" })).toHaveCount(0);
});

test("recovers from a case load failure and handles an empty case list", async ({ page }) => {
  await page.route("**/api/v1/cases", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto("/?legacy=1");
  await expect(page.getByRole("alert")).toContainText("예제를 불러오지 못했습니다");
  await expect(page.getByRole("button", { name: "검사 실행" })).toBeDisabled();
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  const example = page.getByRole("combobox", { name: "예제 선택" });
  await expect(example).toBeFocused();
  await expect(example).toHaveValue("demo-time-fit-01");

  await page.route("**/api/v1/cases", (route) => route.fulfill({ json: [] }));
  await page.reload();
  await expect(example).toContainText("사용 가능한 예제가 없습니다");
  await expect(example).toBeDisabled();
  await expect(page.getByRole("button", { name: "검사 실행" })).toBeDisabled();
});

test("moves from read-only example evidence to the text form without losing a draft", async ({ page }) => {
  await page.goto("/?legacy=1");
  const example = page.getByRole("radio", { name: "예제로 검사" });
  const ownPlan = page.getByRole("radio", { name: "내 계획 검사" });
  const run = page.getByRole("button", { name: "검사 실행" });
  const enterPlan = page.getByRole("button", { name: "내 계획 입력하기" });
  const original = page.getByRole("region", { name: "원문", exact: true });
  const plan = page.getByRole("textbox", { name: "운동계획 (필수)" });
  await expect(original).toContainText("주 3회 걷기");
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByText(/JSON|구조화 값 수정|원문 편집/)).toHaveCount(0);
  await run.click();
  await expect(page.getByRole("heading", { name: "규칙 판정" })).toBeVisible();
  await enterPlan.click();
  await expect(ownPlan).toBeChecked();
  await expect(plan).toBeFocused();
  await expect(plan).toHaveValue("");
  await expect(page.getByText(/JSON|구조화 값 수정|원문 편집/)).toHaveCount(0);
  await plan.fill("내 운동계획 입력 중");
  await example.check();
  await expect(page.getByRole("heading", { name: "규칙 판정" })).toBeVisible();
  await enterPlan.click();
  await expect(plan).toBeFocused();
  await expect(plan).toHaveValue("내 운동계획 입력 중");
});

test("keeps the original precision of a numeric violation in the UI", async ({ page }) => {
  const result = textAudit.result!;
  const audit: Audit = {
    ...textAudit,
    result: {
      ...result,
      findings: [{
        rule_id: "INT-02", status: "violation", severity: "error",
        basis: "scale_definition", field_paths: [],
        facts: { kind: "rpe", value: 10.0001, unit: "rpe", lower: 0, upper: 10 },
        message: "수치가 확인된 척도 범위를 벗어납니다.",
      }],
    },
  };
  await page.route("**/api/v1/audits/text", (route) => route.fulfill({ json: audit }));
  await page.goto("/?legacy=1");
  await page.getByRole("radio", { name: "내 계획 검사" }).check();
  await page.getByRole("textbox", { name: "운동계획 (필수)" }).fill(textAudit.plan_text!);
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: /INT-02.*위반/ })).toHaveAttribute("aria-expanded", "true");
  const facts = page.locator("#finding-INT-02 .facts");
  await expect(facts).toContainText("강도 값10.0001");
  await expect(facts).toContainText("상한10");
});
