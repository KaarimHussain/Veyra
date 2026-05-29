import type { FastifyInstance } from 'fastify';
import { OllamaAdminClient } from '../llm/ollama.js';
import { getEnrichedModels } from '../llm/model-info.js';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async () => {
    const ollama = new OllamaAdminClient({ baseUrl: process.env.OLLAMA_BASE_URL });

    let connected = false;
    let models: Awaited<ReturnType<typeof getEnrichedModels>> = [];

    try {
      connected = await ollama.ping();
      if (connected) {
        try {
          models = await getEnrichedModels();
        } catch {
          models = [];
        }
      }
    } catch {
      connected = false;
    }

    return {
      status: 'ok',
      uptime: process.uptime(),
      ollama: {
        baseUrl: process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434',
        connected,
        models,
      },
    };
  });
}
