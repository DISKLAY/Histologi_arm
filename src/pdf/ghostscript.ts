/**
 * Сжатие PDF через Ghostscript (pdfwrite, PDFSETTINGS).
 * Сама загрузка WASM вынесена наружу (factory): в браузере это worker, в тестах — Node.
 */
export type GsPreset = 'screen' | 'ebook' | 'printer';

export const GS_PRESETS: Record<GsPreset, { label: string; description: string }> = {
  screen: { label: 'Максимальное сжатие', description: 'Изображения около 72 dpi. Для экрана, файл меньше всего.' },
  ebook: { label: 'Баланс', description: 'Изображения около 150 dpi. Подходит для чтения и отправки.' },
  printer: { label: 'Хорошее качество', description: 'Изображения около 300 dpi. Для печати, сжатие умеренное.' },
};

export interface GsRuntime {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
  };
  callMain(args: string[]): number;
}

export type GsFactory = () => Promise<GsRuntime>;

export interface CompressResult {
  output: Uint8Array;
  inputSize: number;
  outputSize: number;
  /** false — сжатие не уменьшило файл; вызывающий код может сохранить исходник. */
  smaller: boolean;
}

/** Ghostscript принимает любой вход (даже не PDF), поэтому сигнатуру проверяем сами. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const head = String.fromCharCode(...bytes.subarray(0, 1024));
  return head.includes('%PDF-');
}

export async function compressWithGs(
  input: Uint8Array,
  preset: GsPreset,
  factory: GsFactory,
): Promise<CompressResult> {
  if (input.length === 0) throw new Error('Файл пустой');
  if (!looksLikePdf(input)) {
    throw new Error('Не удалось сжать файл. Возможно, он повреждён или защищён паролем.');
  }
  const gs = await factory();
  gs.FS.writeFile('/in.pdf', input);
  const code = gs.callMain([
    '-dNOPAUSE',
    '-dBATCH',
    '-dQUIET',
    '-dSAFER',
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.5',
    `-dPDFSETTINGS=/${preset}`,
    '-sOutputFile=/out.pdf',
    '/in.pdf',
  ]);
  if (code !== 0) {
    throw new Error('Не удалось сжать файл. Возможно, он повреждён или защищён паролем.');
  }
  const output = gs.FS.readFile('/out.pdf');
  // Ghostscript может завершиться с кодом 0 и пустым выводом на битом входе.
  if (output.length < 5 || String.fromCharCode(...output.subarray(0, 5)) !== '%PDF-') {
    throw new Error('Не удалось сжать файл. Возможно, он повреждён или защищён паролем.');
  }
  return {
    output,
    inputSize: input.length,
    outputSize: output.length,
    smaller: output.length < input.length,
  };
}
