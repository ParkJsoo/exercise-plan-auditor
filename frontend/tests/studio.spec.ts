import { suspensionDose, impactDose,coneWalk,inputMovement,confirmConditions} from './equipmentTask';
import {checkPrintSource} from './printComparison';
import { expect, test, type Page } from '@playwright/test';
import { blankMember } from '../src/studio/model';
import { readPlanText } from '../src/studio/importer';

async function fillMember(page: Page, mode: 'new' | 'import' = 'new') {
  await page.goto('/');
  await page.getByRole('button', { name: mode === 'new' ? /케이스로 계획 만들기/ : /기존 계획 검토하기/ }).click();
  await page.getByLabel('실제 나이', { exact: true }).fill('32');
  await page.getByLabel('주당 가능 횟수', { exact: true }).fill('2');
  await page.getByLabel('회당 가능 시간 (분)', { exact: true }).fill('35');
  await page.getByLabel('운동 경험·수행 가능한 동작', { exact: true }).fill('합성: 입문, 동작 직접 확인');
  await page.getByLabel('현재 활동·확인한 기능', { exact: true }).fill('합성: 주 2회 걷기');
  await page.getByRole('checkbox', { name: '의자', exact: true }).check();
  await page.getByRole('checkbox', { name: '덤벨', exact: true }).check();
  await confirmMember(page);
  await page.getByLabel('계획 시작일', { exact: true }).fill('2026-12-30');
  await page.getByLabel('계획 기간 (주)', { exact: true }).fill('2');
}
async function confirmMember(page: Page) {
  for (const name of ['기본 정보·환경', '현재 증상·건강 확인', '운동 제한']) {
    await page.getByLabel(`확인 상태 · ${name}`, { exact: true }).selectOption(name === '기본 정보·환경' ? 'confirmed' : 'not_applicable');
    await page.getByLabel(`출처 · ${name}`, { exact: true }).fill('합성 확인 기록');
    await page.getByLabel(`확인일 · ${name}`, { exact: true }).fill('2026-12-11');
  }
  await page.getByLabel('내용 · 기본 정보·환경', { exact: true }).fill('환경·경험 직접 확인');
}
async function finish(page: Page) {
  await page.getByRole('button', { name: '현재 계획 재검토', exact: true }).click();
  await page.getByLabel('계획 확인자', { exact: true }).fill('합성 검증 담당자');
  await page.getByRole('checkbox', { name: '실행량·제한·부하 결정 방법과 다음 확인 시점을 검토했습니다', exact: true }).check();
  await expect(page.getByRole('button', { name: '회원용 계획 확정', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '회원용 계획 확정', exact: true }).click();
  await expect(page.locator('.member-output')).toContainText('전문가 확정');
}

test('직접 작성한 운동의 종류를 바꾸면 기본 부하 문구만 새 종류에 맞춘다', async ({ page }) => {
  await fillMember(page);
  await page.getByRole('button', { name: '초안 구성하기', exact: true }).click();
  await page.getByLabel('추가할 운동', { exact: true }).selectOption('custom');
  const custom = page.locator('.exercise-card').last();
  await custom.locator('summary').click();
  const load = custom.getByLabel('부하 또는 현장 부하 결정 방법', { exact: true });
  const kind = custom.getByLabel('운동 종류', { exact: true });
  await expect(load).toHaveValue(/목표 반복/);
  await kind.selectOption('aerobic');
  await expect(load).toHaveValue(/대화가 가능한 노력/);
  await load.fill('현장에서 확인한 별도 안내');
  await kind.selectOption('mobility');
  await expect(load).toHaveValue('현장에서 확인한 별도 안내');
});

test('머신을 기종별로 선택해 초안을 만들고, 기존 벽 밀기를 머신 대안으로 교체한다', async ({ page }) => {
  await fillMember(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const machine = page.getByRole('checkbox', { name: '체스트 프레스 머신', exact: true });
  await machine.check();
  await button('초안 구성하기').click();
  await expect(page.locator('.exercise-card summary').filter({ hasText: '머신 체스트 프레스' })).toHaveCount(1);
  await expect(page.locator('.exercise-card summary').filter({ hasText: '벽 밀기' })).toHaveCount(0);

  await button('2 케이스·정보 확인').click();
  await machine.uncheck();
  await button('초안 구성하기').click();
  await page.getByText('회원 정보 확인·수정', { exact: true }).click();
  await machine.check();
  const wall = page.locator('.exercise-card').filter({ has: page.getByText('벽 밀기', { exact: true }) });
  await wall.locator('summary').click();
  await wall.getByRole('button', { name: '운동 대안 비교', exact: true }).click();
  await field('바꿀 장비 (선택)').selectOption('체스트 프레스 머신');
  await field('바꾸려는 이유').fill('사용할 수 있는 체스트 프레스 머신으로 교체');
  await button('대안 찾기').click();
  const option = page.locator('.alternative-card').filter({ hasText: '벽 밀기 → 머신 체스트 프레스' });
  await expect(option).toContainText('장비 맨몸 → 체스트 프레스 머신');
  await option.getByRole('button', { name: '이 대안 적용·재검토', exact: true }).click();
  await expect(page.locator('.exercise-card summary').filter({ hasText: '머신 체스트 프레스' })).toHaveCount(1);
  await expect(page.getByText('현재 버전 검토 완료', { exact: true })).toBeVisible();
});

test('회당 상한에 가까운 유산소 대안을 비교·적용·재검토하고 미확인 상태로는 확정할 수 없다', async ({ page }) => {
  await fillMember(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await field('우선 목표 / 케이스').selectOption('body_composition');
  await field('회당 가능 시간 (분)').fill('45');
  for (const name of ['현재 증상·건강 확인', '운동 제한']) await field(`확인 상태 · ${name}`).selectOption('unknown');
  await field('현재 활동·확인한 기능').fill('');
  await page.getByRole('checkbox', { name: '체스트 프레스 머신', exact: true }).check();
  await button('초안 구성하기').click();
  await button('기간').click();
  const rows = page.locator('.schedule-list li button');
  await expect(rows.nth(0)).toContainText('약 33분');
  await button('세션 대안').click();
  await field('자동 대안 기준').selectOption('extend_aerobic');
  await expect(field('대안 목표 시간 (분 이하)')).toHaveValue('45');
  await field('바꾸려는 이유').fill('회당 가능 시간 안에서 걷기 시간 비교');
  await expect(button('대안 찾기')).toBeDisabled();
  await field('최대 추가 유산소 시간 (분)').fill('12');
  await button('대안 찾기').click();
  const option = page.locator('.alternative-card');
  await expect(option).toContainText('걷기 20 → 32분');
  await expect(option).toContainText('예상 32.9 → 44.9분');
  await option.getByRole('button', { name: '이 대안 적용·재검토', exact: true }).click();
  await expect(rows.nth(0)).toContainText('약 45분');
  await expect(rows.nth(1)).toContainText('약 33분');
  await expect(page.getByText('현재 버전 검토 완료', { exact: true })).toBeVisible();
  await expect(page.getByText('운동 제한 확인 필요', { exact: true })).toBeVisible();
  await expect(page.getByText('경험·현재 활동 확인 필요', { exact: true })).toBeVisible();
  await field('계획 확인자').fill('합성 검토자');
  await page.getByRole('checkbox', { name: /실행량·제한·부하 결정 방법과 다음 확인 시점/ }).check();
  await expect(button('회원용 계획 확정')).toBeDisabled();
  await button('대안 적용 전으로 되돌리고 재검토').click();
  await expect(rows.nth(0)).toContainText('약 33분');
});

test('새 케이스: 대안 적용·되돌리기·stale 차단·월 경계·이전 확정본 보존', async ({ page }) => {
  await fillMember(page);
  await page.getByRole('button', { name: '초안 구성하기', exact: true }).click();
  await page.getByRole('button', { name: '현재 계획 재검토', exact: true }).click();
  await page.getByLabel('세션 이름', { exact: true }).fill('수정한 첫 세션');
  await expect(page.getByText('평가 갱신 필요 · 이전 결과', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '회원용 계획 확정', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '세션 대안', exact: true }).click();
  await page.getByLabel('바꾸려는 이유', { exact: true }).fill('시간 단축');
  await page.getByRole('button', { name: '대안 찾기', exact: true }).click();
  await expect(page.getByRole('region', { name: '대안 비교', exact: true })).toContainText('실제로 유지한 항목');
  await page.getByRole('button', { name: '이 대안 적용·재검토', exact: true }).click();
  await expect(page.getByText('현재 버전 검토 완료', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '대안 적용 전으로 되돌리고 재검토', exact: true }).click();
  await page.getByRole('button', { name: '기간', exact: true }).click();
  await expect(page.locator('.schedule-list li')).toHaveCount(4);
  await page.getByRole('button', { name: '월', exact: true }).click();
  await expect(page.locator('.schedule-list li')).toHaveCount(1);
  await page.getByLabel('보기 기준일', { exact: true }).fill('2027-02-01');
  await expect(page.getByRole('region', { name: '선택 세션 편집', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '기간', exact: true }).click();
  await finish(page);
  const before = await page.locator('.member-output').innerText();
  await page.getByRole('button', { name: '초안 이어서 편집', exact: true }).click();
  await page.getByLabel('세션 이름', { exact: true }).fill('확정 이후 새 초안');
  await expect(page.getByRole('button', { name: '회원용 계획 확정', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '확정본 1', exact: true }).click();
  expect(await page.locator('.member-output').innerText()).toBe(before);
  await page.getByRole('button', { name: '이 기기에 작업 저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('저장했습니다');
  await page.getByRole('button', { name: '초안 이어서 편집', exact: true }).click();
  await finish(page);
  await page.getByRole('button', { name: '저장한 작업 불러오기', exact: true }).click();
  await expect(page.getByRole('button', { name: '확정본 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '이 기기에 작업 저장', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '저장한 작업 불러오기', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('불러왔습니다');
  await expect(page.getByRole('button', { name: '회원용 계획 확정', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '확정본 2', exact: true }).click();
  await page.locator('.saved-versions button').filter({ hasText: '확정본 1 ·' }).click();
  expect(await page.locator('.member-output').innerText()).toBe(before);
});

test('기존 계획: 읽기 실패 복구와 수기 수정 후 대안·확정', async ({ page }) => {
  await fillMember(page, 'import');
  await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('원문을 입력');
  await page.getByLabel('기존 계획 원문', { exact: true }).fill('2026-12-30\n맨몸 스쿼트 2~3세트 8~12회; 휴식 60초');
  await page.getByRole('button', { name: '이 기기에 작업 저장', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '저장한 작업 불러오기', exact: true }).click();
  await expect(page.getByLabel('기존 계획 원문', { exact: true })).toHaveValue('2026-12-30\n맨몸 스쿼트 2~3세트 8~12회; 휴식 60초');
  await expect(page.getByLabel('계획 시작일', { exact: true })).toHaveValue('2026-12-30');
  await expect(page.getByLabel('계획 기간 (주)', { exact: true })).toHaveValue('2');
  await page.getByRole('button', { name: '원문 읽고 확인하기', exact: true }).click();
  await expect(page.getByLabel('세트', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('세트당 반복', { exact: true })).toHaveValue('');
  for (const [label, value] of Object.entries({ '운동 목적': '하체 밀기', '세트': '2', '세트당 반복': '8', '강도·척도': '자각적 노력 0~10 중 4; 전문가 확인', '부하 또는 현장 부하 결정 방법': '외부 부하 없이 동작 확인 후 결정', '수행 설명': '편안한 범위에서 앉았다 일어나기', '조절·중단·재확인 조건': '불편하면 중단하고 담당자 확인' })) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole('button', { name: '현재 계획 재검토', exact: true }).click();
  await expect(page.locator('.review-sidebar')).toContainText('읽힌 계획 확인 대기');
  await page.getByRole('checkbox', { name: '원문과 일정·항목·수치·단위를 대조하고 누락을 수정했습니다', exact: true }).check();
  await page.getByRole('button', { name: '운동 대안 비교', exact: true }).click();
  await page.getByLabel('바꾸려는 이유', { exact: true }).fill('의자 지지 사용');
  await page.getByRole('button', { name: '대안 찾기', exact: true }).click();
  await page.locator('.alternative-card').filter({ hasText: '의자 앉았다 일어나기' }).getByRole('button', { name: '이 대안 적용·재검토' }).click();
  await finish(page);
  await expect(page.locator('.member-output')).toContainText('의자 앉았다 일어나기');
});

test('선택 자료: 읽기 장애에서 수기 복구·확인값 변경시 평가 무효화', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'platform', { value: 'MacIntel' }); Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 }); });
  await fillMember(page);
  // Transport failure is a simulated recovery check, not an OCR-accuracy result.
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ detail: '합성 읽기 장애' }) }));
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from('synthetic test only') });
  await page.getByRole('button', { name: '결과지에서 값 읽기', exact: true }).click();
  await expect(page.getByText('합성 읽기 장애', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '결과지 제외', exact: true }).click();
  await page.getByLabel('측정일', { exact: true }).fill('2026-12-10');
  await page.getByLabel('체중 값', { exact: true }).fill('70');
  await page.getByLabel('기기 표기 (선택)', { exact: true }).fill('합성 기기');
  await page.getByLabel('측정 조건 / 다음 비교 때 확인할 점 (선택)', { exact: true }).fill('합성 운동 직후 측정 — 다음 같은 시간 비교');
  await page.getByLabel('체성분 확인자', { exact: true }).fill('합성 확인자');
  await page.getByRole('checkbox', { name: /한 측정일의 지표명/ }).check();
  await page.getByRole('button', { name: '확인값 사용 · 원본 제거', exact: true }).click();
  await page.getByRole('button', { name: '초안 구성하기', exact: true }).click();
  await finish(page);
  await expect(page.locator('.member-output')).toContainText('합성 운동 직후 측정');
  const first = await page.locator('.member-output').innerText();
  await page.getByRole('button', { name: '2 케이스·정보 확인', exact: true }).click();
  await page.getByLabel('체중 값', { exact: true }).fill('71');
  await page.getByRole('button', { name: '3 계획·대안·검토', exact: true }).click();
  await expect(page.getByText('평가 갱신 필요 · 이전 결과', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '확정본 1', exact: true }).click();
  expect(await page.locator('.member-output').innerText()).toBe(first);
});

test('R1: 필수 확인 부족 복구·허용 운동 대안·확정', async ({ page }) => {
  await fillMember(page);
  await page.getByLabel('우선 목표 / 케이스', { exact: true }).selectOption('rehab');
  await page.getByRole('button', { name: '초안 구성하기', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('프로토콜');
  await confirmMember(page);
  await page.getByRole('button', { name: '재활 허용 범위 입력', exact: true }).click();
  await page.getByLabel('프로토콜 확인 상태', { exact: true }).selectOption('confirmed');
  for (const label of ['프로토콜·수술/상태', '프로토콜 버전', '담당자 지시 출처', '확인한 현재 단계', '확인한 기능·동반 처치', '금지·허용 범위와 중단 조건', '다음 검토·진행 조건', '허용 범위 확인자']) await page.getByLabel(label, { exact: true }).fill('합성 담당자 허용표');
  await page.getByLabel('허용 범위 확인일', { exact: true }).fill('2026-12-11');
  await page.getByLabel('담당자가 허용한 주당 세션 상한', { exact: true }).fill('2');
  for (let n = 1; n <= 2; n++) {
    await page.getByRole('button', { name: '허용 운동 추가', exact: true }).click();
    await page.getByLabel(`운동 ${n}`, { exact: true }).selectOption(n === 1 ? 'squat' : 'chair-squat');
    await page.getByLabel('지시 구분 '+n,{exact:true}).selectOption('choice');
    await page.getByLabel('택일 묶음 이름 '+n,{exact:true}).fill('합성 지지 선택');
    for (const [label, value] of Object.entries({ '확인 세트': '2', '확인 반복': '8', '확인 휴식 (초)': '60', '허용 강도·척도': '담당자 확인 노력 0~10 중 3', '허용 범위·수행 지시': '확인한 범위에서만 수행', '확인 부하·결정 방법': '외부 부하 없음', '확인 조절·중단 조건': '불편하면 중단 후 담당자 확인' })) await page.getByLabel(`${label} ${n}`, { exact: true }).fill(value);
  }
  await page.getByLabel('프로토콜 확인 상태',{exact:true}).selectOption('confirmed');
  await page.getByRole('button', { name: '초안 구성하기', exact: true }).click();
  await page.getByRole('button', { name: '운동 대안 비교', exact: true }).click();
  await page.getByLabel('바꾸려는 이유', { exact: true }).fill('확인된 지지 동작으로 변경');
  await page.getByRole('button', { name: '대안 찾기', exact: true }).click();
  await page.getByRole('button', { name: '이 대안 적용·재검토', exact: true }).click();
  await finish(page);
  await expect(page.locator('.member-output')).toContainText('프로토콜 합성 담당자 허용표');
});

test('원문 표기 읽기는 범위·휴식·미지원 내용을 채워 넣지 않는다', () => {
  const read = (text: string) => readPlanText(text, blankMember(), '2026-12-30', 1).plan.sessions[0].exercises[0];
  expect(read('맨몸 스쿼트 2~3세트 8~12회').sets).toBeNull();
  expect(read('맨몸 스쿼트 2~3세트 8~12회').reps).toBeNull();
  expect(read('걷기 휴식 5분; 운동 20분').minutes).toBe(20);
  expect(read('걷기 5분 휴식; 운동 20분').minutes).toBe(20);
  expect(read('걷기 10분 또는 20분').minutes).toBeNull();
  expect(read('걷기 20분').intensity).toBe('');
  expect(read('걷기 20분').load).toBe('');
  expect(read('맨몸 스쿼트 1,5세트 10/12회; 휴식 1,5초').sets).toBeNull();
  expect(read('맨몸 스쿼트 1,5세트 10/12회; 휴식 1,5초').reps).toBeNull();
  expect(read('맨몸 스쿼트 1,5세트 10/12회; 휴식 1,5초').restSeconds).toBeNull();
  expect(read('걷기 20분30초; 휴식 0초').minutes).toBeNull();
  expect(read('걷기 20분 30초; 휴식 0초').minutes).toBeNull();
  expect(read('걷기 20분; 휴식 1분 30초').restSeconds).toBeNull();
  expect(read('맨몸 스쿼트 2세트,3세트 8회').sets).toBeNull();
});

test('주간 대안은 지정일과 이동할 날짜를 비교하고 다른 주차는 유지한다', async ({ page }) => {
  await fillMember(page);
  await page.getByRole('button', { name: '초안 구성하기', exact: true }).click();
  await page.getByRole('button', { name: '기간', exact: true }).click();
  await page.getByRole('button', { name: '주간 대안', exact: true }).click();
  await page.getByLabel('바꾸려는 이유', { exact: true }).fill('장소 일정 이틀 연기');
  await page.getByLabel('옮길 첫 운동일', { exact: true }).fill('2027-01-01');
  await page.getByRole('button', { name: '대안 찾기', exact: true }).click();
  await expect(page.locator('.alternative-card')).toHaveCount(1);
  await expect(page.locator('.alternative-card')).toContainText('2026-12-30 → 2027-01-01');
  await expect(page.locator('.alternative-card')).toContainText('2027-01-02 → 2027-01-04');
  await page.getByRole('button', { name: '이 대안 적용·재검토', exact: true }).click();
  const dates = await page.locator('.schedule-list li button > span:first-child').allTextContents();
  expect(dates).toEqual(['2027-01-01 (금)', '2027-01-04 (월)', '2027-01-06 (수)', '2027-01-09 (토)']);
});

test('확인한 동작과 활동량을 반영해 일반 초안을 만들고 저장 후 다시 확인한다', async ({ page }) => {
  await fillMember(page);
  await page.getByRole('checkbox', { name: '자전거', exact: true }).check();
  await page.getByText('확인한 동작과 시작 분량 (선택)', { exact: true }).click();
  await page.getByRole('checkbox', { name: '의자 앉았다 일어나기', exact: true }).check();
  await page.getByLabel('현재 수행을 확인한 유산소 운동 (선택)', { exact: true }).selectOption('cycle');
  await page.getByLabel('확인한 회당 유산소 시간 상한 (분, 선택)', { exact: true }).fill('6.5');
  await page.getByLabel('확인한 운동당 세트 상한 (선택)', { exact: true }).fill('1');
  await expect(page.getByLabel('확인 상태 · 기본 정보·환경', { exact: true })).toHaveValue('unknown');
  await confirmMember(page);
  await page.getByRole('button', { name: '초안 구성하기', exact: true }).click();
  await expect(page.getByRole('region', { name: '선택 세션 편집', exact: true })).toContainText('의자 앉았다 일어나기');
  const bike = page.locator('.exercise-card').filter({ hasText: '고정식 자전거' });
  await expect(bike.locator('summary')).toContainText('6.5분');
  await finish(page);
  await expect(page.locator('.member-output')).toContainText('6.5분');
  await page.getByRole('button', { name: '이 기기에 작업 저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('저장했습니다');
  await page.reload();
  await page.getByRole('button', { name: '저장한 작업 불러오기', exact: true }).click();
  await page.getByRole('button', { name: '확정본 1', exact: true }).click();
  await expect(page.locator('.member-output')).toContainText('고정식 자전거');
});

test('허용 운동 변경 취소는 원래 입력을 유지하고 확인한 변경은 처방 조건을 재사용하지 않는다', async ({ page }) => {
  await fillMember(page);
  const field = (label: string) => page.getByLabel(label, { exact: true });
  await page.getByRole('button', { name: '재활 허용 범위 입력', exact: true }).click();
  await page.getByRole('button', { name: '허용 운동 추가', exact: true }).click();
  await field('운동 1').selectOption('step-up');
  await field('허용 1 · 스텝박스 높이 (cm)').fill('10');
  await field('확인 세트 1').fill('2');
  await field('허용 범위·수행 지시 1').fill('왼발부터');
  await field('프로토콜 확인 상태').selectOption('confirmed');
  page.once('dialog', dialog => dialog.dismiss());
  await field('운동 1').selectOption('ball-squat');
  await expect(field('운동 1')).toHaveValue('step-up');
  await expect(field('확인 세트 1')).toHaveValue('2');
  page.once('dialog', dialog => dialog.accept());
  await field('운동 1').selectOption('ball-squat');
  for (const label of ['확인 세트 1', '허용 범위·수행 지시 1', '허용 1 · 메디슨볼 무게 (kg)']) await expect(field(label)).toHaveValue('');
  await expect(field('프로토콜 확인 상태')).toHaveValue('unknown');
});

test('운동명은 조절·수행 문구와 구분하고 가져온 소도구 설정을 임의로 채우지 않는다', () => {
  const m = { ...blankMember(), tools: { stepCm: 10, stepSupport: '난간' } };
  const result = readPlanText('걷기 10분; 조절: 스텝박스 스텝업 금지\n스텝박스 스텝업 1세트 6회; 수행: 메디슨볼 스쿼트 생략', m, '2026-12-14', 1);
  const [walk, step] = result.plan.sessions[0].exercises;
  expect(walk).toMatchObject({ cardId: 'walk', adjustment: '스텝박스 스텝업 금지' });
  expect(step.cardId).toBe('step-up');
  expect(step.tools).toBeUndefined();
});

test('허용표의 스텝박스 높이와 회원 환경 차이를 바로잡아 재활 계획을 확정한다', async ({ page }) => {
  await fillMember(page);
  const field = (label: string) => page.getByLabel(label, { exact: true });
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await field('스텝박스').check();
  await field('사용 가능 · 스텝박스 높이 (cm)').fill('15');
  await field('사용 가능 · 지지 방법 (없으면 무지지)').fill('오른쪽 난간');
  await click('재활 허용 범위 입력');
  for (const label of ['프로토콜·수술/상태', '프로토콜 버전', '담당자 지시 출처', '확인한 현재 단계', '확인한 기능·동반 처치', '금지·허용 범위와 중단 조건', '다음 검토·진행 조건', '허용 범위 확인자'])
    await field(label).fill('합성 허용표');
  await field('허용 범위 확인일').fill('2026-12-12');
  await field('담당자가 허용한 주당 세션 상한').fill('1');
  await click('허용 운동 추가');
  await field('운동 1').selectOption('step-up');
  await field('지시 구분 1').selectOption('required');
  await field('허용 1 · 스텝박스 높이 (cm)').fill('10');
  await field('허용 1 · 지지 방법 (없으면 무지지)').fill('오른쪽 난간');
  for (const [label, value] of Object.entries({ '확인 세트': '1', '확인 반복': '4', '확인 휴식 (초)': '0', '허용 강도·척도': '담당자 확인 노력 0~10 중 3', '허용 범위·수행 지시': '앞으로 왼발부터 총 4회', '확인 부하·결정 방법': '허용표의 체중부하만', '확인 조절·중단 조건': '불편하면 중단 후 담당자 확인' }))
    await field(label + ' 1').fill(value);
  await field('프로토콜 확인 상태').selectOption('confirmed');
  await click('초안 구성하기');
  await expect(page.getByRole('alert')).toContainText(/높이 10 cm.*높이 15 cm/);
  await field('사용 가능 · 스텝박스 높이 (cm)').fill('10');
  await confirmMember(page);
  await click('초안 구성하기');
  await finish(page);
  await expect(page.locator('.member-output')).toContainText('높이 10 cm · 지지 방법 오른쪽 난간');
  await expect(page.locator('.member-output')).not.toContainText('높이 15 cm');
  await click('초안 이어서 편집');
  await page.getByText('회원 정보 확인·수정',{exact:true}).click();
  await field('허용 1 · 스텝박스 높이 (cm)').fill('15');
  await field('프로토콜 확인 상태').selectOption('confirmed');
  await click('현재 계획 재검토');
  await expect(page.locator('.rehab-changes')).toContainText('10 → 15');
  await expect(page.locator('.exercise-card .order-difference').first()).toContainText('스텝박스 높이 (cm) 10 → 15');
  await expect(page.getByRole('button',{name:'회원용 계획 확정'})).toBeDisabled();
  await field('허용 1 · 스텝박스 높이 (cm)').fill('10');
  await field('프로토콜 확인 상태').selectOption('confirmed');
  await click('현재 계획 재검토');
  await expect(page.locator('.rehab-changes')).toHaveCount(0);
  await expect(page.locator('.exercise-card .order-difference')).toHaveCount(0);
});

test('기존 계획의 복수 덤벨 규격을 직접 골라 수량 오류 수정 후 저장·복원한다',async({page},info)=>{
  await page.setViewportSize({width:1440,height:920});
  await fillMember(page,'import');
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');
  await field('운동 장소 이름').fill('헬스장');
  await page.getByRole('button',{name:/2\. 덤벨/}).click();
  await field('개당 무게 (kg)').fill('4');await field('보유 수량 (개)').fill('2');
  await click('다른 규격 추가');
  await field('개당 무게 (kg)').fill('8');await field('보유 수량 (개)').fill('1');
  await click('입력 마침');
  await page.locator('.inventory').screenshot({path:info.outputPath('inventory.png')});
  await confirmMember(page);
  await field('기존 계획 원문').fill('2026-12-30\n덤벨 고블릿 스쿼트 2세트 6회; 휴식 60초; 부하: 개당 8 kg 하나; 강도: 합성 확인; 수행: 확인한 범위; 조절: 불편하면 중단');
  await click('원문 읽고 확인하기');
  await field('운동 목적').fill('하체 밀기');
  await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await expect(field('장소별 장비 선택')).toHaveValue('');
  await field('장소별 장비 선택').selectOption({index:2});
  await field('사용 수량 (개)').fill('2');
  await click('현재 계획 재검토');
  await page.getByRole('button',{name:/고블릿 스쿼트 사용 수량 수정/}).click();
  await expect(field('사용 수량 (개)')).toBeFocused();
  await field('사용 수량 (개)').fill('1');
  await click('작업 저장');
  await page.reload();
  await click('저장한 작업 불러오기');
  await expect(field('장소별 장비 선택').locator('option:checked')).toContainText('개당 8 kg');
  await expect(field('사용 수량 (개)')).toHaveValue('1');
  await finish(page);
  await expect(page.locator('.member-output')).toContainText('개당 8 kg · 1개');
  await expect(page.locator('.member-output')).not.toContainText('개당 4 kg');
});

test('생활 운동 · 가져온 물병 컬을 튜빙 컬로 바꾸고 수행 조건과 시간 재확인 후 복원한다',async({page},info)=>{
  await page.setViewportSize({width:1440,height:960});
  await fillMember(page,'import');
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');
  await field('운동 장소 이름').fill('집');
  await field('등록할 장비').selectOption('물병');await click('+ 장비 등록');
  await field('개당 무게 (kg)').fill('0.6');await field('보유 수량 (개)').fill('2');
  await field('등록할 장비').selectOption('튜빙 밴드');await click('+ 장비 등록');
  await field('튜빙 저항·제품 등급').fill('합성 B형 약');await field('보유 수량 (개)').fill('1');
  await confirmMember(page);
  await field('계획 기간 (주)').fill('1');
  await field('기존 계획 원문').fill('2026-12-30\n양손 물병 컬 2세트 6회; 휴식 60초; 부하: 양손 한 병씩; 강도: 노력 0~10 중 3; 수행: 두 팔을 함께 굽히기; 조절: 불편하면 중단');
  await click('원문 읽고 확인하기');
  await field('운동 목적').fill('팔꿈치 굽히기');
  await field('장소별 장비 선택').selectOption({index:1});
  await expect(field('사용 수량 (개)')).toHaveValue('2');
  await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await click('운동 대안 비교');
  await field('바꿀 장비 (선택)').selectOption('튜빙 밴드');
  await field('바꾸려는 이유').fill('실내에서 손잡이 사용');
  await click('대안 찾기');
  const option=page.locator('.alternative-card').filter({hasText:'양손 물병 컬 → 발 고정 튜빙 컬'});
  await expect(option).toContainText('발 아래 튜빙 고정');
  await option.screenshot({path:info.outputPath('comparison.png')});
  await click('이 대안 적용·재검토');
  await expect(field('세트')).toHaveValue('');
  await expect(field('강도·척도')).toHaveValue('');
  await field('선 자세에서 발 아래 튜빙 고정').selectOption('yes');
  await field('양쪽 손잡이 잡기').selectOption('yes');
  await field('세트').fill('2');await field('세트당 반복').fill('5');await field('세트 사이 휴식 (초)').fill('45');
  await field('강도·척도').fill('노력 0~10 중 3');
  await field('부하 또는 현장 부하 결정 방법').fill('확인한 손잡이 튜빙 사용');
  await field('준비·전환·휴식 포함 총시간 (분)').fill('4');
  await click('작업 저장');await page.reload();await click('저장한 작업 불러오기');
  await expect(field('양쪽 손잡이 잡기')).toHaveValue('yes');
  await finish(page);
  await expect(page.locator('.member-output')).toContainText('합성 B형 약');
  await expect(page.locator('.member-output')).not.toContainText('물병');
});

test('생활 운동 · 케틀벨을 생성한 회차에 직접 추가하면 정리 전에 열리고 수량과 수행을 따로 확인한다',async({page})=>{
  await page.setViewportSize({width:1440,height:960});
  await fillMember(page);
  const field=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');
  await field('등록할 장비').selectOption('케틀벨');await click('+ 장비 등록');
  await field('개당 무게 (kg)').fill('6');await field('보유 수량 (개)').fill('1');
  await confirmMember(page);await click('초안 구성하기');
  const cards=page.locator('.exercise-card');
  await expect(cards.filter({hasText:'케틀벨 양손 데드리프트'})).toHaveCount(0);
  await field('추가할 운동').selectOption('kb-deadlift');
  await expect(cards.last()).toContainText('정리 움직임');
  const card=cards.nth(-2);
  await expect(card.getByLabel('양손으로 손잡이 잡기')).toBeVisible();
  await expect(card.getByLabel('양손으로 손잡이 잡기')).toHaveValue('unknown');
  await expect(card.getByLabel('사용 수량 (개)',{exact:true})).toHaveValue('1');
});

test('좌우 운동 · 한 팔 로우 원문에서 서로 다른 덤벨을 배정하고 루프 옆걸음과 함께 저장·확정한다',async({page},info)=>{
  await page.setViewportSize({width:1440,height:960});await fillMember(page,'import');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');await f('운동 장소 이름').fill('센터');
  await page.getByRole('button',{name:/2\. 덤벨/}).click();
  await f('개당 무게 (kg)').fill('4');await f('보유 수량 (개)').fill('1');await click('다른 규격 추가');
  await f('개당 무게 (kg)').fill('6');await f('보유 수량 (개)').fill('1');
  for(const name of ['벤치','미니 루프']){
    await f('등록할 장비').selectOption(name);await click('+ 장비 등록');await f('보유 수량 (개)').fill('1');
  }
  await f('미니 루프 저항·제품 등급').fill('A형 약');
  await confirmMember(page);await f('계획 기간 (주)').fill('1');
  await f('기존 계획 원문').fill('2026-12-30\n1. 한 팔 덤벨 로우 왼팔 2세트 8회 오른팔 1세트 6회; 휴식 30초; 강도: 노력 0~10 중 4; 부하: 각 팔의 지정 중량; 수행: 반대 손과 무릎을 벤치에 대고 몸통을 돌리지 않고 당겼다 내립니다.; 조절: 불편하면 중단합니다.');
  await click('원문 읽고 확인하기');
  await f('세션 이름').fill('센터 근력 운동');
  await click('벤치 지지 한 팔 덤벨 로우로 확인');
  await expect(f('수행 방식')).toHaveValue('');
  await f('운동 목적').fill('상체 당기기');await f('수행 방식').selectOption('rightFirst');
  await f('왼팔 덤벨').selectOption({index:1});await f('오른팔 덤벨').selectOption({index:2});
  await f('함께 필요한 지지물 · 벤치').selectOption({index:1});
  const dose=async(index:number,steps:boolean)=>{
    const card=page.locator('.exercise-card').nth(index);
    const field=(name:string)=>card.getByLabel(name,{exact:true});
    for(const side of ['왼쪽','오른쪽']){
      const label=side+(steps?' 방향':'');
      await field(label+' 세트').fill(side==='왼쪽'?'2':'1');
      await field(label+(steps?' 세트당 걸음':' 세트당 반복')).fill(side==='왼쪽'?'8':'6');
      await field(label+' 매번 유지 (초)').fill(steps?'0':'1');
    }
    await field(steps?'1걸음 시간 (유지 제외, 초)':'1회 동작 시간 (유지 제외, 초)').fill('3');
    await field('같은 쪽 세트 사이 휴식 (초)').fill('30');
    await field('준비·이동·좌우 전환 합계 (초)').fill('20');
    await field('추가 보조 시간 합계 (초)').fill('5');
    for(const control of await card.locator('.allocation-fields select:has(option[value="yes"])').all())await control.selectOption('yes');
  };
  await dose(0,false);await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await f('추가할 운동').selectOption('loop-steps');
  await f('이동 방향과 순서').selectOption('leftFirst');await f('루프 착용 위치').selectOption('무릎 바로 위');
  await dose(1,true);
  const loop=page.locator('.exercise-card').last();
  await loop.getByLabel('강도·척도').fill('노력 0~10 중 3');
  await loop.getByLabel('부하 또는 현장 부하 결정 방법').fill('확인한 루프 사용');
  await expect(page.locator('.plan-metrics')).toContainText('4분 24초');
  await click('작업 저장');await page.reload();await click('저장한 작업 불러오기');
  await expect(f('오른팔 덤벨').locator('option:checked')).toContainText('6 kg');
  await finish(page);
  for(const s of ['왼팔 · 개당 4 kg','오른팔 · 개당 6 kg','오른쪽 방향 1세트 × 6걸음','무릎 바로 위','4분 24초'])
    await expect(page.locator('.member-output')).toContainText(s);
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('sides.pdf'));
  await checkPrintSource(page,info.outputPath('sides.pdf'));
});

test('R1 선택 지시 · 발가락 수건 모으기와 퍼티 쥐기를 직접 추가하고 확정한다',async({page},info)=>{
  await page.setViewportSize({width:1440,height:960});
  page.setDefaultTimeout(5000);
  await fillMember(page);
  const f=(label:string)=>page.getByLabel(label,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await f('계획 기간 (주)').fill('1');
  await click('장소별 장비 관리 시작');
  await f('운동 장소 이름').fill('운동실');
  await page.getByRole('button',{name:/1\. 의자/}).click();
  await f('보유 수량 (개)').fill('1');
  for(const name of ['수건','치료용 퍼티']){
    await f('등록할 장비').selectOption(name);await click('+ 장비 등록');await f('보유 수량 (개)').fill('1');
  }
  await f('치료용 퍼티 저항·제품 등급').fill('합성 A');
  await confirmMember(page);
  await click('재활 허용 범위 입력');
  for(const [label,value] of Object.entries({'프로토콜·수술/상태':'합성 손과 발 동작표','프로토콜 버전':'1','담당자 지시 출처':'합성 확인표','확인한 현재 단계':'개별 확인 구간',
    '확인한 기능·동반 처치':'현장 대조','금지·허용 범위와 중단 조건':'표시한 범위에서만 수행','다음 검토·진행 조건':'변경 전 담당자와 대조','허용 범위 확인자':'합성 담당자',
    '허용 범위 확인일':'2026-12-12','담당자가 허용한 주당 세션 상한':'1','지시한 주당 구성 횟수':'1'})) await f(label).fill(value);
  for (const [i,id] of ['r1-toes','r1-putty'].entries()){
    await click('허용 운동 추가');
    const row=page.locator('.order-fields').nth(i);
    const n=i+1;
    await f('운동 '+n).selectOption(id);await f('지시 구분 '+n).selectOption('optional');
    await row.getByLabel('수행 방식').selectOption('right');
    await row.getByLabel(i?'손과 손목 자세':'앉은 자세와 바닥의 수건 위치').fill(i?'표시한 곳에 손목 지지':'의자에 앉아 오른발 아래에 수건 놓기');
    for(const [label,value] of Object.entries({'오른쪽 세트':1,'오른쪽 세트당 반복':4,'오른쪽 매번 유지 (초)':i?2:0,
      '1회 동작 시간 (유지 제외, 초)':3,'같은 쪽 세트 사이 휴식 (초)':0,'준비·이동·좌우 전환 합계 (초)':15,'추가 보조 시간 합계 (초)':0}))
      await row.getByLabel(label,{exact:true}).fill(String(value));
    if(i)await f('허용 2 · 치료용 퍼티 저항·제품 등급').fill('합성 A');
    for(const [key,value] of Object.entries({'허용 강도·척도':'노력 0~10 중 2','허용 범위·수행 지시':i?'확인한 범위까지만 손 전체로 쥐고 폅니다.':'표시한 선까지만 수건을 모읍니다.',
      '확인 부하·결정 방법':i?'지정한 퍼티만':'수건만 사용','확인 조절·중단 조건':'불편하면 중단하고 담당자에게 확인합니다.'}))await f(key+' '+n).fill(value);
    await row.getByRole('checkbox').check();
  }
  await f('프로토콜 확인 상태').selectOption('confirmed');
  await click('초안 구성하기');await expect(page.getByRole('alert')).toContainText('선택 운동만');
  await click('직접 계획 작성');await click('+ 세션 추가');
  await f('허용 지시 추가').selectOption({index:1});await f('허용 지시 추가').selectOption({index:2});
  await expect(page.locator('.plan-metrics')).toContainText('1분 2초');
  await f('세션 이름').fill('손과 발 동작');
  await finish(page);
  for(const s of ['추가 하중 없음','퍼티 저항 합성 A'])await expect(page.locator('.member-output')).toContainText(s);
  await expect(page.locator('.member-output')).toContainText('오른쪽 1회 유지 2초');
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('selection.pdf'));
  await checkPrintSource(page,info.outputPath('selection.pdf'));
});

test('슬라이더와 커프 · 기존 무릎 펴기의 발목 중량을 원문과 대조하고 측 변경 후 다시 선택한다',async({page},info)=>{
  await page.setViewportSize({width:1440,height:940});page.setDefaultTimeout(5500);
  await fillMember(page,'import');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');
  await page.getByRole('button',{name:/1\. 의자/}).click();await f('보유 수량 (개)').fill('1');
  await f('등록할 장비').selectOption('발목 중량 커프');await click('+ 장비 등록');
  await f('이용 상태').selectOption('available');await f('개당 무게 (kg)').fill('0.5');await f('보유 수량 (개)').fill('1');
  await confirmMember(page);
  const raw='앉은 무릎 펴기 왼쪽 1세트 2회; 강도: 노력 0~10 중 3; 부하: 발목 중량 커프 0.5 kg; 수행: 의자에 앉아 왼쪽 발목에 커프를 고정하고 왼쪽 무릎을 펴서 유지했다 내립니다.; 조절: 불편하면 중단합니다.';
  await f('기존 계획 원문').fill('2026-12-30\n'+raw);await click('원문 읽고 확인하기');
  await expect(page.getByRole('button',{name:/추가 중량 없는 앉은 무릎 펴기/})).toBeVisible();
  await click('발목 중량 커프 앉은 무릎 펴기로 확인');
  await expect(page.locator('.exercise-card blockquote')).toContainText(raw);
  await expect(f('수행 설명')).toHaveValue('');await expect(f('부하 또는 현장 부하 결정 방법')).toHaveValue('');
  await f('운동 목적').fill('무릎 펴기');
  await f('수행 방식').selectOption('right');await f('장소별 장비 선택').selectOption({index:1});
  await f('함께 필요한 지지물 · 의자').selectOption({index:1});
  await f('수행 설명').fill('오른쪽 발목에 고정');await f('부하 또는 현장 부하 결정 방법').fill('오른발만 착용');
  page.once('dialog',d=>d.accept());
  const root=page.locator('.exercise-card').first();
  await inputMovement(root,'left','왼쪽 다리','커프를 착용하고 무릎을 펼 범위','직접 확인한 높이까지',3);
  await expect(f('장소별 장비 선택')).toHaveValue('');
  await expect(f('수행 설명')).toHaveValue('');await expect(f('부하 또는 현장 부하 결정 방법')).toHaveValue('');
  await f('수행 설명').fill('의자에 앉아 왼쪽 발목에 커프를 고정하고 왼쪽 무릎을 펴서 유지했다 내립니다.');
  await f('부하 또는 현장 부하 결정 방법').fill('확인한 발목 중량 한 개');
  await f('장소별 장비 선택').selectOption({index:1});await confirmConditions(root);
  await page.getByRole('checkbox',{name:/원문과 일정/}).check();await finish(page);
  await expect(page.locator('.member-output')).toContainText('왼쪽 다리 1세트 × 2회');
  await expect(page.locator('.member-output')).toContainText('개당 0.5 kg');
  const file=page.waitForEvent('download');await click('PDF 파일 받기');
  await (await file).saveAs(info.outputPath('ankle.pdf'));await checkPrintSource(page,info.outputPath('ankle.pdf'));
});

test('현장 균형 · 가져온 콘 걷기를 일반 걷기로 채우지 않고 원문과 대조한다',async({page})=>{
  await page.setViewportSize({width:1440,height:940});page.setDefaultTimeout(5500);
  await fillMember(page,'import');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');
  await f('등록할 장비').selectOption('표시 콘');await click('+ 장비 등록');
  await f('이용 상태').selectOption('available');await f('보유 수량 (개)').fill('2');await confirmMember(page);
  const raw='걷기 2회; 장비: 표시 콘 2개; 수행: 지도자와 왕복 걷기';
  await f('기존 계획 원문').fill('2026-12-30\n'+raw);await click('원문 읽고 확인하기');
  await expect(f('운동 이름')).toHaveValue('표시 콘 · 동선 확인');
  page.once('dialog',d=>d.dismiss());await click('표시 콘 사이 왕복 걷기로 확인');
  await expect(f('필요 장비')).toHaveValue('');
  page.once('dialog',d=>d.accept());await click('표시 콘 사이 왕복 걷기로 확인');
  await expect(page.locator('.exercise-card blockquote')).toContainText(raw);
  const root=page.locator('.exercise-card').first();
  await coneWalk(root);await f('장소별 장비 선택').selectOption({index:1});
  await f('강도·척도').fill('노력 0~10 중 2');await f('부하 또는 현장 부하 결정 방법').fill('확인한 보행 속도');
  await f('조절·중단·재확인 조건').fill('불편하면 멈추고 지도자에게 알리기');
  await confirmConditions(root);await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await finish(page);await expect(page.locator('.member-output')).toContainText('2왕복');
});

test('투척과 착지 · 원문 양발 점프는 스쿼트와 구분하고 장비 등록 없이 장소와 수행 조건을 확인한다',async({page})=>{
  await page.setViewportSize({width:1440,height:940});page.setDefaultTimeout(5500);
  await fillMember(page,'import');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');await confirmMember(page);
  const raw='맨몸 스쿼트 점프 2세트 3회; 수행: 제자리에서 양발로 착지 후 멈추기';
  await f('기존 계획 원문').fill('2026-12-30\n'+raw);await click('원문 읽고 확인하기');
  await expect(f('운동 이름')).toHaveValue('점프 · 양발 착지 방식 확인');
  page.once('dialog',d=>d.dismiss());await click('제자리 양발 점프 후 멈추기로 확인');
  await expect(f('필요 장비')).toHaveValue('');
  page.once('dialog',d=>d.accept());await click('제자리 양발 점프 후 멈추기로 확인');
  const root=page.locator('.exercise-card').first();
  await expect(root.locator('blockquote')).toContainText(raw);
  await impactDose(root,'jump');
  await f('강도·척도').fill('노력 0~10 중 2');await f('부하 또는 현장 부하 결정 방법').fill('맨몸');
  await f('조절·중단·재확인 조건').fill('통증 발생 시 중단');
  await confirmConditions(root);await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await finish(page);await expect(page.locator('.member-output')).toContainText('착지 후 멈춤 3초');
});

test('서스펜션 · TRX 로우 원문을 대조해 장소별 장비와 설정을 별도 확인한다',async({page})=>{
  await page.setViewportSize({width:1440,height:940});page.setDefaultTimeout(5500);
  await fillMember(page,'import');
  const f=(name:string)=>page.getByLabel(name,{exact:true});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await click('장소별 장비 관리 시작');
  for(const item of ['서스펜션 트레이너','서스펜션 전용 고정점']){
    await f('등록할 장비').selectOption(item);await click('+ 장비 등록');
    await f('이용 상태').selectOption('available');await f('보유 수량 (개)').fill('1');
    if(item==='서스펜션 트레이너') await f('서스펜션 제품 모델').fill('합성 S1');
    else{
      await f('시설 내 고정점 위치·번호').fill('4번');await f('전용 고정점 연결 방식').selectOption({index:2});
      await f('시설 점검 근거 (내부 기록)').fill('시설 기록 4');
    }
  }
  await confirmMember(page);
  const raw='TRX low row 1세트 2회; 수행: 양발 지지 후 양손으로 당기기';
  await f('기존 계획 원문').fill('2026-12-30\n'+raw);await click('원문 읽고 확인하기');
  await expect(f('운동 이름')).toHaveValue('서스펜션 로우 · 지지 방식 확인');
  page.once('dialog',d=>d.dismiss());await click('서스펜션 양손 로우로 확인');
  await expect(f('필요 장비')).toHaveValue('');
  page.once('dialog',d=>d.accept());await click('서스펜션 양손 로우로 확인');
  const root=page.locator('.exercise-card').first();
  await expect(root.locator('blockquote')).toContainText(raw);
  await suspensionDose(root);
  await f('강도·척도').fill('노력 0~10 중 2');await f('부하 또는 현장 부하 결정 방법').fill('양발 위치 유지');
  await f('장소별 장비 선택').selectOption({index:1});
  await f('함께 필요한 지지물 · 서스펜션 전용 고정점').selectOption({index:1});
  await f('조절·중단·재확인 조건').fill('통증 발생 시 중단');
  await confirmConditions(root);await page.getByRole('checkbox',{name:/원문과 일정/}).check();
  await finish(page);await expect(page.locator('.member-output')).toContainText('직립에서 18°');
});
