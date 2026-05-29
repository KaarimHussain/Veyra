// Thin wrapper around the native Ollama client — used only for the
// /api/health and /api/models admin endpoints (list + show), which are
// outside the chat surface of the AI SDK.
import { Ollama, type ModelResponse, type ShowResponse } from 'ollama';

export interface ModelCapabilities {
  vision: boolean;
  tools: boolean;
  thinking: boolean;
  embedding: boolean;
  completion: boolean;
}

export interface EnrichedModel {
  name: string;
  size: number;
  family: string;
  parameterSize: string;
  quantization: string;
  capabilities: ModelCapabilities;
  raw: string[];
}

export class OllamaAdminClient {
  private client: Ollama;

  constructor(opts: { baseUrl?: string } = {}) {
    this.client = new Ollama({ host: opts.baseUrl ?? 'http://localhost:11434' });
  }

  async listModelsRaw(): Promise<ModelResponse[]> {
    const res = await this.client.list();
    return res.models;
  }

  async show(model: string): Promise<ShowResponse> {
    return this.client.show({ model });
  }

  async ping(): Promise<boolean> {
    try {
      await this.client.list();
      return true;
    } catch {
      return false;
    }
  }
}

export function normalizeCapabilities(raw: string[] | undefined): ModelCapabilities {
  const set = new Set(raw ?? []);
  return {
    vision: set.has('vision'),
    tools: set.has('tools'),
    thinking: set.has('thinking'),
    embedding: set.has('embedding'),
    completion: set.has('completion'),
  };
}
