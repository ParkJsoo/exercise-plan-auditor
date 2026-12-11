"""Input and result contracts shared by the offline pipeline."""

from typing import Annotated, Generic, Literal, Self, TypeVar

from pydantic import BaseModel, ConfigDict, Field, model_validator


SCHEMA_VERSION = "1.0.0"
RULESET_VERSION = "0.1.0"
SCOPE = "adult_nonclinical_aerobic_v1"
PARSER_VERSION = "fixture-parser-0.1.0"

Text = Annotated[str, Field(min_length=1)]
SAFE_INTEGER = 2**53 - 1
Number = Annotated[int | float, Field(ge=-SAFE_INTEGER, le=SAFE_INTEGER)]
Count = Annotated[int | float, Field(ge=-900, le=900)]
TimeMs = Annotated[int, Field(ge=-SAFE_INTEGER, le=SAFE_INTEGER)]
# 50 stages × 900 repeats × 2 terms × 100,000,000 ms × 900 sessions
# still fits in a JSON safe integer. Negative inputs within the bounds remain auditable.
StageMs = Annotated[int, Field(ge=-100_000_000, le=100_000_000)]
T = TypeVar("T")


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Quote(Model):
    source_id: Literal["constraint_text", "plan_text"]
    quote: Text
    occurrence: Annotated[int, Field(ge=0)] = 0


class Quantity(Model):
    value: Number
    unit: Text


class Datum(Model, Generic[T]):
    status: Literal["known", "missing", "unknown", "ambiguous", "not_applicable"]
    value: T | None
    evidence: list[Quote] = Field(default_factory=list)
    original_quantity: Quantity | None = None
    candidates: list[T] = Field(default_factory=list)
    reason: Text | None = None

    @model_validator(mode="after")
    def consistent_status(self) -> Self:
        if (self.status == "known") != (self.value is not None):
            raise ValueError("Only known fields carry a value.")
        if self.status != "ambiguous" and self.candidates:
            raise ValueError("Only ambiguous fields carry candidates.")
        if self.status in {"unknown", "ambiguous", "not_applicable"} and not self.reason:
            raise ValueError("Provide a reason for an unresolved or inapplicable field.")
        return self


class Intensity(Model):
    kind: Literal[
        "hrmax_percent", "hrr_percent", "heart_rate_bpm", "rpe", "qualitative", "unspecified"
    ]
    value: Number | Text
    unit: Text | None
    scale_name: Text | None = None
    lower: Number | None = None
    upper: Number | None = None
    scale_definition_id: Text | None = None

    @model_validator(mode="after")
    def consistent_value_type(self) -> Self:
        if self.kind == "qualitative":
            if not isinstance(self.value, str) or not self.value.strip():
                raise ValueError("Qualitative intensity requires a nonblank description.")
        elif isinstance(self.value, str):
            raise ValueError("A numeric intensity requires a number. Use the field status for missing values.")
        return self


class FixedStage(Model):
    kind: Literal["fixed"]
    phase: Literal["warmup", "main", "cooldown", "rest"]
    duration_ms: Datum[StageMs]


class Interval(Model):
    repeats: Datum[Count]
    work_ms: Datum[StageMs]
    rest_ms: Datum[StageMs]
    includes_final_rest: Datum[bool]


class IntervalStage(Model):
    kind: Literal["interval"]
    phase: Literal["main"]
    interval: Interval


Stage = Annotated[FixedStage | IntervalStage, Field(discriminator="kind")]
Labels = Annotated[list[Text], Field(max_length=50)]


class Constraints(Model):
    max_session_elapsed_ms: Datum[TimeMs]
    min_occurrences_per_week: Datum[Count]
    max_occurrences_per_week: Datum[Count]
    unavailable_equipment: Datum[Labels]
    excluded_activities: Datum[Labels]


class Session(Model):
    stages: Datum[Annotated[list[Stage], Field(min_length=1, max_length=50)]]
    declared_elapsed_ms: Datum[TimeMs]
    activities: Datum[Annotated[list[Text], Field(min_length=1, max_length=50)]]
    required_equipment: Datum[Labels]
    intensity: Datum[Intensity]


class Plan(Model):
    occurrences_per_week: Datum[Count]
    session: Session
    declared_weekly_elapsed_ms: Datum[TimeMs]


class AuditInput(Model):
    constraints: Constraints
    plan: Plan


class Case(Model):
    case_id: Text
    family_id: Text
    title: Text
    synthetic: Literal[True]
    scope: Literal["adult_nonclinical_aerobic_v1"]
    constraint_text: Text
    plan_text: Text
    origin: Text
    review_status: Literal["draft", "author_checked", "independently_reviewed"]
    dataset_version: Text
    split: Literal["development", "validation", "holdout"]


class Span(Quote):
    start: int
    end: int
    source_sha256: str


class Provenance(Model):
    provenance_type: Literal["extracted", "manual_override", "structured_authored"]
    pointer: str | None = None
    spans: list[Span] = Field(default_factory=list)
    override_id: str | None = None


class Finding(Model):
    rule_id: str
    rule_version: str = "1.0.0"
    status: Literal["satisfied", "violation", "insufficient", "not_applicable"]
    severity: Literal["error", "needs_information", "info"]
    field_paths: list[str]
    facts: dict[str, Number | str | bool | list[str] | None]
    message: str
    basis: Literal["arithmetic", "explicit_constraint", "scale_definition", "input_contract"]
    evidence: list[Span] = Field(default_factory=list)


class Derived(Model):
    status: Literal["known", "insufficient", "not_applicable"]
    value: int | None = None
    calculation: str
    field_paths: list[str]


class RuleResult(Model):
    session_elapsed_ms: Derived
    weekly_elapsed_ms: Derived
    findings: list[Finding]
