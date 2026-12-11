"""Run a local Ollama model on development or validation sources and audit its extraction."""

import argparse
from collections import Counter
from datetime import UTC, datetime
import json
from pathlib import Path
import subprocess
import sys
from uuid import uuid4

import httpx

from backend.app.evidence import json_hash, sha256, source_hash
from backend.app.llm_parser import (
    CONTEXT_TOKENS, OUTPUT_TOKENS, PARSER_VERSION, PROMPT, SCHEMA, ExtractionFailure, parse_sources,
)
from backend.app.rules import audit
from backend.app.schemas import Case, RULESET_VERSION, SCHEMA_VERSION, SCOPE


EXPOSED = ("development", "validation")
ROOT = Path(__file__).resolve().parents[1]
RUN_SOURCES = (
    "evals/llm_audit.py", "backend/app/llm_parser.py", "backend/app/evidence.py",
    "backend/app/source_cues.py", "backend/app/rules.py", "backend/app/schemas.py", f"rulesets/{RULESET_VERSION}.json",
)


def load_sources(root: Path, split: str) -> list[Case]:
    if split not in EXPOSED:
        raise ValueError("개발·검증 분할만 실행할 수 있습니다.")
    manifest = json.loads((root / "manifest.json").read_bytes())
    if (
        manifest["scope"] != SCOPE or manifest["schema_version"] != SCHEMA_VERSION
        or manifest["input_hash_algorithm"] != "utf8-length-prefix-sha256-v1"
    ):
        raise ValueError("데이터셋 범위 또는 원문 계약이 다릅니다.")
    partition = manifest["splits"][split]
    path = root / split / "cases.json"
    if path.parent.is_symlink() or path.is_symlink():
        raise ValueError("사례 폴더와 원문 파일은 직접 지정된 분할에 있어야 합니다.")
    raw = path.read_bytes()
    if sha256(raw) != partition["sha256"]["cases.json"]:
        raise ValueError("원문 파일 해시가 매니페스트와 다릅니다.")
    cases = [Case.model_validate(item) for item in json.loads(raw)]
    ids = {case.case_id for case in cases}
    if not cases or len(ids) != len(cases) or ids != set(partition["cases"]):
        raise ValueError("사례 식별자가 매니페스트와 다릅니다.")
    for case in cases:
        entry = partition["cases"][case.case_id]
        if (
            case.split != split or case.dataset_version != manifest["dataset_version"]
            or case.family_id != entry["family_id"]
            or source_hash(case.constraint_text, case.plan_text) != entry["input_sha256"]
        ):
            raise ValueError("사례 분할, 버전 또는 원문 해시가 다릅니다.")
    return cases


def local_model_digest(client: httpx.Client, model: str) -> str:
    response = client.get("/api/tags")
    response.raise_for_status()
    for entry in response.json()["models"]:
        if entry["name"] == model and entry.get("digest"):
            if entry.get("remote_host") or entry.get("remote_model") or model.endswith("-cloud"):
                break
            return entry["digest"]
    raise ValueError("지정한 로컬 모델이 설치되어 있지 않습니다.")


def score_case(client: httpx.Client, model: str, case: Case) -> dict:
    sources = {"constraint_text": case.constraint_text, "plan_text": case.plan_text}
    record = {
        "case_id": case.case_id,
        "family_id": case.family_id,
        "input_sha256": source_hash(case.constraint_text, case.plan_text),
    }
    try:
        data, provenance = parse_sources(client, model, **sources)
    except ExtractionFailure as error:
        return {**record, "pipeline_status": error.status, "detail": str(error)}
    result = audit(data, provenance)
    return {
        **record, "pipeline_status": "completed",
        "extracted_snapshot": data.model_dump(mode="json"),
        "provenance": {path: item.model_dump(mode="json") for path, item in provenance.items()},
        "result": result.model_dump(mode="json"),
    }


def write_json(path: Path, data: dict) -> None:
    with path.open("x", encoding="utf-8") as file:
        file.write(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def run_source() -> dict:
    def git(*arguments):
        return subprocess.check_output(["git", "-C", str(ROOT), *arguments], text=True, stderr=subprocess.DEVNULL).strip()

    revision, dirty = None, None
    try:
        if Path(git("rev-parse", "--show-toplevel")).resolve() == ROOT:
            revision = git("rev-parse", "HEAD")
            dirty = bool(git("status", "--porcelain", "--", *RUN_SOURCES))
    except (OSError, subprocess.CalledProcessError):
        pass
    return {
        "commit": revision, "dirty": dirty,
        "source_sha256": {name: sha256((ROOT / name).read_bytes()) for name in RUN_SOURCES},
    }


def run(client: httpx.Client, model: str, cases: list[Case], output: Path) -> Counter:
    digest = local_model_digest(client, model)
    run_id = uuid4().hex
    folder = output / run_id
    folder.mkdir(parents=True)
    write_json(folder / "manifest.json", {
        "run_id": run_id,
        "created_at": datetime.now(UTC).isoformat(),
        "split": cases[0].split,
        "dataset_version": cases[0].dataset_version,
        "provider": "ollama",
        "model": model,
        "model_digest": digest,
        "parser_version": PARSER_VERSION,
        "prompt_sha256": sha256(PROMPT.encode()),
        "extract_schema_sha256": json_hash(SCHEMA),
        "schema_version": SCHEMA_VERSION,
        "ruleset_version": RULESET_VERSION,
        "source": run_source(),
        "options": {"temperature": 0, "seed": 42, "num_ctx": CONTEXT_TOKENS, "num_predict": OUTPUT_TOKENS},
        "case_ids": [case.case_id for case in cases],
    })
    print(f"결과 경로: {folder}", flush=True)
    counts = Counter()
    with (folder / "cases.jsonl").open("x", encoding="utf-8") as file:
        for case in cases:
            record = score_case(client, model, case)
            file.write(json.dumps(record, ensure_ascii=False, allow_nan=False) + "\n")
            file.flush()
            status = record["pipeline_status"]
            counts[status] += 1
            print(f"{case.case_id}: {status}", flush=True)
    write_json(folder / "summary.json", {"total": len(cases), "pipeline_status_counts": dict(counts)})
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corpus", required=True, type=Path, help="분할 매니페스트와 원문 파일이 있는 폴더")
    parser.add_argument("--split", required=True, choices=EXPOSED)
    parser.add_argument("--case-id", help="개발 또는 검증에서 한 사례만 실행")
    parser.add_argument("--model", required=True, help="ollama list에 표시되는 설치 모델 이름과 태그")
    parser.add_argument("--port", type=int, default=11434)
    parser.add_argument("--output", type=Path, default=Path("artifacts/llm-parser"))
    args = parser.parse_args()
    try:
        cases = load_sources(args.corpus, args.split)
        if args.case_id:
            cases = [case for case in cases if case.case_id == args.case_id]
            if not cases:
                raise ValueError("현재 분할에 해당 사례 ID가 없습니다.")
        if not 1 <= args.port <= 65535:
            raise ValueError("올바른 로컬 Ollama 포트를 지정하세요.")
        with httpx.Client(base_url=f"http://127.0.0.1:{args.port}", timeout=180, trust_env=False) as client:
            counts = run(client, args.model, cases, args.output)
    except (OSError, httpx.HTTPError, ValueError, TypeError, KeyError) as error:
        print(f"실행 실패: {error}", file=sys.stderr)
        return 1
    print(dict(counts))
    return 0 if counts["completed"] == len(cases) else 1


if __name__ == "__main__":
    raise SystemExit(main())
