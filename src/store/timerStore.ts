import { create } from "zustand";
import {
  db,
  type SessionStatus,
  type TimerMode,
  type TimerSnapshotRecord,
  type TimerStrategy,
} from "../db";
import {
  getFocusTelemetry,
  isTauri,
  notifyUser,
  onRustTimerComplete,
  onRustTimerTick,
  onRustTimerWarning,
  pauseRustTimer,
  requestNotificationPermission,
  resetFocusTelemetry,
  resetRustTimer,
  resumeRustTimer,
  setAlwaysOnTop as setWindowAlwaysOnTop,
  setCompactMode as setWindowCompactMode,
  startRustTimer,
  updateTrayProgress,
} from "../utils/platform";
import { playCompletionChime } from "../utils/sound";
import type {
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from "../workers/timer.worker";
import { useBlockerStore } from "./blockerStore";
import { useTaskStore } from "./taskStore";

export type TimerStatus = "idle" | "running" | "paused";

export interface TimerWarning {
  remainingSeconds: number;
  mode: TimerMode;
}

export interface StartCommitmentOptions {
  strictMode?: boolean;
  taskId?: number | null;
  tags?: string[];
}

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

const SNAPSHOT_ID = "active";
const STREAK_IDLE_GRACE_MS = 30 * 60 * 1000;
const SLEEP_OVERRUN_GUARD_MS = 15 * 60 * 1000;

export interface TimerState {
  mode: TimerMode;
  strategy: TimerStrategy;
  status: TimerStatus;
  durationsMin: Record<TimerMode, number>;
  remainingMs: number;
  totalMs: number;
  elapsedMs: number;
  overtimeMs: number;
  overtimeEnabled: boolean;
  flowtimeBreakRatio: number;
  completedFocusCount: number;
  lastWorkEndTime: number | null;
  muted: boolean;
  zenMode: boolean;
  warningsEnabled: boolean;
  activeWarning: TimerWarning | null;

  // Desktop window state
  alwaysOnTop: boolean;
  breakAlwaysOnTop: boolean;
  compactMode: boolean;

  // Session metadata
  sessionTags: string[];
  sessionNotes: string;

  // Commitment / session lock state
  commitmentActive: boolean;
  strictMode: boolean;
  targetSessions: number;
  completedInCommitment: number;

  // Internal timing checkpoints
  startedAt: number | null;
  endTimeWallClock: number | null;
  checkpointElapsedMs: number;
  reconciled: boolean;

  // Actions
  startCommitment: (
    targetSessions: number,
    options?: StartCommitmentOptions
  ) => void;
  releaseCommitment: (notes?: string) => void;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  setMode: (mode: TimerMode) => void;
  setStrategy: (strategy: TimerStrategy) => void;
  setDurations: (durations: Record<TimerMode, number>) => void;
  skip: () => void;
  finishOvertime: () => void;
  toggleMute: () => void;
  toggleZenMode: () => void;
  setOvertimeEnabled: (enabled: boolean) => void;
  setFlowtimeBreakRatio: (ratio: number) => void;
  setStrictMode: (strict: boolean) => void;
  setWarningsEnabled: (enabled: boolean) => void;
  dismissWarning: () => void;
  setSessionTags: (tags: string[]) => void;
  setSessionNotes: (notes: string) => void;
  setAlwaysOnTop: (enabled: boolean) => Promise<void>;
  setBreakAlwaysOnTop: (enabled: boolean) => void;
  toggleCompactMode: () => Promise<void>;
  reconcile: () => Promise<void>;
  initDesktopListeners: () => Promise<() => void>;
}

let worker: Worker | null = null;
let countUpIntervalId: ReturnType<typeof setInterval> | null = null;
let usingRustTimer = false;
let lastTraySecond = -1;
let lastSnapshotWrite = 0;
const firedWarnings = new Set<number>();

function clearCountUpInterval(): void {
  if (countUpIntervalId !== null) {
    clearInterval(countUpIntervalId);
    countUpIntervalId = null;
  }
}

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

function computeNextPhase(
  strategy: TimerStrategy,
  currentMode: TimerMode,
  completedFocusCount: number,
  lastWorkEndTime: number | null,
  durationsMin: Record<TimerMode, number>,
  elapsedMs: number,
  flowtimeBreakRatio: number
): {
  nextMode: TimerMode;
  nextFocusCount: number;
  nextDurationMs: number;
  nextLastWorkEndTime: number | null;
} {
  if (strategy === "countdown") {
    return {
      nextMode: "focus",
      nextFocusCount:
        currentMode === "focus" ? completedFocusCount + 1 : completedFocusCount,
      nextDurationMs: durationsMin.focus * 60 * 1000,
      nextLastWorkEndTime:
        currentMode === "focus" ? Date.now() : lastWorkEndTime,
    };
  }

  if (strategy === "flowtime") {
    if (currentMode === "focus") {
      const earnedBreakMin = Math.max(
        1,
        Math.round(elapsedMs / 60_000 / Math.max(1, flowtimeBreakRatio))
      );
      return {
        nextMode: "shortBreak",
        nextFocusCount: completedFocusCount + 1,
        nextDurationMs: earnedBreakMin * 60 * 1000,
        nextLastWorkEndTime: Date.now(),
      };
    }
    return {
      nextMode: "focus",
      nextFocusCount: completedFocusCount,
      nextDurationMs: 0,
      nextLastWorkEndTime: lastWorkEndTime,
    };
  }

  // Pomodoro strategy with idle-decaying long-break streak
  if (currentMode === "focus") {
    const now = Date.now();
    const graceWindowMs =
      (durationsMin.focus + durationsMin.shortBreak) * 60 * 1000 +
      STREAK_IDLE_GRACE_MS;
    const streakExpired =
      lastWorkEndTime !== null && now - lastWorkEndTime > graceWindowMs;
    const baseCount = streakExpired ? 0 : completedFocusCount;
    const nextCount = baseCount + 1;
    const nextMode: TimerMode =
      nextCount % 4 === 0 ? "longBreak" : "shortBreak";
    return {
      nextMode,
      nextFocusCount: nextCount,
      nextDurationMs: durationsMin[nextMode] * 60 * 1000,
      nextLastWorkEndTime: now,
    };
  }

  return {
    nextMode: "focus",
    nextFocusCount: completedFocusCount,
    nextDurationMs: durationsMin.focus * 60 * 1000,
    nextLastWorkEndTime: lastWorkEndTime,
  };
}

function syncBlockerLock(commitmentActive: boolean, mode: TimerMode): void {
  void useBlockerStore
    .getState()
    .syncActiveState(commitmentActive && mode === "focus");
}

function syncAotForMode(
  alwaysOnTop: boolean,
  breakAlwaysOnTop: boolean,
  mode: TimerMode
): void {
  if (!alwaysOnTop) return;
  const shouldBeAot = mode === "focus" ? true : breakAlwaysOnTop;
  void setWindowAlwaysOnTop(shouldBeAot);
}

function syncTray(
  mode: TimerMode,
  status: TimerStatus,
  remainingMs: number,
  totalMs: number
): void {
  const sec = Math.max(0, Math.ceil(remainingMs / 1000));
  if (status === "running" && sec === lastTraySecond) return;
  lastTraySecond = sec;
  const progress =
    totalMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / totalMs)) : 0;
  void updateTrayProgress({
    mode,
    status,
    progress,
    remainingSeconds: sec,
  });
}

async function recordSession(params: {
  mode: TimerMode;
  strategy: TimerStrategy;
  status: SessionStatus;
  startedAt: number | null;
  endedAt: number;
  durationSeconds: number;
  tags: string[];
  notes: string;
}): Promise<void> {
  const {
    mode,
    strategy,
    status,
    startedAt,
    endedAt,
    durationSeconds,
    tags,
    notes,
  } = params;
  if (durationSeconds <= 0) return;

  const activeTaskId = useTaskStore.getState().activeTaskId;
  let distractingSeconds = 0;
  if (mode === "focus" && isTauri()) {
    const telemetry = await getFocusTelemetry();
    if (telemetry) {
      distractingSeconds = telemetry.distractingSeconds;
    }
    await resetFocusTelemetry();
  }

  const resolvedStartedAt =
    startedAt ?? Math.max(0, endedAt - durationSeconds * 1000);

  await db.sessions.add({
    mode,
    strategy,
    durationSeconds,
    completedAt: endedAt,
    status,
    startedAt: resolvedStartedAt,
    endedAt,
    timezoneOffset: new Date(endedAt).getTimezoneOffset(),
    tags,
    taskId: mode === "focus" ? activeTaskId : null,
    distractingSeconds,
    notes,
  });

  if (mode === "focus" && status === "completed" && activeTaskId !== null) {
    await useTaskStore.getState().incrementTaskPomodoro(activeTaskId);
  }
}

async function persistSnapshot(
  state: TimerState,
  force = false
): Promise<void> {
  const now = Date.now();
  if (!force && now - lastSnapshotWrite < 1000) return;
  lastSnapshotWrite = now;

  const snapshot: TimerSnapshotRecord = {
    id: SNAPSHOT_ID,
    strategy: state.strategy,
    mode: state.mode,
    status: state.status,
    startedAt: state.startedAt,
    endTimeWallClock: state.endTimeWallClock,
    checkpointElapsedMs: state.checkpointElapsedMs,
    totalMs: state.totalMs,
    overtimeMs: state.overtimeMs,
    overtimeEnabled: state.overtimeEnabled,
    completedFocusCount: state.completedFocusCount,
    lastWorkEndTime: state.lastWorkEndTime,
    commitmentActive: state.commitmentActive,
    targetSessions: state.targetSessions,
    completedInCommitment: state.completedInCommitment,
    strictMode: state.strictMode,
    activeTaskId: useTaskStore.getState().activeTaskId,
    sessionTags: state.sessionTags,
    zenMode: state.zenMode,
    updatedAt: now,
  };

  try {
    await db.timerSnapshot.put(snapshot);
  } catch {
    // Ignore transient IndexedDB write errors
  }
}

export const useTimerStore = create<TimerState>((set, get) => {
  const checkWarnings = (remainingMs: number, totalMs: number, mode: TimerMode) => {
    const { warningsEnabled } = get();
    if (!warningsEnabled || totalMs <= 0) return;

    const thresholds = [60, 30];
    for (const sec of thresholds) {
      if (totalMs <= sec * 1000 + 15_000) continue;
      const ms = sec * 1000;
      if (
        remainingMs <= ms &&
        remainingMs > ms - 2000 &&
        !firedWarnings.has(sec)
      ) {
        firedWarnings.add(sec);
        const title =
          mode === "focus"
            ? `Break in ${sec}s`
            : `Break ending in ${sec}s`;
        const body =
          mode === "focus"
            ? "Wrap up your current thought."
            : "Get ready to resume focus.";
        set({ activeWarning: { remainingSeconds: sec, mode } });
        void notifyUser(title, body);
      }
    }
  };

  const handlePhaseComplete = (
    overrideElapsedMs?: number,
    silentSleepOverrun = false
  ) => {
    clearCountUpInterval();
    firedWarnings.clear();

    const state = get();
    const {
      mode,
      strategy,
      totalMs,
      elapsedMs,
      overtimeMs,
      completedFocusCount,
      lastWorkEndTime,
      durationsMin,
      flowtimeBreakRatio,
      muted,
      commitmentActive,
      targetSessions,
      completedInCommitment,
      sessionTags,
      sessionNotes,
      startedAt,
      alwaysOnTop,
      breakAlwaysOnTop,
    } = state;

    const actualElapsedMs =
      overrideElapsedMs ??
      (strategy === "flowtime" && mode === "focus"
        ? elapsedMs
        : totalMs + overtimeMs);
    const endedAt = Date.now();

    void recordSession({
      mode,
      strategy,
      status: "completed",
      startedAt,
      endedAt,
      durationSeconds: Math.max(1, Math.round(actualElapsedMs / 1000)),
      tags: sessionTags,
      notes: sessionNotes,
    });

    if (!silentSleepOverrun && !muted) {
      playCompletionChime(mode);
    }

    const nextCommitmentCount =
      mode === "focus" ? completedInCommitment + 1 : completedInCommitment;

    if (commitmentActive && nextCommitmentCount >= targetSessions) {
      const focusMs =
        strategy === "flowtime" ? 0 : durationsMin.focus * 60 * 1000;
      if (!silentSleepOverrun) {
        void notifyUser(
          "Commitment complete!",
          `All ${targetSessions} sessions finished. Distraction shield lifted.`
        );
      }
      set({
        commitmentActive: false,
        strictMode: false,
        completedInCommitment: 0,
        completedFocusCount:
          mode === "focus" ? completedFocusCount + 1 : completedFocusCount,
        lastWorkEndTime: mode === "focus" ? endedAt : lastWorkEndTime,
        mode: "focus",
        status: "idle",
        totalMs: focusMs,
        remainingMs: focusMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs: 0,
        activeWarning: null,
        sessionNotes: "",
      });
      syncBlockerLock(false, "focus");
      syncAotForMode(alwaysOnTop, breakAlwaysOnTop, "focus");
      syncTray("focus", "idle", focusMs, focusMs);
      void persistSnapshot(get(), true);
      return;
    }

    if (silentSleepOverrun) {
      const focusMs =
        strategy === "flowtime" ? 0 : durationsMin.focus * 60 * 1000;
      set({
        mode: "focus",
        status: "idle",
        completedFocusCount:
          mode === "focus" ? completedFocusCount + 1 : completedFocusCount,
        lastWorkEndTime: mode === "focus" ? endedAt : lastWorkEndTime,
        completedInCommitment: nextCommitmentCount,
        totalMs: focusMs,
        remainingMs: focusMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs: 0,
        activeWarning: null,
        sessionNotes: "",
      });
      syncBlockerLock(commitmentActive, "focus");
      syncTray("focus", "idle", focusMs, focusMs);
      void persistSnapshot(get(), true);
      return;
    }

    const notificationTitle =
      mode === "focus" ? "Focus session complete" : "Break is over";
    const notificationBody =
      mode === "focus"
        ? "Time to step back and take a break."
        : "Ready to jump back into a focus session.";
    void notifyUser(notificationTitle, notificationBody);

    const {
      nextMode,
      nextFocusCount,
      nextDurationMs,
      nextLastWorkEndTime,
    } = computeNextPhase(
      strategy,
      mode,
      completedFocusCount,
      lastWorkEndTime,
      durationsMin,
      actualElapsedMs,
      flowtimeBreakRatio
    );

    set({
      mode: nextMode,
      status: "idle",
      completedFocusCount: nextFocusCount,
      lastWorkEndTime: nextLastWorkEndTime,
      completedInCommitment: nextCommitmentCount,
      totalMs: nextDurationMs,
      remainingMs: nextDurationMs,
      elapsedMs: 0,
      overtimeMs: 0,
      startedAt: null,
      endTimeWallClock: null,
      checkpointElapsedMs: 0,
      activeWarning: null,
      sessionNotes: "",
    });
    syncBlockerLock(commitmentActive, nextMode);
    syncAotForMode(alwaysOnTop, breakAlwaysOnTop, nextMode);
    syncTray(nextMode, "idle", nextDurationMs, nextDurationMs);
    void persistSnapshot(get(), true);
  };

  const startCountUpLoop = () => {
    clearCountUpInterval();
    countUpIntervalId = setInterval(() => {
      const s = get();
      if (s.status !== "running" || s.startedAt === null) {
        clearCountUpInterval();
        return;
      }
      const now = Date.now();
      const currentElapsed = s.checkpointElapsedMs + (now - s.startedAt);
      if (s.strategy === "flowtime" && s.mode === "focus") {
        set({ elapsedMs: currentElapsed, remainingMs: 0 });
      } else if (s.overtimeEnabled) {
        const overtime = Math.max(0, currentElapsed - s.totalMs);
        set({
          elapsedMs: currentElapsed,
          remainingMs: 0,
          overtimeMs: overtime,
        });
      }
      void persistSnapshot(get());
    }, 250);
  };

  const handleWorkerMessage = (msg: WorkerOutboundMessage) => {
    if (usingRustTimer) return;

    if (msg.type === "TICK") {
      const s = get();
      const elapsed = Math.max(0, s.totalMs - msg.remainingMs);
      set({ remainingMs: msg.remainingMs, elapsedMs: elapsed });
      checkWarnings(msg.remainingMs, s.totalMs, s.mode);
      syncTray(s.mode, s.status, msg.remainingMs, s.totalMs);
      void persistSnapshot(get());
      return;
    }

    if (msg.type === "COMPLETE") {
      const s = get();
      if (s.overtimeEnabled) {
        // Switch into overtime count-up mode
        set({
          remainingMs: 0,
          overtimeMs: 1,
          startedAt: Date.now(),
          checkpointElapsedMs: s.totalMs,
          endTimeWallClock: null,
        });
        if (!s.muted) {
          playCompletionChime(s.mode);
        }
        void notifyUser(
          "Target reached — Overtime active",
          "Timer is now counting up (+MM:SS). Finish when ready."
        );
        startCountUpLoop();
        void persistSnapshot(get(), true);
        return;
      }
      handlePhaseComplete();
    }
  };

  const startActiveEngine = async (durationMs: number) => {
    const s = get();
    firedWarnings.clear();

    if (isTauri()) {
      const ok = await startRustTimer({
        mode: s.mode,
        strategy: s.strategy,
        durationMs,
        elapsedMs: s.checkpointElapsedMs,
        overtimeEnabled: s.overtimeEnabled,
      });
      if (ok) {
        usingRustTimer = true;
        return;
      }
    }

    usingRustTimer = false;
    if (
      (s.strategy === "flowtime" && s.mode === "focus") ||
      (s.overtimeEnabled && s.remainingMs === 0)
    ) {
      startCountUpLoop();
    } else {
      postToWorker({ type: "START", durationMs }, handleWorkerMessage);
    }
  };

  const initialMs = DEFAULT_DURATIONS_MIN.focus * 60 * 1000;

  return {
    mode: "focus",
    strategy: "pomodoro",
    status: "idle",
    durationsMin: { ...DEFAULT_DURATIONS_MIN },
    remainingMs: initialMs,
    totalMs: initialMs,
    elapsedMs: 0,
    overtimeMs: 0,
    overtimeEnabled: false,
    flowtimeBreakRatio: 5,
    completedFocusCount: 0,
    lastWorkEndTime: null,
    muted: false,
    zenMode: false,
    warningsEnabled: true,
    activeWarning: null,

    alwaysOnTop: false,
    breakAlwaysOnTop: false,
    compactMode: false,

    sessionTags: [],
    sessionNotes: "",

    commitmentActive: false,
    strictMode: false,
    targetSessions: 4,
    completedInCommitment: 0,

    startedAt: null,
    endTimeWallClock: null,
    checkpointElapsedMs: 0,
    reconciled: false,

    startCommitment: (sessions: number, options?: StartCommitmentOptions) => {
      const clamped = Math.max(1, Math.min(12, Math.round(sessions)));
      const { strategy, durationsMin, alwaysOnTop, breakAlwaysOnTop } = get();
      const focusMs =
        strategy === "flowtime" ? 0 : durationsMin.focus * 60 * 1000;
      const now = Date.now();

      if (options?.taskId !== undefined) {
        useTaskStore.getState().setActiveTask(options.taskId);
      }

      void requestNotificationPermission();
      set({
        commitmentActive: true,
        strictMode: options?.strictMode ?? false,
        sessionTags: options?.tags ?? get().sessionTags,
        targetSessions: clamped,
        completedInCommitment: 0,
        mode: "focus",
        status: "running",
        totalMs: focusMs,
        remainingMs: focusMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: now,
        endTimeWallClock: focusMs > 0 ? now + focusMs : null,
        checkpointElapsedMs: 0,
        activeWarning: null,
      });

      void startActiveEngine(focusMs);
      syncBlockerLock(true, "focus");
      syncAotForMode(alwaysOnTop, breakAlwaysOnTop, "focus");
      syncTray("focus", "running", focusMs, focusMs);
      void persistSnapshot(get(), true);
    },

    releaseCommitment: (notes?: string) => {
      const s = get();
      clearCountUpInterval();
      if (usingRustTimer) {
        void resetRustTimer(0);
        usingRustTimer = false;
      }

      if (s.status !== "idle" && s.elapsedMs > 5000) {
        void recordSession({
          mode: s.mode,
          strategy: s.strategy,
          status: "abandoned",
          startedAt: s.startedAt,
          endedAt: Date.now(),
          durationSeconds: Math.round(s.elapsedMs / 1000),
          tags: s.sessionTags,
          notes: notes ?? s.sessionNotes,
        });
      }

      const focusMs =
        s.strategy === "flowtime" ? 0 : s.durationsMin.focus * 60 * 1000;
      postToWorker({ type: "RESET", durationMs: focusMs }, handleWorkerMessage);
      set({
        commitmentActive: false,
        strictMode: false,
        completedInCommitment: 0,
        mode: "focus",
        status: "idle",
        totalMs: focusMs,
        remainingMs: focusMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs: 0,
        activeWarning: null,
        sessionNotes: "",
      });
      syncBlockerLock(false, "focus");
      syncTray("focus", "idle", focusMs, focusMs);
      void persistSnapshot(get(), true);
    },

    start: () => {
      const { status, remainingMs, commitmentActive, mode, totalMs } = get();
      if (!commitmentActive || status === "running") return;
      void requestNotificationPermission();
      const now = Date.now();
      const endTimeWallClock = remainingMs > 0 ? now + remainingMs : null;

      set({
        status: "running",
        startedAt: now,
        endTimeWallClock,
      });

      if (usingRustTimer && get().checkpointElapsedMs > 0) {
        void resumeRustTimer();
      } else {
        void startActiveEngine(remainingMs);
      }

      syncBlockerLock(true, mode);
      syncTray(mode, "running", remainingMs, totalMs);
      void persistSnapshot(get(), true);
    },

    pause: () => {
      const s = get();
      if (s.status !== "running") return;
      if (s.strictMode && s.commitmentActive && s.mode === "focus") return;

      clearCountUpInterval();
      if (usingRustTimer) {
        void pauseRustTimer();
      } else {
        postToWorker({ type: "PAUSE" }, handleWorkerMessage);
      }

      const now = Date.now();
      const delta = s.startedAt !== null ? now - s.startedAt : 0;
      const checkpointElapsedMs = s.checkpointElapsedMs + delta;

      set({
        status: "paused",
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs,
      });
      syncTray(s.mode, "paused", s.remainingMs, s.totalMs);
      void persistSnapshot(get(), true);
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
      const s = get();
      if (!s.commitmentActive) return;
      if (s.strictMode && s.mode === "focus") return;

      clearCountUpInterval();
      firedWarnings.clear();
      const durationMs =
        s.strategy === "flowtime" && s.mode === "focus"
          ? 0
          : s.durationsMin[s.mode] * 60 * 1000;

      if (usingRustTimer) {
        void resetRustTimer(durationMs);
        usingRustTimer = false;
      } else {
        postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
      }

      set({
        status: "idle",
        totalMs: durationMs,
        remainingMs: durationMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs: 0,
        activeWarning: null,
      });
      syncTray(s.mode, "idle", durationMs, durationMs);
      void persistSnapshot(get(), true);
    },

    setMode: (mode: TimerMode) => {
      const { durationsMin, commitmentActive, strategy } = get();
      if (commitmentActive) return;
      clearCountUpInterval();
      firedWarnings.clear();
      const durationMs =
        strategy === "flowtime" && mode === "focus"
          ? 0
          : durationsMin[mode] * 60 * 1000;
      postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
      set({
        mode,
        status: "idle",
        totalMs: durationMs,
        remainingMs: durationMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs: 0,
        activeWarning: null,
      });
      syncTray(mode, "idle", durationMs, durationMs);
      void persistSnapshot(get(), true);
    },

    setStrategy: (strategy: TimerStrategy) => {
      const { commitmentActive, durationsMin, mode } = get();
      if (commitmentActive) return;
      clearCountUpInterval();
      firedWarnings.clear();
      const durationMs =
        strategy === "flowtime" && mode === "focus"
          ? 0
          : durationsMin[mode] * 60 * 1000;
      postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
      set({
        strategy,
        status: "idle",
        totalMs: durationMs,
        remainingMs: durationMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs: 0,
        activeWarning: null,
      });
      void persistSnapshot(get(), true);
    },

    setDurations: (durations: Record<TimerMode, number>) => {
      const next = {
        focus: Math.max(1, Math.min(120, Math.round(durations.focus))),
        shortBreak: Math.max(1, Math.min(60, Math.round(durations.shortBreak))),
        longBreak: Math.max(1, Math.min(90, Math.round(durations.longBreak))),
      };
      const { mode, commitmentActive, strategy } = get();
      if (!commitmentActive) {
        const durationMs =
          strategy === "flowtime" && mode === "focus"
            ? 0
            : next[mode] * 60 * 1000;
        postToWorker({ type: "RESET", durationMs }, handleWorkerMessage);
        set({
          durationsMin: next,
          totalMs: durationMs,
          remainingMs: durationMs,
          elapsedMs: 0,
          overtimeMs: 0,
        });
      } else {
        set({ durationsMin: next });
      }
    },

    skip: () => {
      const s = get();
      if (!s.commitmentActive) return;
      if (s.strictMode && s.mode === "focus") return;

      clearCountUpInterval();
      firedWarnings.clear();
      if (usingRustTimer) {
        void resetRustTimer(0);
        usingRustTimer = false;
      }

      if (s.elapsedMs > 5000) {
        void recordSession({
          mode: s.mode,
          strategy: s.strategy,
          status: "abandoned",
          startedAt: s.startedAt,
          endedAt: Date.now(),
          durationSeconds: Math.round(s.elapsedMs / 1000),
          tags: s.sessionTags,
          notes: s.sessionNotes,
        });
      }

      const nextCommitmentCount =
        s.mode === "focus"
          ? s.completedInCommitment + 1
          : s.completedInCommitment;

      if (nextCommitmentCount >= s.targetSessions) {
        const focusMs =
          s.strategy === "flowtime" ? 0 : s.durationsMin.focus * 60 * 1000;
        postToWorker(
          { type: "RESET", durationMs: focusMs },
          handleWorkerMessage
        );
        set({
          commitmentActive: false,
          strictMode: false,
          completedInCommitment: 0,
          mode: "focus",
          status: "idle",
          totalMs: focusMs,
          remainingMs: focusMs,
          elapsedMs: 0,
          overtimeMs: 0,
          startedAt: null,
          endTimeWallClock: null,
          checkpointElapsedMs: 0,
          activeWarning: null,
          sessionNotes: "",
        });
        syncBlockerLock(false, "focus");
        syncTray("focus", "idle", focusMs, focusMs);
        void persistSnapshot(get(), true);
        return;
      }

      const { nextMode, nextFocusCount, nextDurationMs, nextLastWorkEndTime } =
        computeNextPhase(
          s.strategy,
          s.mode,
          s.completedFocusCount,
          s.lastWorkEndTime,
          s.durationsMin,
          s.elapsedMs,
          s.flowtimeBreakRatio
        );
      postToWorker(
        { type: "RESET", durationMs: nextDurationMs },
        handleWorkerMessage
      );
      set({
        mode: nextMode,
        status: "idle",
        completedFocusCount: nextFocusCount,
        lastWorkEndTime: nextLastWorkEndTime,
        completedInCommitment: nextCommitmentCount,
        totalMs: nextDurationMs,
        remainingMs: nextDurationMs,
        elapsedMs: 0,
        overtimeMs: 0,
        startedAt: null,
        endTimeWallClock: null,
        checkpointElapsedMs: 0,
        activeWarning: null,
        sessionNotes: "",
      });
      syncBlockerLock(s.commitmentActive, nextMode);
      syncAotForMode(s.alwaysOnTop, s.breakAlwaysOnTop, nextMode);
      syncTray(nextMode, "idle", nextDurationMs, nextDurationMs);
      void persistSnapshot(get(), true);
    },

    finishOvertime: () => {
      const s = get();
      if (s.status === "idle") return;
      if (usingRustTimer) {
        void resetRustTimer(0);
        usingRustTimer = false;
      }
      handlePhaseComplete(s.elapsedMs, false);
    },

    toggleMute: () => {
      set((state) => ({ muted: !state.muted }));
    },

    toggleZenMode: () => {
      set((state) => ({ zenMode: !state.zenMode }));
      void persistSnapshot(get(), true);
    },

    setOvertimeEnabled: (enabled: boolean) => {
      set({ overtimeEnabled: enabled });
      void persistSnapshot(get(), true);
    },

    setFlowtimeBreakRatio: (ratio: number) => {
      set({ flowtimeBreakRatio: Math.max(1, Math.min(20, Math.round(ratio))) });
    },

    setStrictMode: (strict: boolean) => {
      if (get().commitmentActive) return;
      set({ strictMode: strict });
    },

    setWarningsEnabled: (enabled: boolean) => {
      set({ warningsEnabled: enabled });
    },

    dismissWarning: () => {
      set({ activeWarning: null });
    },

    setSessionTags: (tags: string[]) => {
      set({ sessionTags: tags });
    },

    setSessionNotes: (notes: string) => {
      set({ sessionNotes: notes });
    },

    setAlwaysOnTop: async (enabled: boolean) => {
      set({ alwaysOnTop: enabled });
      const { mode, breakAlwaysOnTop } = get();
      const effective = enabled && (mode === "focus" || breakAlwaysOnTop);
      await setWindowAlwaysOnTop(effective);
    },

    setBreakAlwaysOnTop: (enabled: boolean) => {
      set({ breakAlwaysOnTop: enabled });
      const { alwaysOnTop, mode } = get();
      if (alwaysOnTop && mode !== "focus") {
        void setWindowAlwaysOnTop(enabled);
      }
    },

    toggleCompactMode: async () => {
      const next = !get().compactMode;
      set({ compactMode: next });
      await setWindowCompactMode(next);
    },

    reconcile: async () => {
      try {
        const snapshot = await db.timerSnapshot.get(SNAPSHOT_ID);
        if (!snapshot) {
          set({ reconciled: true });
          return;
        }

        if (snapshot.activeTaskId !== null) {
          useTaskStore.getState().setActiveTask(snapshot.activeTaskId);
        }

        const now = Date.now();
        if (snapshot.status === "running" && snapshot.startedAt !== null) {
          // Flowtime count-up recovery
          if (snapshot.strategy === "flowtime" && snapshot.mode === "focus") {
            const elapsedMs =
              snapshot.checkpointElapsedMs + Math.max(0, now - snapshot.startedAt);
            set({
              strategy: snapshot.strategy,
              mode: snapshot.mode,
              status: "running",
              totalMs: 0,
              remainingMs: 0,
              elapsedMs,
              overtimeMs: 0,
              overtimeEnabled: snapshot.overtimeEnabled,
              completedFocusCount: snapshot.completedFocusCount,
              lastWorkEndTime: snapshot.lastWorkEndTime,
              commitmentActive: snapshot.commitmentActive,
              targetSessions: snapshot.targetSessions,
              completedInCommitment: snapshot.completedInCommitment,
              strictMode: snapshot.strictMode,
              sessionTags: snapshot.sessionTags,
              zenMode: snapshot.zenMode,
              startedAt: snapshot.startedAt,
              endTimeWallClock: null,
              checkpointElapsedMs: snapshot.checkpointElapsedMs,
              reconciled: true,
            });
            syncBlockerLock(snapshot.commitmentActive, snapshot.mode);
            void startActiveEngine(0);
            return;
          }

          // Countdown / Pomodoro recovery
          if (snapshot.endTimeWallClock !== null) {
            const remaining = snapshot.endTimeWallClock - now;
            if (remaining > 0) {
              const elapsedMs = Math.max(0, snapshot.totalMs - remaining);
              set({
                strategy: snapshot.strategy,
                mode: snapshot.mode,
                status: "running",
                totalMs: snapshot.totalMs,
                remainingMs: remaining,
                elapsedMs,
                overtimeMs: 0,
                overtimeEnabled: snapshot.overtimeEnabled,
                completedFocusCount: snapshot.completedFocusCount,
                lastWorkEndTime: snapshot.lastWorkEndTime,
                commitmentActive: snapshot.commitmentActive,
                targetSessions: snapshot.targetSessions,
                completedInCommitment: snapshot.completedInCommitment,
                strictMode: snapshot.strictMode,
                sessionTags: snapshot.sessionTags,
                zenMode: snapshot.zenMode,
                startedAt: snapshot.startedAt,
                endTimeWallClock: snapshot.endTimeWallClock,
                checkpointElapsedMs: snapshot.checkpointElapsedMs,
                reconciled: true,
              });
              syncBlockerLock(snapshot.commitmentActive, snapshot.mode);
              void startActiveEngine(remaining);
              return;
            }

            // Expired while closed/asleep
            const overrunMs = -remaining;
            const isSleepOverrun = overrunMs > SLEEP_OVERRUN_GUARD_MS;

            set({
              strategy: snapshot.strategy,
              mode: snapshot.mode,
              totalMs: snapshot.totalMs,
              elapsedMs: snapshot.totalMs,
              overtimeEnabled: snapshot.overtimeEnabled,
              completedFocusCount: snapshot.completedFocusCount,
              lastWorkEndTime: snapshot.lastWorkEndTime,
              commitmentActive: snapshot.commitmentActive,
              targetSessions: snapshot.targetSessions,
              completedInCommitment: snapshot.completedInCommitment,
              strictMode: snapshot.strictMode,
              sessionTags: snapshot.sessionTags,
              zenMode: snapshot.zenMode,
              startedAt: snapshot.startedAt,
              reconciled: true,
            });
            handlePhaseComplete(snapshot.totalMs, isSleepOverrun);
            return;
          }
        }

        // Idle or paused recovery
        const remainingMs =
          snapshot.status === "paused"
            ? Math.max(0, snapshot.totalMs - snapshot.checkpointElapsedMs)
            : snapshot.totalMs;

        set({
          strategy: snapshot.strategy,
          mode: snapshot.mode,
          status: snapshot.status,
          totalMs: snapshot.totalMs,
          remainingMs,
          elapsedMs: snapshot.checkpointElapsedMs,
          overtimeMs: snapshot.overtimeMs,
          overtimeEnabled: snapshot.overtimeEnabled,
          completedFocusCount: snapshot.completedFocusCount,
          lastWorkEndTime: snapshot.lastWorkEndTime,
          commitmentActive: snapshot.commitmentActive,
          targetSessions: snapshot.targetSessions,
          completedInCommitment: snapshot.completedInCommitment,
          strictMode: snapshot.strictMode,
          sessionTags: snapshot.sessionTags,
          zenMode: snapshot.zenMode,
          startedAt: null,
          endTimeWallClock: null,
          checkpointElapsedMs: snapshot.checkpointElapsedMs,
          reconciled: true,
        });
        syncBlockerLock(snapshot.commitmentActive, snapshot.mode);
      } catch {
        set({ reconciled: true });
      }
    },

    initDesktopListeners: async () => {
      const unlistenTick = await onRustTimerTick((e) => {
        usingRustTimer = true;
        const s = get();
        set({
          remainingMs: e.remainingMs,
          elapsedMs: e.elapsedMs,
          overtimeMs: e.overtimeMs,
          status: e.status,
        });
        syncTray(s.mode, e.status, e.remainingMs, s.totalMs);
        void persistSnapshot(get());
      });

      const unlistenWarn = await onRustTimerWarning((e) => {
        if (!get().warningsEnabled) return;
        set({
          activeWarning: {
            remainingSeconds: e.remainingSeconds,
            mode: e.mode,
          },
        });
      });

      const unlistenComplete = await onRustTimerComplete((e) => {
        handlePhaseComplete(e.elapsedMs, e.sleepOverrun ?? false);
      });

      const onVisibilityChange = () => {
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "visible"
        ) {
          void get().reconcile();
        }
      };

      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onVisibilityChange);
      }

      return () => {
        unlistenTick();
        unlistenWarn();
        unlistenComplete();
        if (typeof document !== "undefined") {
          document.removeEventListener("visibilitychange", onVisibilityChange);
        }
      };
    },
  };
});
