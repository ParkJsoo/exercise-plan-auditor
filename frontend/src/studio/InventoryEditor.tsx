import { communityTool, communityTools, matchesTool } from './communityTools';
import { checkExecution, siteRule, sides, type SideDose } from './sideDose';
import { directed } from './rehabOrders';
import { facilityCards, suspensionCards, impactCards, communityCards, everyday, supportFor } from './everyday';
import { useState } from 'react';
import { createEntryId } from './entryId';
import { Field, ToolFields } from './EquipmentFields';
import { anchor, trainer } from './suspension';
import { differentSettings } from './tools';
import { siteEquipmentReady, currentChecks, resetStrapChecks, availability, loan, perUnit, placeAt, placeIssue, requirement, spec, stock, type Allocation, type Inventory, type Place, type Stock } from './inventory';
import './inventory.css';

const accessLabels: Record<Stock['access'], string> = {
  available:'직접 사용 가능', unknown:'사용 여부 미확인', pending:'대여 · 수령 미확인', received:'대여 · 수령 완료', absent:'대여 · 미수령',
};
const amount = (s: string) => s === '' ? null : Number(s);
const extras = ['케틀벨','물병','평밴드','벤치','의자 등받이','난간','벽','미니 루프','튜빙 밴드','짐볼','수건','탁자','운동봉','치료용 퍼티','그립 보조장갑',...Object.keys(communityTools)];
function ToolNote({name}:{name:string}) {
  const tool=communityTool(name);
  if (!tool) return null;
  const card=[...facilityCards,...impactCards,...communityCards].find(c=>c.equipment===name);
  return <div className="tool-note">
    <strong>{name} · {tool.english}</strong>
    <p>{tool.note}</p>
    <small>{name===trainer || name===anchor ? '직접 선택 · '+suspensionCards.map(c=>c.name).join(' / ') : card ? <>직접 선택 · {card.name}{card.support && ' + '+card.support}<br/>{card.english}</> : '장비 등록 전용'} · 자동 초안 제외</small>
  </div>;
}
const describe = (i: Stock) => [i.equipment, spec(i), i.count != null && i.count + '개', loan(i) && ((i.start || '시작일 미확인')+' ~ '+(i.end || '기한 미확인'))].filter(Boolean).join(' · ');

export function PlaceSelect({ book, value, label, onChange }: {
  book: Inventory; value?: string; label: string; onChange: (id: string) => void;
}) {
  const place = placeAt(book,value);
  return <label className="studio-field"><span>{label}</span>
    <select aria-label={label} value={place?.id ?? ''} onChange={e => onChange(e.target.value)}>
      {!place && <option value="" disabled>장소 다시 선택</option>}
      {book.places.map((p,i) => <option key={p.id} value={p.id}>{p.name || '장소 ' + (i+1)}</option>)}
    </select></label>;
}

export function InventoryEditor({book, names, frequency, onChange}:{
  book: Inventory; names: string[]; frequency: number | null; onChange:(book: Inventory)=>void;
}) {
  const [editing,setEditing] = useState('');
  const [kind,setKind] = useState('');
  const [custom,setCustom] = useState('');
  const [expanded,setExpanded] = useState('');
  const [query,setQuery] = useState('');
  const matches=(name:string)=> !query.trim() || matchesTool(name,query);
  const basic=names.filter(matches), extra=extras.filter(matches);
  const clearPicker=()=>{setKind(''); setCustom(''); setQuery('');};
  const switchPlace=(id:string)=>{setEditing(id); clearPicker(); setExpanded('');};
  const place = placeAt(book, editing) ?? book.places[0];
  const problem = placeIssue(book,place);
  const change = (patch:Partial<Place>) => onChange({...book,places:book.places.map(p => p.id === place.id ? {...p,...patch} : p)});
  const patchItem = (row:Stock, patch:Partial<Stock>) => change({items:place.items.map(i => i.id === row.id ? {...i,...patch} :
    patch.preferred && row.equipment === i.equipment ? {...i,preferred:false} : i)});
  const add = (name: string) => {
    if (!name || name === '맨몸') return;
    const row = stock(name);
    if (communityTool(name)) row.access='unknown';
    change({items:[...place.items,row]});
    setExpanded(row.id); clearPicker();
  };
  return <div className="equipment-editor inventory">
    <h4>장소별 장비</h4>
    <p>운동할 장소마다 실제 쓸 수 있는 규격을 등록하세요. 장소명과 규격은 회원에게 보입니다.</p>
    <div className="inventory-tabs">{book.places.map((p,i) =>
      <button key={p.id} type="button" aria-pressed={place.id === p.id} onClick={() => {if (place.id!==p.id) switchPlace(p.id);}}>
        {p.name || '장소 ' + (i+1)} · {p.items.length}
      </button>)}
      <button type="button" disabled={book.places.length>=30} onClick={() => {
        const entry = {id:createEntryId(), name:'장소 ' + (book.places.length+1), items:[], complete:false};
        onChange({...book,places:[...book.places,entry]}); switchPlace(entry.id);
      }}>+ 장소 추가</button>
    </div>
    <Field label="운동 장소 이름" value={place.name} onChange={name=>change({name})} />
    {problem && <p role="alert">{problem.message}</p>}
    {place !== book.places[0] && <button type="button" className="danger-quiet" onClick={()=>{
      if (!window.confirm('이 장소와 등록 장비를 목록에서 지울까요? 새 계획의 주간 장소는 기본 장소로 돌아갑니다. 기존 회차와 행동은 다시 확인해야 합니다.')) return;
      onChange({...book,weekly:book.weekly.map(id=>id===place.id ? book.places[0].id : id),places:book.places.filter(p=>p.id!==place.id)}); switchPlace('');
    }}>이 장소 삭제</button>}
    <p>맨몸 운동은 별도 등록할 필요가 없습니다. 여러 규격 중 자동 초안에 쓰려면 하나를 지정하세요.</p>
    {place.items.map((item,index) => {
      const changeItem = (patch:Partial<Stock>) => patchItem(item,patch);
      return <div className="inventory-row" key={item.id}>
        <button type="button" aria-expanded={expanded===item.id} onClick={()=>setExpanded(expanded===item.id ? '' : item.id)}>
          <span>{index+1}. {describe(item)}<small>{accessLabels[item.access]}{item.preferred && !communityTool(item.equipment) && ' · 초안 지정'}</small></span>
          <span>{expanded===item.id ? '접기':'편집'}</span>
        </button>
        {expanded===item.id && <div className="inventory-body">
          <ToolNote name={item.equipment}/>
          <ToolFields equipment={item.equipment} tools={item.tools} onChange={tools=>changeItem({tools})} />
          {item.equipment==='물병' && <p>내용물을 포함한 한 병의 실제 무게를 입력하세요. 같은 무게끼리 등록하며 용량(mL)은 환산하지 않습니다.</p>}
          {perUnit(item.equipment) && <Field label="개당 무게 (kg)" type="number" step="any" value={item.kg ?? null} onChange={v=>changeItem({kg:amount(v)})} />}
          <Field label="보유 수량 (개)" type="number" min={1} value={item.count} onChange={v=>changeItem({count:amount(v)})} />
          <Field label="규격 구분 (선택)" value={item.detail ?? ''} onChange={detail=>changeItem({detail})} />
          <label className="studio-field"><span>이용 상태</span><select aria-label="이용 상태" value={item.access} onChange={e=>changeItem({access:e.target.value as Stock['access']})}>
            {Object.entries(accessLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select></label>
          {loan(item) && <div className="tool-fields">
            <Field label="사용 시작일" type="date" value={item.start ?? ''} onChange={start=>changeItem({start})} />
            <Field label="마지막 사용 가능일" type="date" value={item.end ?? ''} onChange={end=>changeItem({end})} />
          </div>}
          {!communityTool(item.equipment) && <label className="check-line"><input type="checkbox" checked={!!item.preferred} onChange={e=>changeItem({preferred:e.target.checked})}/>일반 초안에서 이 규격 사용</label>}
          <div className="button-row">
            <button type="button" onClick={()=>setExpanded('')}>입력 마침</button>
            <button type="button" disabled={place.items.length>=200} onClick={()=>add(item.equipment)}>다른 규격 추가</button>
            <button type="button" className="danger-quiet" onClick={()=>{
              if (window.confirm('보유 목록에서 이 규격을 지울까요? 사용 중인 운동은 다시 확인해야 합니다.'))
                change({items:place.items.filter(i=>i.id!==item.id)});
            }}>규격 삭제</button>
          </div>
        </div>}
      </div>;
    })}
    <div className="tool-picker">
      <label className="studio-field"><span>장비 검색 · 한글 또는 영어</span>
        <input type="search" placeholder="예) 폼롤러, yoga ring" value={query}
          onChange={e=>{setQuery(e.target.value);setKind('');setCustom('');}}/>
      </label>
      {query.trim() && <div className="tool-results">
        <span role="status">{basic.length+extra.length ? '검색 결과 '+(basic.length+extra.length)+'개' : '일치하는 장비가 없습니다. 직접 입력할 수 있습니다.'}</span>
        {[...basic,...extra].map(name=><button type="button" key={name} aria-pressed={kind===name} onClick={()=>setKind(name)}>{name}</button>)}
      </div>}
      <ToolNote name={kind==='_'?custom.trim():kind}/>
      <div className="inventory-add">
      <label className="studio-field"><span>등록할 장비</span><select aria-label="등록할 장비" value={kind} onChange={e=>setKind(e.target.value)}>
        <option value="">장비 선택…</option>
        <optgroup label="기본 장비">{basic.map(n=><option key={n}>{n}</option>)}</optgroup>
        <optgroup label="추가 장비 · 직접 구성">{extra.map(n=><option key={n}>{n}</option>)}</optgroup>
        <option value="_">직접 입력</option>
      </select></label>
      {kind==='_' && <Field label="장비 이름" value={custom} onChange={setCustom} />}
      <button type="button" disabled={place.items.length>=200 || !kind || (kind==='_' && (!custom.trim() || custom.trim()==='맨몸'))} onClick={()=>add(kind==='_' ? custom.trim() : kind)}>+ 장비 등록</button>
      </div>
    </div>
    <label className="check-line"><input type="checkbox" checked={place.complete} onChange={e=>change({complete:e.target.checked})} />이 장소의 장비 목록 확인 완료</label>
    <p>확인 전에는 빠진 장비를 미확인으로, 확인 후에는 사용 불가로 봅니다.</p>
    {book.places.length>1 && frequency && Number.isInteger(frequency) && frequency>0 && frequency<=7 ?
      <fieldset><legend>새 계획의 주간 장소</legend><p>매주 같은 순서로 생성합니다. 기존 회차는 계획 작업실에서 변경하세요.</p>
        <div className="tool-fields">{Array.from({length:frequency},(_,i)=>
          <PlaceSelect key={i} book={book} label={'매주 '+(i+1)+'회차 장소'} value={book.weekly[i]} onChange={id=>{
            const weekly=Array.from({length:Math.max(book.weekly.length,frequency)},(_,j)=>j===i?id:book.weekly[j]??book.places[0].id);
            onChange({...book,weekly});
          }}/>)}</div>
      </fieldset>:null}
  </div>;
}

export function AllocationFields({place,equipment,value,date,until,cardId,sideDose,inputId,onChange}:{
  place: Place; equipment: string; value?: Allocation; date: string; until?: string; cardId: string; sideDose?:SideDose; inputId?: (key:'other'|'conditions'|'strapGrip'|'grip'|'allocation'|'support'|'quantity'|'supportQuantity')=>string;
  onChange: (value:Allocation, primaryChanged:boolean)=>void;
}) {
  const card = everyday(cardId);
  const conditions = currentChecks(value,cardId,place,date);
  const site = siteRule(card?.sideType) ? {id:place.id,name:place.name,date} : undefined;
  const checks = card?.checks.map((_,i)=>conditions?.checks[i] ?? 'unknown') ?? [];
  const firstIssue = checks.findIndex(answer=>answer!=='yes');
  const primary = equipment && equipment !== '맨몸';
  const task=directed(cardId);
  const support=task?.support ?? supportFor(cardId);
  const bothArms=cardId==='bench-row' && sides(sideDose).length===2;
  const field = (key:'primary'|'support'|'other') => {
    const main = key==='primary', r=value?.[key];
    const options=place.items.filter(i=> key==='other' ? i.equipment==='덤벨' : main ? i.equipment===equipment : i.id!==value?.primary?.itemId && (!support || i.equipment===support));
    const attached=options.find(i=>i.id===r?.itemId);
    const optionText = (item: Stock) => {
      if (!card) return describe(item);
      return [item.equipment, spec(item), loan(item) && (item.end || '기한 미확인')].filter(Boolean).join(' · ');
    };
    const label = key==='other' ? '오른팔 덤벨' : main ? (bothArms ? '왼팔 덤벨' : '장소별 장비 선택') : support ? '함께 필요한 지지물 · '+support : cardId==='wall-push' ? '함께 필요한 지지물 · 벽' : '함께 필요한 장비·지지물 (선택)';
    const select = (row?:Stock) => onChange({...value,conditions:main && r ? undefined : resetStrapChecks(value),[key]:row ? requirement(row,card ? (main ? card.units : 1) : task ? 1 : null) : undefined},main);
    return <div>
      <label className="studio-field"><span>{label}</span>
        <select aria-label={label} id={inputId?.(main?'allocation':key)} value={attached?.id ?? ''} onChange={e=>select(options.find(i=>i.id===e.target.value))}>
          <option value="">{main ? (options.length ? '규격 선택…':'이 장소에 등록된 규격 없음'):'없음'}</option>
          {options.map(i=><option key={i.id} value={i.id}>{place.items.indexOf(i)+1}. {optionText(i)} {availability(i,{date,until},main ? cardId : '')[0]?.message}</option>)}
        </select></label>
      {r && !attached && <p role="alert">{r.equipment} 배정을 다시 확인하세요. <button type="button" onClick={()=>select()}>배정 해제</button></p>}
      {attached && r && <>
        {card && <small className="selected-stock">{[attached.count==null ? '보유 수량 미확인' : '보유 '+attached.count+'개',
          spec(attached),availability(attached,{date,until},main ? cardId : '')[0]?.message].filter(Boolean).join(' · ')}</small>}
        {(spec(r)!==spec(attached) || r.detail!==attached.detail || differentSettings(r.equipment,r.tools,attached.tools).length>0) && <button type="button" onClick={()=>select(attached)}>변경한 규격으로 다시 선택</button>}
        {key!=='other' && <Field inputId={inputId?.(main?'quantity':'supportQuantity')} label={main?'사용 수량 (개)':'함께 쓰는 수량 (개)'} type="number" min={1} value={r.quantity} onChange={v=>onChange({...value,conditions:resetStrapChecks(value),[key]:{...r,quantity:amount(v)}},false)} />}
        {perUnit(attached.equipment) && <small>개당 무게와 실제 사용하는 개수를 확인하세요.</small>}
      </>}
    </div>;
  };
  return <div className="allocation-fields">
    {card?.english && !checkExecution(card.sideType) && <p>{card.instructions}</p>}
    {card?.equipment==='맨몸' && <strong>맨몸 · 이 장소에서 착지 공간과 지도자를 확인하세요.</strong>}
    {card && card.equipment!=='맨몸' && <strong>{card.equipment} {bothArms?'한 팔당 ':''}{card.units}개{support && ' + '+support+' 1개'} · 같은 장소에서 준비</strong>}
    {primary && field('primary')}
    {bothArms && field('other')}
    {(card || task ? support || value?.support : place.items.length>0 || value?.support || cardId==='wall-push') && field('support')}
    {card && (!siteEquipmentReady(value,cardId,place)
      ? <p>이 장소에서 사용할 장비를 선택하면 점검 항목이 열립니다. 규격이 바뀌면 새 설정을 선택하세요.</p>
      : <>
      <strong>수행 조건</strong>
      {site && <p>장소·날짜·실행량{checkExecution(card.sideType) && '·강도·방법'}이 바뀌면 공간과 지도자 입회를 다시 확인하세요.</p>}
      {card.id==='strap-leg' && <Field inputId={inputId?.('strapGrip')} label="스트랩 잡는 위치" value={conditions?.grip ?? ''}
        onChange={grip=>onChange({...value,conditions:{cardId,grip,checks:checks.map(()=>'unknown')}},false)} />}
      {card.id==='flat-pull-apart' && <Field inputId={inputId?.('grip')} label="양손 간격" value={conditions?.grip ?? ''}
        onChange={grip=>onChange({...value,conditions:{cardId,grip,checks:[checks[0],'unknown']}},false)} />}
      {card.checks.map((question,index)=><label key={question} className="studio-field"><span>{question}</span>
        <select aria-label={question} id={index===firstIssue ? inputId?.('conditions') : undefined} value={checks[index]}
          onChange={e=>{
            checks[index]=e.target.value as typeof checks[number];
            onChange({...value,conditions:{...conditions,site,cardId,checks}},false);
          }}>
          <option value="unknown">미확인</option><option value="yes">가능 확인</option><option value="no">불가</option>
        </select></label>)}
    </>)}
  </div>;
}
