import { createWorker, OEM } from 'tesseract.js';
import type { OcrWord } from './words';
import { collectWords, type TessPageData } from './words';

export interface OcrEngine {
  recognize(canvas: HTMLCanvasElement): Promise<OcrWord[]>;
  terminate(): Promise<void>;
}

/**
 * Tesseract с локальными файлами (public/ocr, см. scripts/fetch-assets.mjs).
 * Все пути абсолютные: внутри worker относительные URL разрешаются от его скрипта.
 */
export async function createOcrEngine(): Promise<OcrEngine> {
  const base = new URL(import.meta.env.BASE_URL, document.baseURI).href;
  const worker = await createWorker(['rus', 'eng'], OEM.LSTM_ONLY, {
    workerPath: new URL('ocr/worker.min.js', base).href,
    corePath: new URL('ocr/core/', base).href,
    langPath: new URL('ocr/lang/4.0.0_best_int/', base).href,
    gzip: true,
    logger: () => undefined,
  });
  return {
    async recognize(canvas) {
      const result = await worker.recognize(canvas, {}, { blocks: true });
      return collectWords(result.data as TessPageData);
    },
    terminate: () => worker.terminate().then(() => undefined),
  };
}
