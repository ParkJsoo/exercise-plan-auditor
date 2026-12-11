"""Ephemeral local result-sheet reading. Candidates never become confirmed facts here."""
from __future__ import annotations

import asyncio
from datetime import date
from ipaddress import ip_address
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from threading import BoundedSemaphore

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

router = APIRouter()
LIMIT = 10 * 1024 * 1024
reader_slot = BoundedSemaphore(1)
METRICS = {
    "height": (r"신장|키|Height", "키", {"cm", "in"}),
    "weight": (r"체중|Weight", "체중", {"kg", "lb"}),
    "skeletalMuscle": (r"골격근량|Skeletal\s*Muscle\s*Mass|SMM", "골격근량", {"kg", "lb"}),
    "fatMass": (r"체지방량|Body\s*Fat\s*Mass", "체지방량", {"kg", "lb"}),
    "fatPercent": (r"체지방률|Percent\s*Body\s*Fat|Body\s*Fat\s*Percentage|PBF", "체지방률", {"%"}),
}


def local(host: str | None) -> bool:
    if host == "localhost":
        return True
    try:
        return ip_address(host).is_loopback
    except ValueError:
        return False


def candidate_values(lines: list[dict]) -> dict:
    """Read only explicitly labelled values with units, never adjacent unrelated cells."""
    candidates, dates = [], set()
    for line in lines[:2000]:
        text = str(line.get("text", ""))[:1000]
        region = line.get("region", [])
        location = [round(float(v), 4) for v in region] if len(region) == 4 else []
        for y, m, d in re.findall(r"(?<!\d)(20\d{2})[./-](\d{1,2})[./-](\d{1,2})(?!\d)", text):
            try:
                dates.add(date(int(y), int(m), int(d)).isoformat())
            except ValueError:
                pass
        for metric, (label_pattern, label, units) in METRICS.items():
            label_match = re.search(rf"^\s*(?:{label_pattern})(?![A-Za-z])", text, re.I)
            if not label_match:
                continue
            tail = text[label_match.end():]
            # Match the complete labelled field. Ranges, comma decimals, exponents,
            # extra numeric cells and conflicting units are unsupported, not prefixes.
            numeric = r"(\d+(?:\.\d+)?)"
            unit_token = r"(kg|lb|cm|in|%)"
            match = re.fullmatch(rf"\s*[:：]?\s*{numeric}\s*(?:\(\s*{unit_token}\s*\)|{unit_token})\s*", tail, re.I)
            if match:
                value, unit = match.group(1), (match.group(2) or match.group(3)).lower()
            else:
                match = re.fullmatch(rf"\s*\(\s*{unit_token}\s*\)\s*[:：]?\s*{numeric}(?:\s*(?:\(\s*{unit_token}\s*\)|{unit_token}))?\s*", tail, re.I)
                if not match:
                    continue
                unit, value = match.group(1).lower(), match.group(2)
                trailing_unit = match.group(3) or match.group(4)
                if trailing_unit and trailing_unit.lower() != unit:
                    continue
            if unit not in units:
                continue
            candidates.append({"metric": metric, "label": label, "value": float(value), "unit": unit,
                               "page": int(line.get("page", 1)), "region": location,
                               "reading": label_match.group(0) + tail[:match.end()]})
    return {"candidates": candidates, "dates": sorted(dates), "confirmed": False,
            "reader": "macOS Vision · 명시 지표/단위 읽기 v1",
            "detail": "원본의 날짜·지표·소수점·단위를 대조하고 사용할 값만 확인하세요. 한 줄에 지표·값·단위가 없는 표는 직접 입력하세요."}


def read_document(data: bytes, content_type: str) -> dict:
    if sys.platform != "darwin" or not shutil.which("swift"):
        raise RuntimeError("unavailable")
    cache = Path(__file__).resolve().parents[2] / ".cache" / "swift-modules"
    cache.mkdir(parents=True, exist_ok=True)
    result = subprocess.run(
        ["swift", "-module-cache-path", str(cache), str(Path(__file__).with_name("body_reader.swift")), content_type],
        input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60, check=True,
    )
    parsed = json.loads(result.stdout)
    return candidate_values(parsed["lines"])


def failure(detail: str, status: int = 422) -> JSONResponse:
    return JSONResponse({"detail": detail, "candidates": [], "dates": [], "confirmed": False}, status_code=status,
                        headers={"Cache-Control": "no-store"})


@router.post("/api/v1/body-input/read")
async def read_body_input(request: Request):
    if not request.client or not local(request.client.host) or not local(request.url.hostname):
        return failure("결과지는 이 기기의 로컬 연결에서만 읽을 수 있습니다. 수기 입력은 계속 사용할 수 있습니다.", 403)
    # Browser same-origin request only; reject an external website trying to reach a local reader.
    origin = request.headers.get("origin")
    if origin:
        from urllib.parse import urlparse
        if not local(urlparse(origin).hostname):
            return failure("허용되지 않은 요청 출처입니다.", 403)
    kind = request.headers.get("content-type", "").split(";")[0]
    if kind not in {"image/png", "image/jpeg", "application/pdf"}:
        return failure("PNG·JPEG 사진/스크린샷 또는 단일 페이지 PDF만 읽을 수 있습니다.", 415)
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > LIMIT:
            return failure("파일은 10 MB 이하로 선택하세요. 수기 입력으로도 진행할 수 있습니다.", 413)
    valid_magic = (kind == "image/png" and data.startswith(b"\x89PNG\r\n\x1a\n") or
                   kind == "image/jpeg" and data.startswith(b"\xff\xd8\xff") or
                   kind == "application/pdf" and data.startswith(b"%PDF-"))
    if not valid_magic:
        return failure("파일 내용과 형식이 맞지 않습니다. 원본을 다시 선택하거나 직접 입력하세요.")
    if not reader_slot.acquire(blocking=False):
        return failure("다른 결과지를 읽는 중입니다. 잠시 뒤 다시 읽거나 직접 입력하세요.", 409)
    try:
        payload = bytes(data)
        data.clear()
        def read_and_release():
            try:
                return read_document(payload, kind)
            finally:
                reader_slot.release()
        future = asyncio.get_running_loop().run_in_executor(None, read_and_release)
        # The worker owns the semaphore until it actually ends, even if the client leaves.
        result = await asyncio.shield(future)
        return JSONResponse(result, headers={"Cache-Control": "no-store"})
    except (RuntimeError, subprocess.SubprocessError, OSError, ValueError, KeyError, TypeError):
        return failure("읽기를 완료하지 못했습니다. 이 기기의 macOS Swift/Vision 환경, 파일 선명도와 단일 페이지 여부를 확인하세요. 원본을 보며 직접 입력할 수 있습니다.")
