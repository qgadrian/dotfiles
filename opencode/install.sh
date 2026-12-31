#!/bin/sh
set -eu

if ! command -v jq >/dev/null 2>&1; then
  echo "OpenCode configuration requires jq." >&2
  exit 1
fi

settings_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
script="$settings_dir/openclaudio"
link="$HOME/.local/bin/openclaudio"
mkdir -p "$HOME/.local/bin"
if [ -e "$link" ] && [ ! -L "$link" ] && ! cmp -s "$link" "$script"; then
  echo "Refusing to replace a different file: $link" >&2
  exit 1
fi
ln -sf "$script" "$link"

harness_dir="${AIDRIAN_HARNESS_DIR:-$settings_dir/../../aidrian-harness}"
cockpit=
aidrian=
if [ -f "$harness_dir/plugins/aidrian-opencode-mod/package.json" ] &&
   [ -x "$harness_dir/plugins/aidrian/bin/aidrian" ]; then
  harness_dir=$(CDPATH= cd -- "$harness_dir" && pwd -P)
  cockpit="$harness_dir/plugins/aidrian-opencode-mod"
  aidrian="$harness_dir/plugins/aidrian/bin/aidrian"
elif [ -n "${AIDRIAN_HARNESS_DIR:-}" ]; then
  echo "No aidrian cockpit and executable found in $harness_dir." >&2
  exit 1
else
  echo "Skipping the aidrian cockpit: clone aidrian-harness beside dotfiles or set AIDRIAN_HARNESS_DIR." >&2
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
server_updated=
trap 'rm -f "$updated" ${server_updated:+"$server_updated"}' EXIT

jq -s -e --slurpfile settings "$settings_dir/cli.json" --arg tabs "$settings_dir/nvim-tabs" \
  --arg cockpit "$cockpit" --arg aidrian "$aidrian" '
  (if length == 0 then {} elif length == 1 and (.[0] | type) == "object"
   then .[0] else error("Expected one JSON object in cli.json") end)
  * $settings[0]
  | .plugins |= ((. // []) | if any(.[]; . == $tabs or (type == "object" and .package == $tabs))
    then . else . + [$tabs] end)
  | if $cockpit == "" then . else
      {package: $cockpit, options: {binary: $aidrian, contextMeter: true, contextDetail: true, providerUsage: {
        codexLimits: true, shareLimits: true, claudeLimits: true, goLimits: false, alwaysShowProviders: true,
        showNoSessionUsage: false
      }}} as $entry
      | .plugins |= (
          if any(.[]; . == $cockpit or (type == "object" and .package == $cockpit)) then
            map(if . == $cockpit then $entry
                elif type == "object" and .package == $cockpit then $entry * .
                else . end)
          else . + [$entry] end
        )
      | if any(.plugins[]; type == "object" and .package == $cockpit and .options.contextMeter == true)
           and (.plugins | index("-opencode.sidebar.context") | not)
        then .plugins += ["-opencode.sidebar.context"] else . end
    end
' "$input" > "$updated"

if ! cmp -s "$config_file" "$updated"; then
  mv -f "$updated" "$config_file"
fi

# Server configuration. Unlike cli.json this needs no generated paths, so the tracked file is
# merged whole, except for plugins, which are appended so a locally added plugin survives.
server_file="$config_dir/opencode.json"

if [ -L "$server_file" ]; then
  echo "OpenCode server configuration is a symlink; update its target directly: $server_file" >&2
  exit 1
fi

server_input="$server_file"
if [ ! -e "$server_file" ]; then
  server_input=/dev/null
fi

server_updated=$(mktemp "$config_dir/.opencode.json.XXXXXX")

jq -s -e --slurpfile settings "$settings_dir/opencode.json" '
  (if length == 0 then {} elif length == 1 and (.[0] | type) == "object"
   then .[0] else error("Expected one JSON object in opencode.json") end)
  * ($settings[0] | del(.plugins))
  | .plugins |= (
      reduce (($settings[0].plugins) // [])[] as $entry ((. // []);
        if ($entry | type) == "object" then
          if any(.[]; type == "object" and .package == $entry.package)
            then map(if type == "object" and .package == $entry.package then $entry * . else . end)
          elif any(.[]; . == $entry.package)
            then map(if . == $entry.package then $entry else . end)
          else . + [$entry] end
        else
          if any(.[]; . == $entry or (type == "object" and .package == $entry))
            then . else . + [$entry] end
        end)
    )
' "$server_input" > "$server_updated"

if ! cmp -s "$server_file" "$server_updated"; then
  mv -f "$server_updated" "$server_file"
fi

# iOS notifications are opt-in, so the plugin stays out of the tracked opencode.json.
notify_plugin=opencode-mobile-notifications
old_notify_plugin='github:anomalyco/opencode-ios#main::path:packages/notify-plugin'

if ! jq -e --arg p "$notify_plugin" \
     'any((.plugins // [])[]; . == $p or (type == "object" and .package == $p))' \
     "$server_file" >/dev/null; then
  if [ -t 0 ]; then
    printf 'Set up OpenCode iOS notifications? [y/N] '
    read -r answer || answer=
    case $answer in
      [yY] | [yY][eE][sS])
        # The CLI adds the plugin to the global config; the jq pass below covers a missing
        # or failed CLI and drops the old opencode-ios plugin either way.
        if command -v opencode >/dev/null 2>&1; then
          opencode plugin add "$notify_plugin" ||
            echo "opencode plugin add failed; adding $notify_plugin to $server_file directly." >&2
        fi
        if [ -L "$server_file" ]; then
          echo "OpenCode server configuration is a symlink; update its target directly: $server_file" >&2
          exit 1
        fi
        rm -f "$server_updated"
        server_updated=$(mktemp "$config_dir/.opencode.json.XXXXXX")
        jq -e --arg p "$notify_plugin" --arg old "$old_notify_plugin" '
          .plugins |= ((. // [])
            | map(select(. != $old and (type != "object" or .package != $old)))
            | if any(.[]; . == $p or (type == "object" and .package == $p)) then . else . + [$p] end)
        ' "$server_file" > "$server_updated"
        if ! cmp -s "$server_file" "$server_updated"; then
          mv -f "$server_updated" "$server_file"
        fi
        ;;
    esac
  else
    echo "Skipping OpenCode iOS notifications: no terminal to ask." >&2
  fi
fi
