#!/usr/bin/env bash
# SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
# Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
# Linux/macOS equivalent of clone-oss-starter.ps1 (same repo list).
set -euo pipefail
out_dir="${1:-corpus/oss}"
mkdir -p "$out_dir"
repos=(
  "react https://github.com/facebook/react.git"
  "vite https://github.com/vitejs/vite.git"
  "three.js https://github.com/mrdoob/three.js.git"
  "node https://github.com/nodejs/node.git"
)
for entry in "${repos[@]}"; do
  name="${entry%% *}"; url="${entry#* }"
  target="$out_dir/$name"
  if [ -e "$target" ]; then echo "Skipping existing repo $target"; continue; fi
  echo "Cloning $url -> $target"
  git clone --depth=1 "$url" "$target"
done
echo "OSS starter repos written to $out_dir"
