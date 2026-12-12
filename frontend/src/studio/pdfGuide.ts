import type { Guide, GuideAction, Handout } from './handoutDocument';
import { Sheet, W, ink, mint, muted, teal, white } from './pdfSheet';

function clock(s:Sheet,x:number,y:number){
  s.circle(x,y,8,teal,mint);
  s.line(x,y,x,y-5,teal,1.5);s.line(x,y,x+4,y+2,teal,1.5);
}
function pin(s:Sheet,x:number,y:number){
  s.circle(x,y-2,6.5,teal,mint);
  s.line(x-5,y+2,x,y+9,teal,1.5);s.line(x+5,y+2,x,y+9,teal,1.5);
  s.circle(x,y-2,1.7,teal,teal);
}
export function guideDose(a:Pick<GuideAction,'amount'|'minutes'>){
  const minutes=a.minutes==null?'':a.minutes+'분';
  const limit=a.amount==='총 '+minutes+' 이내 (휴식 포함)';
  const timed=!!minutes && (limit || a.amount==='휴식 포함 총 '+minutes || a.amount===minutes);
  return { minutes, timed, limit, dose: timed ? '' : a.amount };
}
function hero(s:Sheet,a:GuideAction,index:number,count:number){
  const { minutes, timed, limit, dose:rawDose }=guideDose(a);
  const name=s.wrap(a.title,timed?W-202:W-32,30);
  const when=s.wrap(a.when,W/2-54,13), where=s.wrap(a.where,W/2-54,13);
  const info=[a.recurrence==='once'?'한 번 확인':'반복 실천',a.equipment,!timed && minutes?'소요 시간 '+minutes:''].filter(Boolean).join('   ·   ');
  const details=s.wrap(info,timed?W-120:W-12,12);
  const dose=rawDose ? s.wrap(rawDose,W-32,16) : [];
  const h=(timed?69:52)+name.length*34+details.length*16+dose.length*22;
  const band=44+Math.max(when.length,where.length)*18;
  if(h+band>335 || s.bold.widthOfTextAtSize(minutes,24)>72){
    s.heading('함께 정한 행동 '+(index+1));
    s.paragraph(a.title,19,25,ink,true);
    s.field('실행 조건',[info,a.amount].filter(Boolean).join(' · '),'note');
    s.field('언제',a.when);s.field('어디서',a.where);
    return;
  }
  s.ensure(h+band+58);
  s.text(count>1?'나의 실천  '+(index+1)+' / '+count:'나의 실천',0,s.y+3,12,teal,true);
  s.lines(name,0,s.y+23,30,34,ink,true);
  if(timed){
    const cx=W-53,cy=s.y+49;
    s.circle(cx,cy,45,teal,white);
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6, x=Math.cos(angle), y=Math.sin(angle);
      s.line(cx+x*39,cy+y*39,cx+x*42,cy+y*42,teal,1.5);
    }
    s.center(minutes,cx,cy-(limit?22:13),24,teal,true);
    if(limit)s.center('이내',cx,cy+6,12,ink,true);
  }
  s.lines(dose,0,s.y+25+name.length*34,16,22,teal,true);
  s.lines(details,0,s.y+31+name.length*34+dose.length*22,12,16,muted);
  if(timed && a.amount!==minutes)s.center('휴식 포함',W-53,s.y+99,10,teal,true);
  s.y+=h;
  s.box(0,s.y,W,band,mint);
  s.line(W/2,s.y+12,W/2,s.y+band-12,teal);
  clock(s,23,s.y+23);pin(s,W/2+23,s.y+23);
  s.text('언제',42,s.y+12,10,teal,true);s.text('어디서',W/2+42,s.y+12,10,teal,true);
  s.lines(when,42,s.y+30,13,18,ink,true);s.lines(where,W/2+42,s.y+30,13,18,ink,true);
  s.y+=band+12;
}

export function drawGuide(s:Sheet,h:Handout,g:Guide){
  const title=h.title+'   /   '+g.date;
  s.start(title);
  const details: { number:number; title:string; method:string }[]=[];
  if(!g.actions.length){
    s.paragraph('먼저 확인할 내용',23,36,ink,true);
    s.field('확인할 사항',g.next,'note',13);
    s.field('실천 합의 없음','오늘 합의한 실행 행동은 없습니다. 이 안내는 구체 운동을 시작해도 된다는 승인이 아닙니다.','stop');
  }
  const multiple=g.actions.length>1;
  if(multiple){
    s.paragraph('오늘 정한 행동',22,34,ink,true);
    g.actions.forEach((a,i)=>{
      s.field('행동 '+(i+1),[a.title,a.amount,a.when,a.where].filter(Boolean).join('  ·  '),'note',12);
      s.field('조절·재확인',a.adjustment,'stop');
      s.y+=6;
    });
    s.paragraph('각 행동의 시작 방법과 대안은 뒤쪽의 행동별 안내를 함께 확인하세요.',10,16,muted);
  }
  function context(){
    s.label=title;
    if(g.actions.length && g.next)s.field('확인할 사항',g.next,'note');
    for(const held of g.held)s.field('실행 보류',held,'stop');
    s.heading('오늘의 상담');
    s.field('상담 요점',g.summary);
    s.field('방문 이유·질문',g.question);
    if(g.facts)s.field('확인한 내용',g.facts);
    s.measure(g.measurement);
    s.y+=14;
    s.ensure(s.wrap(h.meta,W,9.5).length*14+10);
    s.line(0,s.y,W,s.y);s.y+=8;
    s.paragraph(h.meta,9.5,14,muted);
  }
  if(multiple)context();
  for(const [i,a] of g.actions.entries()){
    s.label=title+'   /   행동 '+(i+1);
    if(multiple)s.start(s.label);
    hero(s,a,i,g.actions.length);
    const long=s.wrap(a.method,W-122,12).length>4;
    if(long)details.push({number:i+1,title:(i+1)+'. '+a.title,method:a.method});
    s.heading('이렇게 시작하세요',60);
    s.field('01   시작',long?'별첨에서 행동 '+(i+1)+'의 시작 방법을 확인하세요.':a.method,'plain',12);
    s.field('02   강도',a.intensity,'plain',12);
    s.field('03   휴식',a.rest,'plain',12);
    s.field(a.intensity?'04   어려울 때':'02   어려울 때',a.alternative,'plain',12);
    s.y+=6;
    s.field('중단·재확인',a.adjustment,'stop',12);
    s.y+=12;
  }
  if(!multiple)context();
  if(details.length){
    s.start('별첨   /   행동별 시작 방법   /   '+g.date);
    for(const d of details){
      s.label='별첨   /   행동 '+d.number+' 시작 방법   /   '+g.date;
      s.ensure(64);s.paragraph(d.title,17,26,teal,true);
      s.paragraph(d.method,12,19);s.y+=16;
    }
  }
}
