import {expect, type Page} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

// Capture the document passed to the viewer without opening a system dialog or printing paper.
export async function checkPrintSource(page:Page, downloadPath:string) {
  await page.evaluate(()=>{
    document.addEventListener('load',event=>{
      const frame=event.target;
      if(frame instanceof HTMLIFrameElement && frame.contentWindow && frame.title==='확정본 PDF 인쇄'){
        frame.contentWindow.print=()=>{document.documentElement.dataset.printed=frame.src;};
      }
    },true);
  });
  await page.getByRole('button',{name:'인쇄',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('data-printed',/^blob:/);
  const digest=await page.evaluate(async()=>{
    const file=await (await fetch(document.documentElement.dataset.printed!)).arrayBuffer();
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',file)));
  });
  expect(digest).toEqual([...createHash('sha256').update(await readFile(downloadPath)).digest()]);
}
