import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useTimerStore } from "../store/timerStore";

export function TimerControls() {
  const status = useTimerStore((s) => s.status);
  const toggle = useTimerStore((s) => s.toggle);
  const reset = useTimerStore((s) => s.reset);
  const skip = useTimerStore((s) => s.skip);

  const isRunning = status === "running";

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={reset}
        aria-label="Reset timer"
        title="Reset (R)"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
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
        className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full shadow-lg transition-all duration-200 hover:scale-105 active:scale-95"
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
        aria-label="Skip to next phase"
        title="Skip phase"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95"
        style={{
          backgroundColor: "var(--sw-surface)",
          borderColor: "var(--sw-border)",
          color: "var(--sw-muted)",
        }}
      >
        <SkipForward className="h-4 w-4" />
      </button>
    </div>
  );
}
