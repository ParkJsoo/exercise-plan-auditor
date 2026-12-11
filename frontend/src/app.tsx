import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  checkStructured, fetchCases, fetchRules, replay,
  type Audit, type DemoCase, type Finding, type OverrideRequest, type RuleDefinition, type Span,
  type StructuredRequest,
} from "./api";
import { downloadAudit, duration, fieldName, HighlightedText, statuses, stripEvidence } from "./presentation";
import { Findings, Structure } from "./results";

type Draft = { constraint_text: string; plan_text: string };
type Phase = "idle" | "running" | "completed" | "cancelled" | "failed";
type CaseStatus = "loading" | "ready" | "failed";
type RunOptions = { submittedStructure?: string; focusFeedback?: boolean };

const findingPriority: Record<Finding["status"], number> = {
  violation: 0, insufficient: 1, satisfied: 2, not_applicable: 3,
};

export function App() {
  const [cases, setCases] = useState<DemoCase[]>([]);
  const [definitions, setDefinitions] = useState<Map<string, RuleDefinition>>(new Map());
  const [caseStatus, setCaseStatus] = useState<CaseStatus>("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selected, setSelected] = useState<DemoCase | null>(null);
  const [draft, setDraft] = useState<Draft>({ constraint_text: "", plan_text: "" });
  const [audit, setAudit] = useState<Audit | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [feedbackFocus, setFeedbackFocus] = useState<"result" | "error" | "run" | null>(null);
  const [openRule, setOpenRule] = useState<string | null>(null);
  const [filter, setFilter] = useState<Finding["status"] | null>(null);
  const [focusedEvidence, setFocusedEvidence] = useState<Span | null>(null);
  const [exportedRun, setExportedRun] = useState<string | null>(null);
  const [structureText, setStructureText] = useState("");
  const [auditedStructureText, setAuditedStructureText] = useState<string | null>(null);
  const [acceptedOverrides, setAcceptedOverrides] = useState<OverrideRequest[]>([]);
  const [overridePath, setOverridePath] = useState("constraints.max_session_elapsed_ms");
  const [overrideValue, setOverrideValue] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const request = useRef<AbortController | null>(null);
  const caseSelect = useRef<HTMLSelectElement>(null);
  const runControl = useRef<HTMLButtonElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const constraintSource = useRef<HTMLDivElement>(null);
  const planSource = useRef<HTMLDivElement>(null);
  const evidenceTrigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCases(controller.signal), fetchRules(controller.signal)])
      .then(([list, ruleSets]) => {
        if (controller.signal.aborted) return;
        setCases(list);
        setDefinitions(new Map(ruleSets[0]?.rules.map((item) => [item.id, item])));
        if (list[0]) selectCase(list[0]);
        setCaseStatus("ready");
      })
      .catch(() => { if (!controller.signal.aborted) setCaseStatus("failed"); });
    return () => {
      controller.abort();
      request.current?.abort();
      request.current = null;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (loadAttempt > 0 && caseStatus === "ready") caseSelect.current?.focus();
  }, [caseStatus, loadAttempt]);

  useEffect(() => {
    if (!feedbackFocus) return;
    const target = { result: resultsHeading, error: errorNotice, run: runControl }[feedbackFocus];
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

  function selectCase(item: DemoCase) {
    request.current?.abort();
    request.current = null;
    setSelected(item);
    setDraft({ constraint_text: item.constraint_text, plan_text: item.plan_text });
    setAudit(null);
    setPhase("idle");
    setError("");
    setOpenRule(null);
    setFilter(null);
    clearEvidence();
    setExportedRun(null);
    setStructureText("");
    setAuditedStructureText(null);
    setAcceptedOverrides([]);
    setOverridePath("constraints.max_session_elapsed_ms");
    setOverrideValue("");
    setOverrideReason("");
  }

  async function run(execute: (signal: AbortSignal) => Promise<Audit>, options: RunOptions = {}) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPhase("running");
    clearEvidence();
    setExportedRun(null);
    try {
      const next = await execute(controller.signal);
      if (request.current !== controller) return;
      clearEvidence();
      setAudit(next);
      setAuditedStructureText(options.submittedStructure ?? null);
      setPhase("completed");
      setFilter(null);
      const findings = next.result?.findings;
      setOpenRule(findings?.find((item) => item.status === "violation")?.rule_id
        ?? findings?.find((item) => item.status === "insufficient")?.rule_id ?? null);
      if (next.extracted_snapshot) {
        setStructureText(JSON.stringify(stripEvidence(next.extracted_snapshot.structure), null, 2));
      }
      if (next.pipeline_status === "completed" && next.extracted_snapshot) {
        setAcceptedOverrides((next.overrides ?? []).map(
          ({ field_path, new_value, author, reason, input_sha256 }) =>
            ({ field_path, new_value, author, reason, input_sha256 }),
        ));
      }
      if (options.focusFeedback) setFeedbackFocus(next.result ? "result" : "error");
    } catch (failure) {
      if (request.current !== controller) return;
      setPhase("failed");
      setError(failure instanceof Error ? failure.message : "검사를 완료할 수 없습니다.");
      if (options.focusFeedback) setFeedbackFocus("error");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function runReplay(overrides?: OverrideRequest[]) {
    if (!selected) return;
    void run((signal) => replay({
      case_id: selected.case_id, fixture_id: selected.fixture_id, scope: selected.scope, ...draft, overrides,
    }, signal), { focusFeedback: overrides !== undefined });
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPhase("cancelled");
  }

  function restoreDraft() {
    if (!selected) return;
    setDraft({ constraint_text: selected.constraint_text, plan_text: selected.plan_text });
    if (audit?.pipeline_status === "fixture_unavailable") {
      setAudit(null);
      setPhase("idle");
      setFeedbackFocus("run");
    }
  }

  function runOverride(event: FormEvent) {
    event.preventDefault();
    if (!audit?.extracted_snapshot) return;
    try {
      const newValue: unknown = JSON.parse(overrideValue);
      const prior = acceptedOverrides.filter((record) => record.field_path !== overridePath);
      runReplay([...prior, {
        field_path: overridePath, new_value: newValue, author: "local-user",
        reason: overrideReason.trim(), input_sha256: audit.input_sha256,
      }]);
    } catch {
      setError("수정 값을 유효한 JSON으로 입력하세요. 시간 숫자의 단위는 ms입니다.");
      setFeedbackFocus("error");
    }
  }

  function runStructured(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      const input = JSON.parse(structureText) as StructuredRequest["input"];
      void run((signal) => checkStructured({ case_id: selected.case_id, input }, signal), {
        submittedStructure: structureText, focusFeedback: true,
      });
    } catch {
      setError("구조화 입력을 유효한 JSON으로 입력하세요.");
      setFeedbackFocus("error");
    }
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
  const dirty = audit?.parser_mode === "structured" ? auditedStructureText !== structureText :
    audit?.parser_mode === "fixture" && (
      audit.constraint_text !== draft.constraint_text || audit.plan_text !== draft.plan_text
    );
  const isPrevious = Boolean(result) && (running || phase === "cancelled" || phase === "failed" || dirty);
  const statusText = running ? "검사 중" : phase === "cancelled" ? "검사 취소됨" :
    phase === "failed" ? "요청 실패" : dirty ? "입력이 변경되었습니다" : phase === "completed" ?
      (result ? `검사 완료 · 위반 ${counts.violation}건 · 정보 부족 ${counts.insufficient}건` :
        audit?.pipeline_status === "parse_failed" ? "추출 실패 · 판정 미실행" : "판정 미실행") : "";
  const casesPlaceholder = caseStatus === "loading" ? "예제 불러오는 중…" :
    caseStatus === "failed" ? "불러오기 실패" : "사용 가능한 예제가 없습니다";
  const detail = error || (phase === "completed" ? audit?.detail : null);
  const canRestore = !error && audit?.pipeline_status === "fixture_unavailable";
  const overrideOptions = Object.keys(audit?.extracted_snapshot?.provenance ?? {})
    .filter((field) => field !== "plan.session.stages");

  return <main className="workspace">
      <header className="toolbar">
        <div>
          <h1>운동계획 검증기</h1>
          <p>가상 운동계획을 검사하고, 판정 이유를 원문에서 확인하세요.</p>
        </div>
        <span className="context-label">오프라인</span>
      </header>

      <div className="case-controls">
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
        <button ref={runControl} className="primary case-run" type="button"
          disabled={!running && (!selected || !draft.constraint_text || !draft.plan_text)}
          onClick={() => running ? cancel() : runReplay()}>{running ? "검사 취소" : "검사 실행"}</button>
      </div>
      {caseStatus === "failed" && <div className="notice load-notice">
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
      {detail && <div className="notice load-notice">
        <p ref={errorNotice} role="alert" tabIndex={-1}>{detail}
          {canRestore && " 예제 원문을 복원하거나 구조화 JSON으로 검사할 수 있습니다."}</p>
        {canRestore && <button type="button" className="secondary" onClick={restoreDraft}>예제 원문 복원</button>}
      </div>}

      {selected && <div className={`workspace-grid${result ? " has-result" : ""}`}>
        {result && audit && <section className="panel results-panel" aria-labelledby="results-heading">
          <div className="panel-heading">
            <h2 id="results-heading" ref={resultsHeading} tabIndex={-1}>규칙 판정</h2>
            {!isPrevious && phase === "completed" &&
              <button className="secondary export" type="button" onClick={() => {
                downloadAudit(audit);
                setExportedRun(audit.run_id);
              }}>결과 JSON 다운로드</button>}
          </div>
          <div className="export-feedback" role="status">
            {!isPrevious && exportedRun === audit.run_id && "검사 결과 JSON 다운로드를 시작했습니다."}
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

        <div className="input-stack" key={selected.case_id}>
          <section className="panel source-panel" aria-labelledby="source-heading">
            <div className="panel-heading"><h2 id="source-heading">원문</h2></div>
            <div className="panel-body">
              {audit?.parser_mode === "structured" && <p className="empty">현재 결과의 출처는 직접 작성한 JSON입니다.</p>}
              {(["constraint_text", "plan_text"] as const).map((source) => (
                <div className="source-block" key={source}>
                  <h3 id={`heading-${source}`}>{source === "constraint_text" ? "이용 조건" : "운동계획"}</h3>
                  <div className="source-text" ref={source === "constraint_text" ? constraintSource : planSource}
                    tabIndex={-1} aria-labelledby={`heading-${source}`}>
                    <HighlightedText value={result && audit?.[source] != null ? audit[source] : draft[source]}
                      spans={focusedEvidence?.source_id === source ? [focusedEvidence] :
                        (selectedFinding?.evidence ?? []).filter((span) => span.source_id === source)} />
                  </div>
                  {focusedEvidence?.source_id === source &&
                    <button type="button" className="secondary return-finding" onClick={returnToFinding}>판정으로 돌아가기</button>}
                </div>
              ))}
              <details className="editor">
                <summary>원문 편집</summary>
                <p className="editor-help">예제의 검사 실행은 원문이 일치할 때만 가능합니다. 값을 바꿔 검사하려면 구조화 입력을 사용하세요.</p>
                <label>이용 조건<textarea value={draft.constraint_text} disabled={running} maxLength={16000}
                  onChange={(event) => setDraft({ ...draft, constraint_text: event.target.value })} /></label>
                <label>운동계획<textarea value={draft.plan_text} disabled={running} maxLength={16000}
                  onChange={(event) => setDraft({ ...draft, plan_text: event.target.value })} /></label>
                <button type="button" className="secondary" disabled={running} onClick={restoreDraft}>사례 원문 복원</button>
              </details>
            </div>
          </section>

          <section className="panel" aria-labelledby="structure-heading">
            <details className="structure-disclosure">
              <summary className="panel-heading"><h2 id="structure-heading">구조화 입력</h2></summary>
              <div className="panel-body">
                <Structure audit={audit} />
                {audit?.extracted_snapshot && <details className="editor">
                  <summary>구조화 값 수정</summary>
                  <form onSubmit={runOverride}>
                    <label>필드<select value={overridePath} onChange={(event) => setOverridePath(event.target.value)}>
                      {overrideOptions.map((field) => <option value={field} key={field}>{fieldName(field)}</option>)}
                    </select></label>
                    <label>새 값 (JSON, 시간은 ms)<input required value={overrideValue}
                      onChange={(event) => setOverrideValue(event.target.value)} /></label>
                    <label>수정 이유<input required maxLength={500} value={overrideReason}
                      onChange={(event) => setOverrideReason(event.target.value)} /></label>
                    <button className="secondary" disabled={running || dirty || !overrideReason.trim()}>수정 후 검사</button>
                  </form>
                </details>}
                <details className="editor">
                  <summary>JSON 직접 입력</summary>
                  <form onSubmit={runStructured}>
                    <label>구조화 JSON<textarea className="code-input" required value={structureText}
                      onChange={(event) => setStructureText(event.target.value)} /></label>
                    <button className="secondary" disabled={running}>JSON 검사</button>
                  </form>
                </details>
              </div>
            </details>
          </section>
        </div>
      </div>}

      <footer className="workspace-footer">가상의 일반 성인 유산소 계획에 명시된 조건과 계산을 확인합니다. 임상 안전성과 운동 효과는 평가 범위 밖입니다.</footer>
    </main>;
}
