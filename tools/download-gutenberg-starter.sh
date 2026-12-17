#!/usr/bin/env bash
# SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
# Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
# Linux/macOS equivalent of download-gutenberg-starter.ps1 (same book list).
set -euo pipefail
out_dir="${1:-corpus/gutenberg}"
mkdir -p "$out_dir"
books=(
  "pride-and-prejudice.txt https://www.gutenberg.org/cache/epub/1342/pg1342.txt"
  "frankenstein.txt https://www.gutenberg.org/cache/epub/84/pg84.txt"
  "sherlock-holmes.txt https://www.gutenberg.org/cache/epub/1661/pg1661.txt"
  "alice-in-wonderland.txt https://www.gutenberg.org/cache/epub/11/pg11.txt"
  "dracula.txt https://www.gutenberg.org/cache/epub/345/pg345.txt"
  "moby-dick.txt https://www.gutenberg.org/cache/epub/2701/pg2701.txt"
  "the-time-machine.txt https://www.gutenberg.org/cache/epub/35/pg35.txt"
  "a-tale-of-two-cities.txt https://www.gutenberg.org/cache/epub/98/pg98.txt"
  "jane-eyre.txt https://www.gutenberg.org/cache/epub/1260/pg1260.txt"
  "the-wonderful-wizard-of-oz.txt https://www.gutenberg.org/cache/epub/55/pg55.txt"
  "the-picture-of-dorian-gray.txt https://www.gutenberg.org/cache/epub/174/pg174.txt"
  "heart-of-darkness.txt https://www.gutenberg.org/cache/epub/219/pg219.txt"
  "the-war-of-the-worlds.txt https://www.gutenberg.org/cache/epub/36/pg36.txt"
  "treasure-island.txt https://www.gutenberg.org/cache/epub/120/pg120.txt"
  "little-women.txt https://www.gutenberg.org/cache/epub/514/pg514.txt"
)
for entry in "${books[@]}"; do
  name="${entry%% *}"; url="${entry#* }"
  echo "Downloading $url -> $out_dir/$name"
  curl --fail --location --retry 3 --retry-delay 2 --output "$out_dir/$name" "$url"
done
echo "Project Gutenberg starter corpus written to $out_dir"
