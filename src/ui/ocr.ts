import { countPages } from '../pdf/pdf';
import { ocrPdf } from '../ocr/ocrPdf';
import { el, showStatus, readFile, baseName } from './dom';
import { renderResult } from './result';

const LONG_DOCUMENT_PAGES = 100;

/** OCR сканов: распознаёт русский и английский текст, показывает searchable PDF с кнопкой сохранения. */
export function renderOcr(panel: HTMLElement): void {
  let source: { name: string; bytes: Uint8Array; pages: number } | null = null;
  panel.innerHTML = '';

  const input = el('input', { type: 'file', accept: 'application/pdf', id: 'ocr-input' });
  const label = el('label', { for: 'ocr-input' }, 'Выберите PDF со сканами');
  const warning = el('p', { class: 'muted', role: 'note' });
  const status = el('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const result = el('div');
  const run = el('button', { type: 'button', class: 'primary', disabled: '' }, 'Распознать');

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    result.replaceChildren();
    if (!file) return;
    try {
      const bytes = await readFile(file);
      const pages = await countPages(bytes);
      source = { name: file.name, bytes, pages };
      warning.textContent = pages > LONG_DOCUMENT_PAGES
        ? `Документ большой (${pages} стр.). Распознавание может занять много времени.`
        : 'Распознавание идёт на устройстве. На телефоне одна страница может обрабатываться заметно дольше, чем на компьютере.';
      showStatus(status, `Открыт «${file.name}»: ${pages} стр.`, 'ok');
      run.disabled = false;
    } catch (error) {
      source = null;
      run.disabled = true;
      showStatus(status, (error as Error).message, 'error');
    }
  });

  run.addEventListener('click', async () => {
    if (!source) return;
    run.disabled = true;
    result.replaceChildren();
    const { name, bytes, pages } = source;
    try {
      const out = await ocrPdf(bytes, ({ page, total }) => {
        showStatus(status, `Распознаю страницу ${page} из ${total}…`);
      });
      showStatus(status, '');
      renderResult(result, {
        title: 'Текст распознан',
        details: `Страниц: ${pages}. В файле текст можно искать и выделять.`,
        files: [{ name: `${baseName(name)}_ocr.pdf`, bytes: out }],
      });
    } catch (error) {
      showStatus(status, (error as Error).message, 'error');
    } finally {
      run.disabled = false;
    }
  });

  panel.append(
    el('h2', {}, 'OCR сканов'),
    el('p', { class: 'muted' }, 'Распознаёт русский и английский текст. Результат — PDF, в котором текст можно искать и копировать.'),
    label,
    input,
    warning,
    run,
    status,
    result,
  );
}
