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

  it('transfers a copy of the input and returns inspection data', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const input = new Uint8Array([1, 2, 3]);
    const { inspectWithQpdf } = await import('./qpdf');
    const promise = inspectWithQpdf(input, 'secret');
    const worker = MockWorker.instances[0];
    expect(worker.request?.action).toBe('inspect');
    expect(worker.request?.password).toBe('secret');
    expect(worker.request?.bytes).toBeInstanceOf(ArrayBuffer);
    expect(input).toEqual(new Uint8Array([1, 2, 3]));

    worker.respond({
      id: worker.request!.id,
      ok: true,
      result: {
        encrypted: true,
        needsPassword: false,
        pdfVersion: '1.7',
        pageCount: 1,
        warnings: [],
        stdout: '',
        stderr: '',
      },
    });
    await expect(promise).resolves.toMatchObject({ encrypted: true, pageCount: 1 });
    expect(worker.terminated).toBe(true);
  });

  it('terminates the worker when the request is aborted', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const controller = new AbortController();
    const { inspectWithQpdf } = await import('./qpdf');
    const promise = inspectWithQpdf(new Uint8Array([1]), undefined, controller.signal);
    const worker = MockWorker.instances[0];
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminated).toBe(true);
  });
});
