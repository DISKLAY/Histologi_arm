---
name: offline-pwa
description: Design, implement, and verify an installable local-first PWA that works after the first complete load without a backend or runtime network access.
---

# Offline PWA

## Non-negotiable properties
- The browser is the execution environment. Never introduce a document-processing backend, API upload endpoint, telemetry, analytics, remote fonts, or runtime CDN.
- User documents and extracted content stay in memory and never enter Cache Storage, IndexedDB, localStorage, logs, or network requests unless the user explicitly asks for a future local-save feature.
- Bundle all JS, CSS, workers, fonts, WASM and OCR data same-origin. Pin external runtime assets at build time and verify SHA-256.
- Make the initial download explicit in the UI. Do not claim offline readiness until every required runtime asset has been cached and verified.

## Service worker
- Use versioned cache names and a clear update/cleanup policy.
- Cache app shell, hashed JS/CSS chunks, worker scripts, icons, manifest and pinned runtime assets.
- Never cache user documents or arbitrary blobs.
- Provide deterministic offline navigation fallback; do not silently serve stale application code when a new release is required.
- Handle quota failures: the app may remain usable online, but must not claim it is ready offline.
- Test first install, reload after controller claim, offline navigation, updates, cache eviction and storage persistence.

## Cross-origin isolation
- LibreOffice WebAssembly pthreads require SharedArrayBuffer and cross-origin isolation.
- Verify COOP: same-origin and COEP: require-corp on the top-level document.
- If the static host cannot set these headers, evaluate a service-worker header shim; verify it in a real browser against a plain static server, not a dev server that already sets the headers.
- Detect unsupported browsers and show a useful message; do not silently fall back to server conversion.

## Definition of done
1. Open the app online and wait until all engines show a verified cached/ready state.
2. Disable the network and reload.
3. Exercise every operation and confirm generated files are valid.
4. Inspect Network: no requests to external domains.
5. Inspect Cache Storage: only application assets and pinned engines, no user documents.
6. Verify that app updates replace stale caches safely.
