import asyncio
import json
import shutil

from httpx import ASGITransport, AsyncClient
import pytest

from backend.app.evidence import sha256
from backend.app.fixtures import DATA, Fixtures, ReplayError
from backend.app.main import app
from backend.app.contracts import ReplayRequest
from backend.app.evidence import source_hash
from test_contract import CASES, MANIFEST, fixture, read


def call(method, path, **kwargs):
    async def request():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://audit.test") as client:
            return await client.request(method, f"/api/v1/{path}", **kwargs)
    return asyncio.run(request())


def seed_request(case_id="demo-time-cap-01"):
    case = next(case for case in CASES if case.case_id == case_id)
    return {
        "case_id": case_id,
        "fixture_id": MANIFEST[case_id]["fixture_id"],
        "constraint_text": case.constraint_text,
        "plan_text": case.plan_text,
    }


def test_list_health_and_rulesets():
    assert call("GET", "health").json()["status"] == "ok"
    cases = call("GET", "cases").json()
    assert all(case["synthetic"] and case["split"] == "development" for case in cases)
    assert len(cases) == 6
    assert len(call("GET", "rulesets").json()[0]["rules"]) == 10
    assert "gold" not in json.dumps(cases)


def test_replay_keeps_grounding_and_repeated_findings():
    request = seed_request()
    first = call("POST", "audits", json=request).json()
    second = call("POST", "audits", json=request).json()
    assert first["pipeline_status"] == "completed"
    assert first["run_id"] != second["run_id"]
    assert first["effective_input_hash"] == second["effective_input_hash"]
    assert first["result"] == second["result"]
    assert first["result"]["session_elapsed_ms"]["value"] == 1_800_000
    limit = next(item for item in first["result"]["findings"] if item["rule_id"] == "TIME-02")
    assert limit["status"] == "violation"
    assert limit["facts"] == {"max_session_elapsed_ms": 1_200_000, "session_elapsed_ms": 1_800_000}
    evidence = limit["evidence"][0]
    assert evidence["start"] == 9
    assert request[evidence["source_id"]][evidence["start"]:evidence["end"]] == "20분까지"


@pytest.mark.parametrize(("field", "value"), [
    ("fixture_id", "../manifest"), ("case_id", "missing-case"), ("schema_version", "0.9.0"),
    ("parser_version", "fixture-parser-0.0.1"), ("scope", "different_scope"),
    ("constraint_text", "🕒 세션 전체는 20분까지 가능하다. "), ("plan_text", None),
])
def test_stale_fixture_does_not_return_findings(field, value):
    request = seed_request()
    request[field] = value if value is not None else request[field] + "\r\n"
    result = call("POST", "audits", json=request).json()
    assert result["pipeline_status"] == "fixture_unavailable"
    assert result["extracted_snapshot"] is result["result"] is None


def test_extraction_failure_is_not_a_rule_violation():
    failure = read("cases/replay_failure.json")
    case = failure["case"]
    request = {
        "case_id": case["case_id"], "fixture_id": failure["fixture"]["fixture_id"],
        "plan_text": case["plan_text"], "constraint_text": case["constraint_text"],
    }
    failed = call("POST", "audits", json=request).json()
    assert failed["pipeline_status"] == "parse_failed"
    assert failed["result"] is None
    disabled = call("POST", "audits", json={**request, "parser_mode": "live"}).json()
    assert disabled["pipeline_status"] == "parser_disabled"
    assert disabled["result"] is None


@pytest.mark.parametrize(("mutation", "expected"), [
    ("tamper", "fixture_unavailable"), ("json", "parse_failed"),
    ("schema", "schema_failed"), ("evidence", "evidence_failed"),
])
def test_fixture_response_validation(tmp_path, mutation, expected):
    data = tmp_path / "data"
    shutil.copytree(DATA, data)
    manifest_path = data / "parser_fixtures/manifest.json"
    manifest = json.loads(manifest_path.read_bytes())
    request = ReplayRequest.model_validate(seed_request())
    stored = data / "parser_fixtures" / f"{request.fixture_id}.json"
    payload = json.loads(stored.read_bytes())
    if mutation in {"tamper", "json"}:
        stored.write_bytes(b"{")
    elif mutation == "schema":
        del payload["plan"]["occurrences_per_week"]
        stored.write_text(json.dumps(payload))
    else:
        payload["plan"]["occurrences_per_week"]["evidence"][0]["quote"] = "주 10회"
        stored.write_text(json.dumps(payload))
    if mutation != "tamper":
        manifest[request.case_id]["response_sha256"] = sha256(stored.read_bytes())
        manifest_path.write_text(json.dumps(manifest))
    with pytest.raises(ReplayError) as raised:
        Fixtures(data).replay(request, source_hash(request.constraint_text, request.plan_text))
    assert raised.value.status == expected


def test_manual_override_has_distinct_provenance_and_preserves_snapshot():
    request = seed_request()
    first = call("POST", "audits", json=request).json()
    field = "constraints.max_session_elapsed_ms"
    override = {
        "field_path": field, "new_value": 2_400_000, "author": "test",
        "reason": "가상 제약을 변경함", "input_sha256": first["input_sha256"],
    }
    updated = call("POST", "audits", json={**request, "overrides": [override]}).json()
    assert updated["pipeline_status"] == "completed"
    assert updated["input_sha256"] == first["input_sha256"]
    assert updated["effective_input_hash"] != first["effective_input_hash"]
    assert updated["extracted_snapshot"] == first["extracted_snapshot"]
    origin = updated["effective_input"]["provenance"][field]
    assert origin["provenance_type"] == "manual_override" and not origin["spans"]
    assert updated["overrides"][0]["override_id"] == origin["override_id"]
    assert updated["override_count"] == 1
    rule = next(rule for rule in updated["result"]["findings"] if rule["rule_id"] == "TIME-02")
    assert rule["status"] == "satisfied"
    assert all(item["source_id"] != "constraint_text" for item in rule["evidence"])
    stale = call("POST", "audits", json={
        **request, "overrides": [{**override, "input_sha256": "0" * 64}],
    }).json()
    assert stale["pipeline_status"] == "invalid_override" and stale["result"] is None


def test_modifying_stage_never_uses_its_original_quote_as_effective_evidence():
    request = seed_request()
    override = {
        "field_path": "plan.session.stages[1].duration_ms", "new_value": 600_000,
        "author": "test", "reason": "본운동 시간 직접 변경",
        "input_sha256": source_hash(request["constraint_text"], request["plan_text"]),
    }
    result = call("POST", "audits", json={**request, "overrides": [override]}).json()
    assert result["pipeline_status"] == "completed"
    assert result["result"]["session_elapsed_ms"]["value"] == 1_200_000
    assert all("본운동 20분" not in ref["quote"] for finding in result["result"]["findings"] for ref in finding["evidence"])
    assert not result["effective_input"]["structure"]["plan"]["session"]["stages"]["evidence"]
    assert "본운동 20분" in result["extracted_snapshot"]["structure"]["plan"]["session"]["stages"]["evidence"][0]["quote"]


def strip_evidence(value):
    if isinstance(value, dict):
        return {key: strip_evidence(item) for key, item in value.items() if key != "evidence"}
    if isinstance(value, list):
        return [strip_evidence(item) for item in value]
    return value


def test_structured_route_preserves_json_pointer_without_source_quotes():
    structured = fixture("demo-time-fit-01").model_dump(mode="json", exclude_unset=True)
    claimed = call("POST", "audits/structured", json={"case_id": "test-structured", "input": structured})
    assert claimed.status_code == 422
    authored = strip_evidence(structured)
    body = call("POST", "audits/structured", json={"case_id": "test-structured", "input": authored}).json()
    assert body["pipeline_status"] == "completed"
    assert body["parser_mode"] == "structured" and body["extracted_snapshot"] is None
    assert body["structured_input"] == authored
    origin = body["effective_input"]["provenance"]["plan.session.stages[0].duration_ms"]
    assert origin["provenance_type"] == "structured_authored"
    assert origin["pointer"] == "/plan/session/stages/value/0/duration_ms"
    assert origin["spans"] == []


def test_invalid_unicode_is_transport_failure():
    payload = {**seed_request(), "plan_text": "\ud800"}
    response = call("POST", "audits", content=json.dumps(payload), headers={"Content-Type": "application/json"})
    assert response.status_code == 422
    assert response.json()["pipeline_status"] == "schema_failed"


def test_openapi_documents_schema_failure():
    for path in ("/api/v1/audits", "/api/v1/audits/structured"):
        schema = app.openapi()["paths"][path]["post"]["responses"]["422"]["content"]["application/json"]["schema"]
        assert schema["$ref"] == "#/components/schemas/SchemaError"
