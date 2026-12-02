#!/usr/bin/env bash
# Install a Tauri .deb payload into a Flatpak /app prefix.
set -euo pipefail

APP_ID="${FLATPAK_ID:-com.penalba.markdownviewer}"
WORKDIR="${1:-.}"

cd "$WORKDIR"

deb="$(find . -maxdepth 1 -type f -name '*.deb' | head -n 1 || true)"
if [[ -z "$deb" ]]; then
  echo "No .deb found in $WORKDIR" >&2
  exit 1
fi

mkdir -p deb-extract
ar -x "$deb" --output deb-extract

data_archive="$(find deb-extract -maxdepth 1 -type f \( -name 'data.tar.*' -o -name 'data.tar' \) | head -n 1 || true)"
if [[ -z "$data_archive" ]]; then
  echo "No data.tar archive inside $deb" >&2
  exit 1
fi

tar -C deb-extract -xf "$data_archive"

bin_src="$(find deb-extract/usr/bin -type f -executable | head -n 1 || true)"
if [[ -z "$bin_src" ]]; then
  echo "No executable found under usr/bin in $deb" >&2
  exit 1
fi
# Stable Flatpak command name (Cargo package binary is currently "app").
bin_name="markdown-viewer"
install -Dm755 "$bin_src" "/app/bin/$bin_name"

# Bundle resources next to the binary when Tauri ships them.
if [[ -d deb-extract/usr/lib ]]; then
  while IFS= read -r -d '' libdir; do
    dest="/app/lib/$(basename "$libdir")"
    mkdir -p "$dest"
    cp -a "$libdir"/. "$dest"/
    find "$dest" -type f -exec chmod 644 {} \;
  done < <(find deb-extract/usr/lib -mindepth 1 -maxdepth 1 -type d -print0)
fi

desktop_src="$(find deb-extract/usr/share/applications -type f -name '*.desktop' | head -n 1 || true)"
if [[ -z "$desktop_src" ]]; then
  echo "No .desktop file found in $deb" >&2
  exit 1
fi
sed -i "s/^Icon=.*/Icon=${APP_ID}/" "$desktop_src"
# Ensure Exec points at the installed binary name.
sed -i "s|^Exec=.*|Exec=${bin_name}|" "$desktop_src"
install -Dm644 "$desktop_src" "/app/share/applications/${APP_ID}.desktop"

# Prefer the largest available PNG icon and install under the Flatpak app id.
icon_src="$(
  find deb-extract/usr/share/icons -type f \( -name '*.png' -o -name '*.svg' \) \
    | sort \
    | tail -n 1 \
    || true
)"
if [[ -n "$icon_src" ]]; then
  case "$icon_src" in
    *.svg)
      install -Dm644 "$icon_src" "/app/share/icons/hicolor/scalable/apps/${APP_ID}.svg"
      ;;
    *)
      # Map common Tauri icon paths into hicolor sizes when possible.
      if [[ "$icon_src" == *"/128x128/"* ]]; then
        install -Dm644 "$icon_src" "/app/share/icons/hicolor/128x128/apps/${APP_ID}.png"
      elif [[ "$icon_src" == *"/32x32/"* ]]; then
        install -Dm644 "$icon_src" "/app/share/icons/hicolor/32x32/apps/${APP_ID}.png"
      else
        install -Dm644 "$icon_src" "/app/share/icons/hicolor/256x256/apps/${APP_ID}.png"
      fi
      ;;
  esac
fi

# Install every icon size Tauri included.
while IFS= read -r -d '' icon; do
  rel="${icon#deb-extract/usr/share/icons/}"
  size_dir="$(dirname "$rel")"
  ext="${icon##*.}"
  install -Dm644 "$icon" "/app/share/icons/${size_dir}/${APP_ID}.${ext}"
done < <(find deb-extract/usr/share/icons -type f \( -name '*.png' -o -name '*.svg' \) -print0 2>/dev/null || true)

if [[ -f com.penalba.markdownviewer.metainfo.xml ]]; then
  install -Dm644 com.penalba.markdownviewer.metainfo.xml \
    "/app/share/metainfo/${APP_ID}.metainfo.xml"
elif [[ -f packaging/flatpak/com.penalba.markdownviewer.metainfo.xml ]]; then
  install -Dm644 packaging/flatpak/com.penalba.markdownviewer.metainfo.xml \
    "/app/share/metainfo/${APP_ID}.metainfo.xml"
fi

echo "Installed Flatpak payload from $(basename "$deb") (command: $bin_name)"
