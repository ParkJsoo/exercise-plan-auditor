import { useLayoutEffect, useRef, useState } from 'react';
import type { Handout } from './handoutDocument';

export function HandoutContent({document, caption}:{document:Handout; caption:string}) {
  return <><header className="handout-heading"><span className="eyebrow">{caption}</span><h1>{document.title}</h1><p>{document.meta}</p></header>{document.sections.map((s,i)=><section key={i} className={['handout-section',s.newPage?'handout-break':'',s.role==='action'?'guide-action':'',s.role==='exercise'?'output-exercise':''].join(' ')}><h2>{s.title}</h2>{s.lines.map((line,j)=><p key={j}>{line}</p>)}</section>)}</>;
}

type PdfFile = {blob:Blob; filename:string};
type Action = 'download' | 'print';

function needsTopLevelPdfViewer(browser: Navigator) {
  return /iPhone|iPad|iPod/.test(browser.userAgent) ||
    (browser.platform === 'MacIntel' && browser.maxTouchPoints > 1);
}

function saveFile(file:PdfFile) {
  const anchor = document.createElement('a');
  const url = URL.createObjectURL(file.blob);
  try {
    anchor.href = url;
    anchor.download = file.filename;
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // A download already requested must survive a switch to the next visitor.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

function printFile(url:string, signal:AbortSignal) {
  return new Promise<void>((resolve,reject) => {
    const frame = document.createElement('iframe');
    frame.title = '확정본 PDF 인쇄';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden','true');
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0';
    function stopWaiting() {
      window.clearTimeout(timeout);
      frame.onload = frame.onerror = null;
      signal.removeEventListener('abort',fail);
    }
    function fail() {
      stopWaiting();
      frame.remove();
      reject(new Error('PDF 인쇄 창을 열 수 없습니다.'));
    }
    const timeout = window.setTimeout(fail, 20_000);
    signal.addEventListener('abort',fail,{once:true});
    frame.onerror = fail;
    frame.onload = () => {
      stopWaiting();
      const viewer = frame.contentWindow;
      if (!viewer || signal.aborted) return fail();
      try {
        // Some viewers return before the print dialog closes. Keep the PDF
        // mounted until the next print request or a change of final version.
        signal.addEventListener('abort',()=>frame.remove(),{once:true});
        viewer.print();
        resolve();
      } catch { fail(); }
    };
    frame.src = url;
    document.body.append(frame);
  });
}

/** Key by immutable final id. Downloads and printing share one rendered file. */
export function HandoutActions({prepare}:{prepare:(signal:AbortSignal)=>Promise<PdfFile>}) {
  const request = useRef<AbortController|null>(null);
  const viewer = useRef<AbortController|null>(null);
  const file = useRef<PdfFile|null>(null);
  const url = useRef('');
  const [busy,setBusy] = useState<Action|null>(null);
  const [message,setMessage] = useState(''), [error,setError] = useState('');
  useLayoutEffect(()=>()=>{
    request.current?.abort();
    viewer.current?.abort();
    if (url.current) URL.revokeObjectURL(url.current);
  },[]);
  async function start(action:Action) {
    if (request.current) return;
    const job = new AbortController();
    request.current = job;
    setBusy(action);
    setMessage('');
    setError('');
    try {
      const pdf = file.current ?? await prepare(job.signal);
      if (job.signal.aborted) return;
      file.current = pdf;
      if (needsTopLevelPdfViewer(navigator)) {
        // iOS Safari can replace the current tab on download and print only the first
        // page of an embedded PDF. A tapped link opens the full document separately.
        url.current ||= URL.createObjectURL(pdf.blob);
        setMessage(action === 'print'
          ? 'PDF를 새 탭에서 열고 공유 메뉴에서 프린트를 선택하세요.'
          : 'PDF를 새 탭에서 열고 공유 메뉴에서 파일에 저장을 선택하세요.');
      } else if (action === 'download') {
        saveFile(pdf);
        setMessage('브라우저에 PDF 파일 다운로드를 요청했습니다.');
      } else if (navigator.pdfViewerEnabled === false) {
        setError('이 브라우저는 PDF 바로 인쇄를 지원하지 않습니다. PDF 파일을 받아 인쇄하세요.');
      } else {
        viewer.current?.abort();
        viewer.current = job;
        url.current ||= URL.createObjectURL(pdf.blob);
        await printFile(url.current,job.signal);
        if (!job.signal.aborted) setMessage('PDF 인쇄를 요청했습니다. 인쇄 창이 열리지 않으면 새 탭에서 인쇄하세요.');
      }
    } catch(e) {
      if (!job.signal.aborted) setError(e instanceof Error ? e.message : 'PDF를 열 수 없습니다. 다시 시도하세요.');
    } finally {
      if (!job.signal.aborted) {
        request.current = null;
        setBusy(null);
      }
    }
  }
  return <div className="handout-actions no-print">
    <button className="primary" disabled={!!busy} onClick={()=>start('download')}>{busy==='download'?'PDF 만드는 중…':'PDF 파일 받기'}</button>
    <button disabled={!!busy} onClick={()=>start('print')}>{busy==='print'?'인쇄 준비 중…':'인쇄'}</button>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {url.current && !busy && <a href={url.current} target="_blank" rel="noopener noreferrer">새 탭에서 PDF 열기</a>}
  </div>;
}
