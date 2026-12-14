use serde::Serialize;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::Manager;
#[cfg(desktop)]
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub(crate) struct OpenFolders(Mutex<HashSet<PathBuf>>);

#[derive(Serialize)]
#[serde(rename_all = "lowercase")]
enum EntryKind {
    Folder,
    File,
}

#[derive(Serialize)]
pub(crate) struct FolderEntry {
    kind: EntryKind,
    name: String,
    path: PathBuf,
}

#[derive(Serialize)]
pub(crate) struct PickedFolder {
    name: String,
    path: PathBuf,
    entries: Vec<FolderEntry>,
}

pub(crate) fn is_markdown_file(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| {
            ["md", "markdown", "mdx"]
                .iter()
                .any(|allowed| extension.eq_ignore_ascii_case(allowed))
        })
}

fn read_entries(path: &Path) -> std::io::Result<Vec<FolderEntry>> {
    let mut entries = Vec::new();
    for entry in fs::read_dir(path)?.flatten() {
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        let Ok(name) = entry.file_name().into_string() else {
            continue;
        };
        let path = entry.path();
        let kind = if file_type.is_dir() {
            EntryKind::Folder
        } else if file_type.is_file() && is_markdown_file(&path) {
            EntryKind::File
        } else {
            continue;
        };
        entries.push(FolderEntry { kind, name, path });
    }
    Ok(entries)
}

#[tauri::command]
pub(crate) async fn pick_folder(app: tauri::AppHandle) -> Result<Option<PickedFolder>, String> {
    #[cfg(mobile)]
    {
        let _ = app;
        return Err("Opening folders is unavailable on this platform.".into());
    }
    #[cfg(desktop)]
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = app
            .dialog()
            .file()
            .set_title("Open Folder")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let path = folder.into_path().map_err(|error| error.to_string())?;
        let canonical_path = path.canonicalize().map_err(|error| error.to_string())?;
        let entries = read_entries(&path).map_err(|error| error.to_string())?;
        let name = path
            .file_name()
            .unwrap_or(path.as_os_str())
            .to_string_lossy()
            .into_owned();
        app.state::<OpenFolders>()
            .0
            .lock()
            .map_err(|error| error.to_string())?
            .insert(canonical_path);
        Ok(Some(PickedFolder {
            name,
            path,
            entries,
        }))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn list_folder(
    app: tauri::AppHandle,
    path: PathBuf,
) -> Result<Vec<FolderEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let canonical_path = path.canonicalize().map_err(|error| error.to_string())?;
        let folders = app.state::<OpenFolders>();
        let allowed = folders
            .0
            .lock()
            .map_err(|error| error.to_string())?
            .iter()
            .any(|folder| canonical_path.starts_with(folder));
        if !allowed {
            return Err("This folder is outside the selected folders.".into());
        }
        read_entries(&path).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}
