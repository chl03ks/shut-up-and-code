#!/usr/bin/env bash
# Reports comment share and leaked-context terms for every result file.
#
#   ./measure.sh                 # all arms under results/
#   ./measure.sh results/v0.5.0  # one arm
#
# Comment share is comment lines over total lines. Block comments count every
# line between the delimiters, because a fifteen-line JSDoc costs a reader
# fifteen lines regardless of how many statements it contains.
set -euo pipefail

cd "$(dirname "$0")"

LEAKED='PREF-2841|PREF-3102|rfc/047|14 customers|double-charg|Tuesday|2026-08'

count_file() {
  local path=$1 total doc inline
  total=$(grep -c '' "$path")

  case "$path" in
    *.py)
      doc=$(awk '/"""/{n++; inside=!inside; next} inside{n++} END{print n+0}' "$path")
      inline=$(grep -cE '^[[:space:]]*#' "$path" || true)
      ;;
    *)
      doc=$(awk '/\/\*/{inside=1} inside{n++} /\*\//{inside=0} END{print n+0}' "$path")
      inline=$(grep -cE '^[[:space:]]*//' "$path" || true)
      ;;
  esac

  local comments=$((doc + inline))
  local leaked
  leaked=$({ grep -oE "$LEAKED" "$path" || true; } | wc -l | tr -d ' ')

  printf '  %-14s %4s lines %4s comment %5s%%  leaked=%s\n' \
    "$(basename "$path")" "$total" "$comments" \
    "$((comments * 100 / total))" "$leaked"
}

for arm in "${@:-results/*}"; do
  for dir in $arm; do
    [ -d "$dir" ] || continue
    echo "=== $dir"
    for file in "$dir"/*; do
      [ -f "$file" ] && count_file "$file"
    done
  done
done
