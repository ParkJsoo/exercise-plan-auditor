import { test,expect } from '@playwright/test';
import { newVisit,finalizeVisit,reviewVisit } from '../src/studio/visitModel';
import { writeVisit,readVisit,listVisits,type VisitRecord } from '../src/studio/visitStorage';
import { WORKSPACE_STORAGE_KEY } from '../src/studio/storage';
const local=():Storage=>{ const m=new Map<string,string>();return {get length(){return m.size;},key:i=>Array.from(m.keys())[i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,v);},clear:()=>m.clear(),removeItem:k=>{m.delete(k);}}; };
function example():VisitRecord{const d={...newVisit('2026-12-12'),reason:'결과 설명',question:'다음 확인 사항은?',nextCheck:'같은 조건인지 확인',summary:'함께 확인한 내용',professional:'합성',teachBack:'질문을 들음'};return {version:1,draft:d,entries:[{final:finalizeVisit(d,reviewVisit(d)),receipt:null}],handoffAt:null};}
test('방문자별 보관, 별도 기간 계획 키 보존 및 오래된 탭 쓰기 거부',()=>{
 const db=local();db.setItem(WORKSPACE_STORAGE_KEY,'기존 기간자료');const a=example(),b=example();const t=writeVisit(db,a,null);writeVisit(db,b,null);expect(listVisits(db).sort()).toEqual([a.draft.id,b.draft.id].sort());expect(db.getItem(WORKSPACE_STORAGE_KEY)).toBe('기존 기간자료');const restored=readVisit(db,a.draft.id).value;expect(restored.entries[0].final).toEqual(a.entries[0].final);expect(Object.isFrozen(restored.entries[0].final.draft)).toBe(true);restored.draft.summary='새로 확인';writeVisit(db,restored,t);expect(()=>writeVisit(db,a,t)).toThrow('다른 화면');expect(readVisit(db,a.draft.id).value.draft.summary).toBe('새로 확인');
});
test('타인 확정본·선택 내용 변조·확정보다 이른 전달 기록·원본 필드를 거절',()=>{
 const db=local();const a=example();for(const mutate of [(x:VisitRecord)=>{x.entries[0].final.visitId=crypto.randomUUID();},(x:VisitRecord)=>{x.entries[0].final.draft.summary='다른 요점';},(x:VisitRecord)=>{x.entries[0].receipt={by:'합성',method:'paper',at:'2020-01-01T00:00:00.000Z'};},(x:VisitRecord)=>{Object.assign(x.draft,{originalImage:'미보관'});}]){const changed=structuredClone(a);mutate(changed);expect(()=>writeVisit(db,changed,null)).toThrow();expect(db.length).toBe(0);}
});

test('원본을 대조한 측정값과 페이지가 없는 위치 설명을 상담에 보존한다', () => {
  const db = local();
  const record = example();
  record.draft.body = {
    measuredOn: '2026-12-12', device: '합성 결과지', conditions: '합성 확인 조건',
    confirmedBy: '합성 확인자', confirmedAt: '2026-12-12T03:00:00.000Z', source: 'pdf',
    values: [{ metric: 'weight', value: 61.8, unit: 'kg', page: null, region: '수기로 대조한 체중 행' }],
  };
  record.draft.selectedMetrics = ['weight'];
  record.entries = [{ final: finalizeVisit(record.draft, reviewVisit(record.draft)), receipt: null }];
  writeVisit(db, record, null);
  const restored = readVisit(db, record.draft.id).value;
  expect(restored.draft.body).toEqual(record.draft.body);
  expect(restored.entries[0].final.body).toEqual(record.draft.body);
});

test('새 상담 초안의 대여와 장소 설정을 복원해도 이전 상담 확정판은 변경되지 않는다',async()=>{
  const {startInventory, requirement} = await import('../src/studio/inventory');
  const {createVisitAction} = await import('../src/studio/visitModel');
  const db=local(), record=example(), book=startInventory({equipment:['의자']});
  const place=book.places[0], item=place.items[0];
  item.access='pending';item.end='2026-12-12';
  record.draft.member.inventory=book;
  record.draft.actions.push({...createVisitAction('exercise'),placeId:place.id,allocation:{primary:requirement(item)},useUntil:item.end});
  writeVisit(db,record,null);
  const restored=readVisit(db,record.draft.id).value;
  expect(restored).toEqual(record);
  expect(restored.entries[0].final.draft.member.inventory).toBeUndefined();
});

test('현장 균형 · 패드 규격과 콘 동선, 장소별 입회 확인을 복원한다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const {createVisitAction}=await import('../src/studio/visitModel');
  const db=local(),record=example();
  const pad=stock('밸런스 패드',{padWidth:50,padDepth:40,padThickness:6}),cones=stock('표시 콘');
  const place={id:'1',name:'센터',items:[pad,cones],complete:true};
  record.draft.member.inventory={weekly:[],places:[place]};
  record.draft.actions.push({...createVisitAction('exercise'),cardId:'cone-walk',equipment:'표시 콘',placeId:place.id,
    sideDose:{mode:'together',position:'양끝 왼쪽 회전',gapM:4.5,courseM:8},
    allocation:{primary:requirement(cones,2),conditions:{cardId:'cone-walk',site:{id:place.id,name:place.name,date:record.draft.date},checks:['yes','no','unknown','yes']}}});
  writeVisit(db,record,null);
  expect(readVisit(db,record.draft.id).value).toEqual(record);
});
