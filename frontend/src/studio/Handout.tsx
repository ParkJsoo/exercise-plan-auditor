import { useLayoutEffect, useRef, useState } from 'react';
import type { Handout } from './handoutDocument';

export function HandoutContent({document, caption}:{document:Handout; caption:string}) {
  return <><header className="handout-heading"><span className="eyebrow">{caption}</span><h1>{document.title}</h1><p>{document.meta}</p></header>{document.sections.map((s,i)=><section key={i} className={['handout-section',s.newPage?'handout-break':'',s.role==='action'?'guide-action':'',s.role==='exercise'?'output-exercise':''].join(' ')}><h2>{s.title}</h2>{s.lines.map((line,j)=><p key={j}>{line}</p>)}</section>)}</>;
}

/** Key this control by immutable final id: leaving the output cancels a late file save. */
export function HandoutActions({download}:{download:(signal:AbortSignal)=>Promise<void>}) {
  const request=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  useLayoutEffect(()=>()=>{request.current?.abort();},[]);
  async function start(){
    if(request.current) return;
    const job=new AbortController(); request.current=job;
    setBusy(true);setMessage('');setError('');
    try{await download(job.signal);if(!job.signal.aborted)setMessage('브라우저에 PDF 파일 다운로드를 요청했습니다.');}
    catch(e){if(!job.signal.aborted)setError(e instanceof Error?e.message:'PDF를 만들지 못했습니다. 다시 받거나 인쇄할 수 있습니다.');}
    finally{if(!job.signal.aborted){request.current=null;setBusy(false);}}
  }
  return <div className="handout-actions no-print"><button className="primary" disabled={busy} onClick={start}>{busy?'PDF 만드는 중…':'PDF 파일 받기'}</button><button onClick={()=>window.print()}>인쇄</button>{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}</div>;
}
