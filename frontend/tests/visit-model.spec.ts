import { expect, test } from '@playwright/test';
import { blankMember, type Fact } from '../src/studio/model';
import { applyVisitAlternative, createVisitAction, editVisit, finalizeVisit, newVisit, setVisitCheckType, proposeVisitAlternatives, reviewVisit, suggestVisitActions, visitReviewCurrent,
  type VisitAction, type VisitDraft } from '../src/studio/visitModel';
const date = '2026-12-12';
const fact = (value: string): Fact => ({ status: 'confirmed', value, source: '합성 상담 확인', confirmedAt: date });
function explanation(): VisitDraft {
  return { ...newVisit(date), reason: '운동 시작 문의', question: '어디에서 시작할 수 있는지?', summary: '오늘 확인한 여건을 함께 정리함.',
    nextCheck: '지금 당장 정하지 않고 질문을 메모해 확인하기로 함.', teachBack: '상담자가 질문 기회를 제공했고 방문자는 추가 질문이 없다고 답함.', professional: '합성 상담자' };
}
function adult(): VisitDraft {
  const d = explanation(); return { ...d, place: '실내', preference: '평탄한 바닥', member: { ...blankMember(), age: 34, activity: '산책', experience: '걷기 가능',
    information: fact('여건과 기능을 직접 확인'), health: { ...fact(''), status: 'not_applicable' }, restrictions: { ...fact(''), status: 'not_applicable' },
    minutes: 20, equipment: ['자전거','의자'] } };
}
function walk(d: VisitDraft): VisitAction {
  const action = suggestVisitActions(d).find(a => a.cardId === 'walk')!;
  return { ...action, status: 'selected', when: '오늘 오후', amount: '걷기와 멈춰 쉬기를 합쳐 15분', minutes: 15, intensity: '대화 가능한 속도', rest: '필요할 때 멈춰 쉬며 전체 15분 이내',
    alternative: '실내 평탄한 복도 사용', fieldCheck: '현장에서 보행과 호흡을 확인하고 본인이 시작 방법을 설명함.' };
}
const blocking = (d: VisitDraft) => reviewVisit(d).findings.filter(f => f.blocking);

test('같은 방문자의 회당 유산소 상한은 연속 실행과 휴식 포함 총시간을 구분한다', () => {
  const d = adult();
  d.member = newVisit(date, { member: { ...d.member, minutes: 30, trainingProfile: {
    familiarResistanceIds: [], aerobicCardId: 'walk', maxResistanceSets: null, maxAerobicMinutes: 5,
  } } }).member;
  const action = { ...walk(d), amount: '휴식 포함 총 8분', minutes: 8, method: '8분 연속 걷기', rest: '없음' };
  d.actions = [action];
  expect(blocking(d)).toContainEqual(expect.objectContaining({ status: 'conflict', detail: expect.stringContaining('상한 5분'), actionId: action.id }));
  expect(() => finalizeVisit(d,reviewVisit(d))).toThrow();
  action.method = '복도에서 천천히 걷기'; action.rest = '필요할 때 멈춰 쉬기';
  expect(blocking(d)).toContainEqual(expect.objectContaining({ status: 'unknown', detail: expect.stringContaining('상한 5분') }));
  expect(proposeVisitAlternatives(d,action.id,{objective:'time',targetMinutes:6})).toHaveLength(0);
  const [alt] = proposeVisitAlternatives(d,action.id,{objective:'time',targetMinutes:5});
  expect(applyVisitAlternative(d,alt).actions[0]).toMatchObject({status:'candidate', minutes:5, fieldCheck:''});
  action.status = 'held'; action.holdReason = '실제 활동 시간을 먼저 확인';
  expect(finalizeVisit(d,reviewVisit(d))).toMatchObject({ kind:'explanation', selected:[] });
  action.status = 'selected'; action.minutes = 5; action.amount = '휴식 포함 총 5분';
  expect(blocking(d)).toEqual([]);
  const revised = editVisit(d, v => { v.member.trainingProfile!.maxAerobicMinutes = 4; });
  expect(revised.actions[0]).toMatchObject({ status: 'candidate', fieldCheck: '' });
  action.method = '연속 8분 걷기는 금지';
  expect(blocking(d)).toContainEqual(expect.objectContaining({ status: 'unknown', detail: expect.stringContaining('제한인지') }));
  action.cardId = ''; action.method = '연속 8분 걷기';
  expect(blocking(d).some(f => f.status === 'conflict')).toBe(true);
  d.member.information.status = 'unknown';
  expect(blocking(d).every(f => f.status === 'unknown')).toBe(true);
});

test('소요 시간만 단축하고 실행 방법·휴식·실행량에 남겨 둔 긴 시간은 다시 선택해도 확정되지 않는다', () => {
  const d = adult();
  d.member.trainingProfile = { familiarResistanceIds: [], aerobicCardId: null, maxResistanceSets: null, maxAerobicMinutes: 5 };
  const base = { ...walk(d), minutes: 5, amount: '휴식 포함 총 5분', rest: '휴식 없음' };
  for (const patch of [
    { method: '복도에서 8분 걷기' }, { method: '걷기 8분간 진행' }, { method: '8분 동안 연속 걷기' },
    { rest: '8분 쉬기' }, { amount: '8분 걷기' }, { method: '480초 걷기' }, { method: '연속 5분 30초 걷기' },
  ]) {
    d.actions = [{ ...base, ...patch }];
    expect(blocking(d)).toContainEqual(expect.objectContaining({status:'conflict',actionId:base.id}));
    expect(() => finalizeVisit(d,reviewVisit(d))).toThrow();
  }
  d.actions = [{ ...base, method: '8분 걷기 금지' }];
  expect(blocking(d)).toContainEqual(expect.objectContaining({status:'unknown',actionId:base.id}));
  expect(() => finalizeVisit(d,reviewVisit(d))).toThrow();
  d.actions = [{ ...base, method: '복도에서 4분 60초 걷기' }];
  expect(blocking(d)).toEqual([]);
});

test('미래 상담일은 검토·확정에서 막고 한국시간 자정이 지나면 같은 날짜를 확정할 수 있다', () => {
  const d = { ...explanation(), date: '2026-12-13' };
  const before = new Date('2026-12-12T14:59:59Z');
  const after = new Date('2026-12-12T15:00:00Z');
  const premature = reviewVisit(d, before);
  expect(premature.findings).toContainEqual(expect.objectContaining({ title: '상담일이 미래입니다', blocking: true }));
  expect(() => finalizeVisit(d, premature, before)).toThrow();
  const current = reviewVisit(d, after);
  expect(current.findings.some(finding => finding.blocking)).toBe(false);
  expect(() => finalizeVisit(d, current, before)).toThrow();
  expect(finalizeVisit(d, current, after).confirmedAt).toBe(after.toISOString());
});

test('행동 0개 설명 안내는 운동 능력·체성분·주차 없이 확정하고 실제 상담 기록을 요구한다', () => {
  const d = explanation();
  expect(blocking(d)).toEqual([]);
  const final = finalizeVisit(d, reviewVisit(d));
  expect(final.kind).toBe('explanation'); expect(final.selected).toEqual([]); expect(final.body).toBeNull();
  for (const field of ['summary', 'professional', 'teachBack', 'nextCheck'] as const) {
    const changed = { ...d, [field]: '' }; expect(blocking(changed).length).toBeGreaterThan(0);
  }
});

test('후보 생성은 확인된 일반 성인 범위에 한하고 선택·동의·실행량을 자동 확정하지 않는다', () => {
  const d = adult(), candidates = suggestVisitActions(d);
  expect(candidates).toHaveLength(3); expect(candidates.every(a => a.status === 'candidate')).toBe(true);
  expect(candidates.filter(a => a.kind === 'exercise').every(a => !a.amount && !a.intensity && !a.fieldCheck)).toBe(true);
  expect(d.actions).toEqual([]);
  for (const m of [{...d.member, age:16}, {...d.member, experience:''}, {...d.member, information:{...fact('경험'),source:''}}, {...d.member,health:{...fact(''), status:'unknown' as const}}]) {
    expect(suggestVisitActions({...d,member:m}).every(a => a.kind === 'check')).toBe(true);
  }
});

test('선택 운동은 현장에서 확인한 시작·실행량·강도·휴식·대안·조절 정보가 있어야 한다', () => {
  const d=adult(), a=walk(d); d.actions=[a]; expect(blocking(d)).toEqual([]);
  expect(finalizeVisit(d,reviewVisit(d)).kind).toBe('practice');
  for (const field of ['when','where','method','amount','intensity','rest','alternative','adjustment','fieldCheck'] as const) {
    const next=editVisit(d,v=>{v.actions[0][field]='';}); expect(blocking(next).some(f=>f.actionId===a.id)).toBe(true);
  }
  const excess=editVisit(d,v=>{v.actions[0].minutes=25;}); expect(blocking(excess).some(f=>f.detail.includes('가능한 시간'))).toBe(true);
});

test('출처 있는 확인 자료만 사용하고 선택한 지표만 방문자용 확정 측정값에 담는다', () => {
  const d=explanation(); d.body={measuredOn:date,device:'합성 기기',conditions:'오전 확인',confirmedBy:'상담자',confirmedAt:'2026-12-12T00:00:00Z',source:'manual',
    values:[{metric:'weight',value:70,unit:'kg',page:null,region:'수기'},{metric:'height',value:175,unit:'cm',page:null,region:'수기'}]};
  d.selectedMetrics=['weight']; expect(finalizeVisit(d,reviewVisit(d)).body?.values.map(v=>v.metric)).toEqual(['weight']);
  expect(blocking({...d,selectedMetrics:['fatMass']}).length).toBeGreaterThan(0);
  expect(blocking({...d,body:{...d.body,conditions:''}}).length).toBeGreaterThan(0);
  expect(blocking({...d,body:null,selectedMetrics:[]})).toEqual([]);
});

test('합법적으로 보류한 운동 하나가 무관한 단발 확인 행동이나 설명을 차단하지 않는다', () => {
  const d=adult(), a=walk(d); d.member.restrictions={...fact('두 자료가 다름'),status:'conflict'};
  const selected={...suggestVisitActions(d)[0],status:'selected' as const};
  d.actions=[{...a,status:'held',holdReason:'담당자의 허용 범위를 추가 확인'},selected,{...createVisitAction('check'),status:'declined'}];
  const f=finalizeVisit(d,reviewVisit(d)); expect(f.selected.map(a=>a.id)).toEqual([selected.id]); expect(f.held.map(a=>a.id)).toEqual([a.id]);
  const unsafe=editVisit(d,v=>{v.actions[0].status='selected';}); expect(()=>finalizeVisit(unsafe,reviewVisit(unsafe))).toThrow();
  const noReason=editVisit(d,v=>{v.actions[0].holdReason='';}); expect(blocking(noReason).some(f=>f.actionId===a.id)).toBe(true);
});

test('모든 우선 목표에서 재활이나 미해결 제한이 있으면 운동을 허용하지 않는다', () => {
  for (const goal of ['fitness','hypertrophy','strength','body_composition','rehab'] as const) {
    const d=adult(), a=walk(d); d.actions=[a]; d.member.goal=goal;
    d.member.rehab={status:'confirmed',protocol:'합성 허용표',version:'1',source:'기관',stage:'현재 단계',functionalStatus:'확인',restrictions:'허용 범위만',progression:'담당자 확인',confirmedBy:'담당자',confirmedAt:date,maxSessionsPerWeek:1,allowed:[]};
    expect(suggestVisitActions(d).every(a=>a.kind==='check')).toBe(true); expect(blocking(d).some(f=>f.detail.includes('재활'))).toBe(true);
    expect(proposeVisitAlternatives(d,a.id,{objective:'time',targetMinutes:10})).toEqual([]);
    const noExercise=editVisit(d,v=>{v.actions[0].status='held';v.actions[0].holdReason='확인 필요';});
    expect(finalizeVisit(noExercise,reviewVisit(noExercise)).kind).toBe('explanation');
  }
});

test('단발 확인 카드는 반복 실천이나 구조화된 운동 실행량의 우회 경로가 아니다', () => {
  const d=explanation(), a={...suggestVisitActions(d)[0],status:'selected' as const};
  for (const patch of [{recurrence:'repeat' as const},{amount:'3세트'},{minutes:20},{cardId:'squat'},{equipment:'덤벨'}]) {
    const changed={...d,actions:[{...a,...patch}]}; expect(blocking(changed).some(f=>f.status==='conflict')).toBe(true);
  }
});

test('사용자 지정 시간·장비·선호 대안은 실제로 요청한 속성을 만족하고 이전 선택을 자동 이월하지 않는다', () => {
  const d=adult(), a=walk(d); d.actions=[a];
  const time=proposeVisitAlternatives(d,a.id,{objective:'time',targetMinutes:8})[0];
  expect(time.action.minutes).toBe(8); expect(time.action.amount).toContain('8분'); expect(time.action.status).toBe('candidate'); expect(time.action.fieldCheck).toBe('');
  expect(proposeVisitAlternatives(d,a.id,{objective:'time',targetMinutes:30})).toEqual([]);
  const equipment=proposeVisitAlternatives(d,a.id,{objective:'equipment',equipment:'자전거'}); expect(equipment.map(v=>v.action.cardId)).toEqual(['cycle']);
  expect(proposeVisitAlternatives(d,a.id,{objective:'equipment',equipment:'덤벨'})).toEqual([]);
  expect(proposeVisitAlternatives(d,a.id,{objective:'preference',cardId:'cycle'})[0].action.purpose).toBe(a.purpose);
  expect(proposeVisitAlternatives(d,a.id,{objective:'preference',cardId:'squat'})).toEqual([]);
  const applied=applyVisitAlternative(d,time); expect(applied.revision).toBe(d.revision+1); expect(applied.actions[0].minutes).toBe(8); expect(d.actions[0].minutes).toBe(15);
  expect(()=>applyVisitAlternative({...d,question:'원문 변경'},time)).toThrow('바뀌었습니다');
});

test('이전 방문자·수정 원문·회원정보·자료버전은 오래된 검토와 늦은 후보를 재사용하지 못한다', () => {
  const d=adult(), a=walk(d);d.actions=[a];const review=reviewVisit(d), final=finalizeVisit(d,review), before=JSON.stringify(final);
  for (const changed of [{...d,reason:'원문 변경'},{...d,member:{...d.member,minutes:10}},{...d,bodyRevision:1},{...d,id:newVisit(date).id}]) {
    expect(visitReviewCurrent(review,changed)).toBe(false);expect(()=>finalizeVisit(changed,review)).toThrow('다시 검토');
  }
  d.actions[0].minutes=2;d.question='수정';expect(JSON.stringify(final)).toBe(before);expect(Object.isFrozen(final.draft.actions)).toBe(true);
  const next=newVisit(date);expect(next.member.age).toBeNull();expect(next.actions).toEqual([]);expect(next.body).toBeNull();
});

test('기관 현장 인계 기록 상태는 설명·실천 안내 모두 차단하고 내용은 보존한다', () => {
  const d=adult(); d.actions=[walk(d)]; const review=reviewVisit(d);
  const handoff=editVisit(d,v=>{v.handoff={active:true,procedure:'담당자가 지정한 기관 내부 절차',record:'인계 기록'};});
  expect(visitReviewCurrent(review,handoff)).toBe(false);expect(suggestVisitActions(handoff)).toEqual([]);
  expect(()=>finalizeVisit(handoff,reviewVisit(handoff))).toThrow();
  const empty=editVisit(handoff,v=>{v.actions=[];});expect(()=>finalizeVisit(empty,reviewVisit(empty))).toThrow();
  expect(empty.handoff.record).toBe('인계 기록');
});


test('미정·추후 결정·미확인 메모를 구체적인 운동 실행 안내로 확정하지 않는다', () => {
  const d=adult(), a=walk(d);
  for (const patch of [{amount:'나중에 전문가가 정함'},{intensity:'추후 결정'},{rest:'미정'},{fieldCheck:'아직 미확인'},{method:'담당자 확인 필요'},{alternative:'TBD'}]) {
    const next={...d,actions:[{...a,...patch}]};expect(blocking(next).some(f=>f.actionId===a.id)).toBe(true);expect(()=>finalizeVisit(next,reviewVisit(next))).toThrow();
  }
  const confirmed={...d,actions:[{...a,rest:'휴식 없이 진행, 불편 시 중단'}]};expect(blocking(confirmed)).toEqual([]);
});

test('시간 운동의 실행량과 구조화 시간, RPE·백분율 기준을 모순된 채 확정하지 않는다', () => {
  const d=adult(); d.member.minutes=10;const a={...walk(d),minutes:10,amount:'휴식 포함 총 10분'};
  for(const amount of ['총 30분 걷기','5분 걷고 5분 쉬기','5~10분','추후 확인','30초','적당히']){
    const next={...d,actions:[{...a,amount}]};expect(blocking(next).some(f=>f.detail.includes('총시간'))).toBe(true);
  }
  for(const intensity of ['RPE 7','70%','7']){
    const next={...d,actions:[{...a,intensity}]};expect(blocking(next).some(f=>f.detail.includes('척도 범위'))).toBe(true);
  }
  for(const intensity of ['RPE 0~10 중 4','대화가 가능한 편안한 속도']){
    const next={...d,actions:[{...a,intensity}]};expect(blocking(next)).toEqual([]);
  }
});


test('단발 확인은 고정된 공개 행동만 허용하고 사용자 원문은 실행 지시에 삽입하지 않는다', () => {
  const d=explanation(); d.member.goal='rehab'; d.question='임의 운동 10회 하세요';
  const check={...suggestVisitActions(d)[0],status:'selected' as const};
  expect(check.method).not.toContain(d.question); expect(blocking({...d,actions:[check]})).toEqual([]);
  for (const key of ['title','purpose','when','where','method','alternative','adjustment'] as const) {
    const changed={...d,actions:[{...check,[key]:'arbitrary instruction'}]}; expect(blocking(changed).some(f=>f.status==='unsupported')).toBe(true);expect(()=>finalizeVisit(changed,reviewVisit(changed))).toThrow();
  }
  const custom={...check,checkType:undefined,title:'직접 쓴 확인 내용',method:'스쿼트 10회 해보기'};
  expect(blocking({...d,actions:[custom]}).length).toBeGreaterThan(0);
  expect(blocking({...d,actions:[{...custom,status:'held',holdReason:'먼저 담당자 확인'}]})).toEqual([]);
  for (const type of ['question','measurement','environment'] as const) {
    const action=setVisitCheckType(custom,type); expect(action.status).toBe('candidate');
    const checked={...d,actions:[{...action,status:'selected' as const}]};expect(blocking(checked)).toEqual([]);
  }
});

test('지원 밖·명시 조건 충돌·미확인이 서로 다른 행동 검토 상태로 기록된다', () => {
  const d=adult(), a=walk(d);
  for(const [patch,status] of [[{age:16},'unsupported'],[{age:null},'unknown'],[{goal:'rehab'},'unsupported'],[{minutes:10},'conflict'],[{health:{...fact('원본 불일치'),status:'conflict'}},'conflict']] as const) {
    const changed={...d,actions:[a],member:{...d.member,...patch}};expect(blocking(changed).some(f=>f.status===status)).toBe(true);
  }
});


test('카드 이름·장비를 직접 바꿔 실제 장비가 없는 행동을 통과시키지 않는다', () => {
  const d=adult(); d.member.equipment=[];
  const forged={...walk(d),cardId:'goblet-squat',title:'덤벨 고블릿 스쿼트',equipment:'맨몸'};
  const changed={...d,actions:[forged]};expect(blocking(changed).some(f=>f.status==='conflict'&&f.detail.includes('연결한 운동 카드'))).toBe(true);
  expect(()=>finalizeVisit(changed,reviewVisit(changed))).toThrow();expect(proposeVisitAlternatives(changed,forged.id,{objective:'equipment',equipment:'맨몸'})).toEqual([]);
});

test('상담 대안은 사용할 설정을 확인하며 재활 운동을 자동 허용하지 않는다', () => {
  const d = adult();
  d.member.goal = 'strength';
  d.member.equipment.push('메디슨볼');
  const squat = suggestVisitActions(d).find(a => a.cardId === 'squat')!;
  d.actions = [squat];
  const compare = () => proposeVisitAlternatives(d, squat.id, { objective: 'equipment', equipment: '메디슨볼' });
  expect(compare()).toEqual([]);
  d.member.tools = { ballKg: 1.5 };
  const [candidate] = compare();
  expect(candidate.changed).toContain('1.5 kg');
  expect(candidate.action).toMatchObject({ cardId: 'ball-squat', status: 'candidate', fieldCheck: '', amount: '' });
  d.actions = [{ ...candidate.action, status: 'selected' }];
  d.member.tools = {};
  expect(blocking(d).some(f => f.detail.includes('메디슨볼 설정'))).toBe(true);
  d.actions = [squat]; d.member.tools = { ballKg: 1.5 }; d.member.goal = 'rehab';
  expect(compare()).toEqual([]);
});

test('소도구 이름으로 직접 작성해도 장비 점검을 유지하고 설정이 바뀌면 다시 합의한다', () => {
  const d = adult();
  d.actions = [{ ...walk(d), cardId: '', title: '스텝박스 스텝업', amount: '4회' }];
  expect(blocking(d).some(f => f.detail.includes('필요 장비'))).toBe(true);
  d.member.equipment.push('스텝박스');
  d.member.tools = { stepCm: 10, stepSupport: '오른쪽 난간' };
  d.actions[0].equipment = '스텝박스';
  const edited = editVisit(d, next => { next.member.tools!.stepCm = 15; });
  expect(edited.actions[0]).toMatchObject({ status: 'candidate', fieldCheck: '' });
  expect(d.actions[0].status).toBe('selected');
});

test('대여품의 마지막 실천일과 확정 시점을 검사하고 관련 행동만 재합의한다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const {projectVisit}=await import('../src/studio/handoutDocument');
  const d=adult(), today=new Date('2026-12-12T08:00:00Z');
  const item={...stock('자전거'),access:'received' as const,start:date,end:'2026-12-14'};
  d.member.inventory={weekly:[],places:[{id:'home',name:'집',items:[item],complete:true},
    {id:'extra',name:'비공개 장소',items:[stock('의자')],complete:true}]};
  const a=walk(d);
  d.actions=[{...a,backup:null,placeId:'home'},{...walk(d),backup:null,cardId:'cycle',title:'고정식 자전거',equipment:'자전거',placeId:'home',
    useFrom:date,useUntil:item.end,allocation:{primary:requirement(item)}}];
  const review=reviewVisit(d,today);
  const final=finalizeVisit(d,review,today);
  const out=JSON.stringify(projectVisit(final,1));
  expect(out).toContain('2026-12-14까지만');expect(out).not.toContain('비공개 장소');
  expect(()=>finalizeVisit(d,review,new Date('2026-12-15T03:00:00Z'))).toThrow();
  const other=editVisit(d,v=>{v.member.inventory!.places[1].items=[];});
  expect(other.actions.map(a=>a.status)).toEqual(['selected','selected']);
  const changed=editVisit(d,v=>{v.member.inventory!.places[0].items[0].end=date;});
  expect(changed.actions.map(a=>a.status)).toEqual(['selected','candidate']);
  expect(changed.actions[1].fieldCheck).toBe('');
  changed.actions[1].status='selected';
  expect(reviewVisit(changed,today).findings.some(f=>f.detail.includes('사용 가능 기간'))).toBeTruthy();
  changed.actions[1].status='held';changed.actions[1].holdReason='기한 확인';
  expect(reviewVisit(changed,today).findings.some(f=>f.blocking)).toBeFalsy();
});

test('집과 센터를 섞지 않고 수기 카드 위장과 대안용 장비의 만료를 처리한다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const d=adult();d.place='집';
  const band=stock('밴드',{bandGrade:'약',bandAnchor:'가슴 높이 고리'});
  d.member.inventory={weekly:[],places:[{id:'gym',name:'센터',items:[stock('자전거')],complete:true},
    {id:'home',name:'집',items:[band],complete:true}]};
  expect(suggestVisitActions(d).some(a=>a.cardId==='cycle')).toBe(false);
  const a={...walk(d),backup:requirement(band)};
  expect(a.placeId).toBe('home');
  d.actions=[a];
  expect(blocking(d)).toEqual([]);
  const changed=editVisit(d,v=>{v.member.inventory!.places[1].items[0].access='absent';});
  expect(changed.actions[0].status).toBe('candidate');
  changed.actions[0].status='selected';
  expect(blocking(changed).some(f=>f.detail.includes('여건별 대안'))).toBe(true);
  d.member.inventory.places.push({id:'unused',name:'',items:[],complete:false});
  a.where='   ';
  expect(blocking(d)).toEqual([]);
  const {projectVisit}=await import('../src/studio/handoutDocument');
  expect(projectVisit(finalizeVisit(d,reviewVisit(d)),1).guide?.actions[0].where).toBe('집');
  d.place='';
  expect(suggestVisitActions(d).find(x=>x.cardId==='walk')?.placeId).toBe('');
  a.where='센터';
  expect(blocking(d).some(f=>f.detail.includes('장소가 다릅니다'))).toBe(true);
  a.where='집';a.cardId='';a.title='고정식 자전거';
  expect(blocking(d).some(f=>f.detail.includes('운동 카드'))).toBe(true);
});
test('장비 대안 조회에서 대여 기간을 직접 지정하고 마지막 날까지 대조한다',async()=>{
  const {stock}=await import('../src/studio/inventory');
  const {seoulDate,addDays}=await import('../src/studio/model');
  const d=adult(),start=seoulDate(),end=addDays(start,3);
  d.member.inventory={weekly:[],places:[{id:'a',name:'집',complete:true,items:[{...stock('자전거'),access:'received',start,end}]}]};
  expect(suggestVisitActions(d).some(a=>a.cardId==='cycle')).toBe(false);
  d.place='집';
  const old=walk(d);d.actions=[old];
  const request={objective:'equipment' as const,equipment:'자전거',useFrom:start,useUntil:end};
  const [offer]=proposeVisitAlternatives(d,old.id,request);
  expect(offer.action.useUntil).toBe(end);
  expect(offer.action.when).toBe('');
  expect(offer.changed).toContain('실천 기간 변경');
  expect(proposeVisitAlternatives(d,old.id,{...request,useUntil:addDays(end,1)})).toEqual([]);
});

test('생활 운동 · 앉은 가슴 밀기는 같은 장소의 대여 의자 기간까지 확인하고 현장 확인·합의를 다시 받는다',async()=>{
  const {stock}=await import('../src/studio/inventory');
  const {seoulDate,addDays}=await import('../src/studio/model');
  const d=adult(),start=seoulDate(),end=addDays(start,2);
  const chair={...stock('의자'),count:1,access:'received' as const,start,end};
  d.member.inventory={weekly:[],places:[{id:'home',name:'실내',complete:true,items:[{...stock('평밴드',{flatGrade:'A'}),count:1}]},
    {id:'office',name:'사무실',complete:true,items:[chair]}]};
  const old={...walk(d),cardId:'wall-push',title:'벽 밀기',purpose:'상체 밀기',backup:null};
  d.actions=[old];
  const offers=(until:string)=>proposeVisitAlternatives(d,old.id,{objective:'equipment',equipment:'평밴드',useFrom:start,useUntil:until});
  expect(offers(end)).toEqual([]);
  d.member.inventory.places[1].items=[];
  d.member.inventory.places[0].items.push(chair);
  expect(offers(addDays(end,1))).toEqual([]);
  const offer=offers(end)[0];
  expect(offer.action).toMatchObject({status:'candidate',fieldCheck:'',amount:'',useUntil:end,allocation:{support:{equipment:'의자',quantity:1}}});
  const changed=applyVisitAlternative(d,offer);
  const a=changed.actions[0];
  Object.assign(a,{status:'selected',amount:'1세트 4회',minutes:3,intensity:'노력 0~10 중 3',rest:'필요시 중단',fieldCheck:'현장 반응 확인',when:'내일 오전',alternative:'의자 반납 후 보류',backup:null});
  expect(blocking(changed).some(f=>f.detail.includes('등 뒤'))).toBe(true);
  a.allocation!.conditions={cardId:a.cardId,checks:['yes','yes','yes']};
  expect(blocking(changed)).toEqual([]);
  const updated=editVisit(changed,next=>{next.member.inventory!.places[0].items[1].access='absent';});
  expect(updated.actions[0]).toMatchObject({status:'candidate',fieldCheck:''});
});

test('생활 운동 · 수기로 띄어쓰기를 바꾼 물병 컬에도 두 병과 수행 조건이 필요하다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const d=adult(),item={...stock('물병'),kg:0.4,count:1};
  d.member.inventory={weekly:[],places:[{id:'home',name:'실내',items:[item],complete:true}]};
  d.actions=[{...walk(d),title:'양손  물병 컬',cardId:'',amount:'1세트 4회',equipment:'물병',backup:null,allocation:{primary:requirement(item,1)}}];
  expect(blocking(d).some(f=>f.detail.includes('2개'))).toBe(true);
  expect(blocking(d).some(f=>f.detail.includes('수행 조건'))).toBe(true);
});

test('좌우 운동 · 오른팔 대여 덤벨도 합의·보관·기한 및 시간 상한 대조에 포함한다',async()=>{
  const {stock,requirement}=await import('../src/studio/inventory');
  const {projectVisit}=await import('../src/studio/handoutDocument');
  const {readVisit,writeVisit}=await import('../src/studio/visitStorage');
  const today=new Date('2026-12-12T03:00:00Z');
  const d=adult();d.member.minutes=2;
  const l={...stock('덤벨'),count:1,kg:4},r={...stock('덤벨'),count:1,kg:6,access:'received' as const,start:date,end:date};
  const bench={...stock('벤치'),count:1};
  d.member.inventory={weekly:[],places:[{id:'home',name:'실내',items:[l,r,bench],complete:true}]};
  const action:VisitAction={...walk(d),title:'벤치 지지 한 팔 덤벨 로우',cardId:'bench-row',amount:'',rest:'',minutes:null,
    method:'반대편 지지 후 당기기',purpose:'상체 당기기',equipment:'덤벨',useFrom:date,useUntil:date,backup:null,
    allocation:{primary:requirement(l,1),other:requirement(r,1),support:requirement(bench,1),conditions:{cardId:'bench-row',checks:['yes','yes','yes']}},
    sideDose:{mode:'leftFirst',left:{sets:2,reps:8,hold:1},right:{sets:1,reps:6,hold:0},motion:2,rest:15,transition:40,assistance:5}};
  d.actions=[action];
  const review=reviewVisit(d,today);
  const final=finalizeVisit(d,review,today);
  const storage=new Map<string,string>();
  const db:Storage={get length(){return storage.size;},key:i=>[...storage.keys()][i]??null,clear:()=>storage.clear(),
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  writeVisit(db,{version:1,draft:d,entries:[{final,receipt:null}],handoffAt:null},null);
  const restored=readVisit(db,d.id).value.entries[0].final;
  const guide=projectVisit(restored,1).guide!.actions[0];
  expect(guide.method).toContain('오른팔 · 개당 6 kg');expect(guide.duration).toBe('2분');
  const revised=editVisit(d,n=>{n.actions[0].sideDose!.left!.reps=4;});
  expect(revised.actions[0]).toMatchObject({status:'candidate',fieldCheck:''});
  action.sideDose!.assistance=6;
  expect(reviewVisit(d,today).findings.some(f=>f.blocking && f.detail.includes('넘습니다'))).toBe(true);
  const changed=editVisit(d,n=>{n.member.inventory!.places[0].items[1].access='absent';});
  expect(changed.actions[0]).toMatchObject({fieldCheck:'',status:'candidate'});
  changed.actions[0].status='selected';
  expect(reviewVisit(changed,today).findings.some(f=>f.detail.includes('오른팔') && f.status==='conflict')).toBe(true);
});

test('좌우 운동 · 수기 상담에서 방향이 붙은 벽 슬라이드도 동작 구분이 필요하다',()=>{
  const d=adult();
  for(const title of ['① 왼쪽 벽 슬라이드','1) 우측 벽 슬라이드','좌측 한 팔 덤벨 로우','양측 앉은 무릎 펴기']){
    d.actions=[{...walk(d),title,cardId:''}];
    expect(blocking(d).some(f=>f.detail.includes('동작 구분 필요'))).toBe(true);
  }
  d.actions=[{...walk(d),title:'1. 앉은 무릎 펴기',cardId:''}];
  expect(blocking(d).some(f=>f.detail.includes('수행할 쪽과 순서'))).toBe(true);
});

test('상담 확인 · 제한 없음에 남아 있는 기록과 미확인 활동을 운동 합의로 확정할 수 없다',()=>{
  const d=adult();d.actions=[walk(d)];
  d.member.restrictions.value='담당자가 걷기 제한을 기록함';
  expect(blocking(d).some(f=>f.status==='conflict' && f.detail.includes('제한 없음'))).toBe(true);
  expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
  d.member.restrictions.value='';d.member.activity='미확인';
  expect(blocking(d).some(f=>f.status==='unknown')).toBe(true);
});

test('상담 확인 · 미래이거나 확인되지 않은 근거는 운동 합의만 막고 설명 종결을 허용한다',()=>{
  for(const key of ['health','restrictions','information'] as const){
    for(const patch of [{confirmedAt:'2099-01-01'},{source:'미확인'},{status:'confirmed' as const,value:'확인 필요'}]){
      const d=adult();d.actions=[walk(d)];Object.assign(d.member[key],patch);
      expect(()=>finalizeVisit(d,reviewVisit(d))).toThrow();
      d.actions=[];expect(finalizeVisit(d,reviewVisit(d)).kind).toBe('explanation');
    }
  }
});
