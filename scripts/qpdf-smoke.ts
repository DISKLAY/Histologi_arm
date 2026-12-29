import { decryptPdf, inspectPdfDocument } from '../src/lib/pdf';
import { compressPdf } from '../src/lib/compress';

const result = document.getElementById('result');
try {
  const response = await fetch('/qpdf-smoke-input.pdf');
  if (!response.ok) throw new Error('Could not load encrypted PDF fixture.');
  const input = new Uint8Array(await response.arrayBuffer());
  const output = await decryptPdf(input, 'browser-qpdf-password');
  if (!output.byteLength) throw new Error('QPDF returned an empty PDF.');
  const signatureResponse = await fetch('/qpdf-signature-smoke.pdf');
  if (!signatureResponse.ok) throw new Error('Could not load signature PDF fixture.');
  const signatureBytes = new Uint8Array(await signatureResponse.arrayBuffer());
  const signatureInspection = await inspectPdfDocument(signatureBytes, 'signature-smoke-password');
  if (signatureInspection.signatureFieldCount !== 1) {
    throw new Error('PDF.js did not detect the expected signature field: ' + signatureInspection.signatureFieldCount);
  }
  const compressionResponse = await fetch('/ghostscript-smoke-input.pdf');
  if (!compressionResponse.ok) throw new Error('Could not load Ghostscript PDF fixture.');
  const compressionInput = new Uint8Array(await compressionResponse.arrayBuffer());
  const compressed = await compressPdf(compressionInput, 'ebook');
  const compressedInspection = await inspectPdfDocument(compressed);
  if (compressedInspection.pageCount !== 1) {
    throw new Error('Ghostscript Worker returned an unexpected page count: ' + compressedInspection.pageCount);
  }
  if (result) result.textContent = 'PASS: QPDF ' + output.byteLength + ' bytes; Ghostscript ' + compressed.byteLength + ' bytes; signature fields: ' + signatureInspection.signatureFieldCount;
  document.documentElement.dataset.qpdfSmoke = 'pass';
} catch (error) {
  if (result) result.textContent = 'FAIL: ' + (error instanceof Error ? error.message : String(error));
  document.documentElement.dataset.qpdfSmoke = 'fail';
}
