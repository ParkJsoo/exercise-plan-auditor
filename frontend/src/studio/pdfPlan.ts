import { addDays } from './model';
import type { Handout, PlanBook, SessionSheet } from './handoutDocument';
import { Sheet, W, bottom, fog, ink, mint, muted, rule, teal, white } from './pdfSheet';
import { drawSession } from './pdfSession';

export const dayName=(date:string)=>'일월화수목금토'[new Date(date+'T00:00:00Z').getUTCDay()];
const dateLabel=(date:string)=>date.slice(5).replace('-','/')+' ('+dayName(date)+')';

function calendar(s:Sheet,p:PlanBook){
  const w=(W-43)/7;
  const header=()=>{
    s.box(0,s.y,W,22,ink);
    s.text('주차',10,s.y+6,10,white,true);
    for(let col=0;col<7;col++)s.center(dayName(addDays(p.start,col)),43+(col+.5)*w,s.y+6,10,white,true);
    s.y+=22;
  };
  s.heading('주간 달력',78);header();
  s.onContinue=header;
  for(let week=0;week<p.weeks;week++){
    const cells=Array.from({length:7},(_,col)=>{
      const date=addDays(p.start,week*7+col);
      const numbers=p.sessions.flatMap((session,i)=>session.date===date?[i+1]:[]);
      return {date,numbers};
    });
    let offset=0;
    const count=Math.max(1,...cells.map(c=>c.numbers.length));
    while(offset<count){
      const n=Math.min(12,count-offset), h=31+n*15;
      s.ensure(h);
      s.box(0,s.y,43,h,fog);s.text((week+1)+'주',10,s.y+10,11,ink,true);
      cells.forEach(({date,numbers},i)=>{
        const x=43+i*w;
        const group=numbers.slice(offset,offset+n);
        if(group.length)s.box(x,s.y,w,h,mint);
        s.line(x,s.y,x,s.y+h,rule);
        s.center(date.slice(5).replace('-','/'),x+w/2,s.y+7,11,group.length?ink:muted,!!group.length);
        group.forEach((num,j)=>{
          s.box(x+9,s.y+23+j*15,w-18,14,teal);
          s.center(num+'회차',x+w/2,s.y+25+j*15,10,white,true);
        });
      });
      s.y+=h;offset+=n;
      s.line(0,s.y,W,s.y);
    }
  }
  s.onContinue=undefined;s.y+=12;
}

// Reserve a fixed column and fill it once the real row/appendix pagination is known.
function directory(s:Sheet,sessions:SessionSheet[]){
  const links:((page:number)=>void)[]=[];
  function header(){
    s.box(0,s.y,W,24,fog);
    ['회차','날짜','수업 이름 / 본운동','예상 시간','쪽'].forEach((title,i)=>s.text(title,[9,65,159,400,490][i],s.y+7,10,muted,true));
    s.y+=24;
  }
  s.heading('회차 찾아보기',60); header();
  s.onContinue=header;
  sessions.forEach((session,index)=>{
    const width=session.duration?205:232;
    const title=s.wrap(session.title || (index+1)+'회차',width,11);
    const main=session.rows.filter(row=>row.phase==='본운동').map((row,i,rows)=>{
      const separator=i===0 ? '' : row.hand || rows[i-1].hand ? '\n' : ' · ';
      return separator+(row.hand ? row.name+' ('+row.hand+')' : row.name);
    }).join('');
    const lines=main ? [...title,...s.wrap(main,width,10)] : title;
    if(lines.length<32)s.ensure(17+lines.length*15);
    let start=0;
    while(start<lines.length){
      s.ensure(32);
      const part=lines.slice(start,start+Math.floor((bottom-s.y-17)/15));
      const y=s.y+8;
      s.text((index+1)+'회차',9,y,11,teal,true);
      s.text(dateLabel(session.date),65,y,11);
      part.forEach((line,i)=>{
        const heading=start+i<title.length;
        s.text(line,159,y+i*15,heading?11:10,heading?ink:muted,heading);
      });
      s.right('약 '+(session.duration??session.minutes+'분'),444,y,11);
      const page=s.page;
      if(!start)links.push(num=>{s.page=page;s.right(num+'쪽',W-12,y,11,teal,true);});
      s.y+=17+part.length*15;
      s.line(0,s.y,W,s.y);
      start+=part.length;
    }
  });
  s.onContinue=undefined;s.y+=12;
  return links;
}
export function limits(s:Sheet,p:PlanBook){
  for(const entry of p.limits){
    s.heading(entry.title);
    for(const line of entry.lines)s.paragraph(line,11,16);
    s.y+=8;
  }
}
export function drawPlan(s:Sheet,h:Handout,p:PlanBook){
  s.start('전체 일정   /   '+p.weeks+'주');
  s.paragraph(h.title,27,43,ink,true);
  s.box(0,s.y,W,59,mint);
  const columns=[
    {x:14,title:'계획 기간',value:p.start+' ~ '+addDays(p.start,p.weeks*7-1)},
    {x:254,title:'전체 회차',value:'총 '+p.sessions.length+'회'},
    {x:377,title:'다음 확인일',value:p.checkpoint},
  ];
  columns.forEach(({x,title,value},i)=>{
    if(i)s.line(x-15,s.y+12,x-15,s.y+47);
    s.text(title,x,s.y+10,10,teal,true);
    s.text(value.replaceAll('-', '.'),x,s.y+28,15,ink,true);
  });
  s.y+=72;
  calendar(s,p);
  const links=directory(s,p.sessions);
  s.field('진행·조절 기준',p.progression,'note');
  limits(s,p);
  s.measure(p.measurement);
  s.y+=12;
  s.paragraph(h.meta,9.5,15,muted);
  s.paragraph('일정 시간대  '+p.timezone,9.5,15,muted);
  s.paragraph(p.timing ?? '예상 시간은 반복당 3초, 세트 사이 휴식과 운동 간 전환 30초를 포함합니다.',10,16,muted);
  const pages=p.sessions.map((session,i)=>{
    const start=s.doc.getPageCount()+1;
    drawSession(s,session,i+1,dayName(session.date),()=>limits(s,p));
    return start;
  });
  links.forEach((fill,i)=>fill(pages[i]));
}
