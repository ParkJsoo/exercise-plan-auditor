import { expect, type Locator } from '@playwright/test';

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

export async function coneWalk(root:Locator) {
  const f=(label:string)=>root.getByLabel(label,{exact:true});
  await f('콘 중심 사이 간격 (m)').fill('4.5');
  await f('수행 방식').selectOption('together');
  await expect(f('콘 중심 사이 간격 (m)')).toHaveValue('4.5');
  await f('양끝 여유 포함 사용 가능 길이 (m)').fill('8');
  await f('출발 위치와 회전 동선').fill('입구 쪽 콘에서 출발해 양끝을 왼쪽으로 회전');
  for(const [key,n] of Object.entries({'걷기 세트':1,'걷기 세트당 왕복':2,'걷기 매 왕복 후 정지 (초)':2,
    '1왕복 시간 (회전 포함, 정지 제외, 초)':16,'세트 사이 휴식 (초)':0,'준비·이동 합계 (초)':15,'추가 보조 시간 합계 (초)':0}))
    await f(key).fill(String(n));
}
