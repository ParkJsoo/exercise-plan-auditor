import { expect, test, type Page } from '@playwright/test';

const phoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

async function openBodyInput(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /케이스로 계획 만들기/ }).click();
  const selection = page.getByRole('button', { name: '선택 자료', exact: true });
  if (await selection.isVisible()) await selection.click();
  await expect(page.locator('.body-input')).toBeVisible();
}
async function syntheticImage(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 650;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'white'; context.fillRect(0, 0, 900, 650); context.fillStyle = 'black'; context.font = '36px sans-serif';
    ['SYNTHETIC RESULT', 'Date 2026-12-11', 'Weight 72.3 kg', 'Body Fat 23.8 %'].forEach((line, i) => context.fillText(line, 40, 90 + i * 110));
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name: 'synthetic-mobile.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

function syntheticPdf(): Buffer {
  const content = 'BT /F1 20 Tf 40 160 Td (SYNTHETIC RESULT) Tj 0 -40 Td (Weight 72.3 kg) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 240] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  for (let index = 0; index < objects.length; index++) { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`; }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

for (const width of [360, 390]) {
  test(`체성분 ${width}px: 원본 확대·왕복·회전·수기 확인, 자동 전송 없음`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, userAgent: phoneUA, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const readings: string[] = [];
    page.on('request', request => { if (request.url().includes('/api/v1/body-input/read')) readings.push(request.url()); });
    await openBodyInput(page);
    await expect(page.getByText('이 브라우저에서는 원본 대조·수기 입력을 사용합니다. 모바일 자동 읽기는 제공하지 않습니다.', { exact: true })).toBeVisible();
    await page.getByLabel('결과지 선택', { exact: true }).setInputFiles(await syntheticImage(page));
    await expect(page.getByRole('region', { name: '결과지 원본 대조', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: '체성분 확인값 입력', exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: '결과지에서 값 읽기', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '원본 확대', exact: true }).click();
    await page.getByRole('button', { name: '원본 확대', exact: true }).click();
    await expect(page.locator('.body-zoom-controls output')).toHaveText('200%');
    const dimensions = await page.locator('.body-image-viewport').evaluate(element => ({ scroll: element.scrollWidth, client: element.clientWidth }));
    expect(dimensions.scroll).toBeGreaterThan(dimensions.client * 1.9);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    if (width === 390) await page.locator('.body-input').screenshot({ path: '../.cache/body-mobile-source.png' });
    await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
    await page.getByLabel('측정일', { exact: true }).fill('2026-12-11');
    await page.getByLabel('체중 값', { exact: true }).fill('72.3');
    await page.getByLabel('체중 원본 위치', { exact: true }).fill('1페이지 Weight 행');
    await page.getByRole('button', { name: '체중 원본 대조', exact: true }).click();
    await expect(page.locator('.body-zoom-controls output')).toHaveText('200%');
    await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
    await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
    await expect(page.locator('.body-values-pane fieldset').filter({ has: page.getByLabel('체중 값', { exact: true }) })).toBeFocused();
    const memberPanel = page.getByRole('button', { name: '회원 정보', exact: true });
    if (await memberPanel.isVisible()) {
      await memberPanel.click();
      await expect(page.locator('.body-input')).toBeHidden();
      await page.getByRole('button', { name: '선택 자료', exact: true }).click();
      await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
      await expect(page.locator('.body-zoom-controls output')).toHaveText('200%');
    }
    await page.setViewportSize({ width: 844, height: width });
    await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
    await expect(page.getByRole('region', { name: '결과지 원본 대조', exact: true })).toBeVisible();
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
    await page.getByLabel('체성분 확인자', { exact: true }).fill('합성 대조 담당자');
    await page.getByRole('checkbox', { name: /한 측정일의 지표명/ }).check();
    await page.getByRole('button', { name: '확인값 사용 · 원본 제거', exact: true }).click();
    await expect(page.getByRole('region', { name: '결과지 원본 대조', exact: true })).toHaveCount(0);
    await expect(page.getByText(/확인값 사용 중 · 2026-12-11 · 1개 지표/)).toBeVisible();
    expect(readings).toHaveLength(0);
    await context.close();
  });
}

test('미지원 HEIC는 기존 확인 입력과 원본을 보존하고 변환 안내를 표시한다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: phoneUA, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await openBodyInput(page);
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles(await syntheticImage(page));
  const original = await page.locator('.body-image-viewport img').getAttribute('src');
  await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
  await page.getByLabel('체중 값', { exact: true }).fill('72.3');
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles({ name: 'synthetic.heic', mimeType: 'image/heic', buffer: Buffer.from('unsupported synthetic format') });
  await expect(page.getByText(/HEIC·HEIF 사진은 현재 지원하지 않습니다/)).toBeVisible();
  await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
  expect(await page.locator('.body-image-viewport img').getAttribute('src')).toBe(original);
  await context.close();
});

test('모바일 PDF는 로컬 원본 별도 뷰어 경로와 수기 입력 왕복을 제공한다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: phoneUA, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await openBodyInput(page);
  // UI contract only: actual iOS/Android PDF rendering is not validated by a Chromium viewport.
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: syntheticPdf() });
  await expect(page.getByRole('link', { name: '원본 PDF 크게 보기 (새 탭)', exact: true })).toHaveAttribute('href', /^blob:/);
  await expect(page.getByRole('link', { name: '원본 PDF 크게 보기 (새 탭)', exact: true })).toHaveAttribute('target', '_blank');
  await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
  await page.getByLabel('체중 값', { exact: true }).fill('72.3');
  await page.getByRole('button', { name: '체중 원본 대조', exact: true }).click();
  await expect(page.getByRole('link', { name: '원본 PDF 크게 보기 (새 탭)', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '확인값으로 돌아가기', exact: true }).click();
  await expect(page.getByLabel('체중 값', { exact: true })).toHaveValue('72.3');
  await context.close();
});

async function localReaderInput(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 });
  });
  await openBodyInput(page);
  await page.getByLabel('결과지 선택', { exact: true }).setInputFiles(await syntheticImage(page));
}

function readingCandidate(metric: string, value: number, unit: string) {
  return { metric, label: metric, value, unit, page: 1, region: [.1,.2,.3,.025], reading: `${metric} ${value} ${unit}` };
}

test('여러 측정일에서는 읽은 후보로 서로 다른 날짜의 입력을 자동으로 섞지 않는다', async ({ page }) => {
  const weight = readingCandidate('weight', 72.3, 'kg');
  const fatPercent = readingCandidate('fatPercent', 23.8, '%');
  let mixed = false;
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    candidates: mixed ? [weight, fatPercent, readingCandidate('weight', 158.1, 'lb')] : [weight],
    dates: mixed ? ['2026-12-09','2026-12-11'] : ['2026-12-11'],
    confirmed: false,
  } }));
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기', exact: true });
  const weightInput = page.getByLabel('체중 값', { exact: true });
  const fatInput = page.getByLabel('체지방률 값', { exact: true });
  const date = page.getByLabel('측정일', { exact: true });
  await read.click();
  await expect(weightInput).toHaveValue('72.3');
  await expect(date).toHaveValue('2026-12-11');
  mixed = true;
  await read.click();
  await expect(page.getByRole('alert')).toContainText('하루치 자료를 다시 첨부하거나');
  await expect(date).toHaveValue('');
  await expect(weightInput).toHaveValue('');
  await expect(fatInput).toHaveValue('');
  await expect(page.getByText('읽힌 후보:', { exact: false })).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^이 후보 선택/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '확인값 사용 · 원본 제거', exact: true })).toBeDisabled();
});

test('재읽기 결과가 바뀌거나 없을 때 수기 수정·선택·제외한 지표는 유지한다', async ({ page }) => {
  let attempt = 0;
  await page.route('**/api/v1/body-input/read', route => {
    attempt++;
    return route.fulfill({ json: {
      dates: attempt === 1 ? [] : ['2026-12-13'],
      confirmed: false,
      candidates: attempt === 3 ? [] : [
        readingCandidate('weight', attempt === 1 ? 72.3 : 73.9, 'kg'),
        readingCandidate('height', 172, 'cm'),
        readingCandidate('fatMass', attempt === 1 ? 17.2 : 17.8, 'kg'),
        ...[23.8, 24.1].map(value => readingCandidate('fatPercent', value, '%')),
      ],
    } });
  });
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기', exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await read.click();
  await expect(field('체중 값')).toHaveValue('72.3');
  await expect(field('키 값')).toHaveValue('172');
  await field('체중 값').fill('72.8');
  await field('체중 원본 위치').fill('직접 대조한 1쪽 체중 행');
  await field('측정일').fill('2026-12-13');
  await field('키 값').fill('');
  await page.getByRole('button', { name: '이 후보 선택 (24.1 %)', exact: true }).click();
  await read.click();
  await expect(field('체지방량 값')).toHaveValue('17.8');
  await read.click();
  await expect(page.getByText(/지표·값·단위를 읽지 못했습니다/)).toBeVisible();
  await expect(field('체중 값')).toHaveValue('72.8');
  await expect(field('체중 원본 위치')).toHaveValue('직접 대조한 1쪽 체중 행');
  await expect(field('측정일')).toHaveValue('2026-12-13');
  await expect(field('체지방률 값')).toHaveValue('24.1');
  await expect(field('키 값')).toHaveValue('');
  await expect(field('체지방량 값')).toHaveValue('');
  await expect(page.getByText(/확인값 사용 중/)).toHaveCount(0);
});

test('원본 수정으로 날짜나 단위가 바뀌면 수기 수치와 OCR 후보의 출처를 구분한다', async ({ page }) => {
  await page.route('**/api/v1/body-input/read', route => route.fulfill({ json: {
    dates: ['2026-12-11'], confirmed: false, candidates: [
      readingCandidate('weight', 72.3, 'kg'),
      readingCandidate('height', 172, 'cm'),
      readingCandidate('fatMass', 16.2, 'kg'),
      ...[23.8, 24.1].map(value => readingCandidate('fatPercent', value, '%')),
    ],
  } }));
  await localReaderInput(page);
  const read = page.getByRole('button', { name: '결과지에서 값 읽기', exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await read.click();
  await expect(field('체중 값')).toHaveValue('72.3');
  await field('체중 단위').selectOption('lb');
  await expect(field('체중 값')).toHaveValue('');
  await expect(page.getByText(/수치를 다시 입력하세요/)).toBeVisible();
  await field('키 원본 위치').fill('직접 대조한 키 위치');
  await field('체지방량 값').fill('16.9');
  await page.getByRole('button', { name: '이 후보 선택 (24.1 %)', exact: true }).click();
  await field('측정일').fill('2026-12-12');
  await expect(page.getByRole('alert')).toContainText('직접 입력한 측정일과 읽은 날짜');
  await expect(page.getByRole('button', { name: /^이 후보 선택/ })).toHaveCount(0);
  await expect(field('키 값')).toHaveValue('');
  await expect(field('키 원본 위치')).toHaveValue('직접 대조한 키 위치');
  await expect(field('체지방률 값')).toHaveValue('');
  await expect(field('체지방량 값')).toHaveValue('16.9');
  await expect(field('체지방량 원본 위치')).toHaveValue('');
  await read.click();
  await expect(page.getByText(/읽은 값은 아직 미확인/)).toBeVisible();
  await expect(field('측정일')).toHaveValue('2026-12-12');
  await expect(field('키 값')).toHaveValue('');
  await field('체지방량 원본 위치').fill('12일의 체지방량 측정 행');
  await field('체성분 확인자').fill('합성 대조자');
  const checked = page.getByRole('checkbox', { name: /한 측정일의 지표명/ });
  const confirm = page.getByRole('button', { name: '확인값 사용 · 원본 제거', exact: true });
  await checked.check();
  await confirm.click();
  await expect(page.getByText(/확인값 사용 중 · 2026-12-12 · 1개 지표/)).toBeVisible();
  await expect(checked).toBeDisabled();
  await expect(confirm).toBeDisabled();
});
