import {expect, test} from '@playwright/test';
import {availability, pickStock, requirement, startInventory, stock, stockIssues, type Place, type Stock} from '../src/studio/inventory';
const period = {date:'2026-12-12'};
const step = (stepCm: number, stepSupport: string) => stock('스텝박스', { stepCm, stepSupport });
const gym = (...items: Stock[]): Place => ({id:'gym', name:'센터', complete:true, items});

test('같은 장소의 한 규격에서만 조건을 맞추고 임의로 첫 항목을 처방하지 않는다', () => {
  const low = step(10, '난간'), high = step(15, '무지지'), place = gym(low, high);
  expect(pickStock(place, period, '스텝박스')).toBeUndefined();
  expect(pickStock(place, period, '스텝박스', step(10, '무지지').tools)).toBeUndefined();
  expect(pickStock(place, period, '스텝박스', high.tools)).toBe(high);
  low.preferred = true;
  expect(pickStock(place, period, '스텝박스')).toBe(low);
  const primary = requirement(low);
  low.tools!.stepCm = 15;
  expect(stockIssues(place, period, '스텝박스', {primary})[0].status).toBe('conflict');
  expect(stockIssues(gym(high), period, '스텝박스', {primary})[0].message).toContain('없습니다');
});
test('개당 무게와 수량, 함께 필요한 항목을 독립 대조한다', () => {
  const bell = {...stock('덤벨'),kg:4,count:2}, bench = stock('벤치');
  const use = { primary:requirement(bell,2), support:requirement(bench) };
  expect(stockIssues(gym(bell,bench), period,'덤벨',use)).toEqual([]);
  expect(stockIssues(gym(bell),period,'덤벨',use)[0].status).toBe('conflict');
  expect(stockIssues(gym({...bell,kg:8,count:1},bench),period,'덤벨',use)).toHaveLength(2);
  expect(stockIssues(gym(bell),period,'덤벨',{primary:requirement(bell)})[0].status).toBe('unknown');
  expect(stockIssues(gym(),period,'덤벨')[0].status).toBe('conflict');
  expect(stockIssues({...gym(),complete:false},period,'덤벨')[0].status).toBe('unknown');
});
test('대여 기한은 양 끝을 포함하며 확인 대기와 미수령을 구분한다', () => {
  const item:Stock={...stock('의자'),access:'received',start:period.date,end:'2026-12-14'};
  for(const date of [item.start!,item.end!]) expect(availability(item,{date})).toEqual([]);
  for(const date of ['2026-12-11','2026-12-15']) expect(availability(item,{date})[0].status).toBe('conflict');
  expect(availability(item,{...period,until:'2026-12-15'})[0].status).toBe('conflict');
  expect(availability({...item,access:'pending'},period)[0].status).toBe('unknown');
  expect(availability({...item,access:'absent'},period)[0].status).toBe('conflict');
  expect(availability({...item,end:'2026-02-30'},period)[0].status).toBe('unknown');
});
test('구형 정보 변환은 수량과 보유 기간을 추정하지 않고 고정점 부재를 구분한다', () => {
  const book=startInventory({equipment:['맨몸','밴드','스텝박스'], tools:{bandGrade:'A',bandAnchor:'고정점 없음',stepCm:10,stepSupport:'무지지'}});
  const [band,box]=book.places[0].items;
  expect(band.count).toBeNull();expect(band.end).toBeUndefined();
  expect(band.tools).not.toHaveProperty('stepCm');
  expect(availability(band,period,'band-row')[0].status).toBe('conflict');
  expect(availability(band,period,'custom')).toEqual([]);
  band.tools!.bandAnchor='미확인';
  expect(availability(band,period,'band-row')[0].status).toBe('unknown');
  expect(availability(box,period)).toEqual([]);
});
test('부분 입력에서 확인된 기한 충돌은 남기고 빠진 중량을 상충으로 해석하지 않는다', () => {
  const item:Stock={...stock('메디슨볼'),access:'received',end:'2026-12-11'};
  expect(availability(item,period).map(x=>x.status)).toContain('conflict');
  const primary=requirement(item);
  item.access='available';item.tools={ballKg:3};
  expect(stockIssues(gym(item), period,item.equipment,{primary}).map(x=>x.status)).toEqual(['unknown']);
  const use=requirement(item);
  item.tools={};
  expect(stockIssues(gym(item),period,item.equipment,{primary:use}).every(x=>x.status==='unknown')).toBeTruthy();
});

test('지역 장비 · 한영 검색은 다른 도구를 같은 규격으로 간주하지 않는다',async()=>{
  const {communityTools,matchesTool}=await import('../src/studio/communityTools');
  const find=(q:string)=>Object.keys(communityTools).filter(n=>matchesTool(n,q));
  for(const [name,tool] of Object.entries(communityTools)) {
    expect(find(tool.english)).toContain(name);
    expect(find(name)).toContain(name);
  }
  expect(find('  Yoga-Ring ')).toEqual(['요가링']);
  expect(find('매직 서클')).toEqual(['필라테스 링']);
  expect(find('MINI_ball')).toEqual(['미니짐볼']);
  expect(find('중량 커프')).toHaveLength(2);
  const ankle={...stock('발목 중량 커프'),count:1,kg:0.5};
  expect(pickStock(gym(ankle),period,'손목 중량 커프')).toBeUndefined();
  expect(availability({...ankle,kg:null},period)[0].status).toBe('unknown');
  const roller:Stock={...stock('폼롤러',{rollerCm:90}),access:'received',start:'2026-12-01',end:period.date};
  const legacy={...roller,preferred:true};
  expect(pickStock(gym(legacy,{...stock('폼롤러',{rollerCm:95}),detail:'별도 규격'}),period,'폼롤러')).toBeUndefined();
  expect(legacy.preferred).toBe(true);
  expect(availability(roller,period)).toEqual([]);
  expect(availability(roller,{...period,until:'2026-12-13'})[0].status).toBe('conflict');
});
