import pytest

from backend.app.source_cues import (
    exact_intensity, exact_stages, explicit_fields, required_equipment, scheduled_activity, session_amount_spans,
    weekly_amount_spans,
)


def test_fixed_stages_preserve_original_order_and_different_units():
    text = "준비 70초, 본운동 3분, 명시 휴식 1ms, 정리 15초. 세션 합계는 따로 계산한다."
    parsed = exact_stages(text)
    items = parsed["value"]
    assert [stage["phase"] for stage in items] == ["warmup", "main", "rest", "cooldown"]
    assert [stage["duration_ms"]["value"] for stage in items] == [
        {"value": 70, "unit": "s"}, {"value": 3, "unit": "min"},
        {"value": 1, "unit": "ms"}, {"value": 15, "unit": "s"},
    ]
    assert all(stage["duration_ms"]["evidence"][0]["quote"] in text for stage in items)


@pytest.mark.parametrize(("final", "status", "included"), [
    ("마지막 휴식은 생략한다", "known", False),
    ("마지막 휴식도 포함한다", "known", True),
    ("마지막 휴식은 포함하지 않는다", "known", False),
    ("마지막 휴식은 생략하지 않는다", "known", True),
    ("마지막 휴식은 포함할지 미정이다", "unknown", None),
    ("마지막 휴식 여부 미정", "unknown", None),
    ("최종 세트 후에는 쉬지 않는다", "known", False),
    ("마지막 운동 뒤 바로 쉬지 않는다", "known", False),
    ("마지막 반복 뒤에는 휴식을 취한다", "known", True),
])
def test_interval_repeats_and_final_rest_have_separate_evidence(final, status, included):
    text = f"주 3회 걷기. 준비 15초, 45초 운동과 20초 휴식을 2회 반복하고 {final}. 정리 2분."
    parsed = exact_stages(text)
    assert [stage["kind"] for stage in parsed["value"]] == ["fixed", "interval", "fixed"]
    interval = parsed["value"][1]["interval"]
    assert interval["repeats"]["value"] == 2
    assert interval["work_ms"]["value"] == {"value": 45, "unit": "s"}
    assert interval["rest_ms"]["value"] == {"value": 20, "unit": "s"}
    assert interval["includes_final_rest"]["status"] == status
    assert interval["includes_final_rest"]["value"] is included


@pytest.mark.parametrize("final", ["포함 또는 생략", "포함해도 된다"])
def test_optional_final_rest_is_not_fixed(final):
    text = f"준비 15초, 45초 운동과 20초 휴식을 2회 반복. 마지막 휴식은 {final}. 정리 2분."
    assert exact_stages(text) is None


@pytest.mark.parametrize("final", [
    "마지막 운동 뒤에는 쉰다, 아니면 바로 정리한다.",
    "마지막 반복 뒤에는 휴식을 취한다. 마지막 세트 뒤 쉴지는 미정이다.",
])
def test_alternative_or_separate_unresolved_final_rest_is_not_fixed(final):
    assert exact_stages(f"준비 15초. 운동 45초와 휴식 20초를 2회 반복한다. {final} 정리 2분.") is None


def test_a_single_named_interval_with_explicitly_no_rest_keeps_its_shape():
    plan = "준비 2분. 인터벌: 운동 75초를 1회만 실시하고 휴식 없이 마친다. 정리 1분."
    value = exact_stages(plan)["value"][1]
    assert value["kind"] == "interval"
    assert value["interval"]["repeats"]["value"] == 1
    assert value["interval"]["work_ms"]["value"] == {"value": 75, "unit": "s"}
    assert value["interval"]["rest_ms"]["status"] == "not_applicable"
    assert value["interval"]["includes_final_rest"]["value"] is False
    assert exact_stages(plan.replace("1회만", "3회")) is None
    assert exact_stages(plan.replace("마친다.", "마친다, 또는 2회 한다.")) is None


def test_custom_scale_preserves_its_own_limits_and_literal_source():
    phrase = "개인 강도 척도는 2~7점이며 점수는 8점이다."
    parsed = exact_intensity(phrase)
    assert parsed["value"] == {
        "kind": "rpe", "value": 8, "unit": "rpe", "scale_name": "개인 강도 척도", "lower": 2, "upper": 7,
    }
    assert parsed["evidence"][0]["quote"] in phrase
    assert exact_intensity(phrase.replace("8점", "8점 또는 5점")) is None
    assert exact_intensity(phrase.replace("8점", "8점쯤")) is None
    assert exact_intensity(phrase.replace("8점", "8점/10점")) is None


def test_an_unrelated_weekly_alternative_does_not_hide_explicit_intensity():
    parsed = exact_intensity("주 2회 또는 4회, 본운동 강도는 가볍게.")
    assert parsed["value"]["kind"] == "qualitative"
    assert exact_intensity("강도는 가볍게, 또는 힘들게 걷는다.") is None
    assert exact_intensity("회복 주간에는 가볍게 걷는다, 보통은 더 힘들게 걷는다.") is None


@pytest.mark.parametrize(("phrase", "kind", "amount", "scale"), [
    ("강도는 HRR의 55%.", "hrr_percent", 55, None),
    ("본운동은 심박수 64%.", "unspecified", 64, None),
    ("Borg RPE 6–20 척도에서 5로 적었다.", "rpe", 5, "Borg RPE 6–20"),
    ("본운동 강도는 Borg CR10 척도로 12다.", "rpe", 12, "Borg CR10"),
    ("운동 강도는 RPE 7.", "rpe", 7, None),
])
def test_intensity_preserves_explicit_basis_and_number(phrase, kind, amount, scale):
    value = exact_intensity(phrase)["value"]
    assert (value["kind"], value["value"], value.get("scale_name")) == (kind, amount, scale)


def test_conflicting_duration_or_intensity_stays_unresolved():
    text = "주 2회 걷기. 준비 3분, 본운동 12, 정리 4분. HRmax 60% 또는 HRR 50%."
    cues = explicit_fields("매회 19분 이내.", text)
    stage = cues[("plan", "session", "stages")]["value"][1]
    assert stage["duration_ms"]["status"] == "ambiguous"
    assert ("plan", "session", "intensity") not in cues
    assert cues[("plan", "declared_weekly_elapsed_ms")]["status"] == "missing"


def test_preannotated_stages_are_valid_canonical_extraction():
    plan = "준비 3분, 운동 60초와 휴식 30초를 0회 반복한 뒤 마지막 휴식 포함. 정리 2분."
    stages = exact_stages(plan)
    # An explicitly invalid repeat count is preserved for DATA-01.
    assert stages["value"][1]["interval"]["repeats"]["value"] == 0


def test_stated_time_totals_stay_separate():
    cues = explicit_fields("24분까지 가능하다.", "준비 3분, 본운동 16분, 정리 4분. 세션 합계 23분, 주간 전체 69분.")
    assert cues[("plan", "session", "declared_elapsed_ms")]["value"] == {"value": 23, "unit": "min"}
    assert cues[("plan", "declared_weekly_elapsed_ms")]["value"] == {"value": 69, "unit": "min"}


def test_session_and_weekly_constraints_require_their_own_scope():
    cues = explicit_fields("주간 전체 20분 이내. 세션 내 인터벌을 최소 3회 실시.", "주 3회 이하로 걷는다.")
    assert ("constraints", "max_session_elapsed_ms") not in cues
    assert ("constraints", "min_occurrences_per_week") not in cues
    assert ("plan", "occurrences_per_week") not in cues
    cues = explicit_fields("한 세션에서 본운동은 20분 이내로 한다.", "주 3회 걷는다.")
    assert ("constraints", "max_session_elapsed_ms") not in cues


@pytest.mark.parametrize("constraint", [
    "세션 전체에서 본운동은 20분 이내로 한다.",
    "준비운동과 정리운동까지 모두 포함해 총 30분이니 본운동은 20분 이내로 한다.",
])
def test_main_phase_cap_does_not_cap_the_whole_session(constraint):
    assert ("constraints", "max_session_elapsed_ms") not in explicit_fields(constraint, "")


def test_extra_stage_duration_falls_back_to_model():
    assert exact_stages("준비 5분, 본운동 40분, 스텝박스 15분, 정리 5분.") is None
    assert exact_stages("준비 5분 또는 10분, 본운동 40분, 정리 5분.") is None
    assert exact_stages("준비 5분 미만, 본운동 15분, 정리 5분.") is None


def test_unrecognized_total_wording_is_not_marked_missing():
    cues = explicit_fields("매회 55분 이내.", "준비 3분, 본운동 17분, 정리 4분. 총 20분이다. 일주일을 합치면 65분이다.")
    assert ("plan", "session", "declared_elapsed_ms") not in cues
    assert ("plan", "declared_weekly_elapsed_ms") not in cues


@pytest.mark.parametrize("total", ["세션 합계는 미정이다.", "모두 합쳐 몇 분인지는 아직 모른다."])
def test_stage_times_do_not_turn_an_unresolved_total_into_missing(total):
    cues = explicit_fields("", f"주 2회 걷기. 준비 5분, 본운동 20분, 정리 5분. {total}")
    assert ("plan", "session", "stages") in cues
    assert ("plan", "session", "declared_elapsed_ms") not in cues


@pytest.mark.parametrize("text", [
    "준비운동은 5분, 본운동은 20분, 정리운동은 5분.",
    "세션 전체 25분 이내로 한다.",
    "주간 최대 60분이다.",
    "본운동 소요 시간은 15분이다.",
    "본운동에 총 20분이 걸린다.",
    "정리운동이 5분 걸린다.",
    "세션 전체 30분인가?",
])
def test_session_total_scope_rejects_stage_times_and_limits(text):
    assert list(session_amount_spans(text)) == []


def test_aggregate_of_all_three_labeled_phases_is_an_explicit_session_total():
    text = "준비·본운동·정리 합계 30분이다."
    assert [amount[0] for amount in session_amount_spans(text)] == ["30분"]


@pytest.mark.parametrize("text", [
    "주 2회 수영. 일주일을 합치면 60분이다. 한 세션은 30분이다.",
    "매주 세션당 30분, 주간 시간은 60분.",
    "세션 30분, 60분(주간 합계).",
    "주 3회 걷고 모두 합쳐 60분이다.",
    "이번 주 3회, 총 60분이다.",
    "이번 주에 3회, 총 60분이다.",
])
def test_weekly_scope_uses_the_time_literal_in_its_own_clause(text):
    assert [amount[0] for amount in weekly_amount_spans(text)] == ["60분"]
    cue = explicit_fields("", text).get(("plan", "declared_weekly_elapsed_ms"))
    assert cue is None or cue["status"] == "known"


@pytest.mark.parametrize("text", [
    "매주 2회 걷기. 한 세션은 30분이다.",
    "주간 합계는 미정. 이번 주 세션당 30분.",
    "주당 최대 60분을 목표로 한다.",
    "일주일 동안 30분씩 주 3회 걷는다.",
    "주 3회 걷기, 준비 5분, 본운동 20분, 정리 5분, 총 30분.",
])
def test_weekly_scope_does_not_accept_session_times_or_limits(text):
    assert list(weekly_amount_spans(text)) == []


@pytest.mark.parametrize("text", ["주간 총 30분씩 걷는다.", "주간 전체 90분을 목표로 한다."])
def test_weekly_labels_do_not_make_per_occurrence_times_or_goals_known(text):
    assert ("plan", "declared_weekly_elapsed_ms") not in explicit_fields("", text)
    assert list(weekly_amount_spans(text)) == []


@pytest.mark.parametrize(("text", "activity"), [
    ("주 2회 언덕 달리기를 한다. 준비 3분.", "언덕 달리기"),
    ("종목: 수중 걷기. 준비 3분.", "수중 걷기"),
    ("저녁에 주 2회 로잉.", "로잉"),
    ("주 2회 가볍게 걷기.", "걷기"),
])
def test_scheduled_activity_preserves_the_source_wording(text, activity):
    datum = scheduled_activity(text)
    assert datum["value"] == [activity]
    assert datum["evidence"][0]["quote"] == activity


@pytest.mark.parametrize("text", [
    "주 2회 걷기 또는 수영.",
    "주 2회 걷기. 본운동은 수영으로 한다.",
    "주 2회 걷기. 본운동은 계단 오르기를 한다.",
    "주 2회 걷기. 본운동: 계단 오르기.",
    "주 2회 걷기. 종목: 계단 오르기.",
    "예시: 주 2회 수영.",
    "주 2회 걷기 후보.",
    "주 2회 미정.",
])
def test_scheduled_activity_leaves_uncertain_or_multiple_activities_to_model(text):
    assert scheduled_activity(text) is None


def test_equipment_declarations_preserve_names_and_quotes():
    text = "필요 장비: Treadmill과로잉 머신. 실내 자전거가 필요합니다."
    datum = required_equipment(text)
    assert datum["value"] == ["Treadmill", "로잉 머신", "실내 자전거"]
    assert [ref["quote"] for ref in datum["evidence"]] == ["필요 장비: Treadmill과로잉 머신", "실내 자전거가 필요합니다"]


@pytest.mark.parametrize("text", [
    "트레드밀이 필요하지 않다.",
    "트레드밀이 필요하다?",
    "트레드밀 또는 로잉 머신이 필요하다.",
    "트레드밀이 필요하다. 수영 모자도 필요하다.",
    "트레드밀이 필요하다. 예시: 로잉 머신이 필요하다.",
    "트레드밀이 필요하다. 실내 자전거는 아직 미정이다.",
    "트레드밀이 필요하다. 매트도 챙긴다.",
    "예시로만 적는다. 트레드밀이 필요하다. 실제로는 맨몸으로 한다.",
    "지난주 계획. 트레드밀이 필요하다. 이번 주 계획. 주 3회 걷기.",
    "이번 주 계획. 주 3회 걷기. 다음 주 계획. 트레드밀이 필요하다.",
    "트레드밀에서 걷기 20분.",
])
def test_equipment_leaves_mixed_or_unconfirmed_requirements_to_model(text):
    assert required_equipment(text) is None


def test_phase_specific_or_negated_intensity_requires_model():
    assert exact_intensity("가볍게 준비 2분, 본운동 20분, 정리 2분.") is None
    assert exact_intensity("강도는 Borg CR10 척도로 12가 아니라 7을 사용한다.") is None
    assert exact_intensity("강도는 HRmax 60% 이하.") is None
