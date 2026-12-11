import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("fixture audit highlights the original Korean spans and exports reproducible results", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "20분 제한 · 초과" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toBeVisible();
  await expect(page.getByRole("region", { name: "검사 요약" })).toContainText("30분");
  await expect(page.locator("mark").filter({ hasText: "20분까지" })).toBeVisible();
  await page.getByRole("button", { name: "조건 원문 20분까지" }).click();
  await expect(page.locator("mark").filter({ hasText: "20분까지" })).toBeFocused();
  await page.getByRole("button", { name: /TIME-01/ }).click();
  await page.getByRole("button", { name: "계획 원문 세션 전체 30분", exact: true }).click();
  await expect(page.locator("mark").filter({ hasText: "세션 전체 30분" })).toBeFocused();
  await expect(page.getByRole("button", { name: "위반 1" })).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON 내보내기" }).click();
  const file = await download;
  const body = JSON.parse(await readFile(await file.path(), "utf-8"));
  expect(body.synthetic).toBe(true);
  expect(body.pipeline_status).toBe("completed");
  expect(body.extracted_snapshot.input_sha256).toBe(body.input_sha256);
  expect(body.result.findings).toHaveLength(10);
});

test("distinguishes normal, missing information, rest applicability, and extraction failure", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "20분 제한 · 충족" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  await page.getByRole("button", { name: "RPE 척도 미기재" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "정보 부족 3" })).toBeVisible();
  await page.getByRole("button", { name: "휴식 주 · 최소 횟수 제약" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "해당 없음 6" })).toBeVisible();
  await page.getByRole("button", { name: "추출 응답 중단" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("alert")).toContainText("중간에 끝난");
  await expect(page.getByRole("button", { name: "JSON 내보내기" })).toBeDisabled();
  await expect(page.getByRole("button", { name: /TIME-02/ })).toHaveCount(0);
});

test("modified original rejects a stale replay, while a structure correction preserves its origin", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "20분 제한 · 초과" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "위반 1" })).toBeVisible();
  await page.getByText("구조화 값 수정", { exact: true }).click();
  await page.getByLabel("새 값 (JSON, 시간은 ms)").fill("2400000");
  await page.getByLabel("수정 이유").fill("가상 가용 시간을 40분으로 수정");
  await page.getByRole("button", { name: "수정 후 검사" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  await expect(page.getByRole("region", { name: "구조화 입력" })
    .getByText("세션 가용 시간 · 사용자 수정", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "필드" }).selectOption("plan.occurrences_per_week");
  await page.getByLabel("새 값 (JSON, 시간은 ms)").fill('"three"');
  await page.getByLabel("수정 이유").fill("주간 횟수 수정");
  await page.getByRole("button", { name: "수정 후 검사" }).click();
  await expect(page.getByRole("alert")).toContainText("수정할 값");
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
  await expect(page.getByRole("button", { name: "JSON 내보내기" })).toBeDisabled();

  await page.getByText("JSON 직접 입력", { exact: true }).click();
  await page.getByRole("button", { name: "JSON 검사" }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 완료" })).toBeVisible();
  await expect(page.getByText("현재 결과의 출처는 직접 작성한 JSON입니다.")).toBeVisible();
  const structure = page.getByRole("textbox", { name: "구조화 JSON", exact: true });
  await structure.fill(`${await structure.inputValue()} `);
  await expect(page.getByRole("button", { name: "JSON 내보내기" })).toBeDisabled();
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
  await page.getByRole("button", { name: "20분 제한 · 초과" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await started;
  await page.getByRole("button", { name: "검사 취소", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "검사 취소됨" })).toBeVisible();
  await expect(page.getByRole("button", { name: "JSON 내보내기" })).toBeDisabled();
  await page.getByRole("button", { name: "20분 제한 · 충족" }).click();
  await page.getByRole("button", { name: "검사 실행" }).click();
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
  release();
  await page.unrouteAll({ behavior: "wait" });
  await expect(page.getByRole("button", { name: "위반 0" })).toBeVisible();
});

test("fits a narrow viewport and keeps finding details keyboard operable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "20분 제한 · 초과" }).click();
  const check = page.getByRole("button", { name: "검사 실행" });
  await check.focus();
  await page.keyboard.press("Enter");
  const finding = page.getByRole("button", { name: /TIME-02/ });
  await expect(finding).toHaveAttribute("aria-expanded", "true");
  await finding.focus();
  await page.keyboard.press("Enter");
  await expect(finding).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
