import { beforeEach, describe, expect, it, vi } from 'vitest';

const { decryptWithQpdf, getDocument, loadPdf } = vi.hoisted(() => ({
  decryptWithQpdf: vi.fn(),
  getDocument: vi.fn(),
  loadPdf: vi.fn(),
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

import {
  decryptPdf,
  tryDecryptPdfWithoutPassword,
  validatePdfPassword,
} from './pdf';
import { QpdfWorkerError } from './qpdf';

describe('расшифровка PDF через QPDF', () => {
  beforeEach(() => {
    decryptWithQpdf.mockReset();
    getDocument.mockReset();
    loadPdf.mockReset();
  });

  it('передаёт исходный PDF и пароль в QPDF и проверяет результат через PDF.js', async () => {
    const input = new Uint8Array([1, 2, 3]);
    const output = new Uint8Array([4, 5, 6]);
    const destroy = vi.fn().mockResolvedValue(undefined);
    decryptWithQpdf.mockResolvedValue({ bytes: output, warnings: [] });
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 3, destroy }),
    });

    await expect(decryptPdf(input, 'пароль с пробелом')).resolves.toEqual(output);

    expect(decryptWithQpdf).toHaveBeenCalledWith(input, 'пароль с пробелом');
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('не скрывает ошибку неподдерживаемого шифрования от QPDF', async () => {
    decryptWithQpdf.mockRejectedValue(new QpdfWorkerError(
      'UNSUPPORTED_ENCRYPTION',
      'unsupported encryption revision',
    ));

    await expect(decryptPdf(new Uint8Array([1]), 'secret')).rejects.toMatchObject({
      code: 'UNSUPPORTED_ENCRYPTION',
    });
  });

  it('снимает ограничения, если PDF.js открывает документ без пароля', async () => {
    const source = new Uint8Array([1, 2, 3]);
    const decrypted = new Uint8Array([4, 5, 6]);
    const destroy = vi.fn().mockResolvedValue(undefined);
    decryptWithQpdf.mockResolvedValue({ bytes: decrypted, warnings: [] });
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 3, destroy }),
    });
    loadPdf.mockResolvedValue({ getPageCount: () => 3 });

    await expect(tryDecryptPdfWithoutPassword(source)).resolves.toEqual({
      bytes: decrypted,
      pageCount: 3,
    });

    expect(destroy).toHaveBeenCalledTimes(2);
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
    decryptWithQpdf.mockResolvedValue({
      bytes: new Uint8Array([2]),
      warnings: [],
    });
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 3, destroy: vi.fn().mockResolvedValue(undefined) }),
    });
    loadPdf.mockResolvedValue({ getPageCount: () => 2 });

    await expect(tryDecryptPdfWithoutPassword(new Uint8Array([1]))).rejects.toThrow(
      'без потери страниц',
    );
  });

  it('проверяет пароль через PDF.js до запуска расшифровки', async () => {
    const destroy = vi.fn().mockResolvedValue(undefined);
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 4, destroy }),
    });

    await expect(validatePdfPassword(new Uint8Array([1]), 'secret')).resolves.toBe(4);
    expect(destroy).toHaveBeenCalledOnce();
    expect(decryptWithQpdf).not.toHaveBeenCalled();
  });
});
