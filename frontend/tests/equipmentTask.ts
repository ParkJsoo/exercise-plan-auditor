import type { Locator } from '@playwright/test';

export async function inputMovement(root:Locator, mode:'left'|'right'|'together', side:string,
  range:string, value:string, hold:number) {
  const f=(name:string)=>root.getByLabel(name,{exact:true});
  const joint=mode==='together' || await root.getByLabel('수행 방식',{exact:true}).locator('option[value=leftFirst]').count()===0;
  await f('수행 방식').selectOption(mode);
  await f(range).fill(value);
  await f(side+' 세트').fill('1');
  await f(side+' 세트당 반복').fill('2');
  await f(side+' 매번 유지 (초)').fill(String(hold));
  await f('1회 동작 시간 (유지 제외, 초)').fill('4');
  await f(joint?'세트 사이 휴식 (초)':'같은 쪽 세트 사이 휴식 (초)').fill('0');
  await f(joint?'준비·이동 합계 (초)':'준비·이동·좌우 전환 합계 (초)').fill('15');
  await f('추가 보조 시간 합계 (초)').fill('0');
}
export async function confirmConditions(root:Locator) {
  for(const check of await root.locator('.allocation-fields select:has(option[value="yes"])').all())
    await check.selectOption('yes');
}
