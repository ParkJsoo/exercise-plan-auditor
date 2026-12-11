import asyncio

from httpx import ASGITransport, AsyncClient
import pytest

from backend.app import main
from backend.app.evidence import extracted_provenance, source_hash
from backend.app.llm_parser import ExtractionFailure
from test_contract import CASES, fixture


def post(plan, *, host="127.0.0.1", peer="127.0.0.1", **body):
    async def request():
        transport = ASGITransport(app=main.app, client=(peer, 5000))
        async with AsyncClient(transport=transport, base_url=f"http://{host}") as client:
            return await client.post("/api/v1/audits/text", json={"plan_text": plan, **body})

    return asyncio.run(request())


def test_text_audit_returns_the_actual_rule_calculation_and_source(monkeypatch):
    case = next(item for item in CASES if item.case_id == "demo-time-cap-01")
    sources = {"plan_text": case.plan_text, "constraint_text": case.constraint_text}
    structure = fixture(case.case_id)
    monkeypatch.setenv("AUDITOR_OLLAMA_MODEL", "local-test")
    monkeypatch.setenv("AUDITOR_OLLAMA_PORT", "11444")

    def verify_model(client, name):
        assert str(client.base_url) == "http://127.0.0.1:11444"
        assert client.trust_env is False and name == "local-test"
        return "digest"

    def parse(_client, _model, **input_sources):
        assert input_sources == sources
        return structure, extracted_provenance(structure, sources)

    monkeypatch.setattr(main, "local_model_digest", verify_model)
    monkeypatch.setattr(main, "parse_sources", parse)
    response = post(case.plan_text, constraint_text=case.constraint_text)
    assert response.status_code == 200
    result = response.json()
    assert result["pipeline_status"] == "completed"
    assert result["parser_mode"] == "live" and result["synthetic"] is False
    assert result["input_sha256"] == source_hash(case.constraint_text, case.plan_text)
    assert result["result"]["session_elapsed_ms"]["value"] == 1_800_000
    finding = next(f for f in result["result"]["findings"] if f["rule_id"] == "TIME-02")
    assert finding["status"] == "violation"
    assert all(sources[s["source_id"]][s["start"]:s["end"]] == s["quote"] for s in finding["evidence"])


@pytest.mark.parametrize(("host", "peer", "configured"), [
    ("127.0.0.1", "127.0.0.1", False),
    ("audit.example", "127.0.0.1", True),
    ("127.0.0.1", "192.0.2.5", True),
])
def test_text_audit_uses_local_model_only_when_configured_and_loopback(monkeypatch, host, peer, configured):
    if configured:
        monkeypatch.setenv("AUDITOR_OLLAMA_MODEL", "local-test")
    else:
        monkeypatch.delenv("AUDITOR_OLLAMA_MODEL", raising=False)
    monkeypatch.setattr(main, "local_model_digest", lambda *_: pytest.fail("Unexpected model call"))
    result = post("주 2회 걷기", host=host, peer=peer).json()
    assert result["pipeline_status"] == "parser_disabled" and result["result"] is None
    assert result["constraint_text"] == ""


def test_text_audit_distinguishes_extraction_failure_and_releases_slot(monkeypatch):
    monkeypatch.setenv("AUDITOR_OLLAMA_MODEL", "local-test")
    monkeypatch.setattr(main, "local_model_digest", lambda *_: "digest")

    def fail(*args, **kwargs):
        raise ExtractionFailure("evidence_failed", "인용을 확인할 수 없습니다.")

    monkeypatch.setattr(main, "parse_sources", fail)
    assert main.model_slot.acquire(blocking=False)
    try:
        busy = post("걷는다").json()
    finally:
        main.model_slot.release()
    assert busy["pipeline_status"] == "parser_busy"
    for _ in range(2):
        result = post("걷는다").json()
        assert result["pipeline_status"] == "evidence_failed" and result["result"] is None


@pytest.mark.parametrize("plan", ["   ", "가" * 3501])
def test_text_audit_rejects_blank_or_overlong_plan(plan):
    response = post(plan)
    assert response.status_code == 422 and response.json()["pipeline_status"] == "schema_failed"
