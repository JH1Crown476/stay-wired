import { create } from "zustand";
import { db, type BlockMode } from "../db";
import {
  getBlockerStatus,
  syncBlockerState,
  type BlockerStatus,
} from "../utils/platform";

const SETTINGS_ID = "default";

export const DEFAULT_BLOCKED_DOMAINS = [
  "youtube.com",
  "reddit.com",
  "x.com",
  "twitter.com",
  "twitch.tv",
  "tiktok.com",
];

export const DEFAULT_BLOCKED_APPS = [
  "steam.exe",
  "EpicGamesLauncher.exe",
  "Discord.exe",
];

interface BlockerStoreState {
  loaded: boolean;
  enabled: boolean;
  mode: BlockMode;
  domains: string[];
  apps: string[];
  status: BlockerStatus | null;
  error: string | null;

  loadSettings: () => Promise<void>;
  setEnabled: (enabled: boolean, isFocusRunning: boolean) => Promise<void>;
  setBlockMode: (mode: BlockMode, isFocusRunning: boolean) => Promise<void>;
  addDomain: (domain: string, isFocusRunning: boolean) => Promise<void>;
  removeDomain: (domain: string, isFocusRunning: boolean) => Promise<void>;
  addApp: (app: string, isFocusRunning: boolean) => Promise<void>;
  removeApp: (app: string, isFocusRunning: boolean) => Promise<void>;
  syncActiveState: (isFocusRunning: boolean) => Promise<void>;
  refreshStatus: () => Promise<void>;
}

async function persistSettings(
  enabled: boolean,
  mode: BlockMode,
  domains: string[],
  apps: string[]
): Promise<void> {
  await db.blockerSettings.put({
    id: SETTINGS_ID,
    enabled,
    mode,
    domains,
    apps,
  });
}

export const useBlockerStore = create<BlockerStoreState>((set, get) => ({
  loaded: false,
  enabled: true,
  mode: "both",
  domains: DEFAULT_BLOCKED_DOMAINS,
  apps: DEFAULT_BLOCKED_APPS,
  status: null,
  error: null,

  loadSettings: async () => {
    if (get().loaded) return;
    const saved = await db.blockerSettings.get(SETTINGS_ID);
    if (saved) {
      set({
        loaded: true,
        enabled: saved.enabled,
        mode: saved.mode,
        domains: saved.domains,
        apps: saved.apps,
      });
    } else {
      await persistSettings(
        true,
        "both",
        DEFAULT_BLOCKED_DOMAINS,
        DEFAULT_BLOCKED_APPS
      );
      set({ loaded: true });
    }
  },

  syncActiveState: async (isFocusRunning: boolean) => {
    const { enabled, mode, domains, apps } = get();
    try {
      const status = await syncBlockerState(isFocusRunning, {
        enabled,
        mode,
        domains,
        apps,
      });
      set({ status, error: null });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  refreshStatus: async () => {
    try {
      const status = await getBlockerStatus();
      if (status) {
        set({ status });
      }
    } catch {
      // Ignore transient status poll errors
    }
  },

  setEnabled: async (enabled: boolean, isFocusRunning: boolean) => {
    const { mode, domains, apps, syncActiveState } = get();
    set({ enabled });
    await persistSettings(enabled, mode, domains, apps);
    await syncActiveState(isFocusRunning);
  },

  setBlockMode: async (mode: BlockMode, isFocusRunning: boolean) => {
    const { enabled, domains, apps, syncActiveState } = get();
    set({ mode });
    await persistSettings(enabled, mode, domains, apps);
    await syncActiveState(isFocusRunning);
  },

  addDomain: async (raw: string, isFocusRunning: boolean) => {
    const cleaned = raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .split("/")[0]
      .split(":")[0];
    if (!cleaned || !cleaned.includes(".")) return;

    const { enabled, mode, domains, apps, syncActiveState } = get();
    if (domains.includes(cleaned)) return;
    const next = [...domains, cleaned];
    set({ domains: next });
    await persistSettings(enabled, mode, next, apps);
    await syncActiveState(isFocusRunning);
  },

  removeDomain: async (domain: string, isFocusRunning: boolean) => {
    const { enabled, mode, domains, apps, syncActiveState } = get();
    const next = domains.filter((d) => d !== domain);
    set({ domains: next });
    await persistSettings(enabled, mode, next, apps);
    await syncActiveState(isFocusRunning);
  },

  addApp: async (raw: string, isFocusRunning: boolean) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    const { enabled, mode, domains, apps, syncActiveState } = get();
    if (apps.some((a) => a.toLowerCase() === cleaned.toLowerCase())) return;
    const next = [...apps, cleaned];
    set({ apps: next });
    await persistSettings(enabled, mode, domains, next);
    await syncActiveState(isFocusRunning);
  },

  removeApp: async (app: string, isFocusRunning: boolean) => {
    const { enabled, mode, domains, apps, syncActiveState } = get();
    const next = apps.filter((a) => a !== app);
    set({ apps: next });
    await persistSettings(enabled, mode, domains, next);
    await syncActiveState(isFocusRunning);
  },
}));
