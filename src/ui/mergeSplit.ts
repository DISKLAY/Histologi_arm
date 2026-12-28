import { countPages, extractPages, mergePdfs } from '../pdf/pdf';
import { parseRanges, RangeError } from '../pdf/ranges';
import { el, showStatus, readFile, baseName } from './dom';
import { renderResult, type ResultFile } from './result';

interface PdfItem {
  name: string;
  bytes: Uint8Array;
}

/** Объединение: список файлов с порядком, кнопки вверх/вниз/удалить. */
export function renderMerge(panel: HTMLElement): void {
  const items: PdfItem[] = [];
  panel.innerHTML = '';
  const input = el('input', { type: 'file', accept: 'application/pdf', multiple: '', id: 'merge-input' });
  const label = el('label', { for: 'merge-input' }, 'Выберите PDF-файлы (можно несколько)');
  const list = el('ol', { class: 'file-list', 'aria-label': 'Порядок файлов' });
  const status = el('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const result = el('div');
  const run = el('button', { type: 'button', class: 'primary', disabled: '' }, 'Собрать файл');

  const refresh = (): void => {
    result.replaceChildren(); // любое изменение списка сбрасывает прежний результат
    list.innerHTML = '';
    items.forEach((item, index) => {
      const up = el('button', { type: 'button', 'aria-label': `Выше: ${item.name}` }, '↑');
      const down = el('button', { type: 'button', 'aria-label': `Ниже: ${item.name}` }, '↓');
      const remove = el('button', { type: 'button', 'aria-label': `Удалить: ${item.name}` }, '✕');
      up.disabled = index === 0;
      down.disabled = index === items.length - 1;
      up.addEventListener('click', () => move(index, index - 1));
      down.addEventListener('click', () => move(index, index + 1));
      remove.addEventListener('click', () => {
        items.splice(index, 1);
        refresh();
      });
      list.append(el('li', {}, el('span', {}, item.name), up, down, remove));
    });
    run.disabled = items.length === 0;
  };

  const move = (from: number, to: number): void => {
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item);
    refresh();
  };

  input.addEventListener('change', async () => {
    const files = Array.from(input.files ?? []);
    for (const file of files) {
      try {
        const bytes = await readFile(file);
        await countPages(bytes); // проверка, что файл открывается
        items.push({ name: file.name, bytes });
      } catch (error) {
        showStatus(status, `«${file.name}»: ${(error as Error).message}`, 'error');
      }
    }
    input.value = '';
    refresh();
  });

  run.addEventListener('click', async () => {
    run.disabled = true;
    result.replaceChildren();
    showStatus(status, 'Собираю файл…');
    try {
      const merged = await mergePdfs(items.map((item) => item.bytes));
      const pages = await countPages(merged);
      showStatus(status, '');
      renderResult(result, {
        title: 'Файл собран',
        details: `Страниц: ${pages}. Исходных файлов: ${items.length}.`,
        files: [{ name: 'объединённый.pdf', bytes: merged }],
      });
    } catch (error) {
      showStatus(status, (error as Error).message, 'error');
    } finally {
      run.disabled = items.length === 0;
    }
  });

  panel.append(
    el('h2', {}, 'Объединение PDF'),
    el('p', { class: 'muted' }, 'Файлы соединяются в указанном порядке. Ничего не загружается в интернет.'),
    label,
    input,
    list,
    run,
    status,
    result,
  );
  refresh();
}

/** Разделение: один файл и список диапазонов, каждый диапазон — отдельный PDF. */
export function renderSplit(panel: HTMLElement): void {
  let source: { name: string; bytes: Uint8Array; pages: number } | null = null;
  panel.innerHTML = '';
  const input = el('input', { type: 'file', accept: 'application/pdf', id: 'split-input' });
  const label = el('label', { for: 'split-input' }, 'Выберите PDF-файл');
  const ranges = el('input', { type: 'text', id: 'split-ranges', value: '1-', 'aria-describedby': 'split-hint', inputmode: 'numeric' });
  const hint = el('p', { id: 'split-hint', class: 'muted' }, 'Например: 1-3,5,9- — каждый фрагмент станет отдельным файлом.');
  const status = el('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const result = el('div');
  const run = el('button', { type: 'button', class: 'primary', disabled: '' }, 'Разделить');

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    result.replaceChildren();
    if (!file) return;
    try {
      const bytes = await readFile(file);
      const pages = await countPages(bytes);
      source = { name: file.name, bytes, pages };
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
    let groups: number[][];
    try {
      groups = parseRanges(ranges.value, source.pages);
    } catch (error) {
      showStatus(status, error instanceof RangeError ? error.message : 'Ошибка диапазонов', 'error');
      return;
    }
    run.disabled = true;
    result.replaceChildren();
    const base = baseName(source.name);
    const parts: ResultFile[] = [];
    try {
      for (let index = 0; index < groups.length; index += 1) {
        showStatus(status, `Готовлю часть ${index + 1} из ${groups.length}…`);
        const bytes = await extractPages(source.bytes, groups[index]);
        parts.push({ name: `${base}_часть${index + 1}.pdf`, bytes });
      }
      showStatus(status, '');
      renderResult(result, {
        title: parts.length === 1 ? 'Файл готов' : `Файлов готово: ${parts.length}`,
        details: `Из «${source.name}» (${source.pages} стр.).`,
        files: parts,
      });
    } catch (error) {
      showStatus(status, (error as Error).message, 'error');
    } finally {
      run.disabled = false;
    }
  });

  panel.append(
    el('h2', {}, 'Разделение PDF'),
    label,
    input,
    el('label', { for: 'split-ranges' }, 'Диапазоны страниц'),
    ranges,
    hint,
    run,
    status,
    result,
  );
}
