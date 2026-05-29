import { z } from 'zod';

export const ProviderSchema = z.enum(['ollama', 'openrouter', 'openai', 'anthropic', 'custom']);
export type Provider = z.infer<typeof ProviderSchema>;

export const AgentConfigSchema = z
  .object({
    provider: ProviderSchema.optional(),
    apiKey: z.string().optional(),
    model: z.string().optional(),
    baseUrl: z.string().url().optional(),
  })
  .optional();
export type AgentConfig = z.infer<typeof AgentConfigSchema>;

export const TaskRequestSchema = z.object({
  task: z.string().min(1, 'task is required'),
  config: AgentConfigSchema,
});
export type TaskRequest = z.infer<typeof TaskRequestSchema>;

export type StreamEvent =
  | { type: 'thinking'; content: string }
  | { type: 'action'; action: string; detail: string; screenshot?: string }
  | { type: 'result'; content: string }
  | { type: 'error'; message: string }
  | { type: 'done' };

export const BrowserActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('navigate'), url: z.string().url() }),
  z.object({ action: z.literal('click'), selector: z.string() }),
  z.object({ action: z.literal('type'), selector: z.string(), text: z.string(), submit: z.boolean().optional() }),
  z.object({ action: z.literal('extract'), selector: z.string().optional() }),
  z.object({ action: z.literal('scroll'), direction: z.enum(['up', 'down']).default('down'), amount: z.number().int().positive().optional() }),
  z.object({ action: z.literal('screenshot') }),
  z.object({ action: z.literal('wait'), ms: z.number().int().min(0).max(15000) }),
  z.object({ action: z.literal('finish'), answer: z.string() }),
]);
export type BrowserAction = z.infer<typeof BrowserActionSchema>;

export const AgentStepDecisionSchema = z.object({
  thought: z.string(),
  action: BrowserActionSchema,
});
export type AgentStepDecision = z.infer<typeof AgentStepDecisionSchema>;

// (LLM access is now via AI SDK LanguageModel — no custom client interface needed.)
