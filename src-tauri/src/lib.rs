mod blocker;

use blocker::{
    cleanup_stale_state, deactivate_blocking, get_blocking_status, list_running_apps,
    set_blocking_state, BlockerState,
};
use tauri::{Manager, RunEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Failsafe: restore proxy/hosts if a previous session exited unexpectedly
    cleanup_stale_state();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(BlockerState::default())
        .invoke_handler(tauri::generate_handler![
            set_blocking_state,
            get_blocking_status,
            list_running_apps
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let state = app_handle.state::<BlockerState>();
            tauri::async_runtime::block_on(deactivate_blocking(&state));
        }
    });
}
