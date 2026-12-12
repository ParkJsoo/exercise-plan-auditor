import { useRef } from 'react';
import { seoulDate } from './model';
import { validDate } from './dates';
import {
  maxTugRecords, recordTug, startTug, tugAids, tugChecks, tugDistances, tugOutcomes,
  tugInput, tugProblems, tugProtocol, tugReasons, tugSigns, tugSource, type TugRecord,
} from './assessment';
import './assessment.css';

type Props = { value?: TugRecord[]; onChange: (records: TugRecord[]) => void; throughDate?: string };
const checks = Object.keys(tugChecks) as (keyof typeof tugChecks)[];
const toggle = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter(entry => entry !== item) : [...list, item];

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T | ''; options: readonly T[]; onChange: (value: T | '') => void;
}) {
  return <label className="studio-field"><span>{label}</span>
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value as T | '')}>
      <option value="">미확인</option>
      {options.map(item => <option key={item}>{item}</option>)}
    </select>
  </label>;
}

function limit(throughDate?: string) {
  const today = seoulDate();
  return throughDate && validDate(throughDate) && throughDate < today ? throughDate : today;
}

export function AssessmentEditor({ value = [], onChange, throughDate }: Props) {
  const last = value.at(-1);
  const draft = last?.state === 'draft' ? last : undefined;
  const history = draft ? value.slice(0, -1) : value;
  const replaced = new Set(history.map(r => r.replaces));
  const maxDate = limit(throughDate);
  const problems = draft ? tugProblems(draft, maxDate) : [];
  const top = useRef<HTMLHeadingElement>(null);
  const move = () => requestAnimationFrame(() => {
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: 'start' });
  });
  const begin = (previous?: TugRecord) => {
    onChange([...history, startTug(previous)]);
    move();
  };
  const patch = (change: Partial<TugRecord>) => {
    if (draft) onChange([...history, { ...draft, verified: false, ...change }]);
  };
  const changeOutcome = (outcome: TugRecord['outcome']) => {
    if (!draft) return;
    if ((draft.seconds || draft.checks.length || draft.reason) &&
        !window.confirm('상태를 바꾸면 작성 중인 시간, 수행 조건과 사유를 지웁니다. 계속할까요?')) return;
    patch({ outcome, checks: [], seconds: '', reason: '', aidAllowed:false });
  };

  return <details className="tug-editor no-print">
    <summary>보행 검사 TUG · 선택{draft ? ' · 작성 중' : history.length ? ' · 기록 ' + history.length + '건' : ''}</summary>
    <h3 tabIndex={-1} ref={top}>일어나서 걷고 다시 앉기</h3>
    <p>전문가용 실측 기록입니다. 운동량, 낙상 위험 판정이나 운동 허가에 자동 반영하지 않습니다. 회원용 출력에는 포함되지 않습니다.</p>
    <p><a href={tugSource} target="_blank" rel="noopener noreferrer">{tugProtocol} 원문 PDF</a></p>
    {draft ? <div className="tug-form">
      <strong>{draft.replaces ? '기록 ' + (history.findIndex(r => r.id === draft.replaces) + 1) + ' 정정 · 이전 기록 유지' : '새 검사 기록'}</strong>
      <label className="studio-field"><span>TUG 검사일</span>
        <input type="date" max={maxDate} value={draft.date} onChange={e => patch({ date: validDate(e.target.value) ? e.target.value : '' })}/>
      </label>
      <Choice label="TUG 검사 상태" options={tugOutcomes} value={draft.outcome} onChange={changeOutcome}/>
      {draft.outcome && draft.outcome !== '측정 완료' && <>
        <p>중단하거나 마치지 못한 검사는 소요 시간 없이 기록합니다.</p>
        <Choice label="중단·미완료 사유" options={tugReasons} value={draft.reason} onChange={reason => patch({ reason })}/>
      </>}
      <Choice label="표시선까지 거리" options={tugDistances} value={draft.distance} onChange={distance => patch({ distance })}/>
      <Choice label="검사에 사용한 보조기" options={tugAids} value={draft.aid} onChange={aid => patch({ aid, aidAllowed: false })}/>
      {draft.aid && draft.aid !== '사용하지 않음' && <label className="tug-check">
        <input type="checkbox" checked={draft.aidAllowed} onChange={e => patch({ aidAllowed: e.target.checked })}/>
        이 검사에서 해당 보조기 사용이 허용됨을 확인
      </label>}
      {draft.outcome === '측정 완료' && <>
        <fieldset><legend>수행 조건과 계시</legend>
          {checks.map(k => <label key={k} className="tug-check">
            <input type="checkbox" checked={draft.checks.includes(k)} onChange={() => patch({ checks: toggle(draft.checks, k) })}/>
            {tugChecks[k]}
          </label>)}
        </fieldset>
        <label className="studio-field"><span>TUG 실측 시간 (초)</span>
          <input inputMode="decimal" autoComplete="off" value={draft.seconds}
            onChange={e => patch({ seconds: tugInput(e.target.value) })}/>
        </label>
        <p>소수점은 점으로 입력하세요. 물음표가 표시되면 숫자를 다시 확인하세요. 계획상 왕복 시간은 옮기지 않습니다.</p>
      </>}
      <details><summary>관찰한 움직임 · 선택 {draft.signs.length}개</summary>
        {tugSigns.map(sign => <label key={sign} className="tug-check">
          <input type="checkbox" checked={draft.signs.includes(sign)} onChange={() => patch({ signs: toggle(draft.signs, sign) })}/>
          {sign}
        </label>)}
      </details>
      <label className="tug-check">
        <input type="checkbox" checked={draft.verified} onChange={e => patch({ verified: e.target.checked })}/>
        관찰자로서 검사일과 실제 수행 내용, 검사 상태를 대조했습니다
      </label>
      {problems.length > 0 && <ul className="tug-issues" aria-label="검사 기록 확인 사항">
        {problems.map(problem => <li key={problem}>{problem}</li>)}
      </ul>}
      <div className="button-row">
        <button type="button" className="primary" disabled={!!problems.length} onClick={() => {
          onChange(recordTug(value, limit(throughDate)));
          move();
        }}>검사 기록 확정</button>
        <button type="button" onClick={() => {
          if (window.confirm('작성 중인 검사만 지울까요? 확정한 기록은 유지합니다.')) { onChange(history); move(); }
        }}>검사 작성 취소</button>
      </div>
    </div> : value.length < maxTugRecords
      ? <button type="button" onClick={() => begin()}>TUG 검사 기록 추가</button>
      : <p>검사 기록 한도에 도달했습니다.</p>}
    <p>작성 중인 내용과 확정 기록은 현재 작업에만 반영됩니다. 브라우저에 보관하려면 작업을 따로 저장하세요.</p>
    {[...history].reverse().map((record, index) => {
      const previous = replaced.has(record.id);
      return <article key={record.id} className="tug-record">
        <small>기록 {history.length - index} · {record.date}{previous && ' · 정정 전'}</small>
        <strong>{record.outcome} · {record.seconds ? record.seconds + '초' : record.reason}</strong>
        {record.date > maxDate && <p className="tug-issues">{maxDate} 이후의 기록입니다.</p>}
        <details><summary>검사 조건 보기</summary>
          <p>{record.protocol}{record.replaces && ' · 기록 ' + (history.findIndex(r => r.id === record.replaces) + 1) + ' 정정'}</p>
          <p>표시선 {record.distance || '미확인'} · 보조기 {record.aid || '미확인'}
            {record.aid && record.aid !== '사용하지 않음' && (record.aidAllowed ? ' (허용 확인)' : ' (허용 미확인)')}</p>
          {record.checks.length > 0 && <ul>{record.checks.map(k => <li key={k}>{tugChecks[k]}</li>)}</ul>}
          <p>관찰 항목 · {record.signs.join(', ') || '기록 없음'}</p>
          <p>관찰자 대조 완료</p>
        </details>
        {!draft && !previous && value.length < maxTugRecords &&
          <button type="button" onClick={() => begin(record)}>기록 {history.length - index} 정정</button>}
      </article>;
    })}
  </details>;
}
