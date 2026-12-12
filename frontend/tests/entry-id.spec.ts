import { expect, test } from '@playwright/test';
import { createEntryId } from '../src/studio/entryId';

test('보안 컨텍스트에서는 브라우저 UUID를 사용한다', () => {
  const id = '45ccf91a-63ca-4885-abe8-1eec1dcff981';
  const random = {
    randomUUID: () => id as ReturnType<Crypto['randomUUID']>,
    getRandomValues: () => { throw new Error('unexpected fallback'); },
  };
  expect(createEntryId(random)).toBe(id);
});

test('브라우저 UUID 함수가 없어도 저장에 적합한 버전 4 ID를 만든다', () => {
  const random = { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) };
  const ids = Array.from({ length: 40 }, () => createEntryId(random));
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) {
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
});
