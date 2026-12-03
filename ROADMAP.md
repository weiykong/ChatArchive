# Roadmap

## Supported today

Export adapters exist for ChatGPT, Gemini, Claude, DeepSeek, Perplexity, Grok, Mistral, HuggingChat, Meta AI, Poe, Copilot, Phind, and You.com. Copilot, Grok, and DeepSeek are supported; they are not open work.

The popup exports Markdown, Obsidian Markdown, PDF, HTML, plain text, JSON, and CSV. The README support table is the current status matrix.

`src/core/platforms.ts` also names newer chat sites, playgrounds, and editor products. Those entries are not export adapters. Several of the editor products have no web chat a browser extension can read.

## Next

- Save DOM fixtures for Mistral, HuggingChat, Meta AI, Poe, Phind, and You.com. Those adapters have selectors and no fixture yet.
- Improve Markdown fidelity for tables and attachments.
- Add adapters only for hosts that actually render a chat in the browser, starting from the catalog in `src/core/platforms.ts` (Qwen, Kimi, ChatGLM, Doubao, MiniMax, Yuanbao, Yi, and the playground sites).
- Offer the TypeScript format helpers (JSONL, Parquet, RAG chunks) in the popup after they have fixture tests.

## Reliability

- CI runs the fixture suite on every push and pull request.
- The daily workflow runs the same suite and, when smoke URL secrets are set, live checks for ChatGPT, Gemini, and Perplexity. That job stores a screenshot and a DOM snapshot as workflow artifacts.
- Live runs compare strategy, source, authors, and message count with `tests/baselines/` and report drift.
- Still open: require a fixture for every adapter change, and extend live smoke past those three sites.

## Repair workflow

- The daily workflow opens a GitHub issue when the fixture suite or a live check fails.
- Adapter changes still need a human review.
- Automatic patch proposals are not implemented.
