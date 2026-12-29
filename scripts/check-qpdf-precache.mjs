import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const assetsDirectory = join(process.cwd(), 'dist', 'assets');
const assetNames = await readdir(assetsDirectory);
const qpdfWasmAssets = assetNames.filter((name) => /qpdf/i.test(name) && name.endsWith('.wasm'));

if (!qpdfWasmAssets.length) {
  throw new Error('QPDF WASM asset was not emitted into dist/assets.');
}

const serviceWorker = await readFile(join(process.cwd(), 'dist', 'sw.js'), 'utf8');
const missing = qpdfWasmAssets.filter((name) => !serviceWorker.includes(name));

if (missing.length) {
  throw new Error('QPDF WASM assets are missing from the Workbox precache: ' + missing.join(', '));
}

console.log('QPDF WASM assets are included in the PWA precache: ' + qpdfWasmAssets.join(', '));
