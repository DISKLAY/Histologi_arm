import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { encrypt } from '@arshad-shah/qpdf-wasm';

const root = process.cwd();
const fixturePath = join(root, 'public', 'qpdf-smoke-input.pdf');
const largeEncryptedFixturePath = join(root, 'public', 'qpdf-large-encrypted-smoke.pdf');
const signatureFixturePath = join(root, 'public', 'qpdf-signature-smoke.pdf');
const ghostscriptFixturePath = join(root, 'public', 'ghostscript-smoke-input.pdf');
const serverUrl = 'http://127.0.0.1:4179/scripts/qpdf-smoke.html';
const debugUrl = 'http://127.0.0.1:9222/json/list';
const password = 'browser-qpdf-password';

async function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url, server) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Vite dev server exited before becoming ready.');
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await delay(250);
  }
  throw new Error('Timed out waiting for Vite dev server.');
}

async function waitForTarget(browserProcess) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (browserProcess.exitCode !== null) throw new Error('Chrome exited before opening the test page.');
    try {
      const response = await fetch(debugUrl);
      if (response.ok) {
        const targets = await response.json();
        const target = targets.find((item) => item.type === 'page' && item.webSocketDebuggerUrl);
        if (target) return target;
      }
    } catch {
      // Chrome is still starting.
    }
    await delay(250);
  }
  throw new Error('Timed out waiting for the Chrome DevTools target.');
}


async function stopChild(child, useProcessGroup = false) {
  if (!child) return;
  const sendSignal = (signal) => {
    if (useProcessGroup && child.pid && process.platform !== 'win32') {
      try {
        process.kill(-child.pid, signal);
        return;
      } catch {
        // The process group may already have exited.
      }
    }
    if (child.exitCode === null) child.kill(signal);
  };

  sendSignal('SIGTERM');
  if (child.exitCode === null) {
    await Promise.race([once(child, 'exit').catch(() => undefined), delay(3000)]);
  }
  sendSignal('SIGKILL');
  if (child.exitCode === null) {
    await Promise.race([once(child, 'exit').catch(() => undefined), delay(2000)]);
  }
  if (useProcessGroup) await delay(300);
}

function makeSignatureFieldPdf() {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /AcroForm << /SigFlags 3 /Fields [3 0 R] >> >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /FT /Sig /T (Signature1) /V 6 0 R /Kids [5 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> /Annots [5 0 R] >>',
    '<< /Type /Annot /Subtype /Widget /Parent 3 0 R /Rect [10 10 150 40] /P 4 0 R /F 4 >>',
    '<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /ByteRange [0 0 0 0] /Contents <> >>',
  ];
  let pdf = '%PDF-1.7\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
  });
  const xrefOffset = pdf.length;
  pdf += 'xref\n0 7\n0000000000 65535 f \n';
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += String(offsets[index]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += 'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n' + xrefOffset + '\n%%EOF\n';
  return new TextEncoder().encode(pdf);
}

async function createFixture() {
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.setTitle('QPDF browser worker smoke test');
  const source = await document.save();
  await writeFile(ghostscriptFixturePath, source);
  const encrypted = await encrypt(source, {
    userPassword: password,
    ownerPassword: 'browser-qpdf-owner',
  });
  await writeFile(fixturePath, encrypted.bytes);

  const largeDocument = await PDFDocument.create();
  largeDocument.addPage([300, 400]);
  await largeDocument.attach(new Uint8Array(randomBytes(11 * 1024 * 1024)), 'large-smoke-attachment.bin', {
    mimeType: 'application/octet-stream',
  });
  const largeEncrypted = await encrypt(await largeDocument.save(), {
    userPassword: 'large-smoke-password',
    ownerPassword: 'large-smoke-owner',
  });
  await writeFile(largeEncryptedFixturePath, largeEncrypted.bytes);

  const signatureEncrypted = await encrypt(makeSignatureFieldPdf(), {
    userPassword: 'signature-smoke-password',
    ownerPassword: 'signature-smoke-owner',
  });
  await writeFile(signatureFixturePath, signatureEncrypted.bytes);
}

function connectCdp(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const runtimeErrors = [];
  let nextId = 0;

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  socket.addEventListener('message', (event) => {
    let message;
    try {
      message = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (message.method === 'Runtime.exceptionThrown') {
      runtimeErrors.push(message.params.exceptionDetails?.text || 'JavaScript runtime exception');
    }
    if (message.id !== undefined) {
      const callbacks = pending.get(message.id);
      if (!callbacks) return;
      pending.delete(message.id);
      if (message.error) callbacks.reject(new Error(message.error.message));
      else callbacks.resolve(message.result);
    }
  });

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });

  return { socket, ready, send, runtimeErrors };
}

async function main() {
  await createFixture();
  const profile = await mkdtemp(join(tmpdir(), 'qpdf-browser-profile-'));
  const vitePath = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const server = spawn(process.execPath, [vitePath, '--host', '127.0.0.1', '--port', '4179', '--strictPort'], {
    stdio: 'ignore',
    env: process.env,
  });
  let browserProcess;
  let cdp;

  try {
    await waitForServer(serverUrl, server);
    const candidates = ['google-chrome', 'chromium', 'chromium-browser'];
    let browser;
    for (const candidate of candidates) {
      const version = spawnSync(candidate, ['--version'], { encoding: 'utf8' });
      if (version.status === 0) {
        browser = candidate;
        break;
      }
    }
    if (!browser) throw new Error('Chrome/Chromium is not installed on this runner.');

    browserProcess = spawn(browser, [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=9222',
      '--remote-allow-origins=*',
      '--user-data-dir=' + profile,
      serverUrl,
    ], { stdio: 'ignore', detached: true });

    const target = await waitForTarget(browserProcess);
    cdp = connectCdp(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');

    let lastValue = null;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const response = await cdp.send('Runtime.evaluate', {
        expression: "({ state: document.documentElement.dataset.qpdfSmoke || '', text: document.getElementById('result')?.textContent || '' })",
        returnByValue: true,
        awaitPromise: true,
      });
      lastValue = response.result?.value ?? null;
      if (lastValue?.state === 'pass') {
        console.log('QPDF browser Worker smoke test passed: ' + lastValue.text);
        return;
      }
      if (lastValue?.state === 'fail') {
        throw new Error('Browser QPDF Worker failed: ' + lastValue.text);
      }
      if (cdp.runtimeErrors.length) {
        throw new Error('Browser JavaScript error: ' + cdp.runtimeErrors.join('; '));
      }
      await delay(250);
    }
    throw new Error('Timed out waiting for QPDF Worker result: ' + JSON.stringify(lastValue));
  } finally {
    if (cdp) cdp.socket.close();
    await stopChild(browserProcess, true);
    await stopChild(server);
    await rm(fixturePath, { force: true });
    await rm(largeEncryptedFixturePath, { force: true });
    await rm(signatureFixturePath, { force: true });
    await rm(ghostscriptFixturePath, { force: true });
    await rm(profile, { recursive: true, force: true });
  }
}

await main();
