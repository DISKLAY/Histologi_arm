import { describe, expect, it } from 'vitest';
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist';
import { overlayTextLayer, textLayerMatrix } from './searchable';

describe('невидимый текстовый слой', () => {
  it('сохраняет координаты для обычной страницы', () => {
    const scale = 150 / 72;
    const matrix = textLayerMatrix(
      [scale, 0, 0, -scale, 0, 800 * scale],
      { x: 0, y: 0, width: 600, height: 800 },
      600 * scale,
      800 * scale,
    );
    expect(matrix[0]).toBeCloseTo(1);
    expect(matrix[3]).toBeCloseTo(1);
    expect(matrix[4]).toBeCloseTo(0);
    expect(matrix[5]).toBeCloseTo(0);
  });

  it.each([0, 90, 180, 270])('добавляет извлекаемый текст на повёрнутую страницу %s°', async (angle) => {
    const original = await PDFDocument.create();
    const originalPage = original.addPage([600, 800]);
    const originalFont = await original.embedFont(StandardFonts.Helvetica);
    originalPage.drawText('Original', { x: 30, y: 700, font: originalFont, size: 18 });
    originalPage.setRotation(degrees(angle));
    const originalBytes = await original.save();

    const source = await getDocument({ data: originalBytes.slice() }).promise;
    const sourcePage = await source.getPage(1);
    const viewport = sourcePage.getViewport({ scale: 150 / 72 });
    const canvasWidth = Math.floor(viewport.width);
    const canvasHeight = Math.floor(viewport.height);
    const scale = 150 / 72;
    await source.destroy();

    const textDocument = await PDFDocument.create();
    const textPage = textDocument.addPage([canvasWidth / scale, canvasHeight / scale]);
    const textFont = await textDocument.embedFont(StandardFonts.Helvetica);
    textPage.drawText('Searchable test', { x: 30, y: canvasHeight / scale - 60, font: textFont, size: 18, opacity: 0 });
    const textBytes = await textDocument.save();

    const output = await PDFDocument.load(originalBytes);
    await overlayTextLayer(
      output,
      output.getPage(0),
      textBytes,
      viewport.transform,
      canvasWidth,
      canvasHeight,
    );
    const resultBytes = await output.save();
    const result = await getDocument({ data: resultBytes }).promise;
    const resultPage = await result.getPage(1);
    const content = await resultPage.getTextContent();
    const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
    expect(text).toContain('Original');
    expect(text).toContain('Searchable test');
    await result.destroy();
  });
});
