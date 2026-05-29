import type { FastifyInstance } from 'fastify';
import { getEnrichedModels, invalidateModelCache } from '../llm/model-info.js';
import { getOpenRouterModels, invalidateOpenRouterCache } from '../llm/openrouter.js';

export async function modelsRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { refresh?: string; provider?: string } }>('/api/models', async (req, reply) => {
    const provider = req.query.provider ?? 'ollama';
    const refresh = req.query.refresh === '1';

    try {
      if (provider === 'openrouter') {
        if (refresh) invalidateOpenRouterCache();
        const apiKey = (req.headers['x-openrouter-key'] as string | undefined) ?? undefined;
        const models = await getOpenRouterModels({ force: refresh, apiKey });
        return { provider: 'openrouter', models };
      }

      if (refresh) invalidateModelCache();
      const models = await getEnrichedModels();
      return { provider: 'ollama', models };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.status(502).send({ error: `failed to query ${provider}`, message, models: [] });
    }
  });
}
