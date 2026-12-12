import { useState } from 'react';
import { allowedExercise, type AllowedExercise, type Exercise, type Rehab } from './model';
import { keyOf, orderFor, orderLabel } from './rehabOrders';
import { sideInfo } from './sideMovement';
import { setupLabel } from './tools';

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
  const differences=side && !current ? [
    stated && stated!==mode && (mode==='left'?'수행 측 오른쪽 → 왼쪽':'수행 측 왼쪽 → 오른쪽'),
    exercise.sets!=null && exercise.sets!==side.sets && '세트 '+exercise.sets+' → '+side.sets,
    exercise.reps!=null && exercise.reps!==side.reps && '반복 '+exercise.reps+' → '+side.reps,
    exercise.restSeconds!=null && exercise.restSeconds!==row?.sideDose?.rest && '휴식 '+exercise.restSeconds+'초 → '+row?.sideDose?.rest+'초',
  ].filter(Boolean) : [];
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
      {!!differences.length && <p className="order-difference"><strong>현재 입력과 지시가 다릅니다</strong><br/>{differences.join(' · ')}<br/>원문과 대조한 뒤 수정하세요.</p>}
      {measured && <><p>{measured.setup}</p><p>{measured.timing}</p></>}
      <p>{[expected.equipment,setupLabel(expected.equipment,expected.tools),expected.intensity,expected.load].filter(Boolean).join(' · ')}</p>
      <p>{expected.instructions} · {expected.adjustment}</p>
      <button type="button" disabled={rehab.status!=='confirmed'} onClick={()=>onApply(row)}>이 지시대로 운동·실행량 수정</button>
      {rehab.status!=='confirmed' && <p>회원 정보에서 허용표를 확인하세요.</p>}
    </>}
  </div>;
}
