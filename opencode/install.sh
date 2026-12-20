#!/bin/sh
set -eu

if ! command -v jq >/dev/null 2>&1; then
  echo "OpenCode configuration requires jq." >&2
  exit 1
fi

config_dir="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
config_file="$config_dir/cli.json"
mkdir -p "$config_dir"

if [ -L "$config_file" ]; then
  echo "OpenCode configuration is a symlink; update its target directly: $config_file" >&2
  exit 1
fi

input="$config_file"
if [ ! -e "$config_file" ]; then
  input=/dev/null
fi

updated=$(mktemp "$config_dir/.cli.json.XXXXXX")
trap 'rm -f "$updated"' EXIT

jq -s -e '
  (if length == 0 then {} elif length == 1 and (.[0] | type) == "object"
   then .[0] else error("Expected one JSON object in cli.json") end)
  * {
    "$schema": "https://opencode.ai/v2/cli.json",
    "keybinds": {
      "model.list": "alt+p,<leader>m"
    }
  }
' "$input" > "$updated"

if ! cmp -s "$config_file" "$updated"; then
  mv -f "$updated" "$config_file"
fi
