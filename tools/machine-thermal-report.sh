#!/usr/bin/env bash
# SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
# Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
# Linux/macOS counterpart of machine-thermal-report.ps1. Read-only: reports
# thermal sensors and top CPU consumers where the OS exposes them without
# elevation; says "unavailable" rather than inventing a number where it
# does not. Writes nothing, kills nothing.
set -u
echo "== platform"
uname -a
echo "== thermal zones"
found=0
for zone in /sys/class/thermal/thermal_zone*; do
  [ -r "$zone/temp" ] || continue
  type="$(cat "$zone/type" 2>/dev/null || echo unknown)"
  milli="$(cat "$zone/temp" 2>/dev/null || echo '')"
  case "$milli" in ''|*[!0-9-]*) continue;; esac
  awk -v t="$type" -v m="$milli" 'BEGIN { printf "  %-34s %6.1f C\n", t, m/1000 }'
  found=1
done
if [ "$found" -eq 0 ]; then
  if command -v osx-cpu-temp >/dev/null 2>&1; then osx-cpu-temp
  elif command -v powermetrics >/dev/null 2>&1; then echo "  unavailable without elevation (try: sudo powermetrics --samplers smc -n 1)"
  else echo "  unavailable on this machine/OS without additional tooling"; fi
fi
echo "== load"
uptime
echo "== top CPU processes"
ps -eo pid,pcpu,pmem,comm 2>/dev/null | sort -k2 -rn | head -n 11 || ps aux | head -n 11
