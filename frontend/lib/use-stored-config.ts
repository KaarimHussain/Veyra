"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentConfig } from "./types";

const STORAGE_KEY = "veyra:agent-config";

/**
 * Persists the agent config (provider, API key, model, baseUrl) in localStorage
 * so the user doesn't re-enter it on every refresh. Hydration-safe: we read
 * inside useEffect, never during SSR, so no client/server mismatch.
 */
type SetConfig = (next: AgentConfig | ((prev: AgentConfig) => AgentConfig)) => void;

export function useStoredConfig(
  defaults: AgentConfig,
): {
  config: AgentConfig;
  setConfig: SetConfig;
  reset: () => void;
  hydrated: boolean;
} {
  const [config, setConfigState] = useState<AgentConfig>(defaults);
  const [hydrated, setHydrated] = useState(false);
  const skipNextSave = useRef(false);

  // Load once on mount.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AgentConfig>;
        // Merge over defaults — keeps shape correct if the schema grew since
        // the last save.
        skipNextSave.current = true;
        setConfigState({ ...defaults, ...parsed });
      }
    } catch {
      /* ignore — corrupt or unavailable storage */
    } finally {
      setHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist on every change after hydration.
  useEffect(() => {
    if (!hydrated) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      /* ignore quota / privacy mode */
    }
  }, [config, hydrated]);

  const setConfig: SetConfig = useCallback((next) => {
    setConfigState((prev) =>
      typeof next === "function" ? (next as (p: AgentConfig) => AgentConfig)(prev) : next,
    );
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setConfigState(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { config, setConfig, reset, hydrated };
}
