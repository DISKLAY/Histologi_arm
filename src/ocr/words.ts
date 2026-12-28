/** Слово из результата Tesseract с координатами в пикселях изображения. */
export interface OcrWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence: number;
}

interface TessBbox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Минимальная форма результата Tesseract (blocks → paragraphs → lines → words). */
export interface TessPageData {
  blocks?: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        words?: Array<{ text: string; bbox: TessBbox; confidence: number }>;
      }>;
    }>;
  }> | null;
}

/** Плоский список слов с непустым текстом и корректным прямоугольником. */
export function collectWords(data: TessPageData): OcrWord[] {
  const words: OcrWord[] = [];
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const word of line.words ?? []) {
          const text = word.text.trim();
          const { x0, y0, x1, y1 } = word.bbox;
          if (!text || !(x1 > x0) || !(y1 > y0)) continue;
          words.push({ text, x0, y0, x1, y1, confidence: word.confidence });
        }
      }
    }
  }
  return words;
}
