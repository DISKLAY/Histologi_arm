import ghostscriptWasmUrl from '@okathira/ghostpdl-wasm/gs.wasm?url';
import type { ProgressCallback } from './files';

export type CompressionPreset = 'screen' | 'ebook' | 'printer';

interface GhostscriptModule {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
  };
  callMain(args: string[]): number;
}

async function loadGhostscript(): Promise<GhostscriptModule> {
  const wasmUrl = ghostscriptWasmUrl;
  const [{ default: loadGhostscript }, response] = await Promise.all([
    import('@okathira/ghostpdl-wasm'),
    fetch(wasmUrl),
  ]);
  if (!response.ok) throw new Error('Не удалось загрузить локальный Ghostscript WASM.');
  const wasmBinary = await response.arrayBuffer();
  return loadGhostscript({ wasmBinary }) as Promise<GhostscriptModule>;
}

export async function compressPdf(
  bytes: Uint8Array,
  preset: CompressionPreset = 'ebook',
  onProgress?: ProgressCallback,
): Promise<Uint8Array> {
  onProgress?.({ phase: 'Загружаем Ghostscript WASM', progress: 0.08 });
  const ghostscript = await loadGhostscript();
  onProgress?.({ phase: 'Сжимаем PDF на устройстве', progress: 0.35 });
  ghostscript.FS.writeFile('input.pdf', bytes);
  let status: number;
  try {
    status = ghostscript.callMain([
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
      '-sOutputFile=output.pdf',
      'input.pdf',
    ]);
  } catch (error) {
    throw new Error(`Ghostscript не смог обработать документ: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (status !== 0) throw new Error(`Ghostscript завершился с кодом ${status}. Проверьте PDF и попробуйте другой режим.`);
  const output = ghostscript.FS.readFile('output.pdf');
  if (!output?.length) throw new Error('Ghostscript не вернул сжатый PDF.');
  onProgress?.({ phase: 'Сжатие завершено', progress: 1 });
  return output;
}
