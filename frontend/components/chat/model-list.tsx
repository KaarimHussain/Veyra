"use client";

import { useMemo, useState } from "react";
import { Check, Eye, Hammer, Brain, AlertCircle, RefreshCw, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EnrichedModel } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ModelListProps {
  models: EnrichedModel[];
  selected: string | undefined;
  onSelect: (name: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
  loading: boolean;
  searchable?: boolean;
}

export function ModelList({
  models,
  selected,
  onSelect,
  onRefresh,
  refreshing,
  loading,
  searchable = false,
}: ModelListProps) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    if (!searchable || !query.trim()) return models;
    const q = query.toLowerCase();
    return models.filter(
      (m) => m.name.toLowerCase().includes(q) || m.family.toLowerCase().includes(q),
    );
  }, [models, query, searchable]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          Available models
          {models.length > 0 && (
            <span className="ml-1 text-muted-foreground/60">
              ({searchable && query ? `${filtered.length} / ` : ""}{models.length})
            </span>
          )}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh models"
        >
          <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
          <span>Refresh</span>
        </Button>
      </div>

      {searchable && models.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter models (e.g. claude, gpt, vision)…"
            className="h-8 pl-7 text-xs"
          />
        </div>
      )}

      <div className="max-h-[260px] overflow-y-auto rounded-md border border-border bg-background">
        {loading && models.length === 0 ? (
          <Placeholder text="Loading models…" />
        ) : filtered.length === 0 ? (
          <Placeholder text={query ? "No models match your filter." : "No models found."} />
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((m) => (
              <ModelRow
                key={m.name}
                model={m}
                selected={selected === m.name}
                onSelect={() => onSelect(m.name)}
              />
            ))}
          </ul>
        )}
      </div>

      <LegendRow />
    </div>
  );
}

function ModelRow({
  model,
  selected,
  onSelect,
}: {
  model: EnrichedModel;
  selected: boolean;
  onSelect: () => void;
}) {
  const c = model.capabilities;
  const browserReady = c.tools;

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "flex w-full items-center gap-2 px-2.5 py-2 text-left transition-colors hover:bg-muted/60",
          selected && "bg-muted",
        )}
      >
        <span
          className={cn(
            "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
            selected
              ? "border-brand bg-brand text-brand-foreground"
              : "border-border bg-background",
          )}
        >
          {selected && <Check className="h-2.5 w-2.5" />}
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-sm">{model.name}</span>
            {model.parameterSize && (
              <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-medium text-muted-foreground">
                {model.parameterSize}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <span>{model.family || "—"}</span>
            <span>·</span>
            <span>{formatBytes(model.size)}</span>
            {model.quantization && (
              <>
                <span>·</span>
                <span className="font-mono">{model.quantization}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <CapBadge active={c.tools} icon={<Hammer className="h-3 w-3" />} label="tools" />
          <CapBadge active={c.vision} icon={<Eye className="h-3 w-3" />} label="vision" />
          <CapBadge active={c.thinking} icon={<Brain className="h-3 w-3" />} label="thinking" />
          {!browserReady && (
            <span title="No tool-calling — agent may struggle with structured actions">
              <AlertCircle className="h-3 w-3 text-amber-500" />
            </span>
          )}
        </div>
      </button>
    </li>
  );
}

function CapBadge({
  active,
  icon,
  label,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <span
      title={`${label}: ${active ? "supported" : "not supported"}`}
      className={cn(
        "flex h-5 w-5 items-center justify-center rounded border text-[10px]",
        active
          ? "border-brand/40 bg-brand/15 text-brand-foreground/90 dark:text-brand"
          : "border-border bg-muted/40 text-muted-foreground/40",
      )}
    >
      {icon}
    </span>
  );
}

function LegendRow() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5 text-[11px] text-muted-foreground">
      <LegendItem icon={<Hammer className="h-3 w-3" />} label="tools" hint="required for browser actions" />
      <LegendItem icon={<Eye className="h-3 w-3" />} label="vision" hint="can see screenshots" />
      <LegendItem icon={<Brain className="h-3 w-3" />} label="thinking" hint="deliberate reasoning mode" />
    </div>
  );
}

function LegendItem({
  icon,
  label,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <span className="inline-flex items-center gap-1" title={hint}>
      <span className="flex h-3.5 w-3.5 items-center justify-center text-muted-foreground">
        {icon}
      </span>
      <span>{label}</span>
    </span>
  );
}

function Placeholder({ text }: { text: string }) {
  return <div className="px-3 py-6 text-center text-xs text-muted-foreground">{text}</div>;
}

function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / 1024 ** 2;
  return `${mb.toFixed(0)} MB`;
}
