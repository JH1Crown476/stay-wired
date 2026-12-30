import { Bell, Target, X } from "lucide-react";
import { useTaskStore } from "../store/taskStore";
import { MODE_LABELS, useTimerStore } from "../store/timerStore";
import { formatTime } from "../utils/format";

const RING_SIZE = 272;
const STROKE_WIDTH = 4.5;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const FLOWTIME_CYCLE_MS = 25 * 60 * 1000;

export function TimerDisplay() {
  const mode = useTimerStore((s) => s.mode);
  const strategy = useTimerStore((s) => s.strategy);
  const status = useTimerStore((s) => s.status);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const totalMs = useTimerStore((s) => s.totalMs);
  const elapsedMs = useTimerStore((s) => s.elapsedMs);
  const overtimeMs = useTimerStore((s) => s.overtimeMs);
  const zenMode = useTimerStore((s) => s.zenMode);
  const activeWarning = useTimerStore((s) => s.activeWarning);
  const dismissWarning = useTimerStore((s) => s.dismissWarning);
  const toggleZenMode = useTimerStore((s) => s.toggleZenMode);
  const targetSessions = useTimerStore((s) => s.targetSessions);
  const completedInCommitment = useTimerStore((s) => s.completedInCommitment);

  const tasks = useTaskStore((s) => s.tasks);
  const activeTaskId = useTaskStore((s) => s.activeTaskId);
  const activeTask =
    activeTaskId !== null
      ? tasks.find((t) => t.id === activeTaskId) ?? null
      : null;

  const isRunning = status === "running";
  const isOvertime = overtimeMs > 0;
  const isFlowtimeFocus = strategy === "flowtime" && mode === "focus";

  // Start full (1) and deplete toward empty (0) as time runs down
  const progress = isOvertime
    ? 1
    : isFlowtimeFocus
      ? 1 - (elapsedMs % FLOWTIME_CYCLE_MS) / FLOWTIME_CYCLE_MS
      : totalMs > 0
        ? Math.min(1, Math.max(0, remainingMs / totalMs))
        : 0;
  const dashOffset = CIRCUMFERENCE * (1 - progress);

  const accentColor =
    mode === "focus"
      ? "var(--sw-focus)"
      : mode === "shortBreak"
        ? "var(--sw-short)"
        : "var(--sw-long)";

  const displayTime = isOvertime
    ? `+${formatTime(overtimeMs)}`
    : isFlowtimeFocus
      ? formatTime(elapsedMs)
      : formatTime(remainingMs);

  const currentSessionNum = Math.min(
    targetSessions,
    completedInCommitment + (mode === "focus" ? 1 : 0)
  );

  return (
    <div className="relative flex flex-col items-center gap-5">
      {/* Non-intrusive pre-break / break-end warning toast */}
      {activeWarning && !zenMode && (
        <div
          role="status"
          className="animate-fade-slide-up flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs shadow-lg"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: accentColor,
            color: "var(--sw-text)",
          }}
        >
          <Bell className="h-3.5 w-3.5" style={{ color: accentColor }} />
          <span>
            {activeWarning.mode === "focus"
              ? `Break starting in ${activeWarning.remainingSeconds}s`
              : `Break ending in ${activeWarning.remainingSeconds}s`}
          </span>
          <button
            type="button"
            onClick={dismissWarning}
            aria-label="Dismiss warning"
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Active task badge */}
      {activeTask && !zenMode && (
        <div
          className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-text)",
          }}
        >
          <Target className="h-3.5 w-3.5" style={{ color: "var(--sw-focus)" }} />
          <span className="max-w-[200px] truncate font-medium">
            {activeTask.title}
          </span>
          <span
            className="text-[10px] tabular-nums"
            style={{ color: "var(--sw-muted)" }}
          >
            {activeTask.completedPomodoros}/{activeTask.estimatedPomodoros}
          </span>
        </div>
      )}

      {/* Breathing Ring — scales fluidly across desktop, portrait phone, and landscape phone */}
      <div className="relative flex h-[clamp(168px,42vmin,340px)] w-[clamp(168px,42vmin,340px)] items-center justify-center transition-[width,height] duration-300 ease-out">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-[4%] rounded-full border transition-all duration-700 ${
            isRunning ? "scale-100 opacity-30" : "scale-95 opacity-0"
          }`}
          style={{ borderColor: "var(--sw-border)" }}
        />

        <svg
          viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
          className={`h-full w-full -rotate-90 transition-transform duration-1000 ${
            zenMode && isRunning ? "scale-105" : "scale-100"
          }`}
          aria-hidden="true"
        >
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE_WIDTH}
            style={{ stroke: "var(--sw-border)" }}
          />
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE_WIDTH}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset,stroke,filter] duration-300 ease-linear"
            style={{
              stroke: accentColor,
              filter: isRunning
                ? `drop-shadow(0 0 8px ${accentColor})`
                : "none",
            }}
          />
        </svg>

        {!zenMode && (
          <div className="absolute inset-0 flex flex-col items-center justify-center select-none">
            <span
              className="text-[clamp(0.625rem,1.4vmin,0.8rem)] font-medium tracking-[0.2em] uppercase transition-colors duration-300"
              style={{ color: isOvertime ? accentColor : "var(--sw-muted)" }}
            >
              {isOvertime ? "Overtime" : MODE_LABELS[mode]}
            </span>
            <time
              aria-live="off"
              className="mt-1 text-[clamp(2.5rem,8.5vmin,4.75rem)] leading-none font-light tracking-tight tabular-nums transition-colors duration-300"
              style={{ color: isOvertime ? accentColor : "var(--sw-text)" }}
            >
              {displayTime}
            </time>
            <span
              className="mt-2 flex items-center gap-1.5 text-[clamp(0.6875rem,1.5vmin,0.85rem)] capitalize transition-colors duration-300"
              style={{
                color: isRunning ? "var(--sw-text)" : "var(--sw-muted)",
              }}
            >
              {isRunning && (
                <span
                  className="h-1.5 w-1.5 animate-pulse rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
              )}
              {isOvertime
                ? "Counting up"
                : isFlowtimeFocus && isRunning
                  ? "In flow"
                  : status === "idle"
                    ? "Ready"
                    : status}
            </span>
          </div>
        )}
      </div>

      {/* Zen mode exit button */}
      {zenMode ? (
        <button
          type="button"
          onClick={toggleZenMode}
          className="cursor-pointer rounded-full border px-3 py-1 text-[11px] opacity-40 transition-opacity hover:opacity-100"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-muted)",
          }}
        >
          Exit Zen Mode
        </button>
      ) : (
        strategy === "pomodoro" && (
          <div className="flex flex-col items-center gap-2">
            <div
              className="flex items-center gap-1.5"
              title={`Session ${currentSessionNum} of ${targetSessions}`}
            >
              {Array.from({ length: targetSessions }, (_, idx) => {
                const done = idx < completedInCommitment;
                const current =
                  idx === completedInCommitment && mode === "focus";
                return (
                  <span
                    key={idx}
                    className={`h-1.5 rounded-full transition-all duration-300 ease-out ${
                      current ? "w-5" : "w-1.5"
                    }`}
                    style={{
                      backgroundColor: done
                        ? "var(--sw-focus)"
                        : current
                          ? "color-mix(in srgb, var(--sw-focus) 70%, transparent)"
                          : "var(--sw-border)",
                    }}
                  />
                );
              })}
            </div>
            <span className="text-[11px]" style={{ color: "var(--sw-muted)" }}>
              Session {currentSessionNum} of {targetSessions}
            </span>
          </div>
        )
      )}
    </div>
  );
}
