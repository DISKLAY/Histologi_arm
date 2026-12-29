import type { ProgressCallback } from './files';

export type CompressionPreset = 'screen' | 'ebook' | 'printer';

interface GhostscriptWorkerRequest {
  id: number;
  bytes: ArrayBuffer;
  preset: CompressionPreset;
}

type GhostscriptWorkerResponse =
  | { id: number; ok: true; bytes: ArrayBuffer }
  | { id: number; ok: false; error: { message: string; status?: number } };

let requestId = 0;

function makeAbortError(reason?: unknown): Error {
  if (reason instanceof Error) return reason;
  const error = new Error('Операция сжатия отменена.');
  error.name = 'AbortError';
  return error;
}

export function compressPdf(
  bytes: Uint8Array,
  preset: CompressionPreset = 'ebook',
  onProgress?: ProgressCallback,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  if (signal?.aborted) return Promise.reject(makeAbortError(signal.reason));

  onProgress?.({ phase: 'Запускаем локальный модуль сжатия', progress: 0.08, indeterminate: true });

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./ghostscript.worker.ts', import.meta.url), { type: 'module' });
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
    const onAbort = () => finish(() => reject(makeAbortError(signal?.reason)));

    worker.onmessage = (event: MessageEvent<GhostscriptWorkerResponse>) => {
      const response = event.data;
      if (response.id !== id) return;
      finish(() => {
        if (!response.ok) {
          const message = response.error.status !== undefined
            ? `Ghostscript завершился с кодом ${response.error.status}. Проверьте PDF и попробуйте другой режим.`
            : response.error.message;
          reject(new Error(message));
          return;
        }
        resolve(new Uint8Array(response.bytes));
      });
    };
    worker.onerror = (event: ErrorEvent) => finish(() => {
      reject(new Error(event.message || 'Не удалось выполнить локальное сжатие PDF.'));
    });

    signal?.addEventListener('abort', onAbort, { once: true });
    onProgress?.({ phase: 'Сжатие выполняется на устройстве', progress: 0.35, indeterminate: true });

    try {
      const copy = bytes.slice();
      const request: GhostscriptWorkerRequest = { id, bytes: copy.buffer as ArrayBuffer, preset };
      worker.postMessage(request, [copy.buffer as ArrayBuffer]);
    } catch (error) {
      finish(() => reject(error));
    }
  });
}
