export type StreamEvent =
  | { type: "thinking"; content: string }
  | { type: "action"; action: string; detail: string; screenshot?: string }
  | { type: "result"; content: string }
  | { type: "error"; message: string }
  | { type: "done" };

export type Provider = "ollama" | "openrouter" | "openai" | "anthropic" | "custom";

export interface AgentConfig {
  provider?: Provider;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

export interface ChatTurn {
  id: string;
  task: string;
  events: StreamEvent[];
  status: "streaming" | "done" | "error" | "aborted";
  startedAt: number;
}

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
