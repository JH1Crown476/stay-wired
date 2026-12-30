export type WorkerInboundMessage =
  | { type: "START"; durationMs: number }
  | { type: "PAUSE" }
  | { type: "RESET"; durationMs: number };

export type WorkerOutboundMessage =
  | { type: "TICK"; remainingMs: number }
  | { type: "COMPLETE" };

let intervalId: ReturnType<typeof setInterval> | null = null;
let endTime = 0;

function clearTimer(): void {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

function emitTick(): void {
  const remaining = Math.max(0, endTime - Date.now());
  self.postMessage({
    type: "TICK",
    remainingMs: remaining,
  } satisfies WorkerOutboundMessage);

  if (remaining <= 0) {
    clearTimer();
    self.postMessage({ type: "COMPLETE" } satisfies WorkerOutboundMessage);
  }
}

self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;

  switch (msg.type) {
    case "START": {
      clearTimer();
      endTime = Date.now() + msg.durationMs;
      emitTick();
      intervalId = setInterval(emitTick, 200);
      break;
    }
    case "PAUSE": {
      clearTimer();
      break;
    }
    case "RESET": {
      clearTimer();
      self.postMessage({
        type: "TICK",
        remainingMs: msg.durationMs,
      } satisfies WorkerOutboundMessage);
      break;
    }
  }
};
