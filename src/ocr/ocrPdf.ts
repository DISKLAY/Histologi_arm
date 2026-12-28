import dejavuUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url';
import { buildSearchablePdf, type OcrPage } from './searchablePdf';
import { canvasToJpeg, openPdf, renderPage } from './render';
import { createOcrEngine } from './engine';

export interface OcrProgress {
  page: number;
  total: number;
}

/** Полный конвейер: рендер страниц → Tesseract (rus+eng) → searchable PDF. */
export async function ocrPdf(input: Uint8Array, onProgress: (p: OcrProgress) => void): Promise<Uint8Array> {
  const opened = await openPdf(input);
  const { doc: pdf } = opened;
  const total = pdf.numPages;
  if (total < 1) {
    await opened.close();
    throw new Error('В файле нет страниц');
  }
  const engine = await createOcrEngine();
  try {
    const pages: OcrPage[] = [];
    for (let number = 1; number <= total; number += 1) {
      onProgress({ page: number, total });
      const rendered = await renderPage(pdf, number);
      const words = await engine.recognize(rendered.canvas);
      const image = await canvasToJpeg(rendered.canvas);
      pages.push({
        widthPt: rendered.widthPt,
        heightPt: rendered.heightPt,
        pxPerPt: rendered.pxPerPt,
        image,
        imageType: 'jpg',
        words,
      });
      // Освобождаем память страницы до следующей.
      rendered.canvas.width = 0;
      rendered.canvas.height = 0;
    }
    const font = new Uint8Array(await (await fetch(dejavuUrl)).arrayBuffer());
    return await buildSearchablePdf(pages, font);
  } finally {
    await engine.terminate();
    await opened.close();
  }
}
