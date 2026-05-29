import { randomUUID } from 'node:crypto';
import { browserManager } from '../browser/index.js';
import { executeAction } from '../browser/actions.js';
import { createLLM } from '../llm/index.js';
import type { AgentConfig, BrowserAction, StreamEvent } from '../types/index.js';
import { planTask } from './planner.js';
import { decideNextStep } from './executor.js';

export interface AgentRunOptions {
  task: string;
  config?: AgentConfig;
  sessionId?: string;
  signal: AbortSignal;
  emit: (event: StreamEvent) => void;
}

export interface AgentRunResult {
  sessionId: string;
  answer: string | null;
}

const MAX_STEPS = Number(process.env.MAX_AGENT_STEPS ?? 25);
const WORKING_MEMORY_CHARS = 3500;
const LOOP_THRESHOLD = 3;
const STEP_PAUSE_MS = Number(process.env.STEP_PAUSE_MS ?? 250);
const MAX_CONSECUTIVE_LLM_ERRORS = 3;
const ERROR_BACKOFF_MS = 1500;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new Error('aborted'));
    });
  });

interface WorkingMemoryEntry {
  source: string;
  content: string;
  step: number;
}

export async function runAgent(opts: AgentRunOptions): Promise<AgentRunResult> {
  const sessionId = opts.sessionId ?? randomUUID();
  const model = createLLM(opts.config);
  const history: string[] = [];
  const actionSignatures: string[] = [];
  let workingMemory: WorkingMemoryEntry | null = null;
  let answer: string | null = null;
  let consecutiveLlmErrors = 0;
  let lastLlmError: string | null = null;

  try {
    opts.emit({ type: 'thinking', content: 'Planning the task…' });
    const plan = await planTask(model, opts.task, opts.signal);
    opts.emit({ type: 'thinking', content: `Plan:\n${plan.map((s, i) => `${i + 1}. ${s}`).join('\n')}` });

    const { page } = await browserManager.acquireSession(sessionId);

    for (let i = 0; i < MAX_STEPS; i++) {
      if (opts.signal.aborted) throw new Error('aborted');

      // Tiny pause between steps — gives APIs breathing room and prevents
      // burning the entire step budget in a fraction of a second on errors.
      if (i > 0) await sleep(STEP_PAUSE_MS, opts.signal);

      const loopWarning = detectLoop(actionSignatures);

      let decision;
      try {
        decision = await decideNextStep({
          model,
          page,
          task: opts.task,
          plan,
          history,
          stepIndex: i,
          maxSteps: MAX_STEPS,
          workingMemory: workingMemory
            ? `(from step ${workingMemory.step}, source: ${workingMemory.source})\n${workingMemory.content}`
            : undefined,
          loopWarning: loopWarning ?? undefined,
          signal: opts.signal,
        });
        consecutiveLlmErrors = 0;
        lastLlmError = null;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const short = message.slice(0, 240);

        // Circuit breaker: identical-looking error repeating means something
        // structural is wrong (credits, rate limit, bad key). Bail instead of
        // burning the whole step budget on retries that can't possibly work.
        if (lastLlmError && lastLlmError === short) {
          consecutiveLlmErrors += 1;
        } else {
          consecutiveLlmErrors = 1;
          lastLlmError = short;
        }

        if (consecutiveLlmErrors >= MAX_CONSECUTIVE_LLM_ERRORS) {
          opts.emit({
            type: 'error',
            message: `LLM is failing repeatedly with the same error — stopping. ${short}`,
          });
          throw new Error(short);
        }

        // Otherwise back off briefly and try the next step.
        opts.emit({
          type: 'thinking',
          content: `Skipping step — LLM produced an unusable response (${short}). Backing off…`,
        });
        history.push(`step ${i + 1}: LLM error — ${short}`);
        await sleep(ERROR_BACKOFF_MS * consecutiveLlmErrors, opts.signal);
        continue;
      }

      opts.emit({ type: 'thinking', content: decision.thought });

      if (decision.action.action === 'finish') {
        answer = decision.action.answer;
        opts.emit({ type: 'action', action: 'finish', detail: 'Producing final answer' });
        opts.emit({ type: 'result', content: answer });
        break;
      }

      const sig = signatureFor(decision.action);
      actionSignatures.push(sig);

      const detail = describeAction(decision.action);
      try {
        const result = await executeAction(page, decision.action);
        opts.emit({
          type: 'action',
          action: decision.action.action,
          detail,
          screenshot: result.screenshot,
        });

        // Extractions become WORKING MEMORY — surfaced in full to the next prompt,
        // and kept OUT of history (history just notes "extracted N chars").
        if (decision.action.action === 'extract' && result.data) {
          workingMemory = {
            source: page.url(),
            content: result.data.slice(0, WORKING_MEMORY_CHARS),
            step: i + 1,
          };
          history.push(`step ${i + 1}: ${detail} → stored ${result.data.length} chars to working memory`);
        } else {
          history.push(`step ${i + 1}: ${detail} → ${result.summary}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        opts.emit({ type: 'action', action: decision.action.action, detail: `${detail} (failed: ${message})` });
        history.push(`step ${i + 1}: ${detail} → ERROR ${message}`);
      }
    }

    if (answer === null) {
      opts.emit({ type: 'thinking', content: 'Step budget exhausted; producing best-effort answer.' });
      const fallback = workingMemory
        ? `I ran out of steps before finalizing. Based on what I extracted:\n\n${workingMemory.content.slice(0, 1500)}`
        : history.length
          ? `I was unable to fully complete the task within the step budget. Here is what I observed:\n\n${history.slice(-5).join('\n')}`
          : 'I was unable to complete the task.';
      opts.emit({ type: 'result', content: fallback });
      answer = fallback;
    }

    return { sessionId, answer };
  } finally {
    await browserManager.releaseSession(sessionId);
  }
}

function signatureFor(action: BrowserAction): string {
  switch (action.action) {
    case 'navigate':
      return `navigate:${action.url}`;
    case 'click':
      return `click:${action.selector}`;
    case 'type':
      return `type:${action.selector}:${action.text}`;
    case 'extract':
      return `extract:${action.selector ?? '<body>'}`;
    case 'scroll':
      return `scroll:${action.direction}`;
    case 'screenshot':
      return 'screenshot';
    case 'wait':
      return `wait:${action.ms}`;
    case 'finish':
      return 'finish';
  }
}

function detectLoop(signatures: string[]): string | null {
  if (signatures.length < LOOP_THRESHOLD) return null;
  const recent = signatures.slice(-LOOP_THRESHOLD);
  const first = recent[0];
  if (recent.every((s) => s === first)) {
    return `You have just performed "${first}" ${LOOP_THRESHOLD} times in a row. The result is not changing. STOP repeating it — either (a) try a meaningfully different action, or (b) if you already have enough information in WORKING MEMORY, call {"action":"finish","answer":"…"} with what you know.`;
  }
  return null;
}

function describeAction(action: BrowserAction): string {
  switch (action.action) {
    case 'navigate':
      return `Opened ${humanizeUrl(action.url)}`;
    case 'click': {
      const target = readableTarget(action.selector);
      return `Clicked ${target}`;
    }
    case 'type': {
      const text = truncate(action.text, 60);
      if (action.submit) return `Searched for “${text}”`;
      const target = readableTarget(action.selector);
      return `Typed “${text}” into ${target}`;
    }
    case 'extract':
      return action.selector ? `Read content from ${readableTarget(action.selector)}` : 'Read the page';
    case 'scroll':
      return `Scrolled ${action.direction === 'up' ? 'up' : 'down'}`;
    case 'screenshot':
      return 'Captured the view';
    case 'wait':
      return `Waited ${(action.ms / 1000).toFixed(action.ms < 1000 ? 2 : 1)}s`;
    case 'finish':
      return 'Wrapped up';
  }
}

function humanizeUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    if (u.pathname === '/' || u.pathname === '') return host;
    const path = u.pathname.length > 28 ? u.pathname.slice(0, 25) + '…' : u.pathname;
    return host + path;
  } catch {
    return url;
  }
}

function readableTarget(selector: string): string {
  // Prefer the human label embedded in a selector when one exists.
  const text = selector.match(/text=["']([^"']+)["']/);
  if (text?.[1]) return `“${truncate(text[1], 40)}”`;
  const aria = selector.match(/aria-label=["']([^"']+)["']/);
  if (aria?.[1]) return `“${truncate(aria[1], 40)}”`;
  const placeholder = selector.match(/placeholder\*?=["']([^"']+)["']/);
  if (placeholder?.[1]) return `the “${truncate(placeholder[1], 30)}” field`;
  const name = selector.match(/name=["']([^"']+)["']/);
  if (name?.[1]) return `the ${name[1]} field`;
  // Otherwise fall back to a friendly tag noun.
  if (/^button/i.test(selector)) return 'a button';
  if (/^a(\b|\[)/i.test(selector)) return 'a link';
  if (/^input/i.test(selector)) return 'an input';
  if (/^h[1-6]/i.test(selector)) return 'a heading';
  // Last resort: show a short slice of the selector.
  return `\`${truncate(selector, 40)}\``;
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
