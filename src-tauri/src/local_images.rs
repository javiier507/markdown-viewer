use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use tauri::utils::mime_type::MimeType;
use tauri::{Manager, Url};

fn image_path(document_url: &Url, source: &str) -> Option<PathBuf> {
    #[cfg(windows)]
    let source = source
        .replace('\\', "/")
        .replace("%5C", "/")
        .replace("%5c", "/");
    #[cfg(windows)]
    let source = if matches!(source.as_bytes(), [drive, b':', b'/', ..] if drive.is_ascii_alphabetic())
    {
        format!("file:///{source}")
    } else {
        source
    };
    #[cfg(windows)]
    let source = source.as_str();

    let url = document_url.join(source).ok()?;
    if url.scheme() != "file" || (url.has_host() && url.host_str() != document_url.host_str()) {
        return None;
    }
    url.to_file_path().ok()
}

fn readable_image(path: &Path) -> Option<PathBuf> {
    let path = path.canonicalize().ok()?;
    if !fs::metadata(&path).ok()?.is_file() {
        return None;
    }
    // Inspect the same bytes the asset protocol uses to determine the content type.
    let mut header = Vec::new();
    File::open(&path)
        .ok()?
        .take(8192)
        .read_to_end(&mut header)
        .ok()?;
    MimeType::parse(&header, path.to_str()?)
        .starts_with("image/")
        .then_some(path)
}

#[tauri::command]
pub(crate) async fn resolve_local_images(
    app: tauri::AppHandle,
    document_path: PathBuf,
    sources: Vec<String>,
) -> Result<Vec<Option<PathBuf>>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let document_path = if document_path.is_absolute() {
            document_path
        } else {
            std::env::current_dir()
                .map_err(|error| error.to_string())?
                .join(document_path)
        };
        let document_url = Url::from_file_path(document_path)
            .map_err(|_| "Could not resolve the Markdown file path.")?;
        let scope = app.asset_protocol_scope();
        Ok(sources
            .iter()
            .map(|source| {
                let path = readable_image(&image_path(&document_url, source)?)?;
                scope.allow_file(&path).ok()?;
                Some(path)
            })
            .collect())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_local_sources_from_the_document_path() {
        #[cfg(windows)]
        let root = Path::new(r"C:\Notes");
        #[cfg(not(windows))]
        let root = Path::new("/Notes");
        let document = Url::from_file_path(root.join("Guides").join("intro.md")).unwrap();
        let image = root.join("Pictures").join("my photo.png");

        assert_eq!(
            image_path(&document, "../Pictures/my%20photo.png?size=2#preview"),
            Some(image.clone())
        );
        let absolute_url = Url::from_file_path(&image).unwrap();
        assert_eq!(
            image_path(&document, absolute_url.as_str()),
            Some(image.clone())
        );
        assert_eq!(image_path(&document, "https://example.com/photo.png"), None);
        assert_eq!(image_path(&document, "file://example.com/photo.png"), None);

        #[cfg(windows)]
        assert_eq!(
            image_path(&document, "C:%5CNotes%5CPictures%5Cmy%20photo.png"),
            Some(image)
        );
        #[cfg(not(windows))]
        assert_eq!(
            image_path(&document, "/Notes/Pictures/my%20photo.png"),
            Some(image)
        );
    }
}
