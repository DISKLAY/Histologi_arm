import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { countPages, extractPages, mergePdfs } from '../src/pdf/pdf';

async function makePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) doc.addPage([300, 400]);
  return doc.save();
}

describe('mergePdfs', () => {
  it('объединяет страницы в порядке файлов', async () => {
    const merged = await mergePdfs([await makePdf(2), await makePdf(3)]);
    expect(await countPages(merged)).toBe(5);
  });

  it('без файлов возвращает понятную ошибку', async () => {
    await expect(mergePdfs([])).rejects.toThrow('Добавьте хотя бы один PDF');
  });

  it('повреждённый файл даёт понятную ошибку', async () => {
    await expect(mergePdfs([new Uint8Array([1, 2, 3])])).rejects.toThrow('Не удалось открыть файл');
  });
});

describe('extractPages', () => {
  it('извлекает выбранные страницы в новый документ', async () => {
    const source = await makePdf(6);
    const part = await extractPages(source, [2, 4, 5]);
    expect(await countPages(part)).toBe(3);
  });
});
