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
  if (milliseconds % 60_000 === 0) return `${numberFormat.format(milliseconds / 60_000)}분`;
  if (Math.abs(milliseconds) < 60_000) return `${numberFormat.format(milliseconds / 1000)}초`;
  const minutes = Math.trunc(milliseconds / 60_000);
  return `${numberFormat.format(minutes)}분 ${numberFormat.format(Math.abs(milliseconds % 60_000) / 1000)}초`;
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
  anchor.download = `audit-${audit.run_id}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
