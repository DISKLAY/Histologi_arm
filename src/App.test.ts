import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('интерфейс', () => {
  it('рендерит русское рабочее пространство без backend', () => {
    const html = renderToString(createElement(App));
    expect(html).toContain('Документы');
    expect(html).toContain('Объединить PDF');
    expect(html).toContain('100% офлайн');
    expect(html).toContain('Установить приложение');
    expect(html).toContain('Файлы не покидают устройство');
  });
});
