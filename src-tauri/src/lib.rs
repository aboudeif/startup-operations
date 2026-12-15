/// Desktop shell for Startup Operations. The frontend is the same React
/// app as the web build, bundled as a static SPA (see
/// `npm run build:desktop`); all state stays in the webview's
/// localStorage, so the desktop app works fully offline with no backend.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Startup Operations");
}
