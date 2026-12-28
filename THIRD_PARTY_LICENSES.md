# Сторонние компоненты и лицензии

Проект распространяется под AGPL-3.0 (см. `LICENSE`). Все зависимости совместимы с этой лицензией.
Версии зафиксированы в `package-lock.json`.

## Исполняемый код (npm)

| Компонент | Версия | Лицензия | Назначение |
|---|---|---|---|
| @jspawn/ghostscript-wasm | 0.0.2 | AGPL-3.0 | Сжатие PDF (Ghostscript в WASM) |
| pdf-lib | 1.17.1 | MIT | Объединение, разделение, сборка PDF |
| @pdf-lib/fontkit | 1.1.1 | MIT | Встраивание шрифта для текстового слоя OCR |
| pdfjs-dist | 6.5.438 | Apache-2.0 | Рендеринг страниц PDF для OCR |
| tesseract.js | 7.0.0 | Apache-2.0 | OCR в браузере (worker и загрузчик) |
| tesseract.js-core | 7.0.0 | Apache-2.0 | Ядро Tesseract в WASM (копируется в public/ocr/core) |
| @tesseract.js-data/rus, @tesseract.js-data/eng | 1.0.0 | MIT (упаковка) | Упаковка языковых данных rus и eng |
| @capacitor/core, /android, /cli, /filesystem, /share | 8.x | MIT | Упаковка в APK, запись и отправка файлов |
| vite-plugin-pwa | 2.0.0 | MIT | PWA и офлайн-кэш |
| @fontsource/pt-sans, @fontsource/pt-serif | 6.x | OFL-1.1 (шрифты ParaType, кириллица) | Шрифты интерфейса, работают офлайн |

## Языковые данные и шрифт (попадают в сборку)

| Файл | Источник | Лицензия |
|---|---|---|
| `public/ocr/lang/4.0.0_best_int/rus.traineddata.gz`, `eng.traineddata.gz` | Модели Tesseract (tessdata_best) через @tesseract.js-data | Apache-2.0 (модели tesseract-ocr; проверьте текст лицензии в репозитории tessdata_best) |
| DejaVu Sans (`dejavu-fonts-ttf`) | Шрифт для невидимого текстового слоя OCR | Лицензия DejaVu (на основе Bitstream Vera): свободное распространение с сохранением уведомления |

Полный текст лицензии DejaVu находится в пакете `dejavu-fonts-ttf` (файлы `LICENSE`, `README.md`).

## Инструменты сборки и тестов (не попадают в приложение)

TypeScript (Apache-2.0), Vite (MIT), Vitest (MIT), @capacitor/cli (MIT).
