"use client";

import { useEffect, useState } from "react";
import { Loader2, CheckCircle2, CircleStop, Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChatTurn } from "@/lib/types";
import { EventBlock } from "./event-block";
import { Markdown } from "./markdown";

export function Turn({ turn }: { turn: ChatTurn }) {
  const result = turn.events.find((e) => e.type === "result");
  const events = turn.events.filter(
    (e) => e.type === "thinking" || e.type === "action" || e.type === "error",
  );
  const actionCount = turn.events.filter((e) => e.type === "action").length;

  return (
    <div className="flex flex-col gap-3">
      {/* user message */}
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">
          <p className="whitespace-pre-wrap text-sm">{turn.task}</p>
        </div>
      </div>

      {/* agent column */}
      <div className="flex flex-col gap-2 pl-1">
        <StatusLine turn={turn} actionCount={actionCount} />

        {events.length > 0 && (
          <div className="flex flex-col gap-2 border-l border-border/60 pl-3">
            {events.map((e, i) => (
              <EventBlock key={i} event={e} />
            ))}
          </div>
        )}

        {result && result.type === "result" && (
          <ResultBlock content={result.content} />
        )}
      </div>
    </div>
  );
}

function StatusLine({
  turn,
  actionCount,
}: {
  turn: ChatTurn;
  actionCount: number;
}) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <StatusIcon status={turn.status} />
      <span>{statusLabel(turn.status)}</span>
      {actionCount > 0 && (
        <>
          <span className="text-muted-foreground/40">·</span>
          <span>
            {actionCount} action{actionCount === 1 ? "" : "s"}
          </span>
        </>
      )}
      <span className="text-muted-foreground/40">·</span>
      <ElapsedTime
        startedAt={turn.startedAt}
        running={turn.status === "streaming"}
      />
    </div>
  );
}

function ElapsedTime({ startedAt, running }: { startedAt: number; running: boolean }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const elapsedMs = (running ? now : startedAt + (now - startedAt)) - startedAt;
  return <span className="tabular-nums">{formatElapsed(elapsedMs)}</span>;
}

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function ResultBlock({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="group relative mt-1 rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3 pr-10">
      <Markdown>{content}</Markdown>
      <button
        type="button"
        onClick={onCopy}
        title={copied ? "Copied" : "Copy answer"}
        aria-label="Copy answer"
        className={cn(
          "absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground opacity-0 transition-all hover:text-foreground group-hover:opacity-100",
          copied && "border-brand/50 text-brand opacity-100",
        )}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

function StatusIcon({ status }: { status: ChatTurn["status"] }) {
  if (status === "streaming")
    return <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />;
  if (status === "done")
    return <CheckCircle2 className="h-3.5 w-3.5 text-brand" />;
  return <CircleStop className="h-3.5 w-3.5 text-destructive" />;
}

function statusLabel(status: ChatTurn["status"]): string {
  switch (status) {
    case "streaming":
      return "Veyra is working…";
    case "done":
      return "Done";
    case "aborted":
      return "Stopped";
    case "error":
      return "Error";
  }
}
