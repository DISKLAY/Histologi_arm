import { GS_PRESETS, type GsPreset } from '../pdf/ghostscript';
import { countPages } from '../pdf/pdf';
import { compressInWorker } from '../workers/client';
import { el, showStatus, readFile, baseName, formatSize } from './dom';
import { renderResult } from './result';

const LARGE_FILE_BYTES = 150 * 1024 * 1024;

/** Сжатие одного PDF: выбор пресета, запуск в worker, показ результата с кнопкой сохранения. */
export function renderCompress(panel: HTMLElement): void {
  let source: { name: string; bytes: Uint8Array; pages: number } | null = null;
  panel.innerHTML = '';

  const input = el('input', { type: 'file', accept: 'application/pdf', id: 'compress-input' });
  const label = el('label', { for: 'compress-input' }, 'Выберите PDF-файл');
  const fieldset = el('fieldset', { class: 'presets' });
  fieldset.append(el('legend', {}, 'Степень сжатия'));
  const presetIds = Object.keys(GS_PRESETS) as GsPreset[];
  presetIds.forEach((preset, index) => {
    const id = `preset-${preset}`;
    const radio = el('input', { type: 'radio', name: 'preset', id, value: preset });
    if (index === 1) radio.checked = true; // по умолчанию — «Баланс»
    const text = el(
      'span',
      {},
      el('strong', {}, GS_PRESETS[preset].label),
      el('br'),
      el('span', { class: 'muted' }, GS_PRESETS[preset].description),
    );
    fieldset.append(el('label', { for: id, class: 'preset-option' }, radio, text));
  });
  const warning = el('p', { class: 'muted', role: 'note' });
  const status = el('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const result = el('div');
  const run = el('button', { type: 'button', class: 'primary', disabled: '' }, 'Сжать');

  const selectedPreset = (): GsPreset => {
    const checked = fieldset.querySelector<HTMLInputElement>('input[name="preset"]:checked');
    return (checked?.value as GsPreset | undefined) ?? 'ebook';
  };

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    result.replaceChildren();
    if (!file) return;
    try {
      const bytes = await readFile(file);
      const pages = await countPages(bytes); // быстрая проверка, что PDF открывается
      source = { name: file.name, bytes, pages };
      warning.textContent = file.size > LARGE_FILE_BYTES
        ? 'Файл большой: сжатие может занять время и не поместиться в память телефона.'
        : '';
      showStatus(status, `Открыт «${file.name}» (${formatSize(bytes.length)}).`, 'ok');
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
    showStatus(status, 'Сжимаю… это может занять время.');
    const { name, bytes, pages } = source;
    try {
      const out = await compressInWorker(bytes, selectedPreset());
      const base = baseName(name);
      showStatus(status, '');
      if (out.smaller) {
        const percent = Math.round((1 - out.outputSize / out.inputSize) * 100);
        renderResult(result, {
          title: 'Файл уменьшен',
          details: `Было ${formatSize(out.inputSize)}, стало ${formatSize(out.outputSize)} (−${percent}%). Страниц: ${pages}.`,
          files: [{ name: `${base}_сжат.pdf`, bytes: out.output }],
        });
      } else {
        renderResult(result, {
          title: 'Сжатие не дало выигрыша',
          details: `Размер остался ${formatSize(out.inputSize)}. Ниже исходный файл без изменений.`,
          files: [{ name: `${base}.pdf`, bytes }],
        });
      }
    } catch (error) {
      showStatus(status, (error as Error).message, 'error');
    } finally {
      run.disabled = false;
    }
  });

  panel.append(
    el('h2', {}, 'Сжатие PDF'),
    el('p', { class: 'muted' }, 'Изображения в файле уменьшаются по разрешению. Текст не меняется.'),
    label,
    input,
    warning,
    fieldset,
    run,
    status,
    result,
  );
}
