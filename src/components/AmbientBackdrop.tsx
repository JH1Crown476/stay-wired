import type { TimerMode, TimerStrategy } from "../db";
import type { TimerStatus } from "../store/timerStore";

interface AmbientBackdropProps {
  commitmentActive: boolean;
  mode: TimerMode;
  strategy: TimerStrategy;
  status: TimerStatus;
}

export function AmbientBackdrop({
  commitmentActive,
  mode,
  strategy,
  status,
}: AmbientBackdropProps) {
  const isRunning = commitmentActive && status === "running";
  const isPomodoroFocus =
    isRunning && mode === "focus" && strategy === "pomodoro";
  const isFlowtimeFocus =
    isRunning && mode === "focus" && strategy === "flowtime";
  const isCountdownFocus =
    isRunning && mode === "focus" && strategy === "countdown";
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
        className={`animate-ambient-breathe absolute top-1/2 left-1/2 h-[clamp(280px,62vmin,640px)] w-[clamp(280px,62vmin,640px)] rounded-full blur-[120px] transition-opacity duration-700 ease-out ${
          isRunning ? "opacity-40" : "opacity-100"
        }`}
        style={{ backgroundColor: glowColor }}
      />

      {/* 2a. Pomodoro Focus: flowing waves + concentric ripples */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isPomodoroFocus ? "opacity-100" : "opacity-0"
        }`}
      >
        <div
          className="animate-ripple-1 absolute top-1/2 left-1/2 h-[clamp(220px,46vmin,480px)] w-[clamp(220px,46vmin,480px)] rounded-full border"
          style={{
            borderColor: "color-mix(in srgb, var(--sw-focus) 35%, transparent)",
          }}
        />
        <div
          className="animate-ripple-2 absolute top-1/2 left-1/2 h-[clamp(220px,46vmin,480px)] w-[clamp(220px,46vmin,480px)] rounded-full border"
          style={{
            borderColor: "color-mix(in srgb, var(--sw-focus) 25%, transparent)",
          }}
        />

        <div className="absolute inset-x-0 bottom-0 h-[clamp(96px,22vh,220px)] overflow-hidden opacity-25">
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="animate-wave-slow absolute bottom-0 left-0 h-[75%] w-[200%]"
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
            className="animate-wave-fast absolute bottom-0 left-0 h-[55%] w-[200%]"
          >
            <path
              d="M0,50 C200,5 400,95 600,50 C800,5 1000,95 1200,50 L1200,120 L0,120 Z"
              style={{ fill: "var(--sw-focus)" }}
              opacity="0.45"
            />
          </svg>
        </div>
      </div>

      {/* 2b. Flowtime Focus: ascending continuous flow streams */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isFlowtimeFocus ? "opacity-100" : "opacity-0"
        }`}
      >
        <div
          className="animate-flow-rise-1 absolute bottom-0 left-[18%] h-[55vh] w-[32vw] rounded-full blur-[95px]"
          style={{ backgroundColor: "var(--sw-focus)" }}
        />
        <div
          className="animate-flow-rise-2 absolute right-[18%] bottom-0 h-[60vh] w-[34vw] rounded-full blur-[105px]"
          style={{ backgroundColor: "var(--sw-short)" }}
        />
      </div>

      {/* 2c. Countdown Focus: precision orbital rings */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isCountdownFocus ? "opacity-100" : "opacity-0"
        }`}
      >
        <div
          className="animate-countdown-spin absolute top-1/2 left-1/2 h-[clamp(260px,52vmin,440px)] w-[clamp(260px,52vmin,440px)] rounded-full border border-dashed"
          style={{
            borderColor: "color-mix(in srgb, var(--sw-focus) 32%, transparent)",
          }}
        />
        <div
          className="animate-countdown-spin-reverse absolute top-1/2 left-1/2 h-[clamp(310px,62vmin,520px)] w-[clamp(310px,62vmin,520px)] rounded-full border border-dotted"
          style={{
            borderColor: "color-mix(in srgb, var(--sw-long) 24%, transparent)",
          }}
        />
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
