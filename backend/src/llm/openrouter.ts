import type { EnrichedModel, ModelCapabilities } from './ollama.js';

interface OpenRouterModel {
  id: string;
  name: string;
  context_length: number;
  pricing: { prompt: string; completion: string };
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  supported_parameters?: string[];
  top_provider?: { context_length?: number; max_completion_tokens?: number };
}

interface OpenRouterListResponse {
  data: OpenRouterModel[];
}

interface CacheEntry {
  at: number;
  data: EnrichedModel[];
}

const TTL_MS = 60_000 * 30; // OpenRouter's catalog rarely changes — cache 30 min
let cache: CacheEntry | null = null;

export async function getOpenRouterModels(opts: { force?: boolean; apiKey?: string } = {}): Promise<EnrichedModel[]> {
  if (!opts.force && cache && Date.now() - cache.at < TTL_MS) return cache.data;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.apiKey) headers.Authorization = `Bearer ${opts.apiKey}`;

  const res = await fetch('https://openrouter.ai/api/v1/models', { headers });
  if (!res.ok) throw new Error(`OpenRouter list failed: ${res.status}`);
  const body = (await res.json()) as OpenRouterListResponse;

  const enriched = body.data.map((m): EnrichedModel => {
    const inputs = new Set(m.architecture?.input_modalities ?? []);
    const params = new Set(m.supported_parameters ?? []);
    const capabilities: ModelCapabilities = {
      vision: inputs.has('image'),
      tools: params.has('tools') || params.has('tool_choice'),
      thinking: params.has('reasoning') || params.has('include_reasoning'),
      embedding: false,
      completion: true,
    };

    const [org, ...rest] = m.id.split('/');
    const family = rest.length ? (org ?? 'unknown') : 'openrouter';

    return {
      name: m.id,
      size: 0,
      family,
      parameterSize: '',
      quantization: '',
      capabilities,
      raw: [...inputs, ...params],
    };
  });

  cache = { at: Date.now(), data: enriched };
  return enriched;
}

export function invalidateOpenRouterCache(): void {
  cache = null;
}
