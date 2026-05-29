import type { LanguageModel } from 'ai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { createOllama } from 'ollama-ai-provider-v2';
import type { AgentConfig } from '../types/index.js';

const DEFAULT_OPENROUTER_MODEL = 'openai/gpt-4o-mini';

export function createLLM(config: AgentConfig | undefined): LanguageModel {
  const provider = config?.provider ?? 'ollama';

  switch (provider) {
    case 'ollama': {
      const baseURL = (config?.baseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434').replace(/\/+$/, '');
      const ollama = createOllama({ baseURL: `${baseURL}/api` });
      return ollama(config?.model ?? process.env.OLLAMA_DEFAULT_MODEL ?? 'qwen2.5:7b');
    }

    case 'openrouter': {
      if (!config?.apiKey) throw new Error('apiKey required for openrouter');
      const openrouter = createOpenRouter({
        apiKey: config.apiKey,
        // OpenRouter uses these for free-tier ranking and analytics.
        headers: {
          'HTTP-Referer': process.env.OPENROUTER_REFERER ?? 'http://localhost:3000',
          'X-Title': process.env.OPENROUTER_APP_NAME ?? 'Veyra',
        },
      });
      return openrouter.chat(config.model ?? DEFAULT_OPENROUTER_MODEL);
    }

    // openai / anthropic / custom now route through OpenRouter-compatible endpoints
    // (kept for BYOK with non-OpenRouter providers — uses OpenRouter SDK with a custom baseURL)
    case 'openai':
    case 'anthropic':
    case 'custom': {
      if (!config?.apiKey) throw new Error(`apiKey required for provider "${provider}"`);
      if (!config?.model) throw new Error(`model required for provider "${provider}"`);
      const baseURL =
        config.baseUrl ??
        (provider === 'openai'
          ? 'https://api.openai.com/v1'
          : provider === 'anthropic'
            ? 'https://openrouter.ai/api/v1'
            : undefined);
      if (!baseURL) throw new Error(`baseUrl required for provider "${provider}"`);
      const client = createOpenRouter({
        apiKey: config.apiKey,
        baseURL,
      });
      return client.chat(config.model);
    }

    default:
      throw new Error(`unknown provider: ${provider satisfies never}`);
  }
}
