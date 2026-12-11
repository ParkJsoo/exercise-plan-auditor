"""Synthetic result-sheet text only; no member documents or identifiers."""
import asyncio
from unittest.mock import patch

from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
import pytest

from backend.app.body_input import candidate_values, router

app = FastAPI()
app.include_router(router)


def call(data=b"\x89PNG\r\n\x1a\nsynthetic", kind="image/png", host="127.0.0.1", origin=None):
    async def request():
        async with AsyncClient(transport=ASGITransport(app=app), base_url=f"http://{host}") as client:
            headers = {"content-type": kind}
            if origin:
                headers["origin"] = origin
            return await client.post("/api/v1/body-input/read", content=data, headers=headers)
    return asyncio.run(request())


def lines(*texts):
    return [{"text": text, "page": 1, "region": [0.1, 0.2, 0.3, 0.04]} for text in texts]


def test_explicit_labels_units_dates_and_positions_are_preserved():
    result = candidate_values(lines("2026-12-11", "체중 72.3 kg", "Skeletal Muscle Mass (kg) 30.2", "체지방률 23.8 %", "Height 172 cm"))
    assert result["confirmed"] is False
    assert result["dates"] == ["2026-12-11"]
    values = {item["metric"]: item for item in result["candidates"]}
    assert values["weight"]["value"] == 72.3
    assert values["skeletalMuscle"]["value"] == 30.2
    assert values["fatPercent"]["unit"] == "%"
    assert values["height"]["region"] == [0.1, 0.2, 0.3, 0.04]


def test_no_decimal_unit_or_metric_guesses_and_no_different_dates_merged():
    result = candidate_values(lines("2026/11/10", "2026.12.11", "체중 238 kg", "Weight 170 lb", "골격근량 30.1", "부위별 제지방량 8.0 kg", "체지방량 24 %", "2026-02-30", "Right Arm Body Fat Mass 1.2 kg", "부위별 골격근량 3.0 kg", "Weight 70 kgunknown"))
    assert result["dates"] == ["2026-11-10", "2026-12-11"]
    assert [(item["metric"], item["value"], item["unit"]) for item in result["candidates"]] == [("weight", 238.0, "kg"), ("weight", 170.0, "lb")]


def test_same_metric_conflicts_are_candidates_not_selected_facts():
    result = candidate_values(lines("체중 70 kg", "체중 72 kg"))
    assert len(result["candidates"]) == 2
    assert result["confirmed"] is False


def test_no_raw_sheet_or_unrelated_identity_is_returned():
    result = candidate_values(lines("합성 테스트 식별자 IGNORE", "체중 72 kg 개인 메모 IGNORE"))
    assert "IGNORE" not in str(result)
    assert result["candidates"] == []


@pytest.mark.parametrize(("data", "kind", "status"), [(b"bad", "image/png", 422), (b"bad", "text/plain", 415), (b"x" * (10 * 1024 * 1024 + 1), "image/jpeg", 413)])
def test_rejects_unsupported_mismatched_and_oversized_files(data, kind, status):
    with patch("backend.app.body_input.read_document") as reader:
        result = call(data, kind)
        assert result.status_code == status
        reader.assert_not_called()
    assert result.headers["cache-control"] == "no-store"


def test_only_local_requests_and_no_external_origin():
    assert call(host="example.com").status_code == 403
    assert call(origin="https://example.com").status_code == 403


def test_reader_failure_recoverable_and_slot_released():
    with patch("backend.app.body_input.read_document", side_effect=RuntimeError("private detail")):
        result = call()
        assert result.status_code == 422
        assert "private detail" not in result.text
        assert result.json()["confirmed"] is False
    with patch("backend.app.body_input.read_document", return_value=candidate_values(lines("체중 72 kg"))):
        result = call()
        assert result.status_code == 200
        assert result.json()["confirmed"] is False
        assert result.headers["cache-control"] == "no-store"


def test_client_cancellation_does_not_release_busy_reader_early():
    from threading import Event
    started, finish = Event(), Event()
    def slow_reader(_data, _kind):
        started.set()
        finish.wait(timeout=3)
        return candidate_values(lines("체중 72 kg"))
    async def scenario():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://127.0.0.1") as client:
            async def send():
                return await client.post("/api/v1/body-input/read", content=b"\x89PNG\r\n\x1a\nsynthetic", headers={"content-type": "image/png"})
            pending = asyncio.create_task(send())
            await asyncio.to_thread(started.wait, 2)
            pending.cancel()
            with pytest.raises(asyncio.CancelledError):
                await pending
            assert (await send()).status_code == 409
            finish.set()
            await asyncio.sleep(0.05)
            assert (await send()).status_code == 200
    with patch("backend.app.body_input.read_document", side_effect=slow_reader):
        asyncio.run(scenario())


@pytest.mark.parametrize("text", [
    "Weight (kg) 70,5", "Weight (kg) 70-80", "Weight (kg) 7e1", "Weight (kg) 70.5.6", "Weight (kg) 70/72",
    "Weight (kg) 70 lb", "Height (cm) 172 in", "체중 70,5 kg", "체중 70 kg lb", "체중 70 kg 80 kg",
    "체중 (kg) 70-80 kg", "체지방률 (%) 20~30", "Weight (kg) 70 kgunknown",
])
def test_unsupported_number_tokens_or_conflicting_units_are_not_truncated(text):
    assert candidate_values(lines(text))["candidates"] == []


@pytest.mark.parametrize("text", ["Weight (kg) 70.5", "Weight (kg) 70.5 kg", "Weight (kg) 70.5 (kg)", "체중 70.5 kg", "체중 70.5 (kg)"])
def test_supported_complete_numeric_tokens_and_matching_units(text):
    value = candidate_values(lines(text))["candidates"][0]
    assert value["value"] == 70.5 and value["unit"] == "kg"
    assert value["reading"] == text
