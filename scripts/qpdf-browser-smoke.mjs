import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { encrypt } from '@arshad-shah/qpdf-wasm';

const root = process.cwd();
const fixturePath = join(root, 'public', 'qpdf-smoke-input.pdf');
const serverUrl = 'http://127.0.0.1:4179/scripts/qpdf-smoke.html';
const password = 'browser-qpdf-password';

async function waitForServer(url, server) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Vite dev server exited before becoming ready.');
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Timed out waiting for Vite dev server.');
}

async function createFixture() {
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.setTitle('QPDF browser worker smoke test');
  const source = await document.save();
  const encrypted = await encrypt(source, {
    userPassword: password,
    ownerPassword: 'browser-qpdf-owner',
  });
  await writeFile(fixturePath, encrypted.bytes);
}

async function main() {
  await createFixture();
  const vitePath = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const server = spawn(process.execPath, [vitePath, '--host', '127.0.0.1', '--port', '4179', '--strictPort'], {
    stdio: 'ignore',
    env: process.env,
  });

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

    const result = spawnSync(browser, [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--virtual-time-budget=30000',
      '--dump-dom',
      serverUrl,
    ], {
      encoding: 'utf8',
      timeout: 60000,
      maxBuffer: 2 * 1024 * 1024,
    });

    const output = (result.stdout || '') + (result.stderr || '');
    if (result.error) throw result.error;
    if (result.status !== 0 || !output.includes('data-qpdf-smoke="pass"')) {
      throw new Error('Browser QPDF Worker smoke test failed.\n' + output.slice(-6000));
    }
    console.log('QPDF browser Worker smoke test passed.');
  } finally {
    server.kill('SIGTERM');
    await rm(fixturePath, { force: true });
  }
}

await main();
