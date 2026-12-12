import { HandoutContent } from './Handout';
import { projectVisit } from './handoutDocument';
import type { VisitDraft } from './visitModel';

/** Visitor-facing projection: internal notes, unselected candidates and unselected measurements stay private. */
type Contents = Parameters<typeof projectVisit>[0];
export function previewGuide(draft:VisitDraft):Contents {
  const selected=draft.actions.filter(a=>a.status==='selected');
  return {draft,kind:selected.length?'practice':'explanation',selected,held:draft.actions.filter(a=>a.status==='held'),
    body:draft.body && draft.selectedMetrics.length ? {...draft.body,values:draft.body.values.filter(v=>draft.selectedMetrics.includes(v.metric))}:null};
}
export function VisitGuide({ final, version, preview=false }: { final: Contents; version: number; preview?:boolean }) {
  return <article className="visit-guide" aria-label={preview?'방문자용 안내문 미리보기':'방문자용 확정 안내문'}><HandoutContent document={projectVisit(final,version)} caption={preview?'안내문 미리보기 · 미확정 초안':'오늘의 상담 안내문'}/></article>;
}
