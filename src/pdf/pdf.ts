import { PDFDocument } from 'pdf-lib';

/** Загрузка PDF. Зашифрованные файлы с пользовательским паролем не открываются. */
export async function loadPdf(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch {
    throw new Error('Не удалось открыть файл. Возможно, он повреждён или защищён паролем.');
  }
}

/** Объединение нескольких PDF в один, в порядке массива. */
export async function mergePdfs(files: Uint8Array[]): Promise<Uint8Array> {
  if (files.length === 0) throw new Error('Добавьте хотя бы один PDF');
  const output = await PDFDocument.create();
  for (const bytes of files) {
    const source = await loadPdf(bytes);
    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page) => output.addPage(page));
  }
  return output.save({ useObjectStreams: true });
}

/** Количество страниц без полной загрузки в память для UI. */
export async function countPages(bytes: Uint8Array): Promise<number> {
  const doc = await loadPdf(bytes);
  return doc.getPageCount();
}

/** Новый PDF из выбранных страниц (нумерация с 1). */
export async function extractPages(bytes: Uint8Array, pages: number[]): Promise<Uint8Array> {
  const source = await loadPdf(bytes);
  const output = await PDFDocument.create();
  const copied = await output.copyPages(
    source,
    pages.map((page) => page - 1),
  );
  copied.forEach((page) => output.addPage(page));
  return output.save({ useObjectStreams: true });
}
