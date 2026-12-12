import { AlternativeImpact } from './AlternativeImpact';
import { facility } from './facility';
import { sideOf } from './sideMovement';
import { suspension } from './suspension';
import { impact, pauseLabel, ranges, timeLabel } from './sideDose';
import { sessionEnvironment } from './sessionEquipment';
import { TOOL_LABELS, toolKeys } from './tools';
import { useEffect, useRef, useState } from 'react';
import { EXERCISE_FIELD_LABELS, blankMember, emptyPlan, generatePlan, editPlan, reviewPlan, reviewIsCurrent, alternativeObstacle, proposeAlternatives, applyAlternative, restorePlan, finalizePlan, seoulDate, daysBetween, totals, sessionMinutes, sessionTimingReady, type Finding, type Member, type Plan, type Review, type Alternative, type AlternativeRequest, type FinalizedPlan, type Session, type Exercise, type ExerciseField } from './model';
import { MemberEditor, Field, goals } from './MemberEditor';
import { RehabChanges } from './RehabChanges';
import { PlanEditor, type PlanFocusTarget } from './PlanEditor';
import { BodyInput, type BodyMeasurement } from './BodyInput';
import { readPlanText } from './importer';
import { saveWorkspace, loadWorkspace } from './storage';
import { VisitStudio } from './VisitStudio';
import { HandoutActions, HandoutContent } from './Handout';
import { projectPlan } from './handoutDocument';
import './studio.css';

type SavedPlan = { snapshot: FinalizedPlan; body: BodyMeasurement | null };
const findingLabels = { conflict: '명시 조건과 충돌', unknown: '추가 확인 필요', unsupported: '지원 밖', option: '검토 선택지', clear: '검사 범위 내 확인' };
const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);

type VisitContext = { member: Member; body: BodyMeasurement | null; bodyRevision: number };
export function Studio() {
  const seed = useRef<VisitContext | null>(null);
  const [visiting, setVisiting] = useState(false);
  useEffect(() => { if (visiting) seed.current = null; }, [visiting]);
  return visiting ? <VisitStudio initialContext={seed.current ?? {}} onExit={() => setVisiting(false)} /> : <PlanStudio onVisit={context => { seed.current = context; setVisiting(true); }} />;
}
function PlanStudio({ onVisit }: { onVisit: (context: VisitContext) => void }) {
  const [switching, setSwitching] = useState(false);
  const [step, setStep] = useState<'start' | 'setup' | 'work' | 'output'>('start');
  const [mode, setMode] = useState<'new' | 'import'>('new');
  const [member, setMember] = useState<Member>(blankMember);
  const [startDate, setStartDate] = useState(() => seoulDate());
  const [weeks, setWeeks] = useState(4);
  const [source, setSource] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [body, setBody] = useState<BodyMeasurement | null>(null);
  const [bodyDraftDirty, setBodyDraftDirty] = useState(false);
  const [bodyRevision, setBodyRevision] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [focusTarget, setFocusTarget] = useState<PlanFocusTarget | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [alternativeRequest, setAlternativeRequest] = useState<AlternativeRequest | null>(null);
  const [alternatives, setAlternatives] = useState<Alternative[] | null>(null);
  const [previous, setPrevious] = useState<Plan | null>(null);
  const [confirmedBy, setConfirmedBy] = useState('');
  const [professionalChecked, setProfessionalChecked] = useState(false);
  const [finals, setFinals] = useState<SavedPlan[]>([]);
  const [shownFinal, setShownFinal] = useState<string | null>(null);
  const [workspaceEpoch, setWorkspaceEpoch] = useState(0);
  const [setupPanel, setSetupPanel] = useState('member');
  const [workPanel, setWorkPanel] = useState('plan');
  const workspace = { version: 1 as const, setup: { mode, source, startDate, weeks }, member, plan, body, bodyRevision, finals };
  const workspaceText = canonical(workspace);
  const [savedText, setSavedText] = useState(workspaceText);
  const dirty = workspaceText !== savedText || bodyDraftDirty;
  const returning = useRef(false);
  useEffect(() => {
    const leaving = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    const visibility = () => {
      if (document.hidden) returning.current = true;
      else if (returning.current) { returning.current = false; if (dirty) setMessage('작업 화면으로 돌아왔습니다. 저장하지 않은 변경은 현재 화면에만 있습니다. 기기에 저장한 뒤 종료하세요.'); }
    };
    window.addEventListener('beforeunload', leaving);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('beforeunload', leaving); document.removeEventListener('visibilitychange', visibility); };
  }, [dirty]);
  function movePanel(kind: 'setup' | 'work', next: string, target?: string) {
    if (kind === 'setup') setSetupPanel(next); else setWorkPanel(next);
    requestAnimationFrame(() => {
      if (kind === 'work' && next === 'member') { const details = document.querySelector<HTMLDetailsElement>('#work-member details'); if (details) details.open = true; }
      const element = document.querySelector<HTMLElement>(target ?? `#${kind}-${next}`);
      if (element instanceof HTMLDetailsElement) element.open = true;
      element?.scrollIntoView({ block: element?.matches('select,input') ? 'center':'start' });
      element?.focus({ preventScroll: true });
    });
  }
  const current = plan ? reviewIsCurrent(review, member, plan, bodyRevision) : false;
  const blockers = review?.findings.filter(f => f.blocking) ?? [];
  const alternativeSession = plan?.sessions.find(session => session.id === alternativeRequest?.sessionId);
  const needsSessionTiming = (alternativeRequest?.objective === 'shorten_session' || alternativeRequest?.objective === 'extend_aerobic') &&
    (!alternativeSession || !sessionTimingReady(alternativeSession,member.rehab));
  const output = finals.find(f => f.snapshot.id === shownFinal);
  function closeComparison() { setAlternativeRequest(null); setAlternatives(null); }
  const modifyMember = (next: Member) => {
    if (canonical(member.rehab)!==canonical(next.rehab)) {
      setPrevious(null);
      if (plan?.origin==='imported' && plan.sourceConfirmed) {
        setPlan(editPlan(plan,draft=>{draft.sourceConfirmed=false;draft.sourceComparedWithOrders=false;}));
        setMessage('재활 지시가 바뀌었습니다. 지시를 확인한 뒤 가져온 원문과 현재 회차를 다시 대조하세요.');
      }
    }
    setMember(next); closeComparison(); setProfessionalChecked(false);
  };
  const modifyBody = (next: BodyMeasurement | null) => { setBody(next); closeComparison(); setBodyRevision(v => v + 1); setProfessionalChecked(false); };
  const attempt = (action: () => void) => { setError(''); setMessage(''); try { action(); } catch (e) { setError(e instanceof Error ? e.message : '작업을 완료하지 못했습니다. 입력을 유지했으니 다시 시도하세요.'); } };
  function changePlan(update: (draft: Plan) => void) { if (plan) { setPlan(editPlan(plan, draft=>{
    update(draft);
    if (draft.origin==='imported' && (
      plan.sessions.length!==draft.sessions.length || draft.sessions.some((s,i)=>s.date!==plan.sessions[i]?.date) ||
      (member.rehab && (canonical(plan.sessions)!==canonical(draft.sessions) || draft.progression!==plan.progression))
    )) draft.sourceConfirmed=false;
  })); closeComparison(); setPrevious(null); setProfessionalChecked(false); } }
  function enterVisit() { onVisit(structuredClone({ member, body, bodyRevision })); }
  function chooseVisit() {
    if (canonical(member) !== canonical(blankMember()) || body || bodyDraftDirty || plan || finals.length || dirty) setSwitching(true);
    else enterVisit();
  }
  function begin(kind: 'new' | 'import') { setMode(kind); setStep('setup'); setError(''); }
  function compose(kind: 'generate' | 'manual' | 'read') {
    attempt(() => {
      let next: Plan;
      if (kind === 'read') { const imported = readPlanText(source, member, startDate, weeks); next = imported.plan; setNotices(imported.notices); }
      else { next = kind === 'generate' ? generatePlan(member, startDate, weeks) : emptyPlan(member, startDate, weeks); setNotices([]); }
      setPlan(next); setReview(null); setPrevious(null); setAlternativeRequest(null); setAlternatives(null); setSelectedId(next.sessions[0]?.id ?? ''); setProfessionalChecked(false); setWorkPanel('plan'); setStep('work');
    });
  }
  function navigateFinding(finding: Finding, field?: ExerciseField) {
    if (finding.sessionId) {
      if (alternativeRequest?.sessionId!==finding.sessionId) closeComparison();
      setSelectedId(finding.sessionId);
      setWorkPanel('plan');
      setFocusTarget({ date:finding.planField==='schedule', circuit:finding.planField==='circuit', sessionId: finding.sessionId, exerciseId: finding.exerciseId, field });
    } else if (finding.memberField) {
      const controls:Record<string,string>={
        experience:'#member-experience',activity:'#member-activity',equipment:'.equipment-editor',rehab:'.rehab-editor',
        restrictions:'select[aria-label="확인 상태 · 운동 제한"]',health:'select[aria-label="확인 상태 · 현재 증상·건강 확인"]',
        information:'select[aria-label="확인 상태 · 기본 정보·환경"]',availableWeekdays:'.weekday-editor',
      };
      const control=controls[finding.memberField];
      movePanel('work','member',control?'#work-member '+control:undefined);
    }
    else if (finding.planField === 'setup') { setStep('setup'); movePanel('setup', 'prepare'); }
    else movePanel('work', 'plan', finding.planField === 'source' ? '.source-review' : finding.planField === 'period' ? '.period-notes' : '.plan-editor');
  }
  function startAlternative(scope: AlternativeRequest['scope'], session: Session, exercise?: Exercise) {
    if (!plan) return;
    setAlternativeRequest({ scope, sessionId: session.id, exerciseId: exercise?.id, week: Math.floor(daysBetween(plan.startDate, session.date) / 7), reason: '', goal: goals[member.goal], objective: scope === 'exercise' ? 'replace_exercise' : scope === 'session' ? 'shorten_session' : 'reschedule_week', ...(scope === 'session' && sessionTimingReady(session,member.rehab) ? { targetMinutes: Math.max(1, Math.floor(sessionMinutes(session) * 0.75)) } : {}) }); setAlternatives(null);
    movePanel('work','plan','.alternative-panel');
  }
  function updateAlternative(patch: Partial<AlternativeRequest>) {
    if (!alternativeRequest) return;
    setAlternativeRequest({ ...alternativeRequest, ...patch });
    setAlternatives(null);
  }
  function selectAlternativeObjective(objective: AlternativeRequest['objective']) {
    const targetMinutes = objective === 'extend_aerobic' ? member.minutes ?? undefined
      : objective === 'shorten_session' && alternativeSession && sessionTimingReady(alternativeSession,member.rehab)
        ? Math.max(1, Math.floor(sessionMinutes(alternativeSession) * 0.75)) : undefined;
    updateAlternative({ objective, targetMinutes, keepVolume:undefined, minAerobicMinutes: undefined, maxAddedAerobicMinutes: undefined });
  }
  function runReview(next = plan) { if (next) { setReview(reviewPlan(member, next, bodyRevision)); setProfessionalChecked(false); setMessage('현재 회원 정보·선택 자료·계획으로 검토를 갱신했습니다.'); } }
  function finish() {
    attempt(() => {
      if (!plan || !professionalChecked) throw new Error('실행량·부하 결정·제한과 다음 확인 시점을 검토하세요.');
      const snapshot = finalizePlan(member, plan, review, confirmedBy, bodyRevision);
      setFinals(old => [...old, { snapshot, body: structuredClone(body) }]); setShownFinal(snapshot.id); setStep('output');
    });
  }
  function saveLocal() {
    attempt(() => {
      saveWorkspace(localStorage, workspace);
      setSavedText(workspaceText);
      setMessage('현재 초안·확정 이력·확인값을 이 브라우저에 저장했습니다. 작성 중인 TUG와 정정 이력도 포함합니다. 체성분 원본과 확인 전 체성분 입력은 제외합니다. 이후 수정은 다시 저장해야 합니다.');
    });
  }
  function restoreLocal() {
    attempt(() => {
      const saved = loadWorkspace(localStorage);
      if (!saved) throw new Error('이 브라우저에 저장된 작업이 없습니다.');
      const retained = new Map(saved.finals.map(item => [item.snapshot.id, item]));
      for (const item of finals) {
        const duplicate = retained.get(item.snapshot.id);
        if (duplicate && canonical(duplicate) !== canonical(item)) throw new Error('같은 확정본의 내용이 저장 자료와 다릅니다. 현재 작업을 유지하며 불러오기를 중단했습니다.');
        retained.set(item.snapshot.id, item);
      }
      const restoredFinals = [...retained.values()];
      // Earlier drafts have no evidence of a comparison after the last order change.
      // Reopen only the working copy. Never rewrite a historical approval.
      const draft=saved.plan;
      const reopen=draft?.origin==='imported' && saved.member.rehab && draft.sourceConfirmed && !draft.sourceComparedWithOrders;
      setMember(saved.member); setPlan(reopen ? editPlan(draft,p=>{p.sourceConfirmed=false;}) : draft); setBody(saved.body); setBodyRevision(saved.bodyRevision); setFinals(restoredFinals);
      setReview(null); setProfessionalChecked(false); setAlternativeRequest(null); setAlternatives(null); setPrevious(null); setSelectedId(''); setNotices([]);
      setShownFinal(restoredFinals.at(-1)?.snapshot.id ?? null); setWorkspaceEpoch(v => v + 1);
      setMode(saved.setup.mode); setSource(saved.setup.source); setStartDate(saved.setup.startDate); setWeeks(saved.setup.weeks);
      setStep(saved.plan ? 'work' : 'setup'); setWorkPanel('plan'); setSetupPanel('member');
      setSavedText(canonical(saved));
      setMessage(reopen?'이전 초안에 현재 재활 지시와의 대조 기록이 없습니다. 원문을 다시 대조하고 검토하세요.':'저장한 초안과 이전 확정본을 불러왔습니다. 현재 초안은 다시 검토한 뒤 확정하세요.');
    });
  }
  return <main className="studio">
    <header className="studio-header"><div className="studio-brand"><span className="brand-symbol" aria-hidden="true">↗</span><div><div className="brand-name">Exercise Plan Studio</div><div className="brand-caption">전문가와 함께 완성하는 운동계획</div></div></div><div className="header-tools"><span className="local-pill">로컬 작업 · 원본 미보관</span><a href="/?legacy=1" target="_blank" rel="noreferrer">기존 유산소 검사기</a>{finals.length > 0 && <button onClick={() => { setShownFinal(finals.at(-1)!.snapshot.id); setStep('output'); }}>확정본 {finals.length}</button>}</div></header>
    <div className="studio-content">
      <div className="studio-intro"><div><span className="eyebrow">CASE → PLAN → REVIEW</span><h1>{step === 'start' ? '회원의 상황에서 시작하는 계획' : step === 'setup' ? '확인한 정보가 계획의 기준이 됩니다' : step === 'output' ? '회원에게 전달할 계획' : '계획을 다듬고, 함께 검토하세요'}</h1><p>{step === 'start' ? '케이스를 바탕으로 만들거나, 이미 있는 계획을 가져와 비교·편집하세요.' : '한 계획의 일정·실행량·확인 상태를 연결합니다.'}</p></div><span className="muted">전문가 검토용 · 로컬 구성 규칙</span></div>
      <nav className="flow-steps" aria-label="계획 작성 단계">{([['start', '시작'], ['setup', '케이스·정보 확인'], ['work', '계획·대안·검토'], ['output', '회원용 확정본']] as const).map(([key, label], index) => <button key={key} aria-current={step === key ? 'step' : undefined} disabled={(key === 'work' && !plan) || (key === 'output' && !finals.length)} onClick={() => { setStep(key); setError(''); }}><span className="step-number">{index + 1}</span>{label}</button>)}</nav>
      {error && <p role="alert" className="studio-notice error">{error}</p>}{message && <p role="status" className="studio-notice">{message}</p>}
      {step === 'start' && <><div className="start-paths"><button className="start-card" onClick={() => begin('new')}><span className="path-icon">＋</span><strong>케이스로 계획 만들기</strong><p>목표, 시간, 장비와 확인한 제한을 바탕으로 편집 가능한 초안을 만듭니다.</p><span className="arrow">→</span></button><button className="start-card" onClick={() => begin('import')}><span className="path-icon">≡</span><strong>기존 계획 검토하기</strong><p>원문을 대조하고 빠진 정보를 채워, 실제로 실행할 계획으로 다듬습니다.</p><span className="arrow">→</span></button><button className="start-card" onClick={chooseVisit}><span className="path-icon">◎</span><strong>1회 상담·실천 안내</strong><p>오늘의 질문을 확인하고 함께 고른 행동이나 더 확인할 내용을 안내문으로 전달합니다.</p><span className="arrow">→</span></button></div>{switching && <section className="studio-panel" aria-label="상담 전환 확인"><h2>현재 방문자의 상담으로 전환</h2><p>현재 회원 정보·건강 제한과 확인된 측정값을 상담에 가져옵니다. 현재 계획 화면을 닫으므로 보관하려는 계획과 확정본은 먼저 저장하세요. 작성 중인 TUG와 정정 이력도 가져옵니다. 체성분 원본과 확인 전 체성분 입력은 제외합니다. 저장한 기간 계획은 유지됩니다.</p><div className="button-row"><button onClick={() => setSwitching(false)}>계획 화면 유지</button><button onClick={saveLocal}>현재 계획 먼저 저장</button><button onClick={enterVisit}>같은 방문자의 상담 시작</button></div></section>}<div className="scope-note">성인의 체력·체성분 관리·근력·근비대 목표, 담당자가 확인한 재활 허용 범위의 구성을 지원합니다. 생성값은 검토할 시작 옵션이며 회원의 능력이나 임상 안전성을 인증하지 않습니다.</div></>}
      {step === 'setup' && <PanelNavigation kind="setup" active={setupPanel} onChange={next => movePanel('setup', next)} items={[["member", "회원 정보"], ["prepare", "계획 준비"], ["body", "선택 자료"]]} />}
      <div hidden={step !== 'setup'} className="setup-grid"><section id="setup-member" tabIndex={-1} data-active={setupPanel === 'member'} className="studio-panel setup-task"><span className="eyebrow">01 · CASE INFORMATION</span><h2>케이스와 회원 정보</h2>{step === 'setup' && <MemberEditor member={member} onChange={modifyMember} />}<button className="compact-only primary" onClick={() => movePanel('setup', 'prepare')}>계획 준비로 이동</button></section><div className="setup-secondary"><section id="setup-prepare" tabIndex={-1} data-active={setupPanel === 'prepare'} className="studio-panel setup-task"><span className="eyebrow">02 · PLAN SETTINGS</span><h2>계획 준비</h2><div className="field-pair"><Field label="계획 시작일" type="date" value={startDate} onChange={setStartDate} /><Field label="계획 기간 (주)" type="number" min={1} max={8} value={weeks} onChange={v => setWeeks(Number(v))} /></div>
        <p className="muted">1~8주를 하나의 일정으로 구성합니다. 가까운 세션의 반응을 확인한 뒤 다음 구간을 편집하세요.</p>
        {mode === 'import' && <><label className="studio-field"><span>기존 계획 원문</span><textarea aria-label="기존 계획 원문" value={source} maxLength={12000} onChange={e => setSource(e.target.value)} placeholder={'2026-12-14\n맨몸 스쿼트 2세트 8회; 휴식 60초\n걷기 15분; 휴식 0초'} /></label><p className="muted">날짜는 YYYY-MM-DD, 운동은 한 줄씩 읽습니다. 세트·회·분·휴식 초 등 명시 표기를 읽는 로컬 도구이며 AI 추출이 아닙니다. 주당 반복이나 모호한 강도는 추정하지 않습니다. 다른 형식은 직접 편집으로 복구할 수 있습니다.</p></>}
        <div className="setup-footer"><button onClick={() => compose('manual')}>직접 계획 작성</button><button className="primary" onClick={() => compose(mode === 'new' ? 'generate' : 'read')}>{mode === 'new' ? '초안 구성하기' : '원문 읽고 확인하기'}</button></div>{plan && <p className="muted">새로 구성하면 현재 초안을 교체합니다. 이전 확정본은 유지됩니다.</p>}
        <div className="scope-note">미확인 정보는 검토 의견으로 남고, 필요한 확인이 끝나기 전에는 확정할 수 없습니다. 재활 단계·허가·중량을 진단명이나 체성분으로 추정하지 않습니다.</div></section>
        <section id="setup-body" tabIndex={-1} data-active={setupPanel === 'body'} className="studio-panel setup-task body-panel"><h2>체성분 자료 <small>선택</small></h2><BodyInput key={workspaceEpoch} value={body} onChange={modifyBody} onDraftChange={setBodyDraftDirty} onInvalidate={() => { setBodyRevision(v => v + 1); setProfessionalChecked(false); }} /></section></div></div>
      {step === 'work' && <PanelNavigation kind="work" active={workPanel} onChange={next => movePanel('work', next)} items={[["member", "회원 정보"], ["plan", "계획·대안"], ["review", "검토·확정"]]} />}
      {plan && <div hidden={step !== 'work'} className="studio-workspace"><aside id="work-member" tabIndex={-1} data-active={workPanel === 'member'} className="member-sidebar work-task"><span className="eyebrow">CASE CONTEXT</span><h3>{goals[member.goal]}</h3><dl className="member-summary"><div><dt>가능 횟수</dt><dd>주 {member.daysPerWeek ?? '?'}회</dd></div><div><dt>회당 시간</dt><dd>{member.minutes ?? '?'}분</dd></div></dl><p className="muted">{member.inventory ? member.inventory.places.map(p=>p.name+' '+p.items.length+'종').join(' · ') : member.equipment.join(' · ') || '장비 확인 필요'}</p><details style={{ marginTop: 20 }}><summary>회원 정보 확인·수정</summary>{step === 'work' && <MemberEditor member={member} onChange={modifyMember} />}</details><details style={{ marginTop: 20 }}><summary>체성분 확인값 {body ? '있음' : '없음'}</summary>{body ? <p className="muted">{body.measuredOn} · {body.values.map(v => `${v.metric} ${v.value}${v.unit}`).join(', ')}. 기기: {body.device || '미확인'} · 측정 조건·다음 비교 참고: {body.conditions || '미확인 — 비교 전 확인 필요'}. 근력·통증·재활 단계 판단에는 사용하지 않습니다.</p> : <p className="muted">선택 입력 없이 계속 진행할 수 있습니다.</p>}<button onClick={() => { setStep('setup'); setSetupPanel('body'); }}>자료 확인·수정</button></details><p className="scope-note">정보나 계획을 바꾸면 다시 검토해야 합니다. 확정본은 당시 상태로 보존됩니다.</p></aside>
        <div id="work-plan" tabIndex={-1} data-active={workPanel === 'plan'} className="work-task">{plan.origin === 'imported' && <section className="source-review" tabIndex={-1}><h3>이렇게 읽었어요</h3><pre>{plan.sourceText}</pre>{notices.map((text, i) => <p key={i} className="muted">{text}</p>)}<label className="check-line"><input type="checkbox" checked={plan.sourceConfirmed} onChange={e => changePlan(p => { p.sourceConfirmed = e.target.checked; p.sourceComparedWithOrders = !!member.rehab && e.target.checked; })} />원문과 일정·항목·수치·단위{member.rehab?' 및 현재 재활 지시':''}를 대조하고 누락을 수정했습니다</label></section>}
          <PlanEditor key={`${plan.id}-${workspaceEpoch}`} plan={plan} member={member} rehab={member.rehab !== null || member.goal === 'rehab' || plan.goal === 'rehab'} selectedId={selectedId} focusTarget={focusTarget} onFocusHandled={() => setFocusTarget(null)} onSelect={id=>{ if(!id || id!==alternativeRequest?.sessionId) closeComparison(); setSelectedId(id); }} onEdit={changePlan} onAlternative={startAlternative} />
          {alternativeRequest && <section className="alternative-panel" tabIndex={-1} aria-label="대안 비교">
            <div className="section-top">
              <h3>{({ exercise: '운동', session: '세션', week: '주간 구성' })[alternativeRequest.scope]} 대안 비교</h3>
              <button onClick={() => { setAlternativeRequest(null); setAlternatives(null); }}>닫기</button>
            </div>
            <label className="studio-field">
              <span>자동 대안 기준</span>
              <select aria-label="자동 대안 기준" value={alternativeRequest.objective}
                onChange={e => selectAlternativeObjective(e.target.value as AlternativeRequest['objective'])}>
                {alternativeRequest.scope === 'exercise' && <option value="replace_exercise">같은 움직임 목적의 운동으로 교체</option>}
                {alternativeRequest.scope === 'session' && <option value="shorten_session">운동 종류와 휴식 간격을 지키며 단축</option>}
                {alternativeRequest.scope === 'session' && !member.rehab && member.goal !== 'rehab' && <option value="extend_aerobic">기존 유산소로 상한에 가까운 대안</option>}
                {alternativeRequest.scope === 'week' && <option value="reschedule_week">주 안의 간격과 실행량을 유지하며 날짜 이동</option>}
                <option value="manual">다른 요청 — 직접 편집</option>
              </select>
            </label>
            {alternativeRequest.objective === 'replace_exercise' && <label className="studio-field">
              <span>바꿀 장비 (선택)</span>
              <select aria-label="바꿀 장비 (선택)" value={alternativeRequest.targetEquipment ?? ''}
                onChange={e => updateAlternative({ targetEquipment: e.target.value || undefined })}>
                <option value="">확인된 장비 모두</option>
                {[...new Set(['맨몸', ...sessionEnvironment(member,plan.sessions.find(s=>s.id===alternativeRequest.sessionId) ?? {date:''}).equipment])].map(item => <option key={item}>{item}</option>)}
              </select>
            </label>}
            {alternativeRequest.objective === 'shorten_session' && <>
              <label className="studio-field"><span>단축할 때 유지할 분량</span>
                <select aria-label="단축할 때 유지할 분량" value={alternativeRequest.keepVolume ?? ''} onChange={e=>updateAlternative({
                  keepVolume:e.target.value==='sets'?'sets':e.target.value==='aerobic'?'aerobic':undefined
                })}>
                  <option value="">가능한 방식 비교</option>
                  <option value="sets">저항운동 세트 유지</option>
                  <option value="aerobic">유산소 시간 유지</option>
                </select>
              </label>
              <div className="field-pair">
              <Field label="단축 후 목표 시간 (분 이하)" type="number" min={1} max={240} value={alternativeRequest.targetMinutes ?? null}
                onChange={value => updateAlternative({ targetMinutes: value === '' ? 0 : Number(value) })} />
              <Field label="유지할 유산소 시간 (분 이상, 선택)" type="number" min={1} max={240} value={alternativeRequest.minAerobicMinutes ?? null}
                onChange={value => updateAlternative({ minAerobicMinutes: value === '' ? undefined : Number(value) })} />
              </div>
              <p className="muted">두 방식이 모두 어려우면 함께 줄인 안을 찾습니다. 한쪽 유지를 선택하면 그 분량을 줄이지 않습니다. 설명에 분·세트 수가 적힌 운동은 직접 편집하세요.</p>
              {plan.origin==='imported' && <p className="muted">원문 대조 후 단축할 수 있습니다. 적용 후 변경된 분량을 다시 확인하세요.</p>}
            </>}
            {alternativeRequest.objective === 'extend_aerobic' && <>
              <p className="muted">기본 걷기 또는 고정식 자전거가 유산소 운동으로 하나만 있는 회차에 적용합니다. 목표 시간과 회당 가능 시간 중 더 짧은 값을 상한으로 사용합니다. 원문이나 별도 수행·진행 조건이 있으면 직접 편집하세요.</p>
              <div className="field-pair">
                <Field label="대안 목표 시간 (분 이하)" type="number" min={1} max={member.minutes ?? 240} step="any" value={alternativeRequest.targetMinutes ?? null}
                  onChange={value => updateAlternative({ targetMinutes: value === '' ? undefined : Number(value) })} />
                <Field label="최대 추가 유산소 시간 (분)" type="number" min={1} max={240} value={alternativeRequest.maxAddedAerobicMinutes ?? null}
                  onChange={value => updateAlternative({ maxAddedAerobicMinutes: value === '' ? undefined : Number(value) })} />
              </div>
            </>}
            {alternativeRequest.objective === 'reschedule_week' && <>
              <Field label="옮길 첫 운동일" type="date" value={alternativeRequest.targetFirstDate ?? null}
                onChange={value => updateAlternative({ targetFirstDate: value || undefined })} />
              <p className="muted">같은 7일 구간에서 모든 날짜를 함께 옮깁니다. 날짜를 비우면 {member.availableWeekdays?'가능한 요일에 맞는 이동안을':'하루 앞이나 뒤를'} 비교합니다.</p>
            </>}
            <p className="muted">자동 비교는 선택한 기준에 적용됩니다. 자유롭게 적은 추가 조건과 목표 달성은 전문가가 확인하세요.</p>
            <Field label="바꾸려는 이유" value={alternativeRequest.reason} onChange={reason => updateAlternative({ reason })} />
            <Field label="유지할 목표" value={alternativeRequest.goal} onChange={goal => updateAlternative({ goal })} />
            {needsSessionTiming && <p className="studio-notice">이 세션의 운동량과 휴식을 먼저 확인해야 시간을 비교할 수 있습니다.</p>}
            <button onClick={() => attempt(() => { setAlternatives(proposeAlternatives(member, plan, alternativeRequest, bodyRevision));movePanel('work','plan','.alternative-results'); })}
              disabled={needsSessionTiming || !alternativeRequest.reason.trim() || !alternativeRequest.goal.trim() ||
                (alternativeRequest.objective === 'extend_aerobic' && !alternativeRequest.maxAddedAerobicMinutes)}>대안 찾기</button>
            {alternatives && <div className="alternative-results" tabIndex={-1}>
              <h4 aria-live="polite">비교 가능한 대안 {alternatives.length}개 · {alternativeRequest.reason}</h4>
              {alternativeRequest.objective==='shorten_session' && alternatives.length>1 && <nav className="compare-jump" aria-label="단축 방식별 결과로 이동">
                {alternatives.map((option,i)=>{
                  const target=option.plan.sessions.find(s=>s.id===alternativeRequest.sessionId)!;
                  const amount=totals([target]);
                  return <button key={option.id} onClick={()=>movePanel('work','plan','#choice-'+i)}>
                    <strong>{option.title}</strong>
                    <span>약 {+amount.minutes.toFixed(2)}분 · 저항 {amount.sets}세트 · 유산소 {+amount.aerobicMinutes.toFixed(2)}분</span>
                  </button>;
                })}
              </nav>}
            {alternatives.length === 0 && <p className="studio-notice">현재 조건에서 후보가 없습니다. {alternativeObstacle(member,plan,alternativeRequest) ||
              ((!member.rehab && member.goal!=='rehab' && member.trainingProfile?.familiarOnly && alternativeRequest.scope==='exercise' ? '저항운동은 확인 목록에서 같은 목적의 다른 동작을 찾습니다. ' : '')+'장비·허용 범위·시간 충돌을 확인하거나 해당 세션을 직접 편집하세요.')}</p>}
            {alternatives.map((option,i) => <article key={option.id} id={'choice-'+i} tabIndex={-1} className="alternative-card"><h3>{option.title}</h3>
              <AlternativeImpact member={member} plan={plan} option={option}/>
              <p><strong>요청 목표 · 이행 확인 필요</strong> · {option.requestedGoal}</p><p><strong>실제로 유지한 항목</strong> · {option.preserved}</p><p><strong>바뀌는 점</strong>{option.scope==='week' || member.rehab && option.scope==='exercise'?<span className="order-changes">{option.changed}</span>:' · '+option.changed}</p><p><strong>확인할 점</strong> · {option.tradeoff}</p><button className="primary" onClick={() => attempt(() => { const next = applyAlternative(member, plan, option, bodyRevision); setPrevious(plan); setPlan(next); setAlternatives(null); setAlternativeRequest(null); runReview(next); })}>이 대안 적용·재검토</button></article>)}
            </div>}
          </section>}
          {previous && <button style={{ marginTop: 16 }} onClick={() => attempt(() => { const next = restorePlan(plan, previous); closeComparison(); setPrevious(null); setPlan(next); runReview(next); })}>대안 적용 전으로 되돌리고 재검토</button>}
        </div><aside id="work-review" tabIndex={-1} data-active={workPanel === 'review'} className="review-sidebar work-task"><span className="eyebrow">REVIEW & CONFIRM</span><h2>검토 의견</h2><span className={`review-status ${current ? 'current' : ''}`}>{current ? '현재 버전 검토 완료' : review ? '평가 갱신 필요 · 이전 결과' : '초안 · 검토 전'}</span><button className="primary" onClick={() => attempt(() => runReview())}>현재 계획 재검토</button><p className="muted">명시 조건과 실행 정보 검사입니다. 추천 품질·임상 안전성의 합격 판정이 아닙니다.</p>
          <RehabChanges finals={finals} plan={plan} member={member}/>
          {review && <><p className="muted">{review.policyVersion} · {new Date(review.reviewedAt).toLocaleString('ko-KR')}</p>
            <ReviewFindings findings={review.findings} plan={plan} onNavigate={navigateFinding} /></>}
          <div className="confirmation-form"><h3>전문가 확정</h3><Field label="계획 확인자" value={confirmedBy} onChange={setConfirmedBy} /><label className="check-line"><input type="checkbox" checked={professionalChecked} onChange={e => setProfessionalChecked(e.target.checked)} />실행량·제한·부하 결정 방법과 다음 확인 시점을 검토했습니다</label><button className="primary" style={{ marginTop: 15 }} disabled={!current || blockers.length > 0 || !professionalChecked || !confirmedBy.trim()} onClick={finish}>회원용 계획 확정</button><p className="muted">{!current ? '현재 버전의 검토가 필요합니다.' : blockers.length ? `해결할 필수 항목 ${blockers.length}개가 남았습니다.` : '전문가 확인 후 당시 계획을 별도 확정본으로 보존합니다.'}</p></div>
        </aside></div>}
      {step === 'output' && output && <><div className="saved-versions no-print">{finals.map((item, i) => <button key={item.snapshot.id} aria-pressed={item.snapshot.id === shownFinal} onClick={() => setShownFinal(item.snapshot.id)}>확정본 {i + 1} · v{item.snapshot.plan.revision}</button>)}<button onClick={() => { setStep(plan ? 'work' : 'setup'); setWorkPanel('plan'); setSetupPanel('prepare'); setMessage('기존 확정본은 유지됩니다. 현재 초안을 수정하거나 새로 구성한 뒤 다시 검토·확정하세요.'); }}>{plan ? '초안 이어서 편집' : '새 초안 준비하기'}</button><HandoutActions key={output.snapshot.id} prepare={async signal=>(await import('./handoutPdf')).preparePlanPdf(output.snapshot,output.body,finals.indexOf(output)+1,signal)}/></div><article className="member-output"><HandoutContent document={projectPlan(output.snapshot,output.body,finals.indexOf(output)+1)} caption="회원용 운동계획서"/></article></>}
      {step !== 'start' && <div className="save-state no-print"><span>{bodyDraftDirty ? '체성분 자료에 확인 전 입력이 있습니다. 체성분 원본·확인 전 입력은 작업 저장에 포함되지 않습니다.' : dirty ? '저장하지 않은 변경이 있습니다' : '현재 초안·확인값은 저장 이후 변경 없음'}</span><button onClick={saveLocal}>작업 저장</button></div>}
      <footer className="studio-footer no-print"><div><p>기본은 메모리 작업입니다. 기기·브라우저 간 자동 동기화는 지원하지 않습니다. 저장을 누르면 회원 정보·계획·확정 이력·확인값을 이 브라우저에 보관합니다. 작성 중인 TUG와 정정 이력도 저장합니다. 체성분 원본과 확인 전 체성분 입력은 제외합니다.</p><p>공용 기기에서는 저장하지 마세요. 불러오기는 현재 초안을 저장본으로 교체하며, 저장 데이터는 브라우저의 이 사이트 데이터 삭제로 제거할 수 있습니다.</p></div><div className="button-row"><button onClick={saveLocal}>이 기기에 작업 저장</button><button onClick={restoreLocal}>저장한 작업 불러오기</button></div></footer>
    </div>
  </main>;
}

function PanelNavigation({ kind, active, items, onChange }: { kind: string; active: string; items: [string, string][]; onChange: (value: string) => void }) {
  return <nav className="task-navigation compact-only no-print" aria-label={kind === 'setup' ? '정보 입력 이동' : '작업 패널 이동'}>{items.map(([id, label]) => <button key={id} aria-controls={`${kind}-${id}`} aria-current={active === id ? 'true' : undefined} onClick={() => onChange(id)}>{label}</button>)}</nav>;
}

function ReviewFindings({ findings, plan, onNavigate }: {
  findings: Finding[]; plan: Plan; onNavigate: (finding: Finding, field?: ExerciseField) => void;
}) {
  const sessions = new Map([...plan.sessions].sort((a, b) => a.date.localeCompare(b.date))
    .map((session, index) => [session.id, { session, round: index + 1 }]));
  return <ul className="review-findings">{findings.map(finding => {
    const entry = finding.sessionId ? sessions.get(finding.sessionId) : undefined;
    const session = entry?.session;
    const index = session?.exercises.findIndex(exercise => exercise.id === finding.exerciseId) ?? -1;
    const exercise = session?.exercises[index];
    const name = exercise?.name.trim() || '이름 미확인 운동';
    const date = session?.date || '날짜 미확인';
    const fieldLabel=(field:ExerciseField)=>{
      const type=exercise && sideOf(exercise);
      if(type && facility(type)){
        if(field==='position') return ranges[type];
        if(field==='motion'||field==='rest'||field==='transition') return timeLabel(type,field);
      }
      if (type && suspension(type)) {
        if (field==='position') return ranges[type];
        if (field==='support') return '서스펜션 전용 고정점';
        if (field==='both') return '세트·반복·유지 시간';
        if (field==='rest'||field==='transition') return timeLabel(type,field);
      }
      if (type && impact(type)) {
        if (field==='position') return ranges[type];
        if (field==='motion' || field==='rest' || field==='transition') return timeLabel(type,field);
        if (field==='both') return '세트·반복·'+pauseLabel(type);
      }
      return EXERCISE_FIELD_LABELS[field];
    };
    const fields = exercise ? (finding.exerciseFields ?? []).filter(field => {
      if (Object.hasOwn(TOOL_LABELS, field)) return toolKeys(exercise.equipment).some(k => k === field);
      if (field === 'sets' || field === 'reps') return exercise.kind === 'resistance';
      return field !== 'minutes' || exercise.kind !== 'resistance';
    }) : [];
    return <li key={finding.id}>
      <span className="finding-type">{findingLabels[finding.status]}{finding.blocking ? ' · 확정 전 해결' : ''}</span>
      {exercise && <div className="finding-exercise"><strong>{name}</strong><span>{date} · {entry?.round}회차 · {index + 1}번 운동</span></div>}
      <p><strong>{finding.title}</strong></p>
      {finding.detail && <p>{finding.detail}</p>}
      {fields.length > 0 ? <div className="finding-fields">{fields.map(field =>
        <button key={field} type="button" onClick={() => onNavigate(finding, field)}
          aria-label={`${date} ${entry?.round}회차 ${index + 1}번 운동 ${name} ${fieldLabel(field)} 수정`}>
          {fieldLabel(field)}
        </button>
      )}</div> : (session || (!finding.sessionId && finding.blocking)) && <button onClick={() => onNavigate(finding)}>
        {finding.planField==='schedule' && session ? date+' 날짜 수정' : finding.planField==='circuit' ? '그룹 순환표 수정' : exercise ? '해당 운동 보기' : session ? '해당 세션 보기' : finding.memberField==='restrictions'?'운동 제한 확인하기':finding.memberField==='activity'?'최근 활동 확인하기':finding.memberField==='experience'?'운동 경험 확인하기': finding.memberField ? '회원 조건 확인하기' : '계획 항목 확인하기'}
      </button>}
    </li>;
  })}</ul>;
}
