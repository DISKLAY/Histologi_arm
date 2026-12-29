import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QpdfWorkerRequest, QpdfWorkerResponse } from './qpdf.protocol';

class MockWorker {
  static instances: MockWorker[] = [];
  onmessage: ((event: MessageEvent<QpdfWorkerResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  request: QpdfWorkerRequest | null = null;
  terminated = false;

  constructor() {
    MockWorker.instances.push(this);
  }

  postMessage(request: QpdfWorkerRequest): void {
    this.request = request;
  }

  terminate(): void {
    this.terminated = true;
  }

  respond(response: QpdfWorkerResponse): void {
    this.onmessage?.({ data: response } as MessageEvent<QpdfWorkerResponse>);
  }
}

describe('QPDF worker client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    MockWorker.instances = [];
  });

  it('transfers a copy of the input and returns decrypted bytes', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { decryptWithQpdf } = await import('./qpdf');
    const input = new Uint8Array([1, 2, 3]);
    const promise = decryptWithQpdf(input, 'secret');
    const worker = MockWorker.instances[0];

    expect(worker.request?.action).toBe('decrypt');
    expect(worker.request?.password).toBe('secret');
    expect(worker.request?.bytes).toBeInstanceOf(ArrayBuffer);
    expect(input).toEqual(new Uint8Array([1, 2, 3]));

    const output = new Uint8Array([4, 5, 6]);
    worker.respond({
      id: worker.request!.id,
      ok: true,
      result: { bytes: output.buffer, warnings: [] },
    });
    await expect(promise).resolves.toMatchObject({ bytes: new Uint8Array([4, 5, 6]), warnings: [] });
    expect(worker.terminated).toBe(true);
  });

  it('terminates the worker when the request is aborted', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { decryptWithQpdf } = await import('./qpdf');
    const controller = new AbortController();
    const promise = decryptWithQpdf(new Uint8Array([1]), 'secret', controller.signal);
    const worker = MockWorker.instances[0];

    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminated).toBe(true);
  });

  it('rejects an oversized encrypted PDF before creating a Worker', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { assertQpdfInputSize, QPDF_MAX_INPUT_BYTES, decryptWithQpdf } = await import('./qpdf');
    const input = new Uint8Array(QPDF_MAX_INPUT_BYTES + 1);

    expect(() => assertQpdfInputSize(input)).toThrow('лимит 10 МБ');
    await expect(decryptWithQpdf(input, 'secret')).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
    });
    expect(MockWorker.instances).toHaveLength(0);
  });

});
