"use client";

import { Check, Gauge, Sparkles, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopPick {
  id: string;
  label: string;
  role: "speed" | "quality" | "value";
  blurb: string;
  pricing: string;
}

export const VEYRA_TOP_PICKS: TopPick[] = [
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    role: "speed",
    blurb: "Fastest end-to-end, strong structured output. Great default for everyday tasks.",
    pricing: "$0.30 / $2.50 per M tok",
  },
  {
    id: "anthropic/claude-haiku-4.5",
    label: "Claude Haiku 4.5",
    role: "quality",
    blurb: "Best tool-use + instruction following at this price tier. Picks the right action more often.",
    pricing: "$1.00 / $5.00 per M tok",
  },
  {
    id: "deepseek/deepseek-chat-v3.1",
    label: "DeepSeek V3.1",
    role: "value",
    blurb: "Open-source flagship. Capable enough for most tasks, costs almost nothing to run.",
    pricing: "$0.27 / $1.10 per M tok",
  },
];

const ROLE_META: Record<TopPick["role"], { icon: React.ComponentType<{ className?: string }>; label: string }> = {
  speed: { icon: Gauge, label: "Speed" },
  quality: { icon: Sparkles, label: "Quality" },
  value: { icon: Wallet, label: "Value" },
};

interface TopPicksProps {
  selected: string | undefined;
  onSelect: (id: string) => void;
}

export function TopPicks({ selected, onSelect }: TopPicksProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Sparkles className="h-3 w-3 text-brand" />
        <span>Top picks for Veyra</span>
      </div>
      <div className="grid grid-cols-1 gap-1.5">
        {VEYRA_TOP_PICKS.map((pick) => (
          <PickCard
            key={pick.id}
            pick={pick}
            selected={selected === pick.id}
            onSelect={() => onSelect(pick.id)}
          />
        ))}
      </div>
    </div>
  );
}

function PickCard({
  pick,
  selected,
  onSelect,
}: {
  pick: TopPick;
  selected: boolean;
  onSelect: () => void;
}) {
  const meta = ROLE_META[pick.role];
  const Icon = meta.icon;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "group flex items-start gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors",
        selected
          ? "border-brand bg-brand/10"
          : "border-border bg-background hover:border-brand/40 hover:bg-muted/50",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
          selected
            ? "border-brand bg-brand text-brand-foreground"
            : "border-border bg-muted text-muted-foreground group-hover:text-foreground",
        )}
        title={meta.label}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium">{pick.label}</span>
          <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {meta.label}
          </span>
          {selected && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-brand" />}
        </div>
        <p className="text-[11px] leading-snug text-muted-foreground">{pick.blurb}</p>
        <span className="font-mono text-[10px] text-muted-foreground/80">{pick.pricing}</span>
      </div>
    </button>
  );
}
