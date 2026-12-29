export function parsePageRanges(value: string, pageCount: number): number[][] {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new Error('Сначала загрузите PDF с хотя бы одной страницей.');
  }

  const source = value.trim();
  if (!source) throw new Error('Укажите номер страницы или диапазон, например 1, 3–5.');

  return source.split(',').map((part) => {
    const item = part.trim();
    const match = item.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (match) {
      const start = Number(match[1]);
      const end = Number(match[2]);
      if (start < 1 || end < start || end > pageCount) {
        throw new Error(`Диапазон «${item}» выходит за пределы документа (1–${pageCount}).`);
      }
      return Array.from({ length: end - start + 1 }, (_, index) => start + index);
    }

    if (!/^\d+$/.test(item)) {
      throw new Error(`Не удалось понять «${item}». Используйте формат 1, 3–5.`);
    }
    const page = Number(item);
    if (page < 1 || page > pageCount) {
      throw new Error(`Страница ${page} отсутствует. В документе ${pageCount} стр.`);
    }
    return [page];
  });
}

export function parsePageList(value: string, pageCount: number): number[] {
  const pages: number[] = [];
  const seen = new Set<number>();
  for (const group of parsePageRanges(value, pageCount)) {
    for (const page of group) {
      if (!seen.has(page)) {
        seen.add(page);
        pages.push(page);
      }
    }
  }
  return pages;
}

export function allPages(pageCount: number): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new Error('В документе нет страниц.');
  }
  return Array.from({ length: pageCount }, (_, index) => index + 1);
}
