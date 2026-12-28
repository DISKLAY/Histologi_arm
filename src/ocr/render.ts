import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** Разрешение для OCR: 300 dpi даёт хорошее распознавание мелкого текста. */
export const OCR_DPI = 300;

export type PdfDocument = pdfjs.PDFDocumentProxy;

export interface OpenedPdf {
  doc: PdfDocument;
  /** Освобождает документ и worker pdf.js. */
  close(): Promise<void>;
}

export async function openPdf(bytes: Uint8Array): Promise<OpenedPdf> {
  const task = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const doc = await task.promise;
    return { doc, close: () => task.destroy() };
  } catch {
    await task.destroy();
    throw new Error('Не удалось открыть файл. Возможно, он повреждён или защищён паролем.');
  }
}

export interface RenderedPage {
  canvas: HTMLCanvasElement;
  widthPt: number;
  heightPt: number;
  pxPerPt: number;
}

/** Рендер страницы в canvas при OCR_DPI. Размер в пунктах — по исходной странице. */
export async function renderPage(doc: PdfDocument, pageNumber: number): Promise<RenderedPage> {
  const page = await doc.getPage(pageNumber);
  try {
    const base = page.getViewport({ scale: 1 });
    const scale = OCR_DPI / 72;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Браузер не даёт получить canvas для страницы');
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    return { canvas, widthPt: base.width, heightPt: base.height, pxPerPt: scale };
  } finally {
    page.cleanup();
  }
}

export function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.85): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Не удалось закодировать страницу в JPEG'));
          return;
        }
        blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject);
      },
      'image/jpeg',
      quality,
    );
  });
}
