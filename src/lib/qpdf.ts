import type {
  QpdfDecryptionResult,
  QpdfErrorCode,
  QpdfSecurityInspection,
  QpdfWorkerRequest,
  QpdfWorkerResponse,
} from './qpdf.protocol';

let requestId = 0;

export const QPDF_MAX_INPUT_BYTES = 10 * 1024 * 1024;

export function assertQpdfInputSize(bytes: Uint8Array): void {
  if (bytes.byteLength > QPDF_MAX_INPUT_BYTES) {
    throw new QpdfWorkerError(
      'FILE_TOO_LARGE',
      'Для расшифровки PDF действует лимит 10 МиБ. Большие зашифрованные файлы могут превысить доступную память браузера.',
    );
  }
}

export async function assertLargePdfSecurity(bytes: Uint8Array): Promise<void> {
  if (bytes.byteLength <= QPDF_MAX_INPUT_BYTES) return;

  let inspection: QpdfSecurityInspection;
  try {
    inspection = await inspectWithQpdf(bytes);
  } catch (error) {
    throw new QpdfWorkerError(
      'FILE_TOO_LARGE',
      'Не удалось безопасно проверить PDF размером больше 10 МиБ. Обработка такого файла остановлена, чтобы не допустить обхода ограничения расшифровки.',
    );
  }

  if (inspection.encrypted) assertQpdfInputSize(bytes);
}

export class QpdfWorkerError extends Error {
  constructor(
    public readonly code: QpdfErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'QpdfWorkerError';
  }
}

function abortError(): Error {
  const error = new Error('Операция обработки PDF отменена.');
  error.name = 'AbortError';
  return error;
}

export function decryptWithQpdf(
  bytes: Uint8Array,
  password: string,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; warnings: string[] }> {
  try {
    assertQpdfInputSize(bytes);
  } catch (error) {
    return Promise.reject(error);
  }
  if (signal?.aborted) return Promise.reject(signal.reason instanceof Error ? signal.reason : abortError());

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./qpdf.worker.ts', import.meta.url), { type: 'module' });
    const id = ++requestId;
    let settled = false;

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      worker.onmessage = null;
      worker.onerror = null;
    };

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      worker.terminate();
      callback();
    };

    const onAbort = () => finish(() => reject(signal?.reason instanceof Error ? signal.reason : abortError()));

    worker.onmessage = (event: MessageEvent<QpdfWorkerResponse>) => {
      const response = event.data;
      if (response.id !== id) return;
      finish(() => {
        if (!response.ok) {
          reject(new QpdfWorkerError(response.error.code, response.error.message));
          return;
        }
        if (response.action !== 'decrypt') {
          reject(new QpdfWorkerError('WASM_ERROR', 'QPDF вернул неожиданный тип ответа.'));
          return;
        }
        const result: QpdfDecryptionResult = response.result;
        resolve({ bytes: new Uint8Array(result.bytes), warnings: result.warnings });
      });
    };

    worker.onerror = (event: ErrorEvent) => {
      finish(() => reject(new QpdfWorkerError('WASM_ERROR', event.message || 'Не удалось выполнить QPDF WASM.')));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const copy = bytes.slice();
      const request: QpdfWorkerRequest = {
        id,
        action: 'decrypt',
        bytes: copy.buffer as ArrayBuffer,
        password,
      };
      worker.postMessage(request, [copy.buffer as ArrayBuffer]);
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

export function inspectWithQpdf(bytes: Uint8Array, signal?: AbortSignal): Promise<QpdfSecurityInspection> {
  if (signal?.aborted) return Promise.reject(signal.reason instanceof Error ? signal.reason : abortError());
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./qpdf.worker.ts', import.meta.url), { type: 'module' });
    const id = ++requestId;
    let settled = false;
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      worker.onmessage = null;
      worker.onerror = null;
    };
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      worker.terminate();
      callback();
    };
    const onAbort = () => finish(() => reject(signal?.reason instanceof Error ? signal.reason : abortError()));
    worker.onmessage = (event: MessageEvent<QpdfWorkerResponse>) => {
      const response = event.data;
      if (response.id !== id) return;
      finish(() => {
        if (!response.ok) {
          reject(new QpdfWorkerError(response.error.code, response.error.message));
          return;
        }
        if (response.action !== 'inspect') {
          reject(new QpdfWorkerError('WASM_ERROR', 'QPDF вернул неожиданный тип ответа.'));
          return;
        }
        resolve(response.result);
      });
    };
    worker.onerror = (event: ErrorEvent) => finish(() => {
      reject(new QpdfWorkerError('WASM_ERROR', event.message || 'Не удалось проверить структуру PDF.'));
    });
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const copy = bytes.slice();
      const request: QpdfWorkerRequest = { id, action: 'inspect', bytes: copy.buffer as ArrayBuffer };
      worker.postMessage(request, [copy.buffer as ArrayBuffer]);
    } catch (error) {
      finish(() => reject(error));
    }
  });
}
