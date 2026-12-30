import { PDFDocument } from 'pdf-lib';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { assetUrl } from './assets';
import { decryptWithQpdf } from './qpdf';
export { assertLargePdfSecurity, assertQpdfInputSize, inspectWithQpdf as inspectPdfSecurity, QPDF_MAX_INPUT_BYTES } from './qpdf';
import { fileBaseName, resultName } from './files';
import type { ProgressCallback } from './files';

let pdfJsModule: typeof import('pdfjs-dist') | undefined;

async function getPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfJsModule) {
    pdfJsModule = await import('pdfjs-dist');
    pdfJsModule.GlobalWorkerOptions.workerSrc = assetUrl('pdfjs/pdf.worker.min.mjs');
  }
  return pdfJsModule;
}

export async function loadPdfJsDocument(bytes: Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const pdfJs = await getPdfJs();
  const task = pdfJs.getDocument({
    data: bytes.slice(),
    ...(password !== undefined ? { password } : {}),
    isEvalSupported: false,
    standardFontDataUrl: assetUrl('pdfjs/standard_fonts/'),
    cMapUrl: assetUrl('pdfjs/cmaps/'),
    cMapPacked: true,
  });
  return task.promise;
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const document = await PDFDocument.load(bytes);
  return document.getPageCount();
}

export interface PdfInspection {
  pageCount: number;
  signatureFieldCount: number;
}

export async function inspectPdfDocument(
  bytes: Uint8Array,
  password?: string,
): Promise<PdfInspection> {
  const document = await loadPdfJsDocument(bytes, password);
  try {
    const fields = await document.getFieldObjects();
    const signatureFieldCount = fields
      ? Object.values(fields).flat().filter((field) => (field as { type?: string }).type === 'signature').length
      : 0;
    return { pageCount: document.numPages, signatureFieldCount };
  } finally {
    await document.destroy();
  }
}

export async function tryDecryptPdfWithoutPassword(
  bytes: Uint8Array,
): Promise<{ bytes: Uint8Array; pageCount: number; signatureFieldCount: number } | null> {
  let inspection: PdfInspection;
  try {
    inspection = await inspectPdfDocument(bytes);
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    const message = error instanceof Error ? error.message : String(error);
    if (name === 'PasswordException' || /password required|need a password/i.test(message)) {
      return null;
    }
    throw error;
  }

  const decryptedBytes = await decryptPdf(bytes, '');
  const pageCount = await getPdfPageCount(decryptedBytes);
  if (pageCount !== inspection.pageCount) {
    throw new Error('Не удалось снять ограничения PDF без потери страниц. Исходный документ не изменён.');
  }
  return {
    bytes: decryptedBytes,
    pageCount,
    signatureFieldCount: inspection.signatureFieldCount,
  };
}

export async function validatePdfPassword(bytes: Uint8Array, password: string): Promise<number> {
  return (await inspectPdfDocument(bytes, password)).pageCount;
}

export async function decryptPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const decrypted = await decryptWithQpdf(bytes, password);
  if (decrypted.warnings.length) {
    const details = decrypted.warnings.slice(0, 3).join(' | ').slice(0, 500);
    throw new Error(
      'QPDF обнаружил предупреждения при расшифровке. Возможно, PDF повреждён или содержит неподдерживаемую структуру. Исходный документ не изменён. ' + details,
    );
  }
  let document: PDFDocumentProxy;
  try {
    document = await loadPdfJsDocument(decrypted.bytes);
  } catch (error) {
    throw new Error(
      'QPDF создал результат, который PDF.js не смог открыть. Исходный документ не изменён.',
      { cause: error },
    );
  }
  try {
    if (document.numPages < 1) {
      throw new Error('Расшифрованный PDF не содержит страниц.');
    }
  } finally {
    await document.destroy();
  }
  return decrypted.bytes;
}

export async function mergePdfs(
  files: Array<{ name: string; bytes: Uint8Array }>,
): Promise<Uint8Array> {
  if (files.length < 2) throw new Error('Для объединения выберите минимум два PDF.');
  const output = await PDFDocument.create();
  for (const file of files) {
    const source = await PDFDocument.load(file.bytes);
    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page) => output.addPage(page));
  }
  output.setTitle('Объединённый документ');
  output.setProducer('Полка PDF');
  return output.save({ useObjectStreams: true });
}

export async function splitPdf(
  bytes: Uint8Array,
  sourceName: string,
  groups: number[][],
): Promise<Array<{ name: string; bytes: Uint8Array }>> {
  if (groups.length === 0 || groups.some((group) => group.length === 0)) {
    throw new Error('Выберите хотя бы одну страницу.');
  }
  const source = await PDFDocument.load(bytes);
  const pageCount = source.getPageCount();
  const base = fileBaseName(sourceName);
  const files: Array<{ name: string; bytes: Uint8Array }> = [];

  for (const group of groups) {
    const indexes = group.map((page) => page - 1);
    if (indexes.some((page) => page < 0 || page >= pageCount)) {
      throw new Error(`В документе ${pageCount} стр., поэтому такой диапазон недоступен.`);
    }
    const output = await PDFDocument.create();
    const pages = await output.copyPages(source, indexes);
    pages.forEach((page) => output.addPage(page));
    output.setTitle(`${base} — страницы ${group.join(', ')}`);
    output.setProducer('Полка PDF');
    const suffix = group.length === 1
      ? `page-${group[0]}`
      : `pages-${group[0]}-${group.at(-1)}`;
    files.push({ name: resultName(base, suffix), bytes: await output.save() });
  }
  return files;
}

export interface RenderedPage {
  canvas: HTMLCanvasElement;
  viewportTransform: number[];
  effectiveDpi: number;
}

export async function renderPageToCanvas(
  page: PDFPageProxy,
  dpi = 150,
  maxDimension = 4096,
): Promise<RenderedPage> {
  let scale = dpi / 72;
  let viewport = page.getViewport({ scale });
  const largestSide = Math.max(viewport.width, viewport.height);
  if (largestSide > maxDimension) {
    scale *= maxDimension / largestSide;
    viewport = page.getViewport({ scale });
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Браузер не смог создать рабочее полотно для страницы.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;

  return {
    canvas,
    viewportTransform: viewport.transform,
    effectiveDpi: scale * 72,
  };
}

export async function canvasToBytes(
  canvas: HTMLCanvasElement,
  type: 'image/png' | 'image/jpeg' = 'image/jpeg',
  quality = 0.92,
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error('Не удалось подготовить изображение для сохранения.');
  return new Uint8Array(await blob.arrayBuffer());
}

export interface PdfToImagesOptions {
  dpi?: number;
  format?: 'png' | 'jpeg';
  pages?: number[];
  onProgress?: ProgressCallback;
}

export async function pdfToImages(
  bytes: Uint8Array,
  sourceName: string,
  options: PdfToImagesOptions = {},
): Promise<Uint8Array> {
  const { dpi = 150, format = 'png', pages, onProgress } = options;
  const document = await loadPdfJsDocument(bytes);
  try {
    const selectedPages = pages ?? Array.from({ length: document.numPages }, (_, index) => index + 1);
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const base = fileBaseName(sourceName);

    for (const [index, pageNumber] of selectedPages.entries()) {
      onProgress?.({
        phase: `Подготавливаем страницу ${pageNumber}`,
        progress: index / selectedPages.length,
        page: pageNumber,
        totalPages: selectedPages.length,
      });
      const page = await document.getPage(pageNumber);
      const rendered = await renderPageToCanvas(page, dpi);
      const imageBytes = await canvasToBytes(
        rendered.canvas,
        format === 'png' ? 'image/png' : 'image/jpeg',
      );
      zip.file(`${base}-page-${pageNumber}.${format === 'png' ? 'png' : 'jpg'}`, imageBytes);
      rendered.canvas.width = 1;
      rendered.canvas.height = 1;
      page.cleanup();
      onProgress?.({
        phase: `Страница ${pageNumber} готова`,
        progress: (index + 1) / selectedPages.length,
        page: pageNumber,
        totalPages: selectedPages.length,
      });
    }
    onProgress?.({ phase: 'Собираем ZIP-архив', progress: 0.95 });
    return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  } finally {
    await document.destroy();
  }
}
