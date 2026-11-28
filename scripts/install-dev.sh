#!/bin/sh
set -eu

plugin_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
plugin_directory="${HOME}/Library/Application Support/com.colliderli.iina/plugins"
mode=link
while [ "$#" -gt 0 ]; do
  case "$1" in
    --unlink) mode=unlink; shift ;;
    --plugin-dir) [ "$#" -ge 2 ] || { echo 'Missing --plugin-dir path' >&2; exit 1; }; plugin_directory=$2; shift 2 ;;
    *) echo 'Usage: install-dev.sh [--unlink] [--plugin-dir PATH]' >&2; exit 1 ;;
  esac
done
destination="$plugin_directory/AudioBoost.iinaplugin-dev"
if [ -L "$destination" ]; then
  if [ "$(readlink "$destination")" != "$plugin_root" ]; then
    echo "Refusing to replace an unrelated symlink: $destination" >&2
    exit 1
  fi
  if [ "$mode" = unlink ]; then
    rm -- "$destination"
    echo "Removed development link: $destination"
  else
    echo "Development link already installed: $destination"
  fi
elif [ -e "$destination" ]; then
  echo "Refusing to replace existing content: $destination" >&2
  exit 1
elif [ "$mode" = unlink ]; then
  echo 'No development link to remove.'
else
  test -f "$plugin_root/Info.json"
  mkdir -p -- "$plugin_directory"
  ln -s -- "$plugin_root" "$destination"
  echo "Linked: $destination"
fi
echo 'Restart IINA to load changes. Turn AudioBoost off in all windows before unlinking.'
