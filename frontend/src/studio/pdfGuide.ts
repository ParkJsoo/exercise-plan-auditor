import type { Guide, GuideAction, Handout } from './handoutDocument';
import { Sheet, W, bottom, ink, mint, muted, rust, sand, teal } from './pdfSheet';

export function guideDose(a:Pick<GuideAction,'amount'|'minutes'>){
  const minutes=a.minutes==null?'':a.minutes+'분';
  const limit=!!minutes && a.amount==='총 '+minutes+' 이내 (휴식 포함)';
  const timed=!!minutes && (limit || a.amount==='휴식 포함 총 '+minutes || a.amount===minutes);
  return {
    minutes, timed, limit, dose:timed?'':a.amount,
    display:limit?'휴식 포함 총 '+minutes+' 이내':a.amount,
  };
}

function hero(s:Sheet,a:GuideAction,index:number,count:number){
  const duration=guideDose(a);
  const name=s.wrap(a.title,W,30);
  const info=[a.recurrence==='once'?'한 번 확인':'반복 실천',a.equipment,
    a.duration?'소요 시간 '+a.duration:!duration.timed && duration.minutes?'소요 시간 '+duration.minutes:''].filter(Boolean).join('  ·  ');
  const details=s.wrap(info,W,12);
  const dose=duration.display?s.wrap(duration.display,W-32,23):[];
  const when=s.wrap(a.when,W/2-32,15);
  const where=s.wrap(a.where,W/2-32,15);
  const titleHeight=10+name.length*35+details.length*17+(count>1?20:0);
  const doseHeight=dose.length?dose.length*29+21:0;
  const band=doseHeight+42+Math.max(when.length,where.length)*21;
  if(titleHeight+band>370){
    s.heading('함께 정한 행동 '+(index+1));
    s.paragraph(a.title,24,32,ink,true);
    if(duration.display)instruction(s,'실행량',duration.display);
    s.paragraph(info,12,18,muted);
    s.field('언제',a.when,'note',14);
    s.field('어디서',a.where,'note',14);
    return;
  }

  s.ensure(titleHeight+band);
  if(count>1){
    s.text('행동 '+(index+1)+' / '+count,0,s.y,12,teal,true);
    s.y+=20;
  }
  s.lines(name,0,s.y,30,35,ink,true);
  s.y+=name.length*35;
  s.lines(details,0,s.y,12,17,muted);
  s.y+=details.length*17+10;
  s.box(0,s.y,W,band,mint);
  s.lines(dose,16,s.y+12,23,29,ink,true);
  const timingY=s.y+doseHeight;
  if(doseHeight)s.line(16,timingY,W-16,timingY,teal,.7);
  s.line(W/2,timingY+12,W/2,s.y+band-12,teal,.7);
  s.text('언제',16,timingY+11,11,teal,true);
  s.text('어디서',W/2+16,timingY+11,11,teal,true);
  s.lines(when,16,timingY+29,15,21,ink,true);
  s.lines(where,W/2+16,timingY+29,15,21,ink,true);
  s.y+=band+(a.duration?9:15);
}

// Give instructions the full line width and repeat their heading when split.
function instruction(s:Sheet,label:string,value:string,stop=false){
  if(!value.trim())return;
  const lines=s.wrap(value,W-34,14);
  const leading=21;
  const overhead=43;
  if(lines.length<=5)s.ensure(overhead+lines.length*leading);
  let offset=0;
  while(offset<lines.length){
    s.ensure(overhead+Math.min(2,lines.length-offset)*leading);
    const count=Math.floor((bottom-s.y-overhead)/leading);
    const part=lines.slice(offset,offset+count);
    const height=overhead+part.length*leading;
    const color=stop?rust:teal;
    if(stop)s.box(0,s.y,W,height,sand);
    s.box(0,s.y,3,height,color);
    if(!stop)s.line(0,s.y,W,s.y);
    s.text(offset?label+' (계속)':label,16,s.y+10,15,color,true);
    s.lines(part,16,s.y+33,14,leading,ink);
    s.y+=height;
    offset+=part.length;
  }
}

export function drawGuide(s:Sheet,h:Handout,g:Guide){
  const title=h.title+'   /   '+g.date;
  s.start(title);
  const details: { number:number; title:string; method:string }[]=[];
  if(!g.actions.length){
    s.paragraph('먼저 확인할 내용',23,36,ink,true);
    s.field('확인할 사항',g.next,'note',13);
    instruction(s,'실천 합의 없음','오늘 합의한 실행 행동은 없습니다. 이 안내는 구체 운동을 시작해도 된다는 승인이 아닙니다.',true);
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
    const brief=g.actions.length===1 && g.actions[0].duration && !g.measurement &&
      [g.summary,g.question,g.facts??''].every(v=>s.wrap(v,W-122,11).length<=1);
    if(brief) s.ensure(33+34*(g.facts?3:2)+16+s.wrap(h.meta,W,9.5).length*14);
    s.heading('오늘의 상담');
    s.field('상담 요점',g.summary);
    s.field('방문 이유·질문',g.question);
    if(g.facts)s.field('확인한 내용',g.facts);
    s.measure(g.measurement);
    s.y+=g.actions.some(a=>a.duration)?6:14;
    s.ensure(s.wrap(h.meta,W,9.5).length*14+10);
    s.line(0,s.y,W,s.y);s.y+=8;
    s.paragraph(h.meta,9.5,14,muted);
  }
  if(multiple)context();
  for(const [i,a] of g.actions.entries()){
    s.label=title+'   /   행동 '+(i+1);
    if(multiple)s.start(s.label);
    hero(s,a,i,g.actions.length);
    const long=s.wrap(a.method,W-34,14).length>6;
    if(long)details.push({number:i+1,title:(i+1)+'. '+a.title,method:a.method});
    const startLabel=a.kind==='exercise'?'이렇게 시작하세요':'확인하는 방법';
    instruction(s,startLabel,long?'별첨에서 행동 '+(i+1)+'의 시작 방법을 확인하세요.':a.method);
    s.y+=a.duration?4:8;
    instruction(s,'중단·재확인',a.adjustment,true);
    s.y+=a.duration?4:10;
    // A short effort and rest pair can share a line without shrinking either value.
    const pair=a.duration && [a.intensity,a.rest].map(v=>s.wrap(v.trim(),W/2-76,13));
    if(pair && pair.every(lines=>lines.length===1 && lines[0])){
      s.ensure(36);
      s.line(0,s.y,W,s.y);
      s.line(W/2,s.y+6,W/2,s.y+30);
      s.text('강도',11,s.y+10,10.5,teal,true);
      s.text(pair[0][0],62,s.y+9,13,ink);
      s.text('휴식',W/2+11,s.y+10,10.5,teal,true);
      s.text(pair[1][0],W/2+62,s.y+9,13,ink);
      s.y+=36;
    }else{
      s.field('강도',a.intensity,'plain',13);
      s.field('휴식',a.rest,'plain',13);
    }
    s.field('어려울 때',a.alternative,'plain',13);
    s.y+=a.duration?2:12;
  }
  if(!multiple)context();
  if(details.length){
    s.start('별첨   /   행동별 시작 방법   /   '+g.date);
    for(const d of details){
      s.label='별첨   /   행동 '+d.number+' 시작 방법   /   '+g.date;
      s.ensure(64);s.paragraph(d.title,17,26,teal,true);
      s.paragraph(d.method,14,22);s.y+=16;
    }
  }
}
