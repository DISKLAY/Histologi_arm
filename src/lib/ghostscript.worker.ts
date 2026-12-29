import { GhostscriptError, runGhostscript } from './ghostscript';
import type { CompressionPreset } from './compress';

interface GhostscriptWorkerRequest {
  id: number;
  bytes: ArrayBuffer;
  preset: CompressionPreset;
}
type GhostscriptWorkerResponse =
  | { id: number; ok: true; bytes: ArrayBuffer }
  | { id: number; ok: false; error: { message: string; status?: number } };
interface WorkerScope {
  addEventListener(type: 'message', listener: (event: MessageEvent<GhostscriptWorkerRequest>) => void): void;
  postMessage(message: GhostscriptWorkerResponse, transfer?: Transferable[]): void;
}
const scope = globalThis as unknown as WorkerScope;

function argsForPreset(preset: CompressionPreset): string[] {
  return [
    '-q', '-dBATCH', '-dNOPAUSE', '-dSAFER', '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.7', `-dPDFSETTINGS=/${preset}`,
    '-dDetectDuplicateImages=true', '-dCompressFonts=true', '-dSubsetFonts=true',
  ];
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  void (async () => {
    const output = await runGhostscript(new Uint8Array(request.bytes), argsForPreset(request.preset));
    const result = output.slice();
    const buffer = result.buffer as ArrayBuffer;
    scope.postMessage({ id: request.id, ok: true, bytes: buffer }, [buffer]);
  })().catch((error: unknown) => {
    scope.postMessage({
      id: request.id,
      ok: false,
      error: {
        message: error instanceof Error ? error.message : String(error),
        ...(error instanceof GhostscriptError && error.status !== undefined ? { status: error.status } : {}),
      },
    });
  });
});
