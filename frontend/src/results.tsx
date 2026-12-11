import type { Audit, Finding, RuleDefinition, Span } from "./api";
import { datumStatuses, elapsedLabel, fieldName, statuses } from "./presentation";

const phases = { warmup: "준비", main: "본운동", cooldown: "정리", rest: "휴식" };

function DatumStatus({ status }: { status: string }) {
  return <span className="unresolved">{datumStatuses[status] ?? status}</span>;
}

export function Structure({ audit }: { audit: Audit | null }) {
  const input = audit?.effective_input?.structure;
  if (!input) return <p className="empty">검사가 완료되면 구조화 값과 계산식을 표시합니다.</p>;
  const { constraints, plan } = input;
  const session = plan.session;
  const intensity = session.intensity.value;
  const count = plan.occurrences_per_week.value;
  const cap = constraints.max_session_elapsed_ms.value;
  return <>
    <dl className="data-list">
      <div><dt>주간 횟수</dt><dd>{count == null ? <DatumStatus status={plan.occurrences_per_week.status} /> : `${count}회`}</dd></div>
      <div><dt>가용 시간</dt><dd>{cap == null ? <DatumStatus status={constraints.max_session_elapsed_ms.status} /> : elapsedLabel(cap)}</dd></div>
      <div><dt>활동</dt><dd>{session.activities.value?.join(", ") ?? <DatumStatus status={session.activities.status} />}</dd></div>
      <div><dt>강도</dt><dd>{intensity ? [
        intensity.kind === "hrmax_percent" ? "HRmax" : intensity.kind === "hrr_percent" ? "HRR" :
          intensity.kind === "rpe" ? intensity.scale_name ?? "RPE" : null,
        intensity.value,
        intensity.unit === "rpe" ? null : intensity.unit,
      ].filter((item) => item != null).join(" ") : <DatumStatus status={session.intensity.status} />}</dd></div>
    </dl>
    {session.stages.value && <ul className="stages">
      {session.stages.value.map((stage, index) => <li key={index}>
        <span>{phases[stage.phase]}</span>
        {stage.kind === "fixed"
          ? stage.duration_ms.value != null ? elapsedLabel(stage.duration_ms.value) : <DatumStatus status={stage.duration_ms.status} />
          : <span>{stage.interval.repeats.value ?? "?"}회 × {stage.interval.work_ms.value != null
            ? elapsedLabel(stage.interval.work_ms.value) : "?"} 운동</span>}
      </li>)}
    </ul>}
    {audit?.result && <dl className="derivation">
      <div><dt>세션 계산식</dt><dd>{audit.result.session_elapsed_ms.calculation}</dd></div>
      <div><dt>주간 계산식</dt><dd>{audit.result.weekly_elapsed_ms.calculation}</dd></div>
    </dl>}
    {audit && Boolean(audit.overrides?.length) && <ul className="overrides">
      {audit.overrides?.map((record) => <li key={record.override_id}>
        <strong>{fieldName(record.field_path)} · 사용자 수정</strong>
        <span>{record.reason}</span>
        <code>{JSON.stringify(record.new_value)}</code>
      </li>)}
    </ul>}
    <details className="json-details">
      <summary>검사 입력 JSON 보기</summary>
      <pre tabIndex={0}>{JSON.stringify(audit.effective_input?.structure, null, 2)}</pre>
    </details>
  </>;
}

export function Findings({
  audit, openRule, definitions, onToggle, onSource, filter,
}: {
  audit: Audit | null;
  openRule: string | null;
  definitions: Map<string, RuleDefinition>;
  onToggle: (ruleId: string) => void;
  onSource: (span: Span) => void;
  filter: Finding["status"] | null;
}) {
  const result = audit?.result;
  if (!result) return <p className="empty">{audit?.detail ?? "검사를 실행하면 규칙별 판정과 근거를 볼 수 있습니다."}</p>;
  const findings = filter ? result.findings.filter((finding) => finding.status === filter) : result.findings;
  if (!findings.length) return <p className="empty">이 상태에 해당하는 판정이 없습니다.</p>;

  return <ul className="finding-list">{findings.map((finding) => {
    const active = finding.rule_id === openRule;
    const status = statuses[finding.status];
    return <li key={finding.rule_id} className={active ? "finding active" : "finding"}>
      <button type="button" className="finding-button" aria-expanded={active}
        aria-controls={`finding-${finding.rule_id}`} onClick={() => onToggle(finding.rule_id)}>
        <span className={`status-icon ${finding.status}`} aria-hidden="true">{status.icon}</span>
        <span className="finding-name">
          <span>{definitions.get(finding.rule_id)?.name ?? finding.rule_id}</span>
          <code>{finding.rule_id}</code>
        </span>
        <span className={`result-label ${finding.status}`}>{status.label}</span>
        <span className="expand" aria-hidden="true">{active ? "−" : "+"}</span>
      </button>
      <div id={`finding-${finding.rule_id}`} className="finding-detail" hidden={!active}>
        <p>{finding.message}</p>
        {Object.keys(finding.facts).length > 0 && <dl className="facts">
          {Object.entries(finding.facts).map(([key, value]) => <div key={key}>
            <dt>{key}</dt><dd>{Array.isArray(value) ? value.join(", ") : value == null ? "—" : String(value)}</dd>
          </div>)}
        </dl>}
        <ul className="evidence-list">{(finding.evidence ?? []).map((span) =>
          <li key={`${span.source_id}-${span.start}-${span.end}`}>
            <button type="button" onClick={() => onSource(span)}>
              <span>{span.source_id === "constraint_text" ? "조건 원문" : "계획 원문"}</span> {span.quote}
            </button>
          </li>)}</ul>
        {Object.entries(audit.effective_input?.provenance ?? {})
          .filter(([path, source]) => source.provenance_type !== "extracted" &&
            finding.field_paths.some((field) => path === field || path.startsWith(`${field}[`) || path.startsWith(`${field}.`)))
          .map(([path, source]) => <p className="provenance" key={path}>
            {fieldName(path)} · {source.provenance_type === "manual_override" ? "사용자 수정" : <code>{source.pointer}</code>}
          </p>)}
      </div>
    </li>;
  })}</ul>;
}
