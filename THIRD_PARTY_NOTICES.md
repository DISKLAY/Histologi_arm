# Уведомления о сторонних компонентах

Полка PDF распространяется как открытый исходный код. Приложение использует следующие компоненты. Их лицензии и уведомления также доступны в `public/licenses/` после `npm run assets`.

## GhostPDL / Ghostscript WASM

- npm-пакет: `@okathira/ghostpdl-wasm@1.1.0`.
- Лицензия пакета и GhostPDL: **AGPL-3.0-or-later**.
- Исходный код враппера и сборки: https://github.com/okathira/ghostpdl-wasm/tree/v1.1.0
- Точный коммит исходников GhostPDL: `2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63`.
- указанное место для Corresponding Source (исходного кода): https://github.com/ArtifexSoftware/ghostpdl/tree/2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63
- Архив исходного кода: https://codeload.github.com/ArtifexSoftware/ghostpdl/tar.gz/2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63
- Исходные и сборочные материалы враппера сохранены в `third_party/ghostpdl-wasm/`; точные коммиты и workflow описаны в `SOURCE_MANIFEST.md`.
- Полный текст лицензии: `public/licenses/ghostpdl-LICENSE.txt`.

Приложение и его исходный код распространяются под AGPL-3.0-or-later в связи с использованием GhostPDL. При распространении двоичного дистрибутива необходимо предоставить получателю Corresponding Source всеми способами, предусмотренными разделом 6 AGPL-3.0. Точные ссылки выше обозначают место, откуда исходный код можно бесплатно скопировать; перед публикацией релиза проверьте полный комплект исходников и уведомлений.

## Tesseract.js, Tesseract.js Core и языковые данные

- Tesseract.js и core: Apache License 2.0.
- `@tesseract.js-data/rus` и `@tesseract.js-data/eng`: MIT.
- Локальные worker, WASM-ядро и модели `rus+eng` копируются из npm-зависимостей без обращения к CDN во время работы.
- Лицензии: `public/licenses/tesseract.js-LICENSE.txt`, `public/licenses/tesseract.js-core-LICENSE.txt`, `public/licenses/tesseract-data-LICENSE.txt`.
- Исходные репозитории: https://github.com/naptha/tesseract.js и https://github.com/naptha/tessdata.

## QPDF WASM

- npm-пакет: `@arshad-shah/qpdf-wasm@0.1.0`.
- Обёртка: MIT; QPDF 12.2.0: Apache-2.0; в сборку также входят zlib и libjpeg-turbo.
- QPDF WASM используется локально в браузере для расшифровки и проверки структуры PDF; серверная передача файлов не требуется.
- Полная лицензия обёртки: `public/licenses/qpdf-wasm-LICENSE.txt`.
- Полные сторонние уведомления QPDF, zlib и libjpeg-turbo: `public/licenses/qpdf-third-party-notices.txt`.
- Исходный репозиторий: https://github.com/arshad-shah/qpdf-wasm.

## PDF.js и pdf-lib

- PDF.js: Apache License 2.0; лицензия в `public/licenses/pdfjs-dist-LICENSE.txt`.
- pdf-lib: MIT License; лицензия в `public/licenses/pdf-lib-LICENSE.txt`.
- Исходные репозитории: https://github.com/mozilla/pdf.js и https://github.com/Hopding/pdf-lib.

## Android-обёртка Capacitor

- `@capacitor/core`, `@capacitor/android` и `@capacitor/cli`: MIT License.
- Лицензии: `public/licenses/capacitor-core-LICENSE.txt` и `public/licenses/capacitor-android-LICENSE.txt`.
- Native-проект находится в `android/`; веб-ассеты копируются из локального `dist/` при `npm run android:sync`.
- Исходный репозиторий: https://github.com/ionic-team/capacitor.

## Шрифты и интерфейс

- PT Sans и PT Serif: SIL Open Font License 1.1; лицензии в `public/licenses/pt-sans-LICENSE.txt` и `public/licenses/pt-serif-LICENSE.txt`.
- React, React DOM и остальные npm-зависимости распространяются со своими лицензиями в `node_modules` при установке из lockfile. Их исходные пакеты доступны через https://www.npmjs.com/ и репозитории, указанные в `package.json` каждого пакета.

## Исходный код приложения

Исходный код доступен в репозитории https://github.com/DISKLAY/Histologi_arm. Лицензия приложения: AGPL-3.0-or-later; полный текст находится в `LICENSE`.
