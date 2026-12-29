import { PDFDocument } from 'pdf-lib';
import type { PDFImage } from 'pdf-lib';
import type { ProgressCallback } from './files';
import { canvasToBytes } from './pdf';
import { recognizeCanvas, withOcrWorker } from './ocr';
import { overlayTextLayer } from './searchable';

export interface ImageInput {
  file: File;
  bytes: Uint8Array;
}

export interface ImagesToPdfOptions {
  dpi?: number;
  ocr?: boolean;
  onProgress?: ProgressCallback;
}

export interface ImagesToPdfResult {
  bytes: Uint8Array;
  text?: string;
}

interface DecodedImage {
  canvas: HTMLCanvasElement;
  sourceWidth: number;
  sourceHeight: number;
  scale: number;
}

async function decodeImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // Some browsers can decode the same image through an HTMLImageElement.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    // The image keeps the decoded data after loading; revoking the URL is safe.
    URL.revokeObjectURL(url);
  }
}

export async function imageFileToCanvas(
  file: Blob,
  maxDimension = 3000,
): Promise<DecodedImage> {
  const image = await decodeImage(file).catch(() => {
    throw new Error('Не удалось открыть изображение. Проверьте формат файла.');
  });
  const sourceWidth = image.width;
  const sourceHeight = image.height;
  if (!sourceWidth || !sourceHeight) throw new Error('Не удалось определить размеры изображения.');
  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Браузер не смог открыть это изображение.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ('close' in image) image.close();
  return { canvas, sourceWidth, sourceHeight, scale };
}

function mimeForFile(file: File): 'image/jpeg' | 'image/png' | undefined {
  if (file.type === 'image/jpeg' || file.type === 'image/png') return file.type;
  if (/\.jpe?g$/i.test(file.name)) return 'image/jpeg';
  if (/\.png$/i.test(file.name)) return 'image/png';
  return undefined;
}

async function embedImage(
  document: PDFDocument,
  bytes: Uint8Array,
  mime: 'image/jpeg' | 'image/png',
): Promise<PDFImage> {
  return mime === 'image/jpeg' ? document.embedJpg(bytes) : document.embedPng(bytes);
}

export async function imagesToPdf(
  inputs: ImageInput[],
  options: ImagesToPdfOptions = {},
): Promise<ImagesToPdfResult> {
  const { dpi = 150, ocr = false, onProgress } = options;
  if (inputs.length === 0) throw new Error('Выберите хотя бы одно изображение.');
  const output = await PDFDocument.create();
  output.setTitle('Документ из изображений');
  output.setProducer('Полка PDF');
  let workerProgressPage = 0;

  const run = async (worker?: import('tesseract.js').Worker) => {
    const pageTexts: string[] = [];
    for (const [index, input] of inputs.entries()) {
      workerProgressPage = index;
      onProgress?.({
        phase: `Обрабатываем изображение ${index + 1} из ${inputs.length}`,
        progress: index / inputs.length,
        page: index + 1,
        totalPages: inputs.length,
      });
      const imageBuffer = new ArrayBuffer(input.bytes.byteLength);
      new Uint8Array(imageBuffer).set(input.bytes);
      const decoded = await imageFileToCanvas(
        new Blob([imageBuffer], { type: input.file.type }),
      );
      const pageWidth = (decoded.sourceWidth * 72) / dpi;
      const pageHeight = (decoded.sourceHeight * 72) / dpi;
      const page = output.addPage([pageWidth, pageHeight]);
      let imageBytes: Uint8Array;
      let mime = mimeForFile(input.file);

      if (ocr) {
        mime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
        imageBytes = await canvasToBytes(
          decoded.canvas,
          mime,
          mime === 'image/jpeg' ? 0.92 : undefined,
        );
      } else if (mime) {
        imageBytes = input.bytes;
      } else {
        mime = 'image/png';
        imageBytes = await canvasToBytes(decoded.canvas, 'image/png');
      }

      const image = await embedImage(output, imageBytes, mime);
      page.drawImage(image, { x: 0, y: 0, width: pageWidth, height: pageHeight });

      if (worker) {
        const recognized = await recognizeCanvas(worker, decoded.canvas, {
          dpi: decoded.scale * dpi,
          title: input.file.name,
          needPdf: true,
        });
        if (!recognized.pdfBytes) throw new Error('OCR не создал текстовый слой для изображения.');
        const scale = (decoded.scale * dpi) / 72;
        await overlayTextLayer(
          output,
          page,
          recognized.pdfBytes,
          [scale, 0, 0, -scale, 0, pageHeight * scale],
          decoded.canvas.width,
          decoded.canvas.height,
        );
        pageTexts.push(`Изображение ${index + 1}\n${recognized.text.trim()}`);
      }

      decoded.canvas.width = 1;
      decoded.canvas.height = 1;
      onProgress?.({
        phase: `Изображение ${index + 1} готово`,
        progress: (index + 1) / inputs.length,
        page: index + 1,
        totalPages: inputs.length,
      });
    }
    return { bytes: await output.save({ useObjectStreams: true }), text: pageTexts.join('\n\n') };
  };

  if (!ocr) return run();

  return withOcrWorker((progress) => {
    if (!onProgress) return;
    if (progress.phase === 'Распознаём текст') {
      onProgress({
        ...progress,
        phase: `Распознаём текст · изображение ${workerProgressPage + 1} из ${inputs.length}`,
        progress: (workerProgressPage + progress.progress) / inputs.length,
        page: workerProgressPage + 1,
        totalPages: inputs.length,
      });
    } else {
      onProgress({ ...progress, progress: progress.progress * 0.08 });
    }
  }, run);
}
