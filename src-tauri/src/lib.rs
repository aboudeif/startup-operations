/// Desktop shell for Startup Operations. The frontend is the same React
/// app as the web build, bundled as a static SPA (see
/// `npm run build:desktop`); all state stays in the webview's
/// localStorage, so the desktop app works fully offline with no backend.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Opens external links (LinkedIn, feedback form) in the user's
        // default browser; the frontend intercepts external anchors and
        // invokes `plugin:opener|open_url` (src/lib/external-links.ts),
        // scoped by src-tauri/capabilities/default.json.
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running Startup Operations");
}
