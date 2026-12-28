import { describe, expect, it } from 'vitest';
import { parseRanges, RangeError } from '../src/pdf/ranges';

describe('parseRanges', () => {
  it('разбирает одиночные страницы и диапазоны', () => {
    expect(parseRanges('1-3,5', 10)).toEqual([[1, 2, 3], [5]]);
  });

  it('одиночная страница не превращается в открытый диапазон', () => {
    expect(parseRanges('5', 10)).toEqual([[5]]);
  });

  it('поддерживает открытые диапазоны с обеих сторон', () => {
    expect(parseRanges('9-', 10)).toEqual([[9, 10]]);
    expect(parseRanges('-3', 10)).toEqual([[1, 2, 3]]);
  });

  it('игнорирует пробелы и пустые фрагменты', () => {
    expect(parseRanges(' 1 - 2 , , 4 ', 5)).toEqual([[1, 2], [4]]);
  });

  it('отклоняет некорректный ввод', () => {
    expect(() => parseRanges('', 5)).toThrow(RangeError);
    expect(() => parseRanges('abc', 5)).toThrow(RangeError);
    expect(() => parseRanges('0', 5)).toThrow(RangeError);
    expect(() => parseRanges('4-2', 5)).toThrow(RangeError);
    expect(() => parseRanges('6', 5)).toThrow(RangeError);
    expect(() => parseRanges('1-', 0)).toThrow(RangeError);
    expect(() => parseRanges('-', 5)).toThrow(RangeError);
  });
});
