import { sides } from './sideDose';
import { everyday, inventoryHint } from './everyday';
import { loan, noAnchor, placeAt, placeIssue, stockIssues, type StockIssue } from './inventory';
import { validDate } from './dates';
import type { VisitAction, VisitDraft } from './visitModel';

export function visitPlaceId(draft: VisitDraft, action?: VisitAction) {
  if (action?.placeId !== undefined) return action.placeId;
  const places = draft.member.inventory?.places;
  if (!places) return undefined;
  const exact = draft.place.trim() ? places.find(p=>p.name.trim()===draft.place.trim()) : undefined;
  return exact?.id ?? (places.length===1 && !draft.place.trim() ? places[0].id : '');
}
function context(draft: VisitDraft, action: VisitAction) {
  const book = draft.member.inventory;
  const place = book && placeAt(book,visitPlaceId(draft,action));
  const rows = [action.allocation?.primary,action.allocation?.support,action.allocation?.other,action.backup].map(r=>place?.items.find(i=>i.id===r?.itemId));
  return {book,place,rows};
}
export function visitLoan(draft: VisitDraft, action: VisitAction) {
  return context(draft,action).rows.some(i=>i && loan(i));
}
export function visitDependencies(draft: VisitDraft, action: VisitAction) {
  const {place,rows} = context(draft,action);
  // Never compare the entire inventory. A change at an unrelated site does not undo agreement.
  return JSON.stringify([place?.id,place?.name,rows.map(row=>row && {...row,preferred:undefined}),
    action.placeId,action.allocation,action.sideDose,action.backup,action.useFrom,action.useUntil]);
}
export function visitStockIssues(draft: VisitDraft, action: VisitAction, today: string): StockIssue[] {
  const {book,place} = context(draft,action);
  const cardId = everyday(action.cardId,action.title)?.id ?? (action.title.trim()==='밴드 로우' ? 'band-row' : action.title.trim()==='벽 밀기' ? 'wall-push' : action.cardId);
  if (!book) {
    if (everyday(cardId)) return [{status:'unknown',message:inventoryHint}];
    if (action.allocation || action.placeId) return [{status:'unknown',message:'장소별 장비를 다시 확인하세요.'}];
    return cardId==='band-row' && noAnchor(draft.member.tools?.bandAnchor)
      ? [{status:'conflict',message:'밴드 로우에 필요한 고정점이 없습니다.'}] : [];
  }
  const problem = placeIssue(book,place);
  if (!place || problem) return [problem ?? {status:'unknown',message:'실천 장소를 선택하세요.'}];
  const borrowed = visitLoan(draft,action);
  const date = borrowed ? action.useFrom ?? '' : today;
  const until = borrowed && action.recurrence==='repeat' ? action.useUntil ?? '' : date;
  const issues = stockIssues(place,{date,until},action.equipment,action.allocation,cardId,sides(action.sideDose).length===2);
  if (action.where.trim() && book.places.some(other=>other.id!==place.id && other.name.trim()===action.where.trim()))
    issues.push({status:'conflict',message:'입력한 위치와 장비 장소가 다릅니다. 실천할 장소를 다시 확인하세요.'});
  if (action.backup) {
    const extra = stockIssues(place,{date,until},action.backup.equipment,{primary:action.backup});
    issues.push(...extra.map(p=>({...p,message:'여건별 대안 · '+p.message})));
  }
  if (borrowed && validDate(until) && until < today) issues.push({status:'conflict',message:'실천 기한이 지났습니다. 현재 장비와 실천 날짜를 다시 확인하세요.'});
  if (borrowed && validDate(date) && date < draft.date) issues.push({status:'conflict',message:'상담일보다 앞선 사용 시작일을 확인하세요.'});
  return issues;
}
