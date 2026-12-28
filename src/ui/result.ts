import { deliveryNote, downloadLabel, saveFile, saveNotice } from '../platform/save';
import { el, formatSize, showStatus } from './dom';

export interface ResultFile {
  name: string;
  bytes: Uint8Array;
}

export interface ResultOptions {
  title: string;
  files: ResultFile[];
  details?: string;
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Показывает результат: имя, размер и кнопку сохранения для каждого файла.
 * Сам файл сохраняется только после нажатия кнопки.
 */
export function renderResult(container: HTMLElement, options: ResultOptions): void {
  const { title, files, details } = options;
  const status = el('p', { class: 'status', role: 'status', 'aria-live': 'polite' });

  const save = async (file: ResultFile): Promise<void> => {
    try {
      await saveFile(file.name, file.bytes);
      showStatus(status, saveNotice(file.name), 'ok');
    } catch (error) {
      showStatus(status, `Не удалось сохранить «${file.name}»: ${(error as Error).message}`, 'error');
    }
  };

  const list = el('ul', { class: 'result-list' });
  for (const file of files) {
    const button = el(
      'button',
      { type: 'button', class: 'primary small', 'aria-label': `${downloadLabel()}: ${file.name}` },
      downloadLabel(),
    );
    button.addEventListener('click', () => {
      void save(file);
    });
    list.append(
      el(
        'li',
        {},
        el('span', { class: 'result-name' }, file.name),
        el('span', { class: 'result-size' }, formatSize(file.bytes.length)),
        button,
      ),
    );
  }

  const heading = el('h2', { tabindex: '-1' }, title);
  const children: Node[] = [heading];
  if (details) children.push(el('p', { class: 'result-details' }, details));
  children.push(el('p', { class: 'muted' }, deliveryNote()), list);

  if (files.length > 1) {
    const all = el('button', { type: 'button', class: 'secondary' }, `${downloadLabel()} все`);
    all.addEventListener('click', async () => {
      all.disabled = true;
      for (const file of files) {
        await save(file);
        await pause(700); // браузер может попросить разрешить несколько загрузок
      }
      all.disabled = false;
    });
    children.push(all);
  }
  children.push(status);

  container.replaceChildren(el('section', { class: 'result', 'aria-label': 'Результат' }, ...children));
  heading.focus();
}
