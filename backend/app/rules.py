"""Deterministic checks for the single-template aerobic plan."""

from .evidence import findings_evidence
from .schemas import AuditInput, Derived, Finding, FixedStage, Provenance, RuleResult


STAGES = "plan.session.stages"
SESSION = "derived.session_elapsed_ms"
CAP = "constraints.max_session_elapsed_ms"
DECLARED_SESSION = "plan.session.declared_elapsed_ms"
INTENSITY = "plan.session.intensity"
FREQUENCY = "plan.occurrences_per_week"


def finding(rule_id, status, paths, message, basis, **facts):
    return Finding(
        rule_id=rule_id, status=status, field_paths=paths, message=message, facts=facts, basis=basis,
        severity={"violation": "error", "insufficient": "needs_information"}.get(status, "info"),
    )


def inactive(rule_id, basis):
    return finding(rule_id, "not_applicable", [FREQUENCY], "명시된 휴식 주입니다.", basis)


def valid_count(value, minimum):
    return value is not None and value >= minimum and int(value) == value


def session_elapsed(data: AuditInput) -> Derived:
    stages = data.plan.session.stages.value
    paths = [STAGES]
    if data.plan.occurrences_per_week.value == 0:
        return Derived(status="not_applicable", calculation="명시된 휴식 주", field_paths=[FREQUENCY])
    if stages is None:
        return Derived(status="insufficient", calculation="단계 구조 미확정", field_paths=paths)
    totals = []
    terms = []
    for index, stage in enumerate(stages):
        if isinstance(stage, FixedStage):
            time = stage.duration_ms.value
            if time is None or time < 0:
                break
            terms.append(str(time))
        else:
            repeats = stage.interval.repeats.value
            work = stage.interval.work_ms.value
            rest = stage.interval.rest_ms.value
            final = stage.interval.includes_final_rest.value
            if not valid_count(repeats, 1) or work is None or work < 0:
                break
            work_count = int(repeats)
            no_rest = rest == 0 or (work_count == 1 and final is False)
            if no_rest:
                time = work_count * work
                terms.append(f"({work_count} × {work})")
            elif rest is not None and rest > 0 and final is not None:
                rest_count = work_count - 1 + int(final)
                time = work_count * work + rest_count * rest
                terms.append(f"({work_count} × {work} + {rest_count} × {rest})")
            else:
                break
        totals.append(time)
    else:
        expression = " + ".join(terms)
        return Derived(status="known", value=sum(totals), calculation=f"{expression} (ms)", field_paths=paths)
    return Derived(
        status="insufficient", calculation="계산에 필요한 단계 값 미확정 또는 범위 오류",
        field_paths=[f"{STAGES}[{index}]"],
    )


def compare_time(rule_id, datum, declared_path, computed, derived_path, *, maximum=False):
    basis = "explicit_constraint" if maximum else "arithmetic"
    paths = [declared_path, derived_path, *computed.field_paths]
    if datum.status in {"missing", "not_applicable"}:
        return finding(rule_id, "not_applicable", [declared_path], "비교할 명시 시간이 없습니다.", basis)
    if datum.value is None or datum.value < 0 or computed.value is None:
        return finding(rule_id, "insufficient", paths, "같은 범위의 두 시간을 확인해야 합니다.", basis)
    violation = computed.value > datum.value if maximum else computed.value != datum.value
    if maximum:
        message = "계산 시간이 명시 상한을 초과합니다." if violation else "계산 시간이 명시 상한 이내입니다."
    else:
        message = "계산 시간과 명시 시간이 다릅니다." if violation else "계산 시간과 명시 시간이 일치합니다."
    return finding(
        rule_id, "violation" if violation else "satisfied", paths, message, basis,
        **{declared_path.rsplit(".", 1)[1]: datum.value, derived_path.rsplit(".", 1)[1]: computed.value},
    )


def time_findings(data, elapsed):
    if data.plan.occurrences_per_week.value == 0:
        return [inactive("TIME-01", "arithmetic"), inactive("TIME-02", "explicit_constraint")]
    return [
        compare_time("TIME-01", data.plan.session.declared_elapsed_ms, DECLARED_SESSION, elapsed, SESSION),
        compare_time("TIME-02", data.constraints.max_session_elapsed_ms, CAP, elapsed, SESSION, maximum=True),
    ]


def intensity_identification(data):
    rule = "INT-01"
    basis = "scale_definition"
    if data.plan.occurrences_per_week.value == 0:
        return inactive(rule, basis)
    datum = data.plan.session.intensity
    intensity = datum.value
    if datum.status in {"missing", "not_applicable"}:
        return finding(rule, "not_applicable", [INTENSITY], "식별할 수치 강도 표현이 없습니다.", basis)
    if intensity is None:
        return finding(rule, "insufficient", [INTENSITY], "강도 표현을 확인해야 합니다.", basis)
    if intensity.kind == "qualitative":
        return finding(rule, "not_applicable", [INTENSITY], "정성 강도 표현입니다.", basis)
    if intensity.kind == "unspecified" or (intensity.kind == "rpe" and not (intensity.scale_name or "").strip()):
        return finding(rule, "insufficient", [INTENSITY], "수치 강도의 기준 또는 척도를 확인해야 합니다.", basis)
    return finding(rule, "satisfied", [INTENSITY], "수치 강도의 기준이 명시되어 있습니다.", basis, kind=intensity.kind)


def weekly_elapsed(data, session):
    frequency = data.plan.occurrences_per_week.value
    if frequency == 0:
        return Derived(status="known", value=0, calculation="명시 주간 횟수 0회", field_paths=[FREQUENCY])
    paths = [FREQUENCY, SESSION, *session.field_paths]
    if not valid_count(frequency, 1) or session.value is None:
        return Derived(status="insufficient", calculation="유효한 세션 시간과 주간 횟수 필요", field_paths=paths)
    return Derived(
        status="known", value=session.value * int(frequency),
        calculation=f"{session.value} ms × {int(frequency)}회", field_paths=paths,
    )


def audit(data: AuditInput, provenance: dict[str, Provenance] | None = None) -> RuleResult:
    session = session_elapsed(data)
    weekly = weekly_elapsed(data, session)
    findings = [*time_findings(data, session), intensity_identification(data)]
    for result in findings:
        result.evidence = findings_evidence(result.field_paths, provenance or {})
    return RuleResult(session_elapsed_ms=session, weekly_elapsed_ms=weekly, findings=findings)
