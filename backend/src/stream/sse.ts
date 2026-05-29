import type { FastifyReply } from 'fastify';
import type { StreamEvent } from '../types/index.js';

export class SSEStream {
  private closed = false;
  private heartbeat?: NodeJS.Timeout;

  constructor(private reply: FastifyReply) {
    // Take ownership of the raw socket so Fastify doesn't try to send its own response.
    reply.hijack();
    reply.raw.setHeader('Content-Type', 'text/event-stream');
    reply.raw.setHeader('Cache-Control', 'no-cache, no-transform');
    reply.raw.setHeader('Connection', 'keep-alive');
    reply.raw.setHeader('X-Accel-Buffering', 'no');
    // CORS — Fastify's cors plugin no longer runs once we hijack, so set them manually.
    const origin = process.env.CORS_ORIGIN?.split(',')[0]?.trim() ?? 'http://localhost:3000';
    reply.raw.setHeader('Access-Control-Allow-Origin', origin);
    reply.raw.setHeader('Access-Control-Allow-Credentials', 'true');
    reply.raw.writeHead(200);
    reply.raw.flushHeaders?.();

    this.heartbeat = setInterval(() => {
      if (!this.closed) this.reply.raw.write(`: ping\n\n`);
    }, 15000);

    reply.raw.on('close', () => this.dispose());
  }

  send(event: StreamEvent): void {
    if (this.closed) return;
    const payload = JSON.stringify(event);
    this.reply.raw.write(`event: ${event.type}\n`);
    this.reply.raw.write(`data: ${payload}\n\n`);
  }

  end(): void {
    if (this.closed) return;
    this.send({ type: 'done' });
    this.dispose();
    this.reply.raw.end();
  }

  get isClosed(): boolean {
    return this.closed;
  }

  onAbort(cb: () => void): void {
    this.reply.raw.on('close', cb);
  }

  private dispose(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.heartbeat) clearInterval(this.heartbeat);
  }
}
