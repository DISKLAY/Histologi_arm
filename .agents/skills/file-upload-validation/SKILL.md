---
name: file-upload-validation
description: Use when adding or changing file upload endpoints, multipart forms, archive handling or download responses.
---
# File upload and validation
- Enforce upload size limits while reading, not only after buffering the full body.
- Validate signatures and parseability; do not trust extensions or Content-Type.
- Validate count, page count, image dimensions, archive entries and aggregate size.
- Normalize output filenames; set Content-Disposition and X-Content-Type-Options.
- Reject empty, truncated, wrong-signature, oversized and unsupported files with clear 4xx responses.
- Keep errors useful but free of stack traces and internal paths.
- Add tests for invalid and valid fixtures.
