import './styles.css';
type ToolId = 'merge' | 'split' | 'compress' | 'ocr';

const TITLES: Record<ToolId, string> = {
  merge: 'Объединение PDF',
  split: 'Разделение PDF',
  compress: 'Сжатие PDF',
  ocr: 'OCR сканов',
};

function showTool(tool: ToolId): void {
  const panel = document.getElementById('panel');
  if (!panel) throw new Error('Не найден контейнер #panel');
  panel.setAttribute('aria-labelledby', `tab-${tool}`);
  panel.innerHTML = `<h2>${TITLES[tool]}</h2><p class="muted">Инструмент будет добавлен в следующих коммитах.</p>`;
  document.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.tool === tool));
  });
}

document.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((btn) => {
  btn.addEventListener('click', () => showTool(btn.dataset.tool as ToolId));
});

showTool('merge');
