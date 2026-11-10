# 0017. OpenAI is the only LLM provider

- Date: 2026-11-10
- Status: Accepted

## Context
The PRD made the LLM provider configurable (OpenAI or Google Gemini) behind one interface. Two jobs use it: the SMS agent, which talks to people and must resist prompt injection, and post-call extraction. Anoch doesn't want frontier models for either.

## Decision
- Build only OpenAI, with no provider switch in env.
- SMS agent: `gpt-6.1-terra`. Post-call extraction: `gpt-6-luna` to start, moving to Terra if the extraction test set shows Luna getting cases wrong. No `gpt-6.1-sol`.
- One env var per job (`LLM_MODEL_SMS`, `LLM_MODEL_EXTRACTION`), so swapping models is config.
- The `Llm` interface stays free of OpenAI types, so callers and fakes don't depend on the SDK.

Pricing checked 2026-11-10 (per 1M tokens, input / cached input / output): Terra $1.00 / $0.05 / $5.00, Luna $0.10 / $0.01 / $0.50. The season estimate is about $5 for all LLM use.

## Alternatives considered
- Gemini. Dropped: its free tier uses your content to improve Google's products, which rules it out for family transcripts, and its paid tier offers nothing OpenAI doesn't.
- A provider switch kept for later. Dropped (YAGNI): the interface already keeps the SDK in one place.

## Consequences
Only `integrations/llm` imports `openai`. Changing provider later means one new implementation of the interface.
