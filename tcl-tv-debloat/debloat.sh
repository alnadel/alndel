#!/usr/bin/env bash
# TCL Google TV debloat over Wireless debugging. Needs only Google's adb (Android SDK Platform-Tools).
#
#   ./debloat.sh pair    <tv-ip>:<pairing-port> <6-digit-code>   once, from "Pair device with pairing code"
#   ./debloat.sh apply   <tv-ip>:<port> [list-file]              port from the main Wireless debugging screen
#   ./debloat.sh restore <tv-ip>:<port> [backup-folder]          undo every run, or just the one given
#
# apply saves a backup first, disables only packages that are installed and enabled, and writes what it
# changed to backups/<time>/changed.txt. restore enables exactly those again. Nothing is uninstalled.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
BACKUPS="$HERE/backups"

# Packages the scripts refuse to disable, whatever the list says: inputs, remote, quick settings,
# Wi-Fi-related TCL services, the Google TV home and setup, Play services and Store, and MediaTek.
NEVER_RE='^(android|com\.tcl\.(tv|tvinput|suspension|dashboard|autopair|systemserver|providers\.config|initsetup|factory\.view|globalkeyoverlay|systemui\.plugin|inputmethod\.international)|com\.mediatek\..+|com\.google\.android\.(apps\.tv\.launcherx|tungsten\.setupwraith|gms|gsf|tvlauncher|leanbacklauncher|tv\.remote\.service)|com\.android\.(vending|tv\.settings|settings|systemui|location\.fused|providers\..+))$'
PKG_RE='^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$'

die() { printf 'Error: %s\n' "$*" >&2; exit 1; }
usage() { sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }

command -v adb >/dev/null 2>&1 ||
  die "adb not found. Install Android SDK Platform-Tools: https://developer.android.com/tools/releases/platform-tools"

# No stdin for adb: it would swallow the rest of the list that restore is looping over.
tv() { adb -s "$TARGET" shell "$@" </dev/null | tr -d '\r'; }

state() { adb devices | tr -d '\r' | awk -v t="$TARGET" '$1 == t { print $2 }'; }

connect() {
  [[ "$TARGET" == *:* ]] || die "give the TV as <ip>:<port>, the port shown on the Wireless debugging screen"
  if [[ "$(state)" != device ]]; then
    adb connect "$TARGET" >/dev/null 2>&1 || true
    sleep 1
  fi
  case "$(state)" in
    device) ;;
    unauthorized) die "the TV has not allowed this computer yet. Pair first, or accept the prompt on the TV." ;;
    *) die "cannot reach $TARGET. Check the IP and port on the TV's Wireless debugging screen (the port changes each time it is switched on), and that this computer is on the same Wi-Fi." ;;
  esac
}

PKGS=()
load_list() {
  # Package names only: drop comments and blanks, reject anything that is not a package name.
  local line pkg
  PKGS=()
  while IFS= read -r line || [[ -n "$line" ]]; do
    pkg=${line%%#*}
    pkg=$(printf '%s' "$pkg" | tr -d '[:space:]')
    [[ -z "$pkg" ]] && continue
    [[ "$pkg" =~ $PKG_RE ]] || die "not a package name in $1: $line"
    PKGS+=("$pkg")
  done < "$1"
  [[ ${#PKGS[@]} -gt 0 ]] || die "no packages in $1"
}

cmd_pair() {
  [[ $# -eq 2 ]] || usage
  adb pair "$1" "$2"
  echo
  echo "Paired. Now look at the main Wireless debugging screen on the TV for \"IP address & Port\""
  echo "(a different port from the pairing one) and run:  $0 apply <that ip:port>"
}

cmd_apply() {
  [[ $# -ge 1 && $# -le 2 ]] || usage
  TARGET=$1
  local list=${2:-$HERE/debloat.txt}
  [[ -f "$list" ]] || die "list not found: $list"
  load_list "$list"
  connect

  local brand model android
  brand=$(tv getprop ro.product.brand)
  model=$(tv getprop ro.product.model)
  android=$(tv getprop ro.build.version.release)
  echo "TV: $brand $model, Android $android"
  if ! printf '%s' "$brand" | grep -qi tcl && [[ "${FORCE:-0}" != 1 ]]; then
    die "this list is for TCL TVs and this one reports brand \"$brand\". Run with FORCE=1 to go ahead anyway."
  fi

  local dir
  dir="$BACKUPS/$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$dir"
  tv getprop > "$dir/getprop.txt"
  # Main user only. Without --user, Android also lists what is disabled inside a Google TV kids profile,
  # and those packages would be skipped as already off while still running for everyone else.
  tv pm list packages --user 0 | sed 's/^package://' | sort > "$dir/installed.txt"
  tv pm list packages --user 0 -d | sed 's/^package://' | sort > "$dir/disabled-before.txt"
  : > "$dir/changed.txt"
  echo "Backup: $dir"
  echo

  local pkg out changed=0 skipped=0 failed=0
  for pkg in "${PKGS[@]}"; do
    if [[ "$pkg" =~ $NEVER_RE ]]; then
      echo "  keep     $pkg (protected, never disabled)"; skipped=$((skipped + 1)); continue
    fi
    if ! grep -qxF -- "$pkg" "$dir/installed.txt"; then
      continue  # not on this TV
    fi
    if grep -qxF -- "$pkg" "$dir/disabled-before.txt"; then
      echo "  already  $pkg"; skipped=$((skipped + 1)); continue
    fi
    out=$(tv pm disable-user --user 0 "$pkg" 2>&1 || true)
    if [[ "$out" == *"new state: disabled-user"* ]]; then
      echo "  disabled $pkg"; printf '%s\n' "$pkg" >> "$dir/changed.txt"; changed=$((changed + 1))
    else
      echo "  FAILED   $pkg: $out"; failed=$((failed + 1))
    fi
  done

  echo
  echo "Done: $changed disabled, $skipped skipped, $failed failed."
  echo "Restart the TV to clear what the disabled apps already put on screen:  adb -s $TARGET reboot"
  echo "Undo:  $0 restore $TARGET   (only this run: add \"$dir\")"
}

cmd_restore() {
  [[ $# -ge 1 && $# -le 2 ]] || usage
  TARGET=$1
  local files=() f
  if [[ -n "${2:-}" ]]; then
    [[ -f "$2/changed.txt" ]] || die "no changed.txt in $2"
    files=("$2/changed.txt")
  else
    for f in "$BACKUPS"/*/changed.txt; do [[ -f "$f" ]] && files+=("$f"); done
    [[ ${#files[@]} -gt 0 ]] || die "no backups found in $BACKUPS"
  fi
  connect
  echo "Re-enabling what these runs disabled: ${files[*]}"
  local pkg n=0
  while IFS= read -r pkg; do
    [[ "$pkg" =~ $PKG_RE ]] || continue
    if tv pm enable --user 0 "$pkg" | grep -q "new state: enabled"; then
      echo "  enabled  $pkg"; n=$((n + 1))
    else
      echo "  FAILED   $pkg"
    fi
  done < <(cat "${files[@]}" | sort -u)
  echo "Done: $n re-enabled. Restart the TV:  adb -s $TARGET reboot"
}

case "${1:-}" in
  pair) shift; cmd_pair "$@" ;;
  apply) shift; cmd_apply "$@" ;;
  restore) shift; cmd_restore "$@" ;;
  *) usage ;;
esac
