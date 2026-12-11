"""Apply per-run corrections without changing the replayed extraction snapshot."""

from datetime import UTC, datetime
from uuid import uuid4

from .contracts import EffectiveInput, ExtractedSnapshot, OverrideRecord, OverrideRequest
from .evidence import fields, json_hash, validate_quantities
from .schemas import AuditInput, Model, Provenance


def at_pointer(source: dict, pointer: str) -> dict:
    value = source
    for part in pointer.lstrip("/").split("/"):
        value = value[int(part)] if isinstance(value, list) else value[part]
    return value


def apply_overrides(
    snapshot: ExtractedSnapshot, requests: list[OverrideRequest],
) -> tuple[EffectiveInput, list[OverrideRecord]]:
    source = snapshot.structure.model_dump(mode="json")
    provenance = snapshot.provenance.copy()
    locations = {path: pointer for path, pointer, _ in fields(snapshot.structure)}
    supports = {
        path for path, _, datum in fields(snapshot.structure)
        if not path.endswith(".stages") and not isinstance(datum.value, Model)
    }
    # Intensity is one datum. Its complete typed value can be replaced as a unit.
    supports.add("plan.session.intensity")
    records = {}
    for item in requests:
        path = item.field_path
        if item.input_sha256 != snapshot.input_sha256 or path in records or path not in supports:
            raise ValueError("수정의 원문 해시나 필드 경로를 확인하세요. 한 필드는 한 번씩만 수정할 수 있습니다.")
        json_hash(item.new_value)
        target = at_pointer(source, locations[path])
        previous = target.copy()
        replacement = {"status": "known", "value": item.new_value}
        target.clear()
        target.update(replacement)
        record = OverrideRecord(
            **item.model_dump(), override_id=uuid4().hex, created_at=datetime.now(UTC),
            previous=previous, replacement=replacement,
        )
        records[path] = record
        for ancestor in provenance:
            # A parent stage quote can contain the original value of a modified child.
            if path.startswith((f"{ancestor}.", f"{ancestor}[")):
                provenance[ancestor] = provenance[ancestor].model_copy(update={"spans": []})
                at_pointer(source, locations[ancestor])["evidence"] = []
        provenance[path] = Provenance(provenance_type="manual_override", override_id=record.override_id)
    structure = AuditInput.model_validate(source)
    validate_quantities(structure)
    return EffectiveInput(structure=structure, provenance=provenance), list(records.values())
