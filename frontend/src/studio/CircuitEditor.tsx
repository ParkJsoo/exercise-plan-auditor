import type { Member, Session } from './model';
import { sessionTimeText, sessionTimingReady } from './model';
import { circuitIssues, circuitLimit, circuitSummary, minimumSeconds, newCircuit, observationKey, soloZone, teamFor, type Circuit } from './circuit';
import './circuit.css';

type Props = {member:Member; session:Session & {circuit?:Circuit}; onChange:(circuit?:Circuit)=>void};
function NumberField({label,value,set,min=1}:{label:string; value:number|null; set:(n:number|null)=>void; min?:number}) {
  return <label className="studio-field">
    <span>{label}</span>
    <input type="number" min={min} inputMode="numeric" value={value??''} onChange={e=>set(e.target.value===''?null:Number(e.target.value))}/>
  </label>;
}

export function CircuitEditor({member,session,onChange}:Props) {
  const table=session.circuit;
  if (!table) return member.rehab || member.goal==='rehab' ? null :
    <button type="button" className="no-print" onClick={()=>onChange(newCircuit(session))}>그룹 순환표 추가</button>;
  const edit=(update:(copy:Circuit)=>void)=>{
    const copy=structuredClone(table);
    update(copy);
    onChange({...copy,observation:'unknown',checkedFor:''});
  };
  const issues=circuitIssues(member,session);
  const [summary,...lines]=circuitSummary(session);
  const observation=table.checkedFor===observationKey(member,session,table)?table.observation:'unknown';
  const exerciseMap=new Map(session.exercises.map(e=>[e.id,e]));
  const mismatched=table.teams.some(t=>t.bookings.length!==exerciseMap.size ||
    new Set(t.bookings.map(b=>b.exerciseId)).size!==exerciseMap.size || t.bookings.some(b=>!exerciseMap.has(b.exerciseId)));
  return <section className="circuit-editor no-print" aria-label="그룹 순환 운영표" tabIndex={-1}>
    <div className="circuit-heading">
      <h3>그룹 순환 운영표</h3>
      <button type="button" onClick={()=>{
        if (window.confirm('이 회차의 그룹 운영표를 지울까요? 개인 운동계획은 유지됩니다.')) onChange(undefined);
      }}>순환표 제거</button>
    </div>
    <p>지도자 전용 · 이 회차의 장소와 장비를 여러 조가 나눠 쓸 때 작성하세요. 이름 대신 조 번호를 사용합니다.</p>
    <p>개인 계획 {sessionTimingReady(session)?'약 '+sessionTimeText(session):'시간 계산 대기'} · 운영표의 대기와 이동은 회원용 실행량에 더하지 않습니다. 각 참여자의 운동 순서와 허용 범위는 따로 확인하세요.</p>
    <div className="circuit-fields">
      <NumberField label="최소 이동 시간 (초)" min={0} value={table.transfer} set={n=>edit(c=>c.transfer=n)}/>
      <NumberField label="동시 관찰 가능 구역 수" value={table.coverage} set={n=>edit(c=>c.coverage=n)}/>
    </div>
    <p>장소별 장비 관리에서 보유 수량을, 운동 입력란에서 1인당 사용 수량을 적으세요. 한 구역에는 한 번에 한 조만 배정하세요. 1인 전용 구역은 정원을 1명으로 기록하세요.</p>
    {table.zones.map((zone,z)=><div className="circuit-zone" key={z}>
      <label className="studio-field"><span>구역 이름</span>
        <input placeholder={z+1+'번 구역'} maxLength={80} value={zone.name} onChange={e=>edit(c=>c.zones[z].name=e.target.value)}/>
      </label>
      <NumberField label="구역 정원 (명)" value={zone.capacity} set={n=>edit(c=>c.zones[z].capacity=n)}/>
      {table.zones.length>1 && <button type="button" aria-label={z+1+'번 구역 제거'} onClick={()=>{
        if (!window.confirm('이 구역을 지우고 해당 운동의 구역 배정을 해제할까요?')) return;
        edit(c=>{
          c.zones.splice(z,1);
          for (const t of c.teams) for (const b of t.bookings) {
            if (b.zone===z) b.zone=null;
            else if (b.zone!=null && b.zone>z) b.zone--;
          }
        });
      }}>제거</button>}
    </div>)}
    <button type="button" disabled={table.zones.length>=circuitLimit} onClick={()=>edit(c=>c.zones.push({name:'',capacity:null}))}>구역 추가</button>
    <h4>조별 배정</h4>
    <p>각 조에 이 회차의 운동을 한 번씩 배정합니다. 회차 시작을 0초로 두고 각 구역의 사용 시간을 적으세요. 다른 구역으로 옮길 때는 두 운동 사이에 실제 이동 시간을 남겨 두세요. 구역 이동이 없으면 최소 이동 시간은 0초로 입력할 수 있습니다.</p>
    {mismatched && <button type="button" onClick={()=>{
      if (window.confirm('빠진 운동을 추가하고 회차에서 삭제된 운동의 배정만 지울까요?'))
        edit(c=>c.teams=c.teams.map(t=>teamFor(session,t)));
    }}>현재 회차와 맞추기</button>}
    {table.teams.map((team,i)=><fieldset key={i}>
      <legend>{i+1}조</legend>
      <div className="circuit-zone">
        <NumberField label="조 인원 (명)" value={team.people} set={n=>edit(c=>c.teams[i].people=n)}/>
        {table.teams.length>1 && <button type="button" onClick={()=>{
          if (window.confirm((i+1)+'조와 해당 조의 배정을 지울까요?')) edit(c=>c.teams.splice(i,1));
        }}>{i+1}조 제거</button>}
      </div>
      {team.bookings.map((b,j)=>{
        const e=exerciseMap.get(b.exerciseId);
        if (!e) return <p key={j}>회차에서 빠진 운동 · 현재 회차와 맞추기를 눌러 주세요.</p>;
        const seconds=minimumSeconds(session,e);
        const a=e.allocation;
        const supplies=[a?.primary,a?.support,a?.other].map(r=>r && r.equipment+' '+(r.quantity??'?')+'개').filter(Boolean);
        return <div className="circuit-assignment" key={j}>
          <strong>{e.name || '운동 이름 확인'}</strong>
          <small>{seconds==null?'개인 운동 시간 확인 필요':'개인 분량 '+seconds+'초'}
            {soloZone(e) && ' · 한 명씩 배정'}{supplies.length>0 && ' · 1인당 '+supplies.join(', ')}</small>
          <div className="circuit-fields">
            <label className="studio-field"><span>사용 구역</span>
              <select aria-label="사용 구역" value={b.zone??''} onChange={event=>edit(c=>{
                c.teams[i].bookings[j].zone=event.target.value===''?null:Number(event.target.value);
              })}>
                <option value="">선택…</option>
                {table.zones.map((z,k)=><option key={k} value={k}>{z.name.trim() || k+1+'번 구역'}</option>)}
              </select>
            </label>
            <NumberField label="시작 (초)" min={0} value={b.start} set={n=>edit(c=>c.teams[i].bookings[j].start=n)}/>
            <NumberField label="구역 사용 (초)" value={b.duration} set={n=>edit(c=>c.teams[i].bookings[j].duration=n)}/>
          </div>
        </div>;
      })}
    </fieldset>)}
    <button type="button" disabled={table.teams.length>=circuitLimit} onClick={()=>edit(c=>c.teams.push(teamFor(session)))}>참여 조 추가</button>
    <div className="circuit-summary"><h4>시간 순서로 확인</h4>
    <strong>{summary}</strong>
    {lines.length>0 && <ul>{lines.map((line,i)=><li key={i}>{line}</li>)}</ul>}
    <label className="studio-field">
      <span>현장 관찰</span>
      <select aria-label="현장 관찰" value={observation} onChange={e=>onChange({...table,
        observation:e.target.value as Circuit['observation'],checkedFor:observationKey(member,session,table)})}>
        <option value="unknown">미확인</option><option value="yes">직접 관찰·즉시 지원 가능</option><option value="no">불가</option>
      </select>
    </label>
    </div><p>모든 구역과 이동 경로에서 지도자가 참여자를 직접 보고 바로 도울 수 있는지 확인하세요. 배치가 바뀌면 다시 확인합니다.</p>
    {issues.length>0 && <div className="circuit-errors"><strong>조정할 내용 {issues.length}건</strong>
      <ul>{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul>
    </div>}
  </section>;
}
