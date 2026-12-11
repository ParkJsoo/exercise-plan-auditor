"""Local-only HTTP entry point for the offline auditor."""

from time import perf_counter
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .contracts import AuditResponse, DemoCase, EffectiveInput, ReplayRequest, Ruleset, SchemaError, StructuredRequest
from .evidence import EvidenceError, fields, json_hash, source_hash, structured_provenance
from .fixtures import ROOT, Fixtures, ReplayError
from .overrides import apply_overrides
from .rules import audit
from .schemas import RULESET_VERSION, SCHEMA_VERSION


app = FastAPI(title="Exercise Plan Auditor", version=RULESET_VERSION)
fixtures = Fixtures()
ruleset = Ruleset.model_validate_json((ROOT / f"rulesets/{RULESET_VERSION}.json").read_bytes())


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    # Avoid echoing raw invalid values, including non-finite numbers and invalid Unicode.
    return invalid_input([list(issue["loc"]) for issue in error.errors()])


def invalid_input(paths: list[list[str | int]]) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content=SchemaError(detail="요청 형식 또는 입력 범위를 확인하세요.", paths=paths).model_dump(),
    )


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok", "schema_version": SCHEMA_VERSION, "ruleset_version": RULESET_VERSION}


@app.get("/api/v1/cases")
def cases() -> list[DemoCase]:
    return fixtures.cases


@app.get("/api/v1/rulesets")
def rulesets() -> list[Ruleset]:
    return [ruleset]


def completed(response: AuditResponse, effective: EffectiveInput) -> None:
    response.effective_input = effective
    response.effective_input_hash = json_hash({
        "schema_version": response.schema_version, "scope": response.scope,
        "input_sha256": response.input_sha256, "structure": effective.structure.model_dump(mode="json"),
    })
    response.result = audit(effective.structure, effective.provenance)
    response.pipeline_status = "completed"


@app.post("/api/v1/audits", response_model=AuditResponse, responses={422: {"model": SchemaError}})
def replay_audit(request: ReplayRequest) -> AuditResponse:
    start = perf_counter()
    digest = source_hash(request.constraint_text, request.plan_text)
    response = AuditResponse(
        run_id=uuid4().hex, pipeline_status="fixture_unavailable", case_id=request.case_id,
        scope=request.scope, input_sha256=digest, schema_version=request.schema_version,
        parser_version=request.parser_version, parser_mode=request.parser_mode,
        ruleset_version=request.ruleset_version, constraint_text=request.constraint_text, plan_text=request.plan_text,
    )
    try:
        if request.ruleset_version != RULESET_VERSION:
            raise ReplayError("unsupported_version", "요청한 규칙집을 사용할 수 없습니다.")
        if request.parser_mode != "fixture":
            raise ReplayError("parser_disabled", "이 실행 환경은 저장된 추출 응답만 재생합니다.")
        snapshot = fixtures.replay(request, digest)
        response.extracted_snapshot = snapshot
        try:
            effective, records = apply_overrides(snapshot, request.overrides)
            # Reject non-UTF-8 override values before they can reach result serialization.
            json_hash(effective.structure.model_dump(mode="json"))
        except ValueError as error:
            raise ReplayError("invalid_override", "수정할 값, 필드 경로와 원문 해시를 확인하세요.") from error
        response.overrides = records
        response.override_count = len(records)
        completed(response, effective)
    except ReplayError as error:
        response.pipeline_status = error.status
        response.detail = str(error)
    response.elapsed_ms = round((perf_counter() - start) * 1000, 3)
    return response


@app.post("/api/v1/audits/structured", response_model=AuditResponse, responses={422: {"model": SchemaError}})
def structured_audit(request: StructuredRequest) -> AuditResponse | JSONResponse:
    start = perf_counter()
    try:
        request.case_id.encode("utf-8")
        if any(datum.evidence for _, _, datum in fields(request.input)):
            raise EvidenceError("Structured input cannot claim extracted evidence.")
        raw = request.input.model_dump(mode="json", exclude_unset=True)
        digest = json_hash(raw)
        provenance = structured_provenance(request.input)
    except ValueError:
        return invalid_input([["body", "input"]])
    response = AuditResponse(
        run_id=uuid4().hex, pipeline_status="completed", case_id=request.case_id,
        scope=request.scope, schema_version=request.schema_version, input_sha256=digest,
        parser_mode="structured", ruleset_version=request.ruleset_version, structured_input=raw,
    )
    completed(response, EffectiveInput(structure=request.input, provenance=provenance))
    response.elapsed_ms = round((perf_counter() - start) * 1000, 3)
    return response
