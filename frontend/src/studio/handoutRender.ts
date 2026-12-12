import { Sheet } from './pdfSheet';
import { drawGuide } from './pdfGuide';
import fontkit from '@pdf-lib/fontkit';
import { drawPlan } from './pdfPlan';
import { PDFDocument } from 'pdf-lib';
import type { Handout } from './handoutDocument';

// Contextual variants of ~, ×, : and - lack a Unicode mapping in the PDF.
// Keep numeric ranges and dates intact when copied or read aloud.
export const handoutFontOptions = { features: { calt: false, clig: false } };

export async function renderHandout(handout: Handout, fontData: Uint8Array, signal?: AbortSignal, boldData?: Uint8Array): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const doc = await PDFDocument.create();
  doc.setTitle(handout.title); doc.setProducer('Exercise Plan Studio'); doc.setCreator('Exercise Plan Studio');
  doc.setLanguage('ko-KR'); doc.registerFontkit(fontkit);
  // Keep the original TrueType glyph mapping. Subsetting loses Korean glyphs in some PDF readers.
  const font = await doc.embedFont(fontData,handoutFontOptions);
  const sheet=new Sheet(doc,font,boldData ? await doc.embedFont(boldData,handoutFontOptions) : font,handout.edition || '',signal);
  if(handout.guide) drawGuide(sheet,handout,handout.guide);
  else if(handout.plan) drawPlan(sheet,handout,handout.plan);
  else throw new Error('안내문 또는 계획서가 필요합니다.');
  sheet.finish();
  signal?.throwIfAborted();
  const bytes=await doc.save();
  signal?.throwIfAborted();
  return bytes;
}
