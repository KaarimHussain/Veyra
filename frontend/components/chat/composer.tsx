"use client";

import { useEffect, useRef } from "react";
import { ArrowUp, CornerDownLeft, Square } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ComposerProps {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onAbort: () => void;
  isStreaming: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function Composer({
  value,
  onChange,
  onSubmit,
  onAbort,
  isStreaming,
  disabled,
  placeholder,
}: ComposerProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const submit = () => {
    if (isStreaming || disabled) return;
    if (!value.trim()) return;
    onSubmit();
  };

  const canSend = value.trim().length > 0 && !disabled && !isStreaming;

  return (
    <div
      className={cn(
        "group relative flex flex-col rounded-4xl border border-border/70 bg-card p-1",
        "shadow-[0_4px_24px_-12px_rgba(0,0,0,0.12)] transition-all duration-200",
        "focus-within:border-brand/40 focus-within:shadow-[0_8px_32px_-12px_rgba(0,0,0,0.18)]",
        "dark:shadow-[0_4px_24px_-12px_rgba(0,0,0,0.5)] dark:focus-within:shadow-[0_8px_32px_-12px_rgba(0,0,0,0.7)]",
      )}
    >
      <Textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder ?? "Ask Veyra to research, browse, or do something on the web…"}
        rows={1}
        disabled={disabled}
        className={cn(
          "min-h-[56px] max-h-[260px] resize-none rounded-3xl border-0 bg-transparent",
          "px-6 pt-5 pb-3 text-[15px] leading-relaxed shadow-none",
          "placeholder:text-muted-foreground/70",
          "focus-visible:border-0 focus-visible:ring-0",
        )}
      />

      <div className="flex items-end justify-between gap-3 px-5 pb-4 pt-3">
        <div className="flex min-w-0 items-center gap-3 pl-1.5 text-[11px] text-muted-foreground">
          <span className="hidden items-center gap-1 sm:inline-flex">
            <CornerDownLeft className="h-3 w-3" />
            <span>
              <kbd className="font-sans">Enter</kbd> to send
            </span>
          </span>
          <span className="hidden text-muted-foreground/60 sm:inline">·</span>
          <span className="hidden sm:inline">
            <kbd className="font-sans">Shift</kbd>
            <span className="mx-0.5">+</span>
            <kbd className="font-sans">Enter</kbd> for newline
          </span>
          {value.length > 600 && (
            <>
              <span className="text-muted-foreground/60">·</span>
              <span className="tabular-nums">{value.length} chars</span>
            </>
          )}
        </div>

        {isStreaming ? (
          <button
            type="button"
            onClick={onAbort}
            aria-label="Stop"
            title="Stop (Esc)"
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
              "bg-destructive/15 text-destructive transition-all",
              "hover:bg-destructive/25 active:scale-95",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40",
            )}
          >
            <Square className="h-3.5 w-3.5" fill="currentColor" />
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label="Send"
            title="Send (Enter)"
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
              canSend
                ? "bg-brand text-brand-foreground shadow-sm hover:bg-brand/90 active:scale-95"
                : "bg-muted text-muted-foreground/50",
            )}
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
          </button>
        )}
      </div>
    </div>
  );
}
