import { invoke } from "@tauri-apps/api/core";
import type { BlockMode } from "../db";

export interface BlockerConfig {
  enabled: boolean;
  mode: BlockMode;
  domains: string[];
  apps: string[];
}

export interface BlockerStatus {
  active: boolean;
  proxyRunning: boolean;
  proxyPort: number | null;
  hostsActive: boolean;
  hostsError: string | null;
  blockedAttempts: number;
  killedApps: number;
}

export interface RunningAppInfo {
  name: string;
  pid: number;
}

/**
 * Platform-agnostic helpers so the same frontend runs in both
 * the Tauri v2 Windows desktop shell and a standard web browser.
 */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function requestNotificationPermission(): Promise<void> {
  if (typeof Notification === "undefined") return;
  if (Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      // Ignore permission prompt errors in restricted environments
    }
  }
}

export async function notifyUser(title: string, body: string): Promise<void> {
  if (typeof Notification === "undefined") return;
  if (Notification.permission === "granted") {
    try {
      new Notification(title, { body });
    } catch {
      // Ignore notification errors
    }
  }
}

export function setAppTitle(title: string): void {
  if (typeof document !== "undefined") {
    document.title = title;
  }
}

export async function syncBlockerState(
  active: boolean,
  config: BlockerConfig
): Promise<BlockerStatus | null> {
  if (!isTauri()) return null;
  return invoke<BlockerStatus>("set_blocking_state", { active, config });
}

export async function getBlockerStatus(): Promise<BlockerStatus | null> {
  if (!isTauri()) return null;
  return invoke<BlockerStatus>("get_blocking_status");
}

export async function listRunningApps(): Promise<RunningAppInfo[]> {
  if (!isTauri()) return [];
  return invoke<RunningAppInfo[]>("list_running_apps");
}
