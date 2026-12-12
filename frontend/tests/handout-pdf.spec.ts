import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, PageSizes } from 'pdf-lib';
import { projectVisit, projectPlan } from '../src/studio/handoutDocument';
import { renderHandout } from '../src/studio/handoutRender';
import { blankMember, finalizePlan, generatePlan, reviewPlan, type Fact } from '../src/studio/model';
import { finalizeVisit, newVisit, reviewVisit, createVisitAction, type VisitAction } from '../src/studio/visitModel';

const date = '2026-12-12';
const noFact = { status: 'not_applicable', value: '', source: '합성 확인', confirmedAt: date } satisfies Fact;
const member = () => ({ ...blankMember(), age: 35, experience:'처음', activity:'산책', minutes:25, daysPerWeek:2, equipment:['의자'], information:{...noFact,status:'confirmed' as const,value:'상담으로 여건 확인'}, restrictions:noFact,health:noFact });
const font = () => readFile(new URL('../src/studio/fonts/D2Coding.ttf', import.meta.url));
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
  const h={title:'한글',meta:'1판',sections:[{title:'예시',lines:['🧬']}]};
  const controller=new AbortController(); controller.abort();
  await expect(renderHandout(h,await font(),controller.signal)).rejects.toThrow();
  await expect(renderHandout(h,await font())).rejects.toThrow('지원하지 않는 문자');
});
