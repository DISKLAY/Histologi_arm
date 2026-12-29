# Полка PDF — офлайн-MVP

React + Vite + TypeScript + PWA. Все документы обрабатываются в браузере; серверная часть и локальный помощник не используются.

## Запуск

Для веб-сборки нужен Node.js 22 или новее.

```bash
npm install
npm run dev
```

`predev` и `prebuild` вызывают `scripts/prepare-offline-assets.mjs`. Скрипт копирует из `node_modules` локальные worker, WASM-ядро, модели `rus+eng`, PDF.js worker, стандартные шрифты, CMap и лицензии в `public/offline/` и `public/licenses/`. Ghostscript loader и `gs.wasm` подключаются через Vite из npm-пакета. Сгенерированные ассеты не нужно добавлять в Git.

```bash
npm test
npm run build
npm run preview
```

## Операции

- объединение нескольких PDF с изменяемым порядком;
- извлечение диапазонов страниц или разделение на отдельные PDF в ZIP;
- сжатие через Ghostscript WASM (`screen`, `ebook`, `printer`);
- OCR `rus+eng`, PDF с текстовым слоем для поиска и TXT;
- PDF → PNG/JPG в ZIP;
- изображения → PDF с необязательным OCR.

OCR использует PDF только с текстом от Tesseract как невидимый слой. Слой встраивается в исходную страницу через аффинное преобразование `pdf-lib`, поэтому поворот страницы и векторный контент сохраняются. Для OCR страница предварительно рендерится через PDF.js; это нужно только для распознавания.

## Офлайн и PWA

Workbox precache включает `.js`, `.mjs`, `.wasm`, `.gz`, шрифты и остальные ресурсы. PDF.js worker и Tesseract worker/core/lang указываются явными локальными URL; CDN не используется. После установки PWA и кэширования ресурсов операции доступны без сети.

## APK

Android-обёртка Capacitor уже создана в `android/`; веб-ассеты копируются из локального `dist/` и не требуют серверной части. Для сборки нужны JDK 21, Android SDK 36 и Gradle Wrapper. В sandbox нет Java/Android SDK, поэтому сам APK не собирается. В среде с установленными инструментами выполните:

```bash
npm run android:sync
npm run android:apk
```

APK будет собран локально из тех же офлайн-операций, что и PWA.

## Лицензии

Ghostscript WASM распространяется под AGPL-3.0-or-later. См. `THIRD_PARTY_NOTICES.md`, `LICENSE`, `public/licenses/` и `third_party/ghostpdl-wasm/`. Точный коммит исходников GhostPDL и архивная ссылка зафиксированы в `third_party/ghostpdl-wasm/SOURCE_MANIFEST.md` и уведомлениях. Перед публикацией двоичного релиза необходимо предоставить полный Corresponding Source и проверить уведомления по разделу 6 AGPL-3.0.
