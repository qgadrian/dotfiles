#!/bin/sh
set -eu

if ! command -v jq >/dev/null 2>&1; then
  echo "OpenCode configuration requires jq." >&2
  exit 1
fi

settings_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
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

jq -s -e --slurpfile settings "$settings_dir/cli.json" --arg tabs "$settings_dir/nvim-tabs" '
  (if length == 0 then {} elif length == 1 and (.[0] | type) == "object"
   then .[0] else error("Expected one JSON object in cli.json") end)
  * $settings[0]
  | .plugins |= ((. // []) | if any(.[]; . == $tabs or (type == "object" and .package == $tabs))
    then . else . + [$tabs] end)
' "$input" > "$updated"

if ! cmp -s "$config_file" "$updated"; then
  mv -f "$updated" "$config_file"
fi
