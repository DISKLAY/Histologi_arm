---
name: conversion-fidelity
description: Use when designing or evaluating DOCX-to-PDF, PDF-to-DOCX, OCR or document format conversion.
---
# Conversion fidelity
- Describe source and target format models before selecting a converter.
- DOCX → PDF is rendering; verify fonts, page breaks, tables, headers, footers, images and embedded objects.
- PDF → DOCX is reconstruction, not reversible conversion. PDF usually lacks semantic paragraphs, styles, table structure and reading order.
- Separate text extraction from OCR. A scanned page with no text layer has not been OCRed.
- Build fixtures for plain text, columns, tables, lists, headers/footers, mixed orientation, images and scans.
- Evaluate text completeness, reading order, page count, visual similarity and editability separately.
- Warn before download; never promise pixel-perfect Word output.
