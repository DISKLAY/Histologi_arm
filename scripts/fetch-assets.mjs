#!/usr/bin/env node
/**
 * Подготовка офлайн-ассетов OCR: копирует языковые данные и ядро Tesseract из
 * установленных npm-пакетов в public/ocr/ и проверяет SHA-256 каждого файла.
 * Версии зафиксированы в package-lock.json; хеши — здесь. Запуск: npm run fetch-assets.
 * Папка public/ocr/ не хранится в git (см. .gitignore).
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'ocr');

const ASSETS = [
  {
    from: 'node_modules/@tesseract.js-data/rus/4.0.0_best_int/rus.traineddata.gz',
    to: 'lang/4.0.0_best_int/rus.traineddata.gz',
    sha256: 'f51f5edc992249ff9b70a227b22f242dfa47b2b1bbc7ae0ea74908640c101f6a',
  },
  {
    from: 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
    to: 'lang/4.0.0_best_int/eng.traineddata.gz',
    sha256: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91',
  },
  {
    from: 'node_modules/tesseract.js/dist/worker.min.js',
    to: 'worker.min.js',
    sha256: '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d',
  },
  // .wasm.js содержат WASM внутри (base64), отдельный .wasm не нужен.
  {
    from: 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
    to: 'core/tesseract-core-lstm.wasm.js',
    sha256: 'eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680',
  },
  {
    from: 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
    to: 'core/tesseract-core-simd-lstm.wasm.js',
    sha256: 'c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38',
  },
  {
    from: 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    to: 'core/tesseract-core-relaxedsimd-lstm.wasm.js',
    sha256: '861a536cf9ef8e63cb644d57bab39c388f37f7d6b6f60024b741c5f6b39a59b3',
  },
];

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

let failed = false;
for (const asset of ASSETS) {
  const source = join(root, asset.from);
  if (!existsSync(source)) {
    console.error(`Нет файла ${asset.from}. Выполните npm install.`);
    failed = true;
    continue;
  }
  const actual = sha256(source);
  if (actual !== asset.sha256) {
    console.error(`SHA-256 не совпадает для ${asset.from}\n  ожидали ${asset.sha256}\n  получили ${actual}`);
    failed = true;
    continue;
  }
  const target = join(outDir, asset.to);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  const size = (statSync(target).size / 1024 / 1024).toFixed(2);
  console.log(`ok  ${asset.to} (${size} МБ)`);
}

if (failed) {
  console.error('Ассеты не подготовлены.');
  process.exit(1);
}
console.log(`Готово: ${ASSETS.length} файлов в public/ocr/`);
