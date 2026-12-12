import { PageSizes, rgb, type PDFDocument, type PDFFont, type PDFPage } from 'pdf-lib';
import type { MeasurementTable } from './handoutDocument';

export const ink = rgb(.075,.15,.21), teal = rgb(.02,.36,.35), muted = rgb(.28,.36,.41);
export const mint = rgb(.89,.96,.94), fog = rgb(.944,.958,.966), rule = rgb(.73,.79,.81);
export const rust = rgb(.58,.23,.09), sand = rgb(1,.955,.9), white = rgb(1,1,1);
const [width,height] = PageSizes.A4;
const margin = 36;
export const W = width - margin * 2;
export const bottom = 784;

// Coordinates are measured down from the top edge and across from the left print margin.
export class Sheet {
  page!: PDFPage;
  y = 0;
  label = '';
  onContinue?: () => void;
  private chars: Set<number>;
  private advances = new Map<string,number>();
  constructor(readonly doc: PDFDocument, readonly regular: PDFFont, readonly bold: PDFFont,
    readonly edition: string, readonly signal?: AbortSignal) {
    this.chars = new Set(regular.getCharacterSet());
  }

  start(label: string) {
    this.signal?.throwIfAborted();
    this.label = label;
    this.page = this.doc.addPage(PageSizes.A4);
    this.box(0,29,5,13,teal);
    this.text(label,12,30,10,teal,true);
    this.right(this.edition,W,30,10,muted);
    this.line(0,52,W,52,ink,1);
    this.y = 66;
  }
  more() {
    this.start(this.label);
    this.onContinue?.();
  }
  ensure(h: number) { if (this.y + h > bottom) this.more(); }
  box(x:number,y:number,w:number,h:number,color=fog) {
    this.page.drawRectangle({x:margin+x,y:height-y-h,width:w,height:h,color});
  }
  line(x:number,y:number,endX:number,endY:number,color=rule,thickness=.65) {
    this.page.drawLine({start:{x:margin+x,y:height-y},end:{x:margin+endX,y:height-endY},color,thickness});
  }
  circle(x:number,y:number,r:number,color=teal,fill=white) {
    this.page.drawCircle({x:margin+x,y:height-y,size:r,borderColor:color,borderWidth:1.35,color:fill});
  }
  text(value:string,x:number,y:number,size=11,color=ink,strong=false) {
    const font = strong ? this.bold : this.regular;
    this.page.drawText(value,{font,size,color,x:margin+x,y:height-y-size*.86});
  }
  center(value:string,x:number,y:number,size=11,color=ink,strong=false) {
    this.text(value,x-(strong?this.bold:this.regular).widthOfTextAtSize(value,size)/2,y,size,color,strong);
  }
  right(value:string,x:number,y:number,size=11,color=ink,strong=false) {
    this.text(value,x-(strong?this.bold:this.regular).widthOfTextAtSize(value,size),y,size,color,strong);
  }
  wrap(raw:string,w:number,size=11):string[] {
    const out:string[]=[];
    for(const source of raw.normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n')){
      let line='',span=0,last=-1;
      for(const c of source){
        if(!this.chars.has(c.codePointAt(0)!)) throw new Error('PDF 글꼴이 지원하지 않는 문자('+c+')가 있습니다. 초안에서 해당 문자를 수정하고 다시 확정하세요.');
        if(!this.advances.has(c)) this.advances.set(c,Math.max(this.regular.widthOfTextAtSize(c,1),this.bold.widthOfTextAtSize(c,1)));
        const delta=this.advances.get(c)!*size;
        if(line && span+delta>w-1){
          const cut=last>line.length*.48 ? last : line.length;
          out.push(line.slice(0,cut));
          line=line.slice(cut+1);
          span=Array.from(line).reduce((n,ch)=>n+this.advances.get(ch)!*size,0);
          last=-1;
        }
        if(c===' ') last=line.length;
        line+=c;span+=delta;
      }
      out.push(line);
    }
    return out;
  }
  lines(lines:string[],x:number,y:number,size=11,leading=16,color=ink,strong=false) {
    lines.forEach((s,i)=>this.text(s,x,y+i*leading,size,color,strong));
  }
  paragraph(value:string,size=11,leading=16,color=ink,strong=false) {
    for(const line of this.wrap(value,W,size)){
      this.ensure(leading);
      this.text(line,0,this.y,size,color,strong);
      this.y+=leading;
    }
  }
  heading(value:string,reserve=32) {
    this.ensure(34+reserve);
    this.text(value,0,this.y+7,15,ink,true);
    this.y+=33;
  }
  // Repeat the label for a multi-page field. Keep ordinary fields intact.
  field(label:string,value:string,tone:'plain'|'note'|'stop'='plain',size=11) {
    if(!value.trim())return;
    const leading=size+5;
    const lines=this.wrap(value,W-122,size);
    const color=tone==='stop'?rust:teal;
    const total=lines.length*leading+18;
    if(total<=580) this.ensure(total);
    let offset=0;
    while(offset<lines.length){
      this.ensure(leading+18);
      const part=lines.slice(offset,offset+Math.floor((bottom-this.y-18)/leading));
      const h=part.length*leading+18;
      if(tone!=='plain'){
        this.box(0,this.y,W,h,tone==='stop'?sand:mint);
        this.box(0,this.y,3,h,color);
      }else this.line(0,this.y,W,this.y);
      this.text(label,11,this.y+10,10.5,color,true);
      this.lines(part,110,this.y+9,size,leading);
      this.y+=h;offset+=part.length;
    }
  }
  measure(table?:MeasurementTable) {
    if(!table?.rows.length)return;
    this.heading('확인한 측정값  ·  '+table.date,58);
    for(let i=0;i<table.rows.length;i+=5){

      const group=table.rows.slice(i,i+5);
      const w=W/group.length;
      const values=group.map(r=>this.wrap(r.value,w-18,12));
      const h=32+Math.max(...values.map(v=>v.length))*16;
      this.ensure(h);
      this.box(0,this.y,W,h-2,fog);
      group.forEach((r,j)=>{
        if(j)this.line(j*w,this.y+6,j*w,this.y+h-8);
        this.text(r.name,j*w+10,this.y+6,10,muted);
        this.lines(values[j],j*w+10,this.y+23,12,16,ink,true);
      });
      this.y+=h;
    }
    this.paragraph(table.context,10,15,muted);
  }
  finish() {
    const pages=this.doc.getPages();
    pages.forEach((p,i)=>{
      this.page=p;
      this.line(0,800,W,800);
      this.text('운동계획 스튜디오',0,810,9,muted,true);
      this.right((i+1)+' / '+pages.length,W,809,10,ink,true);
    });
  }
}
