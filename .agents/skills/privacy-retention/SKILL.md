---
name: privacy-retention
description: Use when designing storage, logging, temporary files, analytics, accounts or privacy claims for document processing.
---
# Privacy and retention
- State precisely where documents travel: browser, application server, converter and any external provider.
- Never claim browser-only processing when files are uploaded to the server.
- Default to no persistent storage; use unique temporary directories and deterministic cleanup.
- Keep telemetry free of file content, names, extracted text and sensitive metadata.
- Document exceptions such as proxy logs, crash dumps, temporary disks and backups.
- Decide retention explicitly before introducing queues, accounts, history or document sharing.
