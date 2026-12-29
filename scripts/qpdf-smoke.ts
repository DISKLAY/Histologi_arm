import { decryptWithQpdf } from '../src/lib/qpdf';
import { inspectPdfDocument } from '../src/lib/pdf';

const result = document.getElementById('result');
try {
  const response = await fetch('/qpdf-smoke-input.pdf');
  if (!response.ok) throw new Error('Could not load encrypted PDF fixture.');
  const input = new Uint8Array(await response.arrayBuffer());
  const output = await decryptWithQpdf(input, 'browser-qpdf-password');
  if (!output.bytes.byteLength) throw new Error('QPDF returned an empty PDF.');
  const signatureResponse = await fetch('/qpdf-signature-smoke.pdf');
  if (!signatureResponse.ok) throw new Error('Could not load signature PDF fixture.');
  const signatureBytes = new Uint8Array(await signatureResponse.arrayBuffer());
  const signatureInspection = await inspectPdfDocument(signatureBytes, 'signature-smoke-password');
  if (signatureInspection.signatureFieldCount !== 1) {
    throw new Error('PDF.js did not detect the expected signature field: ' + signatureInspection.signatureFieldCount);
  }
  if (result) result.textContent = 'PASS: ' + output.bytes.byteLength + ' bytes; signature fields: ' + signatureInspection.signatureFieldCount;
  document.documentElement.dataset.qpdfSmoke = 'pass';
} catch (error) {
  if (result) result.textContent = 'FAIL: ' + (error instanceof Error ? error.message : String(error));
  document.documentElement.dataset.qpdfSmoke = 'fail';
}
