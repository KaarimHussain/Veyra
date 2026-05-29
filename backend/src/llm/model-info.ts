import { OllamaAdminClient, normalizeCapabilities, type EnrichedModel } from './ollama.js';

interface CacheEntry {
  at: number;
  data: EnrichedModel[];
}

const TTL_MS = 60_000;
let cache: CacheEntry | null = null;

export async function getEnrichedModels(force = false): Promise<EnrichedModel[]> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.data;

  const client = new OllamaAdminClient({
    baseUrl: process.env.OLLAMA_BASE_URL,
  });

  const list = await client.listModelsRaw();

  const enriched = await Promise.all(
    list.map(async (m): Promise<EnrichedModel> => {
      let capabilities: string[] = [];
      try {
        const show = await client.show(m.name);
        capabilities = show.capabilities ?? [];
      } catch {
        capabilities = [];
      }
      return {
        name: m.name,
        size: m.size,
        family: m.details?.family ?? 'unknown',
        parameterSize: m.details?.parameter_size ?? '',
        quantization: m.details?.quantization_level ?? '',
        capabilities: normalizeCapabilities(capabilities),
        raw: capabilities,
      };
    }),
  );

  cache = { at: Date.now(), data: enriched };
  return enriched;
}

export function invalidateModelCache(): void {
  cache = null;
}
