import type { Audit, Finding, RuleDefinition, Span } from "./api";
import { displayFact, fieldName, statuses } from "./presentation";

export function Findings({
  audit, findings, openRule, definitions, onToggle, onSource,
}: {
  audit: Audit;
  findings: Finding[];
  openRule: string | null;
  definitions: Map<string, RuleDefinition>;
  onToggle: (ruleId: string) => void;
  onSource: (span: Span, trigger: HTMLButtonElement) => void;
}) {
  return <ul className="finding-list">{findings.map((finding) => {
    const active = finding.rule_id === openRule;
    const status = statuses[finding.status];
    const facts = Object.entries(finding.facts).flatMap(([key, value]) =>
      value == null ? [] : [{ key, ...displayFact(key, value) }],
    );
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
        {facts.length > 0 && <dl className="facts">
          {facts.map(({ key, label, value }) => <div key={key}>
            <dt>{label}</dt><dd>{value}</dd>
          </div>)}
        </dl>}
        <ul className="evidence-list">{(finding.evidence ?? []).map((span) =>
          <li key={`${span.source_id}-${span.start}-${span.end}`}>
            <button type="button" onClick={(event) => onSource(span, event.currentTarget)}>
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
