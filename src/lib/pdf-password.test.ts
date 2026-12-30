import { beforeEach, describe, expect, it, vi } from 'vitest';

const { decryptWithQpdf, getDocument, loadPdf, runGhostscript } = vi.hoisted(() => ({
  decryptWithQpdf: vi.fn(),
  getDocument: vi.fn(),
  loadPdf: vi.fn(),
  runGhostscript: vi.fn(),
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument,
}));

vi.mock('pdf-lib', () => ({
  PDFDocument: { load: loadPdf },
}));

vi.mock('./qpdf', () => ({
  decryptWithQpdf,
}));

vi.mock('./ghostscript', () => ({
  GhostscriptError: class GhostscriptError extends Error {},
  runGhostscript,
}));

import {
  decryptPdf,
  inspectPdfDocument,
  tryDecryptPdfWithoutPassword,
  validatePdfPassword,
} from './pdf';

function mockPdfDocument(pageCount: number, fields: Record<string, Array<{ type: string }>> | null = null) {
  return {
    numPages: pageCount,
    getFieldObjects: vi.fn().mockResolvedValue(fields),
    destroy: vi.fn().mockResolvedValue(undefined),
  };
}

describe('расшифровка и проверка PDF через QPDF', () => {
  beforeEach(() => {
    decryptWithQpdf.mockReset();
    getDocument.mockReset();
    loadPdf.mockReset();
    runGhostscript.mockReset();
  });

  it('передаёт исходный PDF и пароль в QPDF и проверяет результат через PDF.js', async () => {
    const input = new Uint8Array([1, 2, 3]);
    const output = new Uint8Array([4, 5, 6]);
    const document = mockPdfDocument(3);
    decryptWithQpdf.mockResolvedValue({ bytes: output, warnings: [] });
    getDocument.mockReturnValue({ promise: Promise.resolve(document) });

    await expect(decryptPdf(input, 'пароль с пробелом')).resolves.toEqual(output);

    expect(decryptWithQpdf).toHaveBeenCalledWith(input, 'пароль с пробелом');
    expect(runGhostscript).not.toHaveBeenCalled();
    expect(document.destroy).toHaveBeenCalledOnce();
  });

  it('не скрывает ошибку неподдерживаемого шифрования от QPDF', async () => {
    decryptWithQpdf.mockRejectedValue(Object.assign(
      new Error('unsupported encryption revision'),
      { code: 'UNSUPPORTED_ENCRYPTION' },
    ));

    await expect(decryptPdf(new Uint8Array([1]), 'secret')).rejects.toMatchObject({
      code: 'UNSUPPORTED_ENCRYPTION',
    });
    expect(runGhostscript).not.toHaveBeenCalled();
  });

  it('снимает ограничения без пароля и сохраняет сведения о полях подписи', async () => {
    const source = new Uint8Array([1, 2, 3]);
    const decrypted = new Uint8Array([4, 5, 6]);
    const sourceDocument = mockPdfDocument(3, {
      'Signature 1': [{ type: 'signature' }],
      'Text 1': [{ type: 'text' }],
    });
    const outputDocument = mockPdfDocument(3);
    decryptWithQpdf.mockResolvedValue({ bytes: decrypted, warnings: [] });
    getDocument
      .mockReturnValueOnce({ promise: Promise.resolve(sourceDocument) })
      .mockReturnValueOnce({ promise: Promise.resolve(outputDocument) });
    loadPdf.mockResolvedValue({ getPageCount: () => 3 });

    await expect(tryDecryptPdfWithoutPassword(source)).resolves.toEqual({
      bytes: decrypted,
      pageCount: 3,
      signatureFieldCount: 1,
    });

    expect(sourceDocument.destroy).toHaveBeenCalledOnce();
    expect(outputDocument.destroy).toHaveBeenCalledOnce();
    expect(decryptWithQpdf).toHaveBeenCalledWith(source, '');
  });

  it('не пытается расшифровать без пароля, если PDF.js требует пароль', async () => {
    const passwordError = new Error('Password required');
    passwordError.name = 'PasswordException';
    getDocument.mockReturnValue({ promise: Promise.reject(passwordError) });

    await expect(tryDecryptPdfWithoutPassword(new Uint8Array([1]))).resolves.toBeNull();
    expect(decryptWithQpdf).not.toHaveBeenCalled();
  });

  it('отклоняет результат, если после расшифровки изменилось число страниц', async () => {
    const sourceDocument = mockPdfDocument(3);
    const outputDocument = mockPdfDocument(3);
    decryptWithQpdf.mockResolvedValue({ bytes: new Uint8Array([2]), warnings: [] });
    getDocument
      .mockReturnValueOnce({ promise: Promise.resolve(sourceDocument) })
      .mockReturnValueOnce({ promise: Promise.resolve(outputDocument) });
    loadPdf.mockResolvedValue({ getPageCount: () => 2 });

    await expect(tryDecryptPdfWithoutPassword(new Uint8Array([1]))).rejects.toThrow(
      'без потери страниц',
    );
  });

  it('проверяет пароль через PDF.js до запуска расшифровки', async () => {
    const document = mockPdfDocument(4, null);
    getDocument.mockReturnValue({ promise: Promise.resolve(document) });

    await expect(validatePdfPassword(new Uint8Array([1]), 'secret')).resolves.toBe(4);
    expect(document.destroy).toHaveBeenCalledOnce();
    expect(decryptWithQpdf).not.toHaveBeenCalled();
  });

  it('обнаруживает поля цифровой подписи до изменения исходного PDF', async () => {
    const document = mockPdfDocument(2, {
      'Signature 1': [{ type: 'signature' }],
      'Name': [{ type: 'text' }],
      'Signature 2': [{ type: 'signature' }],
    });
    getDocument.mockReturnValue({ promise: Promise.resolve(document) });

    await expect(inspectPdfDocument(new Uint8Array([1]))).resolves.toEqual({
      pageCount: 2,
      signatureFieldCount: 2,
    });
    expect(document.destroy).toHaveBeenCalledOnce();
  });

  it('does not accept a QPDF output that contains structural warnings', async () => {
    decryptWithQpdf.mockResolvedValue({
      bytes: new Uint8Array([4, 5, 6]),
      warnings: ['WARNING: damaged cross-reference table'],
    });

    await expect(decryptPdf(new Uint8Array([1, 2, 3]), 'secret')).rejects.toThrow(
      'QPDF обнаружил предупреждения',
    );
    expect(getDocument).not.toHaveBeenCalled();
  });

});
