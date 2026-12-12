import { Sheet } from './pdfSheet';
import { drawGuide } from './pdfGuide';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PageSizes, rgb, type PDFPage } from 'pdf-lib';
import type { Handout } from './handoutDocument';

const ink = rgb(.09, .11, .13), muted = rgb(.26, .28, .30);
const [width, height] = PageSizes.A4, margin = 43, top = height - 57, bottom = 59;
const maxWidth = width - margin * 2;

export async function renderHandout(handout: Handout, fontData: Uint8Array, signal?: AbortSignal, boldData?: Uint8Array): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const doc = await PDFDocument.create();
  doc.setTitle(handout.title); doc.setProducer('Exercise Plan Studio'); doc.setCreator('Exercise Plan Studio');
  doc.setLanguage('ko-KR'); doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontData, { subset: true });
  if (handout.guide) {
    const sheet = new Sheet(doc,font,boldData ? await doc.embedFont(boldData,{subset:true}) : font,handout.edition || '',signal);
    drawGuide(sheet,handout,handout.guide);
    sheet.finish();
    signal?.throwIfAborted();
    return doc.save();
  }
  const chars = new Set(font.getCharacterSet());
  const widths = new Map<string, number>();
  function advance(char: string, size: number) {
    if (!chars.has(char.codePointAt(0)!)) {
      throw new Error('PDF 글꼴이 지원하지 않는 문자(' + char + ')가 있습니다. 선택한 확정본은 화면의 인쇄 기능으로 전달할 수 있습니다.');
    }
    if (!widths.has(char)) widths.set(char, font.widthOfTextAtSize(char, 1));
    return widths.get(char)! * size;
  }
  // Deliberately split only at text lines: no raster cropping, ellipsis or silent omission.
  function wrap(raw: string, size: number): string[] {
    const out: string[] = [];
    for (const rawLine of raw.normalize('NFC').replaceAll('\r\n','\n').replaceAll('\r','\n').replaceAll('\t','    ').split('\n')) {
      let line = '', span = 0, lastSpace = -1;
      for (const c of rawLine) {
        const w = advance(c, size);
        if (line && span + w > maxWidth - 1) {
          if (lastSpace > line.length / 2) {
            out.push(line.slice(0, lastSpace)); line = line.slice(lastSpace + 1);
            span = Array.from(line).reduce((sum, ch) => sum + advance(ch, size), 0);
          } else { out.push(line); line = ''; span = 0; }
          lastSpace = -1;
        }
        if (c === ' ') lastSpace = line.length;
        line += c; span += w;
      }
      out.push(line);
    }
    return out;
  }
  let page: PDFPage, y = top, activeLabel = '';
  const labels: string[] = [];
  const addPage = () => { signal?.throwIfAborted(); page = doc.addPage(PageSizes.A4); labels.push(activeLabel); y = top; };
  const room = (space: number) => { if (y - space < bottom) addPage(); };
  function paragraph(raw: string, size: number, leading: number, color = ink, reserve = 0) {
    const lines = wrap(raw, size);
    for (let i = 0; i < lines.length; i++) {
      room(leading + (i === lines.length - 1 ? reserve : 0));
      if (lines[i]) page.drawText(lines[i], { x: margin, y, size, font, color });
      y -= leading;
    }
  }
  addPage();
  paragraph(handout.title, 22, 30, ink, 16); paragraph(handout.meta, 10, 15, muted);
  for (const section of handout.sections) {
    if (section.pageLabel) activeLabel = section.pageLabel;
    if (section.newPage) addPage();
    else room(46);
    y -= 8;
    paragraph(section.title, section.role === 'exercise' ? 13 : 15, 20, ink, section.lines.length ? 16 : 0);
    for (const line of section.lines) { paragraph(line, 11, 16); y -= 2; }
  }
  const pages = doc.getPages();
  for (const [index, p] of pages.entries()) {
    p.drawLine({start:{x:margin,y:41},end:{x:width-margin,y:41},thickness:.5,color:muted});
    const footer = [handout.edition || 'Exercise Plan Studio', labels[index]].filter(Boolean).join(' · ');
    p.drawText(footer, { x: margin, y: 25, size: 9, font, color: muted });
    const number = `${index + 1} / ${pages.length}`;
    p.drawText(number, { x: width-margin-font.widthOfTextAtSize(number,9), y: 25, size: 9, font, color: muted });
  }
  signal?.throwIfAborted();
  const bytes = await doc.save();
  signal?.throwIfAborted();
  return bytes;
}
