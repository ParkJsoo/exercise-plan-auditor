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

export function App() {
  const [cases, setCases] = useState<DemoCase[]>([]);
  const [definitions, setDefinitions] = useState<Map<string, RuleDefinition>>(new Map());
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selected, setSelected] = useState<DemoCase | null>(null);
  const [draft, setDraft] = useState<Draft>({ constraint_text: "", plan_text: "" });
  const [audit, setAudit] = useState<Audit | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [openRule, setOpenRule] = useState<string | null>(null);
  const [filter, setFilter] = useState<Finding["status"] | null>(null);
  const [structureText, setStructureText] = useState("");
  const [auditedStructureText, setAuditedStructureText] = useState<string | null>(null);
  const [acceptedOverrides, setAcceptedOverrides] = useState<OverrideRequest[]>([]);
  const [overridePath, setOverridePath] = useState("constraints.max_session_elapsed_ms");
  const [overrideValue, setOverrideValue] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const request = useRef<AbortController | null>(null);
  const sourcePanels = {
    constraint_text: useRef<HTMLDivElement>(null),
    plan_text: useRef<HTMLDivElement>(null),
  };

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCases(controller.signal), fetchRules(controller.signal)])
      .then(([list, ruleSets]) => {
        if (controller.signal.aborted) return;
        setCases(list);
        setDefinitions(new Map(ruleSets[0]?.rules.map((item) => [item.id, item])));
        if (list[0]) selectCase(list[0]);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => {
      controller.abort();
      request.current?.abort();
      request.current = null;
    };
  }, [loadAttempt]);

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
    setStructureText("");
    setAuditedStructureText(null);
    setAcceptedOverrides([]);
    setOverridePath("constraints.max_session_elapsed_ms");
    setOverrideValue("");
    setOverrideReason("");
  }

  async function run(execute: (signal: AbortSignal) => Promise<Audit>, submittedStructure: string | null = null) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPhase("running");
    try {
      const next = await execute(controller.signal);
      if (request.current !== controller) return;
      setAudit(next);
      setAuditedStructureText(submittedStructure);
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
    } catch (failure) {
      if (request.current !== controller) return;
      setPhase("failed");
      setError(failure instanceof Error ? failure.message : "검사를 완료할 수 없습니다.");
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  function runReplay(overrides?: OverrideRequest[]) {
    if (!selected) return;
    void run((signal) => replay({
      case_id: selected.case_id, fixture_id: selected.fixture_id, scope: selected.scope, ...draft, overrides,
    }, signal));
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPhase("cancelled");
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
    }
  }

  function runStructured(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      const input = JSON.parse(structureText) as StructuredRequest["input"];
      void run((signal) => checkStructured({ case_id: selected.case_id, input }, signal), structureText);
    } catch {
      setError("구조화 입력을 유효한 JSON으로 입력하세요.");
    }
  }

  function jumpToSource(span: Span) {
    const panel = sourcePanels[span.source_id].current;
    const mark = Array.from(panel?.querySelectorAll<HTMLElement>("mark") ?? []).find((candidate) =>
      Number(candidate.dataset.start) <= span.start && Number(candidate.dataset.end) >= span.end);
    const target = mark ?? panel;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }

  const result = audit?.result;
  const selectedFinding = result?.findings.find((finding) => finding.rule_id === openRule);
  const running = phase === "running";
  const dirty = audit?.parser_mode === "structured" ? auditedStructureText !== structureText :
    audit?.parser_mode === "fixture" && (
      audit.constraint_text !== draft.constraint_text || audit.plan_text !== draft.plan_text
    );
  const isPrevious = Boolean(result) && (running || phase === "cancelled" || phase === "failed" || dirty);
  const mode = audit?.parser_mode === "structured" ? "JSON 직접 입력" : "저장 응답 재생";
  const statusText = running ? "검사 중" : phase === "cancelled" ? "검사 취소됨" :
    phase === "failed" ? "요청 실패" : phase === "completed" && !dirty ?
      (result ? "검사 완료" : "판정 미실행") : "검사 대기";
  const violations = result?.findings.filter((item) => item.status === "violation").length;
  const overrideOptions = Object.keys(audit?.extracted_snapshot?.provenance ?? {})
    .filter((field) => field !== "plan.session.stages");

  return <div className="shell">
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="운동계획 검증기 홈">
        <span className="brand-icon" aria-hidden="true"><i></i><i></i><i></i></span>
        <span>운동계획 검증기<small>Exercise Plan Auditor</small></span>
      </a>
      <nav aria-label="가상 사례">
        <h2>가상 사례</h2>
        {loadError ? <button type="button" className="case-button"
          onClick={() => { setLoadError(false); setLoadAttempt((value) => value + 1); }}>사례 다시 불러오기</button> :
          cases.length ? cases.map((item) => (
            <button type="button" key={item.case_id} className="case-button"
              aria-pressed={item.case_id === selected?.case_id} onClick={() => selectCase(item)}>
              <span className="case-dot" aria-hidden="true" />{item.title}
            </button>
          )) : <p className="sidebar-message" role="status">사례 불러오는 중</p>}
      </nav>
      <div className="sidebar-footer"><span aria-hidden="true" />오프라인 · 합성 데이터</div>
    </aside>

    <main className="workspace">
      <header className="toolbar">
        <div><span className="context-label">운동계획 검증</span><h1>{selected?.title ?? "가상 사례 선택"}</h1></div>
        <div className="actions">
          <button className="secondary" type="button" disabled={!result || isPrevious || phase !== "completed"}
            onClick={() => { if (audit) downloadAudit(audit); }}>
            <span aria-hidden="true">↓</span> JSON 내보내기
          </button>
          {running ? <button className="primary" type="button" onClick={cancel}>검사 취소</button> :
            <button className="primary" type="button" disabled={!selected || !draft.constraint_text || !draft.plan_text}
              onClick={() => runReplay()}><span aria-hidden="true">▷</span> 검사 실행</button>}
        </div>
      </header>

      <div className="run-info">
        <span className={`run-status phase-${phase}`} role="status"><i aria-hidden="true" />{statusText}</span>
        <span>{mode}</span>
        {audit && <span>규칙집 {audit.ruleset_version}</span>}
        {isPrevious && <strong>아래는 이전 검사 결과입니다</strong>}
      </div>
      {loadError && <p className="notice" role="alert">사례를 불러오지 못했습니다. 로컬 API를 확인한 뒤 다시 시도하세요.</p>}
      {error && <p className="notice" role="alert">{error}</p>}
      {audit?.detail && <p className="notice" role="alert">{audit.detail}
        {audit.pipeline_status === "fixture_unavailable" && " 원문 변경을 되돌리거나 구조화 JSON을 직접 입력하세요."}</p>}

      <section className="metrics" aria-label="검사 요약">
        <div><span>세션 경과 시간</span><strong>{duration(result?.session_elapsed_ms)}</strong></div>
        <div><span>주간 경과 시간</span><strong>{duration(result?.weekly_elapsed_ms)}</strong></div>
        <div><span>확인된 위반</span><strong className={violations ? "violation-text" : ""}>{violations == null ? "–" : `${violations}건`}</strong></div>
      </section>

      <div className="workspace-grid">
        <section className="panel source-panel" aria-labelledby="source-heading">
          <div className="panel-heading"><h2 id="source-heading">원문</h2></div>
          <div className="panel-body">
            {audit?.parser_mode === "structured" && <p className="empty">현재 결과의 출처는 직접 작성한 JSON입니다.</p>}
            {(["constraint_text", "plan_text"] as const).map((source) => (
              <div className="source-block" key={source}>
                <h3 id={`heading-${source}`}>{source === "constraint_text" ? "이용 조건" : "운동계획"}</h3>
                <div className="source-text" ref={sourcePanels[source]} tabIndex={-1} aria-labelledby={`heading-${source}`}>
                  <HighlightedText value={result && audit?.[source] != null ? audit[source] : draft[source]}
                    spans={(selectedFinding?.evidence ?? []).filter((span) => span.source_id === source)} />
                  {!selected && "–"}
                </div>
              </div>
            ))}
            {selected && <details className="editor">
              <summary>원문 편집</summary>
              <label>이용 조건<textarea value={draft.constraint_text} disabled={running} maxLength={16000}
                onChange={(event) => setDraft({ ...draft, constraint_text: event.target.value })} /></label>
              <label>운동계획<textarea value={draft.plan_text} disabled={running} maxLength={16000}
                onChange={(event) => setDraft({ ...draft, plan_text: event.target.value })} /></label>
              <button type="button" className="secondary" disabled={running}
                onClick={() => setDraft({ constraint_text: selected.constraint_text, plan_text: selected.plan_text })}>사례 원문 복원</button>
            </details>}
          </div>
        </section>

        <section className="panel" aria-labelledby="structure-heading">
          <div className="panel-heading"><h2 id="structure-heading">구조화 입력</h2></div>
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
            {selected && <details className="editor">
              <summary>JSON 직접 입력</summary>
              <form onSubmit={runStructured}>
                <label>구조화 JSON<textarea className="code-input" required value={structureText}
                  onChange={(event) => setStructureText(event.target.value)} /></label>
                <button className="secondary" disabled={running}>JSON 검사</button>
              </form>
            </details>}
          </div>
        </section>

        <section className="panel results-panel" aria-labelledby="results-heading">
          <div className="panel-heading"><h2 id="results-heading">규칙 판정</h2>
            {result && <span className="rule-count">총 {result.findings.length}개</span>}
          </div>
          {result && <div className="filters" aria-label="판정 상태 필터">
            {Object.entries(statuses).map(([key, state]) => {
              const status = key as Finding["status"];
              return <button type="button" key={status} className={`chip ${status}`} aria-pressed={filter === status}
                onClick={() => { setOpenRule(null); setFilter(filter === status ? null : status); }}>
                <span aria-hidden="true">{state.icon}</span> {state.label} {result.findings.filter((finding) => finding.status === status).length}
              </button>;
            })}
          </div>}
          <div className="result-body">
            <Findings audit={audit} openRule={openRule} definitions={definitions} filter={filter}
              onToggle={(id) => setOpenRule(openRule === id ? null : id)} onSource={jumpToSource} />
          </div>
        </section>
      </div>

      <footer className="workspace-footer">가상의 일반 성인 유산소 계획에 명시된 조건과 계산을 확인합니다. 임상 안전성과 운동 효과는 평가 범위 밖입니다.</footer>
    </main>
  </div>;
}
