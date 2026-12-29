export interface QpdfInspection {
  encrypted: boolean;
  needsPassword: boolean;
  pdfVersion: string;
  pageCount: number | null;
  warnings: string[];
  stdout: string;
  stderr: string;
}

export interface QpdfDecryptionResult {
  bytes: ArrayBuffer;
  pageCount: number;
  warnings: string[];
}

export type QpdfErrorCode =
  | 'WRONG_PASSWORD'
  | 'UNSUPPORTED_ENCRYPTION'
  | 'CORRUPT_PDF'
  | 'QPDF_ERROR'
  | 'WASM_ERROR';

export type QpdfWorkerRequest =
  | { id: number; action: 'inspect'; bytes: ArrayBuffer; password?: string }
  | { id: number; action: 'decrypt'; bytes: ArrayBuffer; password: string };

export type QpdfWorkerResponse =
  | { id: number; ok: true; result: QpdfInspection | QpdfDecryptionResult }
  | { id: number; ok: false; error: { code: QpdfErrorCode; message: string } };
