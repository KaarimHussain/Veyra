import { generateObject, type LanguageModel } from 'ai';
import { z } from 'zod';
import { PLANNER_SYSTEM } from './prompts.js';

const PlanSchema = z.object({ plan: z.array(z.string().min(1)).min(1).max(8) });

export async function planTask(model: LanguageModel, task: string, signal?: AbortSignal): Promise<string[]> {
  try {
    const { object } = await generateObject({
      model,
      schema: PlanSchema,
      system: PLANNER_SYSTEM,
      prompt: `Task: ${task}`,
      maxOutputTokens: 800,
      abortSignal: signal,
    });
    return object.plan;
  } catch {
    return [`Research and answer: ${task}`, 'Summarize findings to the user'];
  }
}
