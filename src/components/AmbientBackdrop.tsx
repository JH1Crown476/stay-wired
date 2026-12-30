import type { TimerMode } from "../db";
import type { TimerStatus } from "../store/timerStore";

interface AmbientBackdropProps {
  commitmentActive: boolean;
  mode: TimerMode;
  status: TimerStatus;
}

export function AmbientBackdrop({
  commitmentActive,
  mode,
  status,
}: AmbientBackdropProps) {
  const isRunning = commitmentActive && status === "running";
  const isFocusActive = isRunning && mode === "focus";
  const isBreakActive =
    isRunning && (mode === "shortBreak" || mode === "longBreak");

  const glowColor = !commitmentActive
    ? "var(--sw-focus)"
    : mode === "focus"
      ? "var(--sw-focus)"
      : mode === "shortBreak"
        ? "var(--sw-short)"
        : "var(--sw-long)";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* 1. Idle / Paused: calm breathing glow */}
      <div
        className={`animate-ambient-breathe absolute top-1/2 left-1/2 h-[440px] w-[440px] rounded-full blur-[120px] transition-opacity duration-700 ease-out ${
          isRunning ? "opacity-40" : "opacity-100"
        }`}
        style={{ backgroundColor: glowColor }}
      />

      {/* 2. Active Focus: flowing waves + concentric energy ripples */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isFocusActive ? "opacity-100" : "opacity-0"
        }`}
      >
        {/* Concentric ripples behind the timer */}
        <div
          className="animate-ripple-1 absolute top-1/2 left-1/2 h-[320px] w-[320px] rounded-full border"
          style={{
            borderColor: "color-mix(in srgb, var(--sw-focus) 35%, transparent)",
          }}
        />
        <div
          className="animate-ripple-2 absolute top-1/2 left-1/2 h-[320px] w-[320px] rounded-full border"
          style={{
            borderColor: "color-mix(in srgb, var(--sw-focus) 25%, transparent)",
          }}
        />

        {/* Layered undulating sine waves at bottom */}
        <div className="absolute inset-x-0 bottom-0 h-44 overflow-hidden opacity-25">
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="animate-wave-slow absolute bottom-0 left-0 h-32 w-[200%]"
          >
            <path
              d="M0,60 C150,110 350,10 600,60 C850,110 1050,10 1200,60 L1200,120 L0,120 Z"
              style={{ fill: "var(--sw-focus)" }}
              opacity="0.35"
            />
          </svg>
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="animate-wave-fast absolute bottom-0 left-0 h-24 w-[200%]"
          >
            <path
              d="M0,50 C200,5 400,95 600,50 C800,5 1000,95 1200,50 L1200,120 L0,120 Z"
              style={{ fill: "var(--sw-focus)" }}
              opacity="0.45"
            />
          </svg>
        </div>
      </div>

      {/* 3. Active Break (temporary timer): floating aurora orbs */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isBreakActive ? "opacity-100" : "opacity-0"
        }`}
      >
        <div
          className="animate-orb-a absolute top-[20%] left-[22%] h-64 w-64 rounded-full blur-[95px]"
          style={{
            backgroundColor: glowColor,
            opacity: 0.22,
          }}
        />
        <div
          className="animate-orb-b absolute right-[20%] bottom-[22%] h-72 w-72 rounded-full blur-[110px]"
          style={{
            backgroundColor: glowColor,
            opacity: 0.18,
          }}
        />
      </div>
    </div>
  );
}
