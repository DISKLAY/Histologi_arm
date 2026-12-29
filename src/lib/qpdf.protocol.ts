export interface QpdfDecryptionResult { bytes: ArrayBuffer; warnings: string[]; }
export interface QpdfSecurityInspection { encrypted: boolean; needsPassword: boolean; pageCount: number | null; }
export type QpdfErrorCode =
  | 'WRONG_PASSWORD' | 'UNSUPPORTED_ENCRYPTION' | 'CORRUPT_PDF'
  | 'QPDF_ERROR' | 'WASM_ERROR' | 'FILE_TOO_LARGE';
export type QpdfWorkerRequest =
  | { id: number; action: 'decrypt'; bytes: ArrayBuffer; password: string }
  | { id: number; action: 'inspect'; bytes: ArrayBuffer };
export type QpdfWorkerResponse =
  | { id: number; action: 'decrypt'; ok: true; result: QpdfDecryptionResult }
  | { id: number; action: 'inspect'; ok: true; result: QpdfSecurityInspection }
  | { id: number; ok: false; error: { code: QpdfErrorCode; message: string } };
