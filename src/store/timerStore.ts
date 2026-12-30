import { create } from "zustand";
import { db, type TimerMode } from "../db";
import {
  notifyUser,
  requestNotificationPermission,
} from "../utils/platform";
import { playCompletionChime } from "../utils/sound";
import type {
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from "../workers/timer.worker";
import { useBlockerStore } from "./blockerStore";

export type TimerStatus = "idle" | "running" | "paused";

export const DEFAULT_DURATIONS_MIN: Record<TimerMode, number> = {
  focus: 25,
  shortBreak: 5,
  longBreak: 15,
};

export const MODE_LABELS: Record<TimerMode, string> = {
  focus: "Focus",
  shortBreak: "Short Break",
  longBreak: "Long Break",
};

interface TimerState {
  mode: TimerMode;
  status: TimerStatus;
  durationsMin: Record<TimerMode, number>;
  remainingMs: number;
  totalMs: number;
  completedFocusCount: number;
  muted: boolean;

  // Commitment / session lock state
  commitmentActive: boolean;
  targetSessions: number;
  completedInCommitment: number;

  startCommitment: (targetSessions: number) => void;
  releaseCommitment: () => void;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  setMode: (mode: TimerMode) => void;
  setDurations: (durations: Record<TimerMode, number>) => void;
  skip: () => void;
  toggleMute: () => void;
}

let worker: Worker | null = null;

function getWorker(onMessage: (msg: WorkerOutboundMessage) => void): Worker {
  if (!worker) {
    worker = new Worker(
      new URL("../workers/timer.worker.ts", import.meta.url),
      { type: "module" }
    );
    worker.onmessage = (e: MessageEvent<WorkerOutboundMessage>) => {
      onMessage(e.data);
    };
  }
  return worker;
}

function postToWorker(
  msg: WorkerInboundMessage,
  onMessage: (m: WorkerOutboundMessage) => void
): void {
  getWorker(onMessage).postMessage(msg);
}

function nextPhase(
  currentMode: TimerMode,
  completedFocusCount: number
): { nextMode: TimerMode; nextFocusCount: number } {
  if (currentMode === "focus") {
    const nextCount = completedFocusCount + 1;
    const nextMode: TimerMode =
      nextCount % 4 === 0 ? "longBreak" : "shortBreak";
    return { nextMode, nextFocusCount: nextCount };
  }
  return { nextMode: "focus", nextFocusCount: completedFocusCount };
}

function syncBlockerLock(commitmentActive: boolean): void {
  void useBlockerStore.getState().syncActiveState(commitmentActive);
}

export const useTimerStore = create<TimerState>((set, get) => {
  const handleWorkerMessage = (msg: WorkerOutboundMessage) => {
    if (msg.type === "TICK") {
      set({ remainingMs: msg.remainingMs });
      return;
    }

    if (msg.type === "COMPLETE") {
      const {
        mode,
        totalMs,
        completedFocusCount,
        durationsMin,
        muted,
        commitmentActive,
        targetSessions,
        completedInCommitment,
      } = get();

      void db.sessions.add({
        mode,
        durationSeconds: Math.round(totalMs / 1000),
        completedAt: Date.now(),
      });

      if (!muted) {
        playCompletionChime(mode);
      }

      const nextCommitmentCount =
        mode === "focus" ? completedInCommitment + 1 : completedInCommitment;

      if (commitmentActive && nextCommitmentCount >= targetSessions) {
        const focusMs = durationsMin.focus * 60 * 1000;
        void notifyUser(
          "Commitment complete!",
          `All ${targetSessions} Pomodoro sessions finished. Distraction shield lifted.`
        );
        set({
          commitmentActive: false,
          completedInCommitment: 0,
          completedFocusCount:
            mode === "focus" ? completedFocusCount + 1 : completedFocusCount,
          mode: "focus",
          status: "idle",
          totalMs: focusMs,
          remainingMs: focusMs,
        });
        syncBlockerLock(false);
        return;
      }

      const notificationTitle =
        mode === "focus" ? "Focus session complete" : "Break is over";
      const notificationBody =
        mode === "focus"
          ? "Time to step back and take a break."
          : "Ready to jump back into a focus session.";
      void notifyUser(notificationTitle, notificationBody);

      const { nextMode, nextFocusCount } = nextPhase(mode, completedFocusCount);
      const nextDurationMs = durationsMin[nextMode] * 60 * 1000;

      set({
        mode: nextMode,
        status: "idle",
        completedFocusCount: nextFocusCount,
        completedInCommitment: nextCommitmentCount,
        totalMs: nextDurationMs,
        remainingMs: nextDurationMs,
      });
      syncBlockerLock(commitmentActive);
    }
  };

  const initialMs = DEFAULT_DURATIONS_MIN.focus * 60 * 1000;

  return {
    mode: "focus",
    status: "idle",
    durationsMin: { ...DEFAULT_DURATIONS_MIN },
    remainingMs: initialMs,
    totalMs: initialMs,
    completedFocusCount: 0,
    muted: false,

    commitmentActive: false,
    targetSessions: 4,
    completedInCommitment: 0,

    startCommitment: (sessions: number) => {
      const clamped = Math.max(1, Math.min(12, Math.round(sessions)));
      const focusMs = get().durationsMin.focus * 60 * 1000;
      void requestNotificationPermission();
      set({
        commitmentActive: true,
        targetSessions: clamped,
        completedInCommitment: 0,
        mode: "focus",
        status: "running",
        totalMs: focusMs,
        remainingMs: focusMs,
      });
      postToWorker({ type: "START", durationMs: focusMs }, handleWorkerMessage);
      syncBlockerLock(true);
    },

    releaseCommitment: () => {
      const focusMs = get().durationsMin.focus * 60 * 1000;
      postToWorker({ type: "RESET", durationMs: focusMs }, handleWorkerMessage);
      set({
        commitmentActive: false,
        completedInCommitment: 0,
        mode: "focus",
        status: "idle",
        totalMs: focusMs,
        remainingMs: focusMs,
      });
      syncBlockerLock(false);
    },

    start: () => {
      const { status, remainingMs, commitmentActive } = get();
      if (!commitmentActive || status === "running") return;
      void requestNotificationPermission();
      set({ status: "running" });
      postToWorker(
        { type: "START", durationMs: remainingMs },
        handleWorkerMessage
      );
      syncBlockerLock(true);
    },

    pause: () => {
      const { status } = get();
      if (status !== "running") return;
      postToWorker({ type: "PAUSE" }, handleWorkerMessage);
      set({ status: "paused" });
      // Keep blocker locked while commitment is active!
    },

    toggle: () => {
      const { commitmentActive, status, start, pause } = get();
      if (!commitmentActive) return;
      if (status === "running") {
        pause();
      } else {
        start();
      }
    },

    reset: () => {
      const { mode, durationsMin, commitmentActive } = get();
      if (!commitmentActive) return;
      const durationMs = durationsMin[mode] * 60 * 1000;
      postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
      set({
        status: "idle",
        totalMs: durationMs,
        remainingMs: durationMs,
      });
    },

    setMode: (mode: TimerMode) => {
      const { durationsMin, commitmentActive } = get();
      if (commitmentActive) return;
      const durationMs = durationsMin[mode] * 60 * 1000;
      postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
      set({
        mode,
        status: "idle",
        totalMs: durationMs,
        remainingMs: durationMs,
      });
    },

    setDurations: (durations: Record<TimerMode, number>) => {
      const next = {
        focus: Math.max(1, Math.min(120, Math.round(durations.focus))),
        shortBreak: Math.max(1, Math.min(60, Math.round(durations.shortBreak))),
        longBreak: Math.max(1, Math.min(90, Math.round(durations.longBreak))),
      };
      const { mode, commitmentActive } = get();
      if (!commitmentActive) {
        const durationMs = next[mode] * 60 * 1000;
        postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
        set({
          durationsMin: next,
          totalMs: durationMs,
          remainingMs: durationMs,
        });
      } else {
        set({ durationsMin: next });
      }
    },

    skip: () => {
      const {
        mode,
        completedFocusCount,
        durationsMin,
        commitmentActive,
        targetSessions,
        completedInCommitment,
      } = get();
      if (!commitmentActive) return;

      const nextCommitmentCount =
        mode === "focus" ? completedInCommitment + 1 : completedInCommitment;

      if (nextCommitmentCount >= targetSessions) {
        const focusMs = durationsMin.focus * 60 * 1000;
        postToWorker(
          { type: "RESET", durationMs: focusMs },
          handleWorkerMessage
        );
        set({
          commitmentActive: false,
          completedInCommitment: 0,
          mode: "focus",
          status: "idle",
          totalMs: focusMs,
          remainingMs: focusMs,
        });
        syncBlockerLock(false);
        return;
      }

      const { nextMode, nextFocusCount } = nextPhase(mode, completedFocusCount);
      const durationMs = durationsMin[nextMode] * 60 * 1000;
      postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
      set({
        mode: nextMode,
        status: "idle",
        completedFocusCount: nextFocusCount,
        completedInCommitment: nextCommitmentCount,
        totalMs: durationMs,
        remainingMs: durationMs,
      });
    },

    toggleMute: () => {
      set((state) => ({ muted: !state.muted }));
    },
  };
});
