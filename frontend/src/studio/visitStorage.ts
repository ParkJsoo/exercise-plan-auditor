import { MAX_WORKSPACE_BYTES, storageSchema as s } from './storage';
import type { VisitDraft, VisitFinal } from './visitModel';

export type Receipt = { method: 'paper' | 'pdf' | 'screen'; by: string; at: string };
export type VisitEntry = { final: VisitFinal; receipt: Receipt | null };
export type VisitRecord = { version: 1; draft: VisitDraft; entries: VisitEntry[]; handoffAt: string | null };
const prefix = 'exercise-plan-studio.visit.v1.';
const invalid = () => new Error('상담 저장 자료의 형식 또는 방문자·확정본 연결이 맞지 않습니다. 현재 화면은 유지합니다.');
const uuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const iso = (date: string) => Number.isFinite(Date.parse(date)) && new Date(date).toISOString() === date;
const action = s.object({ sideDose:s.sideDose, placeId:s.optional(s.short), allocation:s.allocation, backup:s.optional(s.nullable(s.requirement)), useFrom:s.optional(s.short), useUntil:s.optional(s.short), id:s.short, kind:s.enumeration('exercise','check'), checkType:s.optional(s.enumeration('question','measurement','environment')), status:s.enumeration('selected','held','declined','candidate'), recurrence:s.enumeration('once','repeat'),
  purpose:s.text,title:s.text,rationale:s.text,when:s.text,where:s.text,method:s.text,amount:s.text,intensity:s.text,rest:s.text,alternative:s.text,adjustment:s.text,fieldCheck:s.text,holdReason:s.text,equipment:s.short,minutes:s.nullable(s.number),cardId:s.short });
const draft = s.object({ id:s.short,revision:s.counter,date:s.short,reason:s.text,question:s.text,summary:s.text,nextCheck:s.text,publicFacts:s.optional(s.text),teachBack:s.text,professional:s.short,organization:s.short,
  member:s.member,body:s.nullable(s.body),bodyRevision:s.counter,selectedMetrics:s.array(s.short,5),place:s.text,preference:s.text,actions:s.array(action,100),handoff:s.object({active:s.boolean,procedure:s.text,record:s.text}) });
const finding = s.object({ status:s.enumeration('unknown','conflict','unsupported','held','clear'), blocking:s.boolean,title:s.text,detail:s.text,actionId:s.optional(s.short) });
const final = s.object({ id:s.short,visitId:s.short,revision:s.counter,kind:s.enumeration('practice','explanation'),confirmedAt:s.short,policyVersion:s.short,draft,review:s.object({key:s.string(MAX_WORKSPACE_BYTES),policyVersion:s.short,reviewedAt:s.short,findings:s.array(finding,1000)}),selected:s.array(action,100),held:s.array(action,100),body:s.nullable(s.body) });
const record = s.object({ version:s.enumeration(1),draft,entries:s.array(s.object({final,receipt:s.nullable(s.object({method:s.enumeration('paper','pdf','screen'),by:s.short,at:s.short}))}),30),handoffAt:s.nullable(s.short) });
export const canonicalVisit = (value: unknown): string => JSON.stringify(value, (_k,v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a],[b]) => a.localeCompare(b))) : v);
const equal = (a: unknown,b: unknown) => canonicalVisit(a) === canonicalVisit(b);
function decode(input: unknown, id: string): VisitRecord {
  const value = record(input, {bytes:MAX_WORKSPACE_BYTES}) as VisitRecord;
  if (!uuid(id) || id !== value.draft.id) throw invalid();
  s.confirmedMeasurement(value.draft.body);
  if (value.handoffAt !== null && (!iso(value.handoffAt) || !value.draft.handoff.active || !value.draft.handoff.procedure.trim() || !value.draft.handoff.record.trim())) throw invalid();
  const seen = new Set<string>();
  for (const {final:f,receipt} of value.entries) {
    if (!uuid(f.id) || seen.has(f.id) || f.visitId !== id || f.draft.id !== id || f.revision !== f.draft.revision || !iso(f.confirmedAt) || !iso(f.review.reviewedAt) || f.policyVersion !== f.review.policyVersion || f.draft.handoff.active || f.review.findings.some(x=>x.blocking)) throw invalid();
    seen.add(f.id); s.confirmedMeasurement(f.draft.body); s.confirmedMeasurement(f.body);
    const selected = f.draft.actions.filter(a => a.status === 'selected');
    const metrics = f.draft.body?.values.filter(v => f.draft.selectedMetrics.includes(v.metric));
    if (!equal(selected,f.selected) || !equal(f.draft.actions.filter(a=>a.status==='held'),f.held) || f.kind !== (selected.length ? 'practice':'explanation') || !equal(f.body, metrics?.length ? {...f.draft.body,values:metrics} : null)) throw invalid();
    // The historical review binds the snapshot to the exact policy and source draft, irrespective of object key order.
    let key; try { key = JSON.parse(f.review.key); } catch { throw invalid(); }
    if (!equal(key,{policy:f.policyVersion,draft:f.draft}) || receipt && (!iso(receipt.at) || receipt.at < f.confirmedAt || !receipt.by.trim())) throw invalid();
    s.deepFreeze(f);
  }
  return value;
}
export function readVisit(storage: Storage, id: string): { value:VisitRecord; token:string } {
  if (!uuid(id)) throw invalid();
  const token = storage.getItem(prefix+id); if (token === null) throw new Error('이 상담 저장본을 찾지 못했습니다.');
  s.enforceSize(token); let data:unknown; try { data = JSON.parse(token); } catch { throw invalid(); }
  return {value:decode(data,id),token};
}
export function writeVisit(storage: Storage, value: VisitRecord, previous: string | null): string {
  const data = decode(value,value.draft.id); const token = JSON.stringify(data); s.enforceSize(token);
  if (storage.getItem(prefix+value.draft.id) !== previous) throw new Error('이 상담의 저장본이 다른 화면에서 변경되었습니다. 덮어쓰지 않았습니다. 현재 입력을 확인하세요.');
  try { storage.setItem(prefix+value.draft.id,token); } catch { throw new Error('상담을 저장하지 못했습니다. 브라우저의 공간·권한을 확인하세요. 현재 입력과 이전 저장본은 유지됩니다.'); }
  return token;
}
export function listVisits(storage:Storage):string[] {
  const ids:string[]=[]; for(let i=0;i<storage.length;i++){ const k=storage.key(i); if(k?.startsWith(prefix)&&uuid(k.slice(prefix.length))) ids.push(k.slice(prefix.length)); } return ids;
}
