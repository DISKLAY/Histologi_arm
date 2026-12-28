---
name: performance-budgets
description: Use for expensive document processing, OCR, rendering, compression or batch jobs.
---
# Performance budgets
- Define per-file byte limit, page limit, pixel limit, wall-clock timeout and concurrency budget.
- Prefer streaming or bounded temporary storage over unbounded memory buffers.
- Benchmark representative small, medium and worst-case documents.
- Avoid unbounded parallelism; PDF rendering and office conversion are CPU- and memory-intensive.
- Return clear errors for exceeded budgets; expose progress only when reliable.
- Treat cancellation and timeout as cleanup paths.
- Record performance measurements without collecting document content or personal data.
