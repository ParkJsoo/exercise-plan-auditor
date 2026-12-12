import { expect, type Locator } from '@playwright/test';

export async function inputMovement(root:Locator, mode:'left'|'right'|'together', side:string,
  range:string, value:string, hold:number) {
  const f=(name:string)=>root.getByLabel(name,{exact:true});
  const joint=mode==='together' || await root.getByLabel('수행 방식',{exact:true}).locator('option[value=leftFirst]').count()===0;
  await f('수행 방식').selectOption(mode);
  await f(range).fill(value);
  await f(side+' 세트').fill('1');
  await f(side+' 세트당 반복').fill('2');
  await f(side+(side==='수중 걷기'||side==='지팡이 보행'?' 매회 정지 (초)':' 매번 유지 (초)')).fill(String(hold));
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

export async function impactDose(root:Locator, movement:'slam'|'jump') {
  const f=(label:string)=>root.getByLabel(label,{exact:true});
  const slam=movement==='slam',label=slam?'내리치기':'양발 착지';
  await f('수행 방식').selectOption('together');
  await f(slam?'낙하·회수 구역':'착지 지점과 확인한 점프 범위')
    .fill(slam?'앞쪽 바닥 표시 안에서만 회수':'바닥 원 안에서 발이 살짝 떨어지는 범위');
  await f(label+' 세트').fill('2');
  await f(label+' 세트당 반복').fill('3');
  await f(slam?'회수 후 준비 (초)':'착지 후 멈춤 (초)').fill('3');
  await f(slam?'1회 내리치고 회수하는 시간 (초)':'1회 점프부터 착지까지 (초)').fill(slam?'6':'2');
  await f('세트 사이 휴식 (초)').fill('60');
  await f('준비·이동 합계 (초)').fill('15');
  await f('추가 보조 시간 합계 (초)').fill('0');
}

export async function suspensionDose(root:Locator, press=false) {
  const f=(label:string)=>root.getByLabel(label,{exact:true});
  await inputMovement(root,'together',press?'양손 밀기':'양손 당기기','발 위치·간격',press?'B선, 골반 너비':'A선, 골반 너비',1);
  await f('양쪽 줄 길이·표식').fill(press?'길게 4번':'짧게 2번');
  await f('몸의 기울기').selectOption(press?'가볍게 기울임':'각도 측정');
  if(!press) await f('직립 기준 기울기 (°)').fill('18');
  await f('확인한 동작 범위').fill(press?'가슴이 손 사이까지':'갈비뼈 옆까지');
}

export async function poolDose(root:Locator) {
  const f=(name:string)=>root.getByLabel(name,{exact:true});
  await inputMovement(root,'together','수중 걷기','출발·정지 위치와 복귀 방법','A에서 B까지, 지도자와 복귀',3);
  await f('허용 최소 수심 (cm)').fill('90');await f('허용 최대 수심 (cm)').fill('110');
  await f('편도 구간 길이 (m)').fill('6');await f('입수·퇴수 방법과 도움').fill('지도자와 경사로 이용');
  await f('1회 동작 시간 (유지 제외, 초)').fill('24');await f('준비·이동 합계 (초)').fill('120');
}

export async function caneDose(root:Locator){
  const f=(name:string)=>root.getByLabel(name,{exact:true});
  await inputMovement(root,'together','지팡이 보행','직선 구간과 정지·휴식 위치','복도 표시선 옆 의자',2);
  await f('편도 구간 길이 (m)').fill('5');
  await f('전문가가 확인한 지지·부하와 보행 방법').fill('왼손 지지, 확인한 보폭 유지');
  await f('동반자 역할과 이동 지원').fill('곁에서 정지와 이동 보조');
  await f('1회 동작 시간 (유지 제외, 초)').fill('18');
}
