import { Maximize2, Pause, Pin, PinOff, Play, Check } from "lucide-react";
import { MODE_LABELS, useTimerStore } from "../store/timerStore";
import { formatTime } from "../utils/format";

export function CompactBar() {
  const mode = useTimerStore((s) => s.mode);
  const strategy = useTimerStore((s) => s.strategy);
  const status = useTimerStore((s) => s.status);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const elapsedMs = useTimerStore((s) => s.elapsedMs);
  const overtimeMs = useTimerStore((s) => s.overtimeMs);
  const alwaysOnTop = useTimerStore((s) => s.alwaysOnTop);

  const toggle = useTimerStore((s) => s.toggle);
  const finishOvertime = useTimerStore((s) => s.finishOvertime);
  const setAlwaysOnTop = useTimerStore((s) => s.setAlwaysOnTop);
  const toggleCompactMode = useTimerStore((s) => s.toggleCompactMode);

  const isRunning = status === "running";
  const isOvertime = overtimeMs > 0;
  const isFlowtimeFocus = strategy === "flowtime" && mode === "focus";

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

  return (
    <div
      className="flex h-16 w-full max-w-[340px] items-center justify-between gap-2.5 rounded-2xl border px-3.5 shadow-xl transition-colors duration-300 select-none"
      style={{
        backgroundColor: "var(--sw-surface)",
        borderColor: "var(--sw-border)",
        color: "var(--sw-text)",
      }}
      data-tauri-drag-region
    >
      {/* Phase dot + time */}
      <div className="flex items-center gap-2.5" data-tauri-drag-region>
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
            isRunning ? "animate-pulse" : ""
          }`}
          style={{
            backgroundColor: accentColor,
            boxShadow: isRunning ? `0 0 8px ${accentColor}` : "none",
          }}
          title={MODE_LABELS[mode]}
        />
        <div className="flex flex-col leading-none">
          <time
            aria-live="off"
            className="text-xl font-medium tracking-tight tabular-nums"
            style={{ color: isOvertime ? accentColor : "var(--sw-text)" }}
          >
            {displayTime}
          </time>
          <span
            className="mt-0.5 text-[10px] tracking-wider uppercase"
            style={{ color: "var(--sw-muted)" }}
          >
            {isOvertime ? "Overtime" : MODE_LABELS[mode]}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5">
        {isOvertime && (
          <button
            type="button"
            onClick={finishOvertime}
            title="Finish Overtime"
            aria-label="Finish Overtime"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all hover:scale-105 active:scale-95"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--sw-focus) 20%, transparent)",
              color: "var(--sw-focus)",
            }}
          >
            <Check className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={toggle}
          aria-label={isRunning ? "Pause timer" : "Start timer"}
          title={isRunning ? "Pause" : "Start"}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-all hover:scale-105 active:scale-95"
          style={{
            backgroundColor: "var(--sw-text)",
            color: "var(--sw-bg)",
          }}
        >
          {isRunning ? (
            <Pause className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void setAlwaysOnTop(!alwaysOnTop)}
          aria-label={alwaysOnTop ? "Unpin always on top" : "Pin always on top"}
          title={alwaysOnTop ? "Always on Top: On" : "Always on Top: Off"}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition-all hover:opacity-90 active:scale-95"
          style={
            alwaysOnTop
              ? {
                  backgroundColor:
                    "color-mix(in srgb, var(--sw-focus) 15%, transparent)",
                  borderColor:
                    "color-mix(in srgb, var(--sw-focus) 35%, transparent)",
                  color: "var(--sw-focus)",
                }
              : {
                  backgroundColor: "transparent",
                  borderColor: "var(--sw-border)",
                  color: "var(--sw-muted)",
                }
          }
        >
          {alwaysOnTop ? (
            <Pin className="h-3.5 w-3.5" />
          ) : (
            <PinOff className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void toggleCompactMode()}
          aria-label="Expand to full window"
          title="Expand"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition-all hover:opacity-90 active:scale-95"
          style={{
            backgroundColor: "transparent",
            borderColor: "var(--sw-border)",
            color: "var(--sw-muted)",
          }}
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
