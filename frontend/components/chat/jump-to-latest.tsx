"use client";

import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface JumpToLatestProps {
  visible: boolean;
  onClick: () => void;
}

export function JumpToLatest({ visible, onClick }: JumpToLatestProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Jump to latest"
      className={cn(
        "pointer-events-auto absolute left-1/2 z-10 flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground shadow-md transition-all",
        "hover:border-brand/40 hover:bg-card/90",
        visible ? "bottom-4 opacity-100" : "pointer-events-none bottom-0 opacity-0",
      )}
    >
      <ArrowDown className="h-3.5 w-3.5 text-brand" />
      Jump to latest
    </button>
  );
}
