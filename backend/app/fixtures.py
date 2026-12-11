"""Read packaged development examples and replay a byte-matched response."""

import json
from pathlib import Path

from pydantic import ValidationError

from .contracts import DemoCase, ExtractedSnapshot, FixtureManifest, ReplayRequest
from .evidence import EvidenceError, extracted_provenance, sha256
from .schemas import AuditInput, Case


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"


class ReplayError(ValueError):
    def __init__(self, status, detail):
        super().__init__(detail)
        self.status = status


class Fixtures:
    def __init__(self, data_dir: Path = DATA):
        self.responses = data_dir / "parser_fixtures"
        demo = json.loads((data_dir / "cases/development.json").read_bytes())
        failed = json.loads((data_dir / "cases/replay_failure.json").read_bytes())
        manifest = json.loads((self.responses / "manifest.json").read_bytes())
        entries = {**manifest, failed["case"]["case_id"]: failed["fixture"]}
        cases = [Case.model_validate(case) for case in [*demo, failed["case"]]]
        development = [case for case in cases if case.split == "development"]
        self.manifest = {
            case.case_id: FixtureManifest.model_validate(entries[case.case_id])
            for case in development
        }
        self.cases = [
            DemoCase(**case.model_dump(), fixture_id=self.manifest[case.case_id].fixture_id)
            for case in development
        ]

    def replay(self, request: ReplayRequest, digest: str) -> ExtractedSnapshot:
        item = self.manifest.get(request.case_id)
        if (
            item is None or request.fixture_id != item.fixture_id or digest != item.input_sha256
            or request.scope != item.scope or request.schema_version != item.schema_version
            or request.parser_version != item.parser_version
        ):
            raise ReplayError("fixture_unavailable", "원문과 버전에 일치하는 저장 추출 응답이 없습니다.")
        try:
            response = (self.responses / f"{item.fixture_id}.json").read_bytes()
        except OSError as error:
            raise ReplayError("fixture_unavailable", "저장 추출 응답을 읽을 수 없습니다.") from error
        if sha256(response) != item.response_sha256:
            raise ReplayError("fixture_unavailable", "저장 추출 응답의 해시가 일치하지 않습니다.")
        try:
            parsed = json.loads(response)
        except (ValueError, RecursionError) as error:
            raise ReplayError("parse_failed", "저장 추출 응답을 JSON으로 해석할 수 없습니다.") from error
        if parsed == {"failure": "incomplete"}:
            raise ReplayError("parse_failed", "추출 응답이 중간에 끝난 사례입니다.")
        try:
            structured = AuditInput.model_validate(parsed)
        except ValidationError as error:
            raise ReplayError("schema_failed", "저장 추출 응답이 입력 계약을 충족하지 않습니다.") from error
        try:
            provenance = extracted_provenance(
                structured, {"constraint_text": request.constraint_text, "plan_text": request.plan_text},
            )
        except (EvidenceError, UnicodeError) as error:
            raise ReplayError("evidence_failed", "저장 추출 응답의 원문 근거나 단위를 검증할 수 없습니다.") from error
        return ExtractedSnapshot(
            input_sha256=digest, response_sha256=item.response_sha256, fixture_id=item.fixture_id,
            parser_version=item.parser_version, schema_version=item.schema_version,
            structure=structured, provenance=provenance,
        )
