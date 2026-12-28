---
name: wasm-office-conversion
description: Integrate a browser-local Office conversion runtime such as LibreOffice WebAssembly/ZetaOffice with pinned assets, workers, resource limits and license compliance.
---

# WASM Office Conversion

## Runtime supply chain
- Pin a specific runtime snapshot; never depend on a mutable "latest" alias without a SHA-256 manifest for every file.
- Download runtime assets at build time, verify exact byte size and SHA-256, and ship them same-origin.
- Do not fetch runtime code from a CDN during application use.
- Include upstream license texts, notices, source links and applicable source-offer information. Check the actual binary bundle's component notices before redistribution.

## Browser requirements
- Detect WebAssembly, Web Workers, SharedArrayBuffer and cross-origin isolation before starting the engine.
- Configure COOP/COEP and same-origin worker URLs.
- Keep the office runtime behind an adapter so it can be replaced without changing the product UI.
- Run the Office runtime in a worker. Do not block the main thread.
- Report first-time download size and engine readiness. A running engine is not necessarily fully cached; verify every pinned runtime asset.

## File lifecycle and safety
- Validate file extension, size and DOCX ZIP structure before passing data to the engine.
- Use unique temporary virtual filesystem paths; never derive paths directly from untrusted filenames.
- Remove input and output files from the WASM virtual filesystem in finally blocks.
- Bound file size, pages, execution time, parallel jobs and memory. Offer cancellation where supported.
- Handle engine crashes and allow initialization retry after a transient failure.

## Fidelity and validation
- Use LibreOffice export filters deliberately; verify PDF output signature.
- Test real DOCX fixtures: paragraphs, tables, page breaks, images, fonts, headers/footers and unusual layouts.
- Compare output visually against reference renders; document unsupported features.
- Test DOCX → PDF after the app has cached all runtime assets, with the network disabled.
