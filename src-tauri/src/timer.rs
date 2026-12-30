#[cfg(desktop)]
use crate::tray::{update_tray_icon_visual, TrayPhase};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};
use tokio::sync::{oneshot, Mutex};

const DEFAULT_SLEEP_OVERRUN_THRESHOLD_SECS: u64 = 60;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TimerMode {
    Focus,
    ShortBreak,
    LongBreak,
}

#[cfg(desktop)]
impl TimerMode {
    fn to_tray_phase(self) -> TrayPhase {
        match self {
            Self::Focus => TrayPhase::Focus,
            Self::ShortBreak => TrayPhase::ShortBreak,
            Self::LongBreak => TrayPhase::LongBreak,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TimerStrategy {
    Pomodoro,
    Flowtime,
    Countdown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TimerStatus {
    Idle,
    Running,
    Paused,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RustTimerTickEvent {
    pub mode: TimerMode,
    pub strategy: TimerStrategy,
    pub status: TimerStatus,
    pub remaining_ms: u64,
    pub elapsed_ms: u64,
    pub overtime_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RustTimerWarningEvent {
    pub mode: TimerMode,
    pub remaining_seconds: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RustTimerCompleteEvent {
    pub mode: TimerMode,
    pub strategy: TimerStrategy,
    pub elapsed_ms: u64,
    pub overtime_ms: u64,
    pub sleep_overrun: bool,
}

struct TimerInner {
    status: TimerStatus,
    strategy: TimerStrategy,
    mode: TimerMode,
    duration_ms: u64,
    overtime_enabled: bool,
    in_overtime: bool,
    sleep_overrun_threshold_secs: u64,

    accumulated_ms: u64,
    last_resume_instant: Option<Instant>,
    last_resume_wall_ms: Option<i64>,

    warned_60: bool,
    warned_30: bool,
    completion_emitted: bool,
    last_emitted_sec: Option<u64>,

    ticker_shutdown: Option<oneshot::Sender<()>>,
}

pub struct TimerState {
    inner: Arc<Mutex<TimerInner>>,
}

impl Default for TimerState {
    fn default() -> Self {
        Self {
            inner: Arc::new(Mutex::new(TimerInner {
                status: TimerStatus::Idle,
                strategy: TimerStrategy::Pomodoro,
                mode: TimerMode::Focus,
                duration_ms: 25 * 60 * 1000,
                overtime_enabled: false,
                in_overtime: false,
                sleep_overrun_threshold_secs: DEFAULT_SLEEP_OVERRUN_THRESHOLD_SECS,
                accumulated_ms: 0,
                last_resume_instant: None,
                last_resume_wall_ms: None,
                warned_60: false,
                warned_30: false,
                completion_emitted: false,
                last_emitted_sec: None,
                ticker_shutdown: None,
            })),
        }
    }
}

fn now_wall_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

impl TimerInner {
    fn current_elapsed_ms(&self) -> u64 {
        match self.status {
            TimerStatus::Running => {
                let mono_delta = self
                    .last_resume_instant
                    .map(|inst| inst.elapsed().as_millis() as u64)
                    .unwrap_or(0);
                // Guard against system sleep where QPC/Instant may pause on some hardware
                let wall_delta = self
                    .last_resume_wall_ms
                    .map(|w| (now_wall_ms() - w).max(0) as u64)
                    .unwrap_or(0);
                let delta = mono_delta.max(wall_delta);
                self.accumulated_ms.saturating_add(delta)
            }
            TimerStatus::Paused => self.accumulated_ms,
            TimerStatus::Idle => 0,
        }
    }

    fn snapshot(&self) -> RustTimerTickEvent {
        let elapsed_ms = self.current_elapsed_ms();

        let (remaining_ms, overtime_ms) = if self.strategy == TimerStrategy::Flowtime {
            (0, 0)
        } else if self.status == TimerStatus::Idle {
            (self.duration_ms, 0)
        } else if elapsed_ms >= self.duration_ms {
            (0, elapsed_ms - self.duration_ms)
        } else {
            (self.duration_ms - elapsed_ms, 0)
        };

        RustTimerTickEvent {
            mode: self.mode,
            strategy: self.strategy,
            status: self.status,
            remaining_ms,
            elapsed_ms,
            overtime_ms,
        }
    }

    fn stop_ticker(&mut self) {
        if let Some(tx) = self.ticker_shutdown.take() {
            let _ = tx.send(());
        }
    }
}

fn format_mm_ss(secs: u64) -> String {
    let m = secs / 60;
    let s = secs % 60;
    format!("{m:02}:{s:02}")
}

#[cfg(not(desktop))]
fn sync_tray_from_tick(_app: &AppHandle, _tick: &RustTimerTickEvent, _duration_ms: u64) {}

#[cfg(desktop)]
fn sync_tray_from_tick(app: &AppHandle, tick: &RustTimerTickEvent, duration_ms: u64) {
    let (tray_phase, paused) = match tick.status {
        TimerStatus::Idle => (TrayPhase::Idle, false),
        TimerStatus::Paused => (tick.mode.to_tray_phase(), true),
        TimerStatus::Running => (tick.mode.to_tray_phase(), false),
    };

    let progress = if tick.status == TimerStatus::Idle {
        0.0
    } else if tick.strategy == TimerStrategy::Flowtime || tick.overtime_ms > 0 {
        1.0
    } else if duration_ms > 0 {
        (tick.elapsed_ms as f32 / duration_ms as f32).clamp(0.0, 1.0)
    } else {
        0.0
    };

    let tooltip = match tick.status {
        TimerStatus::Idle => "Stay-Wired — Idle".to_string(),
        _ if tick.overtime_ms > 0 => {
            format!("Stay-Wired — +{}", format_mm_ss(tick.overtime_ms / 1000))
        }
        _ if tick.strategy == TimerStrategy::Flowtime => {
            format!("Stay-Wired — Flow {}", format_mm_ss(tick.elapsed_ms / 1000))
        }
        _ => format!(
            "Stay-Wired — {}",
            format_mm_ss(tick.remaining_ms.div_ceil(1000))
        ),
    };

    update_tray_icon_visual(app, progress, tray_phase, paused, Some(&tooltip), None);
}

fn spawn_ticker(app: AppHandle, inner_arc: Arc<Mutex<TimerInner>>) -> oneshot::Sender<()> {
    let (tx, mut rx) = oneshot::channel::<()>();

    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_millis(250));
        loop {
            tokio::select! {
                _ = &mut rx => break,
                _ = interval.tick() => {
                    let mut warning_to_emit: Option<RustTimerWarningEvent> = None;
                    let mut complete_to_emit: Option<RustTimerCompleteEvent> = None;
                    let mut tick_to_emit: Option<(RustTimerTickEvent, u64)> = None;
                    let mut should_break = false;

                    {
                        let mut guard = inner_arc.lock().await;
                        if guard.status != TimerStatus::Running {
                            break;
                        }

                        let elapsed_ms = guard.current_elapsed_ms();
                        let duration_ms = guard.duration_ms;

                        if guard.strategy != TimerStrategy::Flowtime && !guard.in_overtime {
                            if elapsed_ms >= duration_ms {
                                let overtime_ms = elapsed_ms - duration_ms;
                                let overrun_secs = overtime_ms / 1000;
                                let sleep_overrun = overrun_secs >= guard.sleep_overrun_threshold_secs;

                                if guard.overtime_enabled && !sleep_overrun {
                                    guard.in_overtime = true;
                                    if !guard.completion_emitted {
                                        guard.completion_emitted = true;
                                        complete_to_emit = Some(RustTimerCompleteEvent {
                                            mode: guard.mode,
                                            strategy: guard.strategy,
                                            elapsed_ms: duration_ms,
                                            overtime_ms,
                                            sleep_overrun: false,
                                        });
                                    }
                                } else {
                                    guard.status = TimerStatus::Idle;
                                    guard.in_overtime = false;
                                    guard.last_resume_instant = None;
                                    guard.last_resume_wall_ms = None;
                                    guard.accumulated_ms = 0;
                                    guard.ticker_shutdown = None;
                                    if !guard.completion_emitted {
                                        guard.completion_emitted = true;
                                        complete_to_emit = Some(RustTimerCompleteEvent {
                                            mode: guard.mode,
                                            strategy: guard.strategy,
                                            elapsed_ms: duration_ms,
                                            overtime_ms: 0,
                                            sleep_overrun,
                                        });
                                    }
                                    should_break = true;
                                }
                            } else {
                                let remaining_secs = (duration_ms - elapsed_ms).div_ceil(1000);
                                let duration_secs = duration_ms / 1000;
                                if !guard.warned_60 && duration_secs > 60 && remaining_secs <= 60 && remaining_secs > 0 {
                                    guard.warned_60 = true;
                                    warning_to_emit = Some(RustTimerWarningEvent {
                                        mode: guard.mode,
                                        remaining_seconds: remaining_secs,
                                    });
                                } else if !guard.warned_30 && duration_secs > 30 && remaining_secs <= 30 && remaining_secs > 0 {
                                    guard.warned_30 = true;
                                    warning_to_emit = Some(RustTimerWarningEvent {
                                        mode: guard.mode,
                                        remaining_seconds: remaining_secs,
                                    });
                                }
                            }
                        }

                        let snap = guard.snapshot();
                        let display_sec = if guard.strategy == TimerStrategy::Flowtime {
                            snap.elapsed_ms / 1000
                        } else if snap.overtime_ms > 0 {
                            snap.overtime_ms / 1000
                        } else {
                            snap.remaining_ms.div_ceil(1000)
                        };

                        if guard.last_emitted_sec != Some(display_sec) || complete_to_emit.is_some() {
                            guard.last_emitted_sec = Some(display_sec);
                            tick_to_emit = Some((snap, duration_ms));
                        }
                    }

                    if let Some(w) = warning_to_emit {
                        let _ = app.emit("timer:warning", w);
                    }
                    if let Some(c) = complete_to_emit {
                        let _ = app.emit("timer:complete", c);
                    }
                    if let Some((tick, dur_ms)) = tick_to_emit {
                        sync_tray_from_tick(&app, &tick, dur_ms);
                        let _ = app.emit("timer:tick", tick);
                    }
                    if should_break {
                        break;
                    }
                }
            }
        }
    });

    tx
}

pub async fn shutdown_timer(state: &TimerState) {
    let mut guard = state.inner.lock().await;
    guard.stop_ticker();
    guard.status = TimerStatus::Idle;
    guard.in_overtime = false;
    guard.last_resume_instant = None;
    guard.last_resume_wall_ms = None;
}

#[tauri::command]
pub async fn timer_start(
    mode: TimerMode,
    strategy: TimerStrategy,
    duration_ms: u64,
    elapsed_ms: Option<u64>,
    overtime_enabled: Option<bool>,
    app: AppHandle,
    state: tauri::State<'_, TimerState>,
) -> Result<RustTimerTickEvent, String> {
    let (payload, dur_ms) = {
        let mut guard = state.inner.lock().await;
        guard.stop_ticker();

        guard.mode = mode;
        guard.strategy = strategy;
        guard.duration_ms = if strategy == TimerStrategy::Flowtime {
            0
        } else {
            duration_ms.max(1000)
        };
        guard.overtime_enabled = overtime_enabled.unwrap_or(false);
        guard.accumulated_ms = elapsed_ms.unwrap_or(0);
        guard.in_overtime = strategy != TimerStrategy::Flowtime
            && guard.overtime_enabled
            && guard.accumulated_ms >= guard.duration_ms;

        guard.last_resume_instant = Some(Instant::now());
        guard.last_resume_wall_ms = Some(now_wall_ms());
        guard.status = TimerStatus::Running;
        guard.warned_60 = false;
        guard.warned_30 = false;
        guard.completion_emitted = false;
        guard.last_emitted_sec = None;

        let tx = spawn_ticker(app.clone(), Arc::clone(&state.inner));
        guard.ticker_shutdown = Some(tx);

        (guard.snapshot(), guard.duration_ms)
    };

    sync_tray_from_tick(&app, &payload, dur_ms);
    let _ = app.emit("timer:tick", &payload);
    Ok(payload)
}

#[tauri::command]
pub async fn timer_pause(
    app: AppHandle,
    state: tauri::State<'_, TimerState>,
) -> Result<RustTimerTickEvent, String> {
    let (payload, dur_ms) = {
        let mut guard = state.inner.lock().await;
        if guard.status == TimerStatus::Running {
            guard.accumulated_ms = guard.current_elapsed_ms();
            guard.last_resume_instant = None;
            guard.last_resume_wall_ms = None;
            guard.status = TimerStatus::Paused;
            guard.stop_ticker();
        }
        (guard.snapshot(), guard.duration_ms)
    };

    sync_tray_from_tick(&app, &payload, dur_ms);
    let _ = app.emit("timer:tick", &payload);
    Ok(payload)
}

#[tauri::command]
pub async fn timer_resume(
    app: AppHandle,
    state: tauri::State<'_, TimerState>,
) -> Result<RustTimerTickEvent, String> {
    let (payload, dur_ms) = {
        let mut guard = state.inner.lock().await;
        if guard.status == TimerStatus::Paused {
            guard.in_overtime = guard.strategy != TimerStrategy::Flowtime
                && guard.overtime_enabled
                && guard.accumulated_ms >= guard.duration_ms;
            guard.status = TimerStatus::Running;
            guard.last_resume_instant = Some(Instant::now());
            guard.last_resume_wall_ms = Some(now_wall_ms());
            guard.last_emitted_sec = None;
            guard.stop_ticker();
            let tx = spawn_ticker(app.clone(), Arc::clone(&state.inner));
            guard.ticker_shutdown = Some(tx);
        }
        (guard.snapshot(), guard.duration_ms)
    };

    sync_tray_from_tick(&app, &payload, dur_ms);
    let _ = app.emit("timer:tick", &payload);
    Ok(payload)
}

#[tauri::command]
pub async fn timer_reset(
    duration_ms: Option<u64>,
    app: AppHandle,
    state: tauri::State<'_, TimerState>,
) -> Result<RustTimerTickEvent, String> {
    let (payload, dur_ms) = {
        let mut guard = state.inner.lock().await;
        guard.stop_ticker();
        if let Some(d) = duration_ms {
            if d > 0 {
                guard.duration_ms = d;
            }
        }
        guard.status = TimerStatus::Idle;
        guard.in_overtime = false;
        guard.accumulated_ms = 0;
        guard.last_resume_instant = None;
        guard.last_resume_wall_ms = None;
        guard.warned_60 = false;
        guard.warned_30 = false;
        guard.completion_emitted = false;
        guard.last_emitted_sec = None;
        (guard.snapshot(), guard.duration_ms)
    };

    sync_tray_from_tick(&app, &payload, dur_ms);
    let _ = app.emit("timer:tick", &payload);
    Ok(payload)
}

#[tauri::command]
pub async fn timer_get_state(
    state: tauri::State<'_, TimerState>,
) -> Result<RustTimerTickEvent, String> {
    let guard = state.inner.lock().await;
    Ok(guard.snapshot())
}
