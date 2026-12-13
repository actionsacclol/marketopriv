#!/usr/bin/env bash
# Dev-only: tile a folder of lab frames into one contact sheet (sheet.jpg in that folder), 3 across.
set -euo pipefail
DIR="$1"
COLS="${2:-3}"
FF="${FFMPEG:-ffmpeg}"
mapfile -t files < <(ls "$DIR"/[0-9]*.jpg | sort)
n=${#files[@]}
rows=$(( (n + COLS - 1) / COLS ))
inputs=()
for f in "${files[@]}"; do inputs+=(-i "$f"); done
layout=""
for ((i = 0; i < n; i++)); do
  x=$(( i % COLS )); y=$(( i / COLS ))
  layout+="${layout:+|}$((x * 360))_$((y * 640))"
done
filter=""
for ((i = 0; i < n; i++)); do filter+="[$i:v]scale=360:640[s$i];"; done
for ((i = 0; i < n; i++)); do filter+="[s$i]"; done
filter+="xstack=inputs=$n:layout=$layout:fill=black[out]"
if [ "$n" -eq 1 ]; then filter="[0:v]scale=360:640[out]"; fi
"$FF" -y -loglevel error "${inputs[@]}" -filter_complex "$filter" -map "[out]" -q:v 3 "$DIR/sheet.jpg"
echo "$DIR/sheet.jpg ($n frames, ${rows} rows)"
