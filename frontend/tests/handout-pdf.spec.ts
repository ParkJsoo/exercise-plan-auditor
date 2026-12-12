import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, PageSizes } from 'pdf-lib';
import { projectVisit, projectPlan } from '../src/studio/handoutDocument';
import { drawSession, sessionConditions } from '../src/studio/pdfSession';
import { Sheet } from '../src/studio/pdfSheet';
import { dayName } from '../src/studio/pdfPlan';
import { guideDose } from '../src/studio/pdfGuide';
import fontkit from '@pdf-lib/fontkit';
import { handoutFontOptions, renderHandout } from '../src/studio/handoutRender';
import { blankMember, editPlan, finalizePlan, generatePlan, makeExercise, reviewPlan, type Fact } from '../src/studio/model';
import { finalizeVisit, newVisit, reviewVisit, createVisitAction, setVisitCheckType, type VisitAction } from '../src/studio/visitModel';

const date = '2026-12-12';
const noFact = { status: 'not_applicable', value: '', source: '합성 확인', confirmedAt: date } satisfies Fact;
const member = () => ({ ...blankMember(), age: 35, experience:'처음', activity:'산책', minutes:25, daysPerWeek:2, equipment:['의자'], information:{...noFact,status:'confirmed' as const,value:'상담으로 여건 확인'}, restrictions:noFact,health:noFact });
const font = () => readFile(new URL('../src/studio/fonts/Pretendard-Regular.ttf', import.meta.url));
const secret = '공유하지않는합성표식';
const pdfDoc = async (bytes: Uint8Array) => {
  const doc = await PDFDocument.load(bytes);
  for (const page of doc.getPages()) {
    expect(page.getWidth()).toBeCloseTo(PageSizes.A4[0]); expect(page.getHeight()).toBeCloseTo(PageSizes.A4[1]);
  }
  return doc;
};

test('상담 안내문에는 선택한 실행·휴식·대안을 싣고 긴 시작 방법과 미선택 정보의 경계를 지킨다', async ({}, info) => {
  const draft = newVisit(date, {member:member()});
  Object.assign(draft, {reason:'일상 속 운동',question:'실내에서 어떻게 시작하나요?',summary:'가능한 장소와 방법을 함께 확인했습니다.',nextCheck:'다음 상담에서 수행 반응 확인',teachBack:secret,professional:'합성 상담자',place:'확인된 실내 공간'});
  const action: VisitAction = {...createVisitAction('exercise'), status:'selected',cardId:'walk',purpose:'유산소 활동',title:'걷기',equipment:'맨몸',rationale:'방문자가 오늘 실내 활동 방법을 질문함',when:'점심 이후',where:'실내 복도',
    method:'평탄한 곳에서 상담 때 함께 확인한 속도로 걷습니다. '.repeat(65)+'마지막 방법 문장입니다.', amount:'휴식 포함 총 12분', minutes:12,intensity:'대화 가능한 속도',rest:'필요할 때 멈춰 쉬기',
    alternative:'장소가 어려우면 보류하고 다시 확인',adjustment:'새로운 불편이 있으면 중단하고 담당자에게 확인',fieldCheck:secret};
  draft.actions=[action,{...createVisitAction('check'),title:secret}]; draft.handoff.record=secret;
  const final=finalizeVisit(draft,reviewVisit(draft)), handout=projectVisit(final,2);
  const text=JSON.stringify(handout); expect(text).not.toContain(secret);
  for(const value of ['휴식 포함 총 12분',action.rest,action.alternative,action.adjustment,'안내문 2판','마지막 방법 문장입니다.']) expect(text).toContain(value);
  expect(handout.sections.filter(s=>s.newPage)[0].lines).toEqual([action.method]);
  expect(projectVisit({...final,confirmedAt:undefined},2).meta).toContain('검토 미리보기');
  const selectedBody = {measuredOn:date,device:'합성 기기',conditions:'합성 조건',confirmedBy:'자료 확인자',confirmedAt:date,source:'manual' as const,values:[{metric:'weight',value:60,unit:'kg',page:null,region:'수기'}]};
  const ordered = projectVisit({...final,draft:{...final.draft,nextCheck:'',publicFacts:'확인 사실'},held:[],body:selectedBody},2);
  expect(ordered.sections.slice(0,4).map(s=>s.title)).toEqual(['오늘의 요점','오늘 확인한 내용','함께 확인한 측정값','1. 걷기']);
  expect(ordered.sections.some(s=>s.title==='먼저 확인할 내용')).toBe(false);
  const pdf=await renderHandout(handout,await font()); expect((await pdfDoc(pdf)).getPageCount()).toBeGreaterThan(1);
  await writeFile(info.outputPath('visit-synthetic.pdf'),pdf);
});

test('여러 주 계획의 각 회차는 실제 날짜·실행량·강도·휴식과 조절 기준을 유지하며 원문·병력은 내보내지 않는다', async ({}, info) => {
  const m=member(); m.health.source=secret;
  const p=generatePlan(m,date,2); p.sourceText=secret; p.sessions[0].exercises[0].sourceQuote=secret;
  const final=finalizePlan(m,p,reviewPlan(m,p),'합성 확인자');
  const h=projectPlan(final,null,3), encoded=JSON.stringify(h); expect(encoded).not.toContain(secret); expect(h.meta).toContain('계획서 3판');
  expect(h.sections.filter(s=>s.role==='session')).toHaveLength(p.sessions.length);
  for(const s of p.sessions) for(const e of s.exercises){
    for(const v of [e.name,e.intensity,e.adjustment,e.load,e.instructions,`휴식: ${e.restSeconds}초`]) expect(encoded).toContain(v);
  }
  expect(h.sections.find(s=>s.title==='주간 일정')?.lines).toHaveLength(2);
  const pdf=await renderHandout(h,await font()); expect((await pdfDoc(pdf)).getPageCount()).toBeGreaterThanOrEqual(1+p.sessions.length);
  await writeFile(info.outputPath('plan-synthetic.pdf'),pdf);
});

test('중단된 생성과 미지원 글리프는 불완전한 PDF를 전달하지 않는다', async () => {
  const h=projectVisit({draft:{...newVisit(date),summary:'🧬'},kind:'explanation',selected:[],held:[],body:null},1);
  const controller=new AbortController(); controller.abort();
  await expect(renderHandout(h,await font(),controller.signal)).rejects.toThrow();
  await expect(renderHandout(h,await font())).rejects.toThrow('지원하지 않는 문자');
});

test('보류한 운동은 설명에서만 구분하고 복수 합의의 측정 표에는 선택한 값만 남긴다', async ({}, info) => {
  const draft=newVisit(date);
  Object.assign(draft,{reason:'측정 결과 확인',question:'어느 날 측정했나요?',summary:'같은 조건인지 먼저 비교합니다.',
    nextCheck:'측정한 기기와 시간을 확인하세요.',teachBack:secret,professional:'합성 담당자'});
  draft.actions=[{...createVisitAction('exercise'),status:'held',title:'걷기',holdReason:'가능한 장소 확인 전 보류',method:secret}];
  draft.body={measuredOn:date,conditions:'측정 전 휴식',device:'합성 기기',source:'manual',confirmedAt:date,confirmedBy:secret,
    values:[{metric:'weight',unit:'kg',value:64.2,region:secret,page:null},{metric:'fatPercent',unit:'%',value:25.5,region:secret,page:null},
      {metric:'height',unit:'cm',value:171,region:secret,page:null}]};
  draft.selectedMetrics=['weight','fatPercent'];
  for(const multi of [false,true]){
    if(multi)for(const type of ['question','measurement'] as const)
      draft.actions.push({...setVisitCheckType(createVisitAction('check'),type),status:'selected'});
    const h=projectVisit(finalizeVisit(draft,reviewVisit(draft)),1);
    expect(h.guide?.actions).toHaveLength(multi?2:0);
    expect(h.guide?.held).toEqual(['걷기 — 가능한 장소 확인 전 보류']);
    expect(h.guide?.measurement?.rows.map(v=>v.value)).toEqual(['64.2 kg','25.5 %']);
    expect(JSON.stringify(h)).not.toContain(secret);
    const pdf=await renderHandout(h,await font());
    expect((await pdfDoc(pdf)).getPageCount()).toBe(multi?3:1);
    await writeFile(info.outputPath(multi?'multi.pdf':'explain.pdf'),pdf);
  }
});

test('상한과 별도 소요 시간을 운동 실행량으로 바꿔 표시하지 않는다',()=>{
  for(const amount of ['휴식 포함 최대 8분','8분 미만','2세트 × 6회']){
    expect(guideDose({amount,minutes:8})).toMatchObject({timed:false,dose:amount,minutes:'8분',display:amount});
  }
  expect(guideDose({amount:'총 8분 이내 (휴식 포함)',minutes:8})).toMatchObject({timed:true,limit:true,display:'휴식 포함 총 8분 이내'});
  expect(guideDose({amount:'휴식 포함 총 8분',minutes:8}).display).toBe('휴식 포함 총 8분');
});

test('다른 회차와 운동의 예외는 묶지 않고 계속 쪽에도 방법과 회차를 보존한다',async({},info)=>{
  const m=member(), p=generatePlan(m,'2026-12-30',1);
  const exercises=p.sessions[0].exercises;
  exercises[0].purpose='정리';
  exercises[1].load='이 운동만 별도로 현장 확인';
  exercises[2].adjustment='이 운동의 별도 중단 조건';
  exercises[2].instructions='동작 방법을 다시 확인합니다. '.repeat(180)+'마지막 확인 문장';
  p.sessions[1].exercises.find(exercise=>exercise.cardId==='walk')!.load='걷기 속도는 담당자가 확인한 범위에서 조절';
  const h=projectPlan(finalizePlan(m,p,reviewPlan(m,p),'합성 확인자'),null,1);
  const rows=h.plan!.sessions[0].rows;
  const {common,local}=sessionConditions(rows);
  expect(dayName(h.plan!.start)).toBe('수');
  expect(dayName(h.plan!.sessions[1].date)).toBe('토');
  expect(local[1]).toEqual(new Set(['load']));
  expect(local[2]).toEqual(new Set(['adjustment']));
  expect(common.map(c=>c.scope)).toEqual(['3·4번 운동','1·2·4·5·6번 운동']);
  expect(rows[0].rest).toBe('0초');
  expect(rows[0].phase).toBe('정리');
  const walk = rows.find(row=>row.name==='걷기')!;
  expect(walk.intensity).toContain('대화가 가능한 노력');
  expect(walk.load).toBe('');
  expect(h.plan!.sessions[1].rows.find(row=>row.name==='걷기')!.load).toBe('걷기 속도는 담당자가 확인한 범위에서 조절');
  const bytes=await renderHandout(h,await font());
  expect((await pdfDoc(bytes)).getPageCount()).toBeGreaterThan(3);
  await writeFile(info.outputPath('different.pdf'),bytes);
});

test('날짜와 강도 범위, 곱하기를 복사할 때 유니코드가 있는 기본 글리프를 사용한다', async()=>{
  const sample = '운동 2026-12-30 12:30 0~10 중 4~6 2×6';
  for(const weight of ['Regular','Bold']){
    const bytes = await readFile(new URL('../src/studio/fonts/Pretendard-'+weight+'.ttf', import.meta.url));
    const face = fontkit.create(bytes);
    const ids = face.layout(sample,handoutFontOptions.features).glyphs.map(g=>g.id);
    expect(ids).toEqual(Array.from(sample,c=>face.glyphForCodePoint(c.codePointAt(0)!).id));
  }
});


test('긴 회차 제목 뒤에도 운동 이름·실행량·휴식과 표 머리말이 같은 지면에 남는다', async()=>{
  const doc=await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const face=await doc.embedFont(await font(),handoutFontOptions);
  const sheet=new Sheet(doc,face,face,'합성 계획서 1판');
  const placed:{value:string;x:number;y:number;page:number}[]=[];
  const original=sheet.text.bind(sheet);
  sheet.text=(value,x,y,...style)=>{
    placed.push({value,x,y,page:doc.getPageCount()});
    original(value,x,y,...style);
  };
  const first={
    name:'준비 움직임',phase:'준비',dose:'3분',rest:'0초',equipment:'맨몸',purpose:'준비',
    intensity:'편안한 강도',instructions:'큰 범위가 부담되면 편한 범위로 움직입니다.',
    adjustment:'새로운 불편이 생기면 중단합니다.',load:'현장에서 결정',
  };
  drawSession(sheet,{
    date,title:Array(17).fill('현장용 긴 회차 이름').join('\n'),minutes:20,
    rows:[first,{...first,name:'벽 밀기',phase:'본운동',dose:'3세트 × 9회',rest:'90초',
      instructions:first.instructions.repeat(3)}],
  },1,'토',()=>{});
  const printed=(value:string)=>placed.find(item=>item.value===value);
  const header=printed('세트 × 횟수 / 시간')!;
  const name=printed('벽 밀기')!, dose=printed('3세트 × 9회')!, rest=printed('90초')!;
  expect(header.page).toBe(printed(first.name)!.page);
  expect([dose.page,rest.page]).toEqual([name.page,name.page]);
  expect([dose.y,rest.y]).toEqual([name.y,name.y]);
  expect(dose.x).toBeGreaterThan(name.x);
  expect(rest.x).toBeGreaterThan(dose.x);
  expect(placed.indexOf(printed(first.adjustment)!)).toBeLessThan(placed.indexOf(header));
});

test('장비 설정이 있는 근력 회차는 사용한 조건만 해당 운동에 붙이고 한 장씩 출력한다', async () => {
  const m = { ...member(), goal: 'strength' as const, daysPerWeek: 3, equipment: ['스텝박스','메디슨볼','밴드','바벨'],
    tools: { stepCm: 10, stepSupport: '오른쪽 난간', ballKg: 1.5, barKg: 15, bandGrade: 'A형 약', bandAnchor: '가슴 높이 전용 고리' },
    trainingProfile: { familiarResistanceIds: ['step-up','barbell-rdl','ball-squat'], aerobicCardId: null, maxAerobicMinutes: null, maxResistanceSets: null } };
  const draft = generatePlan(m, '2026-12-14', 1);
  expect(draft.sessions.map(s=>s.exercises[1].cardId)).toEqual(['step-up','barbell-rdl','step-up']);
  // Strength drafts repeat the reference movement. Change just the final session before printing.
  const p = editPlan(draft, current => {
    current.sessions[2].exercises[1] = makeExercise('ball-squat',m.tools);
  });
  const h = projectPlan(finalizePlan(m,p,reviewPlan(m,p),'합성 확인자'),null,1);
  const sessions = h.plan!.sessions;
  expect(sessions.map(s => s.rows[1].setup)).toEqual(['높이 10 cm · 지지 방법 오른쪽 난간','바 포함 15 kg','공 1.5 kg']);
  expect(sessions[0].rows[3].setup).toContain('가슴 높이 전용 고리');
  expect(JSON.stringify(sessions[0])).not.toContain('15 kg');
  const pdf = await renderHandout(h, await font());
  expect((await pdfDoc(pdf)).getPageCount()).toBe(4);
  sessions[0].rows[0].setup = '🧬';
  await expect(renderHandout(h, await font())).rejects.toThrow('지원하지 않는 문자');
});

test('지역 동작 · 상담지의 짧은 강도와 휴식은 한 줄에 정규화한 한글로 인쇄한다',async()=>{
  const {drawGuide}=await import('../src/studio/pdfGuide');
  const doc=await PDFDocument.create();doc.registerFontkit(fontkit);
  const face=await doc.embedFont(await font(),handoutFontOptions);
  const sheet=new Sheet(doc,face,face,'상담 안내문 1판');
  const printed=new Map<string,number>();
  const original=sheet.text.bind(sheet);
  sheet.text=(value,x,y,...style)=>{printed.set(value,y);original(value,x,y,...style);};
  const action={...createVisitAction('exercise'),title:'의자 요가링 팔 뒤 늘리기',duration:'44초',amount:'왼쪽 팔 1세트 × 2회 · 매회 8초 유지',
    when:'월·수 점심 후',where:'집',method:'의자에 앉아 확인한 범위에서만 진행합니다.',adjustment:'불편하면 중단',
    intensity:'매우 가볍게'.normalize('NFD'),rest:'없음'.normalize('NFD'),alternative:'반납 뒤 생략'};
  drawGuide(sheet,{title:'실천 안내',meta:'합성 확인',sections:[]},{date,actions:[action],held:[],summary:'합성 상담',question:'질문',next:'확인'});
  expect(doc.getPageCount()).toBe(1);
  expect(printed.has('매우 가볍게')).toBe(true);
  expect(printed.get('없음')).toBe(printed.get('매우 가볍게'));
});
