export interface QpdfDecryptionResult {
  bytes: ArrayBuffer;
  warnings: string[];
}

export type QpdfErrorCode =
  | 'WRONG_PASSWORD'
  | 'UNSUPPORTED_ENCRYPTION'
  | 'CORRUPT_PDF'
  | 'QPDF_ERROR'
  | 'WASM_ERROR'
  | 'FILE_TOO_LARGE';

export interface QpdfWorkerRequest {
  id: number;
  action: 'decrypt';
  bytes: ArrayBuffer;
  password: string;
}

export type QpdfWorkerResponse =
  | { id: number; ok: true; result: QpdfDecryptionResult }
  | { id: number; ok: false; error: { code: QpdfErrorCode; message: string } };
