import './styles.css';
import { renderMerge, renderSplit } from './ui/mergeSplit';
import { renderCompress } from './ui/compress';

type ToolId = 'merge' | 'split' | 'compress' | 'ocr';

const TITLES: Record<ToolId, string> = {
  merge: 'Объединение PDF',
  split: 'Разделение PDF',
  compress: 'Сжатие PDF',
  ocr: 'OCR сканов',
};

function panelEl(): HTMLElement {
  const panel = document.getElementById('panel');
  if (!panel) throw new Error('Не найден контейнер #panel');
  return panel;
}

function showTool(tool: ToolId): void {
  const panel = panelEl();
  panel.setAttribute('aria-labelledby', `tab-${tool}`);
  document.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.tool === tool));
  });
  switch (tool) {
    case 'merge':
      renderMerge(panel);
      break;
    case 'split':
      renderSplit(panel);
      break;
    case 'compress':
      renderCompress(panel);
      break;
    default:
      panel.innerHTML = `<h2>${TITLES[tool]}</h2><p class="muted">Инструмент будет добавлен в следующих коммитах.</p>`;
  }
}

document.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((btn) => {
  btn.addEventListener('click', () => showTool(btn.dataset.tool as ToolId));
});

showTool('merge');
