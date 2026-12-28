import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createWorker, OEM } from 'tesseract.js';
import { buildSearchablePdf, type OcrPage } from '../src/ocr/searchablePdf';
import { collectWords, type TessPageData } from '../src/ocr/words';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const fixture = join(root, 'tests/fixtures/ocr-sample.png');
const FIXTURE_DPI = 150; // скан тестового изображения — A4 при 150 dpi

describe('collectWords', () => {
  it('собирает слова из blocks → paragraphs → lines → words и отбрасывает пустые', () => {
    const data: TessPageData = {
      blocks: [
        {
          paragraphs: [
            {
              lines: [
                {
                  words: [
                    { text: 'Привет', bbox: { x0: 10, y0: 20, x1: 60, y1: 40 }, confidence: 90 },
                    { text: '  ', bbox: { x0: 70, y0: 20, x1: 80, y1: 40 }, confidence: 50 },
                    { text: 'мир', bbox: { x0: 5, y0: 5, x1: 5, y1: 9 }, confidence: 80 },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(collectWords(data)).toEqual([{ text: 'Привет', x0: 10, y0: 20, x1: 60, y1: 40, confidence: 90 }]);
  });

  it('пустой результат даёт пустой список', () => {
    expect(collectWords({ blocks: null })).toEqual([]);
  });
});

describe('OCR на тестовом скане (Tesseract rus+eng) и searchable PDF', () => {
  it('распознаёт русский текст и текстовый слой извлекается из PDF', async () => {
    // Языковые данные копируем во временную папку: так же, как public/ocr в браузере.
    const langDir = mkdtempSync(join(tmpdir(), 'tessdata-'));
    for (const lang of ['rus', 'eng']) {
      copyFileSync(
        join(root, `node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),
        join(langDir, `${lang}.traineddata.gz`),
      );
    }
    const worker = await createWorker(['rus', 'eng'], OEM.LSTM_ONLY, {
      langPath: langDir,
      cachePath: langDir,
      gzip: true,
      logger: () => undefined,
    });
    let words;
    try {
      const { data } = await worker.recognize(fixture, {}, { blocks: true });
      words = collectWords(data as TessPageData);
    } finally {
      await worker.terminate();
    }
    const recognized = words.map((w) => w.text).join(' ');
    expect(recognized).toContain('Привет');
    expect(recognized).toContain('quick');

    const page: OcrPage = {
      widthPt: 1240 / (FIXTURE_DPI / 72),
      heightPt: 1754 / (FIXTURE_DPI / 72),
      pxPerPt: FIXTURE_DPI / 72,
      image: new Uint8Array(readFileSync(fixture)),
      imageType: 'png',
      words,
    };
    const font = new Uint8Array(readFileSync(join(root, 'node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf')));
    const pdf = await buildSearchablePdf([page], font);

    expect(new TextDecoder().decode(pdf.subarray(0, 5))).toBe('%PDF-');

    // Проверяем, что текст из невидимого слоя извлекается (как при поиске и выделении).
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: pdf.slice(), useSystemFonts: false });
    const doc = await task.promise;
    try {
      const pdfPage = await doc.getPage(1);
      const content = await pdfPage.getTextContent();
      const extracted = content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
      expect(extracted).toContain('Привет');
      expect(extracted).toContain('quick');
    } finally {
      await task.destroy();
    }
  }, 180_000);
});
