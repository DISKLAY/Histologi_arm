import type {
  QpdfDecryptionResult,
  QpdfErrorCode,
  QpdfInspection,
  QpdfWorkerRequest,
  QpdfWorkerResponse,
} from './qpdf.protocol';

let requestId = 0;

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

function callWorker<T>(
  action: 'inspect' | 'decrypt',
  bytes: Uint8Array,
  password: string | undefined,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) return Promise.reject(signal.reason instanceof Error ? signal.reason : abortError());

  return new Promise<T>((resolve, reject) => {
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
        if (response.ok) resolve(response.result as T);
        else reject(new QpdfWorkerError(response.error.code, response.error.message));
      });
    };

    worker.onerror = (event: ErrorEvent) => {
      finish(() => reject(new QpdfWorkerError('WASM_ERROR', event.message || 'Не удалось выполнить QPDF WASM.')));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const copy = bytes.slice();
      const request = {
        id,
        action,
        bytes: copy.buffer as ArrayBuffer,
        ...(password !== undefined ? { password } : {}),
      } as QpdfWorkerRequest;
      worker.postMessage(request, [copy.buffer as ArrayBuffer]);
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

export function inspectWithQpdf(
  bytes: Uint8Array,
  password?: string,
  signal?: AbortSignal,
): Promise<QpdfInspection> {
  return callWorker<QpdfInspection>('inspect', bytes, password, signal);
}

export async function decryptWithQpdf(
  bytes: Uint8Array,
  password: string,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; pageCount: number; warnings: string[] }> {
  const result = await callWorker<QpdfDecryptionResult>('decrypt', bytes, password, signal);
  return {
    bytes: new Uint8Array(result.bytes),
    pageCount: result.pageCount,
    warnings: result.warnings,
  };
}
