# Архитектура: local-first PWA

## Принцип
Ни одного backend endpoint. UI, PDF engine, Office engine и преобразования запускаются на устройстве. Документы читаются из File/Blob, обрабатываются в памяти или временной файловой системе WebAssembly и выдаются через локальный download.

## Компоненты
- PWA shell: HTML/CSS/JS, manifest и service worker.
- PDF engine: pdf-lib для структуры и операций страниц; PDF.js для рендеринга/извлечения текста.
- Office engine: LibreOffice WebAssembly (ZetaOffice) для DOCX → PDF.
- PDF → DOCX: локальная реконструкция Word-структуры на основе PDF text/layout extraction.
- Web Workers: тяжёлые задачи отдельно от UI.
- Cache Storage: локальный cache приложения, worker-скриптов, wasm и языковых данных OCR.

## Offline flow
1. Первое посещение статического сайта загружает PWA shell и зависимости.
2. Service worker сохраняет same-origin ресурсы.
3. Office runtime (~50 MB) загружается в рамках установки/предзагрузки и кэшируется.
4. UI показывает статус готовности offline-движков.
5. После отключения сети все операции выполняются локально. Нет runtime CDN и передачи файлов.

## Ограничения размещения

Для WASM-файлов исходные байты ZetaOffice уже сжаты Brotli. Статический хост должен отдавать `soffice.wasm` с `Content-Type: application/wasm` и `Content-Encoding: br`, а `soffice.data` — с `Content-Encoding: br`. `public/_headers` содержит конфигурацию для Netlify-совместимых платформ; для другого хостинга настрой те же заголовки. Service Worker не должен самостоятельно добавлять `Content-Encoding` к синтетическому Response: он может передать браузеру уже распакованное тело с устаревшим заголовком.

Для LibreOffice WebAssembly с pthreads нужны SharedArrayBuffer и cross-origin isolation: COOP same-origin и COEP require-corp. Service worker может добавить эти заголовки к same-origin ответам на совместимом статическом хостинге. Не все браузеры/режимы приватности поддерживают нужные возможности; приложение должно обнаруживать это и объяснять ограничение.

## Почему не backend
FastAPI, Gotenberg и Docker были исключены: они требуют работающего сервера и нарушают главное требование offline/local-first. Сервер может использоваться только как статический хостинг для первой загрузки/обновлений, но не участвует в обработке.
