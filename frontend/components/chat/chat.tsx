"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { VeyraLogo, VeyraMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { ActiveModelBadge } from "./active-model-badge";
import { Composer } from "./composer";
import { JumpToLatest } from "./jump-to-latest";
import { SettingsPanel } from "./settings-panel";
import { Turn } from "./turn";
import { fetchHealth, fetchModels, runTask } from "@/lib/agent-client";
import type { AgentConfig, ChatTurn, EnrichedModel, StreamEvent } from "@/lib/types";
import { useStoredConfig } from "@/lib/use-stored-config";

const SUGGESTIONS = [
  "Find the top 3 results on Hacker News right now and summarize them.",
  "What's the current weather in Tokyo? Check a weather site.",
  "Look up the latest release notes for Playwright.",
  "Search Wikipedia for the Voyager 1 probe and tell me where it is.",
];

function pickDefaultModel(models: EnrichedModel[]): string | undefined {
  if (models.length === 0) return undefined;
  return (
    models.find((m) => m.capabilities.tools)?.name ??
    models.find((m) => m.capabilities.completion)?.name ??
    models[0]?.name
  );
}

export function Chat() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const { config, setConfig, reset: resetConfig } = useStoredConfig({ provider: "ollama" });

  const [ollamaModels, setOllamaModels] = useState<EnrichedModel[]>([]);
  const [ollamaConnected, setOllamaConnected] = useState(false);
  const [ollamaLoading, setOllamaLoading] = useState(true);
  const [ollamaRefreshing, setOllamaRefreshing] = useState(false);

  const [openRouterModels, setOpenRouterModels] = useState<EnrichedModel[]>([]);
  const [openRouterLoaded, setOpenRouterLoaded] = useState(false);
  const [openRouterLoading, setOpenRouterLoading] = useState(false);
  const [openRouterRefreshing, setOpenRouterRefreshing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);
  const [pinnedToBottom, setPinnedToBottom] = useState(true);

  const isStreaming = useMemo(
    () => turns.some((t) => t.status === "streaming"),
    [turns],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((h) => {
        if (!h) {
          setOllamaConnected(false);
          return;
        }
        setOllamaConnected(h.ollama.connected);
        setOllamaModels(h.ollama.models);
        setConfig((c) => ({
          ...c,
          model: c.model ?? pickDefaultModel(h.ollama.models),
        }));
      })
      .finally(() => setOllamaLoading(false));
    return () => controller.abort();
  }, []);

  // Lazy-load OpenRouter catalog the first time the user picks that provider
  useEffect(() => {
    if (config.provider !== "openrouter" || openRouterLoaded) return;
    setOpenRouterLoading(true);
    fetchModels({ provider: "openrouter", apiKey: config.apiKey })
      .then((list) => {
        setOpenRouterModels(list);
        setOpenRouterLoaded(true);
      })
      .finally(() => setOpenRouterLoading(false));
  }, [config.provider, config.apiKey, openRouterLoaded]);

  const refreshOllama = useCallback(async () => {
    setOllamaRefreshing(true);
    try {
      const list = await fetchModels({ refresh: true });
      setOllamaModels(list);
      setOllamaConnected(list.length > 0 || ollamaConnected);
      setConfig((c) => ({ ...c, model: c.model ?? pickDefaultModel(list) }));
    } finally {
      setOllamaRefreshing(false);
    }
  }, [ollamaConnected]);

  const refreshOpenRouter = useCallback(async () => {
    setOpenRouterRefreshing(true);
    try {
      const list = await fetchModels({ provider: "openrouter", refresh: true, apiKey: config.apiKey });
      setOpenRouterModels(list);
    } finally {
      setOpenRouterRefreshing(false);
    }
  }, [config.apiKey]);

  // Smart auto-scroll: only follow new content if the user is already near
  // the bottom. If they've scrolled up to read history, leave them be and
  // surface a "Jump to latest" pill instead.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      setPinnedToBottom(distanceFromBottom < 80);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    return () => el.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    if (!pinnedToBottom) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [turns, pinnedToBottom]);

  const jumpToLatest = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setPinnedToBottom(true);
  }, []);

  const send = useCallback(
    async (task: string) => {
      const id = crypto.randomUUID();
      const turn: ChatTurn = {
        id,
        task,
        events: [],
        status: "streaming",
        startedAt: Date.now(),
      };
      setTurns((t) => [...t, turn]);
      setInput("");

      const controller = new AbortController();
      abortRef.current = controller;

      const push = (event: StreamEvent) => {
        setTurns((all) =>
          all.map((t) =>
            t.id !== id
              ? t
              : {
                  ...t,
                  events: event.type === "done" ? t.events : [...t.events, event],
                  status:
                    event.type === "done"
                      ? "done"
                      : event.type === "error"
                        ? "error"
                        : t.status,
                },
          ),
        );
      };

      try {
        await runTask({
          task,
          config,
          signal: controller.signal,
          onEvent: push,
        });
        setTurns((all) =>
          all.map((t) =>
            t.id === id && t.status === "streaming" ? { ...t, status: "done" } : t,
          ),
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const aborted = controller.signal.aborted;
        setTurns((all) =>
          all.map((t) =>
            t.id !== id
              ? t
              : {
                  ...t,
                  status: aborted ? "aborted" : "error",
                  events: aborted
                    ? t.events
                    : [...t.events, { type: "error", message }],
                },
          ),
        );
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [config],
  );

  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const newChat = useCallback(() => {
    abortRef.current?.abort();
    setTurns([]);
    setInput("");
  }, []);

  // Esc aborts the current run when streaming, but only if the user isn't
  // typing in an input/textarea (so it doesn't fight normal text editing).
  useEffect(() => {
    if (!isStreaming) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      e.preventDefault();
      abort();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isStreaming, abort]);

  const openSettings = useCallback(() => {
    settingsTriggerRef.current?.click();
  }, []);

  const onSubmit = () => {
    const task = input.trim();
    if (!task) return;
    void send(task);
  };

  const showEmpty = turns.length === 0;

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <VeyraLogo />
          <span className="hidden h-5 w-px bg-border sm:block" />
          <div className="hidden min-w-0 sm:block">
            <ActiveModelBadge config={config} onClick={openSettings} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          {turns.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={newChat}
              className="gap-1.5"
              title="Start a new chat"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New chat</span>
            </Button>
          )}
          <SettingsPanel
            config={config}
            onChange={setConfig}
            onReset={resetConfig}
            ollamaModels={ollamaModels}
            ollamaConnected={ollamaConnected}
            onRefreshOllama={refreshOllama}
            refreshingOllama={ollamaRefreshing}
            loadingOllama={ollamaLoading}
            openRouterModels={openRouterModels}
            onRefreshOpenRouter={refreshOpenRouter}
            refreshingOpenRouter={openRouterRefreshing}
            loadingOpenRouter={openRouterLoading}
            triggerRef={settingsTriggerRef}
          />
          <ThemeToggle />
        </div>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <div ref={scrollRef} className="absolute inset-0 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8">
            {showEmpty ? (
              <EmptyState
                onPick={(s) => {
                  setInput(s);
                  void send(s);
                }}
              />
            ) : (
              turns.map((t) => <Turn key={t.id} turn={t} />)
            )}
          </div>
        </div>
        <JumpToLatest visible={!pinnedToBottom && turns.length > 0} onClick={jumpToLatest} />
      </div>

      <div className="bg-background">
        <div className="mx-auto w-full max-w-3xl px-4 pb-4 pt-2">
          <Composer
            value={input}
            onChange={setInput}
            onSubmit={onSubmit}
            onAbort={abort}
            isStreaming={isStreaming}
          />
          <p className="mt-2 text-center text-[11px] text-muted-foreground/70">
            Veyra runs a real browser{isStreaming ? <> · press <kbd className="rounded border border-border/60 bg-muted/60 px-1 font-sans">Esc</kbd> to stop</> : <> · answers may be inaccurate</>}
          </p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (s: string) => void }) {
  return (
    <div className="flex flex-col items-center gap-6 py-16 text-center">
      <VeyraMark className="h-12 w-12" />
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          What should Veyra do for you?
        </h1>
        <p className="text-sm text-muted-foreground">
          Veyra plans, browses the web, and reports back — live.
        </p>
      </div>
      <div className="grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((s) => (
          <Button
            key={s}
            type="button"
            variant="outline"
            onClick={() => onPick(s)}
            className="h-auto justify-start gap-2 whitespace-normal px-3 py-2 text-left text-sm font-normal"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand" />
            <span className="text-left">{s}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}
