import { MODE_LABELS, useTimerStore } from "../store/timerStore";
import { formatTime } from "../utils/format";

const RING_SIZE = 272;
const STROKE_WIDTH = 4.5;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function TimerDisplay() {
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const totalMs = useTimerStore((s) => s.totalMs);
  const targetSessions = useTimerStore((s) => s.targetSessions);
  const completedInCommitment = useTimerStore((s) => s.completedInCommitment);

  const progress =
    totalMs > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / totalMs)) : 0;
  const dashOffset = CIRCUMFERENCE * (1 - progress);
  const isRunning = status === "running";

  const accentColor =
    mode === "focus"
      ? "var(--sw-focus)"
      : mode === "shortBreak"
        ? "var(--sw-short)"
        : "var(--sw-long)";

  const currentSessionNum = Math.min(
    targetSessions,
    completedInCommitment + (mode === "focus" ? 1 : 0)
  );

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex items-center justify-center">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-3 rounded-full border transition-all duration-700 ${
            isRunning ? "scale-100 opacity-30" : "scale-95 opacity-0"
          }`}
          style={{ borderColor: "var(--sw-border)" }}
        />

        <svg
          width={RING_SIZE}
          height={RING_SIZE}
          className="-rotate-90"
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

        <div className="absolute inset-0 flex flex-col items-center justify-center select-none">
          <span
            className="text-[11px] font-medium tracking-[0.2em] uppercase transition-colors duration-300"
            style={{ color: "var(--sw-muted)" }}
          >
            {MODE_LABELS[mode]}
          </span>
          <time
            aria-live="off"
            className="mt-1 text-6xl font-light tracking-tight tabular-nums transition-colors duration-300"
            style={{ color: "var(--sw-text)" }}
          >
            {formatTime(remainingMs)}
          </time>
          <span
            className="mt-2 flex items-center gap-1.5 text-xs capitalize transition-colors duration-300"
            style={{ color: isRunning ? "var(--sw-text)" : "var(--sw-muted)" }}
          >
            {isRunning && (
              <span
                className="h-1.5 w-1.5 animate-pulse rounded-full"
                style={{ backgroundColor: accentColor }}
              />
            )}
            {status === "idle" ? "Ready" : status}
          </span>
        </div>
      </div>

      {/* Commitment session progress dots */}
      <div className="flex flex-col items-center gap-2">
        <div
          className="flex items-center gap-1.5"
          title={`Session ${currentSessionNum} of ${targetSessions}`}
        >
          {Array.from({ length: targetSessions }, (_, idx) => {
            const done = idx < completedInCommitment;
            const current = idx === completedInCommitment && mode === "focus";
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
    </div>
  );
}
