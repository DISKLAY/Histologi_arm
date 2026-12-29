import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { check, decrypt, encrypt, inspect } from '@arshad-shah/qpdf-wasm';

async function makePdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.setTitle('QPDF integration fixture');
  return document.save();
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
    expect(plain.bytes.length).toBeGreaterThan(0);
    await expect(check(plain.bytes)).resolves.toBeDefined();

    const after = await inspect(plain.bytes);
    expect(after.encrypted).toBe(false);
    expect(after.pageCount).toBe(1);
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
    expect((await inspect(plain.bytes)).encrypted).toBe(false);
  });
});
