import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const offlineDir = join(root, 'public', 'offline');
const licensesDir = join(root, 'public', 'licenses');

const copies = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'tesseract/worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract/core/tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract/core/tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/rus/4.0.0_best_int/rus.traineddata.gz', 'tesseract/lang/rus.traineddata.gz'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'tesseract/lang/eng.traineddata.gz'],
  ['node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'pdfjs/pdf.worker.min.mjs'],
];

const licenseCopies = [
  ['node_modules/@okathira/ghostpdl-wasm/LICENSE', 'ghostpdl-LICENSE.txt'],
  ['node_modules/@arshad-shah/qpdf-wasm/LICENSE', 'qpdf-wasm-LICENSE.txt'],
  ['node_modules/@arshad-shah/qpdf-wasm/THIRD_PARTY_LICENSES', 'qpdf-third-party-notices.txt'],
  ['node_modules/tesseract.js/LICENSE.md', 'tesseract.js-LICENSE.txt'],
  ['node_modules/tesseract.js-core/LICENSE', 'tesseract.js-core-LICENSE.txt'],
  ['node_modules/pdfjs-dist/LICENSE', 'pdfjs-dist-LICENSE.txt'],
  ['node_modules/pdf-lib/LICENSE.md', 'pdf-lib-LICENSE.txt'],
  ['node_modules/@fontsource/pt-sans/LICENSE', 'pt-sans-LICENSE.txt'],
  ['node_modules/@fontsource/pt-serif/LICENSE', 'pt-serif-LICENSE.txt'],
  ['node_modules/@capacitor/core/LICENSE', 'capacitor-core-LICENSE.txt'],
  ['node_modules/@capacitor/android/LICENSE', 'capacitor-android-LICENSE.txt'],
  ['third_party/ghostpdl-wasm/SOURCE_MANIFEST.md', 'ghostpdl-source.md'],
  ['THIRD_PARTY_NOTICES.md', 'notices.md'],
];

async function copy(relativeSource, relativeDestination, destinationRoot = offlineDir) {
  const source = join(root, relativeSource);
  const destination = join(destinationRoot, relativeDestination);
  try {
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(source, destination);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new Error(`Отсутствует ${relativeSource}. Запустите npm install и повторите подготовку ресурсов.`);
    }
    throw error;
  }
}

await Promise.all(copies.map(([source, destination]) => copy(source, destination)));
await Promise.all([
  cp(join(root, 'node_modules/pdfjs-dist/standard_fonts'), join(offlineDir, 'pdfjs/standard_fonts'), { recursive: true }),
  cp(join(root, 'node_modules/pdfjs-dist/cmaps'), join(offlineDir, 'pdfjs/cmaps'), { recursive: true }),
]);
await Promise.all(licenseCopies.map(([source, destination]) => copy(source, destination, licensesDir)));

const packageVersions = {};
for (const name of [
  '@okathira/ghostpdl-wasm',
  '@arshad-shah/qpdf-wasm',
  '@tesseract.js-data/eng',
  '@tesseract.js-data/rus',
  'pdf-lib',
  'pdfjs-dist',
  'tesseract.js',
  'tesseract.js-core',
]) {
  const manifest = JSON.parse(await readFile(join(root, 'node_modules', name, 'package.json'), 'utf8'));
  packageVersions[name] = manifest.version;
}

await writeFile(
  join(offlineDir, 'manifest.json'),
  `${JSON.stringify({ generatedFrom: 'npm dependencies', packageVersions }, null, 2)}\n`,
);

console.log(`Офлайн-ресурсы готовы: ${copies.length} файлов в public/offline.`);
