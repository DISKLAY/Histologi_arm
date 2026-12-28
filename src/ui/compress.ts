import { GS_PRESETS, type GsPreset } from '../pdf/ghostscript';
import { countPages } from '../pdf/pdf';
import { saveFile } from '../platform/save';
import { compressInWorker } from '../workers/client';
import { el, showStatus, readFile, baseName } from './dom';

const LARGE_FILE_BYTES = 150 * 1024 * 1024;

function formatMb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(2)} МБ`;
}

/** Сжатие одного PDF: выбор пресета, запуск в worker, сохранение результата. */
export function renderCompress(panel: HTMLElement): void {
  let source: { name: string; bytes: Uint8Array } | null = null;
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
  const run = el('button', { type: 'button', class: 'primary', disabled: '' }, 'Сжать и сохранить');

  const selectedPreset = (): GsPreset => {
    const checked = fieldset.querySelector<HTMLInputElement>('input[name="preset"]:checked');
    return (checked?.value as GsPreset | undefined) ?? 'ebook';
  };

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const bytes = await readFile(file);
      await countPages(bytes); // быстрая проверка, что PDF открывается
      source = { name: file.name, bytes };
      warning.textContent = file.size > LARGE_FILE_BYTES
        ? 'Файл большой: сжатие может занять время и не поместиться в память телефона.'
        : '';
      showStatus(status, `Открыт «${file.name}» (${formatMb(bytes.length)}).`, 'ok');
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
    showStatus(status, 'Сжимаю… это может занять время.');
    const { name, bytes } = source;
    try {
      const result = await compressInWorker(bytes, selectedPreset());
      const base = baseName(name);
      const percent = Math.round((1 - result.outputSize / result.inputSize) * 100);
      if (result.smaller) {
        await saveFile(`${base}_сжат.pdf`, result.output);
        showStatus(
          status,
          `Готово: ${formatMb(result.inputSize)} → ${formatMb(result.outputSize)} (−${percent}%).`,
          'ok',
        );
      } else {
        await saveFile(`${base}.pdf`, bytes);
        showStatus(
          status,
          `Сжатие не уменьшило файл (${formatMb(result.inputSize)}). Сохранён исходный файл.`,
          'info',
        );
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
  );
}
