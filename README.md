# 운동계획 검증기

[English](README.en.md)

일반 성인의 가상 유산소 운동계획에서 시간 계산, 명시된 제약, 강도 표현과 누락 정보를 점검하는 로컬 도구입니다. 한 주에 같은 세션을 반복하는 계획을 지원합니다. 검사 범위는 코드에 정의된 규칙이며 임상 안전성, 개인별 적정 운동량 및 운동 효과는 평가 범위 밖입니다.

## 실행

Python 3.12 이상과 Node.js 22.12 이상이 필요합니다. 의존성을 설치한 뒤에는 인터넷 연결이나 API 키 없이 검사를 실행할 수 있습니다.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
npm --prefix frontend ci
```

저장소 루트의 첫 번째 터미널에서 API를 시작합니다.

```sh
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
```

두 번째 터미널에서 웹을 시작하고 [검사 화면](http://127.0.0.1:5174)을 엽니다. API 스키마는 [OpenAPI 문서](http://127.0.0.1:8002/docs)에서 확인할 수 있습니다.

```sh
npm --prefix frontend run dev
```

## 사용

1. 빠르게 둘러보려면 **예제로 검사**에서 예제를 선택합니다. 자신의 계획을 검사하려면 **내 계획 검사**에서 운동계획을 붙여 넣고, 필요하면 이용 조건을 적습니다. 준비되면 **검사 실행**을 누릅니다.
2. 위반과 정보 부족 규칙을 확인합니다. 규칙을 열면 계산과 원문 인용을 볼 수 있습니다. 인용을 눌러 원문으로 이동하고 **판정으로 돌아가기**로 같은 인용 위치에 복귀합니다.
3. 계획을 고쳐 다시 확인하려면 글을 수정하고 다시 검사합니다. 원문 추출이나 인용 확인이 중단되면 실행 상태를 표시합니다.

### 로컬 AI 사용

Ollama를 실행하고 설치한 로컬 모델의 이름을 지정합니다. 아래 명령은 빌드한 화면과 API를 한 주소에서 제공하며, 접속 주소는 `http://127.0.0.1:5184`입니다.

```sh
npm --prefix frontend run build
AUDITOR_SERVE_WEB=1 AUDITOR_OLLAMA_MODEL=qwen3:4b-instruct-2507-q4_K_M \
  .venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 5184
```

Ollama가 기본 포트 11434 이외의 포트에서 실행 중이면 `AUDITOR_OLLAMA_PORT`도 지정합니다. 모델이 설정되지 않은 경우에도 예제 검사는 사용할 수 있습니다. 원문 입력은 이 기기의 Ollama를 사용하며, 앱은 입력을 파일에 저장하지 않습니다. 운동계획은 3,500자, 이용 조건은 1,500자까지 입력할 수 있습니다.

## 검사 범위

- 고정 시간 단계와 중첩되지 않은 인터벌의 전체 경과 시간을 계산하고, 명시 세션 시간·가용 시간·주간 시간과 대조합니다.
- 명시된 주간 횟수 범위와 장비·활동 제외 조건을 확인합니다. 표현의 동등성을 확인할 수 없는 경우 보류합니다.
- 강도 표현에서 HRmax 비율, HRR 비율, bpm, RPE, 정성 표현을 구분합니다. Borg CR10에는 10을 고정 상한으로 적용하는 규칙이 없습니다. [Borg 제품 설명](https://borgperception.se/products/), [CR10 지침](https://borgperception.se/cr10stinstr/)
- 위반, 정보 부족, 충족, 해당 없음을 구분합니다. 휴식 주의 주간 합계는 0이며, 명시된 최소 횟수 제약은 계속 검사합니다.

API는 가상 사례와 규칙집, 예제 재생, 로컬 원문 검사(`POST /api/v1/audits/text`), 직접 구조 입력을 제공합니다. 원문 검사와 예제 재생의 인용 위치는 Unicode 코드 포인트 기준입니다.

## 로컬 AI 원문 추출

Ollama에 설치한 로컬 모델로 개발용 또는 검증용 원문을 구조화하고 기존 규칙 엔진에 전달할 수 있습니다. 실행기는 데이터셋 폴더의 `manifest.json`과 선택한 분할의 `cases.json`을 사용합니다.

지원하는 한국어 표기에서 단계별 시간, 인터벌 반복, 강도 기준, 일정의 운동 종류와 필요 장비를 원문 구절과 함께 추출합니다. 단계에서 계산한 시간과 원문에 명시된 세션·주간 합계를 구분합니다. 로컬 모델은 남은 항목을 읽고, 근거 검증을 통과한 구조가 규칙 엔진에 전달됩니다.

```sh
.venv/bin/python -m evals.llm_audit --corpus /path/to/corpus --split development --model YOUR_LOCAL_MODEL
```

검증용 실행은 `--split validation`을 사용합니다. 한 사례를 확인하려면 `--case-id`를, 별도 포트의 Ollama를 사용하려면 `--port`를 지정합니다. 추출 또는 근거 검증에 실패하면 그 상태를 기록합니다. 실행 기록은 기본적으로 `artifacts/llm-parser/`에 저장됩니다. [Ollama 구조화 출력](https://docs.ollama.com/capabilities/structured-outputs)

## 검증

```sh
.venv/bin/python -m pytest
npm --prefix frontend run build
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend run test:e2e
```

브라우저 테스트는 8002와 5174 포트에서 자체 서버를 시작하므로 두 포트가 비어 있어야 합니다. `AUDITOR_CHROME_PATH`에 설치된 Chrome 실행 파일을 지정하면 Chromium 다운로드를 생략할 수 있습니다. [개발 사례](data/cases/development.json)와 [기대 판정](data/gold/development.json)은 회귀 검사용 합성 자료입니다.
