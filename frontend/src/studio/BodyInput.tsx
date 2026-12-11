import { useEffect, useRef, useState } from "react";

type Metric = "height" | "weight" | "skeletalMuscle" | "fatMass" | "fatPercent";
export type BodyMeasurement = {
  measuredOn: string; device: string; conditions: string; confirmedBy: string; confirmedAt: string;
  source: "manual" | "image" | "pdf";
  values: Array<{ metric: string; value: number; unit: string; page: number | null; region: string }>;
};
type Candidate = { metric: Metric; label: string; value: number; unit: string; page: number; region: number[]; reading: string };
type Reading = { candidates: Candidate[]; dates: string[]; detail: string; confirmed: false };
type Row = { value: string; unit: string; page: number | null; region: string };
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
    return [id, old ? { ...old, value: String(old.value) } : { value: "", unit: units[0], page: null, region: "" }];
  })) as Record<Metric, Row>;
}
function location(candidate: Candidate): string {
  const [x, y, w, h] = candidate.region;
  return candidate.region.length === 4 ? `왼쪽 ${Math.round(x * 100)}%, 위 ${Math.round(y * 100)}%, 너비 ${Math.round(w * 100)}%, 높이 ${Math.round(h * 100)}%` : "지표가 표시된 행";
}
function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export function BodyInput({ value, onChange, onInvalidate }: {
  value: BodyMeasurement | null;
  onChange: (value: BodyMeasurement | null) => void;
  onInvalidate: () => void;
}) {
  const [rows, setRows] = useState(() => emptyRows(value));
  const [measuredOn, setMeasuredOn] = useState(value?.measuredOn ?? "");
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
  function clearPreview() {
    if (currentPreview.current) URL.revokeObjectURL(currentPreview.current);
    currentPreview.current = "";
    setPreview(""); setFile(null);
    if (fileControl.current) fileControl.current.value = "";
  }
  function interrupt() {
    request.current?.abort(); request.current = null; setBusy(false);
  }
  function edit() {
    interrupt(); setChecked(false);
    if (value) { setPrevious(value); onInvalidate(); onChange(null); }
  }
  function selectFile(next: File | null) {
    edit(); clearPreview(); setReading(null); setMessage("");
    if (!next) return;
    if (!["image/png", "image/jpeg", "application/pdf"].includes(next.type) || next.size > 10 * 1024 * 1024) {
      setMessage("10 MB 이하의 PNG·JPEG 또는 단일 페이지 PDF를 선택하세요. 직접 입력으로 계속할 수 있습니다.");
      return;
    }
    // Values from different documents are never automatically combined.
    setRows(emptyRows()); setMeasuredOn(""); setDevice(""); setConditions("");
    const url = URL.createObjectURL(next); currentPreview.current = url; setPreview(url); setFile(next);
  }
  async function read() {
    if (!file) return;
    edit(); setReading(null); setMessage("");
    const controller = new AbortController(); request.current = controller; setBusy(true);
    try {
      const response = await fetch("/api/v1/body-input/read", {
        method: "POST", headers: { "Content-Type": file.type }, body: file, signal: controller.signal, cache: "no-store",
      });
      const next = await response.json() as Reading;
      if (request.current !== controller) return;
      if (!response.ok) throw new Error(next.detail || "결과지 읽기에 실패했습니다.");
      setReading(next);
      const nextRows = emptyRows();
      for (const { id } of metrics) {
        const matches = next.candidates.filter((item) => item.metric === id);
        if (matches.length === 1) {
          const item = matches[0];
          nextRows[id] = { value: String(item.value), unit: item.unit, page: item.page, region: location(item) };
        }
      }
      setRows(nextRows); setMeasuredOn(next.dates.length === 1 ? next.dates[0] : "");
      setMessage(next.candidates.length ? "읽은 값은 아직 미확인입니다. 원본과 대조해 수정하고 사용할 값만 확인하세요." : "명시된 지표·값·단위를 읽지 못했습니다. 계획의 문제가 아닙니다. 원본을 보며 직접 입력하세요.");
    } catch (error) {
      if (request.current === controller) setMessage(error instanceof Error ? error.message : "읽기에 실패했습니다. 직접 입력으로 계속하세요.");
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }
  const filled = metrics.filter(({ id }) => rows[id].value !== "");
  const validValues = filled.length > 0 && filled.every(({ id }) => {
    const number = Number(rows[id].value);
    return Number.isFinite(number) && number > 0 && (id !== "fatPercent" || number <= 100) &&
      (!file || Boolean(rows[id].region.trim()));
  });
  function confirm() {
    if (!checked || !validDate(measuredOn) || !validValues || !confirmedBy.trim() || busy) return;
    onChange({ measuredOn, device: device.trim(), conditions: conditions.trim(), confirmedBy: confirmedBy.trim(),
      confirmedAt: new Date().toISOString(), source: file ? file.type === "application/pdf" ? "pdf" : "image" : "manual",
      values: filled.map(({ id }) => ({ metric: id, value: Number(rows[id].value), unit: rows[id].unit,
        page: file ? rows[id].page ?? 1 : null, region: file ? rows[id].region.trim() : "직접 확인한 수기 입력" })),
    });
    clearPreview(); setReading(null); setChecked(false); setPrevious(null);
    setMessage("확인값만 계획 참고에 반영했습니다. 원본 미리보기는 제거했습니다. 원본 재대조에는 다시 첨부해야 합니다.");
  }
  return <section className="body-input" aria-labelledby="body-input-heading">
    <h3 id="body-input-heading">선택 · 인바디 / 체성분 자료</h3>
    <p>자료 없이도 계획을 완성할 수 있습니다. 확인값은 목표 상담과 재평가 참고에 사용하며 근력·통증 원인·재활 단계·운동 허가를 추정하지 않습니다.</p>
    <details><summary>지원 형식과 자료 처리</summary>
      <p>10 MB 이하 PNG·JPEG 사진/스크린샷과 단일 페이지 PDF를 원본 대조용으로 엽니다. macOS Vision이 이 기기에서 읽습니다. 외부 AI로 전송하지 않으며 서버 파일·일반 로그에 원본을 저장하지 않습니다.</p>
      <p>자동 읽기는 지표명·수치·단위가 같은 줄에 명시된 양식의 후보 추출입니다. 모든 인바디 기종·배치 지원이나 실제 결과지 정확도가 검증된 것은 아닙니다. 다중 페이지·날짜 혼합·분리된 표 셀·흐린 값은 직접 확인하세요. 자동 단위 변환·소수점 보정은 하지 않습니다.</p>
    </details>
    {value && <p role="status">확인값 사용 중 · {value.measuredOn} · {value.values.length}개 지표 · 확인자 {value.confirmedBy}</p>}
    <label>결과지 선택<input ref={fileControl} type="file" accept="image/png,image/jpeg,application/pdf" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} /></label>
    {file && <div className="button-row"><button type="button" onClick={read} disabled={busy}>결과지에서 값 읽기</button>
      <button type="button" onClick={() => { edit(); clearPreview(); setReading(null); setRows(emptyRows()); setMeasuredOn(""); setMessage("결과지를 제외했습니다. 직접 확인한 값은 수기로 입력하세요."); }}>결과지 제외</button></div>}
    {busy && <p role="status">이 기기에서 읽는 중… <button type="button" onClick={() => { interrupt(); setMessage("읽기 대기를 중단했습니다. 직접 수정하거나 다시 읽을 수 있습니다."); }}>읽기 중단</button></p>}
    {message && <p role="status">{message}</p>}
    {previous && <p className="notice">이전 확인값({previous.measuredOn}: {previous.values.map((item) => `${metrics.find(({ id }) => id === item.metric)?.label ?? item.metric} ${item.value} ${item.unit}`).join(", ")})과 비교해 사용할 날짜·단위를 정하세요. 현재 참고에서는 제외되어 다시 확인해야 합니다.</p>}
    <div className="body-compare" style={{ display: "grid", gridTemplateColumns: preview ? "repeat(auto-fit, minmax(260px, 1fr))" : "1fr", gap: "1rem" }}>
      {preview && <div>{file?.type === "application/pdf" ? <object data={preview} type="application/pdf" aria-label="체성분 PDF 원본" width="100%" height="600"><a href={preview} target="_blank" rel="noreferrer">원본 PDF 보기</a></object> : <img src={preview} alt="확인할 체성분 결과지 원본" style={{ width: "100%", maxHeight: 750, objectFit: "contain" }} />}</div>}
      <div>
        <label>측정일<input type="date" value={measuredOn} onChange={(event) => { edit(); setMeasuredOn(event.target.value); }} /></label>
        {reading && reading.dates.length > 1 && <p role="alert">날짜가 여러 개 읽혔습니다: {reading.dates.join(", ")}. 한 측정일의 값만 선택하고 원본에서 날짜를 확인하세요.</p>}
        <label>기기 표기 (선택)<input value={device} onChange={(event) => { edit(); setDevice(event.target.value); }} placeholder="원본에 적힌 모델명" /></label>
        {metrics.map(({ id, label, units }) => {
          const candidates = reading?.candidates.filter((item) => item.metric === id) ?? [];
          return <fieldset key={id}><legend>{label} <small>비워 두면 제외</small></legend>
            <div style={{ display: "flex", gap: ".5rem" }}><input aria-label={`${label} 값`} type="number" min="0" step="any" value={rows[id].value} onChange={(event) => {
              edit(); setRows({ ...rows, [id]: { ...rows[id], value: event.target.value } });
            }} /><select aria-label={`${label} 단위`} value={rows[id].unit} onChange={(event) => {
              edit(); setRows({ ...rows, [id]: { ...rows[id], unit: event.target.value } });
            }}>{units.map((unit) => <option key={unit}>{unit}</option>)}</select></div>
            {file && <label>원본 위치<input aria-label={`${label} 원본 위치`} value={rows[id].region} placeholder="예: 1페이지 체성분 분석의 체중 행" onChange={(event) => { edit(); setRows({ ...rows, [id]: { ...rows[id], region: event.target.value } }); }} /></label>}
            {candidates.length > 1 && <p>자료 간 상충 또는 반복 값입니다. 사용할 항목을 원본과 대조해 선택하세요.</p>}
            {candidates.map((item, index) => <div key={index}><small>읽힌 후보: {item.reading} · {item.page}페이지 · {location(item)}</small>{candidates.length > 1 && <button type="button" onClick={() => {
              edit(); setRows({ ...rows, [id]: { value: String(item.value), unit: item.unit, page: item.page, region: location(item) } });
            }}>이 후보 선택 ({item.value} {item.unit})</button>}</div>)}
          </fieldset>;
        })}
        <label>측정 조건 / 다음 비교 때 확인할 점 (선택)<textarea value={conditions} placeholder="측정 시점·수분 상태 등 확인한 조건. 변화의 원인을 운동 효과로 단정하지 않습니다." onChange={(event) => { edit(); setConditions(event.target.value); }} /></label>
        <label>체성분 확인자<input value={confirmedBy} onChange={(event) => { edit(); setConfirmedBy(event.target.value); }} /></label>
        <label><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} />한 측정일의 지표명·수치·소수점·단위를 원본 또는 직접 확인한 기록과 대조했습니다.</label>
        <div className="button-row"><button type="button" disabled={!checked || !validValues || !validDate(measuredOn) || !confirmedBy.trim() || busy} onClick={confirm}>확인값 사용 · 원본 제거</button>
          <button type="button" onClick={() => { edit(); clearPreview(); setRows(emptyRows()); setMeasuredOn(""); setDevice(""); setConditions(""); setReading(null); setPrevious(null); onChange(null); setMessage("체성분 자료를 제외했습니다. 자료 없이 계획을 계속 작성할 수 있습니다."); }}>체성분 없이 계속</button></div>
      </div>
    </div>
  </section>;
}
