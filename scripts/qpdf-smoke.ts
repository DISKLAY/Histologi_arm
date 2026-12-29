import { decryptWithQpdf } from '../src/lib/qpdf';

const result = document.getElementById('result');
try {
  const response = await fetch('/qpdf-smoke-input.pdf');
  if (!response.ok) throw new Error('Could not load encrypted PDF fixture.');
  const input = new Uint8Array(await response.arrayBuffer());
  const output = await decryptWithQpdf(input, 'browser-qpdf-password');
  if (!output.bytes.byteLength) throw new Error('QPDF returned an empty PDF.');
  if (result) result.textContent = 'PASS: ' + output.bytes.byteLength + ' bytes';
  document.documentElement.dataset.qpdfSmoke = 'pass';
} catch (error) {
  if (result) result.textContent = 'FAIL: ' + (error instanceof Error ? error.message : String(error));
  document.documentElement.dataset.qpdfSmoke = 'fail';
}
