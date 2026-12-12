import type { ExerciseRow, SessionSheet } from './handoutDocument';
import { Sheet, W, bottom, fog, ink, mint, muted, rust, teal, white } from './pdfSheet';

type Condition = 'load'|'adjustment';
const fields:Condition[]=['load','adjustment'];
const captions={load:'부하 결정',adjustment:'조절·중단'};
const columns=[38,302,449,W];
const headerHeight=28;
const detailLeading=18;

export function sessionConditions(rows:ExerciseRow[]){
  const common: {field:Condition; value:string; scope:string}[]=[];
  const local=rows.map(()=>new Set<Condition>(fields));
  for(const field of fields){
    const groups=new Map<string,number[]>();
    rows.forEach((row,i)=>{
      const list=groups.get(row[field]) ?? [];
      list.push(i);groups.set(row[field],list);
    });
    for(const [value,indexes] of groups){
      if(indexes.length<2 || !value.trim())continue;
      const scope=indexes.length===rows.length?'전체 운동':indexes.map(i=>i+1).join('·')+'번 운동';
      common.push({field,value,scope});
      indexes.forEach(i=>local[i].delete(field));
    }
  }
  return {common,local};
}

function tableHead(s:Sheet){
  s.box(0,s.y,W,headerHeight,ink);
  ['운동','세트 × 횟수 / 시간','휴식'].forEach((title,i)=>{
    s.text(title,columns[i],s.y+8,11,white,true);
  });
  s.y+=headerHeight;
}

type RowLine = {
  height: number;
  draw: (s:Sheet,y:number,firstOnPage:boolean)=>void;
};

function layoutRow(s:Sheet,r:ExerciseRow,i:number,local:Set<Condition>,showSettings:boolean){
  // Leave room for the shared load note when equipment adds a second line.
  const rowPadding=showSettings?6:8;
  const number=String(i+1).padStart(2,'0');
  const dose=r.route ? r.dose.replace(/^(지팡이 보행|수중 걷기) /,'') : r.posture ? r.dose.replace(/^양손 (당기기|밀기) /,'양손 ') : r.dose;
  const compact=dose.replace(/왼쪽 발 /g,'왼발 ').replace(/오른쪽 발 /g,'오른발 ').replace('양어깨 동시 ','양어깨 ').replace(/ · 매회 /g,'\n매회 ').replace(/왼쪽 다리 /g,'왼발 ').replace(/오른쪽 다리 /g,'오른발 ')
    .replace(/왼쪽 팔 /g,'왼팔 ').replace(/오른쪽 팔 /g,'오른팔 ')
    .replace(/왼쪽 방향 /g,'좌 ').replace(/오른쪽 방향 /g,'우 ').replace(/왼쪽 /g,'좌 ').replace(/오른쪽 /g,'우 ').replace('양팔 동시 ','동시 ');
  const primary=[r.name,compact,r.rest].map((value,col)=>
    s.wrap(value,columns[col+1]-columns[col]-11,15));
  const context=[r.purpose===r.phase?'':r.purpose,r.equipment && '장비 '+r.equipment,r.setup].filter(Boolean).join('  ·  ');
  const contextLines=s.wrap(context,W-columns[0]-12,11);
  const contextX=columns[0]+s.bold.widthOfTextAtSize(primary[0][0] ?? '',15)+12;
  const inline=showSettings && primary[0].length===1 && contextLines.length===1 &&
    contextX+s.regular.widthOfTextAtSize(contextLines[0],11)<=columns[1]-12;
  const lines:RowLine[]=Array.from({length:Math.max(...primary.map(cell=>cell.length))},(_,line)=>({
    height:21,
    draw:(sheet,y)=>primary.forEach((cell,col)=>{
      if(inline && col===0 && line===0)sheet.text(contextLines[0],contextX,y+3,11,muted);
      if(cell[line])sheet.text(cell[line],columns[col],y,15,ink,true);
    }),
  }));
  if(!inline)for(const line of contextLines){
    if(line)lines.push({height:16,draw:(sheet,y)=>sheet.text(line,columns[0],y,11,muted)});
  }
  const details=[
    ...(r.site ? [{label:'현장 조건',value:r.site}] : []),
    ...(r.posture ? [{label:r.route?'구간·이동':'시작 자세',value:r.posture}] : []),
    ...(r.timing ? [{label:'시간',value:r.timing}] : []),
    {label:'방법',value:r.instructions},
    {label:'강도',value:r.intensity},
    ...Array.from(local,field=>({label:captions[field],value:r[field]})),
  ];
  for(const {label,value} of details){
    if(!value.trim())continue;
    const color=label==='조절·중단' || label==='현장 조건'?rust:ink;
    s.wrap(value,W-114,12).forEach((line,index)=>{
      lines.push({height:detailLeading,draw:(sheet,y,firstOnPage)=>{
        if(index===0 || firstOnPage)sheet.text(label,columns[0],y,11,color,true);
        sheet.text(line,102,y,12,color);
      }});
    });
  }
  const height=lines.reduce((sum,line)=>sum+line.height,2*rowPadding);
  const minimum=lines.slice(0,3).reduce((sum,line)=>sum+line.height,2*rowPadding);

  function draw(){
    let position=0;
    while(position<lines.length){
      const continued=position>0;
      const padding=2*rowPadding+(continued?19:0);
      s.ensure(padding+lines[position].height);
      let end=position;
      let height=padding;
      while(end<lines.length && s.y+height+lines[end].height<=bottom){
        height+=lines[end].height;
        end++;
      }
      const top=s.y;
      if(i%2===0)s.box(0,top,W,height,fog);
      const y=top+rowPadding;
      if(continued){
        s.text(number+'번 운동 계속',columns[0],y,11,teal,true);
      }else{
        s.line(11,y,23,y,muted,1.2);
        s.line(23,y,23,y+12,muted,1.2);
        s.line(23,y+12,11,y+12,muted,1.2);
        s.line(11,y+12,11,y,muted,1.2);
        s.text(number,11,y+16,10,muted,true);
      }
      let lineY=y+(continued?19:0);
      for(let j=position;j<end;j++){
        lines[j].draw(s,lineY,j===position);
        lineY+=lines[j].height;
      }
      s.y+=height;
      s.line(0,s.y,W,s.y);
      position=end;
    }
  }
  return {height,minimum,draw,phase:r.phase};
}

export function drawSession(s:Sheet,session:SessionSheet,num:number,weekday:string,drawLimits:()=>void){
  const stamp=num+'회차   /   '+session.date+' ('+weekday+')';
  const duration=session.duration??session.minutes+'분';
  const timedStamp=stamp+'   /   예상 '+duration;
  const name=session.title || num+'회차';
  const title=s.wrap(name,W-(session.duration?148:122),20);
  s.start(title.length<=3?stamp:timedStamp);
  s.label=timedStamp;
  if(title.length<=3){
    s.lines(title,0,s.y+4,20,26,ink,true);
    s.right('예상 시간',W,s.y,9.5,muted);
    s.right('약 '+duration,W,s.y+14,16,teal,true);
    s.y+=Math.max(45,title.length*26+14);
  }else s.paragraph(name,20,27,ink,true);
  const {common,local}=sessionConditions(session.rows);
  const showSettings=session.rows.some(r=>r.setup);
  const rows=session.rows.map((r,i)=>layoutRow(s,r,i,local[i],showSettings));
  const phaseHeight=20;
  const max=bottom-66-headerHeight;
  const changesPhase=(i:number)=>rows[i].phase!==rows[i-1]?.phase;

  // Read shared stop conditions before the table, including on longer sessions.
  for(const {field,value,scope} of common){
    if(field==='adjustment'){
      const text=scope==='전체 운동'?value:scope+'  ·  '+value;
      s.field('공통 조절·중단',text,'stop',11);
      s.y+=6;
    }
  }

  function reserve(i:number,showPhase:boolean){
    const row=rows[i];
    const phase=showPhase?phaseHeight:0;
    // Keep the final pair together when a short cool-down would be orphaned.
    if(i===rows.length-2){
      const pair=phase+row.height+rows[i+1].height+(changesPhase(i+1)?phaseHeight:0);
      if(pair<=max)return pair;
    }
    return phase+(phase+row.height<=max?row.height:row.minimum);
  }
  s.ensure(headerHeight+(rows.length?reserve(0,true):0));
  tableHead(s);
  s.onContinue=()=>tableHead(s);
  rows.forEach((row,i)=>{
    let showPhase=changesPhase(i);
    if(i>0 && s.y+reserve(i,showPhase)>bottom){
      s.more();
      showPhase=true;
    }
    if(showPhase){
      s.box(0,s.y,W,phaseHeight,mint);
      s.text(row.phase,8,s.y+5,10,teal,true);
      s.y+=phaseHeight;
    }
    row.draw();
  });
  s.onContinue=undefined;
  s.y+=8;
  for(const {field,value,scope} of common){
    if(field==='load'){
      const text=scope==='전체 운동'?value:scope+'  ·  '+value;
      s.field('공통 부하 결정',text,'note',11);
    }
  }
  drawLimits();
  if(bottom-s.y>=64){
    s.text('현장 기록',0,s.y+18,11,teal,true);
    s.text('실제 수행량과 조절한 내용',60,s.y+19,10,muted);
    s.line(0,s.y+58,W,s.y+58);
  }
}
