import { afterEach, describe, expect, it, vi } from 'vitest';
interface Request { id: number; bytes: ArrayBuffer; preset: 'screen' | 'ebook' | 'printer'; }
type Response =
  | { id: number; ok: true; bytes: ArrayBuffer }
  | { id: number; ok: false; error: { message: string; status?: number } };
class MockWorker {
  static instances: MockWorker[] = [];
  onmessage: ((event: MessageEvent<Response>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  request: Request | null = null;
  terminated = false;
  constructor() { MockWorker.instances.push(this); }
  postMessage(request: Request): void { this.request = request; }
  terminate(): void { this.terminated = true; }
  respond(response: Response): void { this.onmessage?.({ data: response } as MessageEvent<Response>); }
}
describe('Ghostscript worker client', () => {
  afterEach(() => { vi.unstubAllGlobals(); MockWorker.instances = []; });
  it('transfers a copy of the input and resolves with the compressed PDF', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { compressPdf } = await import('./compress');
    const input = new Uint8Array([1, 2, 3]);
    const progress = vi.fn();
    const promise = compressPdf(input, 'ebook', progress);
    const worker = MockWorker.instances[0];
    expect(worker.request?.preset).toBe('ebook');
    expect(worker.request?.bytes).toBeInstanceOf(ArrayBuffer);
    expect(input).toEqual(new Uint8Array([1, 2, 3]));
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({ indeterminate: true }));
    const output = new Uint8Array([4, 5, 6]);
    worker.respond({ id: worker.request!.id, ok: true, bytes: output.buffer });
    await expect(promise).resolves.toEqual(output);
    expect(worker.terminated).toBe(true);
  });
  it('terminates the worker when compression is cancelled', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { compressPdf } = await import('./compress');
    const controller = new AbortController();
    const promise = compressPdf(new Uint8Array([1]), 'ebook', undefined, controller.signal);
    const worker = MockWorker.instances[0];
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminated).toBe(true);
  });
  it('rejects a Ghostscript error and terminates the worker', async () => {
    vi.stubGlobal('Worker', MockWorker);
    const { compressPdf } = await import('./compress');
    const promise = compressPdf(new Uint8Array([1]));
    const worker = MockWorker.instances[0];
    worker.respond({ id: worker.request!.id, ok: false, error: { message: 'Ghostscript failed', status: 1 } });
    await expect(promise).rejects.toThrow('кодом 1');
    expect(worker.terminated).toBe(true);
  });
});
