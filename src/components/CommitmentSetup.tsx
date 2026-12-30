import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckSquare,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Tag,
} from "lucide-react";
import type { TimerStrategy } from "../db";
import { useBlockerStore } from "../store/blockerStore";
import { useTaskStore } from "../store/taskStore";
import { useTimerStore } from "../store/timerStore";

const PRESETS = [2, 4, 5, 6, 8];
const COUNTDOWN_PRESETS = [10, 15, 25, 45, 60];

const STRATEGIES: { id: TimerStrategy; label: string; hint: string }[] = [
  { id: "pomodoro", label: "Pomodoro", hint: "Fixed blocks" },
  { id: "flowtime", label: "Flowtime", hint: "Count-up flow" },
  { id: "countdown", label: "Countdown", hint: "Single timer" },
];

interface CommitmentSetupProps {
  onOpenBlocker: () => void;
  onOpenTasks?: () => void;
}

export function CommitmentSetup({
  onOpenBlocker,
  onOpenTasks,
}: CommitmentSetupProps) {
  const defaultTarget = useTimerStore((s) => s.targetSessions);
  const strategy = useTimerStore((s) => s.strategy);
  const setStrategy = useTimerStore((s) => s.setStrategy);
  const startCommitment = useTimerStore((s) => s.startCommitment);
  const durationsMin = useTimerStore((s) => s.durationsMin);
  const setDurations = useTimerStore((s) => s.setDurations);
  const flowtimeBreakRatio = useTimerStore((s) => s.flowtimeBreakRatio);
  const sessionTags = useTimerStore((s) => s.sessionTags);

  const tasks = useTaskStore((s) => s.tasks);
  const tasksLoaded = useTaskStore((s) => s.loaded);
  const activeTaskId = useTaskStore((s) => s.activeTaskId);
  const loadTasks = useTaskStore((s) => s.loadTasks);
  const setActiveTask = useTaskStore((s) => s.setActiveTask);

  const blockerEnabled = useBlockerStore((s) => s.enabled);
  const domainsCount = useBlockerStore((s) => s.domains.length);
  const appsCount = useBlockerStore((s) => s.apps.length);

  const [sessions, setSessions] = useState(defaultTarget);
  const [countdownMin, setCountdownMin] = useState(durationsMin.focus);
  const [tagInput, setTagInput] = useState(sessionTags.join(", "));

  useEffect(() => {
    if (!tasksLoaded) {
      void loadTasks();
    }
  }, [tasksLoaded, loadTasks]);

  const incompleteTasks = tasks.filter((t) => !t.done);
  const totalFocusMinutes = sessions * durationsMin.focus;
  const effectiveSessions = strategy === "pomodoro" ? sessions : 1;

  const handleLockIn = () => {
    const parsedTags = tagInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (strategy === "countdown" && countdownMin !== durationsMin.focus) {
      setDurations({ ...durationsMin, focus: countdownMin });
    }
    startCommitment(effectiveSessions, {
      taskId: activeTaskId,
      tags: parsedTags,
    });
  };

  return (
    <div className="flex w-full max-w-[clamp(20rem,44vw,27rem)] flex-col items-center gap-[clamp(0.85rem,2.2vh,1.35rem)] text-center transition-all duration-300">
      {/* Strategy Selector */}
      <div
        role="tablist"
        aria-label="Focus strategy"
        className="inline-flex w-full items-center rounded-full border p-1"
        style={{
          backgroundColor: "var(--sw-surface)",
          borderColor: "var(--sw-border)",
        }}
      >
        {STRATEGIES.map((item) => {
          const active = strategy === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStrategy(item.id)}
              className="flex-1 cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200"
              style={
                active
                  ? {
                      backgroundColor: "var(--sw-text)",
                      color: "var(--sw-bg)",
                    }
                  : {
                      color: "var(--sw-muted)",
                    }
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Header + Strategy-specific Goal (uniform height across all strategies) */}
      <div className="flex h-[212px] w-full flex-col items-center justify-center gap-4">
        {strategy === "pomodoro" ? (
        <>
          <div className="space-y-1.5">
            <span
              className="text-[11px] font-medium tracking-[0.2em] uppercase"
              style={{ color: "var(--sw-focus)" }}
            >
              Set Your Focus Goal
            </span>
            <h1
              className="text-2xl font-light tracking-tight"
              style={{ color: "var(--sw-text)" }}
            >
              How many sessions today?
            </h1>
            <p className="text-xs" style={{ color: "var(--sw-muted)" }}>
              {sessions} × {durationsMin.focus}m focus ({totalFocusMinutes} min
              total)
            </p>
          </div>

          {/* Stepper */}
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setSessions((n) => Math.max(1, n - 1))}
              aria-label="Decrease sessions"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            >
              <Minus className="h-4 w-4" />
            </button>

            <div className="w-20 text-center">
              <span
                className="text-5xl font-light tabular-nums transition-all duration-200"
                style={{ color: "var(--sw-text)" }}
              >
                {sessions}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSessions((n) => Math.min(12, n + 1))}
              aria-label="Increase sessions"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Presets */}
          <div className="flex items-center gap-2">
            {PRESETS.map((preset) => {
              const active = sessions === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSessions(preset)}
                  className="cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 active:scale-95"
                  style={
                    active
                      ? {
                          borderColor:
                            "color-mix(in srgb, var(--sw-focus) 60%, transparent)",
                          backgroundColor:
                            "color-mix(in srgb, var(--sw-focus) 15%, transparent)",
                          color: "var(--sw-focus)",
                        }
                      : {
                          borderColor: "var(--sw-border)",
                          backgroundColor: "var(--sw-surface)",
                          color: "var(--sw-muted)",
                        }
                  }
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </>
      ) : strategy === "flowtime" ? (
        <div className="space-y-1.5 py-2">
          <span
            className="text-[11px] font-medium tracking-[0.2em] uppercase"
            style={{ color: "var(--sw-focus)" }}
          >
            Flowtime Mode
          </span>
          <h1
            className="text-2xl font-light tracking-tight"
            style={{ color: "var(--sw-text)" }}
          >
            Count up while in flow
          </h1>
          <p className="text-xs" style={{ color: "var(--sw-muted)" }}>
            Stop whenever focus fades — earn 1m break per {flowtimeBreakRatio}m
            focused.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-1.5">
            <span
              className="text-[11px] font-medium tracking-[0.2em] uppercase"
              style={{ color: "var(--sw-focus)" }}
            >
              Countdown Mode
            </span>
            <h1
              className="text-2xl font-light tracking-tight"
              style={{ color: "var(--sw-text)" }}
            >
              Set countdown minutes
            </h1>
            <p className="text-xs" style={{ color: "var(--sw-muted)" }}>
              Single {countdownMin}m block without automatic breaks.
            </p>
          </div>

          {/* Countdown Minutes Stepper */}
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setCountdownMin((m) => Math.max(1, m - 5))}
              aria-label="Decrease countdown minutes"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            >
              <Minus className="h-4 w-4" />
            </button>

            <div className="w-24 text-center">
              <span
                className="text-5xl font-light tabular-nums transition-all duration-200"
                style={{ color: "var(--sw-text)" }}
              >
                {countdownMin}
              </span>
              <span
                className="ml-0.5 text-sm"
                style={{ color: "var(--sw-muted)" }}
              >
                m
              </span>
            </div>

            <button
              type="button"
              onClick={() => setCountdownMin((m) => Math.min(180, m + 5))}
              aria-label="Increase countdown minutes"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-text)",
              }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {/* Countdown Presets */}
          <div className="flex items-center gap-2">
            {COUNTDOWN_PRESETS.map((preset) => {
              const active = countdownMin === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCountdownMin(preset)}
                  className="cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-all duration-200 active:scale-95"
                  style={
                    active
                      ? {
                          borderColor:
                            "color-mix(in srgb, var(--sw-focus) 60%, transparent)",
                          backgroundColor:
                            "color-mix(in srgb, var(--sw-focus) 15%, transparent)",
                          color: "var(--sw-focus)",
                        }
                      : {
                          borderColor: "var(--sw-border)",
                          backgroundColor: "var(--sw-surface)",
                          color: "var(--sw-muted)",
                        }
                  }
                >
                  {preset}m
                </button>
              );
            })}
          </div>
        </>
      )}
      </div>

      {/* Optional Task Picker & Tags */}
      <div className="w-full space-y-2 text-left">
        <div className="flex items-center gap-2">
          <div
            className="flex flex-1 items-center gap-2 rounded-xl border px-3 py-2"
            style={{
              backgroundColor: "var(--sw-surface)",
              borderColor: "var(--sw-border)",
            }}
          >
            <CheckSquare
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--sw-muted)" }}
            />
            <select
              aria-label="Active task"
              value={activeTaskId ?? ""}
              onChange={(e) =>
                setActiveTask(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full bg-transparent text-xs outline-none"
              style={{ color: "var(--sw-text)" }}
            >
              <option value="" style={{ backgroundColor: "var(--sw-bg)" }}>
                No task selected
              </option>
              {incompleteTasks.map((t) => (
                <option
                  key={t.id}
                  value={t.id}
                  style={{ backgroundColor: "var(--sw-bg)" }}
                >
                  {t.title} ({t.completedPomodoros}/{t.estimatedPomodoros})
                </option>
              ))}
            </select>
          </div>

          {onOpenTasks && (
            <button
              type="button"
              onClick={onOpenTasks}
              className="cursor-pointer rounded-xl border px-3 py-2 text-xs transition-opacity hover:opacity-85"
              style={{
                backgroundColor: "var(--sw-surface)",
                borderColor: "var(--sw-border)",
                color: "var(--sw-muted)",
              }}
            >
              Tasks
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-2 rounded-xl border px-3 py-2"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
          }}
        >
          <Tag
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--sw-muted)" }}
          />
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            placeholder="Session tags (e.g. deep-work, coding)"
            className="w-full bg-transparent text-xs outline-none"
            style={{ color: "var(--sw-text)" }}
          />
        </div>
      </div>

      {/* Warning banner */}
      <div
        className="w-full rounded-xl border p-3.5 text-left"
        style={{
          borderColor: "color-mix(in srgb, var(--sw-focus) 30%, transparent)",
          backgroundColor:
            "color-mix(in srgb, var(--sw-focus) 10%, transparent)",
        }}
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: "var(--sw-focus)" }}
          />
          <div className="space-y-1">
            <p
              className="text-xs font-medium"
              style={{ color: "var(--sw-text)" }}
            >
              Distraction shield stays locked
            </p>
            <p
              className="text-[11px] leading-relaxed"
              style={{ color: "var(--sw-muted)" }}
            >
              {blockerEnabled
                ? `Blocking ${domainsCount} websites and ${appsCount} apps until ${
                    strategy === "pomodoro"
                      ? `all ${sessions} sessions finish`
                      : "the session finishes"
                  } or you explicitly release the commitment.`
                : "Focus Blocker is currently turned off. You can enable it before locking in."}
            </p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex w-full flex-col gap-2.5">
        <button
          type="button"
          onClick={handleLockIn}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold shadow-lg transition-all duration-200 hover:scale-[1.01] hover:opacity-95 active:scale-[0.98]"
          style={{
            backgroundColor: "var(--sw-focus)",
            color: "var(--sw-bg)",
          }}
        >
          <Lock className="h-4 w-4" />
          {strategy === "pomodoro"
            ? `Lock In & Start (${sessions} ${sessions === 1 ? "Session" : "Sessions"})`
            : strategy === "flowtime"
              ? "Lock In & Start Flow"
              : "Lock In & Start Countdown"}
        </button>

        <button
          type="button"
          onClick={onOpenBlocker}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs transition-colors hover:opacity-90"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-muted)",
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Configure Blocked Sites &amp; Apps
        </button>
      </div>
    </div>
  );
}
