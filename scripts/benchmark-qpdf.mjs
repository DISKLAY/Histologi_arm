import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { decrypt, encrypt } from '@arshad-shah/qpdf-wasm';

const scriptPath = fileURLToPath(import.meta.url);
const password = 'qpdf-memory-benchmark';

function makePayload(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  let state = 0x12345678;
  for (let index = 0; index < bytes.length; index += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    bytes[index] = state >>> 24;
  }
  return bytes;
}

function mb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

async function runChild(inputPath: string, sizeMB: number): Promise<void> {
  const input = new Uint8Array(await readFile(inputPath));
  if (globalThis.gc) globalThis.gc();
  const rssBefore = process.memoryUsage().rss;
  const started = performance.now();
  const result = await decrypt(input, password);
  const decryptMs = Math.round(performance.now() - started);
  if (!result.bytes.byteLength) throw new Error('QPDF returned an empty PDF.');
  const usage = process.resourceUsage();

  console.log(JSON.stringify({
    sizeMB,
    encryptedPdfMB: mb(input.byteLength),
    outputPdfMB: mb(result.bytes.byteLength),
    decryptMs,
    rssBeforeMB: mb(rssBefore),
    rssAfterMB: mb(process.memoryUsage().rss),
    peakRssMB: mb(usage.maxRSS * 1024),
  }));
}

async function runParent(): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), 'qpdf-wasm-benchmark-'));
  try {
    for (const sizeMB of [2, 5, 10, 20]) {
      const document = await PDFDocument.create();
      document.addPage([612, 792]);
      await document.attach(makePayload(sizeMB * 1024 * 1024), 'payload-' + sizeMB + 'mb.bin', {
        mimeType: 'application/octet-stream',
        description: 'Deterministic incompressible QPDF memory benchmark payload',
      });
      const source = await document.save();
      const encrypted = await encrypt(source, {
        userPassword: password,
        ownerPassword: 'qpdf-owner-password',
      });
      const inputPath = join(directory, 'encrypted-' + sizeMB + 'mb.pdf');
      await writeFile(inputPath, encrypted.bytes);

      const child = spawnSync(
        process.execPath,
        ['--expose-gc', scriptPath, '--child', inputPath, String(sizeMB)],
        { encoding: 'utf8', maxBuffer: 1024 * 1024 },
      );
      if (child.status !== 0) {
        throw new Error('QPDF benchmark failed for ' + sizeMB + ' MB: ' + (child.stderr || child.stdout));
      }
      process.stdout.write(child.stdout);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[2] === '--child') {
  await runChild(process.argv[3], Number(process.argv[4]));
} else {
  await runParent();
}
