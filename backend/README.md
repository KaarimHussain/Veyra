# veyra-agent

Backend for **Veyra** — autonomous AI browser agent. Fastify + TypeScript + Playwright, with all LLM calls routed through the Vercel AI SDK so the same agent loop works against Ollama (local), OpenRouter (400+ models under one key), or any OpenAI-compatible endpoint.

## Quick start

```bash
cd backend
cp .env.example .env
npm install        # also installs Playwright Chromium
npm run dev
```

Server listens on `http://localhost:3001` and accepts CORS from `http://localhost:3000`.

### Prereqs

- Node.js 20+
- For local AI: [Ollama](https://ollama.com) running with at least one model pulled (e.g. `ollama pull qwen2.5:7b`)
- For BYOK: an OpenRouter / OpenAI / Anthropic key

## API

### `POST /api/task`

Start an agent run. Responds with an SSE stream of typed events.

```jsonc
{
  "task": "Find the top 3 results on Hacker News and summarize them.",
  "config": {                       // optional — defaults to local Ollama
    "provider": "openrouter",       // ollama | openrouter | openai | anthropic | custom
    "model": "anthropic/claude-haiku-4.5",
    "apiKey": "sk-or-…",            // for BYOK providers
    "baseUrl": "https://..."        // for custom / direct providers
  }
}
```

SSE event types:

| Event | Payload | Meaning |
| --- | --- | --- |
| `thinking` | `{ content: string }` | Agent reasoning, planning, or self-narration |
| `action` | `{ action, detail, screenshot? }` | Browser action being performed (screenshot inlined as base64 JPEG) |
| `result` | `{ content: string }` | Final answer (markdown-formatted) |
| `error` | `{ message: string }` | Fatal error |
| `done` | — | Stream complete |

### `POST /api/abort/:sessionId`

Abort a running session.

### `GET /api/health`

Process health + Ollama connectivity + locally-available models with capability flags.

### `GET /api/models?provider=ollama|openrouter[&refresh=1]`

Enriched model list. Pass `x-openrouter-key` header to authenticate the OpenRouter catalog request for free-tier ranking.

## Layout

```
src/
  server.ts             Fastify entrypoint
  routes/               HTTP routes (task SSE, health, models)
  agent/
    index.ts            Loop: plan → step → execute, with guards
    planner.ts          generateObject + Zod plan schema
    executor.ts         generateObject + experimental_repairText
    prompts.ts          System + user prompt builders
  llm/
    index.ts            Provider factory → Vercel AI SDK LanguageModel
    ollama.ts           Native client (admin: list / show only)
    openrouter.ts       /api/v1/models catalog with capability mapping
    model-info.ts       Ollama enriched-model cache
  browser/
    index.ts            Singleton manager + per-session contexts
    actions.ts          navigate / click / type / extract / scroll / screenshot / wait / finish
    stealth.ts          UA + Sec-Ch-Ua + init scripts + launch args
  stream/sse.ts         Reply hijack + heartbeat + raw socket writer
  types/index.ts        Zod schemas (TaskRequest, BrowserAction, AgentStepDecision)
```

## Agent loop guarantees

- **Token budget cap** on every LLM call (`maxOutputTokens` 800 planner / 1500 executor) — no provider rejections for over-asking.
- **Self-correction** via `experimental_repairText` — invalid JSON gets one repair pass with the validator error fed back, not blind retries.
- **Working memory** — the freshest extracted page content is surfaced verbatim to the next decision; history just records "stored N chars" so the agent never re-extracts content it already has.
- **Loop detection** — three identical action signatures in a row triggers a directive to change tack or call `finish`.
- **Circuit breaker** — three identical errors in a row aborts the run cleanly with the underlying cause.
- **Step pause** (`STEP_PAUSE_MS`, default 250ms) — gives APIs breathing room. Exponential backoff on transient errors.
- **Abort** propagates through `AbortController` to every LLM and Playwright call.

## Browser stealth

- Pinned **Chrome 131** UA with matching `Sec-Ch-Ua` client hints.
- Realistic `Accept`, `Accept-Language`, `Sec-Fetch-*` headers on every request.
- Init scripts patch `navigator.webdriver`, `window.chrome`, `navigator.plugins`, `navigator.languages`, `permissions.query('notifications')`, WebGL vendor/renderer, `hardwareConcurrency`, `deviceMemory`.
- Launch flags disable `AutomationControlled` and the usual telltale automation features.
- Agent is instructed to use **DuckDuckGo** (not Google) and to direct-navigate to known destinations (Wikipedia, GitHub, NPM, MDN) to skip search engines entirely when possible.

## Env vars

```env
PORT=3001
HOST=0.0.0.0

OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_DEFAULT_MODEL=qwen2.5:7b

BROWSER_HEADLESS=true              # false to watch the agent live

CORS_ORIGIN=http://localhost:3000

MAX_AGENT_STEPS=25
STEP_TIMEOUT_MS=45000
STEP_PAUSE_MS=250

# Optional — added to OpenRouter analytics headers
OPENROUTER_REFERER=http://localhost:3000
OPENROUTER_APP_NAME=Veyra
```
