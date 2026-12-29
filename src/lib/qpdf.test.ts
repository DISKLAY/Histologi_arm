import { describe, expect, it } from 'vitest';
import { degrees, PDFDict, PDFDocument, PDFName, PDFNumber, PDFString } from 'pdf-lib';
import { check, decrypt, encrypt, inspect, run } from '@arshad-shah/qpdf-wasm';

async function makePdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.setTitle('QPDF integration fixture');
  return document.save();
}

async function encryptWithLegacyAlgorithm(
  source: Uint8Array,
  bits: '40' | '128',
  useAes: 'y' | 'n',
): Promise<Uint8Array> {
  const args = [
    '--allow-weak-crypto',
    '--encrypt',
    '--user-password=legacy-user',
    '--owner-password=legacy-owner',
    '--bits=' + bits,
  ];
  if (bits === '128') args.push('--use-aes=' + useAes);
  args.push('--', 'input.pdf', 'output.pdf');
  const result = await run(args, { 'input.pdf': source });

  const output = result.files['output.pdf'];
  if (!output) {
    throw new Error('QPDF did not produce the encrypted ' + bits + '-bit fixture: ' + result.stderr);
  }
  return output;
}

describe('QPDF WASM integration', () => {
  it('inspects, decrypts and structurally checks an AES-256 PDF', async () => {
    const source = await makePdf();
    const encrypted = await encrypt(source, {
      userPassword: 'пароль-🔐',
      ownerPassword: 'owner-password',
    });

    const locked = await inspect(encrypted.bytes);
    expect(locked.encrypted).toBe(true);
    expect(locked.needsPassword).toBe(true);

    const opened = await inspect(encrypted.bytes, 'пароль-🔐');
    expect(opened.needsPassword).toBe(false);
    expect(opened.pageCount).toBe(1);

    const plain = await decrypt(encrypted.bytes, 'пароль-🔐');
    expect(plain.warnings).toEqual([]);
    expect(plain.bytes.length).toBeGreaterThan(0);
    await expect(check(plain.bytes)).resolves.toBeDefined();

    const after = await inspect(plain.bytes);
    expect(after.encrypted).toBe(false);
    expect(after.pageCount).toBe(1);
  });

  it.each([
    { label: 'RC4-40', bits: '40' as const, aes: 'n' as const },
    { label: 'RC4-128', bits: '128' as const, aes: 'n' as const },
    { label: 'AES-128', bits: '128' as const, aes: 'y' as const },
  ])('decrypts $label PDFs', async ({ bits, aes }) => {
    const encrypted = await encryptWithLegacyAlgorithm(await makePdf(), bits, aes);
    const inspection = await inspect(encrypted, 'legacy-user');
    expect(inspection.encrypted).toBe(true);
    expect(inspection.needsPassword).toBe(false);

    const plain = await decrypt(encrypted, 'legacy-user');
    expect(plain.warnings).toEqual([]);
    expect((await inspect(plain.bytes)).encrypted).toBe(false);
    expect((await inspect(plain.bytes)).pageCount).toBe(1);
  });

  it('preserves page rotations, AcroForm values and core metadata', async () => {
    const document = await PDFDocument.create();
    const pages = [0, 90, 180, 270].map((angle) => {
      const page = document.addPage([300, 400]);
      page.setRotation(degrees(angle));
      return page;
    });

    const form = document.getForm();
    const textField = form.createTextField('qa_field');
    textField.setText('Keep this value');
    textField.addToPage(pages[0], { x: 20, y: 20, width: 160, height: 24 });

    const checkbox = form.createCheckBox('qa_checkbox');
    checkbox.check();
    checkbox.addToPage(pages[0], { x: 20, y: 55, width: 18, height: 18 });

    const dropdown = form.createDropdown('qa_dropdown');
    dropdown.addOptions(['A', 'B']);
    dropdown.select('B');
    dropdown.addToPage(pages[0], { x: 20, y: 90, width: 120, height: 24 });

    document.setTitle('Fidelity fixture');
    document.setAuthor('QPDF test');
    document.setSubject('Rotation and AcroForm preservation');
    document.catalog.set(PDFName.of('CustomQA'), PDFString.of('custom-value'));

    const linkAction = document.context.obj({
      S: PDFName.of('URI'),
      URI: PDFString.of('https://example.com/qpdf-fidelity'),
    });
    const linkAnnotation = document.context.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of('Link'),
      Rect: [10, 130, 180, 155],
      Border: [0, 0, 0],
      A: linkAction,
    });
    pages[0].node.addAnnot(document.context.register(linkAnnotation));

    const outlineRef = document.context.register(document.context.obj({
      Type: PDFName.of('Outlines'),
      Count: PDFNumber.of(1),
    }));
    const outlineItemRef = document.context.register(document.context.obj({
      Title: PDFString.of('QA bookmark'),
      Parent: outlineRef,
      Dest: document.context.obj([pages[0].ref, PDFName.of('Fit')]),
    }));
    const outlineDictionary = document.context.lookup(outlineRef, PDFDict);
    outlineDictionary.set(PDFName.of('First'), outlineItemRef);
    outlineDictionary.set(PDFName.of('Last'), outlineItemRef);
    document.catalog.set(PDFName.of('Outlines'), outlineRef);
    await document.attach(new TextEncoder().encode('attachment-content'), 'qa-attachment.txt', {
      mimeType: 'text/plain',
      description: 'QPDF attachment preservation fixture',
    });

    const encrypted = await encrypt(await document.save(), {
      userPassword: 'fidelity-password',
      ownerPassword: 'fidelity-owner',
    });
    const decrypted = await decrypt(encrypted.bytes, 'fidelity-password');
    expect(decrypted.warnings).toEqual([]);
    const restored = await PDFDocument.load(decrypted.bytes);

    expect(restored.getPageCount()).toBe(4);
    expect(restored.getPages().map((page) => page.getRotation().angle)).toEqual([0, 90, 180, 270]);
    expect(restored.getTitle()).toBe('Fidelity fixture');
    expect(restored.getAuthor()).toBe('QPDF test');
    expect(restored.getSubject()).toBe('Rotation and AcroForm preservation');
    expect(restored.catalog.lookup(PDFName.of('CustomQA'), PDFString)?.decodeText()).toBe('custom-value');

    const restoredOutlines = restored.catalog.lookup(PDFName.of('Outlines'), PDFDict);
    const restoredFirstOutline = restoredOutlines?.lookup(PDFName.of('First'), PDFDict);
    expect(restoredFirstOutline?.lookup(PDFName.of('Title'), PDFString)?.decodeText()).toBe('QA bookmark');

    const restoredAnnotations = restored.getPages()[0].node.Annots();
    expect(restoredAnnotations?.size()).toBeGreaterThan(1);
    const restoredLink = restoredAnnotations
      ? Array.from(
          { length: restoredAnnotations.size() },
          (_, index) => restoredAnnotations.lookup(index, PDFDict),
        ).find((annotation) => annotation?.lookup(PDFName.of('Subtype'))?.toString() === '/Link')
      : undefined;
    expect(restoredLink).toBeDefined();
    const restoredLinkAction = restoredLink?.lookup(PDFName.of('A'), PDFDict);
    expect(restoredLinkAction?.lookup(PDFName.of('URI'), PDFString)?.decodeText()).toBe('https://example.com/qpdf-fidelity');

    const attachments = await run(['--list-attachments', 'output.pdf'], { 'output.pdf': decrypted.bytes });
    expect(attachments.stdout).toContain('qa-attachment.txt');

    const restoredForm = restored.getForm();
    expect(restoredForm.getTextField('qa_field').getText()).toBe('Keep this value');
    expect(restoredForm.getCheckBox('qa_checkbox').isChecked()).toBe(true);
    expect(restoredForm.getDropdown('qa_dropdown').getSelected()).toEqual(['B']);
  });

  it('rejects a wrong password with a typed error', async () => {
    const encrypted = await encrypt(await makePdf(), {
      userPassword: 'correct-password',
      ownerPassword: 'owner-password',
    });

    await expect(decrypt(encrypted.bytes, 'wrong-password')).rejects.toMatchObject({
      code: 'WRONG_PASSWORD',
    });
  });

  it('supports an empty user password when the owner password is set', async () => {
    const encrypted = await encrypt(await makePdf(), {
      userPassword: '',
      ownerPassword: 'owner-password',
    });

    const inspection = await inspect(encrypted.bytes);
    expect(inspection.encrypted).toBe(true);
    expect(inspection.needsPassword).toBe(false);

    const plain = await decrypt(encrypted.bytes, '');
    expect(plain.warnings).toEqual([]);
    expect((await inspect(plain.bytes)).encrypted).toBe(false);
  });
});
