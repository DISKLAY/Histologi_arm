# GitHub research: offline PDF / Office

These repositories were inspected as implementation references. Do not copy code without preserving notices and checking exact licenses.

## PDF processing
- https://github.com/IACBI/paperless-pdf — MIT, browser-only PWA with pdf-lib, PDF.js, JSZip, OCR and service-worker caching. Strong reference for offline PDF tools, limits and privacy.
- https://github.com/wookat/pdf-local-lab — MIT examples of merge/split/rendering in browser using pdf-lib, PDF.js and qpdf WASM.
- https://github.com/rafahim/free-pdf-toolkit — browser-side PDF operations and Web Workers.
- https://github.com/Modufile/Modufile — browser-local file operations and WebAssembly architecture.
- https://github.com/berrugo/private-pdf — client-side PDF toolkit using pdf-lib, PDF.js and workers.

## DOCX → PDF
- https://github.com/Rhgx/libre-convert — MIT wrapper for LibreOffice WebAssembly / ZetaOffice; converts Office documents to PDF locally and demonstrates offline caching. Runtime is approximately 50 MB and requires cross-origin isolation / SharedArrayBuffer. The ZetaOffice runtime and bundled third-party components have their own license notices.
- https://github.com/cordi-athas/embeddocxeditor — proof of concept for running LibreOffice WebAssembly locally. Useful for pinned runtime and security research, but not a production-ready editor.
- https://github.com/unestgroup/office-wasm-viewer — OnlyOffice WebAssembly approach; AGPL-3.0-or-later, therefore not copied into this repository.

## PDF → DOCX
- https://github.com/belun-app/pdf-to-docx-browser — MIT browser library for PDF → DOCX reconstruction. Promising candidate; evaluate against real fixtures before adoption. It is not proof of pixel-perfect reconstruction.

## Decisions
- No FastAPI, Gotenberg, Docker or document upload endpoint.
- Bundle all runtime assets same-origin; no runtime CDN.
- Use LibreOffice WASM for DOCX → PDF rather than a server converter.
- PDF → DOCX stays client-side and must expose a fidelity report/warning.
- Do not copy AGPL projects into the app. Preserve MIT/Apache/Mozilla/LGPL notices for every adopted dependency and runtime.
