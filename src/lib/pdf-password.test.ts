import { beforeEach, describe, expect, it, vi } from 'vitest';

const { runGhostscript, getDocument, loadPdf } = vi.hoisted(() => ({
  runGhostscript: vi.fn(),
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

vi.mock('./ghostscript', () => {
  class GhostscriptError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'GhostscriptError';
    }
  }
  return { GhostscriptError, runGhostscript };
  it('отклоняет результат, если после снятия защиты изменилось число страниц', async () => {
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 3, destroy: vi.fn().mockResolvedValue(undefined) }),
    });
    loadPdf.mockResolvedValue({ getPageCount: () => 2 });
    runGhostscript.mockResolvedValue(new Uint8Array([2]));

    await expect(tryDecryptPdfWithoutPassword(new Uint8Array([1]))).rejects.toThrow(
      'без потери страниц',
    );
  });

});

import { decryptPdf, tryDecryptPdfWithoutPassword } from './pdf';
import { GhostscriptError } from './ghostscript';

describe('расшифровка PDF', () => {
  beforeEach(() => {
    runGhostscript.mockReset();
    getDocument.mockReset();
    loadPdf.mockReset();
  });

  it('передаёт пароль Ghostscript отдельным аргументом и не включает профиль сжатия', async () => {
    const input = new Uint8Array([1, 2, 3]);
    const output = new Uint8Array([4, 5, 6]);
    runGhostscript.mockResolvedValue(output);

    await expect(decryptPdf(input, 'пароль с пробелом')).resolves.toEqual(output);

    const [receivedInput, args] = runGhostscript.mock.calls[0];
    expect(receivedInput).toBe(input);
    expect(args).toContain('-sPDFPassword=пароль с пробелом');
    expect(args).not.toContain('-dPDFSETTINGS=/prepress');
    expect(args).toContain('-sDEVICE=pdfwrite');
  });

  it('возвращает понятную ошибку, если Ghostscript не смог расшифровать файл', async () => {
    runGhostscript.mockRejectedValue(new GhostscriptError('interpreter failed'));

    await expect(decryptPdf(new Uint8Array([1]), 'wrong')).rejects.toThrow(
      'Ghostscript не смог расшифровать PDF',
    );
  });

  it('снимает ограничения, если PDF.js открывает документ с пустым паролем', async () => {
    const source = new Uint8Array([1, 2, 3]);
    const decrypted = new Uint8Array([4, 5, 6]);
    const destroy = vi.fn().mockResolvedValue(undefined);
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 3, destroy }),
    });
    loadPdf.mockResolvedValue({ getPageCount: () => 3 });
    runGhostscript.mockResolvedValue(decrypted);

    await expect(tryDecryptPdfWithoutPassword(source)).resolves.toEqual({
      bytes: decrypted,
      pageCount: 3,
    });

    expect(destroy).toHaveBeenCalledOnce();
    expect(runGhostscript.mock.calls[0][1]).toContain('-sPDFPassword=');
  });

  it('не пытается расшифровать без пароля, если PDF.js требует пароль', async () => {
    const passwordError = new Error('Password required');
    passwordError.name = 'PasswordException';
    getDocument.mockReturnValue({ promise: Promise.reject(passwordError) });

    await expect(tryDecryptPdfWithoutPassword(new Uint8Array([1]))).resolves.toBeNull();
    expect(runGhostscript).not.toHaveBeenCalled();
  });
});
