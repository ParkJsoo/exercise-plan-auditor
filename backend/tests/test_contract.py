import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from backend.app.evidence import (
    EvidenceError, extracted_provenance, resolve, sha256, source_hash,
)
from backend.app.rules import audit
from backend.app.schemas import AuditInput, Case, Datum, Quote


DATA = Path(__file__).resolve().parents[2] / "data"


def read(path):
    return json.loads((DATA / path).read_bytes())


CASES = [Case.model_validate(item) for item in read("cases/development.json")]
MANIFEST = read("parser_fixtures/manifest.json")
GOLD = read("gold/development.json")


def fixture(case_id):
    entry = MANIFEST[case_id]
    return AuditInput.model_validate_json((DATA / "parser_fixtures" / f"{entry['fixture_id']}.json").read_bytes())


@pytest.mark.parametrize("case", CASES, ids=lambda case: case.case_id)
def test_development_fixture(case):
    data = fixture(case.case_id)
    sources = {"plan_text": case.plan_text, "constraint_text": case.constraint_text}
    provenance = extracted_provenance(data, sources)
    assert source_hash(case.constraint_text, case.plan_text) == MANIFEST[case.case_id]["input_sha256"]
    response = DATA / "parser_fixtures" / f"{MANIFEST[case.case_id]['fixture_id']}.json"
    assert sha256(response.read_bytes()) == MANIFEST[case.case_id]["response_sha256"]
    result = audit(data, provenance)
    expected = GOLD[case.case_id]
    assert result.session_elapsed_ms.value == expected["session_elapsed_ms"]
    assert result.weekly_elapsed_ms.value == expected["weekly_elapsed_ms"]
    findings = {finding.rule_id: finding for finding in result.findings}
    assert {rule: findings[rule].status for rule in expected["findings"]} == expected["findings"]
    for finding in findings.values():
        for ref in finding.evidence:
            assert sources[ref.source_id][ref.start:ref.end] == ref.quote


def test_family_split():
    splits = read("splits/v0.1.0.json")
    families = [family for name in ("development", "validation", "holdout") for family in splits[name]]
    assert len(families) == len(set(families))
    assert set(MANIFEST) == set(GOLD) == {case.case_id for case in CASES}
    for case in CASES:
        assert case.family_id in splits[case.split]
        assert case.dataset_version == splits["dataset_version"]


def test_contract_distinguishes_missing_from_invalid():
    assert Datum[int](status="known", value=0).value == 0
    for bad in ({"status": "missing"}, {"status": "known", "value": None}, {"status": "missing", "value": 1}):
        with pytest.raises(ValidationError):
            Datum[int].model_validate(bad)


def test_source_hash_and_code_point_offsets():
    assert source_hash("AB", "C") != source_hash("A", "BC")
    assert source_hash("가", "\r\n") != source_hash("가", "\r\n")
    assert source_hash("가", "\r\n") != source_hash("가", "\n")
    source = "🕒 시간\n시간"
    quote = Quote(source_id="plan_text", quote="시간", occurrence=1)
    span = resolve(quote, {"plan_text": source})
    assert (span.start, span.end) == (5, 7)
    with pytest.raises(EvidenceError):
        resolve(quote.model_copy(update={"occurrence": 2}), {"plan_text": source})


def test_inconsistent_original_quantity_stops_evidence_validation():
    case = CASES[0]
    data = fixture(case.case_id)
    data.constraints.max_session_elapsed_ms.value += 1
    with pytest.raises(EvidenceError):
        extracted_provenance(data, {"constraint_text": case.constraint_text, "plan_text": case.plan_text})


def interval_plan(*, repeats=1, work=120_000):
    data = fixture("demo-time-fit-01").model_dump()
    data["plan"]["session"]["stages"]["value"] = [{
        "kind": "interval", "phase": "main",
        "interval": {
            "repeats": {"status": "known", "value": repeats},
            "work_ms": {"status": "known", "value": work},
            "rest_ms": {"status": "not_applicable", "value": None, "reason": "휴식 구간 없음"},
            "includes_final_rest": {"status": "known", "value": False},
        },
    }]
    return data


def test_one_interval_with_explicitly_no_final_rest():
    data = AuditInput.model_validate(interval_plan())
    assert audit(data).session_elapsed_ms.value == 120_000


def test_transport_rejects_unbounded_operands():
    with pytest.raises(ValidationError):
        AuditInput.model_validate(interval_plan(repeats=10**3000, work=10**3000))


def test_blank_rpe_scale_is_unidentified():
    data = fixture("demo-rpe-01")
    data.plan.session.intensity.value.scale_name = " "
    result = next(item for item in audit(data).findings if item.rule_id == "INT-01")
    assert result.status == "insufficient"
