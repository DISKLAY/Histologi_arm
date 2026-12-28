import fontkit from '@pdf-lib/fontkit';
import {
  beginText,
  endText,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  setCharacterSqueeze,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  TextRenderingMode,
  type PDFFont,
  type PDFOperator,
  type PDFPage,
} from 'pdf-lib';
import type { OcrWord } from './words';

export interface OcrPage {
  widthPt: number;
  heightPt: number;
  /** Пикселей изображения на один пункт PDF (для перевода координат OCR). */
  pxPerPt: number;
  image: Uint8Array;
  imageType: 'jpg' | 'png';
  words: OcrWord[];
}

/**
 * Searchable PDF: страница — исходное изображение, поверх — невидимый текстовый слой
 * (режим отрисовки 3). Текст можно выделять и искать, но он не виден.
 * Шрифт должен покрывать кириллицу (например, DejaVu Sans).
 */
export async function buildSearchablePdf(pages: OcrPage[], fontBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });

  for (const item of pages) {
    const page = doc.addPage([item.widthPt, item.heightPt]);
    const image = item.imageType === 'jpg' ? await doc.embedJpg(item.image) : await doc.embedPng(item.image);
    page.drawImage(image, { x: 0, y: 0, width: item.widthPt, height: item.heightPt });
    addInvisibleText(page, font, item);
  }
  return doc.save({ useObjectStreams: true });
}

function addInvisibleText(page: PDFPage, font: PDFFont, item: OcrPage): void {
  const fontName = page.node.newFontDictionary('OcrFont', font.ref);
  const operators: PDFOperator[] = [];

  for (const word of item.words) {
    const x = word.x0 / item.pxPerPt;
    const bottom = word.y1 / item.pxPerPt;
    const heightPt = (word.y1 - word.y0) / item.pxPerPt;
    const widthPt = (word.x1 - word.x0) / item.pxPerPt;
    const size = Math.max(1, heightPt);
    // Небольшой отступ под базовой линией, чтобы выделение совпадало с текстом.
    const baseline = item.heightPt - (bottom - 0.2 * size);
    const measured = font.widthOfTextAtSize(word.text, size);
    // Растягиваем глифы по горизонтали, чтобы ширина совпала со словом на скане.
    const squeeze = measured > 0 ? Math.min(500, Math.max(10, (widthPt / measured) * 100)) : 100;

    operators.push(
      pushGraphicsState(),
      beginText(),
      setFontAndSize(fontName, size),
      setTextRenderingMode(TextRenderingMode.Invisible),
      setCharacterSqueeze(squeeze),
      setTextMatrix(1, 0, 0, 1, x, baseline),
      showText(font.encodeText(word.text)),
      endText(),
      popGraphicsState(),
    );
  }
  if (operators.length > 0) page.pushOperators(...operators);
}
