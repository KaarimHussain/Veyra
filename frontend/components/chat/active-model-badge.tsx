"use client";

import { Cpu, Cloud, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AgentConfig } from "@/lib/types";

interface ActiveModelBadgeProps {
  config: AgentConfig;
  onClick: () => void;
}

export function ActiveModelBadge({ config, onClick }: ActiveModelBadgeProps) {
  const provider = config.provider ?? "ollama";
  const model = config.model;
  const ready = provider === "ollama" ? Boolean(model) : Boolean(model && config.apiKey);

  const ProviderIcon = provider === "ollama" ? Cpu : provider === "openrouter" ? Sparkles : Cloud;
  const providerLabel =
    provider === "ollama"
      ? "Ollama"
      : provider === "openrouter"
        ? "OpenRouter"
        : provider === "openai"
          ? "OpenAI"
          : provider === "anthropic"
            ? "Anthropic"
            : "Custom";

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      className={cn(
        "h-7 max-w-[260px] gap-1.5 pl-2 pr-2.5 font-normal",
        !ready && "border-dashed text-muted-foreground",
      )}
      title={ready ? `${providerLabel} · ${model}` : "Click to configure"}
    >
      <ProviderIcon className="h-3 w-3 shrink-0 text-brand" />
      <span className="truncate text-xs">
        {ready ? prettyModelName(model!) : `Configure ${providerLabel}`}
      </span>
    </Button>
  );
}

function prettyModelName(model: string): string {
  // OpenRouter style: "anthropic/claude-haiku-4.5" → "claude-haiku-4.5"
  const slash = model.lastIndexOf("/");
  if (slash !== -1) return model.slice(slash + 1);
  return model;
}
