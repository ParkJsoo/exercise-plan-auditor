import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("fixture audit highlights the original Korean spans and exports reproducible results", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 초과" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toBeVisible();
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

  const download = page.waitForEvent("download");
  const exportButton = page.getByRole("button", { name: "결과 JSON 다운로드" });
  await exportButton.click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^audit-demo-time-cap-01-[a-f0-9]{12}\.json$/);
  await expect(exportButton).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "다운로드" })).toContainText("다운로드를 시작했습니다");
  const body = JSON.parse(await readFile(await file.path(), "utf-8"));
  expect(body.synthetic).toBe(true);
  expect(body.pipeline_status).toBe("completed");
  expect(body.extracted_snapshot.input_sha256).toBe(body.input_sha256);
  expect(body.result.findings).toHaveLength(10);
  expect(body.result.findings.find((finding: { rule_id: string }) => finding.rule_id === "TIME-02").facts)
    .toEqual({ max_session_elapsed_ms: 1200000, session_elapsed_ms: 1800000 });
});

test("distinguishes normal, missing information, rest applicability, and extraction failure", async ({ page }) => {
  await page.goto("/");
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
  await expect(page.getByRole("button", { name: "결과 JSON 다운로드" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /TIME-02/ })).toHaveCount(0);
});

test("shows the size of a filtered list and offers a direct route back to all findings", async ({ page }) => {
  await page.goto("/");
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

test("can restore an edited fixture from its failure message and run again", async ({ page }) => {
  await page.goto("/");
  await page.getByText("원문 편집", { exact: true }).click();
  const original = page.getByRole("textbox", { name: "이용 조건", exact: true });
  const originalText = await original.inputValue();
  await original.fill(`${originalText} `);
  const run = page.getByRole("button", { name: "검사 실행" });
  await run.click();
  await expect(page.getByRole("alert")).toContainText("일치하는 저장 추출 응답이 없습니다");
  await original.clear();
  await expect(run).toBeDisabled();
  await page.getByRole("button", { name: "예제 원문 복원", exact: true }).click();
  await expect(run).toBeFocused();
  await expect(original).toHaveValue(originalText);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await run.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toBeVisible();
});

test("modified original rejects a stale replay, while a structure correction preserves its origin", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 초과" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "위반 1" })).toBeVisible();
  await page.getByText("구조화 입력", { exact: true }).click();
  await page.getByText("구조화 값 수정", { exact: true }).click();
  await page.getByLabel("새 값 (JSON, 시간은 ms)").fill("2400000");
  await page.getByLabel("수정 이유").fill("가상 가용 시간을 40분으로 수정");
  await page.getByRole("button", { name: "수정 후 검사" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "규칙 판정" })).toBeFocused();
  await expect(page.getByRole("region", { name: "구조화 입력" })
    .getByText("세션 가용 시간 · 사용자 수정", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "필드" }).selectOption("plan.occurrences_per_week");
  await page.getByLabel("새 값 (JSON, 시간은 ms)").fill('"three"');
  await page.getByLabel("수정 이유").fill("주간 횟수 수정");
  await page.getByRole("button", { name: "수정 후 검사" }).click();
  await expect(page.getByRole("alert")).toContainText("수정할 값");
  await expect(page.getByRole("alert")).toBeFocused();
  await page.getByLabel("새 값 (JSON, 시간은 ms)").fill("2");
  await page.getByRole("button", { name: "수정 후 검사" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  await expect(page.getByRole("region", { name: "구조화 입력" })
    .getByText("세션 가용 시간 · 사용자 수정", { exact: true })).toBeVisible();
  await page.getByText("원문 편집", { exact: true }).click();
  const original = page.getByRole("textbox", { name: "이용 조건", exact: true });
  await original.fill(`${await original.inputValue()} `);
  await expect(page.getByText("아래는 이전 검사 결과입니다")).toBeVisible();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("alert")).toContainText("일치하는 저장 추출 응답이 없습니다");
  await expect(page.getByRole("button", { name: "결과 JSON 다운로드" })).toHaveCount(0);

  await page.getByText("JSON 직접 입력", { exact: true }).click();
  await page.getByRole("button", { name: "JSON 검사" }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "규칙 판정" })).toBeFocused();
  await expect(page.getByText("현재 결과의 출처는 직접 작성한 JSON입니다.")).toBeVisible();
  const structure = page.getByRole("textbox", { name: "구조화 JSON", exact: true });
  await structure.fill(`${await structure.inputValue()} `);
  await expect(page.getByRole("button", { name: "결과 JSON 다운로드" })).toHaveCount(0);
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
  await page.goto("/");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 초과" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await started;
  await page.getByRole("button", { name: "검사 취소", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 취소됨" })).toBeVisible();
  await expect(page.getByRole("button", { name: "결과 JSON 다운로드" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption({ label: "20분 제한 · 충족" });
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  release();
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
});

test("keeps selection, execution, and results in keyboard and mobile reading order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const example = page.getByRole("combobox", { name: "예제 선택" });
  const run = page.getByRole("button", { name: "검사 실행" });
  const results = page.getByRole("region", { name: "규칙 판정" });
  const source = page.getByRole("region", { name: "원문", exact: true });
  await expect(example).toBeEnabled();
  await expect(results).toHaveCount(0);
  await expect(page.getByRole("region", { name: "검사 요약" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "가상 사례" })).toHaveCount(0);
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
  await page.locator(".structure-disclosure > summary").focus();
  await expect(page.locator(".structure-disclosure > summary")).toHaveCSS("outline-offset", "-4px");
  for (const width of [320, 390, 889]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect((await page.getByRole("heading", { level: 1 }).boundingBox())!.y).toBeLessThan(65);
  }
});

test("recovers from a case load failure and handles an empty case list", async ({ page }) => {
  await page.route("**/api/v1/cases", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto("/");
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

test("clears a prior source jump when the replacement audit arrives", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/v1/audits/structured", async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption("demo-time-cap-01");
  await page.getByRole("button", { name: "검사 실행" }).click();
  await page.getByText("구조화 입력", { exact: true }).click();
  await page.getByText("JSON 직접 입력", { exact: true }).click();
  await page.getByRole("button", { name: "JSON 검사" }).click();
  await expect(page.getByText("아래는 이전 검사 결과입니다")).toBeVisible();
  await page.getByRole("button", { name: "계획 원문 본운동 20분", exact: true }).click();
  await expect(page.getByRole("button", { name: "판정으로 돌아가기" })).toBeVisible();
  release();
  await expect(page.getByText("현재 결과의 출처는 직접 작성한 JSON입니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "판정으로 돌아가기" })).toHaveCount(0);
  await expect(page.locator("mark")).toHaveCount(0);
});

test("keeps the original precision of a numeric violation in the UI", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "예제 선택" }).selectOption("demo-rpe-01");
  await page.getByRole("button", { name: "검사 실행" }).click();
  await page.getByText("구조화 입력", { exact: true }).click();
  await page.getByText("구조화 값 수정", { exact: true }).click();
  await page.getByRole("combobox", { name: "필드" }).selectOption("plan.session.intensity");
  await page.getByLabel("새 값 (JSON, 시간은 ms)").fill(JSON.stringify({
    kind: "rpe", value: 10.0001, unit: "rpe", scale_name: "0-10",
  }));
  await page.getByLabel("수정 이유").fill("척도 상한과 가까운 강도 값");
  await page.getByRole("button", { name: "수정 후 검사" }).click();
  await expect(page.getByRole("button", { name: /INT-02.*위반/ })).toHaveAttribute("aria-expanded", "true");
  const facts = page.locator("#finding-INT-02 .facts");
  await expect(facts).toContainText("강도 값10.0001");
  await expect(facts).toContainText("상한10");
});
