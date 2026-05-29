"use client";

import { useState } from "react";
import { Brain, ChevronDown, ChevronRight, MousePointerClick, Image as ImageIcon, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StreamEvent } from "@/lib/types";

export function EventBlock({ event }: { event: StreamEvent }) {
  if (event.type === "thinking") return <ThinkingBlock content={event.content} />;
  if (event.type === "action") return <ActionBlock event={event} />;
  if (event.type === "error") return <ErrorBlock message={event.message} />;
  return null;
}

function ThinkingBlock({ content }: { content: string }) {
  return (
    <div className="flex gap-2 text-sm text-muted-foreground">
      <Brain className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
      <pre className="font-sans whitespace-pre-wrap leading-relaxed">{content}</pre>
    </div>
  );
}

function ActionBlock({
  event,
}: {
  event: Extract<StreamEvent, { type: "action" }>;
}) {
  const [open, setOpen] = useState(false);
  const hasShot = Boolean(event.screenshot);

  return (
    <div className="rounded-md border border-border bg-card/50 px-3 py-2 text-sm">
      <button
        type="button"
        onClick={() => hasShot && setOpen((o) => !o)}
        className={cn(
          "flex w-full items-center gap-2 text-left",
          hasShot ? "cursor-pointer" : "cursor-default",
        )}
      >
        <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-brand" />
        <span className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
          {event.action}
        </span>
        <span className="flex-1 truncate text-foreground">{event.detail}</span>
        {hasShot && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <ImageIcon className="h-3 w-3" />
            {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </span>
        )}
      </button>
      {open && event.screenshot && (
        <div className="mt-2 overflow-hidden rounded border border-border">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={event.screenshot} alt="agent view" className="w-full" />
        </div>
      )}
    </div>
  );
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
