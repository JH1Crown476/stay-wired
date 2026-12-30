import { Check, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useTimerStore } from "../store/timerStore";

export function TimerControls() {
  const status = useTimerStore((s) => s.status);
  const mode = useTimerStore((s) => s.mode);
  const strategy = useTimerStore((s) => s.strategy);
  const overtimeMs = useTimerStore((s) => s.overtimeMs);
  const strictMode = useTimerStore((s) => s.strictMode);
  const zenMode = useTimerStore((s) => s.zenMode);
  const toggle = useTimerStore((s) => s.toggle);
  const reset = useTimerStore((s) => s.reset);
  const skip = useTimerStore((s) => s.skip);
  const finishOvertime = useTimerStore((s) => s.finishOvertime);

  if (zenMode) return null;

  const isRunning = status === "running";
  const isOvertime = overtimeMs > 0;
  const isFlowtimeFocusActive =
    strategy === "flowtime" && mode === "focus" && status !== "idle";
  const lockedByStrict = strictMode && mode === "focus";

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-[clamp(0.75rem,2.5vmin,1.25rem)]">
        <button
          type="button"
          onClick={reset}
          disabled={lockedByStrict}
          aria-label="Reset timer"
          title={lockedByStrict ? "Locked in strict mode" : "Reset (R)"}
          className="flex h-[clamp(2.5rem,5.5vmin,3rem)] w-[clamp(2.5rem,5.5vmin,3rem)] cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-muted)",
          }}
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={toggle}
          aria-label={isRunning ? "Pause timer" : "Start timer"}
          title={isRunning ? "Pause (Space)" : "Start (Space)"}
          className="flex h-[clamp(3.15rem,7vmin,4rem)] w-[clamp(3.15rem,7vmin,4rem)] cursor-pointer items-center justify-center rounded-full shadow-lg transition-all duration-200 hover:scale-105 active:scale-95"
          style={{
            backgroundColor: "var(--sw-text)",
            color: "var(--sw-bg)",
          }}
        >
          {isRunning ? (
            <Pause className="h-5 w-5 fill-current" />
          ) : (
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={skip}
          disabled={lockedByStrict}
          aria-label="Skip to next phase"
          title={lockedByStrict ? "Locked in strict mode" : "Skip phase"}
          className="flex h-[clamp(2.5rem,5.5vmin,3rem)] w-[clamp(2.5rem,5.5vmin,3rem)] cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          style={{
            backgroundColor: "var(--sw-surface)",
            borderColor: "var(--sw-border)",
            color: "var(--sw-muted)",
          }}
        >
          <SkipForward className="h-4 w-4" />
        </button>
      </div>

      {(isOvertime || isFlowtimeFocusActive) && (
        <button
          type="button"
          onClick={finishOvertime}
          className="animate-fade-slide-up flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--sw-focus) 15%, transparent)",
            borderColor:
              "color-mix(in srgb, var(--sw-focus) 45%, transparent)",
            color: "var(--sw-focus)",
          }}
        >
          <Check className="h-3.5 w-3.5" />
          {isOvertime ? "Finish Overtime" : "Finish & Earn Break"}
        </button>
      )}
    </div>
  );
}
