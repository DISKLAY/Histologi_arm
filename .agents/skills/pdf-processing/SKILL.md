---
name: pdf-processing
description: Use for PDF parsing, merging, splitting, page operations, compression, rendering, or image conversion in PDF Workbench.
---
# PDF processing
- Read the PDF domain module and tests before choosing a library or changing behaviour.
- Treat malformed, encrypted, oversized and unusually large documents as adversarial inputs.
- Keep page numbering user-facing and 1-based; convert to 0-based only at the library boundary.
- Distinguish lossless optimization from lossy image recompression. Never label one as the other.
- Test empty inputs, single-page files, duplicate and overlapping ranges, out-of-bounds pages, bookmarks and metadata.
- Enforce file, page, pixel and time budgets; avoid unbounded parallelism.
- Reopen output with an independent parser and verify page count and expected content.
- Do not silently drop unsupported features; document them or fail clearly.
