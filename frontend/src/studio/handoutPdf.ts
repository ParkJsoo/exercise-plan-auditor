/// <reference types="vite/client" />
import fontDataUrl from './fonts/Pretendard-Regular.ttf?inline';
import boldUrl from './fonts/Pretendard-Bold.ttf?inline';
import { renderHandout } from './handoutRender';
import { projectPlan, projectVisit, type Handout } from './handoutDocument';
import type { VisitFinal } from './visitModel';
import type { FinalizedPlan } from './model';
import type { BodyMeasurement } from './BodyInput';

function decode(url: string) {
  return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), ch => ch.charCodeAt(0));
}
let fonts: { regular: Uint8Array; bold: Uint8Array } | undefined;
async function prepare(handout: Handout, filename: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  fonts ??= { regular: decode(fontDataUrl), bold: decode(boldUrl) };
  const data = await renderHandout(handout, fonts.regular, signal, fonts.bold);
  signal?.throwIfAborted();
  return {blob:new Blob([new Uint8Array(data).buffer], {type:'application/pdf'}), filename};
}
export function prepareVisitPdf(final: VisitFinal, version: number, signal?: AbortSignal) {
  return prepare(projectVisit(final, version), `상담안내문_${final.draft.date}_${version}판.pdf`, signal);
}
export function preparePlanPdf(snapshot: FinalizedPlan, body: BodyMeasurement | null, version: number, signal?: AbortSignal) {
  return prepare(projectPlan(snapshot, body, version), `기간운동계획서_${snapshot.plan.startDate}_${version}판.pdf`, signal);
}
