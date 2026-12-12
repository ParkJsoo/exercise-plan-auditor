import { expect, test } from '@playwright/test';
import { blankMember } from '../src/studio/model';
import { readPlanText } from '../src/studio/importer';

const read = (text: string) => readPlanText(text, blankMember(), '2026-12-14', 1);
const first = (text: string) => read(text).plan.sessions[0].exercises[0];

test('주의·제한과 조절 조건의 수치를 운동량으로 옮기지 않고 원문을 보존한다', () => {
  for (const text of [
    '걷기; 주의: 10분 이상 금지', '걷기 제한：10분', '걷기 10분 이내',
    '걷기 10분 제한', '걷기; 조절: 통증 시 휴식 60초', '걷기 | 주의: 2세트 8회 금지',
  ]) {
    const { plan, notices } = read(text);
    expect(plan.sourceConfirmed).toBe(false);
    expect(plan.sourceText).toBe(text);
    expect(plan.sessions[0].exercises[0]).toMatchObject({
      minutes: null, sets: null, reps: null, restSeconds: null, sourceQuote: text,
    });
    expect(notices.join(' ')).toContain('주의·제한');
  }
  expect(first('걷기 8분; 제한: 10분 이상 금지').minutes).toBe(8);
  expect(() => read('걷기 8분\n주의: 10분 이상 금지')).toThrow('운동 줄 끝');
});

test('빈도를 반복 횟수로 읽지 않고 단일 휴식만 초로 읽는다', () => {
  for (const text of ['걷기 주 3회', '걷기 매주 3회', '걷기 3회/주', '걷기 하루 2회', '걷기; 빈도: 주당 3회']) {
    expect(first(text)).toMatchObject({kind: 'aerobic', reps: null, minutes: null});
  }
  expect(first('걷기; 휴식: 3분')).toMatchObject({minutes: null, restSeconds: 180});
  for (const text of ['걷기 3분 쉬고 10분','걷기 3분 쉬었다 10분 걷기','걷기 3분 쉰 뒤 10분']) {
    expect(first(text)).toMatchObject({minutes: null, restSeconds: null});
  }
  expect(first('걷기 5분 휴식 후 다시 운동').minutes).toBeNull();
  expect(first('맨몸 스쿼트 2세트 8회 세트 간 휴식 45초')).toMatchObject({sets: 2, reps: 8, restSeconds: 45});
  expect(first('걷기 20분 휴식 1분 30초')).toMatchObject({minutes: 20, restSeconds: null});
  expect(first('걷기 20분; 휴식 1분; 휴식 30초')).toMatchObject({minutes: 20, restSeconds: null});
  expect(first('지지 높이 조절 푸시업 주 2회 2세트 8회; 휴식：60초; 주의: 10회 초과 금지'))
    .toMatchObject({sets: 2, reps: 8, restSeconds: 60});
});

test('회차당 운동 시간과 세트당 반복, 세트 사이 휴식을 분리한다', () => {
  for (const text of ['걷기 주 3회 1회당 20분', '걷기 주 3회, 1회 20분', '걷기 주 3회; 1회당 20분', '걷기 1회에 20분']) {
    expect(first(text)).toMatchObject({kind: 'aerobic', reps: null, minutes: 20});
  }
  expect(first('맨몸 스쿼트 주 2회 1회당 2세트 8회 세트 사이 휴식 60초'))
    .toMatchObject({kind: 'resistance', sets: 2, reps: 8, restSeconds: 60});
  expect(first('맨몸 스쿼트 2세트 1회')).toMatchObject({sets: 2, reps: 1});
});

test('휴식 권장·쉬고 이어가는 시간, 시간 상한·복합 단위는 실행 시간으로 확정하지 않는다', () => {
  for (const text of ['걷기 3분 휴식 권장', '걷기 3분 휴식 2회', '걷기 3분 쉬고 다시 걷기',
    '걷기 10분까지', '걷기 1시간 20분', '걷기 1시간 20분 10초']) {
    expect(first(text)).toMatchObject({kind: 'aerobic', reps: null, minutes: null, restSeconds: null});
  }
  expect(first('걷기 20분 휴식 1분')).toMatchObject({minutes: 20, restSeconds: 60});
});
