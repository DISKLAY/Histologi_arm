import { configure, decrypt, inspect } from '@arshad-shah/qpdf-wasm';
import wasmUrl from '@arshad-shah/qpdf-wasm/qpdf.wasm?url';
import type {
  QpdfErrorCode,
  QpdfWorkerRequest,
  QpdfWorkerResponse,
} from './qpdf.protocol';

configure({ wasmUrl });

interface WorkerScope {
  addEventListener(type: 'message', listener: (event: MessageEvent<QpdfWorkerRequest>) => void): void;
  postMessage(message: QpdfWorkerResponse, transfer?: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;

function classifyError(error: unknown): QpdfErrorCode {
  const value = error && typeof error === 'object' ? error as {
    code?: string;
    result?: { stderr?: string };
  } : {};
  const message = error instanceof Error ? error.message : String(error);
  const details = [message, value.result?.stderr ?? ''].join('\n');

  if (value.code === 'WRONG_PASSWORD' || /invalid password|incorrect password|wrong password/i.test(details)) {
    return 'WRONG_PASSWORD';
  }
  if (/unsupported.*(encryption|security)|security handler.*(unsupported|not supported)|revision\s*7|\bR7\b/i.test(details)) {
    return 'UNSUPPORTED_ENCRYPTION';
  }
  if (/damaged|corrupt|not a PDF|unable to find trailer|can't find startxref|unexpected end of file/i.test(details)) {
    return 'CORRUPT_PDF';
  }
  if (value.code === 'WASM_ERROR') return 'WASM_ERROR';
  return 'QPDF_ERROR';
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const value = error && typeof error === 'object' ? error as { result?: { stderr?: string } } : {};
  const stderr = value.result?.stderr?.trim();
  return stderr && !message.includes(stderr) ? message + ': ' + stderr : message;
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  void (async () => {
    if (request.action === 'inspect') {
      const inspection = await inspect(new Uint8Array(request.bytes));
      scope.postMessage({ id: request.id, action: 'inspect', ok: true, result: inspection });
      return;
    }
    const decrypted = await decrypt(new Uint8Array(request.bytes), request.password);
    const output = decrypted.bytes.slice();
    const outputBuffer = output.buffer as ArrayBuffer;
    scope.postMessage({
      id: request.id,
      action: 'decrypt',
      ok: true,
      result: {
        bytes: outputBuffer,
        warnings: decrypted.warnings,
      },
    }, [outputBuffer]);
  })().catch((error: unknown) => {
    scope.postMessage({
      id: request.id,
      ok: false,
      error: {
        code: classifyError(error),
        message: errorMessage(error),
      },
    });
  });
});
