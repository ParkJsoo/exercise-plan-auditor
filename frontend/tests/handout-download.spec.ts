import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const samples = new URL('../../.local/samples/', import.meta.url);
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const privateNote = '내부 상담 기록용 표식 솔방울';

test.use({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.printCalls = '0'; });
    document.addEventListener('load', event => {
      const frame = event.target;
      if (frame instanceof HTMLIFrameElement && frame.title === '확정본 PDF 인쇄' && frame.contentWindow) {
        frame.contentWindow.print = () => {
          document.documentElement.dataset.printSource = frame.src;
        };
      }
    },true);
    window.print = () => { document.documentElement.dataset.printCalls = String(Number(document.documentElement.dataset.printCalls) + 1); };
  });
  await page.goto('/');
});

async function confirmFact(page: Page, label: string, value?: string) {
  await field(page, `확인 상태 · ${label}`).selectOption(value ? 'confirmed' : 'not_applicable');
  if (value) await field(page, `내용 · ${label}`).fill(value);
  await field(page, `출처 · ${label}`).fill('교육용 합성 사례 · 대화와 현장 확인');
  await field(page, `확인일 · ${label}`).fill('2026-12-12');
}

async function downloadSample(page: Page, fileName: string, expectedPages: number) {
  const ready = page.waitForEvent('download');
  await button(page, 'PDF 파일 받기').click();
  const download = await ready;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
  await mkdir(samples, { recursive: true });
  const path = fileURLToPath(new URL(fileName, samples));
  await download.saveAs(path);
  expect(await download.failure()).toBeNull();
  const pdf = await PDFDocument.load(await readFile(path));
  await expect(page.locator('html')).toHaveAttribute('data-print-calls', '0');
  expect(pdf.getPageCount()).toBe(expectedPages);
  const extraDownloads:string[] = [];
  page.on('download',d=>extraDownloads.push(d.suggestedFilename()));
  await button(page,'인쇄').click();
  await expect(page.locator('html')).toHaveAttribute('data-print-source', /^blob:/);
  await expect(page.locator('html')).toHaveAttribute('data-print-calls', '0');
  const bytes = await page.evaluate(async () => {
    const response = await fetch(document.documentElement.dataset.printSource!);
    return new Promise<string>((resolve,reject)=>{
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      response.blob().then(blob=>reader.readAsDataURL(blob),reject);
    });
  });
  expect(bytes.startsWith('data:application/pdf;base64,')).toBe(true);
  const printed = Buffer.from(bytes.split(',')[1],'base64');
  expect(printed.equals(await readFile(path))).toBe(true);
  await mkdir(new URL('../../.cache/',import.meta.url),{recursive:true});
  await writeFile(new URL('../../.cache/print-'+expectedPages+'.pdf',import.meta.url),printed);
  expect(extraDownloads).toEqual([]);
}

async function finalizeVisit(page: Page) {
  await button(page, '현재 상담 내용 검토').click();
  await page.getByRole('checkbox', { name: /상담자로서 요점/ }).check();
  await button(page, '방문자 안내문 확정').click();
  await expect(page.getByLabel('방문자용 확정 안내문', { exact: true })).toBeVisible();
}

test('1회 상담의 시간 대안을 확정하고 이전 실천 안내문을 미전달 상태로 다운로드한다', async ({ page }) => {
  await page.getByRole('button', { name: /1회 상담·실천 안내/ }).click();
  await field(page, '방문 이유').fill('점심시간에 할 수 있는 활동 찾기');
  await field(page, '오늘 해결할 질문').fill('점심 뒤 짧은 시간에 어떻게 걷기를 시작할까요?');
  await field(page, '상담일').fill('2026-12-12');
  await field(page, '기관 이름 (선택)').fill('교육용 합성 사례');
  await page.getByText('활동·경험·실천 여건', { exact: true }).click();
  await field(page, '나이 (선택)').fill('38');
  await field(page, '가능 시간 (분)').fill('12');
  await field(page, '현재 활동').fill('출근길에 평지를 걸음');
  await field(page, '운동 경험·확인한 기능').fill('평지 왕복 걷기와 방향 전환을 함께 확인');
  await field(page, '가능한 장소').fill('사무실 실내 복도');
  await confirmFact(page, '활동·실천 여건', '점심 뒤 실내 복도에서 최대 12분 가능');
  await page.getByText('불편·건강 상태와 운동 제한', { exact: true }).click();
  await confirmFact(page, '불편·건강 상태');
  await confirmFact(page, '담당자 운동 제한');

  await button(page, '운동 행동 직접 추가').click();
  const action = page.getByRole('article', { name: '행동 1 편집' });
  const edit = (name: string) => action.getByLabel(name, { exact: true });
  await edit('비교할 운동 카드').selectOption('walk');
  await edit('행동에 드는 시간 (분)').fill('12');
  await edit('실행 방식').selectOption('repeat');
  await edit('언제 시작할지').fill('월요일과 목요일 점심 뒤');
  await edit('어디서 할지').fill('사무실 실내 복도');
  await action.getByText('여건을 바꿔 대안 비교', { exact: true }).click();
  await edit('목표 시간 (분)').fill('8');
  await button(page, '조건에 맞는 대안 찾기').click();
  await expect(action.locator('.visit-alternative')).toContainText('12분 → 8분');
  await button(page, '이 대안 적용').click();
  await expect(edit('행동에 드는 시간 (분)')).toHaveValue('8');
  await edit('구체적인 시작 방법').fill('복도 입구에서 천천히 출발해 끝에서 돌아오세요. 타이머가 울릴 때까지 편한 속도로 왕복하세요.');
  await edit('강도와 척도').fill('대화를 편하게 이어갈 수 있는 속도');
  await edit('휴식 방법').fill('쉬고 싶을 때 복도 의자에 앉으세요. 쉬는 시간도 8분에 포함합니다.');
  await edit('여건이 어려울 때의 대안').fill('회의로 점심시간이 짧아지면 그날 퇴근 직전 같은 복도를 이용하세요.');
  await edit('조절·중단·재확인 조건').fill('새로운 불편이 생기면 걸음을 멈추고 다음 실천 전에 상담자와 상의하세요.');
  await edit('현장 수행 확인').fill('함께 복도를 왕복하며 편하게 대화하고 쉬는 방법을 확인했습니다.');
  await edit('선택 상태').selectOption('selected');
  await field(page, '오늘 상담의 요점').fill('점심 뒤 복도에서 휴식 포함 8분 걷기를 해 보기로 했습니다.');
  await field(page, '안내문에 담을 확인 사실·출처 (선택)').fill('오늘 대화에서 점심 뒤 실내 복도를 이용할 수 있다고 확인했습니다.');
  await field(page, '먼저 확인하거나 다시 상담할 내용').fill('두 번 실천한 뒤 편했던 속도와 쉬어 간 횟수를 다음 상담에서 알려주세요.');
  await field(page, '방문자가 말한 내용·질문 기회 기록').fill(privateNote);
  await field(page, '확인 상담자').fill('교육용 상담자');
  await finalizeVisit(page);
  const guide = page.getByLabel('방문자용 확정 안내문', { exact: true });
  await expect(guide).toContainText('8분');
  await expect(guide).not.toContainText(privateNote);
  const first = await guide.innerText();
  await button(page, '현재 상담 초안 수정').click();
  await field(page, '오늘 상담의 요점').fill('둘째 판에서는 다음 방문의 질문을 추가했습니다.');
  await finalizeVisit(page);
  await button(page, '안내문 1판 · 미전달').click();
  expect(await guide.innerText()).toBe(first);
  await downloadSample(page, '합성_1회상담_점심시간_걷기_실천안내.pdf', 1);
  await expect(button(page, '안내문 1판 · 미전달')).toBeVisible();
  await expect(button(page, '안내문 2판 · 미전달')).toBeVisible();
});

async function finalizePlan(page: Page) {
  await button(page, '현재 계획 재검토').click();
  await field(page, '계획 확인자').fill('교육용 운동전문가');
  await page.getByRole('checkbox', { name: /실행량·제한·부하 결정 방법과 다음 확인 시점/ }).check();
  await button(page, '회원용 계획 확정').click();
  await expect(page.locator('.member-output')).toBeVisible();
}

test('2주 근력 계획을 수정·확정하고 첫 판의 다회차 실행계획을 다운로드한다', async ({ page }) => {
  await page.getByRole('button', { name: /케이스로 계획 만들기/ }).click();
  await field(page, '우선 목표 / 케이스').selectOption('strength');
  await field(page, '실제 나이').fill('42');
  await field(page, '주당 가능 횟수').fill('2');
  await field(page, '회당 가능 시간 (분)').fill('40');
  await field(page, '운동 경험·수행 가능한 동작').fill('덤벨과 의자로 앉았다 일어서기를 현장에서 확인');
  await field(page, '현재 활동·확인한 기능').fill('주 2회 걷기와 가벼운 근력운동을 실천');
  await page.getByRole('checkbox', { name: '의자', exact: true }).check();
  await page.getByRole('checkbox', { name: '덤벨', exact: true }).check();
  await confirmFact(page, '기본 정보·환경', '의자와 덤벨을 쓸 수 있는 환경과 동작을 현장에서 확인');
  await confirmFact(page, '현재 증상·건강 확인');
  await confirmFact(page, '운동 제한');
  await field(page, '계획 시작일').fill('2026-12-30');
  await field(page, '계획 기간 (주)').fill('2');
  await button(page, '초안 구성하기').click();
  await field(page, '세션 이름').fill('첫 수업 · 기초 근력과 동작 익히기');
  await button(page, '기간').click();
  await expect(page.locator('.schedule-list li')).toHaveCount(4);
  await finalizePlan(page);
  const output = page.locator('.member-output');
  await expect(output).toContainText('첫 수업 · 기초 근력과 동작 익히기');
  const first = await output.innerText();
  await button(page, '초안 이어서 편집').click();
  await field(page, '세션 이름').fill('둘째 판에서 고친 회차 이름');
  await finalizePlan(page);
  await page.locator('.saved-versions button').filter({ hasText: '확정본 1 ·' }).click();
  expect(await output.innerText()).toBe(first);
  await downloadSample(page, '합성_기간계획_2주_기초근력_운동계획.pdf', 5);
});
