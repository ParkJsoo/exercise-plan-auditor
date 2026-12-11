import json

import httpx
import pytest

from backend.app.evidence import sha256, source_hash
from backend.app.llm_parser import SCHEMA, remaining_schema
from backend.app.schemas import Case
from backend.app.source_cues import explicit_fields
from evals.llm_audit import load_sources, local_model_digest, run, score_case
from test_contract import CASES, fixture


def source_case():
    return next(case for case in CASES if case.case_id == "demo-time-cap-01")


def model_answer():
    def original_quantities(node):
        if isinstance(node, list):
            return [original_quantities(item) for item in node]
        if not isinstance(node, dict):
            return node
        for key, value in node.items():
            if key.endswith("_ms") and isinstance(value, dict) and value["status"] == "known":
                value["value"] = value.pop("original_quantity")
            else:
                node[key] = original_quantities(value)
        return node

    return original_quantities(fixture(source_case().case_id).model_dump(mode="json"))


def model_response(structured):
    return {"done": True, "done_reason": "stop", "message": {"content": json.dumps(structured, ensure_ascii=False)}}


def without_cues(case, model_output):
    for *parents, key in explicit_fields(case.constraint_text, case.plan_text):
        node = model_output
        for parent in parents:
            node = node[parent]
        node.pop(key)
    return model_output


def client_for(handler):
    return httpx.Client(base_url="http://127.0.0.1:11434", transport=httpx.MockTransport(handler))


def test_inference_receives_original_sources_and_passes_grounded_data_to_rules():
    case = source_case()

    def handler(request):
        assert request.url.path == "/api/chat"
        body = json.loads(request.content)
        cues = explicit_fields(case.constraint_text, case.plan_text)
        assert body["format"] == remaining_schema(cues) and body["format"] != SCHEMA and body["stream"] is False
        assert "tools" not in body
        assert json.loads(body["messages"][1]["content"]) == {
            "constraint_text": case.constraint_text, "plan_text": case.plan_text,
        }
        return httpx.Response(200, json=model_response(without_cues(case, model_answer())))

    with client_for(handler) as client:
        result = score_case(client, "local-test", case)
    assert result["pipeline_status"] == "completed"
    assert result["result"]["session_elapsed_ms"]["value"] == 1_800_000
    cap = result["extracted_snapshot"]["constraints"]["max_session_elapsed_ms"]
    assert cap["value"] == 1_200_000
    assert cap["original_quantity"] == {"value": 20, "unit": "min"}
    finding = next(item for item in result["result"]["findings"] if item["rule_id"] == "TIME-02")
    assert finding["status"] == "violation"
    assert any(span["quote"] == "20분까지" for span in finding["evidence"])


def test_session_total_cannot_be_reused_as_an_undeclared_weekly_total():
    case = source_case()
    answer = model_answer()
    answer["plan"]["declared_weekly_elapsed_ms"] = {
        "status": "known", "value": {"value": 30, "unit": "min"},
        "evidence": [{"source_id": "plan_text", "quote": "세션 전체 30분"}],
    }
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == "completed"
    assert record["extracted_snapshot"]["plan"]["declared_weekly_elapsed_ms"]["status"] == "missing"
    assert record["result"]["weekly_elapsed_ms"]["value"] == 5_400_000
    assert next(item for item in record["result"]["findings"] if item["rule_id"] == "TIME-03")["status"] == "not_applicable"


@pytest.mark.parametrize(("stages", "number", "expected"), [
    ("준비 3분, 본운동 12분, 정리 3분.", 18, 1_080_000),
    ("준비 2분, 본운동 6분, 명시 휴식 1ms, 정리 2분.", 10, 600_001),
])
def test_stage_sum_is_calculated_without_inventing_a_declared_session_total(stages, number, expected):
    case = source_case().model_copy(update={"plan_text": f"주 3회 걷기. {stages} 강도는 HRmax의 60%."})
    answer = model_answer()
    answer["plan"]["session"]["declared_elapsed_ms"] = {
        "status": "known", "value": {"value": number, "unit": "min"},
        "evidence": [{"source_id": "plan_text", "quote": stages}],
    }
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == "completed"
    assert record["extracted_snapshot"]["plan"]["session"]["declared_elapsed_ms"]["status"] == "missing"
    assert record["result"]["session_elapsed_ms"]["value"] == expected
    assert next(item for item in record["result"]["findings"] if item["rule_id"] == "TIME-01")["status"] == "not_applicable"


@pytest.mark.parametrize("quote_is_total", [True, False])
def test_session_total_quote_does_not_reuse_the_same_number_from_a_stage(quote_is_total):
    raw = source_case()
    case = raw.model_copy(update={"plan_text": raw.plan_text.replace("세션 전체 30분", "소요 시간은 20분")})
    answer = model_answer()
    answer["plan"]["session"]["declared_elapsed_ms"] = {
        "status": "known", "value": {"value": 20, "unit": "min"},
        "evidence": [{"source_id": "plan_text", "quote": "20분", "occurrence": int(quote_is_total)}],
    }
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    if quote_is_total:
        assert record["pipeline_status"] == "completed"
        assert next(item for item in record["result"]["findings"] if item["rule_id"] == "TIME-01")["status"] == "violation"
    else:
        assert record["pipeline_status"] == "evidence_failed"
        assert "result" not in record


def test_activity_omitted_by_model_is_read_from_a_development_schedule():
    case = source_case().model_copy(update={
        "plan_text": source_case().plan_text.replace("주 3회 걷기.", "주 3회 수중 걷기."),
    })
    answer = model_answer()
    answer["plan"]["session"]["activities"] = {"status": "missing", "value": None}
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == "completed"
    activity = record["extracted_snapshot"]["plan"]["session"]["activities"]
    assert activity["value"] == ["수중 걷기"]
    assert activity["evidence"][0]["quote"] == "수중 걷기"


def test_explicit_required_equipment_is_checked_even_when_model_omits_it():
    case = source_case().model_copy(update={
        "constraint_text": source_case().constraint_text + " 트레드밀은 이용할 수 없다.",
        "plan_text": source_case().plan_text + " 트레드밀이 필요하다.",
    })
    answer = model_answer()
    answer["constraints"]["unavailable_equipment"] = {
        "status": "known", "value": ["트레드밀"],
        "evidence": [{"source_id": "constraint_text", "quote": "트레드밀은 이용할 수 없다"}],
    }
    answer["plan"]["session"]["required_equipment"] = {"status": "missing", "value": None}
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == "completed"
    data = record["extracted_snapshot"]["plan"]["session"]["required_equipment"]
    assert data["value"] == ["트레드밀"]
    finding = next(item for item in record["result"]["findings"] if item["rule_id"] == "EQUIP-01")
    assert finding["status"] == "violation"
    assert {(ref["source_id"], ref["quote"]) for ref in finding["evidence"]} == {
        ("constraint_text", "트레드밀은 이용할 수 없다"), ("plan_text", "트레드밀이 필요하다"),
    }


def test_model_equipment_list_is_kept_when_other_equipment_is_also_present():
    case = source_case().model_copy(update={
        "constraint_text": source_case().constraint_text + " 매트는 이용할 수 없다.",
        "plan_text": source_case().plan_text + " 트레드밀이 필요하다. 매트도 챙긴다.",
    })
    answer = model_answer()
    answer["constraints"]["unavailable_equipment"] = {
        "status": "known", "value": ["매트"],
        "evidence": [{"source_id": "constraint_text", "quote": "매트는 이용할 수 없다"}],
    }
    answer["plan"]["session"]["required_equipment"] = {
        "status": "known", "value": ["트레드밀", "매트"],
        "evidence": [
            {"source_id": "plan_text", "quote": "트레드밀이 필요하다"},
            {"source_id": "plan_text", "quote": "매트도 챙긴다"},
        ],
    }
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == "completed"
    assert record["extracted_snapshot"]["plan"]["session"]["required_equipment"]["value"] == ["트레드밀", "매트"]
    assert next(item for item in record["result"]["findings"] if item["rule_id"] == "EQUIP-01")["status"] == "violation"


@pytest.mark.parametrize("quote_is_weekly", [True, False])
def test_weekly_time_quote_must_cite_the_amount_in_the_weekly_clause(quote_is_weekly):
    case = source_case().model_copy(update={
        "plan_text": source_case().plan_text + " 일주일을 합치면 30분이다.",
    })
    answer = model_answer()
    answer["plan"]["declared_weekly_elapsed_ms"] = {
        "status": "known", "value": {"value": 30, "unit": "min"},
        "evidence": [{"source_id": "plan_text", "quote": "30분", "occurrence": int(quote_is_weekly)}],
    }
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    if quote_is_weekly:
        assert record["pipeline_status"] == "completed"
        assert next(item for item in record["result"]["findings"] if item["rule_id"] == "TIME-03")["status"] == "violation"
    else:
        assert record["pipeline_status"] == "evidence_failed"
        assert "result" not in record


def test_an_unrecognized_weekly_time_token_cannot_abort_a_valid_other_quote():
    raw = source_case()
    case = raw.model_copy(update={"plan_text": raw.plan_text + " 일주일 30 mın. 일주일 30분."})
    answer = model_answer()
    answer["plan"]["declared_weekly_elapsed_ms"] = {
        "status": "known", "value": {"value": 30, "unit": "min"},
        "evidence": [{"source_id": "plan_text", "quote": "일주일 30분"}],
    }
    with client_for(lambda _: httpx.Response(200, json=model_response(without_cues(case, answer)))) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == "completed"
    assert record["extracted_snapshot"]["plan"]["declared_weekly_elapsed_ms"]["value"] == 1_800_000


@pytest.mark.parametrize(("variant", "expected"), [
    ("unreachable", "provider_error"),
    ("incomplete", "incomplete"),
    ("invalid_json", "parse_failed"),
    ("missing_field", "schema_failed"),
    ("unsupported_unit", "normalization_failed"),
    ("false_quote", "evidence_failed"),
    ("different_time_in_real_quote", "evidence_failed"),
    ("different_count_in_real_quote", "evidence_failed"),
    ("duplicate_numeric_key", "parse_failed"),
    ("redeclared_source_cue", "schema_failed"),
])
def test_parser_failure_never_emits_rule_results(variant, expected):
    case = source_case().model_copy(update={
        "constraint_text": "세션 가용 시간: 20분으로 정했다.",
        "plan_text": source_case().plan_text.replace("주 3회", "한 주에 3회"),
    })
    reply = model_answer()
    if variant != "redeclared_source_cue":
        reply = without_cues(case, reply)
    cap = reply["constraints"]["max_session_elapsed_ms"]
    cap["evidence"][0]["quote"] = "20분으로 정했다"
    reply["plan"]["occurrences_per_week"]["evidence"][0]["quote"] = "한 주에 3회"
    if variant == "missing_field":
        del reply["plan"]["occurrences_per_week"]
    if variant == "unsupported_unit":
        cap["value"]["unit"] = "weeks"
    if variant == "false_quote":
        cap["evidence"][0]["quote"] = "원문에 없는 인용"
    if variant == "different_time_in_real_quote":
        cap["value"]["value"] = 40
    if variant == "different_count_in_real_quote":
        reply["plan"]["occurrences_per_week"]["value"] = 4
    envelope = model_response(reply)
    if variant == "incomplete":
        envelope["done_reason"] = "length"
    if variant == "invalid_json":
        envelope["message"]["content"] = "결과는 다음과 같습니다. {"
    if variant == "duplicate_numeric_key":
        envelope["message"]["content"] = envelope["message"]["content"].replace('"value": 20', '"value": 20, "value": 40', 1)

    with client_for(lambda _request: httpx.Response(
        503 if variant == "unreachable" else 200, json=envelope,
    )) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == expected
    assert "result" not in record and "extracted_snapshot" not in record


def test_an_unrecognized_time_label_does_not_interrupt_following_cases():
    reply = model_answer()
    cap = reply["constraints"]["max_session_elapsed_ms"]
    cap["evidence"][0]["quote"] = "20 mın"
    raw = source_case()
    case = raw.model_copy(update={"constraint_text": "세션 가용 시간: 20 mın으로 정했다."})
    reply = without_cues(case, reply)
    with client_for(lambda _request: httpx.Response(200, json=model_response(reply))) as client:
        record = score_case(client, "local-test", case)
    assert record["pipeline_status"] == "evidence_failed"
    assert "result" not in record


def write_fixture(tmp_path, case):
    (tmp_path / "development").mkdir()
    source = json.dumps([case.model_dump()]).encode()
    (tmp_path / "development/cases.json").write_bytes(source)
    meta = {
        "scope": case.scope, "schema_version": "1.0.0",
        "input_hash_algorithm": "utf8-length-prefix-sha256-v1", "dataset_version": case.dataset_version,
        "splits": {"development": {
            "sha256": {"cases.json": sha256(source)},
            "cases": {case.case_id: {
                "family_id": case.family_id,
                "input_sha256": source_hash(case.constraint_text, case.plan_text),
            }},
        }},
    }
    (tmp_path / "manifest.json").write_text(json.dumps(meta))


def test_source_loader_does_not_require_gold_or_open_holdout(tmp_path):
    case = source_case()
    write_fixture(tmp_path, case)
    assert load_sources(tmp_path, "development") == [case]
    with pytest.raises(ValueError, match="개발·검증 분할"):
        load_sources(tmp_path, "holdout")
    original = tmp_path / "development/cases.json"
    original.write_bytes(original.read_bytes() + b"\n")
    with pytest.raises(ValueError, match="해시"):
        load_sources(tmp_path, "development")


def test_mislabeled_case_never_reaches_parser(tmp_path):
    holdout = Case.model_validate({**source_case().model_dump(), "split": "holdout"})
    write_fixture(tmp_path, holdout)
    with pytest.raises(ValueError, match="분할"):
        load_sources(tmp_path, "development")


def test_cloud_alias_is_rejected_even_when_the_name_looks_local():
    with client_for(lambda _request: httpx.Response(200, json={
        "models": [{"name": "local-test", "digest": "abc", "remote_model": "cloud-model"}],
    })) as client:
        with pytest.raises(ValueError, match="로컬 모델"):
            local_model_digest(client, "local-test")


def test_run_retains_status_and_ignores_provider_thinking(tmp_path):
    envelope = model_response(without_cues(source_case(), model_answer()))
    envelope["message"]["thinking"] = "Do not include in audit artifacts."

    def handler(request):
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": "local-test", "digest": "model-digest"}]})
        return httpx.Response(200, json=envelope)

    with client_for(handler) as client:
        assert run(client, "local-test", [source_case()], tmp_path) == {"completed": 1}
    directory, = tmp_path.iterdir()
    manifest = json.loads((directory / "manifest.json").read_bytes())
    assert manifest["model_digest"] == "model-digest"
    assert manifest["split"] == "development"
    assert json.loads((directory / "summary.json").read_bytes())["total"] == 1
    assert "Do not include" not in (directory / "cases.jsonl").read_text()
