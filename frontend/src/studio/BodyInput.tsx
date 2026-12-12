import { useEffect, useId, useRef, useState } from "react";
import "./body-input.css";

type Metric = "height" | "weight" | "skeletalMuscle" | "fatMass" | "fatPercent";
export type BodyMeasurement = {
  measuredOn: string; device: string; conditions: string; confirmedBy: string; confirmedAt: string;
  source: "manual" | "image" | "pdf";
  values: Array<{ metric: string; value: number; unit: string; page: number | null; region: string }>;
};
type Candidate = { metric: Metric; label: string; value: number; unit: string; page: number; region: number[]; reading: string };
type Reading = { candidates: Candidate[]; dates: string[]; detail: string; confirmed: false };
type Row = {
  value: string; unit: string; page: number | null; region: string;
  edited?: boolean; typedValue?: boolean; typedUnit?: boolean; typedRegion?: boolean;
};
const metrics: Array<{ id: Metric; label: string; units: string[] }> = [
  { id: "height", label: "키", units: ["cm", "in"] },
  { id: "weight", label: "체중", units: ["kg", "lb"] },
  { id: "skeletalMuscle", label: "골격근량", units: ["kg", "lb"] },
  { id: "fatMass", label: "체지방량", units: ["kg", "lb"] },
  { id: "fatPercent", label: "체지방률", units: ["%"] },
];
function emptyRows(value?: BodyMeasurement | null): Record<Metric, Row> {
  return Object.fromEntries(metrics.map(({ id, units }) => {
    const old = value?.values.find((item) => item.metric === id);
    return [id, old ? { ...old, value: String(old.value), edited: true, typedValue: true, typedUnit: true, typedRegion: true } :
      { value: "", unit: units[0], page: null, region: "" }];
  })) as Record<Metric, Row>;
}
function candidateRow(candidate: Candidate): Row {
  return { value: String(candidate.value), unit: candidate.unit, page: candidate.page, region: location(candidate),
    typedValue: false, typedUnit: false, typedRegion: false };
}
function candidateDateConflict(reading: Reading, enteredDate: string): boolean {
  return reading.dates.length > 1 ||
    Boolean(enteredDate && reading.dates.length === 1 && enteredDate !== reading.dates[0]);
}
function keepTypedRows(rows: Record<Metric, Row>): Record<Metric, Row> {
  const result = emptyRows();
  for (const { id } of metrics) {
    const previous = rows[id];
    if (previous.typedValue) result[id].value = previous.value;
    if (previous.typedValue || previous.typedUnit) result[id].unit = previous.unit;
    if (previous.typedRegion) result[id].region = previous.region;
    if (previous.typedValue || previous.typedUnit || previous.typedRegion) {
      Object.assign(result[id], {
        edited: true, typedValue: previous.typedValue, typedUnit: previous.typedUnit, typedRegion: previous.typedRegion,
      });
    }
  }
  return result;
}
function location(candidate: Candidate): string {
  const [x, y, w, h] = candidate.region;
  return candidate.region.length === 4 ? `왼쪽 ${Math.round(x * 100)}%, 위 ${Math.round(y * 100)}%, 너비 ${Math.round(w * 100)}%, 높이 ${Math.round(h * 100)}%` : "지표가 표시된 행";
}
function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function localMacReaderAvailable(): boolean {
  const host = window.location.hostname;
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // This only controls the offered UI path. The API independently enforces local access.
  return loopback && /Mac/i.test(navigator.platform) && !mobile;
}

export function BodyInput({ value, onChange, onInvalidate, onDraftChange }: {
  value: BodyMeasurement | null;
  onChange: (value: BodyMeasurement | null) => void;
  onInvalidate: () => void;
  onDraftChange?: (dirty: boolean) => void;
}) {
  const headingId = useId();
  const [draftDirty, setDraftDirty] = useState(false);
  useEffect(() => { onDraftChange?.(draftDirty); }, [draftDirty, onDraftChange]);
  const [canReadLocally] = useState(localMacReaderAvailable);
  const [comparePane, setComparePane] = useState<"source" | "values">("values");
  const [zoom, setZoom] = useState(1);
  const sourcePane = useRef<HTMLDivElement>(null);
  const valuesPane = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Partial<Record<Metric, HTMLFieldSetElement>>>({});
  const returnMetric = useRef<Metric | null>(null);
  const [rows, setRows] = useState(() => emptyRows(value));
  const [dateInput, setDateInput] = useState({ value: value?.measuredOn ?? "", edited: Boolean(value) });
  const measuredOn = dateInput.value;
  const [device, setDevice] = useState(value?.device ?? "");
  const [conditions, setConditions] = useState(value?.conditions ?? "");
  const [confirmedBy, setConfirmedBy] = useState(value?.confirmedBy ?? "");
  const [checked, setChecked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [previous, setPrevious] = useState<BodyMeasurement | null>(null);
  const request = useRef<AbortController | null>(null);
  const currentPreview = useRef("");
  const fileControl = useRef<HTMLInputElement>(null);
  useEffect(() => () => {
    request.current?.abort();
    if (currentPreview.current) URL.revokeObjectURL(currentPreview.current);
  }, []);
  function clearPreview(clearInput = true) {
    if (currentPreview.current) URL.revokeObjectURL(currentPreview.current);
    currentPreview.current = "";
    setPreview(""); setFile(null); setZoom(1); setComparePane("values"); returnMetric.current = null;
    if (clearInput && fileControl.current) fileControl.current.value = "";
  }
  function interrupt() {
    request.current?.abort(); request.current = null; setBusy(false);
  }
  function edit() {
    interrupt(); setChecked(false); setDraftDirty(true);
    if (value) { setPrevious(value); onInvalidate(); onChange(null); }
  }
  function editRow(id: Metric, change: Partial<Row>) {
    edit();
    setRows(current => ({ ...current, [id]: { ...current[id], ...change, edited: true } }));
  }
  function editDate(date: string) {
    edit();
    setDateInput({ value: date, edited: true });
    if (reading && candidateDateConflict(reading, date)) setRows(keepTypedRows);
  }
  function changeUnit(id: Metric, unit: string) {
    const previous = rows[id];
    if (previous.value && !previous.typedValue) {
      editRow(id, { unit, value: "", typedUnit: true, typedValue: true });
      setMessage("단위를 바꿨습니다. 원본에서 값과 단위를 대조하고 수치를 다시 입력하세요.");
    } else editRow(id, { unit, typedUnit: true });
  }
  function selectFile(next: File | null) {
    if (!next) return;
    if (/\.(heic|heif)$/i.test(next.name) || /image\/(heic|heif)/i.test(next.type)) {
      setMessage("HEIC·HEIF 사진은 현재 지원하지 않습니다. 사진을 JPEG·PNG로 내보내거나 화면 캡처/PDF를 선택하세요. 기존 입력과 원본은 유지했습니다. 외부 변환 서비스로 자동 전송하지 않습니다.");
      if (fileControl.current) fileControl.current.value = "";
      return;
    }
    if (!["image/png", "image/jpeg", "application/pdf"].includes(next.type) || next.size > 10 * 1024 * 1024) {
      setMessage("10 MB 이하의 PNG·JPEG 또는 단일 페이지 PDF를 선택하세요. 기존 입력과 원본은 유지했습니다. 직접 입력으로 계속할 수 있습니다.");
      if (fileControl.current) fileControl.current.value = "";
      return;
    }
    edit(); clearPreview(false); setReading(null); setMessage("");
    // Values from different documents are never automatically combined.
    setRows(emptyRows()); setDateInput({ value: "", edited: false }); setDevice(""); setConditions("");
    const url = URL.createObjectURL(next); currentPreview.current = url; setPreview(url); setFile(next); setComparePane("source");
  }
  function showPane(pane: "source" | "values", metric?: Metric) {
    if (metric) returnMetric.current = metric;
    setComparePane(pane);
    requestAnimationFrame(() => {
      const target = pane === "source" ? sourcePane.current :
        (returnMetric.current ? rowRefs.current[returnMetric.current] : null) ?? valuesPane.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }
  async function read() {
    if (!file || !canReadLocally) return;
    edit(); setMessage("");
    const controller = new AbortController(); request.current = controller; setBusy(true);
    try {
      const response = await fetch("/api/v1/body-input/read", {
        method: "POST", headers: { "Content-Type": file.type }, body: file, signal: controller.signal, cache: "no-store",
      });
      const next = await response.json() as Reading;
      if (request.current !== controller) return;
      if (!response.ok) throw new Error(next.detail || "결과지 읽기에 실패했습니다.");
      const blocked = candidateDateConflict(next, dateInput.edited ? measuredOn : "");
      setReading(next); setComparePane("values");
      setRows(current => {
        if (blocked) return keepTypedRows(current);
        const refreshed = emptyRows();
        for (const { id } of metrics) {
          // Restore operator input, including explicitly discarded fields.
          if (current[id].edited) refreshed[id] = current[id];
          else {
            const matches = next.candidates.filter(item => item.metric === id);
            if (matches.length === 1) refreshed[id] = candidateRow(matches[0]);
          }
        }
        return refreshed;
      });
      setDateInput(current => current.edited ? current : { value: next.dates.length === 1 ? next.dates[0] : "", edited: false });
      setMessage(next.candidates.length ? "읽은 값은 아직 미확인입니다. 원본과 대조해 수정하고 사용할 값만 확인하세요." : "명시된 지표·값·단위를 읽지 못했습니다. 계획의 문제가 아닙니다. 원본을 보며 직접 입력하세요.");
    } catch (error) {
      if (request.current === controller) setMessage(error instanceof Error ? error.message : "읽기에 실패했습니다. 직접 입력으로 계속하세요.");
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }
  const blockedCandidates = Boolean(reading && candidateDateConflict(reading, dateInput.edited ? measuredOn : ""));
  const filled = metrics.filter(({ id }) => rows[id].value !== "");
  const validValues = filled.length > 0 && filled.every(({ id }) => {
    const number = Number(rows[id].value);
    return Number.isFinite(number) && number > 0 && (id !== "fatPercent" || number <= 100) &&
      (!file || Boolean(rows[id].region.trim()));
  });
  const canConfirm = draftDirty && checked && validDate(measuredOn) && validValues && Boolean(confirmedBy.trim()) && !busy;
  function confirm() {
    if (!canConfirm) return;
    onChange({ measuredOn, device: device.trim(), conditions: conditions.trim(), confirmedBy: confirmedBy.trim(),
      confirmedAt: new Date().toISOString(), source: file ? file.type === "application/pdf" ? "pdf" : "image" : "manual",
      values: filled.map(({ id }) => ({ metric: id, value: Number(rows[id].value), unit: rows[id].unit,
        page: file ? rows[id].page : null, region: file ? rows[id].region.trim() : "직접 확인한 수기 입력" })),
    });
    clearPreview(); setReading(null); setChecked(false); setPrevious(null); setDraftDirty(false);
    setMessage("확인값만 계획 참고에 반영했습니다. 원본 미리보기는 제거했습니다. 원본 재대조에는 다시 첨부해야 합니다.");
  }
  return <section className="body-input" aria-labelledby={headingId}>
    <h3 id={headingId}>선택 · 인바디 / 체성분 자료</h3>
    <p>자료 없이도 계획을 완성할 수 있습니다. 확인값은 목표 상담과 재평가 참고에 사용하며 근력·통증 원인·재활 단계·운동 허가를 추정하지 않습니다.</p>
    <details><summary>지원 형식과 자료 처리</summary>
      <p>10 MB 이하 PNG·JPEG 사진/스크린샷과 단일 페이지 PDF를 원본 대조용으로 엽니다. HEIC·HEIF는 지원하지 않으며 JPEG·PNG로 내보내거나 화면 캡처/PDF를 사용하세요.</p>
      <p>자동 읽기는 Swift/Vision과 로컬 API가 실행되는 macOS 컴퓨터에서만 시도할 수 있습니다. 휴대폰·태블릿·Windows에서는 원본을 대조해 직접 입력합니다. 화면을 휴대폰에서 연다고 PC 읽기 서비스에 연결되거나 휴대폰 안에서 OCR이 실행되는 것은 아닙니다.</p>
      <p>자동 읽기를 요청한 경우에만 파일을 같은 컴퓨터의 로컬 API에 보냅니다. 수기 대조는 브라우저 안에서 처리하며 외부 AI 전송·결과지 원본 저장은 하지 않습니다. 앱의 원본 미리보기는 확인·제외 시 해제됩니다. 별도로 연 원본 탭은 직접 닫아 주세요.</p>
      <p>자동 읽기는 지표명·수치·단위가 같은 줄에 명시된 양식의 후보 추출입니다. 모든 인바디 기종·배치 지원이나 실제 결과지 정확도가 검증된 것은 아닙니다. 다중 페이지·날짜 혼합·분리된 표 셀·흐린 값은 직접 확인하세요. 자동 단위 변환·소수점 보정은 하지 않습니다.</p>
    </details>
    {value && <p role="status">확인값 사용 중 · {value.measuredOn} · {value.values.length}개 지표 · 확인자 {value.confirmedBy}</p>}
    <p className="body-reader-status">{canReadLocally ? "자동 읽기 시도 가능 · macOS 로컬 API 실행이 필요합니다. 실패하면 원본을 보며 직접 입력하세요." : "이 브라우저에서는 원본 대조·수기 입력을 사용합니다. 모바일 자동 읽기는 제공하지 않습니다."}</p>
    <label className="body-file-field">결과지 선택<input ref={fileControl} type="file" accept="image/png,image/jpeg,application/pdf,.heic,.heif,image/heic,image/heif" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} /></label>
    {file && <p className="body-source-kind">대조 중인 원본: {file.type === "application/pdf" ? "PDF" : file.type === "image/png" ? "PNG 이미지" : "JPEG 이미지"} · 확인 전 임시 열람</p>}
    {file && <div className="button-row">{canReadLocally && <button type="button" onClick={read} disabled={busy}>결과지에서 값 읽기</button>}
      <button type="button" onClick={() => { edit(); clearPreview(); setReading(null); setRows(emptyRows()); setDateInput({ value: "", edited: false }); setDevice(""); setConditions(""); setConfirmedBy(""); setPrevious(null); setDraftDirty(false); setMessage("결과지를 제외했습니다. 직접 확인한 값은 수기로 입력하세요."); }}>결과지 제외</button></div>}
    {busy && <p role="status">macOS 로컬 API에서 읽는 중… <button type="button" onClick={() => { interrupt(); setMessage("읽기 대기를 중단했습니다. 직접 수정하거나 다시 읽을 수 있습니다."); }}>읽기 중단</button></p>}
    {message && <p role="status">{message}</p>}
    {previous && <p className="notice">이전 확인값({previous.measuredOn}: {previous.values.map((item) => `${metrics.find(({ id }) => id === item.metric)?.label ?? item.metric} ${item.value} ${item.unit}`).join(", ")})과 비교해 사용할 날짜·단위를 정하세요. 현재 참고에서는 제외되어 다시 확인해야 합니다.</p>}
    {preview && <div className="body-pane-nav" role="group" aria-label="결과지 대조 화면">
      <button type="button" aria-pressed={comparePane === "source"} onClick={() => showPane("source")}>원본 보기</button>
      <button type="button" aria-pressed={comparePane === "values"} onClick={() => showPane("values")}>확인값 입력</button>
    </div>}
    <div className={`body-compare${preview ? " has-preview" : ""}`} data-pane={comparePane}>
      {preview && <div ref={sourcePane} tabIndex={-1} className="body-source-pane" role="region" aria-label="결과지 원본 대조">
        <h4>원본 대조</h4>
        {file?.type === "application/pdf" ? <>
          <p>PDF 표시·확대는 브라우저의 PDF 뷰어를 사용합니다. 표시되지 않으면 원본을 별도 탭에서 연 뒤 이 입력 화면으로 돌아오세요. 대조 후 원본 탭을 직접 닫아 주세요.</p>
          <a className="body-original-link" href={preview} target="_blank" rel="noreferrer">원본 PDF 크게 보기 (새 탭)</a>
          <object data={preview} type="application/pdf" aria-label="체성분 PDF 원본" width="100%" height="520"><p>내장 PDF 표시를 지원하지 않습니다. 위의 원본 PDF 크게 보기를 사용하세요.</p></object>
        </> : <>
          <div className="body-zoom-controls" role="group" aria-label="결과지 이미지 확대">
            <button type="button" aria-label="원본 축소" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - 0.5))}>−</button>
            <output aria-live="polite">{Math.round(zoom * 100)}%</output>
            <button type="button" aria-label="원본 확대" disabled={zoom >= 4} onClick={() => setZoom(z => Math.min(4, z + 0.5))}>＋</button>
            <button type="button" onClick={() => setZoom(1)}>화면에 맞춤</button>
          </div>
          <p className="body-source-help">확대한 사진 안을 좌우·위아래로 스크롤해 날짜와 수치를 확인하세요.</p>
          <div className="body-image-viewport" tabIndex={0} aria-label="확대한 결과지 스크롤 영역"><img src={preview} alt="확인할 체성분 결과지 원본" style={{ width: `${zoom * 100}%` }} /></div>
        </>}
        <button type="button" className="body-return-values" onClick={() => showPane("values")}>확인값으로 돌아가기</button>
      </div>}
      <div ref={valuesPane} tabIndex={-1} className="body-values-pane" role="region" aria-label="체성분 확인값 입력">
        <label>측정일<input type="date" value={measuredOn} onChange={(event) => editDate(event.target.value)} /></label>
        {reading && blockedCandidates && <p role="alert">{reading.dates.length > 1
          ? `날짜가 여러 개 읽혔습니다 (${reading.dates.join(", ")}).`
          : `직접 입력한 측정일과 읽은 날짜(${reading.dates[0]})가 다릅니다.`} 읽은 수치는 후보로만 표시합니다. 하루치 자료를 다시 첨부하거나 원본에서 같은 날짜의 값과 단위를 확인해 직접 입력하세요.</p>}
        <label>기기 표기 (선택)<input value={device} onChange={(event) => { edit(); setDevice(event.target.value); }} placeholder="원본에 적힌 모델명" /></label>
        {metrics.map(({ id, label, units }) => {
          const candidates = reading?.candidates.filter((item) => item.metric === id) ?? [];
          return <fieldset key={id} ref={element => { if (element) rowRefs.current[id] = element; else delete rowRefs.current[id]; }} tabIndex={-1}><legend>{label} <small>비워 두면 제외</small></legend>
            <div style={{ display: "flex", gap: ".5rem" }}><input aria-label={`${label} 값`} type="number" inputMode="decimal" min="0" step="any" value={rows[id].value} onChange={(event) => editRow(id, { value: event.target.value, typedValue: true })} /><select aria-label={`${label} 단위`} value={rows[id].unit} onChange={(event) => changeUnit(id, event.target.value)}>{units.map((unit) => <option key={unit}>{unit}</option>)}</select></div>
            {file && <button type="button" className="body-compare-metric" onClick={() => showPane("source", id)}>{label} 원본 대조</button>}
            {file && <label>원본 위치<input aria-label={`${label} 원본 위치`} value={rows[id].region} placeholder="예: 1페이지 체성분 분석의 체중 행" onChange={(event) => editRow(id, { region: event.target.value, typedRegion: true })} /></label>}
            {candidates.length > 1 && !blockedCandidates && <p>자료 간 상충 또는 반복 값입니다. 사용할 항목을 원본과 대조해 선택하세요.</p>}
            {candidates.map((item, index) => <div key={index}><small>읽힌 후보: {item.reading} · {item.page}페이지 · {location(item)}</small>{candidates.length > 1 && !blockedCandidates && <button type="button" onClick={() => editRow(id, candidateRow(item))}>이 후보 선택 ({item.value} {item.unit})</button>}</div>)}
          </fieldset>;
        })}
        <label>측정 조건 / 다음 비교 때 확인할 점 (선택)<textarea value={conditions} placeholder="측정 시점·수분 상태 등 확인한 조건. 변화의 원인을 운동 효과로 단정하지 않습니다." onChange={(event) => { edit(); setConditions(event.target.value); }} /></label>
        <label>체성분 확인자<input value={confirmedBy} onChange={(event) => { edit(); setConfirmedBy(event.target.value); }} /></label>
        <label><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} disabled={!draftDirty || busy} />한 측정일의 지표명·수치·소수점·단위를 원본 또는 직접 확인한 기록과 대조했습니다.</label>
        <div className="button-row body-confirm-actions"><button type="button" disabled={!canConfirm} onClick={confirm}>확인값 사용 · 원본 제거</button>
          <button type="button" onClick={() => { edit(); clearPreview(); setRows(emptyRows()); setDateInput({ value: "", edited: false }); setDevice(""); setConditions(""); setReading(null); setPrevious(null); setConfirmedBy(""); setDraftDirty(false); onChange(null); setMessage("체성분 자료를 제외했습니다. 자료 없이 계획을 계속 작성할 수 있습니다."); }}>체성분 없이 계속</button></div>
      </div>
    </div>
  </section>;
}
