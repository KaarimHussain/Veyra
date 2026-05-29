# Veyra

**An autonomous AI browser agent.** Give it a task in plain English — Veyra plans, drives a real Chromium browser, and streams its reasoning back to you live.

```
veyra/
├── backend/    Fastify + Playwright + Vercel AI SDK (port 3001)
└── frontend/   Next.js 16 + Tailwind v4 + shadcn/ui (port 3000)
```

---

## What Veyra does today

### Agent core

- **Planner → Executor loop** — every task is decomposed into 2–6 concrete steps, then executed one decision at a time against a real browser
- **Structured outputs via Vercel AI SDK** — every LLM call is validated against a Zod schema with automatic JSON extraction and self-correction
- **Working memory** — content extracted from a page is surfaced verbatim to the next decision instead of being summarized, so the agent doesn't re-extract the same data on every step
- **Loop detection** — if the agent repeats the same action three times in a row, it gets a directive to change tack or call `finish` with what it already knows
- **Circuit breaker** — three identical errors in a row aborts the run with a clear message instead of burning the whole step budget on calls that can't succeed
- **Self-correction** — invalid JSON or wrong-shape responses are repaired by feeding the validator's error back to the model in one extra turn, not by blind retries
- **Token budget caps** — every LLM call is bounded to a sensible `maxOutputTokens` (800 for the planner, 1500 for the executor), so OpenRouter doesn't reject calls for asking too many tokens at once

### Browser & stealth

- **Playwright Chromium**, persistent context per session, cleaned up on abort or completion
- **Stealth hardening** — pinned Chrome 131 User-Agent with matching `Sec-Ch-Ua` client hints, realistic `Accept` / `Accept-Language` / `Sec-Fetch-*` headers, viewport + timezone + locale tuned for "looks like a real Windows desktop"
- **Init-script patches** for the seven biggest Playwright leaks: `navigator.webdriver`, missing `window.chrome`, empty `plugins`, `navigator.languages`, `permissions.query('notifications')`, WebGL `UNMASKED_VENDOR/RENDERER`, `hardwareConcurrency` + `deviceMemory`
- **Launch flags** disable `AutomationControlled` and the usual telltale automation flags
- **CAPTCHA avoidance** — Veyra is instructed to use DuckDuckGo's HTML endpoint (which doesn't gate agents) instead of Google, and to navigate directly when the destination is obvious (Wikipedia, GitHub, NPM, MDN)

### LLM providers

One unified `LanguageModel` interface (Vercel AI SDK) over five provider paths:

| Provider | Models | Use case |
| --- | --- | --- |
| **Ollama** (local) | Anything you've pulled — Qwen, Llama, Gemma, DeepSeek, etc. | Free, private, offline |
| **OpenRouter** | 400+ models (GPT, Claude, Gemini, Grok, DeepSeek, open-source) under one key | Production / quality |
| **OpenAI** (direct) | OpenAI's full catalog | If you already have an OpenAI key |
| **Anthropic** (direct) | Claude family | If you already have an Anthropic key |
| **Custom** | Any OpenAI-compatible endpoint | LiteLLM, vLLM, Together, Fireworks, etc. |

### Page extraction

- **Clean content extraction** — strips `<nav>`, `<aside>`, `<footer>`, `<header>`, `<script>`, `<style>`, plus Wikipedia chrome (`.navbox`, `.toc`, `.reflist`, etc.) before reading
- **Smart root selection** — prefers `<main>`, `<article>`, `[role="main"]`, `#mw-content-text`, falling back to `<body>` only as a last resort
- **Tight page snapshot** for every step — URL, title, top 8 headings, and a 600-char preview of cleaned main content (not 3000 chars of raw nav slop)
- **Whitespace normalization** that preserves paragraph breaks but collapses runs of empty space

### Streaming UI

- **Server-Sent Events** — every thought and action streams to the UI the moment it happens (`thinking`, `action`, `result`, `error`, `done`)
- **Inline JPEG screenshots** at base64 on every action event so you can see what the agent sees
- **Live step counter + elapsed time** in the status line — counts up while streaming, freezes when done
- **Action labels** are humanized: `Searched for "Tokyo weather"` instead of `Type "Tokyo weather" into textarea[name="q"] and submit`
- **Markdown rendering** of final answers (bold, bullets, tables, code, links) via `react-markdown` + `remark-gfm`

### Frontend ergonomics

- **Active model badge** in the header — glance to know what's running, click to open settings
- **New chat** button to clear the transcript without a refresh
- **Smart auto-scroll** — follows new content when you're at the bottom, leaves you alone when you scroll up to re-read, surfaces a "Jump to latest" pill to bring you back
- **Copy button** on every final answer
- **Esc to stop** while streaming (ignored when focus is in the composer so it doesn't fight typing)
- **localStorage persistence** of provider + model + API key + base URL — set it once, no re-entry on refresh, "Reset" button in settings to clear
- **Dark mode** with init-script handling (no flash on load, respects `prefers-color-scheme`)
- **Composer** styled like Claude/ChatGPT — elevated rounded card, blended textarea, circular send button with morphing stop state

### Settings panel

- **Provider switcher** with per-provider hints
- **Top picks for Veyra** when on OpenRouter — three curated cards (Gemini 2.5 Flash for speed, Claude Haiku 4.5 for quality, DeepSeek V3.1 for value) with pricing surfaced inline
- **Live model catalog** for both Ollama (via `client.show()` per model) and OpenRouter (`/api/v1/models`), cached server-side
- **Capability badges** on every model row — tools, vision, thinking — derived from Ollama's `capabilities` field or OpenRouter's `architecture.input_modalities` + `supported_parameters`
- **Searchable** OpenRouter list (filter by name or family) so the ~400 catalog stays usable
- **Refresh button** invalidates the cache and re-fetches

### Backend HTTP surface

- `POST /api/task` — start an agent run, SSE stream back
- `POST /api/abort/:sessionId` — abort an in-flight run
- `GET /api/health` — process health + Ollama connectivity + enriched local models
- `GET /api/models?provider=ollama|openrouter[&refresh=1]` — enriched model list for the selected provider

---

## Architecture at a glance

```
                      ┌──────────────────────────────────┐
                      │  Next.js frontend (port 3000)    │
                      │  - Chat UI, settings, streaming  │
                      │  - localStorage config           │
                      └──────────────┬───────────────────┘
                                     │ SSE / fetch
                      ┌──────────────▼───────────────────┐
                      │  Fastify backend (port 3001)     │
                      │                                  │
                      │  routes/task.ts   ── SSE stream  │
                      │  routes/health.ts                │
                      │  routes/models.ts                │
                      │                                  │
                      │  agent/                          │
                      │   ├─ planner.ts  (generateObject)│
                      │   ├─ executor.ts (generateObject │
                      │   │   + experimental_repairText) │
                      │   ├─ prompts.ts                  │
                      │   └─ index.ts    (loop + guards) │
                      │                                  │
                      │  llm/   (Vercel AI SDK)          │
                      │   ├─ index.ts    (provider factory)
                      │   ├─ ollama.ts   (admin: list/show)
                      │   ├─ openrouter.ts (catalog)     │
                      │   └─ model-info.ts (cache)       │
                      │                                  │
                      │  browser/                        │
                      │   ├─ index.ts   (singleton mgr)  │
                      │   ├─ actions.ts (nav/click/type/ │
                      │   │   extract/scroll/screenshot) │
                      │   └─ stealth.ts (init scripts +  │
                      │       headers + launch args)     │
                      │                                  │
                      │  stream/sse.ts  (hijacked socket │
                      │                  + heartbeat)    │
                      └──────────────┬───────────────────┘
                                     │ Playwright CDP
                      ┌──────────────▼───────────────────┐
                      │  Chromium (headless by default)  │
                      └──────────────────────────────────┘

LLM calls fan out to: Ollama (local) │ OpenRouter │ OpenAI │ Anthropic │ Custom
```

---

## Quick start

```bash
# from repo root
npm run install:all            # installs root + backend + frontend
cp backend/.env.example backend/.env

# make sure Ollama has at least one model pulled (if you want local)
ollama pull qwen2.5:7b

# start both servers
npm run dev                    # or: npm run veyra
```

Open `http://localhost:3000`. Click the settings gear, pick a provider, add your key if needed, and run a task.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `npm run veyra` | Start backend + frontend in parallel with prefixed output |
| `npm run backend` | Backend only |
| `npm run frontend` | Frontend only |
| `npm run build` | Build both for production |
| `npm run start` | Run both in production mode after build |
| `npm run typecheck` | TypeScript check across both packages |
| `npm run install:all` | Install root + backend + frontend deps |

### Backend env vars (`backend/.env`)

```env
PORT=3001
HOST=0.0.0.0

OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_DEFAULT_MODEL=qwen2.5:7b

BROWSER_HEADLESS=true              # set false to watch the agent work

CORS_ORIGIN=http://localhost:3000

MAX_AGENT_STEPS=25                 # step budget per task
STEP_TIMEOUT_MS=45000
STEP_PAUSE_MS=250                  # breathing room between LLM calls
```

---

## API quick reference

### `POST /api/task`

```jsonc
{
  "task": "What's the current weather in Tokyo? Check a weather site.",
  "config": {
    "provider": "openrouter",
    "apiKey": "sk-or-...",
    "model": "anthropic/claude-haiku-4.5"
  }
}
```

Response: SSE stream. Each event has the standard `event:` + `data:` lines:

```
event: thinking
data: { "type": "thinking", "content": "Planning the task…" }

event: action
data: { "type": "action", "action": "navigate", "detail": "Opened weather.com", "screenshot": "data:image/jpeg;base64,..." }

event: result
data: { "type": "result", "content": "The current weather in Tokyo is 30°C…" }

event: done
data: { "type": "done" }
```

### `POST /api/abort/:sessionId`

Abort a running session. Returns `{ "ok": true }`.

### `GET /api/health`

Process health, Ollama connectivity, list of locally available models with capability flags.

### `GET /api/models?provider=ollama|openrouter[&refresh=1]`

Enriched model list for the selected provider. OpenRouter calls can pass the user's API key as `x-openrouter-key` header to unlock free-tier ranking on the catalog.

---

## Roadmap

The direction Veyra is heading next:

1. **Multimodal task inputs** — accept images, PDFs, and Markdown files attached to a task so the agent can ground its work in user-provided context, not just web pages.
2. **Report generation** — produce structured PDF and Markdown reports of completed research, with citations back to the pages Veyra visited.
3. **Multi-channel social posting *(marketing-focused)*** — given assets and copy, publish coordinated posts across the user's connected social accounts autonomously. This is the headline use case for marketers and small teams.
4. **Autonomous website testing** — crawl a target site, exercise key flows, and return actionable feedback on UX, accessibility, and performance.
5. **Data gathering at scale** — repeatable, structured scraping pipelines configurable from the chat UI, with deduplication and export.
6. **Form filling** — handle multi-step web forms (signup, application, intake) end-to-end given a profile / dataset.
7. **Bring-your-own-context** — agency, company, and brand customization: ingest internal docs, tone-of-voice guides, and product data so the agent reasons and acts inside that context instead of generic web knowledge.

---

## Tech stack

**Backend** — Node.js 20+, Fastify, TypeScript (strict), Vercel AI SDK 5, Playwright, Zod 4, Ollama SDK (admin only).

**Frontend** — Next.js 16, React 19, Tailwind CSS 4, shadcn/ui, lucide-react, react-markdown + remark-gfm.

**Providers** — Ollama (local), OpenRouter (400+ models), or any OpenAI-compatible endpoint.
