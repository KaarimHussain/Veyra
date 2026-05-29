import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { TaskRequestSchema } from '../types/index.js';
import { SSEStream } from '../stream/sse.js';
import { runAgent } from '../agent/index.js';

export const activeSessions = new Map<string, AbortController>();

export async function taskRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/task', async (req, reply) => {
    const parsed = TaskRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'invalid request', issues: parsed.error.issues });
    }

    const sessionId = randomUUID();
    const controller = new AbortController();
    activeSessions.set(sessionId, controller);

    const stream = new SSEStream(reply);
    stream.onAbort(() => controller.abort());

    stream.send({ type: 'thinking', content: `Session ${sessionId} started.` });

    try {
      await runAgent({
        task: parsed.data.task,
        config: parsed.data.config,
        sessionId,
        signal: controller.signal,
        emit: (e) => stream.send(e),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!controller.signal.aborted) stream.send({ type: 'error', message });
      else stream.send({ type: 'error', message: 'aborted' });
    } finally {
      activeSessions.delete(sessionId);
      stream.end();
    }
  });

  app.post<{ Params: { sessionId: string } }>('/api/abort/:sessionId', async (req, reply) => {
    const ctrl = activeSessions.get(req.params.sessionId);
    if (!ctrl) return reply.status(404).send({ error: 'session not found' });
    ctrl.abort();
    activeSessions.delete(req.params.sessionId);
    return reply.send({ ok: true });
  });
}
