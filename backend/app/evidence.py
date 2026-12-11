"""Resolve exact source references and preserve the identity of the input."""

import hashlib
import json
from collections import defaultdict
from decimal import Decimal
from fractions import Fraction

from .schemas import AuditInput, Datum, Model, Provenance, Quantity, Quote, Span


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def source_hash(constraint_text: str, plan_text: str) -> str:
    sources = [text.encode("utf-8") for text in (constraint_text, plan_text)]
    return sha256(b"".join(len(source).to_bytes(8, "big") + source for source in sources))


def json_hash(value: object) -> str:
    return sha256(json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False,
    ).encode("utf-8"))


class EvidenceError(ValueError):
    pass


def resolve(quote: Quote, sources: dict[str, str]) -> Span:
    source = sources[quote.source_id]
    start = -1
    for _ in range(quote.occurrence + 1):
        start = source.find(quote.quote, start + 1)
        if start == -1:
            raise EvidenceError(f"인용 위치를 확인할 수 없습니다 ({quote.source_id}).")
    return Span(
        **quote.model_dump(), start=start, end=start + len(quote.quote),
        source_sha256=sha256(source.encode("utf-8")),
    )


def fields(value: Model | list, pointer: str = "", path: str = ""):
    """Yield datum locations using semantic paths and actual JSON pointers."""
    if isinstance(value, Datum):
        yield path, pointer, value
        if not isinstance(value.value, (Model, list)):
            return
        yield from fields(value.value, f"{pointer}/value", path)
    elif isinstance(value, Model):
        for name in type(value).model_fields:
            child_path = f"{path}.{name}" if path else name
            yield from fields(getattr(value, name), f"{pointer}/{name}", child_path)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from fields(child, f"{pointer}/{index}", f"{path}[{index}]")


TIME_UNIT_MS = {"ms": 1, "s": 1000, "min": 60_000, "h": 3_600_000}


def quantity_to_ms(quantity: Quantity) -> int:
    multiplier = TIME_UNIT_MS.get(quantity.unit)
    if multiplier is None:
        raise EvidenceError("지원하는 시간 단위는 ms, s, min, h입니다.")
    normalized = Fraction(Decimal(str(quantity.value))) * multiplier
    if normalized.denominator != 1:
        raise EvidenceError("시간을 정수 밀리초로 표현할 수 없습니다.")
    return int(normalized)


def validate_quantities(data: AuditInput, *, extracted: bool = False) -> None:
    for path, _, datum in fields(data):
        if not path.endswith("_ms"):
            continue
        quantity = datum.original_quantity
        if datum.status != "known":
            continue
        if quantity is None and not extracted:
            continue
        if quantity is None or quantity_to_ms(quantity) != datum.value:
            raise EvidenceError(f"{path}의 원래 단위와 밀리초 값이 일치하지 않습니다.")


def extracted_provenance(data: AuditInput, sources: dict[str, str]) -> dict[str, Provenance]:
    validate_quantities(data, extracted=True)
    provenance = {}
    for path, _, datum in fields(data):
        if datum.status in {"known", "unknown", "ambiguous"} and not datum.evidence:
            raise EvidenceError(f"{path}의 원문 근거가 없습니다.")
        expected_source = "constraint_text" if path.startswith("constraints.") else "plan_text"
        if any(quote.source_id != expected_source for quote in datum.evidence):
            raise EvidenceError(f"{path}의 원문 종류가 일치하지 않습니다.")
        provenance[path] = Provenance(
            provenance_type="extracted",
            spans=[resolve(quote, sources) for quote in datum.evidence],
        )
    return provenance


def structured_provenance(data: AuditInput) -> dict[str, Provenance]:
    validate_quantities(data)
    return {
        path: Provenance(provenance_type="structured_authored", pointer=pointer)
        for path, pointer, _ in fields(data)
    }


def findings_evidence(paths: list[str], provenance: dict[str, Provenance]) -> list[Span]:
    spans = defaultdict(dict)
    for path, origin in provenance.items():
        if any(path == base or path.startswith((f"{base}.", f"{base}[")) for base in paths):
            for span in origin.spans:
                spans[span.source_id][(span.start, span.end)] = span
    return [group[key] for _, group in sorted(spans.items()) for key in sorted(group)]
