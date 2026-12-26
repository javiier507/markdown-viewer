#[cfg(target_os = "linux")]
#[tauri::command]
pub(crate) async fn write_clipboard_text(
    app: tauri::AppHandle,
    text: String,
) -> Result<(), String> {
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        let _ = tx.send(write_linux_clipboard(&text));
    })
    .map_err(|error| error.to_string())?;

    tauri::async_runtime::spawn_blocking(move || rx.recv().map_err(|error| error.to_string())?)
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(target_os = "linux")]
fn write_linux_clipboard(text: &str) -> Result<(), String> {
    if !gtk::is_initialized_main_thread() {
        return Err("GTK is not initialized on the main thread.".to_string());
    }
    let display = gdk::Display::default()
        .ok_or_else(|| "No default display available for clipboard access.".to_string())?;
    let clipboard = gtk::Clipboard::for_display(&display, &gdk::SELECTION_CLIPBOARD);
    clipboard.set_text(text);
    clipboard.store();
    Ok(())
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
pub(crate) fn write_clipboard_text(app: tauri::AppHandle, text: String) -> Result<(), String> {
    use tauri_plugin_clipboard_manager::ClipboardExt;

    app.clipboard()
        .write_text(text)
        .map_err(|error| error.to_string())
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::write_linux_clipboard;

    #[test]
    fn returns_error_without_initialized_display() {
        let result = write_linux_clipboard("# Markdown");
        assert!(result.is_err());
    }
}
