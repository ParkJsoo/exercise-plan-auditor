"""Transport contracts for replay, structured input, and audit results."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, JsonValue, field_validator

from .schemas import (
    PARSER_VERSION, RULESET_VERSION, SCHEMA_VERSION, SCOPE, AuditInput, Case,
    Model, Provenance, RuleResult,
)


SourceText = Annotated[str, Field(min_length=1, max_length=16_000)]
Identifier = Annotated[str, Field(min_length=1, max_length=100)]
Version = Annotated[str, Field(min_length=1, max_length=50)]
Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class FixtureManifest(Model):
    fixture_id: Annotated[str, Field(pattern=r"^[a-z0-9-]+$")]
    input_hash_algorithm: Literal["utf8-length-prefix-sha256-v1"]
    input_sha256: Digest
    response_sha256: Digest
    scope: Identifier
    schema_version: Version
    parser_version: Version


class OverrideRequest(Model):
    field_path: Annotated[str, Field(min_length=1, max_length=200)]
    new_value: JsonValue
    author: Identifier
    reason: Annotated[str, Field(min_length=1, max_length=500)]
    input_sha256: Digest

    @field_validator("author", "reason")
    @classmethod
    def meaningful_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Provide an author and a reason.")
        value.encode("utf-8")
        return value


class ReplayRequest(Model):
    case_id: Identifier
    fixture_id: Identifier
    constraint_text: SourceText
    plan_text: SourceText
    synthetic: Literal[True] = True
    scope: Identifier = SCOPE
    schema_version: Version = SCHEMA_VERSION
    parser_mode: Literal["fixture", "disabled", "live"] = "fixture"
    parser_version: Version = PARSER_VERSION
    ruleset_version: Version = RULESET_VERSION
    overrides: Annotated[list[OverrideRequest], Field(max_length=20)] = Field(default_factory=list)

    @field_validator(
        "case_id", "fixture_id", "constraint_text", "plan_text", "scope",
        "schema_version", "parser_version", "ruleset_version",
    )
    @classmethod
    def valid_utf8(cls, value: str) -> str:
        value.encode("utf-8")
        return value


class StructuredRequest(Model):
    case_id: Identifier
    scope: Literal["adult_nonclinical_aerobic_v1"] = SCOPE
    schema_version: Literal["1.0.0"] = SCHEMA_VERSION
    ruleset_version: Literal["0.1.0"] = RULESET_VERSION
    synthetic: Literal[True] = True
    input: AuditInput


class TextAuditRequest(Model):
    plan_text: Annotated[str, Field(min_length=1, max_length=3500)]
    constraint_text: Annotated[str, Field(max_length=1500)] = ""

    @field_validator("plan_text", "constraint_text")
    @classmethod
    def valid_utf8(cls, value: str) -> str:
        value.encode("utf-8")
        return value

    @field_validator("plan_text")
    @classmethod
    def nonblank_plan(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Provide a plan.")
        return value


class SchemaError(Model):
    pipeline_status: Literal["schema_failed"] = "schema_failed"
    detail: str
    paths: list[list[str | int]]


class DemoCase(Case):
    fixture_id: str


class OverrideRecord(OverrideRequest):
    override_id: str
    created_at: datetime
    previous: JsonValue
    replacement: JsonValue


class ExtractedSnapshot(Model):
    input_sha256: Digest
    response_sha256: Digest
    schema_version: str
    parser_version: str
    fixture_id: str
    structure: AuditInput
    provenance: dict[str, Provenance]


class EffectiveInput(Model):
    structure: AuditInput
    provenance: dict[str, Provenance]


class AuditResponse(Model):
    run_id: str
    pipeline_status: Literal[
        "completed", "fixture_unavailable", "parse_failed", "schema_failed",
        "evidence_failed", "parser_disabled", "invalid_override", "unsupported_version",
        "provider_error", "incomplete", "normalization_failed", "parser_busy",
    ]
    detail: str | None = None
    case_id: str
    synthetic: bool = True
    scope: str
    input_sha256: Digest
    schema_version: str
    parser_mode: Literal["fixture", "structured", "disabled", "live"]
    parser_version: str | None = None
    ruleset_version: str
    elapsed_ms: float = 0
    constraint_text: str | None = None
    plan_text: str | None = None
    structured_input: dict[str, JsonValue] | None = None
    extracted_snapshot: ExtractedSnapshot | None = None
    effective_input: EffectiveInput | None = None
    effective_input_hash: Digest | None = None
    override_count: int = 0
    overrides: list[OverrideRecord] = Field(default_factory=list)
    result: RuleResult | None = None


class RuleDefinition(Model):
    id: str
    version: str
    name: str
    basis: str
    required_fields: list[str]
    applicability: str
    source_ids: list[str]
    test_case_ids: list[str]


class Ruleset(Model):
    version: str
    scope: str
    rules: list[RuleDefinition]
    sources: dict[str, str]
