import { useEffect, useState } from "react";
import {
  Lock,
  LockOpen,
  Settings,
  Shield,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AmbientBackdrop } from "./components/AmbientBackdrop";
import { BlockerPanel } from "./components/BlockerPanel";
import { CommitmentSetup } from "./components/CommitmentSetup";
import { ModeSelector } from "./components/ModeSelector";
import { ReleaseWarningModal } from "./components/ReleaseWarningModal";
import { SettingsPanel } from "./components/SettingsPanel";
import { TimerControls } from "./components/TimerControls";
import { TimerDisplay } from "./components/TimerDisplay";
import { useBlockerStore } from "./store/blockerStore";
import { useSettingsStore } from "./store/settingsStore";
import { MODE_LABELS, useTimerStore } from "./store/timerStore";
import { formatTime } from "./utils/format";
import { setAppTitle } from "./utils/platform";
import "./App.css";

function App() {
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const muted = useTimerStore((s) => s.muted);
  const commitmentActive = useTimerStore((s) => s.commitmentActive);
  const toggle = useTimerStore((s) => s.toggle);
  const reset = useTimerStore((s) => s.reset);
  const toggleMute = useTimerStore((s) => s.toggleMute);

  const loadBlockerSettings = useBlockerStore((s) => s.loadSettings);
  const blockerEnabled = useBlockerStore((s) => s.enabled);
  const blockerStatus = useBlockerStore((s) => s.status);
  const refreshStatus = useBlockerStore((s) => s.refreshStatus);

  const loadAppSettings = useSettingsStore((s) => s.loadSettings);

  const [blockerOpen, setBlockerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);

  useEffect(() => {
    void loadAppSettings();
    void loadBlockerSettings();
  }, [loadAppSettings, loadBlockerSettings]);

  useEffect(() => {
    if (!blockerStatus?.active) return;
    const id = setInterval(() => {
      void refreshStatus();
    }, 3000);
    return () => clearInterval(id);
  }, [blockerStatus?.active, refreshStatus]);

  useEffect(() => {
    const time = formatTime(remainingMs);
    setAppTitle(
      commitmentActive && status === "running"
        ? `${time} · ${MODE_LABELS[mode]} — Stay-Wired`
        : "Stay-Wired"
    );
  }, [remainingMs, mode, status, commitmentActive]);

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
        return;
      }
      if (!commitmentActive) return;

      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        reset();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    toggle,
    reset,
    commitmentActive,
    blockerOpen,
    settingsOpen,
    releaseModalOpen,
  ]);

  return (
    <main
      className="relative flex min-h-screen flex-col justify-between overflow-hidden px-6 py-6 transition-colors duration-300 select-none"
      style={{
        backgroundColor: "var(--sw-bg)",
        color: "var(--sw-text)",
      }}
    >
      <AmbientBackdrop
        commitmentActive={commitmentActive}
        mode={mode}
        status={status}
      />

      <header className="relative z-10 flex items-center justify-between">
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

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBlockerOpen(true)}
            aria-label="Open focus blocker settings"
            title="Focus Blocker"
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition-all duration-200 hover:opacity-90 active:scale-95"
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

      <section className="relative z-10 flex flex-col items-center justify-center gap-7">
        {!commitmentActive ? (
          <div
            key="setup"
            className="animate-fade-slide-up flex w-full justify-center"
          >
            <CommitmentSetup onOpenBlocker={() => setBlockerOpen(true)} />
          </div>
        ) : (
          <div
            key="timer"
            className="animate-fade-slide-up flex flex-col items-center justify-center gap-7"
          >
            <ModeSelector />
            <TimerDisplay />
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
      </section>

      <footer className="relative z-10 flex justify-center">
        <p
          className="text-[11px] transition-opacity duration-300"
          style={{ color: "var(--sw-muted)" }}
        >
          {commitmentActive
            ? "Space to start/pause · R to reset"
            : "Set your session goal to lock in"}
        </p>
      </footer>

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
