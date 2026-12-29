import { PDFDocument } from 'pdf-lib';
import type { PDFPage } from 'pdf-lib';

export type AffineMatrix = [number, number, number, number, number, number];

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function multiply(left: AffineMatrix, right: AffineMatrix): AffineMatrix {
  const [a, b, c, d, e, f] = left;
  const [g, h, i, j, k, l] = right;
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ];
}

function invert(matrix: AffineMatrix): AffineMatrix {
  const [a, b, c, d, e, f] = matrix;
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-12) {
    throw new Error('Не удалось рассчитать координаты текстового слоя.');
  }
  return [
    d / determinant,
    -b / determinant,
    -c / determinant,
    a / determinant,
    (c * f - d * e) / determinant,
    (b * e - a * f) / determinant,
  ];
}

/**
 * Converts the coordinates of Tesseract's text-only PDF to the coordinate
 * system of the original PDF page. PDF.js viewport transform maps PDF points
 * to top-left canvas pixels; Tesseract's PDF uses bottom-left PDF points.
 */
export function textLayerMatrix(
  viewportTransform: number[],
  textBox: Box,
  canvasWidth: number,
  canvasHeight: number,
): AffineMatrix {
  if (viewportTransform.length !== 6 || viewportTransform.some((value) => !Number.isFinite(value))) {
    throw new Error('PDF.js вернул некорректные координаты страницы.');
  }
  if (textBox.width <= 0 || textBox.height <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    throw new Error('Текстовый слой имеет пустые размеры.');
  }
  const matrix = viewportTransform as AffineMatrix;
  const scaleX = canvasWidth / textBox.width;
  const scaleY = canvasHeight / textBox.height;
  const textToCanvas: AffineMatrix = [
    scaleX,
    0,
    0,
    -scaleY,
    -scaleX * textBox.x,
    canvasHeight + scaleY * textBox.y,
  ];
  return multiply(invert(matrix), textToCanvas);
}

export async function overlayTextLayer(
  output: PDFDocument,
  targetPage: PDFPage,
  textPdfBytes: Uint8Array,
  viewportTransform: number[],
  canvasWidth: number,
  canvasHeight: number,
): Promise<void> {
  const textDocument = await PDFDocument.load(textPdfBytes);
  if (textDocument.getPageCount() !== 1) {
    throw new Error('OCR вернул неожиданное количество страниц текстового слоя.');
  }
  const textPage = textDocument.getPage(0);
  const matrix = textLayerMatrix(
    viewportTransform,
    textPage.getMediaBox(),
    canvasWidth,
    canvasHeight,
  );
  const embedded = await output.embedPage(textPage, undefined, matrix);
  targetPage.drawPage(embedded, { x: 0, y: 0 });
}
