import { facilityChoices } from './facility';
import { mounts } from './suspension';
import { TOOL_LABELS, toolKeys, gripRange, isNumericToolKey, type ToolKey, type ToolSettings } from './tools';
export function Field({ label, value, onChange, type = 'text', min, max, step, inputId }: {
  label: string; value: string | number | null; onChange: (v: string) => void; type?: string; min?: number; max?: number; step?: number | 'any'; inputId?: string;
}) {
  return <label className="studio-field"><span>{label}</span><input id={inputId} type={type} inputMode={type === 'number' ? 'decimal' : undefined} value={value ?? ''} min={min} max={max} step={step} onChange={e => onChange(e.target.value)} /></label>;
}
export function ToolFields({ equipment, tools, onChange, prefix = '', idFor }: {
  equipment: string; tools?: ToolSettings; onChange: (value: ToolSettings) => void;
  prefix?: string; idFor?: (key: ToolKey) => string;
}) {
  const keys = toolKeys(equipment);
  if (!keys.length) return null;
  return <div className="tool-fields">{keys.map(key => {
    const choices=key==='anchorMount'?mounts:facilityChoices[key as keyof typeof facilityChoices];
    if (choices) return <label key={key} className="studio-field">
      <span>{prefix+TOOL_LABELS[key]}</span>
      <select aria-label={prefix+TOOL_LABELS[key]} id={idFor?.(key)} value={tools?.[key]??''} onChange={e=>onChange({...tools,[key]:e.target.value})}>
        <option value="">선택하세요…</option>
        {choices.map(name=><option key={name}>{name}</option>)}
      </select>
    </label>;
    const numeric = isNumericToolKey(key);
    return <Field key={key} label={prefix + TOOL_LABELS[key]} inputId={idFor?.(key)}
      value={tools?.[key] ?? null} type={numeric ? 'number' : 'text'} step={numeric ? 'any' : undefined}
      onChange={v => onChange({ ...tools, [key]: numeric ? (v === '' ? null : Number(v)) : v })} />;
  })}
    {equipment==='악력기' && (gripRange(tools?.gripSpan) || gripRange(tools?.gripGrade)) &&
      <p role="alert">악력기의 전체 조절 범위 대신 사용할 간격과 저항을 각각 한 값으로 적으세요.</p>}
  </div>;
}
