mod blocker;
mod timer;
#[cfg(desktop)]
mod tray;

use blocker::{
    cleanup_stale_state, deactivate_blocking, get_blocking_status, get_focus_telemetry,
    list_running_apps, reset_focus_telemetry, set_blocking_state, set_focus_telemetry,
    stop_telemetry, BlockerState,
};
use serde::Serialize;
use std::sync::Mutex;
#[cfg(desktop)]
use tauri::{LogicalSize, Size, WindowEvent};
use tauri::{AppHandle, Manager, RunEvent};
use tauri_plugin_notification::NotificationExt;
use timer::{
    shutdown_timer, timer_get_state, timer_pause, timer_reset, timer_resume, timer_start,
    TimerState,
};
#[cfg(desktop)]
use tray::{
    get_tray_settings, hide_main_window, quit_app, set_tray_settings, setup_tray,
    update_tray_progress, TrayState,
};

#[cfg(not(desktop))]
#[derive(Debug, Clone, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TraySettings {
    pub minimize_to_tray: bool,
    pub close_to_tray: bool,
    pub show_tray_progress: bool,
}

#[cfg(not(desktop))]
#[tauri::command]
fn get_tray_settings() -> TraySettings {
    TraySettings {
        minimize_to_tray: false,
        close_to_tray: false,
        show_tray_progress: false,
    }
}

#[cfg(not(desktop))]
#[tauri::command]
fn set_tray_settings(settings: TraySettings) -> TraySettings {
    settings
}

#[cfg(not(desktop))]
#[tauri::command]
fn update_tray_progress(
    _mode: String,
    _status: String,
    _progress: f32,
    _remaining_seconds: u64,
    _color_hex: Option<String>,
) {
}

#[cfg(not(desktop))]
#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowConfigStatus {
    pub always_on_top: bool,
    pub break_always_on_top: bool,
    pub compact_mode: bool,
    pub effective_always_on_top: bool,
}

struct WindowConfigInner {
    always_on_top: bool,
    break_always_on_top: bool,
    compact_mode: bool,
    in_break: bool,
    normal_size: Option<(f64, f64)>,
}

pub struct WindowConfigState {
    inner: Mutex<WindowConfigInner>,
}

impl Default for WindowConfigState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(WindowConfigInner {
                always_on_top: false,
                break_always_on_top: false,
                compact_mode: false,
                in_break: false,
                normal_size: None,
            }),
        }
    }
}

impl WindowConfigInner {
    fn effective_aot(&self) -> bool {
        if self.in_break && !self.break_always_on_top {
            false
        } else {
            self.always_on_top
        }
    }

    fn status(&self) -> WindowConfigStatus {
        WindowConfigStatus {
            always_on_top: self.always_on_top,
            break_always_on_top: self.break_always_on_top,
            compact_mode: self.compact_mode,
            effective_always_on_top: self.effective_aot(),
        }
    }
}

fn apply_aot(_app: &AppHandle, _aot: bool) -> Result<(), String> {
    #[cfg(desktop)]
    if let Some(window) = _app.get_webview_window("main") {
        window
            .set_always_on_top(_aot)
            .map_err(|e| format!("Failed to set always-on-top: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn send_notification(title: String, body: String, app: AppHandle) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| format!("Failed to show native notification: {e}"))
}

#[tauri::command]
fn save_window_geometry(
    _app: AppHandle,
    _state: tauri::State<'_, WindowConfigState>,
) -> Result<(), String> {
    #[cfg(desktop)]
    if let Some(window) = _app.get_webview_window("main") {
        if let Ok(phys) = window.inner_size() {
            let scale = window.scale_factor().unwrap_or(1.0);
            let lw = phys.width as f64 / scale;
            let lh = phys.height as f64 / scale;
            if let Ok(mut guard) = _state.inner.lock() {
                if !guard.compact_mode {
                    guard.normal_size = Some((lw, lh));
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn get_window_config(
    state: tauri::State<'_, WindowConfigState>,
) -> Result<WindowConfigStatus, String> {
    let guard = state
        .inner
        .lock()
        .map_err(|_| "WindowConfigState lock poisoned".to_string())?;
    Ok(guard.status())
}

#[tauri::command]
fn set_always_on_top(
    enabled: bool,
    app: AppHandle,
    state: tauri::State<'_, WindowConfigState>,
) -> Result<WindowConfigStatus, String> {
    let (status, effective) = {
        let mut guard = state
            .inner
            .lock()
            .map_err(|_| "WindowConfigState lock poisoned".to_string())?;
        guard.always_on_top = enabled;
        (guard.status(), guard.effective_aot())
    };
    apply_aot(&app, effective)?;
    Ok(status)
}

#[tauri::command]
fn set_break_always_on_top(
    enabled: bool,
    app: AppHandle,
    state: tauri::State<'_, WindowConfigState>,
) -> Result<WindowConfigStatus, String> {
    let (status, effective) = {
        let mut guard = state
            .inner
            .lock()
            .map_err(|_| "WindowConfigState lock poisoned".to_string())?;
        guard.break_always_on_top = enabled;
        (guard.status(), guard.effective_aot())
    };
    apply_aot(&app, effective)?;
    Ok(status)
}

#[tauri::command]
fn sync_aot_for_phase(
    is_break: bool,
    app: AppHandle,
    state: tauri::State<'_, WindowConfigState>,
) -> Result<WindowConfigStatus, String> {
    let (status, effective) = {
        let mut guard = state
            .inner
            .lock()
            .map_err(|_| "WindowConfigState lock poisoned".to_string())?;
        guard.in_break = is_break;
        (guard.status(), guard.effective_aot())
    };
    apply_aot(&app, effective)?;
    Ok(status)
}

#[tauri::command]
fn set_compact_mode(
    compact: bool,
    width: Option<f64>,
    height: Option<f64>,
    app: AppHandle,
    state: tauri::State<'_, WindowConfigState>,
) -> Result<WindowConfigStatus, String> {
    #[cfg(not(desktop))]
    {
        let _ = (compact, width, height, app);
        let guard = state
            .inner
            .lock()
            .map_err(|_| "WindowConfigState lock poisoned".to_string())?;
        return Ok(guard.status());
    }

    #[cfg(desktop)]
    {
        let window = app
            .get_webview_window("main")
            .ok_or_else(|| "Main window not found".to_string())?;

        let (status, target_size, target_min_size) = {
            let mut guard = state
                .inner
                .lock()
                .map_err(|_| "WindowConfigState lock poisoned".to_string())?;

            if compact && !guard.compact_mode {
                if let Ok(phys) = window.inner_size() {
                    let scale = window.scale_factor().unwrap_or(1.0);
                    let lw = (phys.width as f64 / scale).max(400.0);
                    let lh = (phys.height as f64 / scale).max(400.0);
                    guard.normal_size = Some((lw, lh));
                }
                guard.compact_mode = true;
                let cw = width.unwrap_or(340.0).max(260.0);
                let ch = height.unwrap_or(72.0).max(56.0);
                (guard.status(), (cw, ch), (260.0, 56.0))
            } else if !compact && guard.compact_mode {
                guard.compact_mode = false;
                let (nw, nh) = guard.normal_size.take().unwrap_or((800.0, 640.0));
                (guard.status(), (nw, nh), (420.0, 580.0))
            } else {
                return Ok(guard.status());
            }
        };

        let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(
            target_min_size.0,
            target_min_size.1,
        ))));
        window
            .set_size(Size::Logical(LogicalSize::new(target_size.0, target_size.1)))
            .map_err(|e| format!("Failed to resize window: {e}"))?;

        Ok(status)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Failsafe: restore proxy/hosts if a previous session exited unexpectedly
    cleanup_stale_state();

    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .manage(BlockerState::default())
        .manage(TimerState::default())
        .manage(WindowConfigState::default());

    #[cfg(desktop)]
    {
        builder = builder
            .manage(TrayState::default())
            .setup(|app| {
                setup_tray(app)?;
                Ok(())
            })
            .on_window_event(|window, event| {
                let app_handle = window.app_handle();
                match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        if let Some(tray_state) = app_handle.try_state::<TrayState>() {
                            if tray_state.should_close_to_tray() {
                                api.prevent_close();
                                hide_main_window(app_handle);
                            }
                        }
                    }
                    WindowEvent::Resized(_) => {
                        if let Some(tray_state) = app_handle.try_state::<TrayState>() {
                            if tray_state.should_minimize_to_tray()
                                && window.is_minimized().unwrap_or(false)
                            {
                                hide_main_window(app_handle);
                            }
                        }
                    }
                    _ => {}
                }
            });
    }

    let app = builder
        .invoke_handler(tauri::generate_handler![
            // Blocker & Focus Telemetry (#12)
            set_blocking_state,
            get_blocking_status,
            list_running_apps,
            set_focus_telemetry,
            get_focus_telemetry,
            reset_focus_telemetry,
            // Authoritative Rust Timer FSM (#7)
            timer_start,
            timer_pause,
            timer_resume,
            timer_reset,
            timer_get_state,
            // System Tray (#5)
            get_tray_settings,
            set_tray_settings,
            update_tray_progress,
            quit_app,
            // Window AOT & Compact Mode (#6)
            get_window_config,
            set_always_on_top,
            set_break_always_on_top,
            sync_aot_for_phase,
            set_compact_mode,
            save_window_geometry,
            // Native Notifications (#3)
            send_notification
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let blocker_state = app_handle.state::<BlockerState>();
            let timer_state = app_handle.state::<TimerState>();
            tauri::async_runtime::block_on(async {
                shutdown_timer(&timer_state).await;
                stop_telemetry(&blocker_state).await;
                deactivate_blocking(&blocker_state).await;
            });
        }
    });
}
