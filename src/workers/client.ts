import type { CompressResult, GsPreset } from '../pdf/ghostscript';

/**
 * Запускает сжатие в отдельном worker. Worker создаётся на каждое задание и
 * завершается после него: память WASM (сотни МБ) освобождается сразу.
 */
export function compressInWorker(input: Uint8Array, preset: GsPreset): Promise<CompressResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./gs.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ ok: boolean; result?: CompressResult; error?: string }>) => {
      worker.terminate();
      if (event.data.ok && event.data.result) resolve(event.data.result);
      else reject(new Error(event.data.error ?? 'Ошибка сжатия'));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'Сбой движка сжатия'));
    };
    // Копия нужна вызывающему коду (сохранить исходник, если сжатие не помогло).
    const copy = input.slice();
    worker.postMessage({ id: 1, input: copy, preset }, [copy.buffer]);
  });
}
