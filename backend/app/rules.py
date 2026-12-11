"""Deterministic checks for the single-template aerobic plan."""

from .evidence import fields, findings_evidence
from .schemas import AuditInput, Derived, Finding, FixedStage, Provenance, RuleResult


STAGES = "plan.session.stages"
SESSION = "derived.session_elapsed_ms"
CAP = "constraints.max_session_elapsed_ms"
DECLARED_SESSION = "plan.session.declared_elapsed_ms"
INTENSITY = "plan.session.intensity"
FREQUENCY = "plan.occurrences_per_week"
MIN_FREQUENCY = "constraints.min_occurrences_per_week"
MAX_FREQUENCY = "constraints.max_occurrences_per_week"
DECLARED_WEEKLY = "plan.declared_weekly_elapsed_ms"
WEEKLY = "derived.weekly_elapsed_ms"
ACTIVITY = "plan.session.activities"
EQUIPMENT = "plan.session.required_equipment"
EXCLUDED = "constraints.excluded_activities"
UNAVAILABLE = "constraints.unavailable_equipment"
COUNT_PATHS = {FREQUENCY, MIN_FREQUENCY, MAX_FREQUENCY}

EQUIPMENT_TERMS = {
    "treadmill": "트레드밀", "트레드밀": "트레드밀",
    "stationary bike": "실내 자전거", "실내 자전거": "실내 자전거",
    "rowing machine": "로잉 머신", "로잉 머신": "로잉 머신",
}
ACTIVITY_TERMS = {
    "walking": "걷기", "걷기": "걷기", "running": "달리기", "달리기": "달리기",
    "cycling": "자전거 타기", "자전거 타기": "자전거 타기",
    "swimming": "수영", "수영": "수영",
}
RPE_SCALES = {
    "0–10": ("rpe_0_10", 0, 10),
    "0-10": ("rpe_0_10", 0, 10),
    "borg rpe 6–20": ("borg_rpe_6_20", 6, 20),
    "borg rpe 6-20": ("borg_rpe_6_20", 6, 20),
    "borg cr10": ("borg_cr10", 0, None),
    "cr10": ("borg_cr10", 0, None),
}


def finding(rule_id, status, paths, message, basis, **facts):
    return Finding(
        rule_id=rule_id, status=status, field_paths=paths, message=message, facts=facts, basis=basis,
        severity={"violation": "error", "insufficient": "needs_information"}.get(status, "info"),
    )


def inactive(rule_id, basis):
    return finding(rule_id, "not_applicable", [FREQUENCY], "명시된 휴식 주입니다.", basis)


def valid_count(value, minimum):
    return value is not None and value >= minimum and int(value) == value


def data_check(data):
    """Report invalid supplied operands separately from unresolved inputs."""
    problems, unresolved, checked = [], [], []
    facts = {}
    rest_week = data.plan.occurrences_per_week.value == 0
    required = {FREQUENCY}
    if not rest_week:
        if data.plan.session.stages.value is None:
            unresolved.append(STAGES)
        for index, stage in enumerate(data.plan.session.stages.value or []):
            prefix = f"{STAGES}[{index}]"
            if isinstance(stage, FixedStage):
                required.add(f"{prefix}.duration_ms")
            else:
                prefix += ".interval"
                required.update({f"{prefix}.repeats", f"{prefix}.work_ms"})
                if stage.interval.repeats.value != 1 or stage.interval.includes_final_rest.value is not False:
                    required.add(f"{prefix}.rest_ms")
    for path, _, datum in fields(data):
        count = path in COUNT_PATHS or path.endswith(".repeats")
        if not count and not path.endswith("_ms"):
            continue
        if datum.value is not None:
            checked.append(path)
            valid = valid_count(datum.value, int(path.endswith(".repeats"))) if count else datum.value >= 0
            if not valid:
                problems.append(path)
                facts[path] = datum.value
        elif path in required or (
            (not rest_week or not path.startswith("plan.session."))
            and datum.status in {"unknown", "ambiguous"}
        ):
            unresolved.append(path)
    minimum = data.constraints.min_occurrences_per_week.value
    maximum = data.constraints.max_occurrences_per_week.value
    if minimum is not None and maximum is not None and minimum > maximum:
        problems.extend([MIN_FREQUENCY, MAX_FREQUENCY])
        facts.update({MIN_FREQUENCY: minimum, MAX_FREQUENCY: maximum})
    intensity = data.plan.session.intensity.value
    if (
        intensity is not None and intensity.lower is not None and intensity.upper is not None
        and intensity.lower > intensity.upper
    ):
        problems.append(INTENSITY)
        facts.update(lower=intensity.lower, upper=intensity.upper)
    if problems:
        return finding(
            "DATA-01", "violation", list(dict.fromkeys(problems)),
            "명시된 시간·횟수 또는 하한과 상한이 유효하지 않습니다.", "input_contract", **facts,
        )
    if unresolved:
        return finding("DATA-01", "insufficient", unresolved, "수치의 값 또는 단위를 확인해야 합니다.", "input_contract")
    return finding(
        "DATA-01", "satisfied", checked,
        "확인 가능한 시간·횟수와 범위에 기본 정합성 오류가 없습니다.", "input_contract",
    )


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


def intensity_consistency(data, identified):
    rule = "INT-02"
    basis = "scale_definition"
    paths = [INTENSITY]
    intensity = data.plan.session.intensity.value
    if identified.status == "not_applicable" or intensity is None:
        return finding(rule, identified.status, identified.field_paths, identified.message, basis)
    value = intensity.value
    unit = intensity.unit
    expected_units = {
        "hrmax_percent": "%", "hrr_percent": "%", "heart_rate_bpm": "bpm", "rpe": "rpe",
    }
    expected = expected_units.get(intensity.kind)
    facts = {"kind": intensity.kind, "value": value, "unit": unit}
    if expected is not None and unit is not None and unit != expected:
        return finding(rule, "violation", paths, "수치 강도의 단위가 명시된 기준과 충돌합니다.", basis, **facts)
    lower, upper = intensity.lower, intensity.upper
    if lower is not None and upper is not None and lower > upper:
        return finding(rule, "insufficient", paths, "입력 범위의 하한이 상한을 초과합니다.", basis, **facts)
    outside = (lower is not None and value < lower) or (upper is not None and value > upper)
    if outside:
        return finding(
            rule, "violation", paths, "수치가 명시 범위를 벗어납니다.", basis, **facts, lower=lower, upper=upper,
        )
    if identified.status == "insufficient":
        return finding(rule, "insufficient", paths, identified.message, basis, **facts)
    if unit is None and intensity.kind != "rpe":
        return finding(rule, "insufficient", paths, "비교할 수치와 단위를 확인해야 합니다.", basis, **facts)
    if intensity.kind == "rpe":
        scale = RPE_SCALES.get(intensity.scale_name.strip().casefold())
        if scale is not None:
            scale_id, scale_lower, scale_upper = scale
            if intensity.scale_definition_id not in {None, scale_id}:
                return finding(rule, "insufficient", paths, "척도 이름과 정의의 연결을 확인해야 합니다.", basis, **facts)
            facts["scale_definition_id"] = scale_id
            if (scale_lower is not None and value < scale_lower) or (scale_upper is not None and value > scale_upper):
                return finding(
                    rule, "violation", paths, "수치가 확인된 척도 범위를 벗어납니다.", basis,
                    **facts, lower=scale_lower, upper=scale_upper,
                )
        elif lower is None and upper is None:
            return finding(rule, "insufficient", paths, "이 척도의 검증 가능한 범위가 없습니다.", basis, **facts)
    return finding(
        rule, "satisfied", paths, "수치와 단위가 확인 가능한 기준을 충족합니다.", basis, **facts, lower=lower, upper=upper,
    )


def frequency_check(data):
    rule = "FREQ-01"
    basis = "explicit_constraint"
    paths = [FREQUENCY, MIN_FREQUENCY, MAX_FREQUENCY]
    minimum = data.constraints.min_occurrences_per_week
    maximum = data.constraints.max_occurrences_per_week
    absent = {"missing", "not_applicable"}
    if minimum.status in absent and maximum.status in absent:
        return finding(rule, "not_applicable", paths[1:], "명시된 주간 횟수 제약이 없습니다.", basis)
    count, lower, upper = data.plan.occurrences_per_week.value, minimum.value, maximum.value
    if (
        not valid_count(count, 0)
        or (lower is not None and not valid_count(lower, 0))
        or (upper is not None and not valid_count(upper, 0))
        or (lower is not None and upper is not None and lower > upper)
    ):
        return finding(rule, "insufficient", paths, "유효한 주간 횟수와 제약 범위를 확인해야 합니다.", basis)
    facts = {"occurrences_per_week": count, "min_occurrences_per_week": lower, "max_occurrences_per_week": upper}
    if (lower is not None and count < lower) or (upper is not None and count > upper):
        return finding(rule, "violation", paths, "주간 횟수가 명시된 범위를 벗어납니다.", basis, **facts)
    if any(item.status not in absent | {"known"} for item in (minimum, maximum)):
        return finding(rule, "insufficient", paths, "명시된 횟수 제약의 값이 확정되지 않았습니다.", basis, **facts)
    return finding(rule, "satisfied", paths, "주간 횟수가 명시된 범위에 있습니다.", basis, **facts)


def list_constraint(rule, data, planned, blocked, paths, terms):
    basis = "explicit_constraint"
    if data.plan.occurrences_per_week.value == 0:
        return inactive(rule, basis)
    if blocked.status in {"missing", "not_applicable"} or blocked.value == []:
        return finding(rule, "not_applicable", paths[:1], "명시된 제외 항목이 없습니다.", basis)
    if planned.value == []:
        return finding(rule, "satisfied", paths, "계획에서 필요한 항목이 없다고 명시했습니다.", basis)
    if blocked.value is None or planned.value is None:
        return finding(rule, "insufficient", paths, "계획 항목과 제외 목록을 확인해야 합니다.", basis)
    requested = {item.strip().casefold() for item in planned.value}
    excluded = {item.strip().casefold() for item in blocked.value}
    requested_ids = {terms.get(item, item) for item in requested}
    excluded_ids = {terms.get(item, item) for item in excluded}
    conflicts = sorted((requested_ids & excluded_ids) - {""})
    if conflicts:
        return finding(rule, "violation", paths, "계획에 명시적으로 제외된 항목이 포함되어 있습니다.", basis, conflicts=conflicts)
    if (requested | excluded) - terms.keys():
        return finding(rule, "insufficient", paths, "서로 다른 표현이 같은 항목을 뜻하는지 확인해야 합니다.", basis)
    return finding(rule, "satisfied", paths, "계획의 항목이 명시된 제외 목록과 겹치지 않습니다.", basis)


def completeness(data, session, identified):
    path = []
    count = data.plan.occurrences_per_week.value
    if not valid_count(count, 0):
        path.append(FREQUENCY)
    if count != 0:
        if not data.plan.session.activities.value or any(not name.strip() for name in data.plan.session.activities.value):
            path.append(ACTIVITY)
        if session.value is None:
            path.extend(session.field_paths)
        if data.plan.session.intensity.value is None or identified.status == "insufficient":
            path.append(INTENSITY)
    if path:
        return finding("COMPLETE-01", "insufficient", path, "계획 검사에 필요한 정보가 확정되지 않았습니다.", "input_contract")
    if count == 0:
        return finding("COMPLETE-01", "satisfied", [FREQUENCY], "휴식 주의 횟수가 명시되었고 세션 검사를 생략했습니다.", "input_contract")
    return finding(
        "COMPLETE-01", "satisfied", [FREQUENCY, ACTIVITY, STAGES, INTENSITY],
        "주간 횟수·활동·시간·강도의 기본 정보가 있습니다.", "input_contract",
    )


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
    identification = intensity_identification(data)
    findings = [
        data_check(data),
        *time_findings(data, session),
        compare_time("TIME-03", data.plan.declared_weekly_elapsed_ms, DECLARED_WEEKLY, weekly, WEEKLY),
        frequency_check(data),
        list_constraint("EQUIP-01", data, data.plan.session.required_equipment,
                        data.constraints.unavailable_equipment, [UNAVAILABLE, EQUIPMENT], EQUIPMENT_TERMS),
        list_constraint("TYPE-01", data, data.plan.session.activities,
                        data.constraints.excluded_activities, [EXCLUDED, ACTIVITY], ACTIVITY_TERMS),
        identification,
        intensity_consistency(data, identification),
        completeness(data, session, identification),
    ]
    for result in findings:
        result.evidence = findings_evidence(result.field_paths, provenance or {})
    return RuleResult(session_elapsed_ms=session, weekly_elapsed_ms=weekly, findings=findings)
