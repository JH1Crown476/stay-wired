import { useEffect, useState, type CSSProperties } from "react";
import {
  BarChart3,
  CheckSquare,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Minimize2,
  Settings,
  Shield,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AmbientBackdrop } from "./components/AmbientBackdrop";
import { AnalyticsPanel } from "./components/AnalyticsPanel";
import { BlockerPanel } from "./components/BlockerPanel";
import { CommitmentSetup } from "./components/CommitmentSetup";
import { CompactBar } from "./components/CompactBar";
import { ModeSelector } from "./components/ModeSelector";
import { ReleaseWarningModal } from "./components/ReleaseWarningModal";
import { SettingsPanel } from "./components/SettingsPanel";
import { TasksPanel } from "./components/TasksPanel";
import { TimerControls } from "./components/TimerControls";
import { TimerDisplay } from "./components/TimerDisplay";
import { useBlockerStore } from "./store/blockerStore";
import { useSettingsStore } from "./store/settingsStore";
import { useTaskStore } from "./store/taskStore";
import { MODE_LABELS, useTimerStore } from "./store/timerStore";
import { formatTime } from "./utils/format";
import { setAppTitle } from "./utils/platform";
import "./App.css";

function App() {
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const elapsedMs = useTimerStore((s) => s.elapsedMs);
  const overtimeMs = useTimerStore((s) => s.overtimeMs);
  const mode = useTimerStore((s) => s.mode);
  const strategy = useTimerStore((s) => s.strategy);
  const status = useTimerStore((s) => s.status);
  const muted = useTimerStore((s) => s.muted);
  const zenMode = useTimerStore((s) => s.zenMode);
  const compactMode = useTimerStore((s) => s.compactMode);
  const commitmentActive = useTimerStore((s) => s.commitmentActive);

  const toggle = useTimerStore((s) => s.toggle);
  const reset = useTimerStore((s) => s.reset);
  const toggleMute = useTimerStore((s) => s.toggleMute);
  const toggleZenMode = useTimerStore((s) => s.toggleZenMode);
  const toggleCompactMode = useTimerStore((s) => s.toggleCompactMode);
  const reconcile = useTimerStore((s) => s.reconcile);
  const initDesktopListeners = useTimerStore((s) => s.initDesktopListeners);

  const loadBlockerSettings = useBlockerStore((s) => s.loadSettings);
  const blockerEnabled = useBlockerStore((s) => s.enabled);
  const blockerStatus = useBlockerStore((s) => s.status);
  const refreshStatus = useBlockerStore((s) => s.refreshStatus);

  const loadAppSettings = useSettingsStore((s) => s.loadSettings);
  const loadTasks = useTaskStore((s) => s.loadTasks);

  const [tasksOpen, setTasksOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [blockerOpen, setBlockerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);

  useEffect(() => {
    void loadAppSettings();
    void loadBlockerSettings();
    void loadTasks();
    void reconcile();

    let cleanup: (() => void) | undefined;
    let active = true;
    void initDesktopListeners().then((unlisten) => {
      if (active) {
        cleanup = unlisten;
      } else {
        unlisten();
      }
    });

    return () => {
      active = false;
      cleanup?.();
    };
  }, [
    loadAppSettings,
    loadBlockerSettings,
    loadTasks,
    reconcile,
    initDesktopListeners,
  ]);

  useEffect(() => {
    if (!blockerStatus?.active) return;
    const id = setInterval(() => {
      void refreshStatus();
    }, 3000);
    return () => clearInterval(id);
  }, [blockerStatus?.active, refreshStatus]);

  useEffect(() => {
    const time =
      overtimeMs > 0
        ? `+${formatTime(overtimeMs)}`
        : strategy === "flowtime" && mode === "focus"
          ? formatTime(elapsedMs)
          : formatTime(remainingMs);
    setAppTitle(
      commitmentActive && status === "running"
        ? `${time} · ${MODE_LABELS[mode]} — Stay-Wired`
        : "Stay-Wired"
    );
  }, [
    remainingMs,
    elapsedMs,
    overtimeMs,
    mode,
    strategy,
    status,
    commitmentActive,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === "Escape") {
        if (releaseModalOpen) setReleaseModalOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (blockerOpen) setBlockerOpen(false);
        else if (analyticsOpen) setAnalyticsOpen(false);
        else if (tasksOpen) setTasksOpen(false);
        else if (zenMode) toggleZenMode();
        return;
      }
      if (!commitmentActive) return;

      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        reset();
      } else if (e.key === "z" || e.key === "Z") {
        e.preventDefault();
        toggleZenMode();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    toggle,
    reset,
    toggleZenMode,
    zenMode,
    commitmentActive,
    tasksOpen,
    analyticsOpen,
    blockerOpen,
    settingsOpen,
    releaseModalOpen,
  ]);

  const strategyThemeVars: CSSProperties =
    strategy === "flowtime"
      ? ({
          "--sw-bg": "color-mix(in srgb, var(--sw-base-bg) 91%, var(--sw-short))",
          "--sw-surface":
            "color-mix(in srgb, var(--sw-base-surface) 88%, var(--sw-short))",
          "--sw-focus":
            "color-mix(in srgb, var(--sw-base-focus) 45%, var(--sw-short))",
        } as CSSProperties)
      : strategy === "countdown"
        ? ({
            "--sw-bg":
              "color-mix(in srgb, var(--sw-base-bg) 91%, var(--sw-long))",
            "--sw-surface":
              "color-mix(in srgb, var(--sw-base-surface) 88%, var(--sw-long))",
            "--sw-focus":
              "color-mix(in srgb, var(--sw-base-focus) 40%, var(--sw-long))",
          } as CSSProperties)
        : {};

  if (compactMode) {
    return (
      <main
        className="flex h-screen items-center justify-center overflow-hidden overscroll-none p-2 transition-colors duration-500"
        style={{
          ...strategyThemeVars,
          backgroundColor: "var(--sw-bg)",
          color: "var(--sw-text)",
        }}
      >
        <CompactBar />
      </main>
    );
  }

  return (
    <main
      className="safe-area-shell relative flex h-dvh flex-col justify-between overflow-hidden overscroll-none transition-colors duration-500 select-none touch-manipulation"
      style={{
        ...strategyThemeVars,
        backgroundColor: "var(--sw-bg)",
        color: "var(--sw-text)",
      }}
    >
      <AmbientBackdrop
        commitmentActive={commitmentActive}
        mode={mode}
        strategy={strategy}
        status={status}
      />

      <header
        className={`relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between transition-opacity duration-300 ${
          zenMode ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="Stay-Wired logo"
            className="h-6 w-6 rounded-md shadow-sm"
          />
          <span
            className="text-xs font-semibold tracking-[0.18em] uppercase"
            style={{ color: "var(--sw-muted)" }}
          >
            Stay-Wired
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTasksOpen(true)}
            aria-label="Open tasks"
            title="Tasks"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all duration-200 hover:opacity-80 active:scale-95"
            style={{ color: "var(--sw-muted)" }}
          >
            <CheckSquare className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setAnalyticsOpen(true)}
            aria-label="Open analytics"
            title="Analytics"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all duration-200 hover:opacity-80 active:scale-95"
            style={{ color: "var(--sw-muted)" }}
          >
            <BarChart3 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setBlockerOpen(true)}
            aria-label="Open focus blocker settings"
            title="Focus Blocker"
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs transition-all duration-200 hover:opacity-90 active:scale-95"
            style={
              blockerStatus?.active
                ? {
                    backgroundColor:
                      "color-mix(in srgb, var(--sw-focus) 15%, transparent)",
                    borderColor:
                      "color-mix(in srgb, var(--sw-focus) 35%, transparent)",
                    color: "var(--sw-focus)",
                  }
                : {
                    backgroundColor: "transparent",
                    borderColor: "transparent",
                    color: "var(--sw-muted)",
                  }
            }
          >
            {blockerStatus?.active ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <Shield className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {blockerStatus?.active
                ? "Shield Locked"
                : blockerEnabled
                  ? "Blocker"
                  : "Off"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void toggleCompactMode()}
            aria-label="Switch to compact mini-mode"
            title="Compact Mode"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all duration-200 hover:opacity-80 active:scale-95"
            style={{ color: "var(--sw-muted)" }}
          >
            <Minimize2 className="h-4 w-4" />
          </button>

          {commitmentActive && (
            <button
              type="button"
              onClick={toggleZenMode}
              aria-label={zenMode ? "Exit zen mode" : "Enter zen mode"}
              title="Zen Mode (Z)"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all duration-200 hover:opacity-80 active:scale-95"
              style={{ color: "var(--sw-muted)" }}
            >
              {zenMode ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            title={muted ? "Unmute chime" : "Mute chime"}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all duration-200 hover:opacity-80 active:scale-95"
            style={{ color: "var(--sw-muted)" }}
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            title="Settings & Themes"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all duration-200 hover:opacity-80 active:scale-95"
            style={{ color: "var(--sw-muted)" }}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <section className="relative z-10 my-auto flex flex-col items-center justify-center py-2">
        {!commitmentActive ? (
          <div
            key="setup"
            className="animate-fade-slide-up landscape-setup-scroll flex w-full justify-center"
          >
            <CommitmentSetup
              onOpenBlocker={() => setBlockerOpen(true)}
              onOpenTasks={() => setTasksOpen(true)}
            />
          </div>
        ) : (
          <div
            key="timer"
            className="animate-fade-slide-up landscape-timer-layout"
          >
            <TimerDisplay />

            {!zenMode && (
              <div className="landscape-timer-side">
                <ModeSelector />
                <TimerControls />

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {blockerStatus?.active && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] transition-colors"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--sw-focus) 12%, transparent)",
                        borderColor:
                          "color-mix(in srgb, var(--sw-focus) 30%, transparent)",
                        color: "var(--sw-focus)",
                      }}
                    >
                      <Lock className="h-3 w-3" />
                      Blockage locked until released
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setReleaseModalOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] transition-all duration-200 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 active:scale-95"
                    style={{
                      backgroundColor: "var(--sw-surface)",
                      borderColor: "var(--sw-border)",
                      color: "var(--sw-muted)",
                    }}
                  >
                    <LockOpen className="h-3 w-3" />
                    Release Pomodoro
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <footer
        className={`relative z-10 flex justify-center transition-opacity duration-300 ${
          zenMode ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <p
          className="text-[11px] transition-opacity duration-300"
          style={{ color: "var(--sw-muted)" }}
        >
          {commitmentActive
            ? "Space to start/pause · R to reset · Z for Zen"
            : "Set your session goal to lock in"}
        </p>
      </footer>

      <TasksPanel open={tasksOpen} onClose={() => setTasksOpen(false)} />
      <AnalyticsPanel
        open={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
      />
      <BlockerPanel
        open={blockerOpen}
        onClose={() => setBlockerOpen(false)}
      />
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <ReleaseWarningModal
        open={releaseModalOpen}
        onClose={() => setReleaseModalOpen(false)}
      />
    </main>
  );
}

export default App;
