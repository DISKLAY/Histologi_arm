import { PDFDocument } from 'pdf-lib';
import type { Worker } from 'tesseract.js';
import { assetUrl } from './assets';
import type { ProgressCallback } from './files';
import { fileBaseName } from './files';
import { loadPdfJsDocument, renderPageToCanvas } from './pdf';
import { overlayTextLayer } from './searchable';

export interface RecognizedCanvas {
  text: string;
  confidence: number | null;
  pdfBytes?: Uint8Array;
}

function statusLabel(status: string): string {
  if (status.includes('language')) return 'Загружаем модели rus+eng';
  if (status.includes('core') || status.includes('tesseract')) return 'Загружаем OCR-движок';
  if (status.includes('api')) return 'Настраиваем распознавание';
  if (status.includes('recognizing')) return 'Распознаём текст';
  return 'Подготавливаем OCR';
}

export async function withOcrWorker<T>(
  onProgress: ProgressCallback | undefined,
  callback: (worker: Worker) => Promise<T>,
): Promise<T> {
  const { createWorker, OEM } = await import('tesseract.js');
  const worker = await createWorker('rus+eng', OEM.LSTM_ONLY, {
    workerPath: assetUrl('tesseract/worker.min.js'),
    corePath: assetUrl('tesseract/core'),
    langPath: assetUrl('tesseract/lang'),
    workerBlobURL: false,
    cacheMethod: 'write',
    cachePath: 'polka-pdf-ocr-v1',
    gzip: true,
    logger: (message) => {
      onProgress?.({ phase: statusLabel(message.status), progress: message.progress });
    },
  });
  try {
    return await callback(worker);
  } finally {
    await worker.terminate();
  }
}

export async function recognizeCanvas(
  worker: Worker,
  canvas: HTMLCanvasElement,
  options: { dpi: number; title: string; needPdf: boolean },
): Promise<RecognizedCanvas> {
  await worker.setParameters({
    user_defined_dpi: String(Math.max(72, Math.round(options.dpi))),
    preserve_interword_spaces: '1',
  });
  const result = await worker.recognize(
    canvas,
    { pdfTitle: options.title, pdfTextOnly: true },
    {
      text: true,
      blocks: false,
      hocr: false,
      tsv: false,
      pdf: options.needPdf,
    },
  );
  return {
    text: result.data.text ?? '',
    confidence: result.data.confidence,
    pdfBytes: result.data.pdf ? Uint8Array.from(result.data.pdf) : undefined,
  };
}

export interface RecognizePdfOptions {
  dpi?: number;
  searchable?: boolean;
  onProgress?: ProgressCallback;
}

export interface RecognizePdfResult {
  bytes?: Uint8Array;
  text: string;
}

export async function recognizePdf(
  bytes: Uint8Array,
  sourceName: string,
  options: RecognizePdfOptions = {},
): Promise<RecognizePdfResult> {
  const { dpi = 180, searchable = true, onProgress } = options;
  const pdfDocument = await loadPdfJsDocument(bytes);
  const sourceDocument = searchable ? await PDFDocument.load(bytes) : undefined;
  let currentPage = 0;
  const totalPages = pdfDocument.numPages;

  const handleWorkerProgress: ProgressCallback = ({ phase, progress }) => {
    if (!onProgress) return;
    if (phase === 'Распознаём текст') {
      onProgress({
        phase: `Распознаём текст · страница ${currentPage + 1} из ${totalPages}`,
        progress: (currentPage + progress) / totalPages,
        page: currentPage + 1,
        totalPages,
      });
    } else {
      onProgress({ phase, progress: progress * 0.08 });
    }
  };

  try {
    return await withOcrWorker(handleWorkerProgress, async (worker) => {
      const pageTexts: string[] = [];
      for (let index = 0; index < totalPages; index += 1) {
        currentPage = index;
        onProgress?.({
          phase: `Открываем страницу ${index + 1} из ${totalPages}`,
          progress: index / totalPages,
          page: index + 1,
          totalPages,
        });
        const page = await pdfDocument.getPage(index + 1);
        const rendered = await renderPageToCanvas(page, dpi);
        const recognized = await recognizeCanvas(worker, rendered.canvas, {
          dpi: rendered.effectiveDpi,
          title: fileBaseName(sourceName),
          needPdf: searchable,
        });
        if (searchable && sourceDocument) {
          if (!recognized.pdfBytes) throw new Error('OCR не создал текстовый слой для страницы.');
          await overlayTextLayer(
            sourceDocument,
            sourceDocument.getPage(index),
            recognized.pdfBytes,
            rendered.viewportTransform,
            rendered.canvas.width,
            rendered.canvas.height,
          );
        }
        pageTexts.push(`Страница ${index + 1}\n${recognized.text.trim()}`);
        rendered.canvas.width = 1;
        rendered.canvas.height = 1;
        page.cleanup();
        onProgress?.({
          phase: `Страница ${index + 1} распознана`,
          progress: (index + 1) / totalPages,
          page: index + 1,
          totalPages,
        });
      }

      const outputBytes = sourceDocument
        ? await sourceDocument.save({ useObjectStreams: true })
        : undefined;
      onProgress?.({ phase: 'OCR завершён', progress: 1 });
      return { bytes: outputBytes, text: pageTexts.join('\n\n') };
    });
  } finally {
    await pdfDocument.destroy();
  }
}
