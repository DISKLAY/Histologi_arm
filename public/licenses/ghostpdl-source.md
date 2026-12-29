# GhostPDL WASM: происхождение и исходный код

Используемый пакет: `@okathira/ghostpdl-wasm@1.1.0`.

- Коммит враппера и сборочных файлов: `a62b7d686b21cf88f6425b3e989d1062b9af4256` (тег `v1.1.0`).
- Коммит GhostPDL, указанный как submodule враппера: `2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63`.
- Версия Emscripten в workflow сборки: `4.0.13`.
- Репозиторий враппера: https://github.com/okathira/ghostpdl-wasm/tree/v1.1.0
- Исходный GhostPDL: https://github.com/ArtifexSoftware/ghostpdl/tree/2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63
- Архив исходного GhostPDL: https://codeload.github.com/ArtifexSoftware/ghostpdl/tar.gz/2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63
- Workflow сборки сохранён в `third_party/ghostpdl-wasm/.github/workflows/release.yml`; workflow проверки — в `.github/workflows/check.yml`.
- `compile.sh`, `optimize_with_binaryen.sh`, `.gitmodules`, `.gitignore`, `package.json`, `package-lock.json`, `types/index.d.ts`, `README.md` и `LICENSE` враппера сохранены в этом каталоге.

Лицензия враппера и GhostPDL: AGPL-3.0-or-later. Полный текст находится в `public/licenses/ghostpdl-LICENSE.txt`.

При публикации PWA или APK как двоичного дистрибутива необходимо выполнить раздел 6 AGPL-3.0: предоставить получателю Corresponding Source, включая исходный GhostPDL по указанному коммиту и исходные материалы враппера, а также соответствующие уведомления. Ссылки выше фиксируют исходники; перед релизом нужно выбрать способ предоставления архива или эквивалентного доступа и проверить completeness сборки.
