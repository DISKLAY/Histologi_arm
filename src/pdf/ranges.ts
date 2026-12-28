/**
 * Разбор диапазонов страниц для разделения PDF.
 * Формат: «1-3,5,9-» — каждый фрагмент через запятую становится отдельным файлом.
 * Страницы нумеруются с 1. «9-» означает «с 9 до последней», «-3» — «с 1 по 3».
 */
export class RangeError extends Error {}

function parsePart(part: string, totalPages: number): number[] {
  const single = /^(\d+)$/.exec(part);
  if (single) {
    return [checkPage(Number(single[1]), part, totalPages)];
  }
  const range = /^(\d*)-(\d*)$/.exec(part);
  if (!range || (range[1] === '' && range[2] === '')) {
    throw new RangeError(`Не понимаю фрагмент «${part}»`);
  }
  const from = range[1] === '' ? 1 : checkPage(Number(range[1]), part, totalPages);
  const to = range[2] === '' ? totalPages : checkPage(Number(range[2]), part, totalPages);
  if (from > to) {
    throw new RangeError(`В диапазоне «${part}» начало больше конца`);
  }
  const pages: number[] = [];
  for (let page = from; page <= to; page += 1) pages.push(page);
  return pages;
}

function checkPage(page: number, part: string, totalPages: number): number {
  if (page < 1) throw new RangeError('Номера страниц начинаются с 1');
  if (page > totalPages) {
    throw new RangeError(`В документе ${totalPages} стр., а указано «${part}»`);
  }
  return page;
}

export function parseRanges(text: string, totalPages: number): number[][] {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    throw new RangeError('В документе нет страниц');
  }
  const parts = text
    .split(',')
    .map((part) => part.replace(/\s+/g, ''))
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    throw new RangeError('Укажите хотя бы один диапазон, например 1-3,5');
  }
  return parts.map((part) => parsePart(part, totalPages));
}
