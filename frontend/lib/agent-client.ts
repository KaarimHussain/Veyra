import type { AgentConfig, EnrichedModel, StreamEvent } from "./types";

export const AGENT_BASE_URL =
  process.env.NEXT_PUBLIC_AGENT_URL ?? "http://localhost:3001";

export interface RunTaskOpts {
  task: string;
  config?: AgentConfig;
  signal?: AbortSignal;
  onEvent: (event: StreamEvent) => void;
}

export async function runTask(opts: RunTaskOpts): Promise<void> {
  const res = await fetch(`${AGENT_BASE_URL}/api/task`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify({ task: opts.task, config: opts.config }),
    signal: opts.signal,
  });

  if (!res.ok || !res.body) {
    let detail = "";
    try {
      detail = await res.text();
    } catch {
      /* ignore */
    }
    throw new Error(`Agent request failed (${res.status}): ${detail || res.statusText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf("\n\n")) !== -1) {
        const rawEvent = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        const parsed = parseEvent(rawEvent);
        if (parsed) opts.onEvent(parsed);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* ignore */
    }
  }
}

function parseEvent(block: string): StreamEvent | null {
  const lines = block.split(/\r?\n/);
  let data = "";
  for (const line of lines) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("data:")) {
      data += line.slice(5).trimStart();
    }
  }
  if (!data) return null;
  try {
    return JSON.parse(data) as StreamEvent;
  } catch {
    return null;
  }
}

export interface HealthResponse {
  status: string;
  ollama: { baseUrl: string; connected: boolean; models: EnrichedModel[] };
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse | null> {
  try {
    const res = await fetch(`${AGENT_BASE_URL}/api/health`, { signal });
    if (!res.ok) return null;
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  }
}

export async function fetchModels(
  opts: { provider?: string; refresh?: boolean; apiKey?: string; signal?: AbortSignal } = {},
): Promise<EnrichedModel[]> {
  const params = new URLSearchParams();
  if (opts.provider) params.set("provider", opts.provider);
  if (opts.refresh) params.set("refresh", "1");
  const qs = params.toString();
  const url = `${AGENT_BASE_URL}/api/models${qs ? `?${qs}` : ""}`;
  const headers: Record<string, string> = {};
  if (opts.apiKey) headers["x-openrouter-key"] = opts.apiKey;
  const res = await fetch(url, { signal: opts.signal, headers });
  if (!res.ok) return [];
  const body = (await res.json()) as { models?: EnrichedModel[] };
  return body.models ?? [];
}
