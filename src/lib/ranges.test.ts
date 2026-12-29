import { describe, expect, it } from 'vitest';
import { allPages, parsePageList, parsePageRanges } from './ranges';

describe('диапазоны страниц', () => {
  it('разбирает отдельные страницы и диапазоны', () => {
    expect(parsePageRanges('1, 3–5,8', 10)).toEqual([[1], [3, 4, 5], [8]]);
    expect(parsePageList('1, 3-5,3', 10)).toEqual([1, 3, 4, 5]);
  });

  it('создаёт список всех страниц', () => {
    expect(allPages(3)).toEqual([1, 2, 3]);
  });

  it.each(['0', '11', '5-2', 'abc', '1,,2'])('отклоняет некорректный ввод %s', (value) => {
    expect(() => parsePageRanges(value, 10)).toThrow();
  });
});
