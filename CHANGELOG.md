# Changelog

`manifest.json` is the version source of truth. Dates below are the git commits that introduced the change. The only git tag is `v1.11.0`; GitHub Releases are published by the tag workflow and are not created from this file alone.

## 1.13.0 (2026-09-18)

The manifest version moved from 1.0.0 to 1.13.0 in the September 2026 modernization commit. Work landed after 1.0.0 without intermediate version numbers, so it is recorded here.

- Privacy policy (2026-05-20), project website link (2026-06-03), and popup redesign (2026-06-04).
- Side panel with the same export actions as the popup. The release zip bundles that panel to JavaScript; Chrome cannot run the TypeScript source directly.
- `npm test` restored to the Node test runner after the Vitest migration (2026-10-10).
- Live structure drift checks against committed baselines (2026-10-11).
- Daily compatibility workflow fixes so a missing smoke-test secret or a multiline `if` does not fail the scheduled run (2026-11).
- A TypeScript catalog and extra format helpers (JSONL, Parquet, RAG chunks, and others) were added in the September commit. The popup still exports Markdown, Obsidian Markdown, PDF, HTML, plain text, JSON, and CSV. Hosts that appear only in that catalog do not have export adapters.

## 1.0.0 (2026-04-30)

The manifest version was reset from 1.11.0 to 1.0.0. That commit replaced the notes below with a single "Initial Chrome Web Store release" summary. This repository does not contain a Chrome Web Store listing URL.

Changes from the tagged 1.11.0 tree in that commit:

- Adapters for Mistral, HuggingChat, Meta AI, Poe, Copilot, Phind, and You.com.
- HTML, plain text, and CSV export, plus a local print view for PDF.
- Copy to clipboard (`Ctrl/Command+Shift+C` or `Command+Shift+C`).
- Persistent settings for format, filename template, message limit, scroll delay, and metadata (`chrome.storage`).
- Filename tokens `{platform}`, `{title}`, `{date}`, `{time}`, `{source}`, `{strategy}`, and `{count}`.

## 1.11.0 (2026-03-22)

Tagged `v1.11.0`. This is the first commit in the repository. The 1.4.0–1.11.0 notes were in that commit; they are not separate git tags.

- Added scheduled live smoke test infrastructure for ChatGPT, Gemini, and Perplexity.
- Added Playwright-based artifact capture with per-platform summaries and failure reports.
- Added tests for live smoke configuration, cookie parsing, and result validation.

## 1.10.0

- Added first-pass Perplexity support on `perplexity.ai`.
- Added Perplexity popup detection and regression coverage.

## 1.9.0

- Added first-pass Grok support on `grok.com`.
- Added Grok popup detection and regression coverage.

## 1.8.0

- Added first-pass DeepSeek support on `chat.deepseek.com`.
- DeepSeek now prefers API extraction from the current chat session.
- Added DeepSeek regression coverage and popup detection.

## 1.7.0

- Added Stop & Save for long-running DOM exports.
- Added a keyboard shortcut for partial save: `Ctrl/Command+Shift+S`.
- Added partial-export metadata and diagnostics.
- Added a background service worker to relay stop commands to the active export tab.

## 1.6.0

- Added state-first extraction paths for ChatGPT and Gemini.
- Added extraction source diagnostics (`api`, `state`, `dom`) to export summaries.
- Added stronger regression fixtures for state-backed exports.

## 1.5.0

- Added Obsidian Markdown export and optional metadata headers.
- Improved Markdown fidelity for links, ordered lists, blockquotes, and headings.
- Added export diagnostics and debug-report actions in the popup.
- Added a broken-export issue template and scheduled compatibility workflow.

## 1.4.0

- Refactored extraction logic into adapter-oriented content scripts.
- Added JSON export support.
- Added fixture-based extraction tests.
- Added CI workflow for test execution.
