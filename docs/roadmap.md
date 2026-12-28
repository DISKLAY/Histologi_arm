# Roadmap

## Offline MVP

- [x] Сохранить Git Skills и правила проекта.
- [x] Исключить FastAPI, Gotenberg, Docker и серверные API из приложения.
- [x] PWA shell, manifest, service worker и offline cache.
- [x] PDF merge и split по диапазонам.
- [x] PDF → PNG и images → PDF.
- [x] Lossless и lossy режимы сжатия с явным предупреждением о потере текстового слоя.
- [x] DOCX → PDF через локальный LibreOffice WebAssembly.
- [x] PDF → DOCX через локальную реконструкцию.
- [x] Worker-based обработка и ограничения ресурсов.
- [x] E2E сценарий с отключением сети и проверкой DOCX-конвертации.
- [ ] Проверить PWA install и весь offline-процесс на реальном Android-устройстве.
- [ ] Проверить совместимость на мобильных браузерах, особенно память и поддержку SharedArrayBuffer.

## После MVP

1. OCR с локальными языковыми пакетами.
2. Перетаскивание и визуальная сортировка страниц.
3. Расширенные PDF-операции: rotate, delete, extract, watermark, page numbers, metadata.
4. Улучшение восстановления таблиц и колонок PDF → DOCX.
5. Оптимизация памяти и больших файлов на Android/планшетах.
6. Отмена длительных задач и управление очередью локальных операций.
