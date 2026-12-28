# Third-party notices

## Agent Skills
See the individual source/license records in `.agents/skills/LICENSES/` and source attribution below.
- Vercel Skills: https://github.com/vercel-labs/skills
- Vercel Agent Browser: https://github.com/vercel-labs/agent-browser
- Matt Pocock Skills: https://github.com/mattpocock/skills

## Runtime and application dependencies

- pdf-lib 1.17.1 — MIT.
- PDF.js / pdfjs-dist — Apache-2.0.
- JSZip — MIT or GPL-3.0-or-later dual license; this project uses the MIT terms.
- pdf-to-docx-browser — MIT.
- Vite and Vitest — MIT.
- ZetaJS 1.2.0 helper files in `public/vendor/zetajs/1.2.0/` — MIT, Copyright © 2024 allotropia software GmbH and contributors; see the included LICENSE.

## LibreOffice WebAssembly / ZetaOffice

The local LibreOffice integration is adapted from Rhgx/libre-convert (MIT); see `THIRD_PARTY_NOTICES/LibreConvert-MIT.txt`.

The DOCX → PDF engine is a pinned LibreOffice WebAssembly build obtained from ZetaOffice. It is downloaded during the build by `scripts/fetch-wasm.mjs`, SHA-256 verified against `scripts/wasm-pin.json`, and included in the static build output. It is not downloaded from a CDN at runtime.

- LibreOffice is distributed under MPL-2.0 and LGPL-3.0-or-later (component-specific licensing); review the exact notices/source offer supplied by the runtime provider before redistribution. Copies of the MPL-2.0 and LGPL-3.0-or-later license texts are included in `THIRD_PARTY_NOTICES/`.
- ZetaOffice: https://zetaoffice.net/
- LibreOffice source: https://www.libreoffice.org/about-us/source-code/
- ZetaJS: https://github.com/allotropia/zetajs

The upstream runtime payload and its license notices are separate from this project's own source. Before publishing binaries, include the complete applicable notices and corresponding source information required by MPL/LGPL, and confirm the provider's distribution terms. The repository does not claim that the entire runtime is MIT.

## PDF → DOCX
`pdf-to-docx-browser` is used as a local reconstruction engine. Its output is approximate and must not be represented as a pixel-perfect conversion.
