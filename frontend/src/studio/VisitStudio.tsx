import { useEffect, useRef, useState } from 'react';
import { seoulDate, validDate } from './model';
import { newVisit, reviewVisit, visitReviewCurrent, finalizeVisit, type VisitReview } from './visitModel';
import { VisitEditor } from './VisitEditor';
import { VisitGuide, previewGuide } from './VisitGuide';
import { canonicalVisit, listVisits, readVisit, writeVisit, type Receipt, type VisitRecord } from './visitStorage';
import { HandoutActions } from './Handout';
import './visit-shell.css';

type Context = NonNullable<Parameters<typeof newVisit>[1]>;
type Transition = { kind:'next' } | { kind:'exit' } | { kind:'load'; id:string };
const fresh = (context?:Context):VisitRecord => ({version:1,draft:newVisit(seoulDate(),context),entries:[],handoffAt:null});
const methods = { paper:'인쇄물 직접 전달', pdf:'PDF 파일 전달', screen:'확정 안내문을 방문자와 함께 읽음' } as const;
const errorText = (e:unknown) => e instanceof Error ? e.message : '작업을 완료하지 못했습니다. 현재 상담은 유지됩니다.';

export function VisitStudio({ initialContext,onExit }:{initialContext:Context;onExit:()=>void}) {
  const [record,setRecord] = useState<VisitRecord>(()=>fresh(initialContext));
  const {draft,entries,handoffAt} = record;
  const [view,setView] = useState<'edit'|'review'|'guide'>('edit');
  const [review,setReview] = useState<VisitReview|null>(null);
  const [ack,setAck] = useState(false);
  const [shown,setShown] = useState('');
  const [method,setMethod] = useState<Receipt['method']|''>('');
  const [receivedBy,setReceivedBy] = useState('');
  const [bodyDirty,setBodyDirty] = useState(false);
  const [epoch,setEpoch] = useState(0);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [pending,setPending] = useState<Transition|null>(null);
  const [archive,setArchive] = useState<string[]|null>(null);
  const [token,setToken] = useState<string|null>(null);
  const [saved,setSaved] = useState(()=>draft.member.assessments?.length ? '' : canonicalVisit(record));
  const unsaved = saved !== canonicalVisit(record) || bodyDirty;
  const index = entries.findIndex(e=>e.final.id===shown), entry = entries[index];
  const undelivered = entries.filter(e=>!e.receipt).length;
  const current = visitReviewCurrent(review,draft);
  const statusBox = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{ const leave = (e:BeforeUnloadEvent)=>{if(unsaved) e.preventDefault();}; window.addEventListener('beforeunload',leave); return ()=>window.removeEventListener('beforeunload',leave); },[unsaved]);
  useEffect(()=>{heading.current?.focus({preventScroll:true}); window.scrollTo(0,0);},[view,epoch]);
  useEffect(()=>{if(error || message) statusBox.current?.scrollIntoView({block:'nearest'});},[error,message]);
  function act(fn:()=>void){setError('');setMessage('');try{fn();}catch(e){setError(errorText(e));}}
  function save(){act(()=>{const next=writeVisit(localStorage,record,token);setToken(next);setSaved(canonicalVisit(record));setMessage('이 방문자의 상담·확정 이력·전달 기록을 이 브라우저에 저장했습니다. 작성 중인 TUG와 정정 이력도 저장했습니다. 체성분 원본과 확인 전 체성분 입력은 제외했습니다.');});}
  function resetState(next:VisitRecord, nextToken:string|null){
    setRecord(next);setToken(nextToken);setSaved(canonicalVisit(next));setView('edit');setReview(null);setAck(false);setShown('');setBodyDirty(false);setEpoch(v=>v+1);setMethod('');setReceivedBy('');setPending(null);setArchive(null);
  }
  function validateTransition(t:Transition){
    if(draft.handoff.active && !handoffAt) throw new Error('현장 대응 중입니다. 기관 절차와 인계 내용을 기록하고 인계를 확인하세요.');
    if(t.kind==='load' && t.id===draft.id && (unsaved || handoffAt)) throw new Error('현재 방문자의 미저장 변경이나 인계 기록을 이전 저장본으로 교체할 수 없습니다. 먼저 현재 상담을 보관하세요.');
  }
  function transition(t:Transition){act(()=>{validateTransition(t);setPending(t);});}
  function completeTransition(){if(!pending)return;act(()=>{
    validateTransition(pending);
    if(pending.kind==='exit'){onExit();return;}
    if(pending.kind==='next'){resetState(fresh(),null);setMessage('새 방문자 상담을 시작했습니다. 이전 방문자의 내용은 가져오지 않았습니다.');return;}
    const {value,token:loaded}=readVisit(localStorage,pending.id);resetState(value,loaded);setMessage('선택한 상담만 열었습니다. 초안을 확정하려면 다시 검토하세요.');
  });}
  function inspect(){act(()=>{setReview(reviewVisit(draft));setAck(false);setView('review');});}
  function openGuide(id:string){setShown(id);setMethod('');setReceivedBy('');setView('guide');setError('');setMessage('');}
  function finish(){act(()=>{
    if(!ack || !current || handoffAt || draft.handoff.active) throw new Error('현재 상담의 검토와 상담자 확인이 필요합니다.');
    if(entries.some(e=>e.final.revision===draft.revision))throw new Error('이 버전은 이미 확정했습니다. 기존 안내문을 열거나 수정 후 재검토하세요.');
    const final=finalizeVisit(draft,review);setRecord(p=>({...p,entries:[...p.entries,{final,receipt:null}]}));openGuide(final.id);
  });}
  function delivered(){act(()=>{
    if(!entry || entry.receipt || !method || !receivedBy.trim() || draft.handoff.active || handoffAt)throw new Error('전달 방식과 실제 확인자가 필요합니다.');
    const receipt={method,by:receivedBy.trim(),at:new Date().toISOString()};
    if(receipt.at < entry.final.confirmedAt) throw new Error('기기 시각이 안내문 확정 시각보다 이릅니다. 시각을 확인한 뒤 다시 기록하세요.');
    setRecord(p=>({...p,entries:p.entries.map(e=>e.final.id===shown ? {...e,receipt} : e)}));setMessage('이 안내문의 실제 전달 확인을 기록했습니다.');
  });}
  function handoff(){act(()=>{
    if(!draft.handoff.active || !draft.handoff.procedure.trim() || !draft.handoff.record.trim() || !draft.professional.trim() || !validDate(draft.date))throw new Error('상담일·상담자와 기관 대응 절차/출처·실제 인계 내용을 입력하세요.');
    setRecord(p=>({...p,handoffAt:new Date().toISOString()}));setReview(null);setAck(false);setView('edit');setMessage('중단·인계를 기록했습니다. 일반 안내문 확정·전달로 처리하지 않았습니다.');
  });}
  return <main className="studio visit-shell"><div className="studio-content">
    <header className="visit-toolbar no-print"><div><span className="eyebrow">EXERCISE PLAN STUDIO · CONSULTATION</span><h1 tabIndex={-1} ref={heading}>1회 상담·실천 안내</h1><p>오늘의 질문에서 시작해 함께 정한 내용을 남깁니다.</p></div><button onClick={()=>transition({kind:'exit'})}>시작 화면으로</button></header>
    <div ref={statusBox} className="no-print">{error && <p className="studio-notice error" role="alert">{error}</p>}{message && <p role="status" className="studio-notice">{message}</p>}</div>
    {pending && <section className="visit-panel no-print" role="region" aria-label="방문자 전환 확인"><h2>현재 상담을 닫을까요?</h2><p>{unsaved?'저장하지 않은 변경 또는 확인 전 자료가 있습니다.':'현재 초안의 새 변경은 없습니다.'} 미전달 확정본 {undelivered}개. 체성분 원본과 확인 전 체성분 입력은 닫으면 사라집니다. 필요한 상담을 먼저 저장하세요. 시작 화면과 다음 방문자는 빈 자료로 시작하며 상담 제한을 기간 계획으로 자동 이전하지 않습니다. 명시적으로 저장한 기록은 유지합니다.</p><div className="visit-control-row"><button onClick={save}>닫기 전 상담 저장</button><button onClick={()=>setPending(null)}>현재 상담 유지</button><button onClick={completeTransition}>현재 화면 닫고 전환</button></div></section>}
    <div inert={pending!==null} aria-hidden={pending ? true : undefined}>
    <div hidden={view!=='edit' || !!handoffAt} className="no-print"><VisitEditor key={`${draft.id}:${epoch}`} draft={draft} onChange={next=>{setRecord(p=>({...p,draft:next}));setAck(false);}} onBodyDraftChange={setBodyDirty} onReview={inspect}/></div>
    {handoffAt && <section className="visit-panel no-print"><h2>중단·인계 기록</h2><p>{draft.date} · {draft.professional} · {draft.handoff.procedure}</p><p>{draft.handoff.record}</p><p>일반 상담 종결·전달이 아닙니다.</p></section>}
    {draft.handoff.active && !handoffAt && <div className="visit-panel no-print"><p>현장 담당자가 확인한 기관 절차를 따르세요. 일반 안내문으로 종결하지 않습니다.</p><button onClick={handoff}>실제 인계 기록 확정</button></div>}
    {view==='review' && review && <section className="visit-panel no-print"><h2>안내문 확정 전 검토</h2><p>이번 상담 요점: {draft.summary || '아직 작성하지 않음'}</p><p>선택 {draft.actions.filter(a=>a.status==='selected').length}개 · 보류 {draft.actions.filter(a=>a.status==='held').length}개 · {current?'현재 상담 검토':'정보가 변경되어 재검토 필요'}</p><ul className="visit-review-issues">{review.findings.map((f,i)=><li key={i}><b>{f.blocking?'확정 전 해결 · ':''}{f.title}</b> — {f.detail}</li>)}</ul>{!draft.handoff.active && <VisitGuide preview final={previewGuide(draft)} version={entries.length+1}/>}<button onClick={()=>setView('edit')}>상담 내용 수정</button><label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>상담자로서 요점·선택·보류 내용과 방문자의 질문 기회를 확인했습니다</label>
      {review.findings.some(f=>f.blocking) && <p role="status" className="visit-hint">
        <strong>확정 전 해결 {review.findings.filter(f=>f.blocking).length}건</strong> · {review.findings.find(f=>f.blocking)?.detail}
      </p>}
      <button className="primary" disabled={!ack||!current||!!handoffAt||review.findings.some(f=>f.blocking)} onClick={finish}>방문자 안내문 확정</button></section>}
    {entries.length>0 && !draft.handoff.active && <div className="guide-selector no-print"><b>이 방문자의 확정 이력</b><div className="visit-control-row">{entries.map((e,i)=><button key={e.final.id} onClick={()=>openGuide(e.final.id)}>안내문 {i+1}판 · {e.receipt?'전달 확인':'미전달'}</button>)}</div></div>}
    {view==='guide' && entry && !draft.handoff.active && <><VisitGuide final={entry.final} version={index+1}/><section className="visit-panel no-print"><h2>전달 기록</h2><p>PDF를 받거나 인쇄해도 전달 기록은 바뀌지 않습니다. 실제로 전달한 뒤 아래에 기록하세요.</p><div className="visit-control-row"><HandoutActions key={entry.final.id} prepare={async signal=>(await import('./handoutPdf')).prepareVisitPdf(entry.final,index+1,signal)}/><button onClick={()=>{setView('edit');setAck(false);setReview(null);}}>현재 상담 초안 수정</button></div>{entry.receipt?<p>전달 확인 · {methods[entry.receipt.method]} · {entry.receipt.by} · {new Date(entry.receipt.at).toLocaleString('ko-KR')}</p>:<><label>실제 전달 방식<select aria-label="실제 전달 방식" value={method} onChange={e=>setMethod(e.target.value as Receipt['method'])}><option value="">선택하세요</option>{Object.entries(methods).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>전달 확인자<input value={receivedBy} onChange={e=>setReceivedBy(e.target.value)}/></label><button disabled={!method || !receivedBy.trim()} onClick={delivered}>실제 전달 확인 기록</button></>}</section></>}
    <footer className="visit-save no-print"><p>{bodyDirty?'확인 전 체성분 자료는 메모리에만 있으며 저장되지 않습니다.':unsaved?'저장하지 않은 상담 변경이 있습니다.':'현재 화면에 새 변경이 없습니다.'} 기본은 메모리 작업입니다. 이 브라우저에 직접 저장하지 않은 작업은 재시작 시 복구되지 않습니다. 직접 저장하면 확인한 회원 정보·측정값, 작성 중인 TUG와 정정 이력, 상담 초안·확정본·전달 기록이 사이트 데이터를 삭제할 때까지 이 기기에 남습니다. 공용 기기에서는 저장하지 마세요.</p>
      <div className="visit-control-row"><button onClick={save}>이 상담 저장</button><button onClick={()=>act(()=>setArchive(archive===null?listVisits(localStorage):null))}>보관한 상담 열기</button><button onClick={()=>transition({kind:'next'})}>다음 방문자 시작</button></div>
      {archive && <section><h3>이 브라우저에 보관한 상담</h3><p>보관 번호로 대상을 확인하세요. 다른 방문자를 열면 현재 자료와 합치지 않습니다. 현재 번호: {draft.id.slice(0,8)}</p><ul className="visit-records">{archive.map(id=><li key={id}><button onClick={()=>transition({kind:'load',id})}>보관 번호 {id.slice(0,8)} 열기</button></li>)}</ul>{archive.length===0 && <p>보관한 상담이 없습니다.</p>}</section>}
    </footer></div>
  </div></main>;
}
