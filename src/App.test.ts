import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('интерфейс', () => {
  it('рендерит русское рабочее пространство без backend', () => {
    const html = renderToString(createElement(App));
    expect(html).toContain('Выберите операцию');
    expect(html).toContain('operation-card');
    expect(html).toContain('Объединить PDF');
    expect(html).toContain('Изображения → PDF');
    expect(html).toContain('Офлайн');
    expect(html).toContain('Установить приложение');
    expect(html).toContain('Файлы остаются на устройстве');
    expect(html).toContain('https://github.com/DISKLAY/Histologi_arm');
    expect(html).toContain('Открытый код на GitHub');
  });
});
