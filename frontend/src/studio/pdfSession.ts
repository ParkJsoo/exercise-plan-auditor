import type { ExerciseRow, SessionSheet } from './handoutDocument';
import { Sheet, W, bottom, fog, ink, muted, rust, teal, white } from './pdfSheet';

type Condition = 'load'|'adjustment';
const fields:Condition[]=['load','adjustment'];
const captions={load:'부하 결정',adjustment:'조절·중단'};
const columns=[9,156,254,407,460,W];
const headerHeight=24;
const leading=14;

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
  ['순서 / 운동','실행량','강도','휴식','장비'].forEach((v,i)=>s.text(v,columns[i],s.y+7,10,white,true));
  s.y+=headerHeight;
}

function layoutRow(s:Sheet,r:ExerciseRow,i:number,local:Set<Condition>){
  const values=[r.name,r.dose,r.intensity,r.rest,r.equipment];
  const cells=values.map((value,j)=>s.wrap(value,columns[j+1]-columns[j]-(j===0?36:8),j===0?11:10));
  const lines=Math.max(2,...cells.map(col=>col.length));
  const details=[{label:'목적',value:r.purpose},{label:'방법',value:r.instructions},
    ...Array.from(local,field=>({label:captions[field],value:r[field]}))];
  const notes=details.flatMap(({label,value})=>s.wrap(value,W-97,10.5).map((line,k)=>({
    label,first:k===0,line,color:label==='조절·중단'?rust:muted
  })));
  const height=18+(lines+notes.length)*leading;
  function draw(){
    let pos=0;
    const count=lines+notes.length;
    while(pos<count){
      s.ensure(18+leading*Math.min(3,count-pos));
      let take=Math.min(count-pos,Math.floor((bottom-s.y-18)/leading));
      if(count-pos-take===1 && take>3)take--;
      const top=s.y;
      const h=18+take*leading;
      if(i%2===0)s.box(0,top,W,h,fog);
      s.text(String(i+1).padStart(2,'0'),9,top+8,12,teal,true);
      s.text(pos?'계속':r.phase,7,top+24,9,teal,true);
      for(let j=0;j<take;j++){
        const n=pos+j,y=top+8+j*leading;
        if(n<lines){
          cells.forEach((cell,col)=>{
            if(cell[n])s.text(cell[n],columns[col]+(col===0?28:0),y,col===0?11:10,ink,col<2);
          });
        }else{
          const note=notes[n-lines];
          s.text(note.first || j===0?note.label:'',37,y,10,note.color,true);
          s.text(note.line,87,y,10.5,note.color===rust?rust:ink);
        }
      }
      s.y+=h;s.line(0,s.y,W,s.y);
      pos+=take;
    }
  }
  return {height,draw};
}

export function drawSession(s:Sheet,session:SessionSheet,num:number,weekday:string,drawLimits:()=>void){
  const stamp=num+'회차   /   '+session.date+' ('+weekday+')   /   예상 약 '+session.minutes+'분';
  s.start(stamp);
  const name=session.title || num+'회차';
  const title=s.wrap(name,W-122,20);
  if(title.length<=3){
    s.lines(title,0,s.y+4,20,26,ink,true);
    s.right('예상 시간',W,s.y,9.5,muted);
    s.right('약 '+session.minutes+'분',W,s.y+14,16,teal,true);
    s.y+=Math.max(45,title.length*26+14);
  }else s.paragraph(name,20,27,ink,true);
  const {common,local}=sessionConditions(session.rows);
  const rows=session.rows.map((r,i)=>layoutRow(s,r,i,local[i]));
  const max=bottom-66-headerHeight;
  const first=rows.length===2 && rows[0].height+rows[1].height<=max ?
    rows[0].height+rows[1].height : rows[0]?.height ?? 0;
  s.ensure(headerHeight+(first<=max?first:60));
  tableHead(s);
  s.onContinue=()=>tableHead(s);
  rows.forEach((row,i)=>{
    const pair=i===rows.length-2 ? row.height+rows[i+1].height : 0;

    // Keep the final pair together when a short cool-down would be orphaned.
    if(pair && pair<=max)s.ensure(pair);
    else if(row.height<=max)s.ensure(row.height);
    row.draw();
  });
  s.onContinue=undefined;
  s.y+=8;
  for(const {field,value,scope} of common){
    const label=captions[field];
    const text=scope==='전체 운동'?value:scope+'  ·  '+value;
    s.field((scope==='전체 운동'?'공통 ':'')+label,text,field==='load'?'note':'stop',10.5);
  }
  drawLimits();
}
