import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { compressWithGs, type GsFactory, type GsRuntime } from '../src/pdf/ghostscript';
import { countPages } from '../src/pdf/pdf';

const require = createRequire(import.meta.url);
const wasmPath = resolve(fileURLToPath(new URL('..', import.meta.url)), 'node_modules/@jspawn/ghostscript-wasm/gs.wasm');

// В Node используем ту же сборку Emscripten, но загружаем WASM из байтов (как в worker).
const nodeFactory: GsFactory = async () => {
  const createGs = require('@jspawn/ghostscript-wasm/gs.js') as (o: Record<string, unknown>) => Promise<GsRuntime>;
  const bytes = readFileSync(wasmPath);
  const module = await WebAssembly.compile(bytes);
  return createGs({
    print: () => undefined,
    printErr: () => undefined,
    noInitialRun: true,
    instantiateWasm: (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => {
      WebAssembly.instantiate(module, imports).then((instance) => done(instance, module));
      return {};
    },
  });
};

async function textPdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i += 1) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Page ${i + 1}`, { x: 50, y: 780, size: 18, font });
  }
  return doc.save();
}

describe('compressWithGs (Ghostscript WASM)', () => {
  it('сохраняет число страниц и возвращает PDF', async () => {
    const input = await textPdf(3);
    const result = await compressWithGs(input, 'ebook', nodeFactory);
    expect(await countPages(result.output)).toBe(3);
    expect(new TextDecoder().decode(result.output.subarray(0, 5))).toBe('%PDF-');
    expect(result.inputSize).toBe(input.length);
    expect(result.outputSize).toBe(result.output.length);
  }, 120_000);

  it('повреждённый вход даёт понятную ошибку', async () => {
    await expect(compressWithGs(new Uint8Array([1, 2, 3, 4]), 'screen', nodeFactory)).rejects.toThrow(
      'Не удалось сжать файл',
    );
  }, 120_000);

  it('пустой файл отклоняется до запуска движка', async () => {
    await expect(compressWithGs(new Uint8Array(), 'screen', nodeFactory)).rejects.toThrow('Файл пустой');
  });
});

describe('looksLikePdf', () => {
  it('узнаёт сигнатуру PDF и отклоняет остальное', async () => {
    const { looksLikePdf } = await import('../src/pdf/ghostscript');
    expect(looksLikePdf(new TextEncoder().encode('%PDF-1.7\n'))).toBe(true);
    expect(looksLikePdf(new TextEncoder().encode('garbage %PDF-1.4'))).toBe(true);
    expect(looksLikePdf(new Uint8Array([1, 2, 3, 4]))).toBe(false);
    expect(looksLikePdf(new TextEncoder().encode('%!PS-Adobe-3.0'))).toBe(false);
  });
});
