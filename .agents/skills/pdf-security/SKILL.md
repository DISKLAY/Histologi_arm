---
name: pdf-security
description: Use for upload handling, parsing untrusted PDF or Office documents, invoking converters, temporary files and deployment hardening.
---
# PDF security
- Assume every uploaded document is malicious until parsed and bounded.
- Validate signatures and structure; filename, extension and client MIME are hints only.
- Enforce byte, page, pixel, archive expansion, execution-time and concurrency limits before expensive work.
- Use generated temporary paths; never concatenate user filenames into paths or shell commands.
- Invoke subprocesses with argument arrays, no shell, a timeout and minimal environment.
- Do not fetch URLs embedded in documents. Avoid SSRF and arbitrary external resource loading.
- Keep converters isolated from application secrets and internal networks.
- Remove temporary files on success, error, timeout and cancellation.
- Never log document bytes, filenames, extracted text or personal data.
- Public deployment requires TLS, rate limits, quotas, resource limits and a retention policy.
