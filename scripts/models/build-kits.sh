#!/usr/bin/env bash
# Dev-only: packs the set-building kits into public/models/kits (one .glb a kit, every piece a named node).
# SRC = the folder the CC0 packs were unzipped into (Quaternius: Medieval Village MegaKit, Stylized Nature MegaKit,
# Fantasy Props MegaKit; Standard / free versions).
set -euo pipefail
SRC="${1:?source folder}"
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../public/models/kits"
mkdir -p "$OUT"
kit() { "$BLENDER" -b --factory-startup -P "$HERE/kit.py" -- "$@" 2>&1 | grep -E "^KIT|Error|rror:" || true; }
kit "$SRC/medieval_village_megakitstandard/glTF" "$OUT/village.glb"
kit "$SRC/stylized_nature_megakitstandard/glTF" "$OUT/nature.glb" --only "Bush*,CommonTree*,DeadTree*,Fern*,Flower*,Grass*,Mushroom*,Pebble_Round_1,Pebble_Round_3,Pine*,Plant*,RockPath*,Rock_*,TwistedTree*"
kit "$SRC/fantasy_props_megakitstandard/Exports/glTF" "$OUT/props.glb"
ls -la "$OUT"
