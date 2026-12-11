import type { Audit, Derived, Finding, Span } from "./api";

export const statuses = {
  violation: { label: "위반", icon: "×" },
  insufficient: { label: "정보 부족", icon: "?" },
  satisfied: { label: "충족", icon: "✓" },
  not_applicable: { label: "해당 없음", icon: "–" },
} satisfies Record<Finding["status"], { label: string; icon: string }>;

export const datumStatuses: Record<string, string> = {
  known: "명시됨",
  missing: "미기재",
  unknown: "미정",
  ambiguous: "모호함",
  not_applicable: "해당 없음",
};

const fieldNames: Record<string, string> = {
  "constraints.max_session_elapsed_ms": "세션 가용 시간",
  "constraints.min_occurrences_per_week": "최소 주간 횟수",
  "constraints.max_occurrences_per_week": "최대 주간 횟수",
  "constraints.unavailable_equipment": "이용 불가 장비",
  "constraints.excluded_activities": "제외 활동",
  "plan.occurrences_per_week": "주간 횟수",
  "plan.session.stages": "세션 단계",
  "plan.session.declared_elapsed_ms": "명시 세션 시간",
  "plan.declared_weekly_elapsed_ms": "명시 주간 시간",
  "plan.session.activities": "계획 활동",
  "plan.session.required_equipment": "필요 장비",
  "plan.session.intensity": "강도",
  "derived.session_elapsed_ms": "계산 세션 시간",
  "derived.weekly_elapsed_ms": "계산 주간 시간",
};
export const fieldName = (field: string) => fieldNames[field] ?? field;

const numberFormat = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 3 });

export function elapsedLabel(milliseconds: number) {
  const elapsed = Math.abs(milliseconds);
  const sign = milliseconds < 0 ? "-" : "";
  if (elapsed % 60_000 === 0) return `${sign}${numberFormat.format(elapsed / 60_000)}분`;
  if (elapsed < 60_000) return `${sign}${numberFormat.format(elapsed / 1000)}초`;
  return `${sign}${numberFormat.format(Math.floor(elapsed / 60_000))}분 ${numberFormat.format(elapsed % 60_000 / 1000)}초`;
}

const factNames: Record<string, string> = {
  max_session_elapsed_ms: "세션 가용 시간",
  declared_elapsed_ms: "계획에 적힌 세션 시간",
  session_elapsed_ms: "계산한 세션 시간",
  declared_weekly_elapsed_ms: "계획에 적힌 주간 시간",
  weekly_elapsed_ms: "계산한 주간 시간",
  occurrences_per_week: "계획에 적힌 주간 횟수",
  min_occurrences_per_week: "최소 주간 횟수",
  max_occurrences_per_week: "최대 주간 횟수",
  duration_ms: "단계 시간",
  repeats: "반복 횟수",
  work_ms: "운동 시간",
  rest_ms: "휴식 시간",
  conflicts: "충돌 항목",
  kind: "강도 기준",
  value: "강도 값",
  unit: "강도 단위",
  lower: "하한",
  upper: "상한",
  scale_definition_id: "척도",
};

const factTerms: Record<string, string> = {
  hrmax_percent: "최대 심박수 비율 (HRmax)",
  hrr_percent: "여유 심박수 비율 (HRR)",
  heart_rate_bpm: "분당 심박수",
  rpe: "자각운동강도 (RPE)",
  qualitative: "정성 표현",
  unspecified: "기준 미기재",
  rpe_0_10: "RPE 0–10",
  borg_rpe_6_20: "Borg RPE 6–20",
  borg_cr10: "Borg CR10",
};

export function displayFact(key: string, value: NonNullable<Finding["facts"][string]>) {
  const property = key.split(".").at(-1) ?? key;
  const stage = key.match(/^plan\.session\.stages\[(\d+)\]/);
  const label = factNames[property] ?? fieldName(key);
  const displayedLabel = stage ? `${Number(stage[1]) + 1}단계 · ${label}` : label;
  let displayedValue = Array.isArray(value) ? value.join(", ") : String(value);
  if (typeof value === "number") {
    if (property.endsWith("_ms")) displayedValue = elapsedLabel(value);
    else if (property.endsWith("occurrences_per_week") || property === "repeats") displayedValue = `${value}회`;
  } else if (typeof value === "string" && (key === "kind" || key === "scale_definition_id")) {
    displayedValue = factTerms[value] ?? value;
  }
  return { label: displayedLabel, value: displayedValue };
}

export function duration(derived: Derived | undefined) {
  if (derived?.value != null) return elapsedLabel(derived.value);
  if (derived?.status === "not_applicable") return "해당 없음";
  return derived ? "정보 부족" : "–";
}

export function HighlightedText({ value, spans }: { value: string; spans: Span[] }) {
  const chars = Array.from(value);
  const ranges: Array<{ start: number; end: number }> = [];
  for (const { start, end, quote } of [...spans].sort((a, b) => a.start - b.start)) {
    if (start < 0 || end > chars.length || chars.slice(start, end).join("") !== quote) continue;
    const previous = ranges.at(-1);
    if (previous && previous.end >= start) previous.end = Math.max(previous.end, end);
    else ranges.push({ start, end });
  }
  if (!ranges.length) return <>{value}</>;
  return <>{ranges.map(({ start, end }, index) => (
    <span key={start}>
      {chars.slice(ranges[index - 1]?.end ?? 0, start).join("")}
      <mark data-start={start} data-end={end} tabIndex={-1}>{chars.slice(start, end).join("")}</mark>
    </span>
  ))}{chars.slice(ranges.at(-1)!.end).join("")}</>;
}

export function stripEvidence(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripEvidence);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).filter(([key]) => key !== "evidence")
        .map(([key, child]) => [key, stripEvidence(child)]),
    );
  }
  return value;
}

export function downloadAudit(audit: Audit) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(audit, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  const caseName = audit.case_id.replace(/[^a-z0-9_-]+/gi, "-");
  anchor.download = `audit-${caseName}-${audit.run_id.slice(0, 12)}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
