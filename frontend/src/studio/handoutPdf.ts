/// <reference types="vite/client" />
import fontDataUrl from './fonts/D2Coding.ttf?inline';
import { renderHandout } from './handoutRender';
import { projectPlan, projectVisit, type Handout } from './handoutDocument';
import type { VisitFinal } from './visitModel';
import type { FinalizedPlan } from './model';
import type { BodyMeasurement } from './BodyInput';

let fontBytes: Uint8Array | undefined;
function bundledFont(): Uint8Array {
  if (!fontBytes) {
    const encoded = fontDataUrl.slice(fontDataUrl.indexOf(',') + 1);
    fontBytes = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
  }
  return fontBytes;
}
async function download(handout: Handout, filename: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const data = await renderHandout(handout, bundledFont(), signal);
  signal?.throwIfAborted();
  const url = URL.createObjectURL(new Blob([new Uint8Array(data).buffer], {type:'application/pdf'}));
  const anchor = document.createElement('a');
  try {
    anchor.href = url; anchor.download = filename; document.body.append(anchor); anchor.click();
  } finally {
    anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
export function downloadVisitPdf(final: VisitFinal, version: number, signal?: AbortSignal): Promise<void> {
  return download(projectVisit(final, version), `상담안내문_${final.draft.date}_${version}판.pdf`, signal);
}
export function downloadPlanPdf(snapshot: FinalizedPlan, body: BodyMeasurement | null, version: number, signal?: AbortSignal): Promise<void> {
  return download(projectPlan(snapshot, body, version), `기간운동계획서_${snapshot.plan.startDate}_${version}판.pdf`, signal);
}
