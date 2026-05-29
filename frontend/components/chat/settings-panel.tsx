"use client";

import { useEffect, useRef, useState } from "react";
import { Cpu, Globe, Key, Settings, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AgentConfig, EnrichedModel, Provider } from "@/lib/types";
import { ModelList } from "./model-list";
import { TopPicks } from "./top-picks";

interface SettingsPanelProps {
  config: AgentConfig;
  onChange: (config: AgentConfig) => void;
  onReset: () => void;
  ollamaModels: EnrichedModel[];
  ollamaConnected: boolean;
  onRefreshOllama: () => void;
  refreshingOllama: boolean;
  loadingOllama: boolean;
  openRouterModels: EnrichedModel[];
  onRefreshOpenRouter: () => void;
  refreshingOpenRouter: boolean;
  loadingOpenRouter: boolean;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}

const PROVIDERS: { value: Provider; label: string; hint: string }[] = [
  { value: "ollama", label: "Ollama (local)", hint: "Runs models on your machine. Free, private." },
  { value: "openrouter", label: "OpenRouter", hint: "One key → 400+ models (GPT, Claude, Gemini, open-source)." },
  { value: "openai", label: "OpenAI (direct)", hint: "Direct OpenAI API key." },
  { value: "anthropic", label: "Anthropic (direct)", hint: "Direct Anthropic API key." },
  { value: "custom", label: "Custom endpoint", hint: "Any OpenAI-compatible endpoint." },
];

export function SettingsPanel({
  config,
  onChange,
  onReset,
  ollamaModels,
  ollamaConnected,
  onRefreshOllama,
  refreshingOllama,
  loadingOllama,
  openRouterModels,
  onRefreshOpenRouter,
  refreshingOpenRouter,
  loadingOpenRouter,
  triggerRef,
}: SettingsPanelProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const provider = config.provider ?? "ollama";
  const providerMeta = PROVIDERS.find((p) => p.value === provider);

  return (
    <div ref={ref} className="relative">
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((o) => !o)}
        aria-label="Settings"
        aria-expanded={open}
      >
        <Settings className="h-4 w-4" />
      </Button>

      {open && (
        <div
          className={cn(
            "absolute right-0 top-full z-50 mt-2 flex w-[420px] flex-col rounded-xl border border-border bg-popover shadow-lg",
            "max-h-[min(80vh,720px)]",
          )}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold">Agent settings</h3>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 text-sm">
            <label className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Cpu className="h-3 w-3" /> Provider
              </span>
              <select
                value={provider}
                onChange={(e) =>
                  onChange({
                    ...config,
                    provider: e.target.value as Provider,
                    // reset model when switching provider
                    model: undefined,
                  })
                }
                className="h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              {providerMeta && (
                <span className="text-[11px] text-muted-foreground">{providerMeta.hint}</span>
              )}
            </label>

            {provider === "openrouter" && (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Key className="h-3 w-3" /> OpenRouter API key
                  </span>
                  <Input
                    type="password"
                    value={config.apiKey ?? ""}
                    onChange={(e) => onChange({ ...config, apiKey: e.target.value })}
                    placeholder="sk-or-…"
                    autoComplete="off"
                  />
                  <span className="text-[11px] text-muted-foreground">
                    Get one at <a className="underline hover:text-foreground" href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">openrouter.ai/keys</a>
                  </span>
                </label>
                <TopPicks
                  selected={config.model}
                  onSelect={(id) => onChange({ ...config, model: id })}
                />
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  <span>or browse all</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
                <ModelList
                  models={openRouterModels}
                  selected={config.model}
                  onSelect={(name) => onChange({ ...config, model: name })}
                  onRefresh={onRefreshOpenRouter}
                  refreshing={refreshingOpenRouter}
                  loading={loadingOpenRouter}
                  searchable
                />
              </>
            )}

            {provider === "ollama" && (
              <ModelList
                models={ollamaModels}
                selected={config.model}
                onSelect={(name) => onChange({ ...config, model: name })}
                onRefresh={onRefreshOllama}
                refreshing={refreshingOllama}
                loading={loadingOllama}
              />
            )}

            {(provider === "openai" || provider === "anthropic" || provider === "custom") && (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Sparkles className="h-3 w-3" /> Model
                  </span>
                  <Input
                    value={config.model ?? ""}
                    onChange={(e) => onChange({ ...config, model: e.target.value })}
                    placeholder={
                      provider === "openai"
                        ? "gpt-4o-mini"
                        : provider === "anthropic"
                          ? "claude-sonnet-4-5"
                          : "model name"
                    }
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Key className="h-3 w-3" /> API key
                  </span>
                  <Input
                    type="password"
                    value={config.apiKey ?? ""}
                    onChange={(e) => onChange({ ...config, apiKey: e.target.value })}
                    placeholder="sk-…"
                    autoComplete="off"
                  />
                </label>
              </>
            )}

            {provider !== "ollama" && provider !== "openrouter" && (
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Globe className="h-3 w-3" /> Base URL (optional)
                </span>
                <Input
                  value={config.baseUrl ?? ""}
                  onChange={(e) => onChange({ ...config, baseUrl: e.target.value })}
                  placeholder="https://api.example.com/v1"
                />
              </label>
            )}

            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className={cn(
                  "inline-block h-2 w-2 rounded-full",
                  provider === "ollama"
                    ? ollamaConnected
                      ? "bg-emerald-500"
                      : "bg-muted-foreground/40"
                    : config.apiKey
                      ? "bg-emerald-500"
                      : "bg-muted-foreground/40",
                )}
              />
              <span>
                {provider === "ollama"
                  ? `Ollama ${ollamaConnected ? "connected" : "not detected"}${ollamaConnected && ollamaModels.length ? ` · ${ollamaModels.length} models` : ""}`
                  : provider === "openrouter"
                    ? config.apiKey
                      ? `OpenRouter key set · ${openRouterModels.length} models`
                      : "Add an OpenRouter key to begin"
                    : config.apiKey
                      ? "Key set"
                      : "Add an API key"}
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
              <span
                title="Provider, model, and API key are stored in your browser's localStorage on this device only."
              >
                Saved locally on this device
              </span>
              <button
                type="button"
                onClick={() => {
                  if (
                    typeof window !== "undefined" &&
                    window.confirm("Clear saved provider, model, and API key?")
                  ) {
                    onReset();
                  }
                }}
                className="font-medium text-muted-foreground underline-offset-2 hover:text-destructive hover:underline"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
