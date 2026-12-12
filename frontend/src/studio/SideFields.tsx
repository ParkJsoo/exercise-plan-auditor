import { Field } from './EquipmentFields';
import { loopPositions, sideMovement } from './sideMovement';
import { secondsLabel, sideFields, sides, timeLabels, unit, rowLabel, type Mode, type SideDose, type SideType } from './sideDose';

const number = (text:string) => text==='' ? null : Number(text);
export function SideFields({type,dose={},inputId,onChange,setup}:{
  setup?:string; type:SideType; dose?:SideDose; inputId?:(k:keyof typeof sideFields)=>string; onChange:(next:SideDose)=>void;
}) {
  const info=sideMovement(type,dose);
  const changeMode=(mode:Mode|undefined)=>{
    const next:SideDose={mode,position:type==='directed'?undefined:dose.position};
    const active=sides(next);
    const removed=sides(dose).some(k=>dose[k] && !active.includes(k));
    if (dose.mode && (removed || type==='row' || dose.motion!=null || dose.rest!=null || dose.transition!=null || dose.assistance!=null) &&
      !window.confirm('수행 방식을 바꾸면 제외한 쪽의 실행량과 공통 시간, 수행 조건을 다시 입력해야 합니다. 한 팔 로우는 덤벨도 다시 선택합니다. 변경할까요?')) return;
    for(const key of active) if(dose[key]) next[key]=dose[key];
    onChange(next);
  };
  return <div className="side-dose">
    <label className="studio-field"><span>{type==='steps'?'이동 방향과 순서':'수행 방식'}</span>
      <select id={inputId?.('mode')} aria-label={type==='steps'?'이동 방향과 순서':'수행 방식'}
        value={dose.mode??''} onChange={e=>changeMode(e.target.value as Mode || undefined)}>
        <option value="">선택하세요</option>
        <option value="left">왼쪽만</option><option value="right">오른쪽만</option>
        {type!=='directed' && <><option value="leftFirst">왼쪽 완료 후 오른쪽</option><option value="rightFirst">오른쪽 완료 후 왼쪽</option></>}
        {type==='wall' && <option value="together">양팔 동시</option>}
      </select>
    </label>
    {type==='directed' && <Field label={setup || '자세·지지·보조 조건'} value={dose.position??''} inputId={inputId?.('position')}
      onChange={position=>onChange({...dose,position})}/>}
    {type==='wall' && <Field label="확인한 도달 범위" value={dose.position??''} inputId={inputId?.('position')}
      onChange={position=>onChange({...dose,position})}/>}
    {type==='steps' && <>
      <label className="studio-field"><span>루프 착용 위치</span>
        <select id={inputId?.('position')} aria-label="루프 착용 위치" value={dose.position??''}
          onChange={e=>onChange({...dose,position:e.target.value})}>
          <option value="">선택하세요</option>{loopPositions.map(p=><option key={p}>{p}</option>)}
        </select>
      </label>
      <p>옆으로 내딛고 반대 발을 따라 옮기면 한 걸음입니다.</p>
    </>}
    {type==='row' && <p>덤벨을 든 팔을 기준으로 입력하세요. 한 개를 번갈아 써도 양쪽 규격을 각각 선택합니다.</p>}
    {type==='knee' && <p>추가 중량 없이 한쪽씩 수행하는 동작입니다.</p>}
    {sides(dose).map(side=>{
      const data=dose[side]??{sets:null,reps:null,hold:null};
      const label=rowLabel(type,side);
      const keys=['sets','reps','hold'] as const;
      const target=keys.find(key=>data[key]==null || !Number.isSafeInteger(data[key]) || data[key]!<(key==='hold'?0:1));
      return <div className="side-row" key={side}><strong>{label}</strong>
        <div>{keys.map((key,i)=><label key={key} className="studio-field">
          <span>{['세트',type==='steps'?'걸음/세트':'반복/세트','유지(초)'][i]}</span>
          <input id={target===key ? inputId?.(side):undefined}
            aria-label={label+' '+['세트',type==='steps'?'세트당 걸음':'세트당 반복','매번 유지 (초)'][i]}
            value={data[key]??''} type="number" inputMode="numeric" min={key==='hold'?0:1}
            onChange={e=>onChange({...dose,[side]:{...data,[key]:number(e.target.value)}})}/>
        </label>)}</div>
      </div>;
    })}
    <p>유지는 매번 멈추는 시간입니다. 해당 시간이 없으면 0을 적으세요. {type==='directed'?'이 지시의 준비·이동 시간과 추가 보조 시간만 합산합니다.':'반대쪽으로 바꿀 때 쉬는 시간은 전환에 한 번만 더하세요.'}</p>
    <div className="side-times">{(Object.keys(timeLabels) as (keyof typeof timeLabels)[]).map(key=>
      <Field key={key} label={key==='motion' && type==='steps'?'1걸음 시간 (유지 제외, 초)':key==='rest' && dose.mode==='together'?'세트 사이 휴식 (초)':timeLabels[key]}
        type="number" inputId={inputId?.(key)} value={dose[key]??null} min={key==='motion'?1:0}
        onChange={v=>onChange({...dose,[key]:number(v)})}/>)}</div>
    <div className="side-result" aria-live="polite">{info.seconds==null?(info.issues.find(i=>i.status==='conflict')?.message ?? '측별 실행량과 시간을 입력하면 합계가 표시됩니다.'):<>
      <strong>총 {secondsLabel(info.seconds)} · {info.count}{unit(type)}</strong>
      <p>동작 {info.breakdown!.active}초 · 유지 {info.breakdown!.hold}초 · 휴식 {info.breakdown!.rest}초 · 전환 {dose.transition}초 · 보조 {dose.assistance}초</p>
    </>}</div>
  </div>;
}
