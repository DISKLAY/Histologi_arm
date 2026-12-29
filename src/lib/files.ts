export interface ResultFile {
  name: string;
  bytes: Uint8Array;
  mime: string;
  text?: string;
  note?: string;
  originalSize?: number;
}

export interface OperationProgress {
  phase: string;
  progress: number;
  page?: number;
  totalPages?: number;
  indeterminate?: boolean;
}

export type ProgressCallback = (progress: OperationProgress) => void;

export function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '—';
  if (value < 1024) return `${value} Б`;
  const units = ['КБ', 'МБ', 'ГБ'];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const digits = size >= 100 ? 0 : size >= 10 ? 1 : 2;
  return `${size.toLocaleString('ru-RU', { maximumFractionDigits: digits })} ${units[unit]}`;
}

export function fileBaseName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').trim();
  return (base || 'document').replace(/[\\/:*?"<>|]+/g, '-');
}

export async function fileToBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export function downloadResult(result: ResultFile): void {
  const buffer = new ArrayBuffer(result.bytes.byteLength);
  new Uint8Array(buffer).set(result.bytes);
  const blob = new Blob([buffer], { type: result.mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function zipFiles(files: Array<{ name: string; bytes: Uint8Array }>): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const file of files) zip.file(file.name, file.bytes);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export function resultName(base: string, suffix: string, extension = 'pdf'): string {
  return `${fileBaseName(base)}-${suffix}.${extension}`;
}
