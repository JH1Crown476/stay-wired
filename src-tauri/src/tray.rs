use serde::{Deserialize, Serialize};
use std::f32::consts::PI;
use std::sync::Mutex;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};
use tiny_skia::{Color, LineCap, Paint, PathBuilder, Pixmap, Rect, Stroke, Transform};

pub const MAIN_TRAY_ID: &str = "main-tray";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TrayPhase {
    Idle,
    Focus,
    ShortBreak,
    LongBreak,
}

impl TrayPhase {
    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_lowercase().as_str() {
            "focus" | "work" => Self::Focus,
            "shortbreak" | "short_break" | "short" => Self::ShortBreak,
            "longbreak" | "long_break" | "long" => Self::LongBreak,
            _ => Self::Idle,
        }
    }

    fn default_color(self) -> Color {
        match self {
            Self::Idle => Color::from_rgba8(113, 113, 122, 255),       // zinc-500
            Self::Focus => Color::from_rgba8(239, 68, 68, 255),        // red-500
            Self::ShortBreak => Color::from_rgba8(34, 197, 94, 255),   // green-500
            Self::LongBreak => Color::from_rgba8(59, 130, 246, 255),   // blue-500
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TraySettings {
    pub minimize_to_tray: bool,
    pub close_to_tray: bool,
    pub show_tray_progress: bool,
    pub is_hidden_to_tray: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayActionPayload {
    pub action: String,
}

struct TrayInner {
    tray_enabled: bool,
    minimize_to_tray: bool,
    close_to_tray: bool,
    is_hidden_to_tray: bool,
    is_quitting: bool,
}

pub struct TrayState {
    inner: Mutex<TrayInner>,
}

impl Default for TrayState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(TrayInner {
                tray_enabled: true,
                minimize_to_tray: false,
                close_to_tray: false,
                is_hidden_to_tray: false,
                is_quitting: false,
            }),
        }
    }
}

impl TrayState {
    pub fn should_minimize_to_tray(&self) -> bool {
        self.inner
            .lock()
            .map(|g| g.tray_enabled && g.minimize_to_tray)
            .unwrap_or(false)
    }

    pub fn should_close_to_tray(&self) -> bool {
        self.inner
            .lock()
            .map(|g| !g.is_quitting && g.tray_enabled && g.close_to_tray)
            .unwrap_or(false)
    }

    pub fn set_hidden_to_tray(&self, hidden: bool) {
        if let Ok(mut g) = self.inner.lock() {
            g.is_hidden_to_tray = hidden;
        }
    }

    pub fn mark_quitting(&self) {
        if let Ok(mut g) = self.inner.lock() {
            g.is_quitting = true;
        }
    }

    pub fn is_tray_enabled(&self) -> bool {
        self.inner.lock().map(|g| g.tray_enabled).unwrap_or(true)
    }
}

fn parse_hex_color(hex: &str) -> Option<Color> {
    let cleaned = hex.trim().trim_start_matches('#');
    if cleaned.len() != 6 {
        return None;
    }
    let r = u8::from_str_radix(&cleaned[0..2], 16).ok()?;
    let g = u8::from_str_radix(&cleaned[2..4], 16).ok()?;
    let b = u8::from_str_radix(&cleaned[4..6], 16).ok()?;
    Some(Color::from_rgba8(r, g, b, 255))
}

/// Render a 32x32 straight-RGBA system tray progress ring using `tiny-skia`.
pub fn render_tray_rgba(
    progress: f32,
    phase: TrayPhase,
    paused: bool,
    color_hex: Option<&str>,
) -> Vec<u8> {
    const SIZE: u32 = 32;
    let mut pixmap = match Pixmap::new(SIZE, SIZE) {
        Some(p) => p,
        None => return vec![0u8; (SIZE * SIZE * 4) as usize],
    };

    let cx = 16.0_f32;
    let cy = 16.0_f32;

    // 1. Dark circular badge background for high contrast on both light/dark Windows taskbars
    let mut bg_pb = PathBuilder::new();
    bg_pb.push_circle(cx, cy, 15.0);
    if let Some(bg_path) = bg_pb.finish() {
        let mut bg_paint = Paint::default();
        bg_paint.set_color(Color::from_rgba8(24, 24, 27, 245));
        bg_paint.anti_alias = true;
        pixmap.fill_path(
            &bg_path,
            &bg_paint,
            tiny_skia::FillRule::Winding,
            Transform::identity(),
            None,
        );
    }

    // 2. Subtle track ring
    let radius = 11.2_f32;
    let mut track_pb = PathBuilder::new();
    track_pb.push_circle(cx, cy, radius);
    if let Some(track_path) = track_pb.finish() {
        let mut track_paint = Paint::default();
        track_paint.set_color(Color::from_rgba8(63, 63, 70, 255));
        track_paint.anti_alias = true;
        let stroke = Stroke {
            width: 3.4,
            line_cap: LineCap::Round,
            ..Stroke::default()
        };
        pixmap.stroke_path(&track_path, &track_paint, &stroke, Transform::identity(), None);
    }

    // 3. Progress arc (clockwise from 12 o'clock)
    let clamped = progress.clamp(0.0, 1.0);
    let accent = color_hex
        .and_then(parse_hex_color)
        .unwrap_or_else(|| phase.default_color());

    if clamped > 0.005 {
        let steps = ((clamped * 64.0).ceil() as usize).max(4);
        let start_angle = -PI / 2.0;
        let sweep = 2.0 * PI * clamped;

        let mut arc_pb = PathBuilder::new();
        for i in 0..=steps {
            let t = i as f32 / steps as f32;
            let angle = start_angle + sweep * t;
            let x = cx + radius * angle.cos();
            let y = cy + radius * angle.sin();
            if i == 0 {
                arc_pb.move_to(x, y);
            } else {
                arc_pb.line_to(x, y);
            }
        }
        if let Some(arc_path) = arc_pb.finish() {
            let mut arc_paint = Paint::default();
            arc_paint.set_color(accent);
            arc_paint.anti_alias = true;
            let stroke = Stroke {
                width: 3.6,
                line_cap: LineCap::Round,
                ..Stroke::default()
            };
            pixmap.stroke_path(&arc_path, &arc_paint, &stroke, Transform::identity(), None);
        }
    }

    // 4. Center indicator: pause bars when paused, subtle accent dot otherwise
    if paused {
        let mut bar_paint = Paint::default();
        bar_paint.set_color(Color::from_rgba8(250, 250, 250, 255));
        bar_paint.anti_alias = true;
        if let Some(left_bar) = Rect::from_xywh(12.0, 11.0, 2.8, 10.0) {
            pixmap.fill_rect(left_bar, &bar_paint, Transform::identity(), None);
        }
        if let Some(right_bar) = Rect::from_xywh(17.2, 11.0, 2.8, 10.0) {
            pixmap.fill_rect(right_bar, &bar_paint, Transform::identity(), None);
        }
    } else if phase != TrayPhase::Idle {
        let mut dot_pb = PathBuilder::new();
        dot_pb.push_circle(cx, cy, 3.0);
        if let Some(dot_path) = dot_pb.finish() {
            let mut dot_paint = Paint::default();
            dot_paint.set_color(accent);
            dot_paint.anti_alias = true;
            pixmap.fill_path(
                &dot_path,
                &dot_paint,
                tiny_skia::FillRule::Winding,
                Transform::identity(),
                None,
            );
        }
    }

    // Convert premultiplied RGBA from tiny-skia into straight RGBA for Tauri Image
    let mut data = pixmap.take();
    for px in data.chunks_exact_mut(4) {
        let a = px[3];
        if a > 0 && a < 255 {
            let alpha = a as f32 / 255.0;
            px[0] = ((px[0] as f32 / alpha).round() as u32).min(255) as u8;
            px[1] = ((px[1] as f32 / alpha).round() as u32).min(255) as u8;
            px[2] = ((px[2] as f32 / alpha).round() as u32).min(255) as u8;
        }
    }
    data
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    if let Some(tray_state) = app.try_state::<TrayState>() {
        tray_state.set_hidden_to_tray(false);
    }
}

pub fn hide_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
    if let Some(tray_state) = app.try_state::<TrayState>() {
        tray_state.set_hidden_to_tray(true);
    }
}

pub fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let visible = window.is_visible().unwrap_or(false);
        let minimized = window.is_minimized().unwrap_or(false);
        if visible && !minimized {
            hide_main_window(app);
        } else {
            show_main_window(app);
        }
    }
}

pub fn update_tray_icon_visual(
    app: &AppHandle,
    progress: f32,
    phase: TrayPhase,
    paused: bool,
    tooltip: Option<&str>,
    color_hex: Option<&str>,
) {
    let enabled = app
        .try_state::<TrayState>()
        .map(|s| s.is_tray_enabled())
        .unwrap_or(true);
    if !enabled {
        return;
    }

    if let Some(tray) = app.tray_by_id(MAIN_TRAY_ID) {
        let rgba = render_tray_rgba(progress, phase, paused, color_hex);
        let img = Image::new_owned(rgba, 32, 32);
        let _ = tray.set_icon(Some(img));
        if let Some(tip) = tooltip {
            let _ = tray.set_tooltip(Some(tip));
        }
    }
}

pub fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let show_hide = MenuItem::with_id(app, "show_hide", "Show / Hide Window", true, None::<&str>)?;
    let start_pause = MenuItem::with_id(app, "start_pause", "Start / Pause", true, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset", "Reset Timer", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Stay-Wired", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&show_hide, &start_pause, &reset, &quit])?;
    let initial_rgba = render_tray_rgba(0.0, TrayPhase::Idle, false, None);
    let initial_icon = Image::new_owned(initial_rgba, 32, 32);

    TrayIconBuilder::with_id(MAIN_TRAY_ID)
        .icon(initial_icon)
        .tooltip("Stay-Wired")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show_hide" => {
                toggle_main_window(app);
            }
            "start_pause" => {
                let _ = app.emit(
                    "tray:action",
                    TrayActionPayload {
                        action: "toggle".to_string(),
                    },
                );
            }
            "reset" => {
                let _ = app.emit(
                    "tray:action",
                    TrayActionPayload {
                        action: "reset".to_string(),
                    },
                );
            }
            "quit" => {
                if let Some(tray_state) = app.try_state::<TrayState>() {
                    tray_state.mark_quitting();
                }
                let _ = app.emit(
                    "tray:action",
                    TrayActionPayload {
                        action: "quit".to_string(),
                    },
                );
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

#[tauri::command]
pub fn get_tray_settings(state: tauri::State<'_, TrayState>) -> Result<TraySettings, String> {
    let g = state
        .inner
        .lock()
        .map_err(|_| "Tray state lock poisoned".to_string())?;
    Ok(TraySettings {
        minimize_to_tray: g.minimize_to_tray,
        close_to_tray: g.close_to_tray,
        show_tray_progress: g.tray_enabled,
        is_hidden_to_tray: g.is_hidden_to_tray,
    })
}

#[tauri::command]
pub fn set_tray_settings(
    minimize_to_tray: bool,
    close_to_tray: bool,
    show_tray_progress: bool,
    app: AppHandle,
    state: tauri::State<'_, TrayState>,
) -> Result<TraySettings, String> {
    let mut should_show_window = false;
    let resolved = {
        let mut g = state
            .inner
            .lock()
            .map_err(|_| "Tray state lock poisoned".to_string())?;

        g.tray_enabled = show_tray_progress;
        g.minimize_to_tray = minimize_to_tray;
        g.close_to_tray = close_to_tray;

        // Cascade guard (pomotroid pattern):
        // If tray is disabled, cascade-reset minimize/close-to-tray and restore hidden window.
        if !g.tray_enabled {
            g.minimize_to_tray = false;
            g.close_to_tray = false;
            if g.is_hidden_to_tray {
                g.is_hidden_to_tray = false;
                should_show_window = true;
            }
        }

        TraySettings {
            minimize_to_tray: g.minimize_to_tray,
            close_to_tray: g.close_to_tray,
            show_tray_progress: g.tray_enabled,
            is_hidden_to_tray: g.is_hidden_to_tray,
        }
    };

    if should_show_window {
        show_main_window(&app);
    }

    if let Some(tray) = app.tray_by_id(MAIN_TRAY_ID) {
        let _ = tray.set_visible(resolved.show_tray_progress);
    }

    Ok(resolved)
}

#[tauri::command]
pub fn update_tray_progress(
    mode: String,
    status: String,
    progress: f32,
    remaining_seconds: u64,
    color_hex: Option<String>,
    app: AppHandle,
) {
    let is_idle = status.eq_ignore_ascii_case("idle");
    let is_paused = status.eq_ignore_ascii_case("paused");
    let parsed_phase = if is_idle {
        TrayPhase::Idle
    } else {
        TrayPhase::from_str_lossy(&mode)
    };
    let mins = remaining_seconds / 60;
    let secs = remaining_seconds % 60;
    let tooltip = if is_idle {
        "Stay-Wired — Idle".to_string()
    } else {
        format!("Stay-Wired — {mins:02}:{secs:02}")
    };
    update_tray_icon_visual(
        &app,
        progress,
        parsed_phase,
        is_paused,
        Some(&tooltip),
        color_hex.as_deref(),
    );
}

#[tauri::command]
pub fn quit_app(app: AppHandle, state: tauri::State<'_, TrayState>) {
    state.mark_quitting();
    app.exit(0);
}
