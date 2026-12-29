import { GhostscriptError, runGhostscript } from './ghostscript';
import type { ProgressCallback } from './files';

export type CompressionPreset = 'screen' | 'ebook' | 'printer';

export async function compressPdf(
  bytes: Uint8Array,
  preset: CompressionPreset = 'ebook',
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.({ phase: 'Загружаем Ghostscript WASM', progress: 0.08 });
  onProgress?.({ phase: 'Сжимаем PDF на устройстве', progress: 0.35 });
  try {
    const output = await runGhostscript(bytes, [
      '-q',
      '-dBATCH',
      '-dNOPAUSE',
      '-dSAFER',
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.7',
      `-dPDFSETTINGS=/${preset}`,
      '-dDetectDuplicateImages=true',
      '-dCompressFonts=true',
      '-dSubsetFonts=true',
    ]);
    onProgress?.({ phase: 'Сжатие завершено', progress: 1 });
    return output;
  } catch (error) {
    if (error instanceof GhostscriptError && error.status !== undefined) {
      throw new Error(`Ghostscript завершился с кодом ${error.status}. Проверьте PDF и попробуйте другой режим.`);
    }
    throw error;
  }
}
