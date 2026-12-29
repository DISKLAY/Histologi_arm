import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('интерфейс', () => {
  it('рендерит русское рабочее пространство без backend', () => {
    const html = renderToString(createElement(App));
    expect(html).toContain('Рабочее пространство PDF');
    expect(html).toContain('Объединить PDF');
    expect(html).toContain('Офлайн');
    expect(html).toContain('Установить приложение');
    expect(html).toContain('Файлы остаются на устройстве');
  });
});
