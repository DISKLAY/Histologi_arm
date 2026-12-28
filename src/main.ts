import '@fontsource/pt-serif/400.css';
import '@fontsource/pt-serif/700.css';
import '@fontsource/pt-sans/400.css';
import '@fontsource/pt-sans/700.css';
import './styles.css';
import { renderMerge, renderSplit } from './ui/mergeSplit';
import { renderCompress } from './ui/compress';
import { renderOcr } from './ui/ocr';

type ToolId = 'merge' | 'split' | 'compress' | 'ocr';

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
    case 'ocr':
      renderOcr(panel);
      break;
  }
}

document.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((btn) => {
  btn.addEventListener('click', () => showTool(btn.dataset.tool as ToolId));
});

showTool('merge');
