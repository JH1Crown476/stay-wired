use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use sysinfo::{Pid, ProcessesToUpdate, System};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{Mutex, RwLock};

const HOSTS_START_MARKER: &str = "# >>> STAY-WIRED-BLOCK-START >>>";
const HOSTS_END_MARKER: &str = "# <<< STAY-WIRED-BLOCK-END <<<";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BlockMode {
    Proxy,
    Hosts,
    Both,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockerConfig {
    pub enabled: bool,
    pub mode: BlockMode,
    pub domains: Vec<String>,
    pub apps: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlockerStatus {
    pub active: bool,
    pub proxy_running: bool,
    pub proxy_port: Option<u16>,
    pub hosts_active: bool,
    pub hosts_error: Option<String>,
    pub blocked_attempts: u64,
    pub killed_apps: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningAppInfo {
    pub name: String,
    pub pid: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppTelemetryEntry {
    pub name: String,
    pub seconds: u64,
    pub is_distracting: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusTelemetrySnapshot {
    pub enabled: bool,
    pub allowed_seconds: u64,
    pub distracting_seconds: u64,
    pub total_seconds: u64,
    pub efficiency_percent: f64,
    pub active_app: Option<String>,
    pub active_title: Option<String>,
    pub current_is_distracting: bool,
    pub top_apps: Vec<AppTelemetryEntry>,
}

struct TelemetryInner {
    enabled: bool,
    distracting_apps: Vec<String>,
    distracting_keywords: Vec<String>,
    allowed_seconds: u64,
    distracting_seconds: u64,
    active_app: Option<String>,
    active_title: Option<String>,
    current_is_distracting: bool,
    per_app: HashMap<String, (u64, bool)>,
    shutdown: Option<tokio::sync::oneshot::Sender<()>>,
}

struct InnerState {
    active: bool,
    proxy_port: Option<u16>,
    proxy_shutdown: Option<tokio::sync::oneshot::Sender<()>>,
    app_monitor_shutdown: Option<tokio::sync::oneshot::Sender<()>>,
    hosts_active: bool,
    hosts_error: Option<String>,
}

pub struct BlockerState {
    inner: Arc<Mutex<InnerState>>,
    blocked_domains: Arc<RwLock<Vec<String>>>,
    blocked_apps: Arc<RwLock<Vec<String>>>,
    blocked_attempts: Arc<AtomicU64>,
    killed_apps: Arc<AtomicU64>,
    is_active_flag: Arc<AtomicBool>,
    telemetry: Arc<Mutex<TelemetryInner>>,
}

impl Default for BlockerState {
    fn default() -> Self {
        Self {
            inner: Arc::new(Mutex::new(InnerState {
                active: false,
                proxy_port: None,
                proxy_shutdown: None,
                app_monitor_shutdown: None,
                hosts_active: false,
                hosts_error: None,
            })),
            blocked_domains: Arc::new(RwLock::new(Vec::new())),
            blocked_apps: Arc::new(RwLock::new(Vec::new())),
            blocked_attempts: Arc::new(AtomicU64::new(0)),
            killed_apps: Arc::new(AtomicU64::new(0)),
            is_active_flag: Arc::new(AtomicBool::new(false)),
            telemetry: Arc::new(Mutex::new(TelemetryInner {
                enabled: false,
                distracting_apps: Vec::new(),
                distracting_keywords: Vec::new(),
                allowed_seconds: 0,
                distracting_seconds: 0,
                active_app: None,
                active_title: None,
                current_is_distracting: false,
                per_app: HashMap::new(),
                shutdown: None,
            })),
        }
    }
}

fn normalize_domain(raw: &str) -> Option<String> {
    let trimmed = raw
        .trim()
        .to_lowercase()
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or("")
        .split(':')
        .next()
        .unwrap_or("")
        .trim()
        .to_string();
    if trimmed.is_empty() || !trimmed.contains('.') {
        None
    } else {
        Some(trimmed)
    }
}

fn is_domain_blocked(host: &str, blocked_domains: &[String]) -> bool {
    let host_lower = host.trim().to_lowercase();
    let host_clean = host_lower.split(':').next().unwrap_or("");
    if host_clean.is_empty() {
        return false;
    }
    blocked_domains.iter().any(|d| {
        host_clean == d || host_clean.ends_with(&format!(".{d}"))
    })
}

fn is_critical_system_process(name_lower: &str) -> bool {
    matches!(
        name_lower,
        "system"
            | "idle"
            | "csrss.exe"
            | "wininit.exe"
            | "winlogon.exe"
            | "services.exe"
            | "lsass.exe"
            | "smss.exe"
            | "svchost.exe"
            | "dwm.exe"
            | "explorer.exe"
            | "taskmgr.exe"
            | "stay-wired.exe"
            | "tauri-app.exe"
    )
}

#[cfg(windows)]
mod win_platform {
    use super::{HOSTS_END_MARKER, HOSTS_START_MARKER};
    use std::fs;
    use std::path::Path;
    use windows_sys::Win32::Networking::WinInet::{
        InternetSetOptionW, INTERNET_OPTION_REFRESH, INTERNET_OPTION_SETTINGS_CHANGED,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId,
    };
    use winreg::enums::*;
    use winreg::RegKey;

    pub fn get_foreground_pid_and_title() -> Option<(u32, String)> {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return None;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == 0 {
                return None;
            }
            let mut buf = [0u16; 256];
            let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            let title = if len > 0 {
                String::from_utf16_lossy(&buf[..len as usize])
            } else {
                String::new()
            };
            Some((pid, title))
        }
    }

    const INTERNET_SETTINGS_PATH: &str =
        r"Software\Microsoft\Windows\CurrentVersion\Internet Settings";
    const STAY_WIRED_REG_PATH: &str = r"Software\StayWired";
    const HOSTS_PATH: &str = r"C:\Windows\System32\drivers\etc\hosts";

    fn notify_wininet_proxy_change() {
        unsafe {
            InternetSetOptionW(
                std::ptr::null_mut(),
                INTERNET_OPTION_SETTINGS_CHANGED,
                std::ptr::null(),
                0,
            );
            InternetSetOptionW(
                std::ptr::null_mut(),
                INTERNET_OPTION_REFRESH,
                std::ptr::null(),
                0,
            );
        }
    }

    pub fn enable_system_proxy(port: u16) -> Result<(), String> {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let internet = hkcu
            .open_subkey_with_flags(INTERNET_SETTINGS_PATH, KEY_READ | KEY_WRITE)
            .map_err(|e| format!("Failed to open Internet Settings registry: {e}"))?;

        let (backup, _) = hkcu
            .create_subkey(STAY_WIRED_REG_PATH)
            .map_err(|e| format!("Failed to open StayWired registry backup: {e}"))?;

        // Only snapshot previous proxy settings if not already active
        let already_active: u32 = backup.get_value("ProxyActive").unwrap_or(0);
        if already_active == 0 {
            let prev_enable: u32 = internet.get_value("ProxyEnable").unwrap_or(0);
            let prev_server: String = internet.get_value("ProxyServer").unwrap_or_default();
            let _ = backup.set_value("PrevProxyEnable", &prev_enable);
            let _ = backup.set_value("PrevProxyServer", &prev_server);
            let _ = backup.set_value("ProxyActive", &1u32);
        }

        let proxy_addr = format!("127.0.0.1:{port}");
        internet
            .set_value("ProxyEnable", &1u32)
            .map_err(|e| format!("Failed to set ProxyEnable: {e}"))?;
        internet
            .set_value("ProxyServer", &proxy_addr)
            .map_err(|e| format!("Failed to set ProxyServer: {e}"))?;

        notify_wininet_proxy_change();
        Ok(())
    }

    pub fn disable_system_proxy() {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let Ok(backup) = hkcu.open_subkey_with_flags(STAY_WIRED_REG_PATH, KEY_READ | KEY_WRITE)
        else {
            return;
        };

        let active: u32 = backup.get_value("ProxyActive").unwrap_or(0);
        if active == 0 {
            return;
        }

        if let Ok(internet) =
            hkcu.open_subkey_with_flags(INTERNET_SETTINGS_PATH, KEY_READ | KEY_WRITE)
        {
            let prev_enable: u32 = backup.get_value("PrevProxyEnable").unwrap_or(0);
            let prev_server: String = backup.get_value("PrevProxyServer").unwrap_or_default();
            let _ = internet.set_value("ProxyEnable", &prev_enable);
            if prev_server.is_empty() {
                let _ = internet.delete_value("ProxyServer");
            } else {
                let _ = internet.set_value("ProxyServer", &prev_server);
            }
            notify_wininet_proxy_change();
        }

        let _ = backup.set_value("ProxyActive", &0u32);
    }

    fn strip_stay_wired_hosts(content: &str) -> String {
        let mut result = Vec::new();
        let mut skipping = false;
        for line in content.lines() {
            let trimmed = line.trim();
            if trimmed == HOSTS_START_MARKER {
                skipping = true;
                continue;
            }
            if trimmed == HOSTS_END_MARKER {
                skipping = false;
                continue;
            }
            if !skipping {
                result.push(line);
            }
        }
        let mut joined = result.join("\r\n");
        if !joined.is_empty() && !joined.ends_with("\r\n") {
            joined.push_str("\r\n");
        }
        joined
    }

    pub fn apply_hosts_block(domains: &[String]) -> Result<(), String> {
        let path = Path::new(HOSTS_PATH);
        let existing = fs::read_to_string(path)
            .map_err(|e| format!("Cannot read hosts file: {e}"))?;
        let mut cleaned = strip_stay_wired_hosts(&existing);

        if !domains.is_empty() {
            cleaned.push_str(HOSTS_START_MARKER);
            cleaned.push_str("\r\n");
            for d in domains {
                cleaned.push_str(&format!("0.0.0.0 {d}\r\n"));
                cleaned.push_str(&format!(":: {d}\r\n"));
                if !d.starts_with("www.") {
                    cleaned.push_str(&format!("0.0.0.0 www.{d}\r\n"));
                    cleaned.push_str(&format!(":: www.{d}\r\n"));
                }
            }
            cleaned.push_str(HOSTS_END_MARKER);
            cleaned.push_str("\r\n");
        }

        fs::write(path, cleaned).map_err(|e| {
            format!("Hosts file requires Administrator privileges ({e}). Local Proxy mode is still active.")
        })?;
        Ok(())
    }

    pub fn clear_hosts_block() {
        let path = Path::new(HOSTS_PATH);
        let Ok(existing) = fs::read_to_string(path) else {
            return;
        };
        if !existing.contains(HOSTS_START_MARKER) {
            return;
        }
        let cleaned = strip_stay_wired_hosts(&existing);
        let _ = fs::write(path, cleaned);
    }
}

#[cfg(not(windows))]
mod win_platform {
    pub fn enable_system_proxy(_port: u16) -> Result<(), String> {
        Ok(())
    }
    pub fn disable_system_proxy() {}
    pub fn apply_hosts_block(_domains: &[String]) -> Result<(), String> {
        Ok(())
    }
    pub fn clear_hosts_block() {}
    pub fn get_foreground_pid_and_title() -> Option<(u32, String)> {
        None
    }
}

pub fn cleanup_stale_state() {
    win_platform::disable_system_proxy();
    win_platform::clear_hosts_block();
}

async fn handle_proxy_client(
    mut client: TcpStream,
    blocked_domains: Arc<RwLock<Vec<String>>>,
    blocked_attempts: Arc<AtomicU64>,
) {
    let mut buf = vec![0u8; 16384];
    let n = match client.read(&mut buf).await {
        Ok(0) | Err(_) => return,
        Ok(n) => n,
    };

    let req_str = String::from_utf8_lossy(&buf[..n]);
    let mut lines = req_str.lines();
    let first_line = match lines.next() {
        Some(l) => l,
        None => return,
    };

    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let target = parts.next().unwrap_or("");

    if method.eq_ignore_ascii_case("CONNECT") {
        let host = target.split(':').next().unwrap_or("");
        let is_blocked = {
            let guard = blocked_domains.read().await;
            is_domain_blocked(host, &guard)
        };

        if is_blocked {
            blocked_attempts.fetch_add(1, Ordering::Relaxed);
            let _ = client
                .write_all(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                .await;
            return;
        }

        match TcpStream::connect(target).await {
            Ok(mut upstream) => {
                if client
                    .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                    .await
                    .is_err()
                {
                    return;
                }
                let _ = tokio::io::copy_bidirectional(&mut client, &mut upstream).await;
            }
            Err(_) => {
                let _ = client
                    .write_all(b"HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n")
                    .await;
            }
        }
        return;
    }

    // Plain HTTP request
    let mut host_header = String::new();
    for line in lines {
        if line.is_empty() {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("host") {
                host_header = v.trim().to_string();
                break;
            }
        }
    }

    let host_from_url = target
        .strip_prefix("http://")
        .and_then(|rest| rest.split('/').next())
        .unwrap_or("");

    let addr = if !host_header.is_empty() {
        host_header
    } else {
        host_from_url.to_string()
    };

    let host_only = addr.split(':').next().unwrap_or("");
    let is_blocked = {
        let guard = blocked_domains.read().await;
        is_domain_blocked(host_only, &guard)
    };

    if is_blocked {
        blocked_attempts.fetch_add(1, Ordering::Relaxed);
        let body = "<html><body style='background:#0a0a0a;color:#fafafa;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0'><div><h2>Stay-Wired Focus Mode</h2><p>This site is blocked during your focus session.</p></div></body></html>";
        let resp = format!(
            "HTTP/1.1 403 Forbidden\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            body.len(),
            body
        );
        let _ = client.write_all(resp.as_bytes()).await;
        return;
    }

    let connect_addr = if addr.contains(':') {
        addr
    } else {
        format!("{addr}:80")
    };

    if let Ok(mut upstream) = TcpStream::connect(&connect_addr).await {
        if upstream.write_all(&buf[..n]).await.is_ok() {
            let _ = tokio::io::copy_bidirectional(&mut client, &mut upstream).await;
        }
    }
}

async fn start_proxy_server(
    blocked_domains: Arc<RwLock<Vec<String>>>,
    blocked_attempts: Arc<AtomicU64>,
) -> Result<(u16, tokio::sync::oneshot::Sender<()>), String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("Failed to bind local proxy: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to get proxy port: {e}"))?
        .port();

    let (tx, mut rx) = tokio::sync::oneshot::channel::<()>();

    tauri::async_runtime::spawn(async move {
        loop {
            tokio::select! {
                _ = &mut rx => {
                    break;
                }
                accepted = listener.accept() => {
                    if let Ok((stream, _)) = accepted {
                        let domains = Arc::clone(&blocked_domains);
                        let attempts = Arc::clone(&blocked_attempts);
                        tauri::async_runtime::spawn(async move {
                            handle_proxy_client(stream, domains, attempts).await;
                        });
                    }
                }
            }
        }
    });

    Ok((port, tx))
}

fn start_app_monitor(
    blocked_apps: Arc<RwLock<Vec<String>>>,
    killed_apps: Arc<AtomicU64>,
) -> tokio::sync::oneshot::Sender<()> {
    let (tx, mut rx) = tokio::sync::oneshot::channel::<()>();

    tauri::async_runtime::spawn(async move {
        let mut sys = System::new();
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(2));
        loop {
            tokio::select! {
                _ = &mut rx => {
                    break;
                }
                _ = interval.tick() => {
                    let apps = blocked_apps.read().await.clone();
                    if apps.is_empty() {
                        continue;
                    }
                    sys.refresh_processes(ProcessesToUpdate::All, true);
                    for process in sys.processes().values() {
                        let pname = process.name().to_string_lossy().to_lowercase();
                        if is_critical_system_process(&pname) {
                            continue;
                        }
                        if apps.iter().any(|blocked| pname == *blocked) {
                            if process.kill() {
                                killed_apps.fetch_add(1, Ordering::Relaxed);
                            }
                        }
                    }
                }
            }
        }
    });

    tx
}

pub async fn deactivate_blocking(state: &BlockerState) {
    let mut inner = state.inner.lock().await;
    if let Some(tx) = inner.proxy_shutdown.take() {
        let _ = tx.send(());
    }
    if let Some(tx) = inner.app_monitor_shutdown.take() {
        let _ = tx.send(());
    }
    win_platform::disable_system_proxy();
    if inner.hosts_active {
        win_platform::clear_hosts_block();
    }
    inner.active = false;
    inner.proxy_port = None;
    inner.hosts_active = false;
    inner.hosts_error = None;
    state.is_active_flag.store(false, Ordering::Relaxed);
}

#[tauri::command]
pub async fn set_blocking_state(
    active: bool,
    config: BlockerConfig,
    state: tauri::State<'_, BlockerState>,
) -> Result<BlockerStatus, String> {
    if !active || !config.enabled {
        deactivate_blocking(&state).await;
        return get_blocking_status(state).await;
    }

    let normalized_domains: Vec<String> = config
        .domains
        .iter()
        .filter_map(|d| normalize_domain(d))
        .collect();
    let normalized_apps: Vec<String> = config
        .apps
        .iter()
        .map(|a| a.trim().to_lowercase())
        .filter(|a| !a.is_empty() && !is_critical_system_process(a))
        .collect();

    {
        let mut d_guard = state.blocked_domains.write().await;
        *d_guard = normalized_domains.clone();
    }
    {
        let mut a_guard = state.blocked_apps.write().await;
        *a_guard = normalized_apps.clone();
    }

    let mut inner = state.inner.lock().await;
    inner.active = true;
    inner.hosts_error = None;
    state.is_active_flag.store(true, Ordering::Relaxed);

    let wants_proxy = matches!(config.mode, BlockMode::Proxy | BlockMode::Both);
    let wants_hosts = matches!(config.mode, BlockMode::Hosts | BlockMode::Both);

    if wants_proxy && inner.proxy_port.is_none() {
        let (port, tx) = start_proxy_server(
            Arc::clone(&state.blocked_domains),
            Arc::clone(&state.blocked_attempts),
        )
        .await?;
        win_platform::enable_system_proxy(port)?;
        inner.proxy_port = Some(port);
        inner.proxy_shutdown = Some(tx);
    } else if !wants_proxy && inner.proxy_port.is_some() {
        if let Some(tx) = inner.proxy_shutdown.take() {
            let _ = tx.send(());
        }
        win_platform::disable_system_proxy();
        inner.proxy_port = None;
    }

    if wants_hosts {
        match win_platform::apply_hosts_block(&normalized_domains) {
            Ok(()) => {
                inner.hosts_active = true;
                inner.hosts_error = None;
            }
            Err(err) => {
                inner.hosts_active = false;
                inner.hosts_error = Some(err);
            }
        }
    } else if inner.hosts_active {
        win_platform::clear_hosts_block();
        inner.hosts_active = false;
    }

    if inner.app_monitor_shutdown.is_none() {
        let tx = start_app_monitor(
            Arc::clone(&state.blocked_apps),
            Arc::clone(&state.killed_apps),
        );
        inner.app_monitor_shutdown = Some(tx);
    }

    Ok(BlockerStatus {
        active: inner.active,
        proxy_running: inner.proxy_port.is_some(),
        proxy_port: inner.proxy_port,
        hosts_active: inner.hosts_active,
        hosts_error: inner.hosts_error.clone(),
        blocked_attempts: state.blocked_attempts.load(Ordering::Relaxed),
        killed_apps: state.killed_apps.load(Ordering::Relaxed),
    })
}

#[tauri::command]
pub async fn get_blocking_status(
    state: tauri::State<'_, BlockerState>,
) -> Result<BlockerStatus, String> {
    let inner = state.inner.lock().await;
    Ok(BlockerStatus {
        active: inner.active,
        proxy_running: inner.proxy_port.is_some(),
        proxy_port: inner.proxy_port,
        hosts_active: inner.hosts_active,
        hosts_error: inner.hosts_error.clone(),
        blocked_attempts: state.blocked_attempts.load(Ordering::Relaxed),
        killed_apps: state.killed_apps.load(Ordering::Relaxed),
    })
}

#[tauri::command]
pub fn list_running_apps() -> Vec<RunningAppInfo> {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let mut seen = HashSet::new();
    let mut apps = Vec::new();

    for (pid, process) in sys.processes() {
        let name = process.name().to_string_lossy().to_string();
        let lower = name.to_lowercase();
        if is_critical_system_process(&lower) || !lower.ends_with(".exe") {
            continue;
        }
        if seen.insert(lower) {
            apps.push(RunningAppInfo {
                name,
                pid: pid.as_u32(),
            });
        }
    }

    apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    apps
}

fn build_telemetry_snapshot(t: &TelemetryInner) -> FocusTelemetrySnapshot {
    let total = t.allowed_seconds.saturating_add(t.distracting_seconds);
    let efficiency_percent = if total == 0 {
        100.0
    } else {
        ((t.allowed_seconds as f64 / total as f64) * 1000.0).round() / 10.0
    };

    let mut top_apps: Vec<AppTelemetryEntry> = t
        .per_app
        .iter()
        .map(|(name, (seconds, is_distracting))| AppTelemetryEntry {
            name: name.clone(),
            seconds: *seconds,
            is_distracting: *is_distracting,
        })
        .collect();
    top_apps.sort_by(|a, b| b.seconds.cmp(&a.seconds).then_with(|| a.name.cmp(&b.name)));
    top_apps.truncate(15);

    FocusTelemetrySnapshot {
        enabled: t.enabled,
        allowed_seconds: t.allowed_seconds,
        distracting_seconds: t.distracting_seconds,
        total_seconds: total,
        efficiency_percent,
        active_app: t.active_app.clone(),
        active_title: t.active_title.clone(),
        current_is_distracting: t.current_is_distracting,
        top_apps,
    }
}

fn start_telemetry_monitor(
    telemetry: Arc<Mutex<TelemetryInner>>,
) -> tokio::sync::oneshot::Sender<()> {
    let (tx, mut rx) = tokio::sync::oneshot::channel::<()>();

    tauri::async_runtime::spawn(async move {
        let mut sys = System::new();
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(1));
        loop {
            tokio::select! {
                _ = &mut rx => break,
                _ = interval.tick() => {
                    let fg = win_platform::get_foreground_pid_and_title();
                    let Some((pid_u32, title)) = fg else {
                        continue;
                    };

                    let pid = Pid::from_u32(pid_u32);
                    sys.refresh_processes(ProcessesToUpdate::Some(&[pid]), true);
                    let proc_name = sys
                        .process(pid)
                        .map(|p| p.name().to_string_lossy().to_string())
                        .unwrap_or_default();
                    if proc_name.is_empty() {
                        continue;
                    }

                    let proc_lower = proc_name.to_lowercase();
                    let title_lower = title.to_lowercase();

                    let mut guard = telemetry.lock().await;
                    if !guard.enabled {
                        continue;
                    }

                    // Ignore Stay-Wired itself when counting distraction
                    let is_self = proc_lower == "stay-wired.exe" || proc_lower == "tauri-app.exe";
                    let is_distracting = !is_self
                        && (guard.distracting_apps.iter().any(|a| proc_lower == *a)
                            || guard
                                .distracting_keywords
                                .iter()
                                .any(|kw| !kw.is_empty() && title_lower.contains(kw)));

                    if is_distracting {
                        guard.distracting_seconds = guard.distracting_seconds.saturating_add(1);
                    } else {
                        guard.allowed_seconds = guard.allowed_seconds.saturating_add(1);
                    }

                    guard.active_app = Some(proc_name.clone());
                    guard.active_title = if title.is_empty() { None } else { Some(title) };
                    guard.current_is_distracting = is_distracting;

                    let entry = guard.per_app.entry(proc_name).or_insert((0, is_distracting));
                    entry.0 = entry.0.saturating_add(1);
                    entry.1 = entry.1 || is_distracting;
                }
            }
        }
    });

    tx
}

pub async fn stop_telemetry(state: &BlockerState) {
    let mut guard = state.telemetry.lock().await;
    guard.enabled = false;
    if let Some(tx) = guard.shutdown.take() {
        let _ = tx.send(());
    }
}

#[tauri::command]
pub async fn set_focus_telemetry(
    enabled: bool,
    distracting_apps: Vec<String>,
    distracting_domains: Vec<String>,
    state: tauri::State<'_, BlockerState>,
) -> Result<FocusTelemetrySnapshot, String> {
    let normalized_apps: Vec<String> = distracting_apps
        .into_iter()
        .map(|a| a.trim().to_lowercase())
        .filter(|a| !a.is_empty() && !is_critical_system_process(a))
        .collect();

    let normalized_keywords: Vec<String> = distracting_domains
        .into_iter()
        .filter_map(|d| normalize_domain(&d))
        .map(|d| d.split('.').next().unwrap_or(&d).to_string())
        .filter(|k| k.len() >= 2)
        .collect();

    let mut guard = state.telemetry.lock().await;
    guard.enabled = enabled;
    guard.distracting_apps = normalized_apps;
    guard.distracting_keywords = normalized_keywords;

    if enabled && guard.shutdown.is_none() {
        let tx = start_telemetry_monitor(Arc::clone(&state.telemetry));
        guard.shutdown = Some(tx);
    } else if !enabled {
        if let Some(tx) = guard.shutdown.take() {
            let _ = tx.send(());
        }
        guard.active_app = None;
        guard.active_title = None;
        guard.current_is_distracting = false;
    }

    Ok(build_telemetry_snapshot(&guard))
}

#[tauri::command]
pub async fn get_focus_telemetry(
    state: tauri::State<'_, BlockerState>,
) -> Result<FocusTelemetrySnapshot, String> {
    let guard = state.telemetry.lock().await;
    Ok(build_telemetry_snapshot(&guard))
}

#[tauri::command]
pub async fn reset_focus_telemetry(
    state: tauri::State<'_, BlockerState>,
) -> Result<(), String> {
    let mut guard = state.telemetry.lock().await;
    guard.allowed_seconds = 0;
    guard.distracting_seconds = 0;
    guard.active_app = None;
    guard.active_title = None;
    guard.current_is_distracting = false;
    guard.per_app.clear();
    Ok(())
}
