import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { mergePdfs, splitPdf } from './pdf';

async function makePdf(pageCount: number): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pageCount; index += 1) {
    const page = document.addPage([300, 400]);
    page.drawText(`Page ${index + 1}`, { x: 30, y: 300, size: 18, font });
  }
  return document.save();
}

describe('PDF-операции', () => {
  it('объединяет страницы нескольких документов', async () => {
    const first = await makePdf(2);
    const second = await makePdf(1);
    const merged = await PDFDocument.load(await mergePdfs([
      { name: 'first.pdf', bytes: first },
      { name: 'second.pdf', bytes: second },
    ]));
    expect(merged.getPageCount()).toBe(3);
  });

  it('извлекает независимые группы страниц', async () => {
    const source = await makePdf(4);
    const parts = await splitPdf(source, 'report.pdf', [[1, 3], [2, 4]]);
    expect(parts.map((part) => part.name)).toEqual(['report-pages-1-3.pdf', 'report-pages-2-4.pdf']);
    const first = await PDFDocument.load(parts[0].bytes);
    const second = await PDFDocument.load(parts[1].bytes);
    expect(first.getPageCount()).toBe(2);
    expect(second.getPageCount()).toBe(2);
  });

  it('не принимает пустую группу страниц', async () => {
    const source = await makePdf(1);
    await expect(splitPdf(source, 'report.pdf', [[]])).rejects.toThrow();
  });
});
