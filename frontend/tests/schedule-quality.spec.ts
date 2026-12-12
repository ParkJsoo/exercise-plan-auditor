import {test,expect} from '@playwright/test';
import {blankMember, generatePlan, proposeAlternatives, reviewPlan, restorePlan, type Member} from '../src/studio/model';

const m:Member={...blankMember(),age:36,goal:'strength',daysPerWeek:3,minutes:45,equipment:['덤벨']};
test('주 경계 · 앞뒤 회차와 반복 동작을 대조하고 원복 시 이전 간격을 복구한다',()=>{
  const p=generatePlan(m,'2026-12-14',3);
  p.sessions.reverse();
  const [option]=proposeAlternatives(m,p,{scope:'week',week:1,targetFirstDate:'2026-12-23',reason:'이동',goal:'횟수'});
  expect(option.changed).toContain('날짜 간격 3일 → 5일');
  expect(option.changed).toContain('날짜 간격 3일 → 1일');
  expect(option.changed).toContain('덤벨 고블릿 스쿼트');
  const repeated=reviewPlan(m,option.plan).findings.filter(f=>f.title.includes('인접 회차'));
  expect(repeated).toHaveLength(1);
  expect(repeated[0]).toMatchObject({blocking:false,sessionId:p.sessions.find(s=>s.date==='2026-12-28')!.id});
  expect(reviewPlan(m,restorePlan(option.plan,p)).findings.some(f=>f.title.includes('인접 회차'))).toBe(false);
});

for(const width of [390,768,1440]) test(width+'px 주 경계 · 일정 이동 전후 날짜와 검토를 확인한다',async({page},info)=>{
  await page.setViewportSize({width,height:900});page.setDefaultTimeout(5000);
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  const fill=(name:string,value:string)=>page.getByLabel(name,{exact:true}).fill(value);
  await page.goto('/');await page.getByRole('button',{name:/케이스로 계획 만들기/}).click();
  await fill('실제 나이','36');await fill('주당 가능 횟수','3');await fill('회당 가능 시간 (분)','45');
  const compact=await page.getByRole('navigation',{name:'정보 입력 이동'}).isVisible();
  if(compact)await click('계획 준비');
  await fill('계획 시작일','2026-12-14');await fill('계획 기간 (주)','2');await click('초안 구성하기');
  await click('주간 대안');await fill('바꾸려는 이유','첫 주 이틀 연기');await fill('옮길 첫 운동일','2026-12-16');await click('대안 찾기');
  const card=page.locator('.alternative-card').first();
  await expect(card).toContainText('날짜 간격 3일 → 1일');
  await card.evaluate(e=>e.scrollIntoView({block:'center'}));await card.screenshot({path:info.outputPath('week.png')});
  await click('이 대안 적용·재검토');if(compact)await click('검토·확정');
  await expect(page.getByText('인접 회차의 반복 구성 확인',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
