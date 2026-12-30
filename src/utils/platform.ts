import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { BlockMode, TimerMode, TimerStrategy } from "../db";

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

export interface RustTimerStartPayload {
  mode: TimerMode;
  strategy: TimerStrategy;
  durationMs: number;
  elapsedMs?: number;
  overtimeEnabled?: boolean;
}

export interface RustTimerTickEvent {
  mode: TimerMode;
  strategy: TimerStrategy;
  status: "idle" | "running" | "paused";
  remainingMs: number;
  elapsedMs: number;
  overtimeMs: number;
}

export interface RustTimerWarningEvent {
  mode: TimerMode;
  remainingSeconds: number;
}

export interface RustTimerCompleteEvent {
  mode: TimerMode;
  strategy: TimerStrategy;
  elapsedMs: number;
  overtimeMs: number;
  sleepOverrun?: boolean;
}

export interface TraySettings {
  minimizeToTray: boolean;
  closeToTray: boolean;
  showTrayProgress: boolean;
}

export interface TrayTimerUpdate {
  mode: TimerMode;
  status: "idle" | "running" | "paused";
  progress: number;
  remainingSeconds: number;
  colorHex?: string;
}

export interface FocusTelemetrySnapshot {
  distractingSeconds: number;
  allowedSeconds: number;
  activeApp: string | null;
  activeTitle: string | null;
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
  if (isTauri()) {
    try {
      await invoke("send_notification", { title, body });
      return;
    } catch {
      // Fall through to Web Notification API if native command is unavailable
    }
  }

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

// --- Rust Authoritative Timer IPC (#7) ---

export async function startRustTimer(
  payload: RustTimerStartPayload
): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke("timer_start", { ...payload });
    return true;
  } catch {
    return false;
  }
}

export async function pauseRustTimer(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke("timer_pause");
    return true;
  } catch {
    return false;
  }
}

export async function resumeRustTimer(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke("timer_resume");
    return true;
  } catch {
    return false;
  }
}

export async function resetRustTimer(durationMs?: number): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke("timer_reset", { durationMs: durationMs ?? 0 });
    return true;
  } catch {
    return false;
  }
}

export async function getRustTimerState(): Promise<RustTimerTickEvent | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<RustTimerTickEvent>("timer_get_state");
  } catch {
    return null;
  }
}

export async function onRustTimerTick(
  handler: (event: RustTimerTickEvent) => void
): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  try {
    return await listen<RustTimerTickEvent>("timer:tick", (e) =>
      handler(e.payload)
    );
  } catch {
    return () => {};
  }
}

export async function onRustTimerWarning(
  handler: (event: RustTimerWarningEvent) => void
): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  try {
    return await listen<RustTimerWarningEvent>("timer:warning", (e) =>
      handler(e.payload)
    );
  } catch {
    return () => {};
  }
}

export async function onRustTimerComplete(
  handler: (event: RustTimerCompleteEvent) => void
): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  try {
    return await listen<RustTimerCompleteEvent>("timer:complete", (e) =>
      handler(e.payload)
    );
  } catch {
    return () => {};
  }
}

// --- Tray, Always-on-Top, Compact Window (#5, #6) ---

export async function updateTrayProgress(
  payload: TrayTimerUpdate
): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke("update_tray_progress", { ...payload });
  } catch {
    // Ignore if tray command is not registered
  }
}

export async function setTraySettings(settings: TraySettings): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke("set_tray_settings", { ...settings });
  } catch {
    // Ignore if tray settings command is not registered
  }
}

export async function setAlwaysOnTop(enabled: boolean): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke("set_always_on_top", { enabled });
  } catch {
    try {
      await getCurrentWindow().setAlwaysOnTop(enabled);
    } catch {
      // Ignore window AOT errors
    }
  }
}

export async function setCompactMode(compact: boolean): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke("set_compact_mode", { compact });
  } catch {
    // Ignore if compact mode command is not registered
  }
}

export async function saveWindowGeometry(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke("save_window_geometry");
  } catch {
    // Ignore if geometry persistence command is not registered
  }
}

// --- Focus Telemetry (#12) ---

export async function getFocusTelemetry(): Promise<FocusTelemetrySnapshot | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<FocusTelemetrySnapshot>("get_focus_telemetry");
  } catch {
    return null;
  }
}

export async function resetFocusTelemetry(): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke("reset_focus_telemetry");
  } catch {
    // Ignore if telemetry command is not registered
  }
}
