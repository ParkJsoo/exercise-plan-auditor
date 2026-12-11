import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  checkText, fetchCases, fetchRules, replay,
  type Audit, type DemoCase, type Finding, type RuleDefinition, type Span,
} from "./api";
import { duration, HighlightedText, statuses } from "./presentation";
import { Findings } from "./results";

type Draft = { constraint_text: string; plan_text: string };
type InputMode = "example" | "text";
type Phase = "idle" | "running" | "completed" | "cancelled" | "failed";
type CaseStatus = "loading" | "ready" | "failed";

const maxPlanLength = 3500;
const maxConstraintLength = 1500;

const findingPriority: Record<Finding["status"], number> = {
  violation: 0, insufficient: 1, satisfied: 2, not_applicable: 3,
};

export function App() {
  const [inputMode, setInputMode] = useState<InputMode>("example");
  const [cases, setCases] = useState<DemoCase[]>([]);
  const [definitions, setDefinitions] = useState<Map<string, RuleDefinition>>(new Map());
  const [caseStatus, setCaseStatus] = useState<CaseStatus>("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selected, setSelected] = useState<DemoCase | null>(null);
  const [textDraft, setTextDraft] = useState<Draft>({ constraint_text: "", plan_text: "" });
  const [auditedText, setAuditedText] = useState<Draft | null>(null);
  const [exampleAudit, setExampleAudit] = useState<Audit | null>(null);
  const [textAudit, setTextAudit] = useState<Audit | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [feedbackFocus, setFeedbackFocus] = useState<"result" | "error" | "plan" | null>(null);
  const [openRule, setOpenRule] = useState<string | null>(null);
  const [filter, setFilter] = useState<Finding["status"] | null>(null);
  const [focusedEvidence, setFocusedEvidence] = useState<Span | null>(null);
  const request = useRef<AbortController | null>(null);
  const caseSelect = useRef<HTMLSelectElement>(null);
  const planInput = useRef<HTMLTextAreaElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const constraintSource = useRef<HTMLDivElement>(null);
  const planSource = useRef<HTMLDivElement>(null);
  const evidenceTrigger = useRef<HTMLButtonElement | null>(null);
  const live = inputMode === "text";
  const audit = live ? textAudit : exampleAudit;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCases(controller.signal), fetchRules(controller.signal)])
      .then(([list, ruleSets]) => {
        if (controller.signal.aborted) return;
        setCases(list);
        setDefinitions(new Map(ruleSets[0]?.rules.map((item) => [item.id, item])));
        setSelected(list[0] ?? null);
        setCaseStatus("ready");
      })
      .catch(() => { if (!controller.signal.aborted) setCaseStatus("failed"); });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  useEffect(() => {
    if (loadAttempt > 0 && caseStatus === "ready") caseSelect.current?.focus();
  }, [caseStatus, loadAttempt]);

  useEffect(() => {
    if (!feedbackFocus) return;
    const target = { result: resultsHeading, error: errorNotice, plan: planInput }[feedbackFocus];
    target.current?.focus();
    setFeedbackFocus(null);
  }, [feedbackFocus]);

  useEffect(() => {
    if (!focusedEvidence) return;
    const panel = (focusedEvidence.source_id === "constraint_text" ? constraintSource : planSource).current;
    const mark = panel?.querySelector<HTMLElement>(
      `mark[data-start="${focusedEvidence.start}"][data-end="${focusedEvidence.end}"]`,
    );
    const target = mark ?? panel;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  }, [focusedEvidence]);

  function clearEvidence() {
    evidenceTrigger.current = null;
    setFocusedEvidence(null);
  }

  function resetRun(nextPhase: Phase = "idle") {
    request.current?.abort();
    request.current = null;
    setPhase(nextPhase);
    setError("");
    setFeedbackFocus(null);
    setOpenRule(null);
    setFilter(null);
    clearEvidence();
  }

  function selectCase(item: DemoCase) {
    resetRun();
    setExampleAudit(null);
    setSelected(item);
  }

  function selectMode(mode: InputMode) {
    const nextAudit = mode === "text" ? textAudit : exampleAudit;
    resetRun(nextAudit ? "completed" : "idle");
    setInputMode(mode);
  }

  async function run(execute: (signal: AbortSignal) => Promise<Audit>, submittedText?: Draft) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPhase("running");
    clearEvidence();
    try {
      const next = await execute(controller.signal);
      if (request.current !== controller) return;
      clearEvidence();
      if (submittedText) {
        setTextAudit(next);
        setAuditedText(submittedText);
      } else {
        setExampleAudit(next);
      }
      setPhase("completed");
      setFilter(null);
      const findings = next.result?.findings;
      setOpenRule(findings?.find((item) => item.status === "violation")?.rule_id
        ?? findings?.find((item) => item.status === "insufficient")?.rule_id ?? null);
      if (submittedText) setFeedbackFocus(next.result ? "result" : "error");
    } catch (failure) {
      if (request.current !== controller) return;
      setPhase("failed");
      setError(failure instanceof Error ? failure.message : "검사를 완료할 수 없습니다.");
      if (submittedText) setFeedbackFocus("error");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function runReplay() {
    if (!selected) return;
    const { case_id, fixture_id, scope, constraint_text, plan_text } = selected;
    void run((signal) => replay({
      case_id, fixture_id, scope, constraint_text, plan_text,
    }, signal));
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPhase("cancelled");
  }

  function runText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running || !canRunText) return;
    void run((signal) => checkText(textDraft, signal), textDraft);
  }

  function jumpToSource(span: Span, trigger: HTMLButtonElement) {
    evidenceTrigger.current = trigger;
    setFocusedEvidence({ ...span });
  }

  function returnToFinding() {
    const trigger = evidenceTrigger.current;
    clearEvidence();
    const target = trigger?.isConnected && !trigger.closest("[hidden]") ? trigger : resultsHeading.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }

  const result = audit?.result;
  const selectedFinding = result?.findings.find((finding) => finding.rule_id === openRule);
  const counts = { violation: 0, insufficient: 0, satisfied: 0, not_applicable: 0 };
  for (const finding of result?.findings ?? []) counts[finding.status]++;
  const findings = (result?.findings ?? [])
    .filter((finding) => filter === null || finding.status === filter)
    .sort((a, b) => findingPriority[a.status] - findingPriority[b.status]);
  const running = phase === "running";
  const planLength = [...textDraft.plan_text].length;
  const constraintLength = [...textDraft.constraint_text].length;
  const canRunText = Boolean(textDraft.plan_text.trim()) &&
    planLength <= maxPlanLength && constraintLength <= maxConstraintLength;
  const dirty = live && auditedText !== null && (
    auditedText.plan_text !== textDraft.plan_text || auditedText.constraint_text !== textDraft.constraint_text
  );
  const isPrevious = Boolean(result) && (running || phase === "cancelled" || phase === "failed" || dirty);
  const statusText = running ? "검사 중" : phase === "cancelled" ? (live ? "결과 대기 중단됨" : "검사 취소됨") :
    phase === "failed" ? "요청 실패" : dirty ? "입력이 변경되었습니다" : phase === "completed" ?
      (result ? `검사 완료 · 위반 ${counts.violation}건 · 정보 부족 ${counts.insufficient}건` :
        audit?.pipeline_status === "parse_failed" ? "추출 실패 · 판정 미실행" : "판정 미실행") : "";
  const casesPlaceholder = caseStatus === "loading" ? "예제 불러오는 중…" :
    caseStatus === "failed" ? "불러오기 실패" : "사용 가능한 예제가 없습니다";
  const detail = error || (phase === "completed" ? audit?.detail : null);

  return <main className="workspace">
      <header className="toolbar">
        <div>
          <h1>운동계획 검증기</h1>
          <p>운동계획을 검사하고, 판정 이유를 원문에서 확인하세요.</p>
        </div>
        <span className="context-label">오프라인</span>
      </header>

      <fieldset className="input-mode">
        <legend className="visually-hidden">검사할 계획</legend>
        <label><input type="radio" name="audit-input-mode" checked={!live} onChange={() => selectMode("example")} />
          <span>예제로 검사</span></label>
        <label><input type="radio" name="audit-input-mode" checked={live} onChange={() => selectMode("text")} />
          <span>내 계획 검사</span></label>
      </fieldset>
      {live ? <form className="text-controls" onSubmit={runText}>
        <p className="text-help">입력은 이 기기의 AI 모델에서 처리합니다.</p>
        <div className="text-field">
          <label htmlFor="live-plan">운동계획 <span>(필수)</span></label>
          <textarea id="live-plan" ref={planInput} required value={textDraft.plan_text} disabled={running}
            aria-describedby="live-plan-length" aria-invalid={planLength > maxPlanLength}
            placeholder="예: 주 3회 걷기. 준비 5분, 본운동 20분, 정리 5분."
            onChange={(event) => setTextDraft({ ...textDraft, plan_text: event.target.value })} />
          <p id="live-plan-length" data-over-limit={planLength > maxPlanLength}>
            {planLength.toLocaleString("ko-KR")} / 3,500자{planLength > maxPlanLength && " · 글자 수 초과"}
          </p>
        </div>
        <div className="text-field">
          <label htmlFor="live-conditions">이용 조건 <span>(선택)</span></label>
          <textarea id="live-conditions" value={textDraft.constraint_text} disabled={running}
            aria-describedby="live-conditions-length" aria-invalid={constraintLength > maxConstraintLength}
            placeholder="예: 매회 전체 시간은 25분 이내로 한다."
            onChange={(event) => setTextDraft({ ...textDraft, constraint_text: event.target.value })} />
          <p id="live-conditions-length" data-over-limit={constraintLength > maxConstraintLength}>
            {constraintLength.toLocaleString("ko-KR")} / 1,500자{constraintLength > maxConstraintLength && " · 글자 수 초과"}
          </p>
        </div>
        <button className="primary case-run" type={running ? "button" : "submit"}
          disabled={!running && !canRunText} onClick={running ? (event) => {
            event.preventDefault();
            cancel();
          } : undefined}>
          {running ? "결과 기다리기 중단" : "검사 실행"}
        </button>
      </form> : <div className="case-controls">
        <label className="case-field" htmlFor="audit-case">
          <span>예제 선택</span>
          <select ref={caseSelect} id="audit-case" value={selected?.case_id ?? ""} disabled={cases.length === 0}
            onChange={(event) => {
              const item = cases.find((option) => option.case_id === event.target.value);
              if (item && item.case_id !== selected?.case_id) selectCase(item);
            }}>
            {cases.length === 0 && <option value="">{casesPlaceholder}</option>}
            {cases.map((item) => <option key={item.case_id} value={item.case_id}>{item.title}</option>)}
          </select>
        </label>
        <button className="primary case-run" type="button" disabled={!running && !selected}
          onClick={() => running ? cancel() : runReplay()}>{running ? "검사 취소" : "검사 실행"}</button>
      </div>}
      {!live && caseStatus === "failed" && <div className="notice load-notice">
        <p role="alert">예제를 불러오지 못했습니다. 로컬 API에 연결되어 있는지 확인하세요.</p>
        <button type="button" className="secondary" onClick={() => {
          setCaseStatus("loading");
          setLoadAttempt((value) => value + 1);
        }}>다시 불러오기</button>
      </div>}
      <div className="run-info">
        <span className={`run-status phase-${phase}`} role="status"
          data-unrun={phase === "completed" && !result}>{statusText}</span>
        {isPrevious && <span>아래는 이전 검사 결과입니다</span>}
      </div>
      {live && phase === "cancelled" &&
        <p className="text-help">로컬 모델이 처리 중이면 작업이 끝난 뒤 다시 검사할 수 있습니다.</p>}
      {detail && <div className="notice load-notice">
        <p ref={errorNotice} role="alert" tabIndex={-1}>{detail}</p>
      </div>}

      {(live ? Boolean(result) : Boolean(selected)) && <div className={`workspace-grid${result ? " has-result" : ""}`}>
        {result && audit && <section className="panel results-panel" aria-labelledby="results-heading">
          <div className="panel-heading">
            <h2 id="results-heading" ref={resultsHeading} tabIndex={-1}>규칙 판정</h2>
          </div>
          <section className="metrics" aria-label="검사 요약">
            <div><span>세션 경과 시간</span><strong>{duration(result.session_elapsed_ms)}</strong></div>
            <div><span>주간 경과 시간</span><strong>{duration(result.weekly_elapsed_ms)}</strong></div>
          </section>
          <div className="filters" role="group" aria-label="판정 상태 필터">
            <button type="button" className="chip all-findings" aria-pressed={filter === null}
              onClick={() => { clearEvidence(); setFilter(null); }}>전체 {result.findings.length}</button>
            {Object.entries(statuses).map(([key, state]) => {
              const status = key as Finding["status"];
              return <button type="button" key={status} className={`chip ${status}`} aria-pressed={filter === status}
                disabled={counts[status] === 0}
                onClick={() => {
                  clearEvidence();
                  if (selectedFinding?.status !== status) setOpenRule(null);
                  setFilter(status);
                }}>
                <span aria-hidden="true">{state.icon}</span> {state.label} {counts[status]}
              </button>;
            })}
          </div>
          <p className="finding-count" role="status">
            {filter ? `전체 ${result.findings.length}개 중 ${findings.length}개 표시` : `전체 ${findings.length}개 표시`}
          </p>
          <div className="result-body">
            <Findings audit={audit} findings={findings} openRule={openRule} definitions={definitions}
              onToggle={(id) => { clearEvidence(); setOpenRule(openRule === id ? null : id); }} onSource={jumpToSource} />
          </div>
        </section>}

        <section className="panel source-panel" aria-labelledby="source-heading">
          <div className="panel-heading"><h2 id="source-heading">원문</h2></div>
          <div className="panel-body">
            {(["constraint_text", "plan_text"] as const).map((source) => {
              const sourceText = result ? audit?.[source] ?? (live ? auditedText?.[source] : selected?.[source])
                : selected?.[source];
              if (live && source === "constraint_text" && !sourceText) return null;
              return (
                <div className="source-block" key={source}>
                  <h3 id={`heading-${source}`}>{source === "constraint_text" ? "이용 조건" : "운동계획"}</h3>
                  <div className="source-text" ref={source === "constraint_text" ? constraintSource : planSource}
                    tabIndex={-1} aria-labelledby={`heading-${source}`}>
                    <HighlightedText value={sourceText ?? ""}
                      spans={focusedEvidence?.source_id === source ? [focusedEvidence] :
                        (selectedFinding?.evidence ?? []).filter((span) => span.source_id === source)} />
                  </div>
                  {focusedEvidence?.source_id === source &&
                    <button type="button" className="secondary return-finding" onClick={returnToFinding}>판정으로 돌아가기</button>}
                </div>
              );
            })}
            {!live && <button type="button" className="secondary enter-plan" onClick={() => {
              selectMode("text");
              setFeedbackFocus("plan");
            }}>내 계획 입력하기</button>}
          </div>
        </section>
      </div>}

      <footer className="workspace-footer">일반 성인의 유산소 계획에 명시된 조건과 계산을 확인합니다. 임상 안전성과 운동 효과는 평가 범위 밖입니다.</footer>
    </main>;
}
