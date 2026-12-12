import { useState } from 'react';
import { allowedExercise, type AllowedExercise, type Exercise, type Rehab } from './model';
import { keyOf, orderFor, orderLabel, sameDose } from './rehabOrders';
import { perUnit } from './inventory';
import { sideInfo } from './sideMovement';
import { differentSettings, setupLabel, TOOL_LABELS } from './tools';

export function orderName(row:AllowedExercise) {
  return orderLabel(row,allowedExercise(row).name);
}
export function OrderComparison({rehab,exercise,onApply}:{
  rehab:Rehab;exercise:Exercise;onApply:(row:AllowedExercise)=>void;
}) {
  const current=orderFor(rehab,exercise);
  const [id,setId]=useState('');
  const row=current??rehab.allowed.find(r=>keyOf(r)===id);
  const expected=row && allowedExercise(row);
  const measured=expected && sideInfo(expected);
  const mode=row?.sideDose?.mode;
  const side=mode==='left'||mode==='right'?row?.sideDose?.[mode]:undefined;
  // Compare only a literal side token adjacent to this exact movement, never infer a side from prose.
  const heading=exercise.sourceQuote.trim().split(/\s+\d|[,;|]/)[0];
  const token=expected && heading.startsWith(expected.name) ? heading.slice(expected.name.length).trim() : '';
  const stated=['왼쪽','좌측'].includes(token)?'left':['오른쪽','우측'].includes(token)?'right':undefined;
  const actual=sideInfo(exercise);
  const quantity=(label:string,value:number|null,target:number|null,min?:number|null,max?:number|null)=>{
    if (target==null || (value!=null && value>=(min??target) && value<=(max??target))) return '';
    const allowed=min!=null || max!=null ? (min??target)+'~'+(max??target) : target;
    return label+' '+(value??'미입력')+' → '+allowed;
  };
  const differences=side && !current ? [
    stated && stated!==mode && (mode==='left'?'수행 측 오른쪽 → 왼쪽':'수행 측 왼쪽 → 오른쪽'),
    exercise.sets!=null && exercise.sets!==side.sets && '세트 '+exercise.sets+' → '+side.sets,
    exercise.reps!=null && exercise.reps!==side.reps && '반복 '+exercise.reps+' → '+side.reps,
    exercise.restSeconds!=null && exercise.restSeconds!==row?.sideDose?.rest && '휴식 '+exercise.restSeconds+'초 → '+row?.sideDose?.rest+'초',
  ].filter(Boolean) : measured && expected ? [
    !sameDose(exercise.sideDose,expected.sideDose) && '수행 측·분량·자세 확인 · 현재 '+[actual?.summary,actual?.rest,actual?.timing,actual?.setup].filter(Boolean).join(' · '),
  ].filter(Boolean) : expected && row ? [
    quantity('세트',exercise.sets,expected.sets,row.minSets,row.maxSets),
    quantity('반복',exercise.reps,expected.reps,row.minReps,row.maxReps),
    quantity('시간(분)',exercise.minutes,expected.minutes,row.minMinutes,row.maxMinutes),
    quantity('휴식(초)',exercise.restSeconds,expected.restSeconds),
  ].filter(Boolean) : [];
  if (expected) {
    const kinds={resistance:'저항운동',aerobic:'유산소',mobility:'가동성·준비·정리'};
    for (const [label,from,to] of [
      ['운동명',exercise.name,expected.name],['종류',kinds[exercise.kind],kinds[expected.kind]],
      ['목적',exercise.purpose,expected.purpose],['장비',exercise.equipment,expected.equipment],
    ]) {
      if (from!==to) differences.push(label+' '+(from||'미입력')+' → '+(to||'미입력'));
    }
    for (const key of differentSettings(expected.equipment,exercise.tools,expected.tools)) {
      differences.push(TOOL_LABELS[key]+' '+(exercise.tools?.[key]??'미입력')+' → '+(expected.tools?.[key]??'미입력'));
    }
    if (row && perUnit(expected.equipment)) {
      const assigned=exercise.allocation?.primary;
      if (row.unitKg!=null && assigned?.kg!==row.unitKg)
        differences.push('개당 무게(kg) '+(assigned?.kg??'미배정')+' → '+row.unitKg);
      if (row.units!=null && assigned?.quantity!==row.units)
        differences.push('수량(개) '+(assigned?.quantity??'미배정')+' → '+row.units);
    }
    if (exercise.intensity!==expected.intensity) differences.push('강도·척도');
    if (exercise.load!==expected.load) differences.push('부하');
    if (exercise.instructions!==expected.instructions) differences.push('수행 방법');
    if (exercise.adjustment!==expected.adjustment) differences.push('조절·중단 조건');
  }
  return <div className="order-note">
    {exercise.sourceQuote && <><strong>가져온 원문</strong><blockquote>{exercise.sourceQuote}</blockquote></>}
    {current ? <strong>{orderName(current)}</strong> :
      <label className="studio-field"><span>대조할 허용 지시</span>
        <select aria-label="대조할 허용 지시" value={row?id:''} onChange={e=>setId(e.target.value)}>
          <option value="">운동과 수행할 쪽을 확인하세요</option>
          {rehab.allowed.map(r=><option key={keyOf(r)} value={keyOf(r)}>{orderName(r)}</option>)}
        </select>
      </label>}
    {expected && row && <>
      <p><b>허용량</b> {measured?.summary || (expected.kind==='resistance'?
        (expected.sets??'?')+'세트 × '+(expected.reps??'?')+'회':(expected.minutes??'?')+'분')}
        {' · 휴식 '}{measured?.rest ?? (expected.restSeconds??'?')+'초'}</p>
      {!!differences.length && <p className="order-difference"><strong>현재 입력과 지시가 다릅니다</strong><br/>{differences.join(' · ')}<br/>{exercise.sourceQuote?'원문과 지시':'지시'}를 대조한 뒤 수정하세요.</p>}
      {measured && <><p>{measured.setup}</p><p>{measured.timing}</p></>}
      <p>{[expected.equipment,setupLabel(expected.equipment,expected.tools),expected.intensity,expected.load].filter(Boolean).join(' · ')}</p>
      <p>{expected.instructions} · {expected.adjustment}</p>
      <button type="button" disabled={rehab.status!=='confirmed'} onClick={()=>onApply(row)}>이 지시대로 운동·실행량 수정</button>
      {rehab.status!=='confirmed' && <p>회원 정보에서 허용표를 확인하세요.</p>}
    </>}
  </div>;
}
