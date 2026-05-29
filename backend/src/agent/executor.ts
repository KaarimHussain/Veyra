import type { Page } from 'playwright';
import { generateObject, generateText, type LanguageModel } from 'ai';
import { AgentStepDecisionSchema, type AgentStepDecision } from '../types/index.js';
import { EXECUTOR_SYSTEM, executorUserPrompt } from './prompts.js';
import { pageContext } from '../browser/actions.js';

export interface DecideOpts {
  model: LanguageModel;
  page: Page;
  task: string;
  plan: string[];
  history: string[];
  stepIndex: number;
  maxSteps: number;
  workingMemory?: string;
  loopWarning?: string;
  signal?: AbortSignal;
}

export async function decideNextStep(opts: DecideOpts): Promise<AgentStepDecision> {
  const ctx = await pageContext(opts.page);
  const userPrompt = executorUserPrompt({
    task: opts.task,
    plan: opts.plan,
    history: opts.history,
    pageContext: ctx,
    stepIndex: opts.stepIndex,
    maxSteps: opts.maxSteps,
    workingMemory: opts.workingMemory,
    loopWarning: opts.loopWarning,
  });

  const { object } = await generateObject({
    model: opts.model,
    schema: AgentStepDecisionSchema,
    system: EXECUTOR_SYSTEM,
    prompt: userPrompt,
    // Cap output: a decision JSON is ~200-600 tokens. 1500 leaves room for chain-of-thought
    // models without asking the provider for tens of thousands we don't need.
    maxOutputTokens: 1500,
    abortSignal: opts.signal,
    // One self-correction pass when the model produces invalid JSON / wrong shape.
    // Far more effective than blind retry — we feed the validator's complaint back.
    experimental_repairText: async ({ text, error }) => {
      const { text: repaired } = await generateText({
        model: opts.model,
        system:
          'You are repairing a previous invalid JSON response. ' +
          'Resend ONLY a single JSON object that matches the original schema. ' +
          'Do not include explanations or markdown fences.',
        prompt:
          `Your previous response was invalid:\n\n${text}\n\n` +
          `Validator error: ${error.message}\n\n` +
          `Remember: the "action" field MUST be an OBJECT, not a string. ` +
          `Example: { "thought": "…", "action": { "action": "click", "selector": "h3" } }\n\n` +
          `Resend the corrected JSON only.`,
        maxOutputTokens: 1500,
        abortSignal: opts.signal,
      });
      return repaired;
    },
  });

  return object;
}
