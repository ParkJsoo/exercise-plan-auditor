# Exercise Plan Auditor

[한국어](README.md)

A local tool for checking calculated times, explicit constraints, intensity notation, and missing information in synthetic aerobic exercise plans for adults. It supports one week with a single repeated session template. The checks cover defined software rules. Clinical safety, individual exercise dosage, and training outcomes are outside its evaluation scope.

## Run locally

Use Python 3.12 or newer and Node.js 22.12 or newer. Once the dependencies are installed, audits run without an internet connection or an API key.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
npm --prefix frontend ci
```

Start the API from the repository root in one terminal.

```sh
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

Start the web app in a second terminal and open the [audit workspace](http://127.0.0.1:5174). The API schema is available in the [OpenAPI documentation](http://127.0.0.1:8002/docs).

```sh
npm --prefix frontend run dev
```

## Use the workspace

1. Choose an example under **Audit an example** (`예제로 검사`). To audit your own plan, open **Audit my plan** (`내 계획 검사`), paste your plan, and add any constraints. When ready, select **Run audit** (`검사 실행`).
2. Review violations and rules with insufficient information. Expand a rule to see its calculation and source excerpts. Activate an excerpt to jump to its source, then choose **Back to finding** (`판정으로 돌아가기`) to return to the same excerpt button.
3. Edit your plan and run the audit again to check changes. The workspace shows the execution status if extraction or evidence verification stops.

### Run with local AI

Start Ollama and specify a model installed locally. The following commands serve the built interface and API together at `http://127.0.0.1:5184`.

```sh
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 AUDITOR_OLLAMA_MODEL=qwen3:4b-instruct-2507-q4_K_M \
  .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 5184
```

Set `AUDITOR_OLLAMA_PORT` if Ollama listens on a port other than 11434. Example audits are available without a configured model. Text input goes to Ollama on this device, and the app does not save it to files. Plans can contain up to 3,500 characters and constraints up to 1,500.

## Supported checks

- Calculate elapsed time across fixed stages and non-nested intervals and compare it against declared session, available, and weekly durations.
- Check explicit weekly frequency bounds and equipment and activity exclusions. Unresolved label equivalence yields insufficient information.
- Distinguish HRmax percentage, HRR percentage, bpm, RPE, and qualitative intensity. The Borg CR10 check has no fixed upper limit of 10. [Borg products](https://borgperception.se/products/), [CR10 instructions](https://borgperception.se/cr10stinstr/)
- Report violation, insufficient information, satisfied, or not applicable for each rule. A rest week gives zero weekly elapsed time and still checks any explicit minimum frequency.

The API lists synthetic cases and rulesets, replays example audits, and supports local text audits (`POST /api/v1/audits/text`) and direct structured audits. Local text audits and example replays return excerpt offsets in Unicode code points.

## Local AI extraction

A model installed in Ollama can extract values from development or validation sources and pass them to the existing rules engine. The runner uses the dataset folder's `manifest.json` and the selected split's `cases.json`.

For supported Korean notation, the runner extracts clearly stated stage durations, interval repetitions, intensity scales, scheduled activities, and required equipment with their source excerpts. It distinguishes time calculated from stages from session and weekly totals stated in the source. The local model reads the remaining fields, and data that passes evidence checks goes to the rules engine.

```sh
.venv/bin/python -m evals.llm_audit --corpus /path/to/corpus --split development --model YOUR_LOCAL_MODEL
```

Use `--split validation` for validation cases, `--case-id` to run one case, and `--port` for an Ollama server on a different local port. The runner records extraction and evidence failures as execution statuses. Run records are saved under `artifacts/llm-parser/` by default. [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs)

## Verify

```sh
.venv/bin/python -m pytest
npm --prefix frontend run build
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

The browser tests start their own servers on ports 8002 and 5174. Both ports must be free. Set `AUDITOR_CHROME_PATH` to an installed Chrome executable to skip the Chromium download. The [development cases](data/cases/development.json) and [expected findings](data/gold/development.json) are synthetic regression fixtures.
