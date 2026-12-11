import pytest

from backend.app.evidence import extracted_provenance
from backend.app.rules import audit
from backend.app.schemas import Datum, Intensity

from test_contract import CASES, fixture, read


def known(value):
    return Datum(status="known", value=value)


def outcome(data, rule_id):
    return next(finding for finding in audit(data).findings if finding.rule_id == rule_id)


def test_rule_book_matches_engine():
    ruleset = read("../rulesets/0.1.0.json")
    actual = audit(fixture("demo-interval-01")).findings
    assert [(item.rule_id, item.rule_version, item.basis) for item in actual] == [
        (rule["id"], rule["version"], rule["basis"]) for rule in ruleset["rules"]
    ]


@pytest.mark.parametrize(("final_rest", "elapsed", "time_status"), [
    (True, 510_000, "violation"),
    (False, 480_000, "satisfied"),
    (None, None, "insufficient"),
])
def test_interval_rest_and_declared_seconds(final_rest, elapsed, time_status):
    data = fixture("demo-interval-01")
    interval = data.plan.session.stages.value[1].interval
    interval.includes_final_rest = known(final_rest) if final_rest is not None else Datum(status="missing", value=None)
    result = audit(data)
    assert result.session_elapsed_ms.value == elapsed
    assert outcome(data, "TIME-01").status == time_status


def test_zero_rest_makes_final_rest_flag_irrelevant():
    data = fixture("demo-interval-01")
    interval = data.plan.session.stages.value[1].interval
    interval.rest_ms = known(0)
    interval.includes_final_rest = Datum(status="ambiguous", value=None, reason="원문의 설명이 상충함")
    assert audit(data).session_elapsed_ms.value == 420_000


@pytest.mark.parametrize("repeats", [-1, 0, 1.5])
def test_invalid_repeats_keep_audit_error_and_stop_arithmetic(repeats):
    data = fixture("demo-interval-01")
    data.plan.session.stages.value[1].interval.repeats = known(repeats)
    assert outcome(data, "DATA-01").status == "violation"
    assert audit(data).weekly_elapsed_ms.value is None


def test_rest_week_does_not_hide_invalid_supplied_template():
    data = fixture("demo-interval-01")
    data.plan.occurrences_per_week = known(0)
    data.plan.session.stages.value[1].interval.repeats = known(0)
    assert outcome(data, "DATA-01").status == "violation"
    assert outcome(data, "TIME-01").status == "not_applicable"
    assert outcome(data, "COMPLETE-01").status == "satisfied"
    assert outcome(data, "TIME-03").status == "violation"


def test_ambiguous_frequency_is_not_a_rest_week():
    data = fixture("demo-rest-week-01")
    data.plan.occurrences_per_week = Datum(
        status="ambiguous", value=None, reason="주 0회와 주 2회가 함께 명시됨", candidates=[0, 2],
    )
    assert audit(data).weekly_elapsed_ms.value is None
    assert outcome(data, "DATA-01").status == "insufficient"
    assert outcome(data, "COMPLETE-01").status == "insufficient"


def test_time_limit_exact_boundary_and_single_ms_violation():
    data = fixture("demo-time-fit-01")
    assert outcome(data, "TIME-02").status == "satisfied"
    data.constraints.max_session_elapsed_ms = known(1_199_999)
    assert outcome(data, "TIME-02").status == "violation"
    assert outcome(data, "TIME-01").status == "satisfied"
    data.constraints.max_session_elapsed_ms = Datum(status="unknown", value=None, reason="가용 시간을 아직 모름")
    assert outcome(data, "TIME-02").status == "insufficient"


def test_equivalent_seconds_preserve_normalized_time_and_findings():
    case = next(case for case in CASES if case.case_id == "demo-time-fit-01")
    original = fixture(case.case_id)
    data = original.model_copy(deep=True)
    cap = data.constraints.max_session_elapsed_ms
    cap.original_quantity.value = 1200
    cap.original_quantity.unit = "s"
    cap.evidence[0].quote = "1200초까지"
    provenance = extracted_provenance(
        data, {"plan_text": case.plan_text, "constraint_text": case.constraint_text.replace("20분", "1200초")},
    )
    assert audit(data, provenance).session_elapsed_ms == audit(original).session_elapsed_ms
    assert outcome(data, "TIME-02").status == outcome(original, "TIME-02").status


def test_frequency_one_sided_and_reversed_intervals():
    data = fixture("demo-time-fit-01")
    data.constraints.max_occurrences_per_week = known(2)
    data.constraints.min_occurrences_per_week = Datum(status="unknown", value=None, reason="하한 미정")
    assert outcome(data, "FREQ-01").status == "violation"
    data.constraints.min_occurrences_per_week = known(4)
    assert outcome(data, "DATA-01").status == "violation"
    assert outcome(data, "FREQ-01").status == "insufficient"


def test_explicit_exclusion_alias_vs_unresolved_label():
    data = fixture("demo-interval-01")
    data.constraints.unavailable_equipment = known(["treadmill"])
    assert outcome(data, "EQUIP-01").status == "violation"
    data.plan.session.required_equipment = known(["러닝 기구"])
    assert outcome(data, "EQUIP-01").status == "insufficient"
    data.plan.session.required_equipment = known([])
    assert outcome(data, "EQUIP-01").status == "satisfied"
    data.constraints.excluded_activities = known(["running"])
    assert outcome(data, "TYPE-01").status == "violation"


@pytest.mark.parametrize(("intensity", "status"), [
    ({"kind": "rpe", "value": 12, "unit": "rpe", "scale_name": "0-10"}, "violation"),
    ({"kind": "rpe", "value": 12, "unit": "rpe", "scale_name": "Borg CR10"}, "satisfied"),
    ({"kind": "rpe", "value": 5, "unit": "rpe", "scale_name": "Borg RPE 6-20"}, "violation"),
    ({"kind": "rpe", "value": 7, "unit": "rpe", "scale_name": "Custom scale"}, "insufficient"),
    ({"kind": "rpe", "value": 7, "unit": "rpe", "scale_name": "Custom", "lower": 1, "upper": 5}, "violation"),
    ({"kind": "hrmax_percent", "value": 60, "unit": "bpm"}, "violation"),
    ({"kind": "hrr_percent", "value": 60, "unit": "%"}, "satisfied"),
    ({"kind": "unspecified", "value": 60, "unit": "%"}, "insufficient"),
])
def test_intensity_basis_and_unit(intensity, status):
    data = fixture("demo-rpe-01")
    data.plan.session.intensity = known(Intensity.model_validate(intensity))
    assert outcome(data, "INT-02").status == status


@pytest.mark.parametrize("intensity", [
    {"kind": "heart_rate_bpm", "value": "모름", "unit": "bpm"},
    {"kind": "qualitative", "value": 60, "unit": None},
    {"kind": "qualitative", "value": " ", "unit": None},
])
def test_intensity_rejects_value_shape_mismatch(intensity):
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        Intensity.model_validate(intensity)


@pytest.mark.parametrize("intensity", [
    {"kind": "rpe", "value": 7, "unit": "bpm"},
    {"kind": "rpe", "value": 12, "unit": "rpe", "lower": 0, "upper": 10},
])
def test_unnamed_rpe_can_still_have_an_explicit_contradiction(intensity):
    data = fixture("demo-rpe-01")
    data.plan.session.intensity = known(Intensity.model_validate(intensity))
    assert outcome(data, "INT-01").status == "insufficient"
    assert outcome(data, "INT-02").status == "violation"


def test_ambiguous_stage_structure_is_not_valid_data():
    data = fixture("demo-time-fit-01")
    data.plan.session.stages = Datum(status="ambiguous", value=None, reason="준비운동의 포함 여부가 상충함")
    assert outcome(data, "DATA-01").status == "insufficient"
